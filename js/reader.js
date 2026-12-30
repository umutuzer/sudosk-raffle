// Reads a photographed "Climber scorecard" by position: finds the printed boxes,
// fits the known card layout onto them, then measures ink inside every box.
export const GROUPS = [
  { key: 'G', name: 'Green', n: 8, pts: 100 },
  { key: 'Y', name: 'Yellow', n: 13, pts: 150 },
  { key: 'B', name: 'Blue', n: 10, pts: 200 },
  { key: 'R', name: 'Red', n: 8, pts: 400 },
];
export const ROUTES = GROUPS.flatMap(g => Array.from({ length: g.n }, (_, i) => ({ id: g.key + (i + 1), label: `${g.name}-${i + 1}`, g: g.key, pts: g.pts })));

// Layout in units of one table row; (0,0) is the Green-1 "top" box.
const X = { l: [0, 3.712], r: [13.26, 17] };
const Y0 = { G: 0, Y: 11.652, B: -0.024, R: 13.66 };
const TPL = [];
for (const g of GROUPS) for (let i = 0; i < g.n; i++) for (const k of [0, 1])
  TPL.push({ id: g.key + (i + 1), kind: k ? 'flash' : 'top', x: X[g.key === 'G' || g.key === 'Y' ? 'l' : 'r'][k], y: Y0[g.key] + i });
TPL.push({ x: 8.026, y: -6.941, kind: 'top' }, { x: 8.026, y: -6.103, kind: 'flash' });
// Spots just above and below each table: a box here means the fit is a row off.
const NEG = GROUPS.flatMap(g => X[g.key === 'G' || g.key === 'Y' ? 'l' : 'r'].flatMap(x => [{ x, y: Y0[g.key] - 1, kind: x === 0 || x === 13.26 ? 'top' : 'flash' }, { x, y: Y0[g.key] + g.n, kind: x === 0 || x === 13.26 ? 'top' : 'flash' }]));
const PAGE = { x0: -7.2, y0: -9, x1: 21.9, y1: 31.4 };
const NAME = { x0: -6.0, y0: -6.0, x1: 9.7, y1: -2.75 };
const PHONE = { x0: 9.95, y0: -5.6, x1: 21.9, y1: -2.75 };

function solve(A, b) { // least squares through normal equations
  const n = A[0].length, M = Array.from({ length: n }, () => new Float64Array(n + 1));
  for (let r = 0; r < A.length; r++) for (let i = 0; i < n; i++) { const a = A[r][i]; if (!a) continue; for (let j = 0; j < n; j++) M[i][j] += a * A[r][j]; M[i][n] += a * b[r]; }
  for (let i = 0; i < n; i++) {
    let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r;
    if (Math.abs(M[p][i]) < 1e-12) return null;
    [M[i], M[p]] = [M[p], M[i]];
    for (let r = 0; r < n; r++) if (r !== i) { const f = M[r][i] / M[i][i]; if (f) for (let c = i; c <= n; c++) M[r][c] -= f * M[i][c]; }
  }
  return M.map((r, i) => r[n] / r[i]);
}
// Paper bends, so on top of the flat fit (h[0..7]) a fit may carry a smooth curl: ten numbers per axis.
const curl = (x, y) => { x = (Math.max(-1, Math.min(18, x)) - 8.5) / 9; y = (Math.max(-1.5, Math.min(24, y)) - 11) / 12; return [1, x, y, x * x, x * y, y * y, x * x * x, x * x * y, x * y * y, y * y * y]; };
const map = (h, x, y) => {
  const d = h[6] * x + h[7] * y + 1, q = [(h[0] * x + h[1] * y + h[2]) / d, (h[3] * x + h[4] * y + h[5]) / d];
  if (h.length > 8) { const b = curl(x, y); for (let i = 0; i < 10; i++) { q[0] += h[8 + i] * b[i]; q[1] += h[18 + i] * b[i]; } } return q; };
