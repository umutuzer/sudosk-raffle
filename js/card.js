// A card design ("layout") and everything that is read with it. Nothing here knows about one year's card:
// groups, points, mark columns and box positions all come from the layout.
import { learnRef, lineUp, place, flatten, grayOf, evenLight } from './scan.js?v=14';
const med = a => { a = Array.from(a).sort((x, y) => x - y); return a[a.length >> 1] ?? 0; };

/* ---------- the 2026-2027 card ---------- */
const K = 1080 / 29.1, X = u => (u + 7.2) * K, Y = v => (v + 9) * K;
export const CARD_2027 = (() => {
  const G = [['G', 'Green', '#2aa35a', 8, 100, [0, 3.712], 0], ['Y', 'Yellow', '#f6c324', 13, 150, [0, 3.712], 11.652], ['B', 'Blue', '#3f73f0', 10, 200, [13.26, 17], -.024], ['R', 'Red', '#e5403a', 8, 400, [13.26, 17], 13.66]];
  const marks = []; for (const [k, , , n, , xs, y0] of G) for (let i = 0; i < n; i++) xs.forEach((x, c) => marks.push([k + (i + 1), c, +X(x).toFixed(1), +Y(y0 + i).toFixed(1), 12, c ? 'o' : 'q']));
  return { id: 'card-2027', title: 'SUDOSK card 2026-2027', w: 1080, h: 1499, ref: 'assets/card-2027.png', groups: G.map(([key, name, color, n, pts]) => ({ key, name, color, n, first: 1, cols: [{ name: 'Top', pts }, { name: 'Flash', pts: pts * 1.2 }] })), marks, name: [44, 112, 628, 232], phone: [634, 126, 1080, 262] };
})();

export const routesOf = L => L.groups.flatMap(g => Array.from({ length: g.n }, (_, i) => ({ id: g.key + (i + 1), no: String(g.first + i), label: `${g.name}-${g.first + i}`, g })));
/* marks: { routeId: column number counted from 1 }. The most valuable mark on a route is the one that counts. */
export const pointsOf = (L, m) => { let s = 0; for (const r of routesOf(L)) { const c = m[r.id]; if (c) s += r.g.cols[c - 1]?.pts || 0; } return s; };
export const bestCol = (g, cols) => cols.reduce((b, c) => !b || g.cols[c - 1].pts > g.cols[b - 1].pts ? c : b, 0);

function printOf(img) { // where the blank card is bare paper (high) and where something is printed, solid colour bands included
  const g = grayOf(img), e = evenLight(g, img.width, img.height), h = new Uint32Array(256); for (const v of g) h[v]++; let paper = 255; for (let n = 0; paper > 60 && n < g.length * .15; paper--) n += h[paper];
  for (let i = 0; i < g.length; i++) { const v = g[i] / paper * 235; if (v < e[i] && v < 190) e[i] = v; } return e;
}
const refs = new Map();
export async function prepare(L, loadPixels) { // loadPixels(src) -> ImageData of the blank card
  if (!refs.has(L.id)) refs.set(L.id, (async () => { const img = await loadPixels(L.ref); return { feat: learnRef(img), print: printOf(img) }; })().catch(e => { refs.delete(L.id); throw e; }));
  return refs.get(L.id);
}
export const forget = id => refs.delete(id);

