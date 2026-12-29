// תמצית סיכונים לעובד – עבודה בלי קליטה (מטמון קודם, רשת אחר כך)
// חשוב: לעדכן את VERSION כאן ואת APP_VERSION ב-app.js יחד בכל שינוי.
const VERSION = '1.1.0';
const CACHE = 'wrs-' + VERSION;
const FILES = [
  './', 'index.html', 'styles.css', 'lib-data.js', 'icons.js', 'library.js', 'store.js', 'google.js', 'ai.js', 'form.js', 'share.js', 'scan.js', 'attach.js', 'station.js', 'app.js', 'manifest.webmanifest',
  'vendor/html2canvas.min.js', 'vendor/pdf.min.js', 'vendor/pdf.worker.min.js', 'icons/logo.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-64.png'
];
const SCOPE = self.registration.scope;

/* גיבוי שני לקבצי האפליקציה ב-IndexedDB.
   האפליקציה הראשית באותו דומיין מוחקת בכל עדכון את כל המטמונים (caches) של הדומיין, כולל שלנו.
   היא לא נוגעת ב-IndexedDB, לכן משם אפשר תמיד לפתוח את האפליקציה גם בלי קליטה.
   מגרסה 1.3.2 כל קובץ נשמר עם מספר הגרסה במפתח ('1.3.2:app.js'). כך גרסה חדשה שממתינה לאישור
   לא מחליפה את הקבצים של הגרסה שפועלת עכשיו. גרסאות ישנות נמחקות רק כשהגרסה החדשה נכנסת לפעולה. */
const K = f => VERSION + ':' + f;
const SHELL_DB = 'wrs-shell';
function shellDb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(SHELL_DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('files');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function shellPut(entries) {
  const db = await shellDb();
  await new Promise((res, rej) => {
    const tx = db.transaction('files', 'readwrite'); const st = tx.objectStore('files');
    for (const [k, v] of entries) st.put(v, K(k));
    tx.oncomplete = res; tx.onerror = () => rej(tx.error);
  });
  db.close();
}
async function shellGet(key) {
  const db = await shellDb();
  const v = await new Promise(res => { const q = db.transaction('files').objectStore('files').get(K(key)); q.onsuccess = () => res(q.result); q.onerror = () => res(null); });
  db.close();
  return v ? new Response(v.body, { headers: { 'Content-Type': v.type } }) : null;
}
// מוחק מהגיבוי השני קבצים של גרסאות אחרות (וגם של 1.3.1, שנשמרו בלי מספר גרסה). רק אחרי שהגרסה הזו פעילה.
async function shellPrune() {
  const db = await shellDb();
  await new Promise(res => {
    const tx = db.transaction('files', 'readwrite'), q = tx.objectStore('files').openCursor();
    q.onsuccess = () => { const c = q.result; if (!c) return; if (!String(c.key).startsWith(VERSION + ':')) c.delete(); c.continue(); };
    tx.oncomplete = tx.onerror = tx.onabort = () => res();
  });
  db.close();
}
async function shellAll() {
  const db = await shellDb();
  const out = await new Promise(res => {
    const list = []; const q = db.transaction('files').objectStore('files').openCursor();
    q.onsuccess = () => { const c = q.result; if (!c) return res(list); if (String(c.key).startsWith(VERSION + ':')) list.push([String(c.key).slice(VERSION.length + 1), c.value]); c.continue(); };
    q.onerror = () => res(list);
  });
  db.close();
  return out;
}

async function precache() {
  const cache = await caches.open(CACHE);
  await cache.addAll(FILES.map(u => new Request(u, { cache: 'reload' })));
  const entries = [];
  for (const f of FILES) {
    const r = await cache.match(f); if (!r) continue;
    entries.push([f, { body: await r.blob(), type: r.headers.get('Content-Type') || '' }]);
  }
  await shellPut(entries);
}
// אם המטמון נמחק מבחוץ, בונים אותו מחדש מהגיבוי ב-IndexedDB (עובד גם בלי קליטה)
async function restoreCache() {
  if (await caches.has(CACHE) && await (await caches.open(CACHE)).match('index.html')) return;
  const all = await shellAll();
  if (!all.length) { await precache().catch(() => {}); return; }
  const cache = await caches.open(CACHE);
  for (const [k, v] of all) await cache.put(k, new Response(v.body, { headers: { 'Content-Type': v.type } }));
}

self.addEventListener('install', e => {
  // בהתקנה ראשונה נכנסים מיד; בעדכון מחכים שהעובד יקיש על „רענון”
  e.waitUntil(precache().then(() => { if (!self.registration.active) return self.skipWaiting(); }));
});

self.addEventListener('activate', e => {
  // מוחקים רק מטמונים של האפליקציה הזו (wrs-), אף פעם לא של אפליקציות אחרות באותו דומיין
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('wrs-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => shellPrune().catch(() => {}))
    .then(() => self.clients.claim()));
});

self.addEventListener('message', e => {
  if (e.data === 'skipWaiting') self.skipWaiting();
  if (e.data === 'ensureCache') e.waitUntil(restoreCache().catch(() => {}));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || !req.url.startsWith(SCOPE)) return;
  const url = new URL(req.url);
  const key = req.mode === 'navigate' ? 'index.html' : url.pathname.slice(new URL(SCOPE).pathname.length) || './';
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(key, { ignoreSearch: true });
    if (hit) return hit;
    // המטמון חסר (למשל נמחק ע״י אפליקציה אחרת): קודם הגיבוי ב-IndexedDB, אחר כך רשת
    const saved = await shellGet(key).catch(() => null);
    if (saved) { e.waitUntil(restoreCache().catch(() => {})); return saved; }
    try {
      const res = await fetch(req);
      if (res.ok && res.type === 'basic') cache.put(key, res.clone());
      return res;
    } catch (err) {
      // דף האפליקציה מחזירים רק לניווט. קובץ אחר שחסר נכשל כרגיל (ולא מקבל דף HTML במקום קוד)
      if (req.mode !== 'navigate') return Response.error();
      return (await cache.match('index.html')) || (await shellGet('index.html').catch(() => null)) || Response.error();
    }
  })());
});