function solveCurl(pairs, h, n, keep) { // ridge keeps the curl small where few boxes were found
  const A = [], b = [], c = []; for (const { t, q } of pairs) { const m = map(h, t.x, t.y); A.push(curl(t.x, t.y).slice(0, n)); b.push(q[0] - m[0]); c.push(q[1] - m[1]); }
  for (let i = 0; i < n; i++) { const r = new Array(n).fill(0); r[i] = i < 3 ? .3 : keep; A.push(r); b.push(0); c.push(0); }
  const X = solve(A, b), Y = solve(A, c); if (!X || !Y) return null; const pad = v => [...v, ...new Array(10 - n).fill(0)]; return [...h.slice(0, 8), ...pad(X), ...pad(Y)];
}
function fit(pairs, persp) {
  const c = pairs.reduce((s, p) => [s[0] + p.q[0] / pairs.length, s[1] + p.q[1] / pairs.length], [0, 0]), S = 500, A = [], b = [];
  for (const { t, q } of pairs) {
    const u = (q[0] - c[0]) / S, v = (q[1] - c[1]) / S, x = t.x / 10, y = t.y / 10;
    A.push(persp ? [x, y, 1, 0, 0, 0, -u * x, -u * y] : [x, y, 1, 0, 0, 0]); b.push(u);
    A.push(persp ? [0, 0, 0, x, y, 1, -v * x, -v * y] : [0, 0, 0, x, y, 1]); b.push(v);
  }
  const s = solve(A, b); if (!s) return null;
  const g = persp ? s[6] / 10 : 0, k = persp ? s[7] / 10 : 0;
  return [s[0] * S / 10 + c[0] * g, s[1] * S / 10 + c[0] * k, s[2] * S + c[0], s[3] * S / 10 + c[1] * g, s[4] * S / 10 + c[1] * k, s[5] * S + c[1], g, k];
}

function candidates(img, gray) {
  const { width: W, height: H } = img, I = new Float64Array((W + 1) * (H + 1));
  for (let y = 0; y < H; y++) { let s = 0; for (let x = 0; x < W; x++) { s += gray[y * W + x]; I[(y + 1) * (W + 1) + x + 1] = I[y * (W + 1) + x + 1] + s; } }
  const R = Math.round(Math.max(W, H) / 125), ink = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) { const a = Math.max(0, y - R), b = Math.min(H, y + R + 1);
    for (let x = 0; x < W; x++) { const c = Math.max(0, x - R), d = Math.min(W, x + R + 1);
      const m = (I[b * (W + 1) + d] - I[a * (W + 1) + d] - I[b * (W + 1) + c] + I[a * (W + 1) + c]) / ((b - a) * (d - c));
      if (gray[y * W + x] < m - 9 - m * .02) ink[y * W + x] = 1; } }
  const out = [], st = new Int32Array(W * H), lo = Math.max(W, H) * .006, hi = Math.max(W, H) * .032;
  for (let i = 0; i < W * H; i++) if (ink[i] === 1) {
    let n = 0, sp = 0, x0 = W, x1 = 0, y0 = H, y1 = 0; st[sp++] = i; ink[i] = 2;
    while (sp) { const p = st[--sp], x = p % W, y = (p / W) | 0; n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < W && Y < H && ink[Y * W + X] === 1) { ink[Y * W + X] = 2; st[sp++] = Y * W + X; } } }
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    if (w >= lo && w <= hi && h >= lo && h <= hi && w / h > .74 && w / h < 1.35) out.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, s: (w + h) / 2 });
  }
  return { out, ink };
}

