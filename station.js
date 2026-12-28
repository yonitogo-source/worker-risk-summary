/* עמדת המסמכים: צילום, סריקה או העלאה, חיתוך ויישור, כיסוי פרטים, וכמה עמודים במסמך אחד.
   הכול נעשה במכשיר. שום תמונה לא נשלחת. */
'use strict';
const PAGE_MAX = 2000;
const toJpeg = (c, q = .82) => new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('לא נוצרה תמונה')), 'image/jpeg', q));
const fitTo = (w, hh, m) => Math.min(1, m / Math.max(w, hh));
function drawScaled(src, w, hh, max = PAGE_MAX) { const k = fitTo(w, hh, max), c = mkCanvas(w * k, hh * k), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, c.width, c.height); return c; }
async function imgCanvas(blob, max) {
  let b; try { b = await createImageBitmap(blob, { imageOrientation: 'from-image' }); } catch { throw err('img', 'התמונה לא נפתחה. שמרו אותה כ-JPG או PNG ונסו שוב.'); }
  const c = drawScaled(b, b.width, b.height, max); b.close?.(); return c;
}
let pdfjs_ = null;
const loadPdfJs = () => pdfjs_ ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/pdf.min.js'; s.onload = () => { pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js'; ok(pdfjsLib); }; s.onerror = () => { pdfjs_ = null; no(new Error('רכיב קריאת ה-PDF לא נטען')); }; document.head.append(s); });
/* כל עמוד ב-PDF הופך לתמונה. כך אפשר לכסות פרטים, וקישורים או קוד שבקובץ לא נשמרים */
async function pdfPages(file, room, onPage) {
  const L = await loadPdfJs(); let task, doc;
  try { task = L.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false, enableXfa: false }); doc = await task.promise; } catch (e) { throw err('pdf', e?.name === 'PasswordException' ? 'ה-PDF מוגן בסיסמה. שמרו עותק בלי סיסמה ונסו שוב.' : 'ה-PDF פגום או לא נפתח.'); }
  try {
    if (doc.numPages > room) throw err('many', `בקובץ ${doc.numPages} עמודים, ואפשר להוסיף עוד ${room}. פצלו את הקובץ ונסו שוב.`); const out = [];
    for (let i = 1; i <= doc.numPages; i++) { onPage?.(i, doc.numPages); const p = await doc.getPage(i), v0 = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: PAGE_MAX / Math.max(v0.width, v0.height) }), c = mkCanvas(v.width, v.height); await p.render({ canvasContext: c.getContext('2d'), viewport: v, background: '#fff' }).promise; out.push({ w: c.width, h: c.height, jpeg: await toJpeg(c) }); freeCanvas(c); p.cleanup(); }
    return out;
  } finally { task.destroy(); }
}
const DOC_NAMES = ['אישור הדרכה', 'תעודת הסמכה', 'טופס חתום ביד', 'צילום מהשטח'];

