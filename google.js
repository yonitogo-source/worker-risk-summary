/* שמירה ב-Google Drive. לגוגל עולים רק קבצים מוצפנים. ההרשאה היא לקבצים שהאפליקציה עצמה יצרה. */
'use strict';
const G_CLIENT = '784825811611-91bdfis58v90fse18q9gaisar7pu61ad.apps.googleusercontent.com';   // מזהה ציבורי של החיבור המשותף לאפליקציות, לא סוד
const G_SCOPE = 'https://www.googleapis.com/auth/drive.file', G_API = 'https://www.googleapis.com/drive/v3/files', G_UP = 'https://www.googleapis.com/upload/drive/v3/files';
const G = { tok: null, exp: 0, busy: null, msg: '', state: '' };
let gGo = u => { location.href = u; };
const gReady = () => !!G.tok && Date.now() < G.exp - 60000;
const gRedirect = () => new URL('./', location.href.split(/[?#]/)[0]).href;
async function gLogin(act = 'sync', pick) {
  if (navigator.onLine === false) throw err('net', 'אין אינטרנט כרגע');
  const n = b64e(rnd(18)).replace(/[^a-z0-9]/gi, ''), g = await kvGet('g'); localStorage.setItem('wrs:g', JSON.stringify({ n, act, at: Date.now(), back: location.hash }));
  gGo('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: G_CLIENT, redirect_uri: gRedirect(), response_type: 'token', scope: G_SCOPE, state: 'wrs-' + n, ...(g?.mail && !pick ? { login_hint: g.mail } : { prompt: 'select_account' }) }));
}
/* מוציא מיד את תשובת גוגל מהכתובת. מתקבלת רק תשובה לבקשה שיצאה מכאן ברבע השעה האחרונה */
function gReply() {
  const q = new URLSearchParams(location.hash.slice(1)), st = q.get('state') || ''; if (!st.startsWith('wrs-')) return null;
  let p = null; try { p = JSON.parse(localStorage.getItem('wrs:g') || 'null'); } catch { /* ignore */ } localStorage.removeItem('wrs:g');
  history.replaceState(null, '', location.pathname + (p?.back || '#home'));
  if (!p || st !== 'wrs-' + p.n || Date.now() - p.at > 9e5) return { error: 'ההתחברות לגוגל לא הושלמה. נסו שוב.' };
  if (q.get('error')) return { error: q.get('error') === 'access_denied' ? 'ההתחברות לגוגל בוטלה. שום דבר לא השתנה.' : 'גוגל לא אישר את ההתחברות.' };
  if (!(q.get('scope') || '').split(' ').includes(G_SCOPE)) return { error: 'לא סומנה ההרשאה לשמור קבצים. נסו שוב וסמנו אותה.' };
  G.tok = q.get('access_token'); G.exp = Date.now() + (+q.get('expires_in') || 3600) * 1000; gKeepTok(); return { act: p.act };
}
const gKeepTok = () => { try { sessionStorage.setItem('wrs:t', JSON.stringify([G.tok, G.exp])); } catch { /* נשאר בזיכרון */ } };
try { [G.tok, G.exp] = JSON.parse(sessionStorage.getItem('wrs:t') || '[null,0]'); } catch { /* ignore */ }
async function gx(url, opt = {}, raw, ms = 60000) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms); let r;
  try { r = await fetch(url, { ...opt, signal: c.signal, headers: { Authorization: 'Bearer ' + G.tok, ...(opt.headers || {}) } }); } catch { throw err('net', 'אין תשובה מגוגל. בדקו את הקליטה.'); } finally { clearTimeout(t); }
  if (r.status === 401) { G.tok = null; try { sessionStorage.removeItem('wrs:t'); } catch { /* ignore */ } throw err('auth', 'צריך להתחבר שוב לגוגל'); }
  if (!r.ok) throw err('http', r.status === 403 ? 'גוגל לא אישר גישה, או שהאחסון מלא' : `גוגל החזיר שגיאה (${r.status})`);
  return raw ? r.text() : r.json();
}
async function gList(t) { let out = [], pg = ''; do { const j = await gx(G_API + '?' + new URLSearchParams({ q: `appProperties has { key='wrs' and value='${t}' } and trashed=false`, fields: 'nextPageToken,files(id,name,modifiedTime,appProperties)', orderBy: 'modifiedTime desc', pageSize: '200', ...(pg ? { pageToken: pg } : {}) })); out = out.concat(j.files || []); pg = j.nextPageToken || ''; } while (pg); return out; }
const gText = (id, ms) => gx(`${G_API}/${encodeURIComponent(id)}?alt=media`, {}, true, ms);
async function gFolder() { const L = await gList('folder'); if (L[0]) return L[0].id; return (await gx(G_API + '?fields=id', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'תמצית סיכונים לעובד (מוצפן)', mimeType: 'application/vnd.google-apps.folder', appProperties: { wrs: 'folder' } }) })).id; }
/* כותב, קורא בחזרה ומשווה. רק אז נחשב שמור */
async function gWrite(id, meta, text, ms) {
  const bd = 'wrs' + uid(), body = `--${bd}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${bd}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${text}\r\n--${bd}--`;
  const r = await gx(`${G_UP}${id ? '/' + encodeURIComponent(id) : ''}?uploadType=multipart&fields=id,modifiedTime`, { method: id ? 'PATCH' : 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + bd }, body }, false, ms);
  if (await gText(r.id, ms) !== text) throw err('verify', 'הקובץ בגוגל לא זהה למה שנשלח. נסו שוב.'); return r;
}
/* המפתח הנעול בסיסמה: כך מכשיר נוסף נפתח עם אותה סיסמה */
async function gVault(askPw) {
  const L = await gList('vault'); let folder = null;
  if (L.length) {
    const f = L[L.length - 1], r = JSON.parse(await gText(f.id)); if (!r?.id || !r.pw) throw err('format', 'קובץ ההצפנה בגוגל פגום. לא שיניתי דבר.');
    if (!V.meta || r.id !== V.meta.id) {
      const pw = await askPw('יש כבר נתונים מוצפנים בחשבון הזה', 'הקלידו את הסיסמה שהגדרתם במכשיר הראשון.'); if (pw == null) throw err('cancel', 'בוטל');
      const raw = await unwrapRaw(r, pw); let o = null; if (V.raw) { o = await secretGet('oldkeys') || []; o.push({ id: V.meta.id, k: b64e(V.raw) }); }
      await vaultAdopt(raw, r); if (o) await secretPut('oldkeys', o); S.sync = {}; await kvPut('sync', S.sync);
    } else if ((V.meta.at || 0) > (r.at || 0)) await gWrite(f.id, {}, JSON.stringify(V.meta));
    else if ((r.at || 0) > (V.meta.at || 0)) { V.meta = r; await kvPut('vault', r); }
  } else { folder = await gFolder(); await gWrite(null, { name: 'הצפנה - לא למחוק.json', mimeType: 'application/json', parents: [folder], appProperties: { wrs: 'vault' } }, JSON.stringify(V.meta)); }
  return folder;
}
function gSync(askPw) { return G.busy ||= doSync(askPw).finally(() => { G.busy = null; }); }
async function doSync(askPw) {
  G.state = 'run'; window.onSync?.(); let changed = 0;
  try {
    if (!gReady()) throw err('auth', 'צריך להתחבר לגוגל');
    let folder = await gVault(askPw || (async () => null)); const g = await kvGet('g') || {};
    if (!g.mail) { try { g.mail = (await gx('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)')).user?.emailAddress || ''; } catch { g.mail = ''; } } await kvPut('g', { ...g, on: true });
    const R = await gList('data'), byS = new Map(); for (const f of R) { const k = f.appProperties?.sid; if (k) (byS.get(k) || byS.set(k, []).get(k)).push(f); }
    const ids = new Set([...byS.keys(), ...[...S.docs.values()].filter(d => d.kind === 's').map(d => d.id)]);
    for (const sid of ids) {
      const files = byS.get(sid) || [], st = S.sync[sid] || {}, started = st.dirty || 0; let need = !files.length || !!started || files.length > 1;
      if (files.length && (files.length > 1 || files[0].modifiedTime !== st.mod)) for (const f of files) {
        const j = JSON.parse(await gText(f.id)); if (j.kid !== V.meta.id) throw err('format', 'נמצא בגוגל קובץ שמוצפן במפתח אחר. לא נגעתי בו.');
        const box = await unseal(j, 'site:' + sid), local = [...S.docs.values()].filter(d => siteOf(d) === sid);
        changed += await serial(() => mergeIn(box.docs.filter(d => siteOf(d) === sid)));
        const rem = new Map(box.docs.map(d => [d.id, d])); if (local.length && [...S.docs.values()].some(d => siteOf(d) === sid && !same(d, rem.get(d.id)))) need = true;
      }
      const docs = [...S.docs.values()].filter(d => siteOf(d) === sid); let r = files[0];
      if (need && docs.length) {
        const text = JSON.stringify({ app: 'wrs', v: 1, kid: V.meta.id, ...(await seal({ docs }, 'site:' + sid)) });
        if (r) { const now = await gx(`${G_API}/${encodeURIComponent(r.id)}?fields=id,modifiedTime`); if (now.modifiedTime !== r.modifiedTime) { G.again = true; continue; } }  // מכשיר אחר שמר ברגע זה. ננסה שוב
        r = await gWrite(r?.id, r ? {} : { name: `אתר מוצפן ${sid}.json`, mimeType: 'application/json', parents: [folder ||= await gFolder()], appProperties: { wrs: 'data', sid } }, text);
      }
      for (const f of files.slice(1)) await gx(`${G_API}/${encodeURIComponent(f.id)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: '{"trashed":true}' });   // עותק כפול שכבר מוזג. עובר לאשפה של גוגל
      await serial(async () => { const cur = S.sync[sid] || {}; S.sync[sid] = { mod: r?.modifiedTime, at: Date.now(), ...((cur.dirty || 0) > started ? { dirty: cur.dirty } : {}) }; await kvPut('sync', S.sync); });
    }
    changed += await attSync(async () => folder ||= await gFolder());
    G.state = 'ok'; G.msg = ''; G.at = Date.now(); await kvPut('g', { ...(await kvGet('g')), at: G.at });
  } catch (e) { G.state = e.code === 'auth' ? 'auth' : 'err'; G.msg = e.message || String(e); window.onSync?.(changed); if (e.code !== 'auth') throw e; return changed; }
  window.onSync?.(changed); if (G.again) { G.again = false; clearTimeout(G.t); G.t = setTimeout(() => gAuto(), 3000); } return changed;
}
async function gAuto() { const g = await kvGet('g'); if (g?.on && gReady() && navigator.onLine !== false && V.key) { try { await gSync(); } catch (e) { console.warn(e); } } }
const gSoon = () => { clearTimeout(G.t); G.t = setTimeout(gAuto, 4000); };
/* מפתח שחזור: פותח את הנתונים בלי הסיסמה. נשמר רק אם בחרתם בכך */
async function gRecoverySave() {
  const L = await gList('recovery'), old = L[0] ? JSON.parse(await gText(L[0].id)) : { keys: [] }; const keys = old.keys.filter(k => k.id !== V.meta.id); keys.push({ id: V.meta.id, k: b64e(V.raw) });
  await gWrite(L[0]?.id, L[0] ? {} : { name: 'מפתח שחזור לתמצית סיכונים - לא למחוק ולא לשתף.json', mimeType: 'application/json', parents: [await gFolder()], appProperties: { wrs: 'recovery' } }, JSON.stringify({ app: 'wrs', keys }));
  await kvPut('g', { ...(await kvGet('g')), rec: Date.now() });
}
async function gRecoveryGet() {
  const L = await gList('recovery'); if (!L[0]) throw err('none', 'לא נמצא מפתח שחזור בחשבון הזה.'); const keys = JSON.parse(await gText(L[0].id)).keys || [];
  let meta = V.meta; if (!meta) { const v = await gList('vault'); if (v[0]) meta = JSON.parse(await gText(v[v.length - 1].id)); }
  const k = keys.find(x => x.id === meta?.id); if (!k) throw err('none', 'מפתח השחזור שבגוגל לא מתאים לנתונים האלה.'); return { raw: b64d(k.k), meta };
}