// How much of a printed box outline is really there, whatever is drawn inside it (0 to 1).
const RING = { top: [], flash: [] };
for (let i = -3; i <= 3; i++) for (const e of [-1, 1]) RING.top.push([i / 4, e], [e, i / 4]);
for (let i = 0; i < 28; i++) RING.flash.push([Math.cos(i / 28 * 6.2832), Math.sin(i / 28 * 6.2832)]);
function outline(ink, W, H, c, U, V, kind) {
  let n = 0; const P = RING[kind], ok = (x, y) => { x = Math.round(x); y = Math.round(y); return x >= 0 && y >= 0 && x < W && y < H && ink[y * W + x] > 0; };
  for (const [u, v] of P) for (const k of [.92, .84, 1, 1.08]) if (ok(c[0] + (U[0] * u + V[0] * v) * k, c[1] + (U[1] * u + V[1] * v) * k)) { n++; break; }
  return n / P.length;
}
const axes = (h, x, y) => { const q = map(h, x, y), a = map(h, x + .335, y), b = map(h, x, y + .335); return [q, [a[0] - q[0], a[1] - q[1]], [b[0] - q[0], b[1] - q[1]]]; };

function align(c, ink, W, H) {
  const near = (x, y, thr, lo, hi) => { let b = null, d = thr * thr; for (const p of c) { if (p.s < lo || p.s > hi) continue; const e = (p.x - x) ** 2 + (p.y - y) ** 2; if (e < d) { d = e; b = p; } } return b; };
  const hist = new Map(); for (const p of c) { const k = Math.round(p.s / 2); hist.set(k, (hist.get(k) || 0) + 1); }
  const smooth = [...hist.keys()].map(k => [k * 2, (hist.get(k - 1) || 0) + hist.get(k) + (hist.get(k + 1) || 0)]).sort((a, b) => b[1] * b[0] * b[0] - a[1] * a[0] * a[0]);
  const sizes = []; for (const [s, n] of smooth) if (sizes.length < 6 && n > 7 && sizes.every(z => Math.abs(z - s) > z * .13)) sizes.push(s);
  // Tilt and row height read straight off the card: each box has its twin one row above and below, 1.43 box widths away.
  const seeds = []; for (const s of sizes) {
    const g = c.filter(p => Math.abs(p.s - s) < s * .22), H = new Float64Array(45), P = [];
    for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) { const dx = g[j].x - g[i].x, dy = g[j].y - g[i].y, d = Math.hypot(dx, dy); if (d < s * 1.18 || d > s * 1.8) continue; const a = ((Math.atan2(dy, dx) * 180 / Math.PI) % 90 + 90) % 90; P.push([a, d]); H[Math.floor(a / 2)]++; }
    if (P.length < 8) continue; let b = 0, bv = 0; for (let i = 0; i < 45; i++) { const v = H[(i + 44) % 45] + 2 * H[i] + H[(i + 1) % 45] + .5 * (H[(i + 43) % 45] + H[(i + 2) % 45]); if (v > bv) { bv = v; b = i; } }
    const off = a => ((a - (b * 2 + 1)) % 90 + 135) % 90 - 45, near = P.filter(p => Math.abs(off(p[0])) < 7); if (near.length < 8) continue;
    const ang = b * 2 + 1 + med(near.map(p => off(p[0]))); seeds.push({ s, a: ang > 45 ? ang - 90 : ang, pitch: med(near.map(p => p[1])), n: near.length });
  }
  seeds.sort((a, b) => b.n * b.s * b.s - a.n * a.s * a.s);
  let best = null, all = null;
  const grade = (h, hits) => {
    if (h[0] * h[4] - h[1] * h[3] <= 0) return null;
    const near4 = t => { const [q, U, V] = axes(h, t.x, t.y); let m = 0; for (const [a, b] of [[0, 0], [.1, 0], [-.1, 0], [0, .1], [0, -.1], [.12, .12], [-.12, -.12], [.12, -.12], [-.12, .12]]) m = Math.max(m, outline(ink, W, H, [q[0] + (U[0] * a + V[0] * b) * 1.4, q[1] + (U[1] * a + V[1] * b) * 1.4], U, V, t.kind)); return m; };
    let v = 0, neg = 0, key = 0; for (const t of TPL) if (near4(t) > .8) { v++; if (!t.id) key++; } for (const t of NEG) if (near4(t) > .8) neg++;
    return { h, hits, n: hits.length, v: v - neg * 2, sure: !neg && (key === 2 || v >= 77) };
  };
  const refine = (h, from) => {
    let hits = []; const G = from ? 6 : 0; // from: start at the best matching corner and grow, so strong perspective is followed
    for (let it = -G; it < 12; it++) {
      const px = it < 0 ? from[0] : 8, py = it < 0 ? from[1] : 10, pitch = Math.hypot(...[0, 1].map(k => map(h, px, py + 1)[k] - map(h, px, py)[k])), thr = pitch * (it < 0 ? .4 : [.48, .42, .36, .32, .28, .24, .22, .2, .2, .2, .2, .2][it]), far = it < 0 ? [3.5, 5, 7, 9.5, 13, 18][it + G] : 99;
      hits = []; for (const t of TPL) { if (it < 0 && Math.hypot(t.x - from[0], t.y - from[1]) > far) continue; const q = map(h, t.x, t.y), p = near(q[0], q[1], t.id ? thr : Math.max(thr, pitch * .34), pitch * .5, pitch * 1.15); if (p) hits.push({ t, q: [p.x, p.y], e: Math.hypot(p.x - q[0], p.y - q[1]) }); }
      if (hits.length < (it < 0 ? 5 : 12)) return null; const n = fit(hits, it > 2 || (it < 0 && it + G > 3 && hits.length > 24)); if (!n) return null; h = n;
    }
    return grade(h, hits);
  };
  const keep = r => { if (r && (!best || r.v > best.v)) best = r; };
  const bend = r => { // follow a curled sheet: match again with a little more freedom each round
    let h = r.h.slice(0, 8), hits = r.hits; const flat = h;
    for (const [n, thr, k] of [[6, .42, 1.2], [6, .36, 1], [6, .32, .8], [10, .32, .8], [10, .28, .6], [10, .25, .5], [10, .22, .4], [10, .22, .4]]) {
      hits = hits.filter(p => p.t.id); const m = solveCurl(hits, flat, n, k); if (!m) return null; h = m; hits = [];
      for (const t of TPL) { const q = map(h, t.x, t.y), v = map(h, t.x, t.y + .5), w = map(h, t.x, t.y - .5), pitch = Math.hypot(v[0] - w[0], v[1] - w[1]), p = near(q[0], q[1], (t.id ? thr : .34) * pitch, pitch * .5, pitch * 1.15); if (p) hits.push({ t, q: [p.x, p.y], e: Math.hypot(p.x - q[0], p.y - q[1]) }); }
      if (hits.length < 30) return null;
    }
    return grade(h, hits);
  };
  const regrow = r => { // rebuild one table row by row from its best end, for paper that stretches within a table
    let out = r; for (const g of GROUPS) {
      const xs = X[g.key === 'G' || g.key === 'Y' ? 'l' : 'r'], rows = Array.from({ length: g.n }, (_, i) => i); if (g.key === 'G' || g.key === 'B') rows.reverse();
      const mine = k => k.t.id && k.t.id[0] === g.key; let hits = out.hits.filter(k => k.t.id && !mine(k)); if (hits.length < 24) continue;
      let h = solveCurl(hits, r.h.slice(0, 8), 10, .5), last = null, miss = 0; if (!h) continue;
      for (const i of rows) {
        const got = [], y = Y0[g.key] + i, P = Math.hypot(...[0, 1].map(k => map(h, xs[0], y + .5)[k] - map(h, xs[0], y - .5)[k])), want = xs.map(x => { const m = map(h, x, y); return last ? [m[0] + last[0], m[1] + last[1]] : m; });
        xs.forEach((x, j) => { const p = near(want[j][0], want[j][1], P * .36, P * .5, P * 1.0); if (p) got.push({ t: TPL.find(t => t.id === g.key + (i + 1) && t.x === x), q: [p.x, p.y], d: [p.x - want[j][0], p.y - want[j][1]] }); });
        if (got.length === 2 && Math.hypot(got[0].d[0] - got[1].d[0], got[0].d[1] - got[1].d[1]) > P * .3) got.length = 0;
        if (!got.length) { if (++miss > 3) break; continue; } miss = 0;
        for (const k of got) hits.push({ t: k.t, q: k.q, e: 0 });
        const m = got.map(k => { const z = map(h, k.t.x, k.t.y); return [k.q[0] - z[0], k.q[1] - z[1]]; }); last = [m.reduce((a, b) => a + b[0], 0) / m.length, m.reduce((a, b) => a + b[1], 0) / m.length];
        const n = solveCurl(hits, r.h.slice(0, 8), 10, .2); if (n) { h = n; last = [0, 0]; }
      }
      const n = solveCurl(hits, r.h.slice(0, 8), 10, .15), v = n && grade(n, hits); if (v && v.v > out.v) out = v;
    } return out;
  };
  const slide = r => { // the same fit with the left tables, the right tables or both moved by a row
    for (const l of [-1, 0, 1]) for (const g of [-1, 0, 1]) if (l || g) { const p = r.hits.filter(k => k.t.id).map(k => ({ t: { x: k.t.x, y: k.t.y + (k.t.x < 8 ? l : g) }, q: k.q })), h = fit(p, true); if (h) keep(refine(h)); }
  };
  const vote = (U, V2, g) => { // where would the layout have to sit for most boxes to fit
    const bin = Math.hypot(...V2) * .7, V = new Map(); let bk = 0, bv = 0;
    for (const p of g) for (const t of TPL) { const k = Math.round((p.x - (U[0] * t.x + V2[0] * t.y)) / bin) * 4096 + Math.round((p.y - (U[1] * t.x + V2[1] * t.y)) / bin); const v = (V.get(k) || 0) + 1; V.set(k, v); if (v > bv) { bv = v; bk = k; } }
    const out = [...V].filter(([, v]) => v >= bv * .8 && v > 6).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => {
      const kx = Math.round(k / 4096), ky = k - kx * 4096; let X = 0, Y = 0, n = 0, ex = 0, ey = 0;
      for (const p of g) for (const t of TPL) { const dx = p.x - (U[0] * t.x + V2[0] * t.y) - kx * bin, dy = p.y - (U[1] * t.x + V2[1] * t.y) - ky * bin; if (Math.abs(dx) < bin / 2 && Math.abs(dy) < bin / 2) { X += t.x; Y += t.y; ex += dx; ey += dy; n++; } }
      return { v, h: [U[0], V2[0], kx * bin + ex / n, U[1], V2[1], ky * bin + ey / n, 0, 0], at: [X / n, Y / n] }; });
    return out;
  };
  const turn = (u, th) => [[Math.cos(th) * u, Math.sin(th) * u], [-Math.sin(th) * u, Math.cos(th) * u]];
  const across = (V, g) => { // the step from a TOP box to its FLASH circle shows how the rows really run on a slanted photo
    const p = Math.hypot(...V), H = new Map(), P = [], vx = V[0] / p, vy = V[1] / p;
    for (const a of g) for (const b of g) { const dx = b.x - a.x, dy = b.y - a.y, u = (dx * vy - dy * vx) / p, v = (dx * vx + dy * vy) / p; if (u < 2.5 || u > 5 || Math.abs(v) > 1.1) continue; P.push([u, v, dx, dy]); const k = Math.round(u / .16) * 64 + Math.round(v / .16) + 32; H.set(k, (H.get(k) || 0) + 1); }
    return [...H].sort((a, b) => b[1] - a[1]).slice(0, 12).reduce((o, [k]) => { const u = Math.round(k / 64) * .16, v = (k - Math.round(k / 64) * 64 - 32) * .16; if (o.length < 3 && o.every(z => Math.hypot(z[0] - u, z[1] - v) > .35)) { const q = P.filter(r => Math.hypot(r[0] - u, r[1] - v) < .24); if (q.length > 4) o.push([u, v, [med(q.map(r => r[2])) / 3.712, med(q.map(r => r[3])) / 3.712]]); } return o; }, []).map(z => z[2]);
  };
  const tryRot = rot => {
    best = null; const run = tops => {
      tops.sort((a, b) => b.v - a.v);
      for (const t of tops.slice(0, 12)) { keep(refine(t.h)); if (best?.sure && best.v >= 76) return true; }
      if (!best || best.v < 70) for (const t of tops.slice(0, 8)) { keep(refine(t.h, t.at)); if (best?.sure && best.v >= 76) return true; }
      const flex = () => { const f = best && best.v >= 30 && best.h.length === 8 && bend(best); if (f && f.v > best.v + 1) best = f; if (best && best.v >= 45 && best.v < 77) { const w = regrow(best); if (w.v > best.v) best = w; } return best?.sure && best.v >= 74; };
      if (flex()) return true;
      for (let i = 0, b; i < 3 && best && b !== best; i++) { b = best; slide(b); if (flex() || best.sure && best.v >= 72) return true; }
      return best && best.v >= 60; };
    const tops = [], slant = []; for (const q of seeds.slice(0, 3)) {
      const g = c.filter(p => Math.abs(p.s - q.s) < q.s * .3), [, V] = turn(q.pitch, (rot + q.a) * Math.PI / 180);
      for (const d of [0, -3, 3]) for (const sc of [.94, 1, 1.06]) { const [A, B] = turn(q.pitch * sc, (rot + q.a + d) * Math.PI / 180); tops.push(...vote(A, B, g)); }
      for (const W of across(V, g)) for (const sc of [.93, 1, 1.07]) slant.push(...vote(W.map(v => v * sc), V.map(v => v * sc), g));
    }
    if (tops.length && run(tops) && best.v >= 74) return;
    if (slant.length && run(slant)) return;
    if (seeds.length && seeds[0].n >= 25) return; const grid = []; // too few intact boxes to measure: search the angles instead
    for (const s of sizes.slice(0, 4)) { const g = c.filter(p => Math.abs(p.s - s) < s * .3); for (const sc of [.92, 1, 1.08]) for (let a = -18; a <= 18; a += 3) grid.push(...vote(...turn(s / .7 * sc, (rot + a) * Math.PI / 180), g)); }
    run(grid);
  };
  // sure: no box sits where none should be, and both key symbols (or nearly every box) matched
  for (const rot of [0, 90, -90, 180]) { tryRot(rot); if (best && (!all || best.v > all.v)) all = best; if (all?.sure && all.v >= 60) break; }
  return all;
}

