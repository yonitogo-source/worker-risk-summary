const { test, expect } = require('@playwright/test');
const fs = require('fs'), PW = 'סיסמה-לבדיקה-1';
const errs = new WeakMap();
test.beforeEach(async ({ page }) => { const L = []; errs.set(page, L); page.on('pageerror', e => L.push(e.message)); page.on('console', m => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && L.push(m.text())); });
test.afterEach(async ({ page }) => { expect(errs.get(page)).toEqual([]); });
const B = (p, n) => p.getByRole('button', { name: n });
async function setup(p) { await p.goto('./?nosw'); await B(p, 'התחלה: בחירת סיסמה').click(); await p.fill('#pw1', PW); await p.fill('#pw2', PW); await B(p, 'שמירת הסיסמה').click(); await expect(p.locator('#vbar')).toBeVisible({ timeout: 20000 }); }
async function newSite(p, n, sec) { await B(p, 'אתר חדש').click(); await p.fill('#sn', n); await p.selectOption('#ss', sec); await B(p, 'יצירה').click(); await expect(p.locator('h1')).toHaveText('הרכב האתר'); }
async function sign(p, k, name, co) { await p.locator(`[data-sig=${k}]`).click(); await p.check('#rd'); if (name) await p.fill('#sgn', name); if (co) await p.fill('#sgc', co); const c = p.locator('.pad'); await c.scrollIntoViewIfNeeded(); const r = await c.boundingBox(); await p.mouse.move(r.x + 40, r.y + r.height / 2); await p.mouse.down(); for (let i = 1; i < 14; i++) await p.mouse.move(r.x + 40 + i * 14, r.y + r.height / 2 + (i % 2 ? 20 : -20)); await p.mouse.up(); await B(p, 'אישור החתימה').click(); await expect(p.locator('dialog')).toHaveCount(0); }
async function signedForm(p) { // מפעל עם מחסן, טופס חתום
  await setup(p); await newSite(p, 'מפעל לדוגמה', 'industry'); await p.locator('summary', { hasText: 'תבניות כלליות' }).click(); await p.locator('.tgm', { hasText: /^מחסן$/ }).click(); await expect(p.locator('.tg.on', { hasText: 'מחסן' })).toBeVisible();
  await p.goto('./?nosw#home'); await p.locator('.tile').click(); await p.locator('.tile').click(); await B(p, 'טופס לעובד').click(); await p.fill('#wname', 'עובד לדוגמה'); await p.locator('#wname').blur(); await p.selectOption('#lang', 'th'); await B(p, 'המשך לציוד מגן').click(); await p.locator('.pcard input[type=checkbox]').first().check(); await B(p, 'המשך לחתימות').click(); await sign(p, 'worker'); await sign(p, 'contractor', 'קבלן לדוגמה', 'חברה לדוגמה'); }

/* גוגל מדומה */
function fakeDrive(ctx, D) {
  D.files ||= []; let n = D.n || 0; const now = () => new Date(1.8e12 + (D.t = (D.t || 0) + 1) * 1000).toISOString();
  return ctx.route(/googleapis\.com/, async r => {
    const q = r.request(), u = new URL(q.url()), j = o => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: typeof o === 'string' ? o : JSON.stringify(o) });
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } }); if (D.fail) return r.fulfill({ status: 500, headers: { 'access-control-allow-origin': '*' }, body: '{}' });
    if (u.pathname.endsWith('/about')) return j({ user: { emailAddress: 'demo@example.com' } }); const id = /files\/([^/?]+)/.exec(u.pathname)?.[1];
    if (u.pathname.startsWith('/upload')) { const [, a, b] = q.postData().split(/\r\n--[^\r]+(?:\r\n)?|^--[^\r]+\r\n/).map(x => x?.split('\r\n\r\n').slice(1).join('\r\n\r\n')).filter((x, i) => i === 0 || x); const parts = q.postData().split('\r\n\r\n'), meta = JSON.parse(parts[1].split('\r\n--')[0]), text = parts.slice(2).join('\r\n\r\n').replace(/\r\n--wrs[^\r\n]*--$/, ''); let f = D.files.find(x => x.id === id); if (!f) { f = { id: 'F' + ++n }; D.files.push(f); } Object.assign(f, meta, { text, modifiedTime: now() }); return j({ id: f.id, modifiedTime: f.modifiedTime }); }
    if (id) { const f = D.files.find(x => x.id === id); if (q.method() === 'PATCH') { Object.assign(f, JSON.parse(q.postData())); return j(f); } return j(u.searchParams.get('alt') ? f.text : { id: f.id, modifiedTime: f.modifiedTime }); }
    if (q.method() === 'POST') { const f = { id: 'F' + ++n, ...JSON.parse(q.postData()), modifiedTime: now() }; D.files.push(f); return j({ id: f.id }); }
    const t = /value='(\w+)'/.exec(u.searchParams.get('q'))[1]; return j({ files: D.files.filter(f => !f.trashed && f.appProperties?.wrs === t).map(({ text, ...f }) => f).sort((a, b) => b.modifiedTime.localeCompare(a.modifiedTime)) });
  });
}
const login = p => p.evaluate(() => { G.tok = 'x'; G.exp = Date.now() + 3.6e6; gKeepTok(); });

