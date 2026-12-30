// Learns a new card design from its blank version: finds the boxes, groups them into tables,
// and turns the organiser's answers into a layout that card.js can read with.
import { grayOf, evenLight } from './scan.js?v=14';
const med = a => { a = Array.from(a).sort((x, y) => x - y); return a[a.length >> 1] ?? 0; };

export function findShapes(img) { // closed white shapes surrounded by print: boxes, circles and empty table cells
  const { width: W, height: H } = img, g = evenLight(grayOf(img), W, H), out = [], seen = new Uint8Array(W * H), st = new Int32Array(W * H), ink = 196, U = Math.max(W, H) / 1.39, lo = U * .009, hi = U * .062;
  for (let i0 = 0; i0 < W * H; i0++) {
    if (seen[i0] || g[i0] < ink) continue; let sp = 0, n = 0, x0 = W, x1 = 0, y0 = H, y1 = 0; st[sp++] = i0; seen[i0] = 1;
    while (sp) { const p = st[--sp], x = p % W, y = (p / W) | 0; n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (x && !seen[p - 1] && g[p - 1] >= ink) { seen[p - 1] = 1; st[sp++] = p - 1; } if (x < W - 1 && !seen[p + 1] && g[p + 1] >= ink) { seen[p + 1] = 1; st[sp++] = p + 1; } if (y && !seen[p - W] && g[p - W] >= ink) { seen[p - W] = 1; st[sp++] = p - W; } if (y < H - 1 && !seen[p + W] && g[p + W] >= ink) { seen[p + W] = 1; st[sp++] = p + W; } }
    const w = x1 - x0 + 1, h = y1 - y0 + 1, full = n / (w * h), ar = w / h; if (h < lo || w < lo || h > U * .12 || w > U * .5) continue;
    const c = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: w + 2, h: h + 2 };
    if (ar > .78 && ar < 1.28 && Math.max(w, h) < hi && full > .9) out.push({ ...c, s: 'q' });
    else if (ar > .84 && ar < 1.19 && Math.max(w, h) < hi && full > .73 && full < .86) out.push({ ...c, s: 'o' });
    else if (full > .9 && h > U * .013 && ar > .5 && ar < 9) { let dirt = 0; for (let y = y0 + 3; y <= y1 - 3; y++) for (let x = x0 + 3; x <= x1 - 3; x++) if (g[y * W + x] < ink) dirt++; if (dirt < 4) out.push({ ...c, s: 'c' }); }
  }
  return out;
}
export function findTables(shapes, W) { // rows and columns of equal shapes
  const tables = [];
  for (const kinds of [['q', 'o'], ['c']]) {
    const S = shapes.filter(s => kinds.includes(s.s)), cols = [];
    for (const s of S.slice().sort((a, b) => a.y - b.y)) { const c = cols.find(c => c.s === s.s && Math.abs(c.x - s.x) < s.w * .3 && Math.abs(c.w - s.w) < s.w * .2 && Math.abs(c.h - s.h) < s.h * .22); if (c) { c.a.push(s); c.x = med(c.a.map(q => q.x)); } else cols.push({ x: s.x, w: s.w, h: s.h, s: s.s, a: [s] }); }
    const runs = []; for (const c of cols) { const gaps = c.a.slice(1).map((s, i) => s.y - c.a[i].y), g = med(gaps.filter(v => v > c.h * .9)) || 0; let run = [c.a[0]]; const end = () => { if (run.length) runs.push({ x: c.x, s: c.s, g: run.length > 1 ? med(run.slice(1).map((s, i) => s.y - run[i].y)) : 0, a: run }); }; for (let i = 1; i < c.a.length; i++) { const d = c.a[i].y - c.a[i - 1].y, prev = run.length > 1 ? run[run.length - 1].y - run[run.length - 2].y : g; if (Math.abs(d - Math.min(prev, g || prev)) < Math.max(4, d * .16)) run.push(c.a[i]); else { end(); run = [c.a[i]]; } } end(); }
    runs.sort((a, b) => a.a[0].y - b.a[0].y || a.x - b.x); const used = new Set();
    for (const r of runs) { if (used.has(r)) continue; const same = runs.filter(o => !used.has(o) && o.a.length === r.a.length && o.a.every((s, i) => Math.abs(s.y - r.a[i].y) < Math.max(5, s.h * .45))).sort((a, b) => a.x - b.x); same.forEach(o => used.add(o));
      const dx = same.slice(1).map((o, i) => o.x - same[i].x), m = Math.min(...dx, W), parts = [[same[0]]]; same.slice(1).forEach((o, i) => { if (dx[i] > m * 1.75 && dx[i] > W * .12) parts.push([]); parts[parts.length - 1].push(o); });
      for (const p of parts) { const rows = r.a.length, n = rows * p.length; if (n < 4 || kinds[0] === 'c' && (rows < 3 || p.length > 12)) continue; tables.push({ grid: Array.from({ length: rows }, (_, i) => p.map(o => { const s = o.a[i]; return { x: +s.x.toFixed(1), y: +s.y.toFixed(1), r: s.s === 'c' ? [+(s.w / 2).toFixed(1), +(s.h / 2).toFixed(1)] : +((s.w + s.h) / 4).toFixed(1), s: s.s }; })) }); } }
    if (tables.length) break; // empty cells only matter on cards without printed boxes
  }
  const box = t => { const a = t.grid.flat(); return [Math.min(...a.map(c => c.x)), Math.min(...a.map(c => c.y)), Math.max(...a.map(c => c.x)), Math.max(...a.map(c => c.y))]; };
  tables.forEach(t => { t.box = box(t); t.way = 'rows'; }); // reading order: down the left side, then the next column of tables
  const lanes = []; for (const t of tables.slice().sort((a, b) => a.box[0] - b.box[0])) { const l = lanes.find(l => Math.abs(l.x - t.box[0]) < W * .08); if (l) l.t.push(t); else lanes.push({ x: t.box[0], t: [t] }); }
  return lanes.flatMap(l => l.t.sort((a, b) => a.box[1] - b.box[1]));
}
/* A table can be read three ways: every row is a route, every column is a route, or every box is a route. */
export const shape = t => { const r = t.grid.length, c = t.grid[0].length; return t.way === 'rows' ? { n: r, cols: c, at: (i, k) => t.grid[i][k] } : t.way === 'cols' ? { n: c, cols: r, at: (i, k) => t.grid[k][i] } : { n: r * c, cols: 1, at: i => t.grid[(i / c) | 0][i % c] }; };
export const splitAt = (t, k) => [t.grid.map(r => r.slice(0, k)), t.grid.map(r => r.slice(k))].map(grid => { const a = grid.flat(); return { ...t, grid, box: [Math.min(...a.map(c => c.x)), Math.min(...a.map(c => c.y)), Math.max(...a.map(c => c.x)), Math.max(...a.map(c => c.y))], cols: null, name: '' }; });
export function gridBetween(a, b, rows, cols, r, s = 'q') { // boxes marked by hand: first and last box plus the counts
  const at = (p, q, i, n) => n < 2 ? p : p + (q - p) * i / (n - 1); return { way: 'rows', hand: { a, b, rows, cols }, box: [a[0], a[1], b[0], b[1]], grid: Array.from({ length: rows }, (_, i) => Array.from({ length: cols }, (_, k) => ({ x: at(a[0], b[0], k, cols), y: at(a[1], b[1], i, rows), r, s }))) };
}
const KEYS = 'GYBRABCDEFHIJKLMNOPQSTUVWXZ';
export function buildLayout({ id, title, w, h, ref, tables, name, phone }) {
  const used = new Set(), key = n => { const w1 = (n || '').normalize('NFD').replace(/[^A-Za-z]/g, '').toUpperCase(); for (const c of w1 + KEYS) if (!used.has(c)) { used.add(c); return c; } return 'Z' + used.size; };
  const groups = [], marks = [];
  for (const t of tables) { const q = shape(t), k = key(t.name); groups.push({ key: k, name: t.name, color: t.color, n: q.n, first: t.first || 1, cols: t.cols.map(c => ({ name: c.name, pts: +c.pts || 0 })) }); for (let i = 0; i < q.n; i++) for (let c = 0; c < q.cols; c++) { const m = q.at(i, c); marks.push([k + (i + 1), c, m.x, m.y, m.r, m.s]); } }
  return { id, title, w, h, ref, groups, marks, name, phone };
}

export function tint(img, box) { // the strongest colour printed just above or around a table, if there is one
  const { data: D, width: W, height: H } = img, n = new Map(), U = Math.max(W, H) / 1500, x0 = Math.max(0, box[0] - 260 * U | 0), x1 = Math.min(W - 1, box[2] + 30 * U | 0), y0 = Math.max(0, box[1] - 95 * U | 0), y1 = Math.min(H - 1, box[3] + 10 * U | 0);
  for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) { const i = (y * W + x) * 4, a = D[i], b = D[i + 1], c = D[i + 2]; if (Math.max(a, b, c) - Math.min(a, b, c) < 70) continue; const k = (a >> 5) * 64 + (b >> 5) * 8 + (c >> 5), v = n.get(k) || [0, 0, 0, 0]; v[0]++; v[1] += a; v[2] += b; v[3] += c; n.set(k, v); }
  const v = [...n.values()].sort((a, b) => b[0] - a[0])[0]; return v && v[0] > 60 ? '#' + [1, 2, 3].map(k => Math.round(v[k] / v[0]).toString(16).padStart(2, '0')).join('') : '';
}
