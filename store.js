/* שמירה במכשיר, הצפנה וגיבוי. כל אתר וכל טופס נשמרים מוצפנים (AES-256-GCM). הסיסמה עצמה לא נשמרת בשום מקום. */
'use strict';
const ITER = 600000, MIN_PW = 10;
const E8 = new TextEncoder(), D8 = new TextDecoder();
const rnd = n => crypto.getRandomValues(new Uint8Array(n));
const b64e = u => { const a = new Uint8Array(u); let s = ''; for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode(...a.subarray(i, i + 32768)); return btoa(s); };
const b64d = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const uid = () => Date.now().toString(36) + b64e(rnd(6)).replace(/[^a-z0-9]/gi, '').slice(0, 6).toLowerCase();
const clone = o => JSON.parse(JSON.stringify(o));
const err = (code, msg) => Object.assign(new Error(msg || code), { code });

/* ---------- מסד הנתונים במכשיר */
let _db;
const db = () => _db ||= new Promise((ok, no) => { const r = indexedDB.open('wrs-db', 1); r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('docs'); }; r.onsuccess = () => { r.result.onclose = () => { _db = null; }; ok(r.result); }; r.onerror = () => { _db = null; no(r.error); }; });
const tx = async (st, mode, fn) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction(st, mode, { durability: 'strict' }), q = fn(t.objectStore(st)); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error || new Error('השמירה במכשיר נכשלה')); }); };
const kvGet = k => tx('kv', 'readonly', s => s.get(k)), kvPut = (k, v) => tx('kv', 'readwrite', s => s.put(v, k)), kvDel = k => tx('kv', 'readwrite', s => s.delete(k));

/* ---------- מפתח */
async function pwKey(pw, salt, it) { const k = await crypto.subtle.importKey('raw', E8.encode(String(pw).normalize('NFC')), 'PBKDF2', false, ['deriveKey']); return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: it }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); }
async function wrapRaw(raw, id, pw) { const salt = rnd(16), iv = rnd(12); return { it: ITER, salt: b64e(salt), iv: b64e(iv), ct: b64e(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: E8.encode(id) }, await pwKey(pw, salt, ITER), raw)) }; }
async function unwrapRaw(meta, pw) {
  const p = meta.pw; if (!p || !(p.it >= 100000 && p.it <= 5000000)) throw err('format', 'פרטי ההצפנה פגומים');
  try { return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64d(p.iv), additionalData: E8.encode(meta.id) }, await pwKey(pw, b64d(p.salt), p.it), b64d(p.ct))); } catch { throw err('password', 'הסיסמה לא נכונה'); }
}
const impKey = raw => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
const V = { meta: null, raw: null, key: null };                      // meta = {id, created, pw}. raw בזיכרון בלבד כשיש נעילה
async function seal(obj, tag, key = V.key) { const iv = rnd(12); return { iv: b64e(iv), ct: b64e(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: E8.encode(tag) }, key, E8.encode(JSON.stringify(obj)))) }; }
async function unseal(box, tag, key = V.key) { let t; try { t = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64d(box.iv), additionalData: E8.encode(tag) }, key, b64d(box.ct)); } catch { throw err('open', 'לא ניתן לפתוח את הנתונים המוצפנים'); } return JSON.parse(D8.decode(t)); }

async function vaultSetup(pw) { const raw = rnd(32), id = 'k' + uid(); await vaultUse(raw, { id, created: Date.now(), pw: await wrapRaw(raw, id, pw) }); }
async function vaultUse(raw, meta) { V.raw = raw; V.meta = meta; V.key = await impKey(raw); await kvPut('vault', meta); await vaultKeep(); }
const vaultKeep = async () => await kvGet('lock') ? kvDel('rawkey') : kvPut('rawkey', V.raw);
async function vaultLoad() { V.meta = await kvGet('vault') || null; const raw = await kvGet('rawkey'); if (V.meta && raw) { V.raw = raw; V.key = await impKey(raw); } return !V.meta ? 'new' : V.key ? 'open' : 'locked'; }
async function vaultUnlock(pw) { const raw = await unwrapRaw(V.meta, pw); V.raw = raw; V.key = await impKey(raw); await vaultKeep(); }
async function vaultPassword(pw) { V.meta = { ...V.meta, pw: await wrapRaw(V.raw, V.meta.id, pw), at: Date.now() }; await kvPut('vault', V.meta); }
/* מעבר למפתח אחר (למשל זה שכבר נמצא בגוגל): כל הנתונים מוצפנים מחדש בפעולה אחת */
async function vaultAdopt(raw, meta) {
  const key = await impKey(raw), out = []; for (const d of S.docs.values()) out.push([d.id, await seal(d, d.id, key)]);
  const files = []; for (const d of S.docs.values()) if (d.kind === 'a') { const b = await kvGet(attKey(d.id)); if (b) files.push([attKey(d.id), await attSeal(await attOpen(b, d.id), d.id, key)]); }
  const ai = await secretGet('ai'), dbx = await db(); await new Promise((ok, no) => { const t = dbx.transaction(['docs', 'kv'], 'readwrite', { durability: 'strict' }); out.forEach(([k, v]) => t.objectStore('docs').put(v, k)); files.forEach(([k, v]) => t.objectStore('kv').put(v, k)); t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error || new Error('השמירה במכשיר נכשלה')); });
  await vaultUse(raw, meta); if (ai) await secretPut('ai', ai);
}
const secretGet = async n => { const b = await kvGet('sec-' + n); if (!b) return null; try { return await unseal(b, 'sec-' + n); } catch { return null; } };
const secretPut = async (n, v) => v == null ? kvDel('sec-' + n) : kvPut('sec-' + n, await seal(v, 'sec-' + n));