export function readCard(L, ref, img) {
  const a = lineUp(ref.feat, img); if (!a.ok) return { ok: false, inliers: a.inliers };
  const at = place(a.H, a.bend), page = flatten(img, at, [0, 0, L.w, L.h], L.w);
  const cells = measure(L, ref, page), flat = place(a.H, null), grow = (f, x, y) => { const e = 14, p = f(x - e, y), q = f(x + e, y), u = f(x, y - e), v = f(x, y + e); return [(q[0] - p[0]) / 2 / e, (v[0] - u[0]) / 2 / e, (q[1] - p[1]) / 2 / e, (v[1] - u[1]) / 2 / e]; };
  for (const c of cells) { c.sure = a.sure(...c.c); const h = grow(flat, ...c.c), b = grow(at, ...c.c), d = h[0] * h[3] - h[1] * h[2], m = [(h[3] * b[0] - h[1] * b[2]) / d, (h[3] * b[1] - h[1] * b[3]) / d, (h[0] * b[2] - h[2] * b[0]) / d, (h[0] * b[3] - h[2] * b[1]) / d]; c.warp = Math.hypot(m[0] - 1, m[1], m[2], m[3] - 1); } // how much the paper seems stretched here
  return { ok: true, inliers: a.inliers, support: a.support, at, page, cells };
}
/* Cards without printed boxes: people write anywhere in a table cell. Every pen mark on the page is traced as one
   piece and given to the cell that holds most of it, so a tick that runs into the next cell still counts once. */