const med = a => { a = Array.from(a).sort((x, y) => x - y); return a[a.length >> 1] ?? 0; };
export function read(img) { // img: {data(RGBA), width, height}
  const { data: D, width: W, height: H } = img, gray = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) gray[i] = (D[i * 4] * 77 + D[i * 4 + 1] * 150 + D[i * 4 + 2] * 29) >> 8;
  const { out: cand, ink: INK } = candidates(img, gray), al = cand.length > 15 ? align(cand, INK, W, H) : null;
  if (!al || al.v < 45) return { ok: false, found: al ? al.n : 0 };
  const { h, hits } = al;
  const px = (x, y) => { x = Math.max(0, Math.min(W - 1, Math.round(x))); y = Math.max(0, Math.min(H - 1, Math.round(y))); const i = (y * W + x) * 4; return [D[i], D[i + 1], D[i + 2]]; };
  const cells = [];
  for (const t of TPL) if (t.id) {
    // paper is never perfectly flat: nudge each box by what its neighbours did
    const q = map(h, t.x, t.y), nb = hits.map(k => ({ k, d: Math.hypot(k.t.x - t.x, (k.t.y - t.y)) })).sort((a, b) => a.d - b.d).slice(0, 4);
    const hit = hits.find(k => k.t === t); let c;
    if (hit) c = hit.q; else { const w = nb.map(n => { const m = map(h, n.k.t.x, n.k.t.y); return [n.k.q[0] - m[0], n.k.q[1] - m[1]]; }); c = [q[0] + med(w.map(v => v[0])), q[1] + med(w.map(v => v[1]))]; }
    const ax = map(h, t.x + .35, t.y), ay = map(h, t.x, t.y + .35), U = [ax[0] - q[0], ax[1] - q[1]], V = [ay[0] - q[0], ay[1] - q[1]];
    if (!hit) { // box hidden by its mark: settle on the spot where the printed outline fits best
      const [, A, B] = axes(h, t.x, t.y); let m = 0, z = c; for (let a = -.5; a <= .51; a += .125) for (let b = -.5; b <= .51; b += .125) { const p = [c[0] + A[0] * a + B[0] * b, c[1] + A[1] * a + B[1] * b], o = outline(INK, W, H, p, A, B, t.kind) - (a * a + b * b) * .12; if (o > m) { m = o; z = p; } } c = z; }
    const at = (u, v) => px(c[0] + U[0] * u + V[0] * v, c[1] + U[1] * u + V[1] * v);
    const side = s => { const a = []; for (let u = 1.6; u <= 2.6; u += .12) for (let v = -.8; v <= .8; v += .2) a.push(at(s * u, v)); return [0, 1, 2].map(k => med(a.map(p => p[k]))); };
    const L = side(-1), R = side(1), dl = L[0] + L[1] + L[2], dr = R[0] + R[1] + R[2], edge = Math.min(dl, dr) < Math.max(dl, dr) * .88; let n = 0, ink = 0, dark = 0;
    for (let u = -.66; u <= .661; u += .06) for (let v = -.66; v <= .661; v += .06) {
      if (t.kind === 'flash' && u * u + v * v > .43) continue;
      const p = at(u, v), w = edge ? (dl < dr ? 0 : 1) : (u + 2.1) / 4.2, P = [0, 1, 2].map(k => L[k] * (1 - w) + R[k] * w), lp = (P[0] + P[1] + P[2]) || 1, l = (p[0] + p[1] + p[2]) || 1;
      const drop = 1 - l / lp, chroma = [0, 1, 2].reduce((s, k) => s + Math.abs(p[k] / l - P[k] / lp), 0);
      n++; if (drop > .2 || chroma > .13) { ink++; dark += Math.max(drop, chroma); }
    }
    cells.push({ id: t.id, kind: t.kind, f: ink / n, dark: ink ? dark / ink : 0, c });
  }
  return { ok: true, found: al.v, sure: al.sure, h, cells };
}