/* מחזיר { name, pages: [{w, h, jpeg}] } או null אם בוטל */
function docStation(src) {
  return new Promise(resolve => {
    let stream = null, img = null, corners = null, drag = -1, cur = null, closed = false, name = '', cover = false, box = null, kind = src === 'file' ? 'photo' : src, run = 0; const pages = [];
    const total = () => pages.length + (cur ? 1 : 0), B = (t, id, fn, cls = '', icon) => btn(t, fn, cls, icon, { id });
    const video = h('video', { playsinline: true, autoplay: true, 'aria-label': 'תצוגת המצלמה' }); video.muted = true;
    const msg = h('p', { class: 'note', id: 'stMsg' }), view = h('canvas', { class: 'stv', id: 'stCanvas', 'aria-label': 'סימון פינות המסמך' }), prev = h('canvas', { class: 'stv', id: 'stPrev', 'aria-label': 'העמוד' });
    const shot = B('צילום', 'stShot', () => { if (!video.videoWidth) return; const c = mkCanvas(video.videoWidth, video.videoHeight); c.getContext('2d').drawImage(video, 0, 0); take(c); }, 'pri', 'camera');
    const capture = h('div', { hidden: true }, msg, video, h('div', { class: 'row' }, shot, B('תמונה או קובץ קיים', 'stPick', pickFiles, '', 'upload')), h('div', { class: 'row' }, B('חזרה לעמודים', 'stBack', () => review_(), 'sm')));
    const adjust = h('div', { hidden: true }, h('p', { class: 'note' }, 'גררו את ארבע הפינות לקצוות המסמך.'), view, h('div', { class: 'row' }, B('חיתוך ויישור', 'stOk', accept, 'pri', 'check'), B('כל התמונה', 'stFull', () => { corners = full(); draw(); }, 'sm'), B('זיהוי אוטומטי', 'stAuto', () => { corners = detectDoc(img); draw(); }, 'sm'), B('סיבוב', 'stRot', rotate, 'sm', 'rotate-ccw')));
    const filt = h('div', { class: 'chips', role: 'group', 'aria-label': 'שיפור התמונה' }), thumbs = h('div', { class: 'thumbs' }), count = h('b', { id: 'stCount' }), nameIn = inp('', v => { name = v.trim(); }, { id: 'stName', maxlength: 80, placeholder: 'למשל: אישור הדרכה' });
    const coverB = B('כיסוי פרטים', 'stCover', () => { cover = !cover; paint(); }, 'sm'), undoB = B('ביטול הכיסוי האחרון', 'stUndo', () => { cur.rects.pop(); paint(); }, 'sm');
    const review = h('div', { hidden: true }, h('p', { class: 'bar wait' }, 'לפני השמירה: כסו מספר זהות, מידע רפואי ופרטי תשלום.'), h('div', { class: 'row' }, coverB, undoB, B('חיתוך ויישור', 'stCrop', () => { const c = cur.flat; burn(c, cur.rects); freeCanvas(cur.view); cur = { at: cur.at, hold: true }; load(c); }, 'sm')), prev, filt, h('div', { class: 'rh' }, count, B('עמוד נוסף', 'stMore', more, 'sm', 'plus')), thumbs,
      F('שם המסמך', nameIn), h('div', { class: 'chips' }, DOC_NAMES.map(n => h('button', { type: 'button', class: 'chipb', onclick: () => { name = nameIn.value = n; } }, n))), h('div', { class: 'col' }, B('צירוף לתמצית', 'stSave', save, 'pri', 'check')));
    const ov = h('div', { class: 'dst', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'צירוף מסמך' }, h('div', { class: 'stin' }, h('div', { class: 'rh' }, h('h2', { class: 'grow' }, 'צירוף מסמך'), B('ביטול', 'stClose', cancel, 'sm', 'x')), capture, adjust, review));
    const show_ = el => { for (const x of [capture, adjust, review]) x.hidden = x !== el; ov.scrollTop = 0; };
    const stop = () => { stream?.getTracks().forEach(t => t.stop()); stream = null; };
    const finish = v => { if (closed) return; closed = true; stop(); freeCanvas(img); if (cur) { freeCanvas(cur.flat); freeCanvas(cur.view); } pages.forEach(p => URL.revokeObjectURL(p.url)); removeEventListener('hashchange', onNav); removeEventListener('keydown', onKey); ov.remove(); document.body.classList.remove('pvon'); resolve(v); };
    const onNav = () => finish(null), onKey = e => { if (e.key === 'Escape' && !$('dialog')) cancel(); };
    async function cancel() { if ((total() || img) && !await ask('לסגור בלי לשמור?', 'העמודים שצילמתם או העליתם עוד לא נשמרו.', 'סגירה בלי שמירה', 'dan')) return; finish(null); }

    /* מצלמה */
    async function camera() {
      if (total() >= ATT_PAGES) return toast(`אפשר עד ${ATT_PAGES} עמודים במסמך`); const my = ++run; stop(); capture.lastChild.hidden = !total(); show_(capture); video.hidden = shot.hidden = true; msg.textContent = 'פותח מצלמה…'; const off = t => { msg.textContent = t; video.hidden = shot.hidden = true; };
      if (!navigator.mediaDevices?.getUserMedia) return off('המצלמה לא זמינה כאן. אפשר לבחור תמונה או קובץ.');
      try { const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 3840 }, height: { ideal: 2160 } }, audio: false }); if (closed || my !== run || capture.hidden) return s.getTracks().forEach(t => t.stop()); stream = s; video.srcObject = s; video.hidden = false; await video.play().catch(() => {}); if (closed || my !== run) return; shot.hidden = false; msg.textContent = kind === 'scan' ? 'הניחו את המסמך על משטח כהה, מלאו את המסגרת וצלמו.' : 'כוונו וצלמו. לא מצלמים פנים בלי הסכמה.'; }
      catch { off('אין גישה למצלמה. אפשר לאשר אותה בהגדרות המכשיר, או לבחור תמונה או קובץ. באייפון, בחירת תמונה מאפשרת גם לצלם.'); }
    }
    async function take(c) { stop(); if (kind === 'scan') return load(c); const s = drawScaled(c, c.width, c.height); freeCanvas(c); setCur(s, 'original'); review_(); }
    async function pickFiles() {
      const L = await new Promise(r => { const i = h('input', { type: 'file', accept: 'image/*,application/pdf,.pdf', multiple: true, style: 'display:none', id: 'stFile' }); i.onchange = () => { r([...i.files]); i.remove(); }; i.oncancel = () => { r([]); i.remove(); }; document.body.append(i); i.click(); });
      if (closed) return; if (!L.length) { if (capture.hidden && adjust.hidden) { if (total()) review_(); else finish(null); } return; } stop(); if (kind === 'scan' && L.length === 1 && /^image\//.test(L[0].type)) { const c = await guard('פותח…', () => imgCanvas(L[0], 3600)); if (c) load(c); return; }
      await guard('פותח את הקובץ…', async b => { await sealCur(); const add = []; for (const f of L) { const room = ATT_PAGES - pages.length - add.length; if (room < 1) throw err('many', `אפשר עד ${ATT_PAGES} עמודים במסמך`); if (/pdf$/i.test(f.type) || /\.pdf$/i.test(f.name)) add.push(...await pdfPages(f, room, (i, n) => b.set(`פותח עמוד ${i} מתוך ${n}…`))); else if (/^image\//.test(f.type)) { const c = await imgCanvas(f); add.push({ w: c.width, h: c.height, jpeg: await toJpeg(c) }); freeCanvas(c); } else throw err('type', `"${f.name}" לא נתמך. אפשר תמונות או PDF. קובץ Word שומרים קודם כ-PDF.`); }
        const at = pages.length; pages.push(...add.map(p => ({ ...p, url: URL.createObjectURL(p.jpeg) }))); if (!name && L.length === 1 && src === 'file') name = nameIn.value = cut(L[0].name.replace(/\.[^.]+$/, ''), 80); await edit(at); });
      if (closed) return; if (total()) review_(); else if (src === 'file') finish(null); else camera();
    }
    async function more() { if (total() >= ATT_PAGES) return toast(`אפשר עד ${ATT_PAGES} עמודים במסמך`); await guard('שומר את העמוד…', sealCur); if (src === 'file') pickFiles(); else camera(); }

    /* חיתוך ויישור */
    const full = () => [[0, 0], [img.width, 0], [img.width, img.height], [0, img.height]];
    function load(c) { stop(); if (img !== c) freeCanvas(img); img = c; corners = detectDoc(c); show_(adjust); draw(); }
    function draw() {
      const s = Math.min((Math.min(innerWidth, 800) - 40) / img.width, innerHeight * .56 / img.height); view.width = Math.round(img.width * s); view.height = Math.round(img.height * s); const g = view.getContext('2d'); g.drawImage(img, 0, 0, view.width, view.height); g.fillStyle = 'rgba(12,100,112,.18)'; g.strokeStyle = '#e08a00'; g.lineWidth = 3;
      g.beginPath(); corners.forEach(([x, y], i) => i ? g.lineTo(x * s, y * s) : g.moveTo(x * s, y * s)); g.closePath(); g.fill(); g.stroke(); for (const [x, y] of corners) { g.beginPath(); g.arc(x * s, y * s, 14, 0, Math.PI * 2); g.fillStyle = 'rgba(255,255,255,.8)'; g.fill(); g.stroke(); }
    }
    const at = (cv, w, e) => { const r = cv.getBoundingClientRect(), k = w / r.width; return [(e.clientX - r.left) * k, (e.clientY - r.top) * k, k]; }, clamp = (v, m) => Math.max(0, Math.min(m, v));
    view.onpointerdown = e => { const [x, y, k] = at(view, img.width, e); let bi = -1, bd = Infinity; corners.forEach(([cx, cy], i) => { const d = Math.hypot(cx - x, cy - y); if (d < bd) { bd = d; bi = i; } }); if (bd / k < 60) { drag = bi; view.setPointerCapture(e.pointerId); e.preventDefault(); } };
    view.onpointermove = e => { if (drag < 0) return; const [x, y] = at(view, img.width, e); corners[drag] = [clamp(x, img.width), clamp(y, img.height)]; draw(); }; view.onpointerup = view.onpointercancel = () => { drag = -1; };
    function rotate() { const s = img, c = mkCanvas(s.height, s.width), g = c.getContext('2d'); g.translate(c.width, 0); g.rotate(Math.PI / 2); g.drawImage(s, 0, 0); const q = corners.map(([x, y]) => [s.height - y, x]); corners = [q[3], q[0], q[1], q[2]]; img = c; freeCanvas(s); draw(); }
    async function accept() { await guard('מיישר…', async () => { await new Promise(r => setTimeout(r, 30)); const f = warpDoc(img, corners), c = drawScaled(f, f.width, f.height), i = cur?.at; freeCanvas(f); freeCanvas(img); img = null; cur = null; setCur(c, kind === 'scan' && i === undefined ? 'enhance' : 'original', i); }); if (cur?.flat) review_(); }

    /* עריכת עמוד: שיפור וכיסוי */
    const burn = (c, R) => { const g = c.getContext('2d'); g.fillStyle = '#000'; for (const [x, y, w, hh] of R) g.fillRect(x, y, w, hh); };
    function setCur(flat, mode, at_) { cur = { flat, mode, view: enhanceDoc(flat, mode), rects: [], at: at_ }; cover = false; }
    /* העמוד הנוכחי נשמר כתמונה, עם הכיסויים בתוכה, ומשחרר זיכרון */
    async function sealCur() { if (!cur?.flat) return; const c = cur; burn(c.view, c.rects); const jpeg = await toJpeg(c.view, c.mode === 'bw' ? .72 : .82), p = { w: c.view.width, h: c.view.height, jpeg, url: URL.createObjectURL(jpeg) }; pages.splice(c.at ?? pages.length, 0, p); cur = null; freeCanvas(c.view); freeCanvas(c.flat); }
    async function edit(i) { await sealCur(); const [p] = pages.splice(i, 1); URL.revokeObjectURL(p.url); setCur(await imgCanvas(p.jpeg), 'original', i); }
    function review_() { stop(); if (!cur && pages.length) return edit(pages.length - 1).then(review_); show_(review); paint(); }
    function drawPrev() {
      const s = Math.min((Math.min(innerWidth, 800) - 40) / cur.view.width, innerHeight * .5 / cur.view.height), d = Math.min(2, devicePixelRatio || 1); prev.width = Math.round(cur.view.width * s * d); prev.height = Math.round(cur.view.height * s * d); prev.style.width = Math.round(cur.view.width * s) + 'px'; const g = prev.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(cur.view, 0, 0, prev.width, prev.height); g.fillStyle = '#000'; for (const r of [...cur.rects, ...(box ? [box] : [])]) g.fillRect(...r.map(v => v * s * d));
    }
    function paint() {
      const n = total(), i = cur.at ?? pages.length; count.textContent = `עמוד ${i + 1} מתוך ${n}`; count.className = 'grow'; coverB.classList.toggle('pri', cover); coverB.setAttribute('aria-pressed', String(cover)); coverB.lastChild.textContent = cover ? 'סיום כיסוי' : 'כיסוי פרטים'; undoB.hidden = !cur.rects.length; prev.style.touchAction = cover ? 'none' : 'auto'; prev.style.cursor = cover ? 'crosshair' : '';
      drawPrev();
      filt.replaceChildren(...[['original', 'מקור'], ['enhance', 'משופר'], ['bw', 'שחור-לבן']].map(([k, t]) => h('button', { type: 'button', class: 'chipb' + (cur.mode === k ? ' on' : ''), 'aria-pressed': String(cur.mode === k), 'data-f': k, onclick: () => { freeCanvas(cur.view); cur.mode = k; cur.view = enhanceDoc(cur.flat, k); paint(); } }, t)));
      const all = pages.map((p, j) => ({ p, j })); all.splice(i, 0, null); thumbs.replaceChildren(...(n > 1 ? all : []).map((x, k) => h('div', { class: 'thumb' + (x ? '' : ' on') }, h('button', { type: 'button', 'aria-label': `עמוד ${k + 1}`, onclick: () => x && busyEdit(x.j) }, x ? h('img', { src: x.p.url, alt: '' }) : String(k + 1)), h('button', { type: 'button', class: 'del', 'aria-label': `הסרת עמוד ${k + 1}`, onclick: () => drop(x) }, '✕'))));
    }
    /* אחרי שהעמוד הנוכחי חוזר למקומו, המספור הוא לפי הסדר המלא */
    async function busyEdit(j) { const k = cur.at ?? pages.length; await guard('פותח עמוד…', async () => { await sealCur(); await edit(j >= k ? j + 1 : j); }); paint(); }
    async function drop(x) { if (!await ask('להסיר את העמוד?', 'העמוד יוסר מהמסמך הזה.', 'הסרה', 'dan')) return; if (x) { URL.revokeObjectURL(x.p.url); pages.splice(x.j, 1); if (cur.at !== undefined && x.j < cur.at) cur.at--; } else { freeCanvas(cur.view); freeCanvas(cur.flat); const k = Math.min(cur.at ?? pages.length, pages.length - 1); cur = null; await edit(k); } paint(); }
    prev.onpointerdown = e => { if (!cover) return; e.preventDefault(); prev.setPointerCapture(e.pointerId); const [x, y] = at(prev, cur.view.width, e); box = [x, y, 0, 0]; };
    prev.onpointermove = e => { if (!box) return; const [x, y] = at(prev, cur.view.width, e); box = [box[0], box[1], clamp(x, cur.view.width) - box[0], clamp(y, cur.view.height) - box[1]]; drawPrev(); };
    prev.onpointerup = () => { if (!box) return; if (Math.abs(box[2]) > 6 && Math.abs(box[3]) > 6) cur.rects.push(box); box = null; paint(); }; prev.onpointercancel = () => { box = null; paint(); };
    async function save() { if (!name) { nameIn.focus(); return toast('כתבו שם למסמך'); } const r = await guard('מכין את המסמך…', async () => { await sealCur(); return pages.map(({ w, h: hh, jpeg }) => ({ w, h: hh, jpeg })); }); if (r) finish({ name: cut(name, 80), pages: r }); }

    addEventListener('hashchange', onNav); addEventListener('keydown', onKey); document.body.append(ov); document.body.classList.add('pvon'); if (src === 'file') pickFiles(); else camera();
  });
}