test('אתר, מחלקה, טופס, ציוד וחתימות ננעלים', async ({ page }) => {
  await signedForm(page); await page.click('#lockForm'); await B(page, /^סיום ונעילה$/).click(); await expect(page.locator('.bar.ok')).toContainText('נחתם וננעל'); await page.reload(); await expect(page.locator('.bar.ok')).toContainText('נחתם וננעל');
  await page.goto('./?nosw#verify'); await expect(page.locator('.bar').first()).not.toHaveClass(/bad/); await expect(page.locator('.card').first()).toContainText('נבדקו 2');
  // אין שום שם גלוי במסד הנתונים
  const raw = await page.evaluate(async () => { const d = await db(); const all = st => new Promise(r => { const q = d.transaction(st).objectStore(st).getAll(); q.onsuccess = () => r(q.result); }); return JSON.stringify([await all('docs'), await all('kv')]); }); expect(raw).not.toContain('עובד לדוגמה'); expect(raw).not.toContain('מפעל לדוגמה');
  // שינוי אחרי חתימה מתגלה
  await page.evaluate(async () => { const f = [...S.docs.values()].find(d => d.kind === 'f'); f.risks[0].level = 'low'; await putRaw(f); }); await page.goto('./?nosw#home'); await expect(page.locator('#vbar')).toHaveClass(/bad/);
});
test('נעילה דורשת עובד ומנהל או קבלן', async ({ page }) => {
  await setup(page); await newSite(page, 'א', 'industry'); await page.locator('summary', { hasText: 'תבניות' }).click(); await page.locator('.tgm', { hasText: 'משרדים' }).first().click(); await expect(page.locator('.tg.on')).toBeVisible(); await page.goto('./?nosw#home'); await page.locator('.tile').click(); await page.locator('.tile').click(); await B(page, 'טופס לעובד').click(); await page.getByRole('tab', { name: 'חתימות' }).click(); await page.click('#lockForm'); await expect(page.locator('dialog')).toContainText('חתימת מנהל או קבלן');
});
test('חקלאות: ענף. תעשייה: מחלקה. הסתרה לא מוחקת', async ({ page }) => {
  await setup(page); await newSite(page, 'קיבוץ לדוגמה', 'farm'); await expect(page.locator('.st').first()).toHaveText('ענפים באתר'); await page.locator('.tgm', { hasText: 'רפת חלב' }).click(); await expect(page.locator('.tg.on')).toHaveCount(1); await page.locator('.tgm', { hasText: 'מכבסה' }).click(); await expect(page.locator('.tg.on')).toHaveCount(2);
  await page.locator('.tg.on .tgm', { hasText: 'מכבסה' }).click(); await expect(page.locator('.tg.on')).toHaveCount(1); await page.goto('./?nosw#home'); await page.locator('.tile').click(); await expect(page.locator('.tile')).toHaveCount(1); await B(page, 'הרכב האתר (מנהל)').click(); await page.selectOption('#sector', 'industry'); await expect(page.locator('.st').first()).toHaveText('מחלקות באתר');
});
test('AI: טיוטה לא נכנסת לטופס בלי אישור, ולא נשלחים שמות', async ({ page }) => {
  let sent = ''; await page.route(/api\.anthropic\.com/, r => { if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } }); sent = r.request().postData(); const o = { icons: ['solder', 'circuit-board', '<x>'], ask: ['באילו חומרים?'], risks: [{ type: 'burns', level: 'high', like: 'medium', cause: 'מלחם חם <img src=x onerror=alert(1)>', prevent: 'מחזירים למעמד', ppe: ['heatgloves', 'nope'] }, { type: 'zzz', name: 'אדים', level: 'x', cause: 'עשן', prevent: 'יניקה', ppe: [] }] }; r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(o) }] }) }); });
  await setup(page); await page.goto('./?nosw#settings'); await page.fill('#aik', 'sk-ant-' + 'a'.repeat(40)); await page.click('#aiSave'); await expect(page.locator('#aicard')).toContainText('פעיל במכשיר'); await page.goto('./?nosw#home'); await newSite(page, 'שם סודי בעמ', 'industry');
  await B(page, 'מחלקה חדשה').click(); await page.fill('#dn', 'הלחמה'); await page.fill('#dd', 'מלחימים כרטיסים'); await expect(page.locator('dialog .icp button.on')).toBeVisible(); await B(page, 'יצירה').click(); await page.click('#aiGo'); await expect(page.locator('.risk.draft')).toHaveCount(2); expect(sent).not.toContain('שם סודי'); expect(sent).toContain('הלחמה');
  await B(page, 'לתצוגת הטופס').click(); await expect(B(page, 'טופס לעובד')).toBeDisabled(); await B(page, /^עריכה$/).click(); await B(page, /^אישור$/).first().click(); await expect(page.locator('.risk.draft')).toHaveCount(1); await B(page, 'לתצוגת הטופס').click(); await expect(page.locator('.risk')).toHaveCount(1); await expect(B(page, 'טופס לעובד')).toBeEnabled();
  expect(await page.evaluate(async () => (await (await makeBackup()).text()).includes('sk-ant'))).toBe(false);
});
test('קישור למנהל: רק מה שסומן, בלי עובדים, ונפתח בלי סיסמה', async ({ page, browser }) => {
  await signedForm(page); const sid = await page.evaluate(() => sites()[0].id); await page.goto('./?nosw#link/' + sid); await expect(page.locator('#cp')).toBeVisible(); const url = await page.evaluate(() => packLink(shareData(sites()[0])));
  const c = await browser.newContext(), p = await c.newPage(); await p.goto(url.replace('#v', '?nosw#v')); await expect(p.locator('h1')).toHaveText('מחסן'); await expect(p.locator('.risk')).toHaveCount(6); const all = await p.content(); expect(all).not.toContain('עובד לדוגמה'); expect(all).not.toContain('קבלן לדוגמה'); await p.click('#vp'); await expect(p.locator('.paper')).toContainText('תעודת זהות'); expect(await p.evaluate(async () => (await indexedDB.databases()).length)).toBe(0);
  await p.goto(url.replace('#v', '?nosw&x#v').slice(0, -30)); await expect(p.locator('h2').first()).toHaveText('הקישור לא נפתח'); await c.close();
});
test('גוגל: מכשיר שני, מיזוג בלי דריסה, הכול מוצפן', async ({ page, browser }) => {
  const D = {}; await fakeDrive(page.context(), D); await signedForm(page); await login(page); await page.evaluate(() => gSync(askPw)); const dump = JSON.stringify(D.files); for (const x of ['עובד לדוגמה', 'מפעל לדוגמה', 'קבלן לדוגמה']) expect(dump).not.toContain(x); expect(D.files.some(f => f.appProperties.wrs === 'data')).toBe(true);
  await page.goto('./?nosw#home'); await expect(page.locator('#vbar')).toHaveClass(/ok/);
  const c = await browser.newContext(); await fakeDrive(c, D); const p = await c.newPage(); await p.goto('./?nosw'); await p.evaluate(() => { localStorage.setItem('wrs:g', JSON.stringify({ n: 'abc', act: 'join', at: Date.now(), back: '#home' })); location.hash = 'state=wrs-abc&access_token=x&expires_in=3600&scope=' + encodeURIComponent(G_SCOPE); }); await p.reload(); await p.fill('#pw', PW); await B(p, 'פתיחה').click(); await expect(p.locator('.tile')).toContainText('מפעל לדוגמה', { timeout: 20000 }); expect(p.url()).not.toContain('access_token');
  // כל מכשיר מוסיף מחלקה אחרת. שתיהן נשארות
  await p.evaluate(async () => { const s = get(sites()[0].id); s.depts.push(fromLib(LIB_IND.find(x => x.id === 'i_cnc'))); await put(s); await gSync(); }); await page.evaluate(async () => { const s = get(sites()[0].id); s.depts.push(fromLib(LIB_IND.find(x => x.id === 'i_weld'))); await put(s); await gSync(); }); await p.evaluate(() => gSync());
  for (const q of [page, p]) expect((await q.evaluate(() => visible(sites()[0]).map(d => d.name))).sort()).toEqual(['מחסן', 'ריתוך ומסגרות', 'עיבוד שבבי'].sort());
  // תקלה בגוגל: המידע נשאר, והפס לא ירוק
  D.fail = true; await page.evaluate(async () => { const s = get(sites()[0].id); s.name = 'שם חדש'; await put(s); await gSync().catch(() => {}); }); await page.goto('./?nosw#verify'); await expect(page.locator('.bar').first()).toHaveClass(/wait/); D.fail = false; await page.evaluate(() => gSync()); await page.goto('./?nosw#home'); await expect(page.locator('#vbar')).toHaveClass(/ok/); await c.close();
});
test('גוגל: מפתח שחזור פותח אחרי שכחת סיסמה', async ({ page, browser }) => {
  const D = {}; await fakeDrive(page.context(), D); await signedForm(page); await login(page); await page.evaluate(async () => { await gSync(askPw); await gRecoverySave(); });
  const c = await browser.newContext(); await fakeDrive(c, D); const p = await c.newPage(); await p.goto('./?nosw'); await p.evaluate(() => { localStorage.setItem('wrs:g', JSON.stringify({ n: 'abc', act: 'recover', at: Date.now(), back: '#home' })); location.hash = 'state=wrs-abc&access_token=x&expires_in=3600&scope=' + encodeURIComponent(G_SCOPE); }); await p.reload(); await p.fill('#pw1', 'סיסמה חדשה לגמרי'); await p.fill('#pw2', 'סיסמה חדשה לגמרי'); await B(p, 'שמירת הסיסמה').click(); await expect(p.locator('.tile')).toContainText('מפעל לדוגמה', { timeout: 20000 }); await expect.poll(() => p.evaluate(() => G.state)).toBe('ok'); await page.evaluate(() => gSync()); expect(await page.evaluate(() => unwrapRaw(V.meta, 'סיסמה חדשה לגמרי').then(() => true, () => false))).toBe(true); await c.close();
});
test('גיבוי מוצפן ושחזור במכשיר אחר, נעילה בסיסמה', async ({ page, browser }, info) => {
  await signedForm(page); const text = await page.evaluate(async () => (await makeBackup()).text()); expect(text).not.toContain('עובד לדוגמה'); const f = info.outputPath('b.wrsbak'); fs.writeFileSync(f, text);
  const c = await browser.newContext(), p = await c.newPage(); await p.goto('./?nosw'); const ch = p.waitForEvent('filechooser'); await B(p, 'יש לי קובץ גיבוי').click(); await (await ch).setFiles(f); await p.fill('#pw', 'לא נכון בכלל'); await B(p, 'פתיחה').click(); await expect(p.locator('dialog')).toContainText('הסיסמה לא נכונה'); await B(p, 'הבנתי').click();
  const c2 = p.waitForEvent('filechooser'); await B(p, 'יש לי קובץ גיבוי').click(); await (await c2).setFiles(f); await p.fill('#pw', PW); await B(p, 'פתיחה').click(); await p.locator('dialog .btn', { hasText: 'שחזור' }).click(); await expect(p.locator('.tile')).toContainText('טופס אחד'); await p.goto('./?nosw#settings'); await p.check('#lock'); await expect(p.locator('.toast')).toContainText('מהפתיחה הבאה'); await p.goto('./?nosw&2#home'); await expect(p.locator('h1')).toHaveText('האפליקציה נעולה'); await p.fill('#pw', PW); await p.locator('form .btn.pri').click(); await expect(p.locator('.tile')).toBeVisible({ timeout: 20000 }); await c.close();
});
test('טופס בשתי שפות ו-PDF', async ({ page }, info) => {
  await signedForm(page); await page.click('#pv'); await expect(page.locator('.paper')).toHaveCount(2); await expect(page.locator('.paper').nth(1)).toHaveAttribute('lang', 'th'); const size = await page.evaluate(async () => { const f = get(forms()[0].id); const b = await makePdf(papers({ ...f, tr: {} })); const t = await b.text(); return [b.size, t.slice(0, 5), (t.match(/\/Type\/Page\//g) || []).length]; }); expect(size[1]).toBe('%PDF-'); expect(size[0]).toBeGreaterThan(50000); expect(size[2]).toBeGreaterThanOrEqual(2);
});
test('טעינת קובץ אתר נוסף ולא דורס', async ({ page }, info) => {
  await setup(page); const f = info.outputPath('s.json'); fs.writeFileSync(f, JSON.stringify({ kind: 'wrs-site', v: 1, site: { name: 'אתר מקובץ', sector: 'industry', depts: [{ name: 'תחנה 1', icon: 'sew', risks: [{ type: 'fall', level: 'high', cause: 'גורם', prevent: 'פעולה', ppe: ['shoes'] }] }], tr: { 'גורם': { ar: 'سبب' } } } }));
  for (let i = 1; i < 3; i++) { await page.goto('./?nosw#home'); const ch = page.waitForEvent('filechooser'); await B(page, 'טעינת אתר מקובץ').click(); await (await ch).setFiles(f); await page.locator('dialog .btn', { hasText: 'טעינה' }).click(); await expect(page.locator('.tile')).toContainText('תחנה 1'); } await page.goto('./?nosw#home'); await expect(page.locator('.tile')).toHaveCount(2);
});
test('נפתח בלי אינטרנט', async ({ page, context }) => { await page.goto('./'); await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForFunction(async () => (await caches.keys()).some(k => k.startsWith('wrs-'))); await context.setOffline(true); await page.reload(); await expect(page.locator('h2')).toHaveText('ברוכים הבאים'); await expect(page.locator('footer')).toContainText('גרסה 1.0.1'); });
test('אין גלילה לצד', async ({ page }) => { await signedForm(page); const sid = await page.evaluate(() => sites()[0].id), did = await page.evaluate(() => sites()[0].depts[0].id); for (const x of ['home', 'site/' + sid, 'admin/' + sid, `edit/${sid}/${did}`, `dept/${sid}/${did}`, 'settings', 'help', 'link/' + sid]) { await page.goto('./?nosw#' + x); await page.waitForTimeout(150); expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), x).toBeLessThanOrEqual(0); } });
/* שיתוף: מדמים תפריט שיתוף של המכשיר, כולל סגירה בלי בחירה */
const fakeShare = (p, o) => p.addInitScript(o => { window.__log = []; navigator.canShare = () => true; navigator.share = async d => { __log.push(['share', d.files[0].name, d.files[0].size]); if (o.closed) throw new DOMException('x', 'AbortError'); if (o.no) throw new DOMException('x', 'NotAllowedError'); }; window.print = () => __log.push(['print']); const c = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) { __log.push(['save', this.download]); return c.call(this); } __log.push(['open', this.href]); }; Object.defineProperty(navigator, 'userAgent', { get: () => o.ua }); }, o);
const UA = { mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605', iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/605' };
const log = p => p.evaluate(() => __log);
async function openPdf(p) { await p.click('#pv'); await p.click('#pdf'); await expect(p.locator('dialog #oSave')).toBeVisible({ timeout: 30000 }); }
test('PDF במק: שמירה, הדפסה, WhatsApp ומייל, והקובץ נשאר זמין', async ({ page }) => {
  await fakeShare(page, { ua: UA.mac, closed: true }); await signedForm(page); await openPdf(page); await expect(page.locator('dialog')).toContainText('הטופס עוד לא ננעל');
  const d = page.waitForEvent('download'); await page.click('#oSave'); const file = fs.readFileSync(await (await d).path()); expect(file.subarray(0, 5).toString()).toBe('%PDF-'); expect(file.length).toBeGreaterThan(50000);
  await page.click('#oPrint'); await page.click('#oWa'); await expect(page.locator('#pdfst')).toContainText('צרפו אותו'); await page.click('#oMail'); await page.click('#oShare'); await expect(page.locator('#pdfst')).toContainText('הקובץ עדיין כאן');
  const L = await log(page); expect(L.map(x => x[0])).toEqual(['save', 'print', 'save', 'open', 'save', 'open', 'share']); expect(L[0][1]).toMatch(/^תמצית סיכונים עובד לדוגמה .*\.pdf$/); expect(L[3][1]).toMatch(/^https:\/\/wa\.me\/\?text=/); expect(L[5][1]).toMatch(/^mailto:\?subject=/); expect(decodeURIComponent(L[3][1] + L[5][1])).not.toContain('עובד לדוגמה');
  await page.keyboard.press('Escape'); await expect(page.locator('dialog')).toHaveCount(0); await expect(page.locator('.pv')).toBeVisible(); await page.keyboard.press('Escape'); await expect(page.locator('.pv')).toHaveCount(0);
});
test('PDF באייפון: הקובץ עובר לתפריט השיתוף. אם נחסם, הוא יורד', async ({ page }) => {
  await fakeShare(page, { ua: UA.iphone, no: true }); await signedForm(page); await openPdf(page); await expect(page.locator('#oWa')).toHaveCount(0); await page.click('#oShare'); await expect(page.locator('#pdfst')).toContainText('ירד לתיקיית ההורדות'); const L = await log(page); expect(L.map(x => x[0])).toEqual(['share', 'save']); expect(L[0][2]).toBeGreaterThan(50000);
});
test('כפתור בית: בכל מסך, ובתצוגת הטופס בלי לאבד נתונים', async ({ page }) => {
  await signedForm(page); const [sid, did, fid] = await page.evaluate(() => [sites()[0].id, sites()[0].depts[0].id, forms()[0].id]);
  for (const x of ['site/' + sid, 'admin/' + sid, `edit/${sid}/${did}`, `dept/${sid}/${did}`, 'form/' + fid, 'history/' + sid, 'link/' + sid, 'settings', 'verify', 'help']) { await page.goto('./?nosw#' + x); await page.click('#home'); await expect(page.locator('#vbar'), x).toBeVisible(); }
  await expect(page.locator('#home')).toHaveCount(0); await page.goto('./?nosw#form/' + fid); await page.fill('#wname', 'שם מעודכן'); await page.click('#home'); await expect(page.locator('#vbar')).toBeVisible(); await expect.poll(() => page.evaluate(() => forms()[0].worker.name)).toBe('שם מעודכן');
  await page.goto('./?nosw#form/' + fid); await page.click('#pv'); await page.click('#pvh'); await expect(page.locator('#vbar')).toBeVisible(); await expect(page.locator('.pv')).toHaveCount(0);
});
test('תצוגה במסך רחב: כל הכפתורים מעל הדף', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop'); await page.setViewportSize({ width: 3410, height: 1300 }); await signedForm(page); await page.click('#pv'); const s = await page.locator('.paper').first().boundingBox(); for (const id of ['pvx', 'pvh', 'pvp', 'pdf']) { const b = await page.locator('#' + id).boundingBox(); expect(b.x).toBeGreaterThanOrEqual(s.x - 20); expect(b.x + b.width).toBeLessThanOrEqual(s.x + s.width + 20); }
});