const LOW = .05, HIGH = .09;
export function judge(r) { // turns ink measurements into marks plus reasons for doubt
  const marks = {}, doubts = [], faint = [], routes = new Set(), lab = id => ROUTES.find(x => x.id === id).label;
  const on = r.cells.filter(c => c.f >= HIGH), mf = med(on.map(c => c.f));
  for (const c of r.cells) {
    marks[c.id] ??= { top: false, flash: false };
    if (c.f >= HIGH) marks[c.id][c.kind] = true;
    else if (c.f > LOW && !(c.kind === 'top' && (r.cells.find(o => o.id === c.id && o.kind === 'flash')?.f ?? 0) >= HIGH)) { routes.add(c.id); faint.push({ id: c.id, text: `${lab(c.id)} ${c.kind}: very faint mark` }); }
    if (c.f > .78 && mf < .6 && on.length >= 4 && on.filter(o => o.f > .66).length <= Math.max(1, on.length * .1)) { routes.add(c.id); doubts.push(`${lab(c.id)} ${c.kind}: scribbled over, maybe cancelled`); }
  }
  const m = Object.entries(marks), both = m.filter(([, v]) => v.top && v.flash).length;
  // flash alone is a normal flash; only ask when its ink also looks unlike the rest of the card (a blurry scribble)
  if (both >= 3) for (const c of r.cells) if (c.kind === 'flash' && marks[c.id].flash && !marks[c.id].top && c.f > mf * 1.4 && !routes.has(c.id)) { routes.add(c.id); doubts.push(`${lab(c.id)} flash: marked differently from the rest, maybe cancelled`); }
  if (!on.length) doubts.push('No marks found on the card');
  if (r.found < 66) doubts.push('Photo is hard to line up (blurred, cropped or folded)');
  return { tops: m.filter(([, v]) => v.top && !v.flash).map(([k]) => k), flashes: m.filter(([, v]) => v.flash).map(([k]) => k), doubts, faint, routes: [...routes], unclear: new Set(r.cells.filter(c => c.f > .02 && c.f < .2).map(c => c.id)) };
}

