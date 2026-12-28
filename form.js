/* הטופס לעובד: בניית הדף, חתימה, PDF וקישור צפייה למנהל */
'use strict';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtD = s => { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(s || ''); return m ? `${m[3]}.${m[2]}.${m[1]}` : ''; };
const FS = l => ({ ...FORM_STR.he, ...FORM_NEW.he, ...(FORM_STR[l] || {}), ...(FORM_NEW[l] || {}) });
const riskName = (r, l = 'he') => r.name ? (l === 'he' ? r.name : trOf(r.name, l)?.t || NAME_TR.risk[r.type]?.[l] || r.name) : l === 'he' ? RISKS[r.type]?.[0] || '' : NAME_TR.risk[r.type]?.[l] || RISKS[r.type]?.[0] || '';
const ppeName = (p, l = 'he') => p.name ? (l === 'he' ? p.name : trOf(p.name, l)?.t || p.name) : l === 'he' ? PPE[p.id]?.[0] || '' : NAME_TR.ppe[p.id]?.[l] || PPE[p.id]?.[0] || '';
/* תרגום: קודם מה שאושר או תורגם באתר, אחר כך הספרייה הכללית */
let TR_CTX = null;
const trOf = (he, l) => { const a = TR_CTX?.[he]?.[l]; return a ? a : LIB_TR[he]?.[l] ? { t: LIB_TR[he][l], by: 'lib' } : null; };
const ORDER = { high: 0, medium: 1, low: 2 };
const sigSvg = s => s?.d ? `<svg class="sg" viewBox="0 0 ${+s.w} ${+s.h}" preserveAspectRatio="xMidYMid meet"><path d="${/^[MLQ0-9 .\-]+$/.test(s.d) ? s.d : ''}" fill="none" stroke="#0b2a6f" stroke-width="${Math.max(2, s.w / 130)}" stroke-linecap="round" stroke-linejoin="round"/></svg>` : '';
const SIGNERS = { worker: 'sigEmp', manager: 'sigMgr', contractor: 'sigCon', instructor: 'sigInstr', officer: 'sigOff', translator: 'sigTr' };
/* דף אחד בשפה אחת. בלוקים עם data-b הם יחידות שלא נחתכות בין עמודים */
function paper(f, l, { onlyPpe, blank } = {}) {
  const s = FS(l), he = l === 'he', dir = LANGS[l].dir, W = f.unit || 'מחלקה', fix = t => he ? t.replace(/למנהל הענף/g, 'למנהל').replace(/מנהל הענף/g, 'המנהל') : t, tx = t => he ? t : trOf(t, l)?.t || t; let ai = false;
  const rs = f.risks.slice().sort((a, b) => ORDER[a.level] - ORDER[b.level]); if (!he) ai = rs.some(r => [r.cause, r.prevent].some(t => ['ai', 'lib'].includes(trOf(t, l)?.by)));
  const ph = t => !he && !trOf(t, l) && t ? ' dir="rtl" class="untr"' : '';
  const line = '<i class="ln"></i>', cell = (k, v) => `<th>${esc(k)}</th><td>${v ? `<bdi>${esc(v)}</bdi>` : line}</td>`;
  const head = `<div data-b class="ph1"><div class="plogos"><img src="icons/logo.png" alt="">${f.logo ? `<img src="${esc(f.logo)}" alt="">` : ''}</div><h1>${esc(onlyPpe ? s.annexTitle : s.title)}</h1><div class="psub"><bdi>${esc(f.siteName)}</bdi> · <bdi>${esc(tx(f.deptName))}</bdi>${f.roleName ? ` · <bdi>${esc(tx(f.roleName))}</bdi>` : ''}</div>
   <table class="info"><tr>${cell(s.empName, f.worker.name)}${cell(onlyPpe ? s.annexDate : s.trainDate, fmtD(f.date))}</tr><tr>${cell(s.empId, '')}${cell(s.instructor, f.instructor)}</tr>${f.qual ? `<tr><th>${esc(s.qual)}</th><td colspan="3"><bdi>${esc(f.qual)}</bdi></td></tr>` : ''}</table></div>`;
  const risks = onlyPpe ? '' : `<p data-b class="intro">${esc(fix(s.intro))}</p><table class="rt"><thead data-b><tr><th style="width:23%">${esc(s.thRisk)}</th><th style="width:11%">${esc(s.thLevel)}</th><th>${esc(s.thCause)}</th></tr></thead><tbody>${rs.map(r => `<tr data-b><td><span class="ri" style="color:${LEVELS[r.level].c};background:${LEVELS[r.level].c}18">${ico(r.icon || RISKS[r.type]?.[1], 18)}</span><b>${esc(riskName(r, l))}</b></td><td class="c"><span class="lv" style="background:${LEVELS[r.level].c}">${esc(s['lvl_' + r.level])}</span></td><td>${r.cause ? `<div${ph(r.cause)}>${esc(tx(r.cause))}</div>` : ''}${r.prevent ? `<div${ph(r.prevent)}><b>${esc(s.prevent)}</b> ${esc(tx(r.prevent))}</div>` : ''}</td></tr>`).join('')}</tbody></table>${f.notes ? `<p data-b><b>${esc(s.notes)}</b> <span${ph(f.notes)}>${esc(tx(f.notes))}</span></p>` : ''}`;
  const P = f.ppe, ppe = `<h2 data-b>${esc(s.ppeGiven)}</h2>${P.length ? `<table class="rt"><thead data-b><tr><th>${esc(s.item)}</th><th>${esc(s.qty)}</th><th>${esc(s.size)}</th><th>${esc(s.model)}</th><th>${esc(s.until)}</th></tr></thead><tbody>${P.map(p => `<tr data-b><td>${blank ? '☐' : p.given ? '☑' : '☐'} <span class="ri">${ico(PPE[p.id]?.[1] || 'shield-alert', 18)}</span><b>${esc(ppeName(p, l))}</b></td>${p.given || blank ? `<td>${esc(p.qty || '')}</td><td><bdi>${esc(p.size || '')}</bdi></td><td><bdi>${esc(p.model || '')}</bdi></td><td>${fmtD(p.until)}</td>` : `<td colspan="4" class="nog">${esc(s.notYet)}</td>`}</tr>`).join('')}</tbody></table>` : `<p data-b>${esc(s.noPpe)}</p>`}${P.length ? `<ul data-b class="rules">${[s.explained, s.b4, s.b5, s.b6].map(x => `<li>• ${esc(fix(x))}</li>`).join('')}</ul>` : ''}`;
  const need = blank ? ['worker', 'manager'] : [...new Set(['worker', ...Object.keys(f.sigs || {}), ...(f.sigs?.contractor ? [] : ['manager'])])];
  const decl = `<div data-b class="last"><div class="decl"><b>${esc(s.declTitle)}</b> ${esc(onlyPpe ? s.decl : s.mRead)} ${esc(onlyPpe ? '' : fix(s.commit))}</div>
   <div class="sigs">${need.map(k => { const g = f.sigs?.[k]; return `<div><div class="sb">${sigSvg(g)}</div><b>${esc(s[SIGNERS[k]])}</b><small>${g ? `<bdi>${esc(g.name)}</bdi>${g.co ? ` · <bdi>${esc(g.co)}</bdi>` : ''}<br>${esc(s.signed)} ${new Date(g.at).toLocaleDateString('he-IL').replace(/\./g, '.')}` : '&nbsp;'}</small></div>`; }).join('')}</div></div>`;
  const em = `<div data-b class="em"><b>${esc(s.emergency)}:</b> ${esc(s.police)} <bdi>100</bdi> · ${esc(s.mda)} <bdi>101</bdi> · ${esc(s.firedep)} <bdi>102</bdi>${(f.holders || []).map(h => ` · ${esc(h.officer ? s.officer : h.role)}: <bdi>${esc(h.name)}</bdi> <bdi dir="ltr">${esc(h.phone || '')}</bdi>`).join('')}</div>`;
  const foot = `<div data-b class="pfoot">${esc(s.empId)}: ${esc(s.byHand)}.${he ? '' : ` ${esc(s.trNote)}`}${ai ? ` ${esc(s.autoNote)}` : ''}${he && f.status !== 'signed' ? ' טיוטה לבדיקת יוני אברמסקו.' : ''}${f.hash ? ` <bdi dir="ltr">${esc(f.hash.slice(0, 12))}</bdi>` : ''}</div>`;
  return `<section class="paper" dir="${dir}" lang="${l}">${head}${em}${risks}${ppe}${decl}${foot}</section>`;
}
const papers = (f, o) => { TR_CTX = f.tr || {}; const L = f.lang && f.lang !== 'he' ? ['he', f.lang] : ['he']; const h = L.map(l => paper(f, l, o)).join(''); return h; };
/* טקסטים שאין להם תרגום לשפה */
const missingTr = (list, l, tr) => { TR_CTX = tr || {}; return l === 'he' ? [] : [...new Set(list.filter(t => t && !trOf(t, l)))]; };

