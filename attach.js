/* מסמכים מצורפים לתמצית: שמירה מוצפנת, גיבוי, סנכרון והצגה.
   הפרטים (שם, תאריך) הם רשומה רגילה מסוג a. העמודים עצמם נשמרים בנפרד, במפתח att:<מזהה>, ולא משתנים אחרי השמירה. */
'use strict';
const ATT_PAGES = 20;
const attKey = id => 'att:' + id;
const atts = (fid, all) => [...S.docs.values()].filter(d => d.kind === 'a' && (!fid || d.formId === fid) && (all || !d.del)).sort((a, b) => a.created - b.created);

/* ---------- אריזה והצפנה: כותרת, ואחריה התמונות ברצף */
async function attPack(pages) {
  const bin = await Promise.all(pages.map(async p => new Uint8Array(await p.jpeg.arrayBuffer()))), head = E8.encode(JSON.stringify(pages.map((p, i) => ({ w: p.w, h: p.h, n: bin[i].length }))));
  const out = new Uint8Array(4 + head.length + bin.reduce((n, b) => n + b.length, 0)); new DataView(out.buffer).setUint32(0, head.length); out.set(head, 4); let at = 4 + head.length; for (const b of bin) { out.set(b, at); at += b.length; } return out;
}
function attUnpack(u) {
  const n = new DataView(u.buffer, u.byteOffset).getUint32(0), L = JSON.parse(D8.decode(u.subarray(4, 4 + n))); let at = 4 + n;
  const out = L.map(p => { const b = u.subarray(at, at + p.n); at += p.n; if (b.length !== p.n || b[0] !== 0xff || b[1] !== 0xd8) throw err('format', 'המסמך פגום'); return { w: p.w, h: p.h, jpeg: new Blob([b], { type: 'image/jpeg' }) }; });
  if (!out.length || at !== u.length) throw err('format', 'המסמך פגום'); return out;
}
const attSeal = async (u, id, key = V.key) => { const iv = rnd(12); return { iv: b64e(iv), ct: await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: E8.encode(attKey(id)) }, key, u) }; };
const attOpen = async (box, id, key = V.key) => { try { return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64d(box.iv), additionalData: E8.encode(attKey(id)) }, key, box.ct)); } catch { throw err('open', 'לא ניתן לפתוח את המסמך המוצפן'); } };
const attHas = id => tx('kv', 'readonly', s => s.count(attKey(id)));
/* כותב, קורא בחזרה ומשווה. רק אז המסמך נחשב שמור */
async function attStore(id, u) {
  await kvPut(attKey(id), await attSeal(u, id)); const b = await attOpen(await kvGet(attKey(id)), id);
  if (b.length !== u.length || !b.every((x, i) => x === u[i])) { await kvDel(attKey(id)); throw new Error('בדיקת השמירה של המסמך נכשלה. נסו שוב.'); }
}
async function attAdd(f, name, pages) {
  const id = 'a' + uid(), u = await attPack(pages); await attStore(id, u);
  try { return await put({ kind: 'a', id, siteId: f.siteId, formId: f.id, name, n: pages.length, size: u.length, inc: true, created: Date.now(), late: f.status === 'signed' }); } catch (e) { await kvDel(attKey(id)).catch(() => {}); throw e; }
}
async function attLoad(id) { const b = await kvGet(attKey(id)); return b ? attUnpack(await attOpen(b, id)) : null; }
/* מחיקה לצמיתות: הרשומה נשארת כסימון, כדי שהמסמך לא יחזור ממכשיר אחר */
async function attPurge(d) { await put({ ...clone(d), del: true, purged: true, name: 'מסמך שנמחק', size: 0 }); await kvDel(attKey(d.id)); }
const attDropPurged = async () => { for (const d of atts(null, true)) if (d.purged) await kvDel(attKey(d.id)); };

/* ---------- גיבוי: המסמכים מוצפנים כל אחד בנפרד, באותו מפתח של הגיבוי */
async function attBackup() { const out = []; for (const d of atts(null, true)) { if (d.purged) continue; const b = await kvGet(attKey(d.id)); if (!b) continue; attUnpack(await attOpen(b, d.id)); out.push({ id: d.id, iv: b.iv, ct: b64e(b.ct) }); } return out; }
async function attRestore(list, key) { let n = 0; for (const x of list || []) { const d = S.docs.get(x.id); if (!d || d.kind !== 'a' || d.purged || await attHas(x.id)) continue; const u = await attOpen({ iv: x.iv, ct: b64d(x.ct) }, x.id, key); attUnpack(u); await attStore(x.id, u); n++; } await attDropPurged(); return n; }