function traceCells(L, ref, P) {
  const { data: D, width: W, height: H } = P, R = ref.print, E = evenLight(grayOf(P), W, H), Q = 60, qw = Math.ceil(W / Q), tone = []; // tone: colour of the bare paper, block by block
  for (let by = 0; by * Q < H; by++) for (let bx = 0; bx < qw; bx++) { const a = [], b = []; for (let y = by * Q; y < Math.min(H, by * Q + Q); y += 5) for (let x = bx * Q; x < Math.min(W, bx * Q + Q); x += 5) { const i = y * W + x; if (E[i] < 215 || R[i] < 205) continue; const l = D[i * 4] + D[i * 4 + 1] + D[i * 4 + 2] || 1; a.push(D[i * 4] / l); b.push(D[i * 4 + 1] / l); } tone.push(a.length > 5 ? [med(a), med(b)] : null); }
  const clear = (i, d) => R[i - d] > 205 && R[i + d] > 205 && R[i - d * W] > 205 && R[i + d * W] > 205, far = new Uint8Array(W * H); for (let y = 8; y < H - 8; y++) for (let x = 8; x < W - 8; x++) { const i = y * W + x; if (R[i] > 205 && clear(i, 2) && clear(i, 4)) far[i] = clear(i, 6) && clear(i, 8) ? 2 : 1; } // 2: well away from any print
  const own = new Int32Array(W * H).fill(-1); L.marks.forEach((m, k) => { const [rx, ry] = [].concat(m[4], m[4]); for (let y = Math.max(0, Math.round(m[3] - ry)); y <= Math.min(H - 1, m[3] + ry); y++) for (let x = Math.max(0, Math.round(m[2] - rx)); x <= Math.min(W - 1, m[2] + rx); x++) own[y * W + x] = k; });
  const ink = new Uint8Array(W * H); for (let i = 0; i < ink.length; i++) if (own[i] >= 0 && far[i]) { const t = tone[(((i / W) | 0) / Q | 0) * qw + ((i % W) / Q | 0)], l = D[i * 4] + D[i * 4 + 1] + D[i * 4 + 2] || 1; if (E[i] < 188 || t && E[i] < 226 && 2 * (Math.abs(D[i * 4] / l - t[0]) + Math.abs(D[i * 4 + 1] / l - t[1])) > .13) ink[i] = 1; }
  const lum = (x, y) => { const i = (Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x))) * 4; return D[i] + D[i + 1] + D[i + 2]; };
  const stands = (x, y) => { const l = lum(x, y) * 1.12; for (const d of [12, 24, 40]) for (const [u, v] of [[1, 0], [0, 1], [.7, .7], [.7, -.7]]) { const a = Math.round(u * d), b = Math.round(v * d); if (lum(x + a, y + b) > l && lum(x - a, y - b) > l) return true; } return false; }; // brighter paper on both sides; a shadow has it on one side only
  const got = L.marks.map(() => 0), st = [], J = 8;
  for (let i0 = 0; i0 < ink.length; i0++) { if (ink[i0] !== 1) continue; let n = 0, deep = 0, lone = 0, x0 = W, x1 = 0, y0 = H, y1 = 0; const by = new Map(); st.push(i0); ink[i0] = 2; // small gaps are bridged, that is where the printed lines were left out
    while (st.length) { const p = st.pop(), x = p % W, y = (p / W) | 0; n++; if (far[p] > 1) deep++; if (stands(x, y)) lone++; by.set(own[p], (by.get(own[p]) || 0) + 1); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); for (let v = -J; v <= J; v++) for (let u = -J; u <= J; u++) { if (u && v && Math.abs(u) + Math.abs(v) > 3) continue; const X = x + u, Y = y + v; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const q = Y * W + X; if (ink[q] === 1) { ink[q] = 2; st.push(q); } } }
    if (deep < n * .25 || lone < n * .15) continue; const top = Math.max(...by.values()); // neither a sliver of a printed line nor the edge of a shadow is a mark
    for (const [k, v] of by) { const s = [].concat(L.marks[k][4], L.marks[k][4]), r = Math.min(s[0], s[1]); if (Math.max(x1 - x0, y1 - y0) > r * .35 && (v === top || v > n * .4)) got[k] += v; } }
  return L.marks.map((m, k) => { const s = [].concat(m[4], m[4]), r = Math.min(s[0], s[1]); return Math.min(1, got[k] / (1.5 * r * r)); });
}
function measure(L, ref, P) {
  const traced = L.marks.some(m => m[5] === 'c') ? traceCells(L, ref, P) : null;
  const { data: D, width: W, height: H } = P, R = ref.print, blank = (x, y) => R[y * W + x] > 205, inside = (x, y) => x >= 1 && y >= 1 && x < W - 1 && y < H - 1;
  return L.marks.map(([id, col, cx0, cy0, size, sh], nth) => {
    if (sh === 'c') return { id, col, shape: sh, arms: 0, f: traced[nth], seen: 1, c: [cx0, cy0] };
    const rx = Array.isArray(size) ? size[0] : size, ry = Array.isArray(size) ? size[1] : size, r = Math.min(rx, ry);
    // settle on the printed outline, a few pixels at most
    let cx = cx0, cy = cy0, seen = 0; if (sh !== 'c') { const ring = []; for (let i = 0; i < 36; i++) { const t = i / 36 * 6.2832; let u = Math.cos(t), v = Math.sin(t); if (sh === 'q') { const k = Math.max(Math.abs(u), Math.abs(v)); u /= k; v /= k; if (Math.abs(u) > .8 && Math.abs(v) > .8) continue; } ring.push([u, v]); }
      const lum = (x, y) => { const i = (Math.round(y) * W + Math.round(x)) * 4; return D[i] + D[i + 1] + D[i + 2]; };
      const look = (reach, step, bx, by, cost) => { let best = -1, at = [bx, by]; for (let dy = -reach; dy <= reach; dy += step) for (let dx = -reach; dx <= reach; dx += step) { let s = 0; for (const [u, v] of ring) { const x = bx + dx + u * r, y = by + dy + v * r; if (!inside(x - 4, y - 4) || !inside(x + 4, y + 4)) continue; const o = lum(x, y), a = lum(x + u * 4, y + v * 4), b = lum(x - u * 4, y - v * 4); if (o < Math.max(a, b) * .93) s += o < Math.min(a, b) * .97 ? 1 : .6; } s = s / ring.length - (dx * dx + dy * dy) * cost; if (s > best) { best = s; at = [bx + dx, by + dy]; } } return [best, ...at]; };
      let z = look(4, 1, cx0, cy0, .006); if (z[0] < .62) { const far = look(15, 2, cx0, cy0, .0009), fine = look(2, 1, far[1], far[2], .004); if (fine[0] > .72 && fine[0] > z[0] + .2) z = fine; } seen = z[0]; if (z[0] >= .45) { cx = z[1]; cy = z[2]; } }
    const strip = (x0, x1, y0, y1) => { const a = []; for (let y = Math.round(y0); y <= y1; y++) for (let x = Math.round(x0); x <= x1; x++) if (inside(x, y) && blank(x, y)) { const i = (y * W + x) * 4; a.push([D[i], D[i + 1], D[i + 2]]); } if (a.length < 10) return null; a.sort((p, q) => q[0] + q[1] + q[2] - p[0] - p[1] - p[2]); const b = a.slice(a.length * .1 | 0, Math.max(3, a.length * .65 | 0)); return [0, 1, 2].map(k => med(b.map(p => p[k]))); };
    let A = strip(cx - 2.6 * r, cx - 1.5 * r, cy - .8 * r, cy + .8 * r), B = strip(cx + 1.5 * r, cx + 2.6 * r, cy - .8 * r, cy + .8 * r); const T = !A && !B ? strip(cx - r, cx + r, cy - 1.45 * r, cy - 1.15 * r) || strip(cx - r, cx + r, cy + 1.15 * r, cy + 1.45 * r) || [225, 225, 225] : null; A ||= B || T; B ||= A;
    const SEC = 12, near = Array.from({ length: SEC }, () => []); if (sh !== 'c') for (let y = Math.round(cy - 1.75 * r); y <= cy + 1.75 * r; y++) for (let x = Math.round(cx - 1.75 * r); x <= cx + 1.75 * r; x++) { const d = Math.max(Math.abs(x - cx), Math.abs(y - cy)) / r; if (d < 1.2 || !inside(x, y) || !blank(x, y)) continue; const i = (y * W + x) * 4; near[Math.floor((Math.atan2(y - cy, x - cx) / 6.283185 + 1) * SEC) % SEC].push(D[i] + D[i + 1] + D[i + 2]); }
    const rim = near.map(a => a.length < 5 ? 0 : a.sort((p, q) => q - p)[a.length * .35 | 0]);
    const la = A[0] + A[1] + A[2], lb = B[0] + B[1] + B[2], edge = Math.min(la, lb) < Math.max(la, lb) * .88, q = sh === 'c' ? .8 : .66; let n = 0, ink = 0, sx = 0, sy = 0, dark = 0; const rows = new Set();
    for (let y = Math.round(cy - q * ry); y <= cy + q * ry; y++) for (let x = Math.round(cx - q * rx); x <= cx + q * rx; x++) {
      const u = (x - cx) / rx, v = (y - cy) / ry; if (sh === 'o' && u * u + v * v > .44 || !inside(x, y)) continue; if (sh === 'c' && !blank(x, y)) continue;
      const i = (y * W + x) * 4, w = edge ? (la < lb ? 0 : 1) : Math.min(1, Math.max(0, (u + 2) / 4)), p0 = A[0] * (1 - w) + B[0] * w, p1 = A[1] * (1 - w) + B[1] * w, p2 = A[2] * (1 - w) + B[2] * w, lp = p0 + p1 + p2 || 1, l = D[i] + D[i + 1] + D[i + 2] || 1, drop = 1 - l / lp, ch = Math.abs(D[i] / l - p0 / lp) + Math.abs(D[i + 1] / l - p1 / lp) + Math.abs(D[i + 2] / l - p2 / lp);
      let paper = lp; if (sh !== 'c') { const t = (Math.atan2(y - cy, x - cx) / 6.283185 + 1) * SEC, k = rim[Math.floor(t) % SEC]; if (k && k < lp) paper = Math.max(k, lp * .55); }
      n++; if (1 - l / paper > .2 && drop > .2 || ch > .13) { ink++; sx += u; sy += v; dark += Math.max(drop, ch); }
    }
    // ink that runs out of the box on all sides: how many of the four quarters around it are touched
    let arms = 0; if (sh !== 'c') { const lp = (la + lb) / 2, qn = [0, 0, 0, 0]; for (let y = Math.round(cy - 1.5 * r); y <= cy + 1.5 * r; y++) for (let x = Math.round(cx - 2.7 * r); x <= cx + 2.7 * r; x++) { const u = Math.abs(x - cx) / r; if (u < 1.35 || !inside(x, y) || !blank(x, y) || !blank(x, y - 3) || !blank(x, y + 3)) continue; const i = (y * W + x) * 4, l = D[i] + D[i + 1] + D[i + 2] || 1, ch = Math.abs(D[i] / l - A[0] / la) + Math.abs(D[i + 1] / l - A[1] / la) + Math.abs(D[i + 2] / l - A[2] / la); if (1 - l / lp > .2 || ch > .13) qn[(x > cx ? 1 : 0) + (y > cy ? 2 : 0)]++; } arms = qn.filter(v => v >= 6).length; }
    return { id, col, shape: sh, arms, f: n ? ink / n : 0, dark: ink ? dark / ink : 0, off: ink ? [sx / ink, sy / ink] : [0, 0], seen, c: [cx, cy] };
  });
}

