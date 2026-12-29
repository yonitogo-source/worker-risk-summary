/* סריקת מסמך: זיהוי פינות, יישור ושיפור. הכול במכשיר. הלוגיקה זהה לסורק של צ'ק ליסט הבטיחות */
'use strict';
function mkCanvas(w, hh) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(hh)); return c; }
const freeCanvas = c => { if (c) c.width = c.height = 0; };

// נייר בהיר על רקע כהה: סף אוטומטי, האזור הבהיר הגדול ביותר, וארבע הנקודות הקיצוניות שלו
function detectDoc(c) {
  const W = c.width, H = c.height, k = Math.min(1, 360 / Math.max(W, H)), w = Math.max(1, Math.round(W * k)), hh = Math.max(1, Math.round(H * k));
  const t = mkCanvas(w, hh), g = t.getContext('2d'); g.filter = 'blur(2px)'; g.drawImage(c, 0, 0, w, hh);
  const d = g.getImageData(0, 0, w, hh).data, N = w * hh, lum = new Uint8Array(N), hist = new Array(256).fill(0);
  for (let i = 0; i < N; i++) { const v = (d[i * 4] * .299 + d[i * 4 + 1] * .587 + d[i * 4 + 2] * .114) | 0; lum[i] = v; hist[v]++; }
  let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sB = 0, wB = 0, best = 0, th = 128;
  for (let i = 0; i < 256; i++) { wB += hist[i]; if (!wB) continue; const wF = N - wB; if (!wF) break; sB += i * hist[i]; const v = wB * wF * (sB / wB - (sum - sB) / wF) ** 2; if (v > best) { best = v; th = i; } }
  const seen = new Uint8Array(N); let big = null;
  for (let s = 0; s < N; s++) {
    if (seen[s] || lum[s] <= th) continue;
    const stack = [s], reg = []; seen[s] = 1;
    while (stack.length) { const p = stack.pop(); reg.push(p); const x = p % w, y = (p / w) | 0; for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < hh - 1 ? p + w : -1]) if (q >= 0 && !seen[q] && lum[q] > th) { seen[q] = 1; stack.push(q); } }
    if (!big || reg.length > big.length) big = reg;
  }
  if (!big || big.length < N * .12 || big.length > N * .97) return [[W * .06, H * .06], [W * .94, H * .06], [W * .94, H * .94], [W * .06, H * .94]];
  let tl, tr, br, bl, a = Infinity, b = -Infinity, cc = -Infinity, dd = Infinity;
  for (const p of big) { const x = p % w, y = (p / w) | 0; if (x + y < a) { a = x + y; tl = [x, y]; } if (x + y > b) { b = x + y; br = [x, y]; } if (x - y > cc) { cc = x - y; tr = [x, y]; } if (x - y < dd) { dd = x - y; bl = [x, y]; } }
  return [tl, tr, br, bl].map(([x, y]) => [x / k, y / k]);
}
function solveHomography(src, dst) {
  const A = [], B = [];
  for (let i = 0; i < 4; i++) { const [x, y] = dst[i], [u, v] = src[i]; A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); B.push(u); A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); B.push(v); }
  for (let i = 0; i < 8; i++) {
    let m = i; for (let r = i + 1; r < 8; r++) if (Math.abs(A[r][i]) > Math.abs(A[m][i])) m = r;
    [A[i], A[m]] = [A[m], A[i]]; [B[i], B[m]] = [B[m], B[i]];
    for (let r = 0; r < 8; r++) { if (r === i) continue; const f = A[r][i] / A[i][i]; for (let c = i; c < 8; c++) A[r][c] -= f * A[i][c]; B[r] -= f * B[i]; }
  }
  return B.map((b, i) => b / A[i][i]);
}
function warpDoc(img, q) {
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  let W = Math.max(dist(q[0], q[1]), dist(q[3], q[2])), H = Math.max(dist(q[0], q[3]), dist(q[1], q[2]));
  if (W < 20 || H < 20) throw new Error('הפינות קרובות מדי זו לזו');
  const k = Math.min(1, 2200 / Math.max(W, H)); W = Math.round(W * k); H = Math.round(H * k);
  const m = solveHomography(q, [[0, 0], [W, 0], [W, H], [0, H]]); if (!m.every(Number.isFinite)) throw new Error('לא ניתן ליישר לפי הפינות האלה');
  const sd = img.getContext('2d').getImageData(0, 0, img.width, img.height).data, SW = img.width, SH = img.height;
  const out = mkCanvas(W, H), g = out.getContext('2d'), od = g.createImageData(W, H), o = od.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const z = m[6] * x + m[7] * y + 1, u = (m[0] * x + m[1] * y + m[2]) / z, v = (m[3] * x + m[4] * y + m[5]) / z;
    const x0 = Math.max(0, Math.min(SW - 2, u | 0)), y0 = Math.max(0, Math.min(SH - 2, v | 0)), fx = Math.min(1, Math.max(0, u - x0)), fy = Math.min(1, Math.max(0, v - y0)), i = (y0 * SW + x0) * 4, j = (y * W + x) * 4;
    for (let c = 0; c < 3; c++) { const a = sd[i + c] * (1 - fx) + sd[i + 4 + c] * fx, b = sd[i + SW * 4 + c] * (1 - fx) + sd[i + SW * 4 + 4 + c] * fx; o[j + c] = a * (1 - fy) + b * fy; }
    o[j + 3] = 255;
  }
  g.putImageData(od, 0, 0); return out;
}
function enhanceDoc(src, mode) {
  const W = src.width, H = src.height, out = mkCanvas(W, H), g = out.getContext('2d'); g.drawImage(src, 0, 0);
  if (mode === 'original') return out;
  const id = g.getImageData(0, 0, W, H), d = id.data;
  if (mode === 'bw') {
    const L = new Float32Array(W * H), I = new Float64Array((W + 1) * (H + 1));
    for (let i = 0; i < W * H; i++) L[i] = d[i * 4] * .299 + d[i * 4 + 1] * .587 + d[i * 4 + 2] * .114;
    for (let y = 0; y < H; y++) { let row = 0; for (let x = 0; x < W; x++) { row += L[y * W + x]; I[(y + 1) * (W + 1) + x + 1] = I[y * (W + 1) + x + 1] + row; } }
    const s = Math.max(8, Math.round(Math.max(W, H) / 24));
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const x1 = Math.max(0, x - s), x2 = Math.min(W, x + s), y1 = Math.max(0, y - s), y2 = Math.min(H, y + s);
      const sm = I[y2 * (W + 1) + x2] - I[y1 * (W + 1) + x2] - I[y2 * (W + 1) + x1] + I[y1 * (W + 1) + x1], v = L[y * W + x] * (x2 - x1) * (y2 - y1) < sm * .87 ? 0 : 255, i = (y * W + x) * 4;
      d[i] = d[i + 1] = d[i + 2] = v;
    }
  } else {   // מסיר צללים: מחלק ברקע הנייר המשוער ומחזק את הניגוד
    const small = mkCanvas(Math.max(8, W / 28), Math.max(8, H / 28)); small.getContext('2d').drawImage(src, 0, 0, small.width, small.height);
    const big = mkCanvas(W, H), bg = big.getContext('2d'); bg.filter = 'blur(12px)'; bg.drawImage(small, 0, 0, W, H); const b = bg.getImageData(0, 0, W, H).data;
    for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) { const v = (d[i + c] / Math.max(30, b[i + c]) * 255 - 28) * 1.18; d[i + c] = v < 0 ? 0 : v > 255 ? 255 : v; }
    freeCanvas(big);
  }
  g.putImageData(id, 0, 0); return out;
}