/* ---------- גוגל: קובץ מוצפן אחד לכל מסמך. גרסאות קודמות של האפליקציה לא נוגעות בקבצים האלה */
async function attSync(getFolder) {
  const R = new Map(); for (const f of await gList('att')) { const k = f.appProperties?.aid; if (k && !R.has(k)) R.set(k, f); } let changed = 0;
  for (const [id, f] of R) {
    const d = S.docs.get(id); if (d?.purged || (d && await attHas(id))) continue;
    const j = JSON.parse(await gText(f.id, 240000)); if (j.kid !== V.meta.id) throw err('format', 'נמצא בגוגל מסמך שמוצפן במפתח אחר. לא נגעתי בו.');
    const meta = await unseal(j.meta, 'attm:' + id), u = await attOpen({ iv: j.iv, ct: b64d(j.ct) }, id); if (meta.id !== id) throw err('format', 'מסמך פגום בגוגל. לא נגעתי בו.'); attUnpack(u);
    await attStore(id, u); if (!d) await serial(() => mergeIn([meta])); changed++;
  }
  for (const d of atts(null, true)) {
    const f = R.get(d.id); if (d.purged) { if (f) { await gx(`${G_API}/${encodeURIComponent(f.id)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: '{"trashed":true}' }); R.delete(d.id); } continue; }
    if (f) continue; const b = await kvGet(attKey(d.id)); if (!b) continue;
    const text = JSON.stringify({ app: 'wrs', v: 1, kid: V.meta.id, meta: await seal(d, 'attm:' + d.id), iv: b.iv, ct: b64e(b.ct) });
    const r = await gWrite(null, { name: `מסמך מוצפן ${d.id}.json`, mimeType: 'application/json', parents: [await getFolder()], appProperties: { wrs: 'att', aid: d.id, sid: d.siteId } }, text, 240000); R.set(d.id, r);
  }
  await attDropPurged(); await kvPut('gatt', [...R.keys()]); return changed;
}
/* בדיקת שמירה. deep = פותח כל מסמך, אחרת רק מוודא שהוא קיים */
async function attCheck(R, deep) {
  const up = new Set(await kvGet('gatt') || []);
  for (const d of atts(null, true)) {
    if (d.purged) continue; const nm = `המסמך "${d.name}"`;
    if (!await attHas(d.id)) { if (R.drive) R.wait.push(nm + ' (עוד לא ירד מגוגל)'); else R.bad.push(nm + ' חסר במכשיר'); continue; }
    if (deep) try { await attLoad(d.id); } catch { R.bad.push(nm + ' לא נפתח'); continue; }
    if (R.drive && !up.has(d.id)) R.wait.push(nm);
  }
}

/* ---------- מסך המסמכים בטופס */
const attCap = (d, i) => `נספח ${i + 1} · ${d.name} · צורף ${new Date(d.created).toLocaleDateString('he-IL')}${d.late ? ' · צורף אחרי נעילת הטופס' : ''}`;
const nPages = n => cnt(n, 'עמוד אחד', 'עמודים');
function attTab(f) {
  const L = atts(f.id), add = async src => { const r = await docStation(src); if (!r) return; if (await guard('שומר מוצפן ובודק…', () => attAdd(f, r.name, r.pages).then(() => 1))) { toast('✅ המסמך צורף ונשמר מוצפן'); again(); } };
  return [h('div', { class: 'card' }, h('h2', null, 'צירוף מסמך לתמצית'), h('div', { class: 'row srcs' }, btn('צילום', () => add('photo'), 'pri', 'camera', { id: 'aPhoto' }), btn('סריקת מסמך', () => add('scan'), 'pri', 'scan', { id: 'aScan' }), btn('העלאת קובץ', () => add('file'), 'pri', 'upload', { id: 'aFile' })),
    h('p', { class: 'note' }, 'תמונות או PDF. המסמך נשמר מוצפן, ומופיע כנספח בסוף התמצית.'), f.status === 'signed' ? h('p', { class: 'note' }, 'הטופס נעול ולא משתנה. על הנספח ייכתב שצורף אחרי הנעילה.') : null),
  L.length ? L.map(d => h('div', { class: 'card', 'data-att': d.id }, h('div', { class: 'rh' }, ic('file-text', 26), h('div', { class: 'grow' }, h('b', { class: 'fname' }, d.name), h('br'), h('small', null, `${nPages(d.n)} · ${fmtSize(d.size)} · ${new Date(d.created).toLocaleDateString('he-IL')}`)), btn('פתיחה', () => attView(f, d), 'sm', 'eye')),
    h('label', { class: 'cb' }, h('input', { type: 'checkbox', checked: d.inc !== false, onchange: async e => { const x = get(d.id); x.inc = e.target.checked; await put(x); toast(x.inc ? 'המסמך ייכלל בתמצית' : 'המסמך לא ייכלל בתמצית'); } }), 'לכלול ב-PDF ובהדפסה'))) : h('p', { class: 'note' }, 'עוד לא צורפו מסמכים.')];
}
async function attView(f, d) {
  const P = await guard('פותח…', () => attLoad(d.id)); if (P === undefined) return; if (!P) return say('המסמך עוד לא במכשיר', 'הוא נשמר במכשיר אחר. התחברו לגוגל וסנכרנו, ואז פתחו שוב.');
  const U = P.map(p => URL.createObjectURL(p.jpeg)); let act = null;
  await modal(d.name, h('div', { class: 'attimgs' }, U.map((u, i) => h('img', { src: u, alt: `עמוד ${i + 1}` }))), [{ t: 'שמירה או שליחה', cls: 'pri', fn: () => { act = 'send'; } }, { t: 'שינוי שם', fn: () => { act = 'name'; } }, { t: 'לאשפה', cls: 'dan', fn: () => { act = 'del'; } }, { t: 'סגירה', v: null }], { wide: true }); U.forEach(u => URL.revokeObjectURL(u));
  if (act === 'name') { const n = await prompt1('שינוי שם', 'שם המסמך', d.name); if (n) { await put({ ...get(d.id), name: cut(n, 80) }); again(); } }
  if (act === 'del' && await ask('להעביר את המסמך לאשפה?', 'אפשר לשחזר או למחוק לצמיתות מההגדרות.', 'העברה לאשפה', 'dan')) { await put({ ...get(d.id), del: true }); toast('המסמך באשפה'); again(); }
  if (act === 'send') { const b = await guard('מכין PDF…', () => makePdf('', () => {}, [{ cap: d.name, pages: P }])); if (b) await pdfSheet(b, safe(`${d.name} ${f.worker.name}`) + '.pdf', { title: d.name }); }
}
/* הנספחים לתצוגה, להדפסה ול-PDF */
async function attFor(f) { const out = [], miss = []; for (const d of atts(f.id).filter(x => x.inc !== false)) { let p = null; try { p = await attLoad(d.id); } catch { /* מדווח כחסר */ } if (p) out.push({ cap: attCap(d, out.length), pages: p }); else miss.push(d.name); } return { list: out, miss }; }
/* עמוד A4 לנספח: כותרת, ומתחתיה התמונה בגודל המרבי. תמונה לרוחב מקבלת עמוד לרוחב */
async function attPage(cap, p, i, n) {
  const land = p.w > p.h * 1.15, W = land ? 2246 : 1588, H = land ? 1588 : 2246, M = 60, T = 130, c = mkCanvas(W, H), g = c.getContext('2d'), b = await createImageBitmap(p.jpeg); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#16201e'; g.direction = 'rtl'; g.textAlign = 'right'; g.textBaseline = 'middle'; g.font = '700 30px Arial,"Noto Sans Hebrew",sans-serif'; g.fillText(cap + (n > 1 ? ` · עמוד ${i + 1} מתוך ${n}` : ''), W - M, 70, W - M * 2); g.fillStyle = '#0c6470'; g.fillRect(M, 104, W - M * 2, 4);
  const k = Math.min((W - M * 2) / b.width, (H - T - M) / b.height), w = b.width * k, hh = b.height * k; g.imageSmoothingQuality = 'high'; g.drawImage(b, (W - w) / 2, T, w, hh); b.close?.(); return c;
}