const LOW = .05, HIGH = .105; // share of a box that is inked: below LOW is empty, above HIGH is marked
/* Returns the marks plus every reason for doubt. kind: 'mark' = one route looks odd, a second opinion can settle it;
   'photo' = the picture itself cannot be trusted there; 'card' = about the whole card. */
export function judgeCard(L, r) {
  const m = {}, odd = [], info = new Map(routesOf(L).map(x => [x.id, x])), on = r.cells.filter(c => c.f >= HIGH), mf = med(on.map(c => c.f)), by = {}, multi = [], single = [];
  const say = c => { const x = info.get(c.id); return x.g.cols.length > 1 ? `${x.label} ${x.g.cols[c.col].name.toLowerCase()}` : x.label; }, add = (kind, ids, text) => odd.push({ kind, ids, text });
  for (const c of r.cells) (by[c.id] ??= []).push(c);
  for (const id in by) { const g = info.get(id).g, hit = by[id].filter(c => c.f >= HIGH).map(c => c.col + 1); if (hit.length) m[id] = bestCol(g, hit); if (hit.length > 1) multi.push(id); else if (hit.length) single.push(id); }
  const wide = on.filter(c => c.arms >= 3);
  for (const id in by) for (const c of by[id]) {
    const g = info.get(id).g;
    if (c.f > LOW && c.f < HIGH && !(m[id] && g.cols[c.col].pts <= g.cols[m[id] - 1].pts)) add('mark', [id], `${say(c)}: very faint mark`);
    else if (c.f > .78 && mf < .6 && on.length >= 4 && on.filter(o => o.f > .66).length <= Math.max(1, on.length * .1)) add('mark', [id], `${say(c)}: scribbled over, maybe cancelled`);
    else if (c.f >= HIGH && c.arms === 4 && c.f < .7 && on.length >= 4 && wide.length <= 2 && multi.includes(id)) add('mark', [id], `${say(c)}: crossed over, maybe cancelled`); // a thin cross running out of the box on every side, while other marks stay inside
  }
  // someone who fills one box per route everywhere, but two on a single route, probably crossed one out
  if (multi.length <= 2 && single.length >= 4 * multi.length) for (const id of multi) if (!odd.some(o => o.ids.includes(id))) add('mark', [id], `${info.get(id).label}: more than one box is marked, unlike the other routes`);
  // boxes that are not where they should be, or paper that seems torn sideways: bent, dark or cut off there, so nothing read around it is trusted
  let lost = r.cells.filter(c => c.f < .3 && c.shape !== 'c' && c.seen < .56 && c.sure < .06); if (lost.length < 2) lost = []; if (r.cells.filter(c => c.warp > .5).length > 1) lost.push(...r.cells.filter(c => c.warp > .4));
  if (lost.length) { const ids = [...new Set(lost.map(c => c.id))]; add('photo', ids, `Part of the photo is too dark, bent or cut off (${[...new Set(ids.map(i => info.get(i).g.name))].join(', ')}). Check those rows or take the photo again`); }
  if (!on.length) add('card', [], 'No marks found on the card');
  if (r.inliers < 34) add('photo', [], 'Photo is hard to line up (blurred, cropped or folded)');
  return { m, odd, unclear: Object.keys(by).filter(id => by[id].some(c => c.f > .02 && c.f < .2)) };
}
