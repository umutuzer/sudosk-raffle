// Lines a photo up with the blank card by its whole printed pattern (text, lines, boxes), so it works for
// any card design and still works when thick pens hide the boxes. No libraries: FAST corners, rotated
// binary descriptors, a robust perspective fit, then a gentle bend for paper that is not flat.
const med = a => { a = Array.from(a).sort((x, y) => x - y); return a[a.length >> 1] ?? 0; };
const STEP = 1.2, LEVELS = 9, EDGE = 20, TURNS = 32;
const rng = s => () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };

export function grayOf({ data: D, width: w, height: h }) { const g = new Uint8Array(w * h); for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (D[j] * 77 + D[j + 1] * 150 + D[j + 2] * 29) >> 8; return g; }
function slide(a, w, h, r, pick) { // running max or min, rows then columns
  const o = new Float32Array(a.length), z = new Float32Array(a.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = a[y * w + x]; for (let k = Math.max(0, x - r); k <= Math.min(w - 1, x + r); k++) m = pick(m, a[y * w + k]); o[y * w + x] = m; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = o[y * w + x]; for (let k = Math.max(0, y - r); k <= Math.min(h - 1, y + r); k++) m = pick(m, o[k * w + x]); z[y * w + x] = m; }
  return z;
}
export function evenLight(g, w, h) { // removes shadows and uneven light: paper becomes ~235 everywhere
  const q = Math.max(2, Math.round(Math.max(w, h) / 420)), W = Math.ceil(w / q), H = Math.ceil(h / q); let m = new Float32Array(W * H);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = ((y / q) | 0) * W + ((x / q) | 0); if (g[y * w + x] > m[i]) m[i] = g[y * w + x]; }
  m = slide(slide(m, W, H, 4, Math.max), W, H, 4, Math.min);
  for (let t = 0; t < 2; t++) { const o = new Float32Array(m.length); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0, n = 0; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const X = x + a, Y = y + b; if (X >= 0 && Y >= 0 && X < W && Y < H) { s += m[Y * W + X]; n++; } } o[y * W + x] = s / n; } m = o; }
  const o = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) { const fy = Math.min(H - 1, Math.max(0, (y + .5) / q - .5)), Y = Math.min(H - 2, fy | 0), v = fy - Y; for (let x = 0; x < w; x++) { const fx = Math.min(W - 1, Math.max(0, (x + .5) / q - .5)), X = Math.min(W - 2, fx | 0), u = fx - X, i = Y * W + X; const b = (m[i] * (1 - u) + m[i + 1] * u) * (1 - v) + (m[i + W] * (1 - u) + m[i + W + 1] * u) * v; o[y * w + x] = Math.min(255, g[y * w + x] / Math.max(b, 12) * 235); } }
  return o;
}
function resize(g, w, h, W, H) { const o = new Uint8Array(W * H), sx = w / W, sy = h / H; for (let y = 0; y < H; y++) { const fy = Math.min(h - 1.001, Math.max(0, (y + .5) * sy - .5)), Y = fy | 0, v = fy - Y; for (let x = 0; x < W; x++) { const fx = Math.min(w - 1.001, Math.max(0, (x + .5) * sx - .5)), X = fx | 0, u = fx - X, i = Y * w + X; o[y * W + x] = (g[i] * (1 - u) + g[i + 1] * u) * (1 - v) + (g[i + w] * (1 - u) + g[i + w + 1] * u) * v + .5; } } return o; }
function soften(g, w, h) { const t = new Uint16Array(w * h), o = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, a = i - (x > 1 ? 2 : x), b = i - (x > 0 ? 1 : 0), c = i + (x < w - 1 ? 1 : 0), d = i + (x < w - 2 ? 2 : w - 1 - x); t[i] = g[a] + 4 * g[b] + 6 * g[i] + 4 * g[c] + g[d]; } for (let y = 0; y < h; y++) { const a = Math.max(0, y - 2) * w, b = Math.max(0, y - 1) * w, c = y * w, d = Math.min(h - 1, y + 1) * w, e = Math.min(h - 1, y + 2) * w; for (let x = 0; x < w; x++) o[c + x] = (t[a + x] + 4 * t[b + x] + 6 * t[c + x] + 4 * t[d + x] + t[e + x]) >> 8; } return o; }