/* ---------- מסמכים: אתר (s), טופס (f) ופרטי מסמך מצורף (a, ראו attach.js). upd = מתי שונה, dirty = עוד לא בגוגל */
const S = { docs: new Map(), bad: [], sync: {} };
async function loadDocs() {
  S.docs.clear(); S.bad = []; S.sync = await kvGet('sync') || {}; const d = await db();
  const rows = await new Promise((ok, no) => { const L = [], q = d.transaction('docs').objectStore('docs').openCursor(); q.onsuccess = () => { const c = q.result; if (!c) return ok(L); L.push([c.key, c.value]); c.continue(); }; q.onerror = () => no(q.error); });
  for (const [k, box] of rows) try { S.docs.set(k, await unseal(box, k)); } catch { S.bad.push(k); }
}
const siteOf = d => d.kind === 's' ? d.id : d.siteId;
let chain = Promise.resolve();
const serial = fn => { const p = chain.then(fn); chain = p.catch(() => {}); return p; };
async function putRaw(d) { await tx('docs', 'readwrite', (box => s => s.put(box, d.id))(await seal(d, d.id))); S.docs.set(d.id, d); }
/* שמירה רגילה: מעדכנת זמן ומסמנת שהאתר מחכה לגוגל */
function put(d) { d.upd = Math.max(Date.now(), (d.upd || 0) + 1); const x = clone(d); return serial(async () => { await putRaw(x); await markDirty(siteOf(x)); }).then(() => { window.onSaved?.(true); return d; }, e => { window.onSaved?.(false, e); throw e; }); }
async function markDirty(sid) { S.sync[sid] = { ...(S.sync[sid] || {}), dirty: Date.now() }; await kvPut('sync', S.sync); }
const get = id => { const d = S.docs.get(id); return d ? clone(d) : null; };
const sites = (all) => [...S.docs.values()].filter(d => d.kind === 's' && (all || !d.del)).sort((a, b) => a.name.localeCompare(b.name, 'he'));
const forms = (sid, all) => [...S.docs.values()].filter(d => d.kind === 'f' && (!sid || d.siteId === sid) && (all || !d.del)).sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.created - a.created);