export function warp(img, h, reg, out) { // flattened crop of a layout region
  const { data: D, width: W, height: H } = img, k = out / (reg.x1 - reg.x0), OH = Math.round((reg.y1 - reg.y0) * k), o = new Uint8ClampedArray(out * OH * 4);
  for (let y = 0; y < OH; y++) for (let x = 0; x < out; x++) {
    const [a, b] = map(h, reg.x0 + x / k, reg.y0 + y / k), i = (y * out + x) * 4, X = Math.floor(a), Y = Math.floor(b); o[i + 3] = 255;
    if (X < 0 || Y < 0 || X >= W - 1 || Y >= H - 1) { o[i] = o[i + 1] = o[i + 2] = 40; continue; }
    const u = a - X, v = b - Y, j = (Y * W + X) * 4;
    for (let c = 0; c < 3; c++) o[i + c] = (D[j + c] * (1 - u) + D[j + 4 + c] * u) * (1 - v) + (D[j + W * 4 + c] * (1 - u) + D[j + W * 4 + 4 + c] * u) * v;
  }
  return { data: o, width: out, height: OH };
}
export const page = (img, h) => warp(img, h, PAGE, 1080);
export const nameCrop = (img, h, w = 520) => warp(img, h, NAME, w);
export function nameInk(img, h, reg = { x0: -3.9, y0: -5.5, x1: 8.6, y1: -3.85 }) { // share of pen strokes in the name field, printed label left out
  const w = warp(img, h, reg, 500), W = 500, H = w.height, L = new Float32Array(W * H), R = 14; let ink = 0;
  for (let i = 0; i < W * H; i++) L[i] = w.data[i * 4] + w.data[i * 4 + 1] + w.data[i * 4 + 2];
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) { let top = 0; for (const [dx, dy] of [[-R, 0], [R, 0], [0, -R], [0, R], [-R, -R], [R, R]]) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < W && Y < H) top += L[Y * W + X] > L[y * W + x] * 1.22 ? 1 : 0; } if (top >= 3) ink++; }
  return ink / (W * H / 4);
}
export function hidePhone(p) { // blank the phone field before a picture goes to the AI
  const k = p.width / (PAGE.x1 - PAGE.x0), d = new Uint8ClampedArray(p.data);
  for (let y = Math.round((PHONE.y0 - PAGE.y0) * k); y < (PHONE.y1 - PAGE.y0) * k; y++) for (let x = Math.round((PHONE.x0 - PAGE.x0) * k); x < p.width; x++) d.fill(255, (y * p.width + x) * 4, (y * p.width + x) * 4 + 4);
  return { data: d, width: p.width, height: p.height };
}
export function score(tops, flashes) {
  const fl = new Set(flashes); let s = 0;
  for (const r of ROUTES) if (fl.has(r.id)) s += r.pts * 12 / 10; else if (tops.includes(r.id)) s += r.pts;
  return s;
}