const RINGS = [[0, -3], [1, -3], [2, -2], [3, -1], [3, 0], [3, 1], [2, 2], [1, 3], [0, 3], [-1, 3], [-2, 2], [-3, 1], [-3, 0], [-3, -1], [-2, -2], [-1, -3]];
function corners(g, w, h, t, quota) {
  const O = RINGS.map(([x, y]) => y * w + x), S = new Uint16Array(w * h), list = [];
  for (let y = EDGE; y < h - EDGE; y++) for (let x = EDGE, i = y * w + x; x < w - EDGE; x++, i++) {
    const c = g[i], hi = c + t, lo = c - t; let b = true, d = true;
    for (let k = 0; k < 8 && (b || d); k += 2) { const p = g[i + O[k]], q = g[i + O[k + 8]]; if (p <= hi && q <= hi) b = false; if (p >= lo && q >= lo) d = false; }
    if (!b && !d) continue; let best = 0;
    for (const sg of [b ? 1 : 0, d ? -1 : 0]) { if (!sg) continue; let run = 0, s = 0; for (let k = 0; k < 25; k++) { const v = (g[i + O[k & 15]] - c) * sg - t; if (v > 0) { run++; s += v; if (run >= 9 && s > best) best = s; } else { run = 0; s = 0; } } }
    if (best) S[i] = Math.min(65535, best);
  }
  const C = 36, gw = Math.ceil(w / C), B = new Map();
  for (let y = EDGE; y < h - EDGE; y++) for (let x = EDGE, i = y * w + x; x < w - EDGE; x++, i++) { const s = S[i]; if (!s || s < S[i - 1] || s <= S[i + 1] || s < S[i - w] || s <= S[i + w] || s < S[i - w - 1] || s <= S[i + w + 1] || s < S[i - w + 1] || s <= S[i + w - 1]) continue; const k = ((y / C) | 0) * gw + ((x / C) | 0); if (!B.has(k)) B.set(k, []); B.get(k).push([s, x, y]); }
  // half of the points are simply the strongest (the print), the rest are spread evenly over the picture
  const all = []; for (const b of B.values()) { b.sort((p, q) => q[0] - p[0]); all.push(...b); } if (t > 12 && all.length < quota * .5) return corners(g, w, h, 11, quota);
  all.sort((p, q) => q[0] - p[0]); const used = new Set(all.slice(0, quota >> 1)); list.push(...used); for (const [k, b] of B) B.set(k, b.filter(p => !used.has(p)));
  for (let r = 0; list.length < quota; r++) { let any = false; const round = []; for (const b of B.values()) if (b.length > r) { any = true; round.push(b[r]); } if (!any) break; round.sort((p, q) => q[0] - p[0]); for (const p of round) if (list.length < quota) list.push(p); }
  return list;
}
const PAIRS = (() => { const r = rng(20270101), n = () => { let v; do v = Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(6.283185 * r()) * 6.1; while (Math.abs(v) > 13); return v; }; const P = []; while (P.length < 256) { const a = [n(), n(), n(), n()]; if (Math.hypot(a[0] - a[2], a[1] - a[3]) > 3 && Math.hypot(a[0], a[1]) < 14.5 && Math.hypot(a[2], a[3]) < 14.5) P.push(a); } return Array.from({ length: TURNS }, (_, k) => { const t = k / TURNS * 6.283185, c = Math.cos(t), s = Math.sin(t); return P.flatMap(([a, b, d, e]) => [Math.round(a * c - b * s), Math.round(a * s + b * c), Math.round(d * c - e * s), Math.round(d * s + e * c)]); }); })();
const HALF = Array.from({ length: 31 }, (_, i) => Math.floor(Math.sqrt(15.5 * 15.5 - (i - 15) ** 2)));
export function features(gray, w, h, total = 4600) {
  const X = [], Y = [], L = [], A = [], D = []; let sum = 0; for (let l = 0; l < LEVELS; l++) sum += Math.pow(1 / STEP, l);
  let g = gray, W = w, H = h;
  for (let l = 0; l < LEVELS; l++) {
    if (l) { const nW = Math.round(w / Math.pow(STEP, l)), nH = Math.round(h / Math.pow(STEP, l)); g = resize(g, W, H, nW, nH); W = nW; H = nH; } if (Math.min(W, H) < 90) break;
    const pts = corners(g, W, H, 20, Math.round(total * Math.pow(1 / STEP, l) / sum)), s = soften(soften(g, W, H), W, H), fx = w / W, fy = h / H, off = PAIRS.map(p => { const o = new Int32Array(512); for (let i = 0; i < 256; i++) { o[i * 2] = p[i * 4 + 1] * W + p[i * 4]; o[i * 2 + 1] = p[i * 4 + 3] * W + p[i * 4 + 2]; } return o; });
    for (const [, x, y] of pts) {
      let mx = 0, my = 0; for (let v = -15; v <= 15; v++) { const u1 = HALF[v + 15], r = (y + v) * W + x; for (let u = -u1; u <= u1; u++) { const p = g[r + u]; mx += u * p; my += v * p; } }
      const a = Math.atan2(my, mx), o = off[((Math.round(a / 6.283185 * TURNS) % TURNS) + TURNS) % TURNS], c = y * W + x; for (let k = 0; k < 8; k++) { let b = 0; for (let j = 0; j < 32; j++) { const q = (k * 32 + j) * 2; if (s[c + o[q]] < s[c + o[q + 1]]) b |= 1 << j; } D.push(b); }
      X.push((x + .5) * fx - .5); Y.push((y + .5) * fy - .5); L.push(l); A.push(a);
    }
  }
  return { n: X.length, x: Float32Array.from(X), y: Float32Array.from(Y), l: Uint8Array.from(L), a: Float32Array.from(A), d: Int32Array.from(D), w, h };
}
const bits = v => { v -= (v >>> 1) & 0x55555555; v = (v & 0x33333333) + ((v >>> 2) & 0x33333333); return Math.imul((v + (v >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24; };
const dist = (a, i, b, j) => { let s = 0; i *= 8; j *= 8; for (let k = 0; k < 8; k++) s += bits(a[i + k] ^ b[j + k]); return s; };

export const apply = (h, x, y) => { const d = h[6] * x + h[7] * y + 1; return [(h[0] * x + h[1] * y + h[2]) / d, (h[3] * x + h[4] * y + h[5]) / d]; };
function solve(M) { const n = M.length; for (let i = 0; i < n; i++) { let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r; if (Math.abs(M[p][i]) < 1e-10) return null; const t = M[i]; M[i] = M[p]; M[p] = t; for (let r = 0; r < n; r++) if (r !== i) { const f = M[r][i] / M[i][i]; if (f) for (let c = i; c <= n; c++) M[r][c] -= f * M[i][c]; } } return M.map((r, i) => r[n] / r[i]); }
export function fitH(P, w = 1080, h = 1500) { // P: [refX, refY, photoX, photoY][]
  const S = 700, cx = w / 2, cy = h / 2, qx = P.reduce((s, p) => s + p[2], 0) / P.length, qy = P.reduce((s, p) => s + p[3], 0) / P.length, M = Array.from({ length: 8 }, () => new Float64Array(9)), add = (r, b) => { for (let i = 0; i < 8; i++) if (r[i]) { for (let j = 0; j < 8; j++) M[i][j] += r[i] * r[j]; M[i][8] += r[i] * b; } };
  for (const p of P) { const x = (p[0] - cx) / S, y = (p[1] - cy) / S, u = (p[2] - qx) / S, v = (p[3] - qy) / S; add([x, y, 1, 0, 0, 0, -u * x, -u * y], u); add([0, 0, 0, x, y, 1, -v * x, -v * y], v); }
  const s = solve(M); if (!s) return null; // undo the scaling
  const T = [[s[0], s[1], s[2]], [s[3], s[4], s[5]], [s[6], s[7], 1]], N = [[1 / S, 0, -cx / S], [0, 1 / S, -cy / S], [0, 0, 1]], U = [[S, 0, qx], [0, S, qy], [0, 0, 1]], mul = (a, b) => a.map(r => [0, 1, 2].map(j => r[0] * b[0][j] + r[1] * b[1][j] + r[2] * b[2][j])), R = mul(mul(U, T), N), z = R[2][2];
  return Math.abs(z) < 1e-9 ? null : [R[0][0] / z, R[0][1] / z, R[0][2] / z, R[1][0] / z, R[1][1] / z, R[1][2] / z, R[2][0] / z, R[2][1] / z];
}
function sane(h, w, H) { const c = [[0, 0], [w, 0], [w, H], [0, H]].map(p => { const d = h[6] * p[0] + h[7] * p[1] + 1; return d > .15 ? apply(h, ...p) : null; }); if (c.includes(null)) return false; const s = []; for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4], e = c[(i + 2) % 4]; s.push((b[0] - a[0]) * (e[1] - b[1]) - (b[1] - a[1]) * (e[0] - b[0])); } const L = c.map((a, i) => Math.hypot(a[0] - c[(i + 1) % 4][0], a[1] - c[(i + 1) % 4][1])); return s.every(v => v > 0) && Math.max(...L) / Math.min(...L) < 5 && Math.min(...L) > 90; }

export function register(ref, F) { // ref, F: features of the blank card and of the photo
  const M = [];
  for (let i = 0; i < F.n; i++) { let b = 999, s = 999, bj = -1; for (let j = 0; j < ref.n; j++) { const d = dist(F.d, i, ref.d, j); if (d < b) { if (bj < 0 || Math.abs(ref.x[bj] - ref.x[j]) > 7 || Math.abs(ref.y[bj] - ref.y[j]) > 7) s = b; b = d; bj = j; } else if (d < s && (Math.abs(ref.x[bj] - ref.x[j]) > 7 || Math.abs(ref.y[bj] - ref.y[j]) > 7)) s = d; } if (b < 84 && b < .86 * s) M.push([ref.x[bj], ref.y[bj], F.x[i], F.y[i], b / s]); }
  if (M.length < 12) return { ok: false, inliers: 0 };
  M.sort((a, b) => a[4] - b[4]); const r = rng(7), T = Math.max(F.w, F.h) / 230, T2 = T * T; let best = 0, H = null;
  for (let it = 0, max = 3500; it < max; it++) {
    const top = Math.min(M.length, 24 + (it * M.length / 900 | 0)), P = [0, 1, 2, 3].map(() => M[r() * top | 0]); let close = false; for (let a = 0; a < 4; a++) for (let b = 0; b < a; b++) if (Math.abs(P[a][0] - P[b][0]) + Math.abs(P[a][1] - P[b][1]) < 60) close = true; if (close) continue;
    const h = fitH(P, ref.w, ref.h); if (!h || !sane(h, ref.w, ref.h)) continue; let n = 0;
    for (const m of M) { const d = h[6] * m[0] + h[7] * m[1] + 1, e = (h[0] * m[0] + h[1] * m[1] + h[2]) / d - m[2], f = (h[3] * m[0] + h[4] * m[1] + h[5]) / d - m[3]; if (e * e + f * f < T2) n++; }
    if (n > best) { best = n; H = h; const p = Math.pow(n / M.length, 4); max = Math.min(3500, Math.max(300, Math.log(.0005) / Math.log(1 - p + 1e-12) + 200)); }
  }
  if (!H || best < 14) return { ok: false, inliers: best };
  let inn = []; for (let k = 0; k < 5; k++) { inn = M.filter(m => { const q = apply(H, m[0], m[1]); return (q[0] - m[2]) ** 2 + (q[1] - m[3]) ** 2 < T2 * (k < 2 ? 2 : 1.2); }); const h = inn.length > 7 && fitH(inn, ref.w, ref.h); if (!h || !sane(h, ref.w, ref.h)) break; H = h; }
  // look again near where each printed detail should be; what is left over is the bend of the paper
  const cell = 24, G = new Map(); for (let i = 0; i < F.n; i++) { const k = ((F.y[i] / cell) | 0) * 4096 + ((F.x[i] / cell) | 0); if (!G.has(k)) G.set(k, []); G.get(k).push(i); }
  const unit = Math.max(1, Math.max(F.w, F.h) / 1500), near = Math.max(F.w, F.h) * .045;
  // Rows of a table look alike, so begin only with details that occur once on the card, then grow outwards in
  // steps shorter than half a row: the fit can never slip to the next row.
  const seeds = []; for (const m of M) { const q = apply(H, m[0], m[1]), e = [m[2] - q[0], m[3] - q[1]]; if (Math.hypot(...e) < near) seeds.push([m[0], m[1], e[0], e[1], 0, m[2], m[3]]); }
  const tidy = P => steady(P, H, ref.w, ref.h, unit);
  let got = tidy(agree(seeds, 7 * unit, 4, 95)), bend = got.length >= 12 ? field(got, H, ref.w, ref.h, 95) : null;
  for (let round = 0; round < 16; round++) {
    const at = place(H, bend), found = [], rad = round < 13 ? 11 : 7;
    for (let j = 0; j < ref.n; j++) {
      if (bend && bend.sure(ref.x[j], ref.y[j]) < (round < 3 ? .25 : .06)) continue;
      const q = at(ref.x[j], ref.y[j]), e = at(ref.x[j] + 10, ref.y[j]), sc = Math.max(.2, Math.min(3, Math.hypot(e[0] - q[0], e[1] - q[1]) / 10)), R = rad * sc + 2, tw = Math.atan2(e[1] - q[1], e[0] - q[0]), want = ref.l[j] + Math.log(sc) / Math.log(STEP); let b = 999, bi = -1;
      for (let Y = ((q[1] - R) / cell) | 0; Y <= (q[1] + R) / cell; Y++) for (let X = ((q[0] - R) / cell) | 0; X <= (q[0] + R) / cell; X++) for (const i of G.get(Y * 4096 + X) || []) { if (Math.abs(F.x[i] - q[0]) > R || Math.abs(F.y[i] - q[1]) > R || Math.abs(F.l[i] - want) > 1.8) continue; let t = F.a[i] - ref.a[j] - tw; t -= Math.round(t / 6.283185) * 6.283185; if (Math.abs(t) > .5) continue; const d = dist(F.d, i, ref.d, j); if (d < b) { b = d; bi = i; } }
      if (b < 66) found.push([ref.x[j], ref.y[j], F.x[bi] - q[0], F.y[bi] - q[1], b, F.x[bi], F.y[bi]]);
    }
    const g = agree(found, (round < 13 ? 3.6 : 2.4) * unit, 4, 30); if (g.length < 16) break; const grown = g.length - got.length; got = round % 3 === 2 || round > 12 ? tidy(g) : g; if (round > 4 && round < 13 && Math.abs(grown) < 6) round = 12; bend = field(got, H, ref.w, ref.h, round < 3 ? 80 : round < 13 ? 54 : 44);
  }
  let x0 = 1e9, x1 = 0, y0 = 1e9, y1 = 0; for (const p of got) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  const cover = Math.max(0, (x1 - x0) * (y1 - y0)) / (ref.w * ref.h);
  // how much of the print around a spot was really found on the photo, 0..1
  const sure = (x, y, R = 95) => { let a = 0, b = 0; for (const p of got) if (Math.abs(p[0] - x) < R && Math.abs(p[1] - y) < R) a++; for (let j = 0; j < ref.n; j++) if (Math.abs(ref.x[j] - x) < R && Math.abs(ref.y[j] - y) < R) b++; return b ? a / b : 0; };
  return { ok: inn.length >= 24 && cover > .3, inliers: inn.length, support: got.length, cover, H, bend, sure };
}
function agree(P, tol, min = 5, C = 60) { // drops matches that move differently from their neighbours
  const G = new Map(); P.forEach((p, i) => { const k = ((p[1] / C) | 0) * 999 + ((p[0] / C) | 0); if (!G.has(k)) G.set(k, []); G.get(k).push(i); });
  return P.filter(p => { const X = (p[0] / C) | 0, Y = (p[1] / C) | 0, a = [], b = []; for (let r = 1; r <= 3 && a.length < 7; r++) { a.length = b.length = 0; for (let y = Y - r; y <= Y + r; y++) for (let x = X - r; x <= X + r; x++) for (const i of G.get(y * 999 + x) || []) { a.push(P[i][2]); b.push(P[i][3]); } } return a.length >= min && Math.abs(p[2] - med(a)) < tol && Math.abs(p[3] - med(b)) < tol; });
}
function steady(P, H, w, h, unit) { // throws out little islands that move against everything around them (a slipped row)
  let W = null, keep = P; for (let t = 0; t < 3; t++) { const at = place(H, field(P, H, w, h, 105, W)); const r = P.map(p => { const z = at(p[0], p[1]); return Math.hypot(p[5] - z[0], p[6] - z[1]) / unit; }); W = r.map(v => 1 / (1 + (v / 4) ** 4)); keep = P.filter((_, i) => r[i] < 9); }
  return keep.length > 16 ? keep : P;
}
function field(P, H, w, h, sig, weights) { // how far the paper moves away from a flat sheet; a small sloping patch is fitted around every grid point
  const q = 30, W = Math.ceil(w / q) + 1, Hh = Math.ceil(h / q) + 1, N = W * Hh, dx = new Float32Array(N), dy = new Float32Array(N), wt = new Float32Array(N), C = 60, G = new Map(), res = P.map((p, i) => { const z = apply(H, p[0], p[1]); return [p[0], p[1], p[5] - z[0], p[6] - z[1], weights ? weights[i] : 1]; });
  res.forEach(p => { const k = ((p[1] / C) | 0) * 999 + ((p[0] / C) | 0); if (!G.has(k)) G.set(k, []); G.get(k).push(p); });
  const R = Math.ceil(sig * 2.8 / C);
  for (let gy = 0; gy < Hh; gy++) for (let gx = 0; gx < W; gx++) {
    const x = gx * q, y = gy * q, X = (x / C) | 0, Y = (y / C) | 0; let s0 = 0, sx = 0, sy = 0, xx = 0, xy = 0, yy = 0, a = 0, ax = 0, ay = 0, b = 0, bx = 0, by = 0;
    for (let v = Y - R; v <= Y + R; v++) for (let u = X - R; u <= X + R; u++) { const L = G.get(v * 999 + u); if (!L) continue; for (const p of L) { const ex = (p[0] - x) / sig, ey = (p[1] - y) / sig, e = Math.exp(-(ex * ex + ey * ey) / 2) * p[4]; s0 += e; sx += e * ex; sy += e * ey; xx += e * ex * ex; xy += e * ex * ey; yy += e * ey * ey; a += e * p[2]; ax += e * ex * p[2]; ay += e * ey * p[2]; b += e * p[3]; bx += e * ex * p[3]; by += e * ey * p[3]; } }
    const i = gy * W + gx; wt[i] = s0; if (s0 < .02) continue; const l = .05 * s0 + .02, A = [[s0 + 1e-3, sx, sy], [sx, xx + l, xy], [sy, xy, yy + l]], one = r => solve([[...A[0], r[0]], [...A[1], r[1]], [...A[2], r[2]]]); const p = one([a, ax, ay]), z = one([b, bx, by]); if (p && z) { dx[i] = p[0]; dy[i] = z[0]; } else wt[i] = 0;
  }
  const raw = Float32Array.from(wt);
  for (let t = 0; t < 60; t++) { const add = []; for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (wt[i] >= .02) continue; let a = 0, b = 0, n = 0; for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + u, Y = y + v, j = Y * W + X; if (X >= 0 && Y >= 0 && X < W && Y < Hh && wt[j] >= .02) { a += dx[j]; b += dy[j]; n++; } } if (n) add.push([i, a / n, b / n]); } if (!add.length) break; for (const [i, a, b] of add) { dx[i] = a; dy[i] = b; wt[i] = 1; } }
  return { q, W, H: Hh, dx, dy, sure: (x, y) => raw[Math.min(Hh - 1, Math.round(y / q)) * W + Math.min(W - 1, Math.round(x / q))] };
}
export function place(H, b) { // blank-card position -> photo position
  if (!b) return (x, y) => apply(H, x, y);
  return (x, y) => { const p = apply(H, x, y), fx = Math.max(0, Math.min(b.W - 1.001, x / b.q)), fy = Math.max(0, Math.min(b.H - 1.001, y / b.q)), X = fx | 0, Y = fy | 0, u = fx - X, v = fy - Y, i = Y * b.W + X, k = [(1 - u) * (1 - v), u * (1 - v), (1 - u) * v, u * v], j = [i, i + 1, i + b.W, i + b.W + 1]; let dx = 0, dy = 0; for (let t = 0; t < 4; t++) { dx += k[t] * b.dx[j[t]]; dy += k[t] * b.dy[j[t]]; } return [p[0] + dx, p[1] + dy]; };
}
export function flatten(img, at, reg, W) { // draws a region of the card as if scanned flat; reg = [x0, y0, x1, y1] on the blank card
  const { data: D, width: w, height: h } = img, k = W / (reg[2] - reg[0]), H = Math.round((reg[3] - reg[1]) * k), o = new Uint8ClampedArray(W * H * 4), q = 12, gw = Math.ceil(W / q) + 1, gh = Math.ceil(H / q) + 1, gx = new Float32Array(gw * gh), gy = new Float32Array(gw * gh);
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const p = at(reg[0] + x * q / k, reg[1] + y * q / k); gx[y * gw + x] = p[0]; gy[y * gw + x] = p[1]; }
  for (let y = 0; y < H; y++) { const Y = (y / q) | 0, v = y / q - Y; for (let x = 0; x < W; x++) { const X = (x / q) | 0, u = x / q - X, i = Y * gw + X, a = (gx[i] * (1 - u) + gx[i + 1] * u) * (1 - v) + (gx[i + gw] * (1 - u) + gx[i + gw + 1] * u) * v, b = (gy[i] * (1 - u) + gy[i + 1] * u) * (1 - v) + (gy[i + gw] * (1 - u) + gy[i + gw + 1] * u) * v, z = (y * W + x) * 4; o[z + 3] = 255; if (!(a >= 0 && b >= 0 && a < w - 1 && b < h - 1)) { o[z] = o[z + 1] = o[z + 2] = 40; continue; } const A = a | 0, B = b | 0, s = a - A, t = b - B, j = (B * w + A) * 4; for (let c = 0; c < 3; c++) o[z + c] = (D[j + c] * (1 - s) + D[j + 4 + c] * s) * (1 - t) + (D[j + w * 4 + c] * (1 - s) + D[j + w * 4 + 4 + c] * s) * t; } }
  return { data: o, width: W, height: H };
}
export function learnRef(img) { const g = evenLight(grayOf(img), img.width, img.height); return features(soften(g, img.width, img.height), img.width, img.height, 5200); }
export function lineUp(ref, img) { const g = evenLight(grayOf(img), img.width, img.height), F = features(g, img.width, img.height); return register(ref, F); }