/* ---------- מיזוג: שום דבר לא נדרס. מה שהוחלף נשמר בהיסטוריה */
const newer = (a, b) => (a?.upd || 0) >= (b?.upd || 0) ? a : b;
function mergeDoc(a, b) {
  if (!a) return b; if (!b) return a;
  if (a.kind === 'a') return a.purged ? a : b.purged ? b : newer(a, b);
  if (a.kind === 'f') { if (a.status === 'signed' && b.status !== 'signed') return { ...a, del: a.del }; if (b.status === 'signed' && a.status !== 'signed') return b; return newer(a, b); }
  const w = clone(newer(a, b)), o = w.upd === a.upd ? b : a, by = new Map(w.depts.map(d => [d.id, d]));
  for (const d of o.depts) { const x = by.get(d.id); if (!x) { w.depts.push(clone(d)); by.set(d.id, d); } else if ((d.upd || 0) > (x.upd || 0)) w.depts[w.depts.findIndex(y => y.id === d.id)] = clone(d); }
  w.tr = { ...(o.tr || {}), ...(w.tr || {}) }; return w;
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
async function mergeIn(list) {  // מחזיר כמה מסמכים השתנו
  let n = 0; for (const r of list) { if (!okDoc(r)) continue; const cur = S.docs.get(r.id), m = mergeDoc(cur, r); if (!cur || !same(cur, m)) { if (cur) await keepOld(cur); await putRaw(m); n++; } } return n;
}
async function keepOld(d) { const L = await kvGet('old') || []; L.unshift({ id: d.id, at: Date.now(), box: await seal(d, d.id), kid: V.meta.id }); await kvPut('old', L.slice(0, 60)); }
const okDoc = d => d && typeof d.id === 'string' && /^[sfa][a-z0-9]{3,40}$/i.test(d.id) && (d.kind === 's' ? typeof d.name === 'string' && Array.isArray(d.depts) : d.kind === 'a' ? d.id[0] === 'a' && typeof d.name === 'string' && typeof d.siteId === 'string' && typeof d.formId === 'string' : d.kind === 'f' && typeof d.siteId === 'string' && d.worker && Array.isArray(d.risks) && Array.isArray(d.ppe));

/* ---------- גיבוי ושחזור. הקובץ תמיד מוצפן */
async function makeBackup() {
  const docs = [...S.docs.values()], tag = 'wrs-backup:' + V.meta.id, box = await seal({ at: Date.now(), docs }, tag);
  const text = JSON.stringify({ app: 'wrs', v: 1, at: Date.now(), vault: V.meta, n: docs.length, ...box });
  const back = await unseal(JSON.parse(text), tag); if (back.docs.length !== docs.length) throw new Error('בדיקת הגיבוי נכשלה');
  const files = await attBackup(); return new Blob([text.slice(0, -1), ',"att":[', ...files.flatMap((x, i) => [i ? ',' : '', JSON.stringify(x)]), ']}'], { type: 'application/octet-stream' });
}
async function openBackup(text, askPw) {
  let j; try { j = JSON.parse(text); } catch { throw err('format', 'הקובץ אינו גיבוי של האפליקציה'); }
  if (j.app !== 'wrs' || !j.vault?.id || !j.ct) throw err('format', 'הקובץ אינו גיבוי של האפליקציה');
  const tag = 'wrs-backup:' + j.vault.id, tryRaw = async raw => { const key = await impKey(raw); return { docs: (await unseal(j, tag, key)).docs, att: j.att, key }; };
  if (V.raw && V.meta.id === j.vault.id) try { return await tryRaw(V.raw); } catch { throw err('format', 'קובץ הגיבוי פגום'); }
  for (const k of (V.key && await secretGet('oldkeys')) || []) if (k.id === j.vault.id) try { return await tryRaw(b64d(k.k)); } catch { /* ממשיכים לסיסמה */ }
  const pw = await askPw(); if (pw == null) return null;
  return tryRaw(await unwrapRaw(j.vault, pw));
}

/* ---------- טביעת אצבע לטופס חתום: כל שינוי אחרי החתימה מתגלה */
async function formHash(f) { const { risks, ppe, worker, date, siteName, deptName, roleName, lang, instructor, qual, notes, sigs, kind2 } = f; return b64e(await crypto.subtle.digest('SHA-256', E8.encode(JSON.stringify([risks, ppe, worker, date, siteName, deptName, roleName, lang, instructor, qual, notes, sigs, kind2])))); }

/* ---------- בדיקת שמירה: רק קוראת, לא משנה כלום */
async function checkSaved(deep) {
  const R = { n: 0, bad: [], wait: [], at: Date.now(), drive: !!(await kvGet('g')) }; const d = await db();
  for (const id of S.bad) R.bad.push('רשומה שלא נפתחת במכשיר');
  for (const m of S.docs.values()) {
    R.n++; const box = await new Promise((ok, no) => { const q = d.transaction('docs').objectStore('docs').get(m.id); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
    const nm = m.kind === 's' ? 'האתר ' + m.name : m.kind === 'a' ? `המסמך "${m.name}"` : 'הטופס של ' + (m.worker.name || 'עובד ללא שם'); let x = null; try { x = box && await unseal(box, m.id); } catch { /* מטופל למטה */ }
    if (!x || !same(x, m)) { R.bad.push(nm + ' לא שמור נכון במכשיר'); continue; }
    if (m.kind === 'f' && m.status === 'signed' && m.hash !== await formHash(m)) R.bad.push(nm + ': התוכן שונה אחרי החתימה');
  }
  for (const s of [...S.docs.values()].filter(x => x.kind === 's')) if (R.drive && (!S.sync[s.id]?.mod || S.sync[s.id].dirty)) R.wait.push(s.name);
  await attCheck(R, deep);
  R.state = R.bad.length ? 'bad' : R.wait.length || (!R.drive && !(await kvGet('lastBackup') >= Math.max(0, ...[...S.docs.values()].map(x => x.upd || 0)))) ? (R.n ? 'wait' : 'ok') : 'ok';
  return R;
}