/* ---------- PDF: כל דף מצולם, והחיתוך לעמודים נעשה רק בין בלוקים */
/* files = נספחים: [{ cap, pages }]. כל עמוד הופך מיד לתמונה דחוסה, כדי לא למלא את הזיכרון בטלפון */
async function makePdf(root, onPage = () => {}, files = []) {
  if (root && !window.html2canvas) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/html2canvas.min.js'; s.onload = ok; s.onerror = () => no(new Error('רכיב ה-PDF לא נטען')); document.head.append(s); });
  await document.fonts?.ready; const box = document.createElement('div'); box.className = 'pdfbox'; box.innerHTML = root; document.body.append(box); const pages = [], keep = async (cv, land) => { const b = await new Promise(r => cv.toBlob(r, 'image/jpeg', .9)); if (!b) throw new Error('אין מספיק זיכרון ליצירת ה-PDF. סגרו אפליקציות אחרות ונסו שוב.'); pages.push({ w: cv.width, h: cv.height, land, bin: new Uint8Array(await b.arrayBuffer()) }); cv.width = cv.height = 0; onPage(pages.length); }, SC = 2, PW = 794, PH = 1123, M = 34;
  try {
    await Promise.all([...box.querySelectorAll('img')].map(i => i.decode?.().catch(() => {})));
    for (const sec of box.querySelectorAll('.paper')) {
      const top = sec.getBoundingClientRect().top, cv = await html2canvas(sec, { scale: SC, backgroundColor: '#ffffff', logging: false, width: PW, windowWidth: 1100 });
      const cuts = [...sec.querySelectorAll('[data-b]')].map(b => { const r = b.getBoundingClientRect(); return [r.top - top, r.bottom - top]; }); let y = 0; const H = sec.offsetHeight, room = PH - M * 2;
      while (y < H - 2) { let end = Math.min(H, y + room); if (end < H) { const c = cuts.filter(([a, b]) => a < end && b > end)[0]; if (c && c[0] > y + 40) end = c[0]; }
        const pg = document.createElement('canvas'); pg.width = PW * SC; pg.height = PH * SC; const x = pg.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, pg.width, pg.height); x.drawImage(cv, 0, y * SC, PW * SC, (end - y) * SC, 0, (y ? M : 0) * SC, PW * SC, (end - y) * SC); await keep(pg); y = end; }
    }
    for (const a of files) for (let i = 0; i < a.pages.length; i++) { const cv = await attPage(a.cap, a.pages[i], i, a.pages.length); await keep(cv, cv.width > cv.height); }
  } finally { box.remove(); }
  const parts = [], off = []; let len = 0; const add = x => { const b = typeof x === 'string' ? new TextEncoder().encode(x) : x; parts.push(b); len += b.length; }, obj = (n, x) => { off[n] = len; add(`${n} 0 obj\n${x}\nendobj\n`); };
  add('%PDF-1.4\n'); obj(1, '<</Type/Catalog/Pages 2 0 R>>'); obj(2, `<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}]>>`);
  for (let i = 0; i < pages.length; i++) { const n = 3 + i * 3, j = pages[i].bin, [bw, bh] = pages[i].land ? [842, 595] : [595, 842], c = `q ${bw} 0 0 ${bh} 0 0 cm /I Do Q`;
    obj(n, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${bw} ${bh}]/Resources<</XObject<</I ${n + 1} 0 R>>>>/Contents ${n + 2} 0 R>>`); off[n + 1] = len; add(`${n + 1} 0 obj\n<</Type/XObject/Subtype/Image/Width ${pages[i].w}/Height ${pages[i].h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${j.length}>>stream\n`); add(j); add('\nendstream\nendobj\n'); obj(n + 2, `<</Length ${c.length}>>stream\n${c}\nendstream`); }
  const xr = len, N = 3 + pages.length * 3; add(`xref\n0 ${N}\n0000000000 65535 f \n${Array.from({ length: N - 1 }, (_, i) => String(off[i + 1]).padStart(10, '0') + ' 00000 n \n').join('')}trailer<</Size ${N}/Root 1 0 R>>\nstartxref\n${xr}\n%%EOF`);
  return new Blob(parts, { type: 'application/pdf' });
}

/* ---------- קישור למנהל: כל התוכן בתוך הכתובת, אחרי הסימן #. הוא לא נשלח לשום שרת */
const b64u = u => b64e(u).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), unb64u = s => b64d(s.replace(/-/g, '+').replace(/_/g, '/'));
const pipe = async (u, T) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(T)).arrayBuffer());
function shareData(site, ids) {
  const ds = visible(site).filter(d => !ids || ids.includes(d.id)).map(d => ({ n: d.name, i: d.icon, r: okRisks(d).map(r => [r.type, r.level, r.cause, r.prevent, r.ppe, r.name || 0]), o: (d.roles || []).map(x => [x.name, x.off || [], (x.risks || []).filter(r => r.st !== 'ai').map(r => [r.type, r.level, r.cause, r.prevent, r.ppe, r.name || 0])]).map(([n, off, more]) => [n, off.map(id => okRisks(d).findIndex(r => r.id === id)).filter(i => i >= 0), more]) }));
  return { v: 1, s: site.name, c: site.sector, t: today(), d: ds };
}
async function packLink(data) { const u = E8.encode(JSON.stringify(data)); const z = window.CompressionStream ? '1' + b64u(await pipe(u, new CompressionStream('deflate-raw'))) : '0' + b64u(u); return gRedirect() + '#v=' + z; }
async function openLink(h) { const z = h.slice(2), u = unb64u(z.slice(1)); if (z[0] === '1' && !window.DecompressionStream) throw new Error('הדפדפן ישן מדי. עדכנו את המכשיר ונסו שוב.'); const j = JSON.parse(D8.decode(z[0] === '1' ? await pipe(u, new DecompressionStream('deflate-raw')) : u)); if (j.v !== 1 || !Array.isArray(j.d)) throw new Error('הקישור פגום'); return j; }
const linkRisk = ([type, level, cause, prevent, ppe, name], i) => ({ id: 'r' + i, type: RISKS[type] ? type : 'other', level: LEVELS[level] ? level : 'medium', cause: String(cause || ''), prevent: String(prevent || ''), ppe: (Array.isArray(ppe) ? ppe : []).map(String), name: name ? String(name) : '', st: 'ok' });
