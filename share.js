/* אפשרויות אחרי יצירת PDF: שמירה, הדפסה, WhatsApp, מייל ושיתוף */
'use strict';
/* באייפון, באייפד ובאנדרואיד תפריט השיתוף כולל שמירה, WhatsApp ומייל. במחשב הוא חסר אותם, ולכן שם מורידים קובץ */
const isMobile = () => /Android|iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isApple = () => isMobile() && !/Android/.test(navigator.userAgent);
const canFile = f => { try { return !!navigator.canShare?.({ files: [f] }); } catch { return false; } };
/* 'ok' נפתח והסתיים, 'closed' המשתמש סגר בלי לבחור, 'no' המכשיר לא מאפשר */
async function shareNative(f) { try { await navigator.share({ files: [f] }); return 'ok'; } catch (e) { return e.name === 'AbortError' ? 'closed' : 'no'; } }
const openUrl = u => { const a = h('a', { href: u, target: '_blank', rel: 'noopener noreferrer' }); document.body.append(a); a.click(); a.remove(); };
const fmtSize = n => n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} ק"ב` : `${(n / 1048576).toFixed(1)} מ"ב`;

/* החלון נשאר פתוח, והקובץ זמין, עד שסוגרים אותו */
function pdfSheet(blob, name, { title, print, draft, docs, miss } = {}) {
  const f = new File([blob], name, { type: blob.type }), can = canFile(f), mob = isMobile() && can;
  const st = h('p', { class: 'bar info', role: 'status', id: 'pdfst' }, 'בחרו מה לעשות עם הקובץ.');
  const tell = (t, c = 'ok') => { st.className = 'bar ' + c; st.textContent = t; };
  const save = () => { dl(blob, name); };
  const share = async () => { const r = await shareNative(f); if (r === 'ok') tell('תפריט השיתוף הסתיים. בדקו באפליקציה שבחרתם שהקובץ הגיע.', 'info'); else if (r === 'closed') tell('תפריט השיתוף נסגר. הקובץ עדיין כאן.', 'info'); else { save(); tell('השיתוף לא נפתח, ולכן הקובץ ירד לתיקיית ההורדות.', 'wait'); } };
  const text = `שלום, מצורף המסמך "${title}".`;
  const compose = (url, where) => { save(); openUrl(url); tell(`הקובץ ירד לתיקיית ההורדות. צרפו אותו להודעה שנפתחה ב${where}.`, 'wait'); };
  const o = (id, icon, t, sub, fn, cls = '') => h('button', { type: 'button', class: 'opt ' + cls, id, onclick: fn }, ic(icon, 26), h('span', null, h('b', null, t), h('small', null, sub)));
  return modal('ה-PDF מוכן', [h('p', { class: 'mu fname' }, h('bdi', null, name.replace(/\.pdf$/, '')), ` · PDF · ${fmtSize(blob.size)}`), draft ? h('p', { class: 'bar wait' }, 'שימו לב: הטופס עוד לא ננעל. הקובץ הוא טיוטה.') : null, docs ? h('p', { class: 'note' }, `כולל ${cnt(docs, 'מסמך מצורף אחד', 'מסמכים מצורפים')}. ודאו שמותר להעביר אותם לנמען.`) : null, miss?.length ? h('p', { class: 'bar wait' }, 'לא נכללו, כי הם עוד לא במכשיר הזה: ' + miss.join(', ')) : null, st, h('div', { class: 'opts' },
    mob ? o('oShare', 'share-2', 'WhatsApp, מייל ושיתוף', 'הקובץ מצורף. בוחרים אפליקציה ונמען', share, 'pri') : null,
    mob && isApple() ? o('oSave', 'download', 'שמירה במכשיר', 'בתפריט שנפתח בוחרים "שמירה בקבצים"', share) : o('oSave', 'download', 'שמירה במכשיר', 'הקובץ יורד לתיקיית ההורדות', () => { save(); tell('הקובץ נשלח לתיקיית ההורדות.'); }, mob ? '' : 'pri'),
    print ? o('oPrint', 'printer', 'הדפסה', 'נפתח חלון ההדפסה', print) : null,
    mob ? null : [o('oWa', 'message', 'WhatsApp', 'הקובץ יורד, וההודעה נפתחת. את הקובץ מצרפים', () => compose('https://wa.me/?text=' + encodeURIComponent(text), '-WhatsApp')),
      o('oMail', 'mail', 'מייל', 'הקובץ יורד, והמייל נפתח. את הקובץ מצרפים', () => compose(`mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(text)}`, 'מייל')),
      can ? o('oShare', 'share-2', 'תפריט השיתוף', 'AirDrop, הודעות ואפליקציות אחרות במחשב', share) : null])], [{ t: 'סגירה', v: true }]);
}
