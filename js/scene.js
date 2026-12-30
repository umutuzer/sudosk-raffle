// Night sky with snow and fireworks, and the summit push used to reveal a winner.
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const BUFF = ['#5b86b5', '#f0596c', '#b5305f', '#ffd166', '#dfeaf4', '#2aa35a'];
const rnd = (a, b) => a + Math.random() * (b - a);
export function seeded(s) { return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
export function fitCanvas(cv) { const d = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight; if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); } const c = cv.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0); return [c, w, h]; }

export class Fire {
  constructor() { this.p = []; this.r = []; }
  launch(x, y0, y1) { this.r.push({ x, y: y0, to: y1, v: (y1 - y0) / 55, c: BUFF[Math.random() * 6 | 0] }); }
  burst(x, y, c, k = 1) { const n = 46 * k | 0, ring = Math.random() < .4; for (let i = 0; i < n; i++) { const a = i / n * 6.283, v = (ring ? 2.6 : rnd(.6, 3.1)) * k; this.p.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 1, d: rnd(.010, .019), c: Math.random() < .2 ? '#fff' : c }); } }
  step(c) {
    this.r = this.r.filter(r => { r.y += r.v; c.globalAlpha = .9; c.fillStyle = '#ffe9b8'; c.fillRect(r.x - 1, r.y, 2, 9); if (r.y <= r.to) { this.burst(r.x, r.y, r.c); return false; } return true; });
    this.p = this.p.filter(p => { p.x += p.vx; p.y += p.vy; p.vx *= .98; p.vy = p.vy * .98 + .022; p.l -= p.d; if (p.l <= 0) return false; c.globalAlpha = p.l; c.strokeStyle = p.c; c.lineWidth = 2; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 3, p.y - p.vy * 3); c.stroke(); return true; });
    c.globalAlpha = 1;
  }
}
export function sky(cv, lively) { // lively(): fireworks only on the home page
  const flakes = Array.from({ length: innerWidth < 700 ? 50 : 100 }, () => ({ x: Math.random(), y: Math.random(), r: rnd(.7, 2.4), s: rnd(.25, .8), w: rnd(0, 6) })), stars = Array.from({ length: 90 }, () => [Math.random(), Math.random() * .6, rnd(.4, 1.3)]), fire = new Fire(); let n = 0;
  const frame = () => {
    const [c, w, h] = fitCanvas(cv); c.clearRect(0, 0, w, h); n++;
    c.fillStyle = '#dfeaf4'; for (const [x, y, r] of stars) { c.globalAlpha = .35 + .3 * Math.sin(n / 60 + x * 40); c.fillRect(x * w, y * h, r, r); } c.globalAlpha = 1;
    if (lively()) { if (n % 170 === 30) fire.launch(rnd(.35, .95) * w, h * .7, h * rnd(.08, .3)); } fire.step(c);
    c.fillStyle = '#fff'; for (const f of flakes) { f.y += f.s / h; f.x += Math.sin(n / 90 + f.w) * .25 / w; if (f.y > 1) { f.y = -.01; f.x = Math.random(); } c.globalAlpha = .25 + f.r * .22; c.beginPath(); c.arc(f.x * w, f.y * h, f.r, 0, 7); c.fill(); } c.globalAlpha = 1;
    if (!calm) requestAnimationFrame(frame);
  }; frame(); if (calm) addEventListener('resize', frame);
}

const TOP = 5137; // Mount Ararat, metres
export class Summit {
  constructor(cv) { this.cv = cv; this.people = []; this.fire = new Fire(); this.t = -1; this.n = 0; this.flag = null; this.live = true; const go = () => { if (!this.live || !cv.isConnected) return; this.draw(); requestAnimationFrame(go); }; requestAnimationFrame(go); }
  stop() { this.live = false; }
  setPeople(list) { if (this.t >= 0) return; const old = new Map(this.people.map(p => [p.id, p])); const mx = Math.max(1, ...list.map(p => p.tickets)); this.people = list.map(p => { const o = old.get(p.id); return { id: p.id, name: p.name, r: 1.6 + 2.6 * Math.sqrt(p.tickets / mx), u: o?.u ?? rnd(-1, 1), w: o?.w ?? rnd(0, 6), out: Infinity, at: 0, base: o?.base ?? rnd(0, .1) }; }); }
  geo(w, h) {
    const peak = [w * .5, h * .2], base = h * 1.02, half = Math.min(w * .72, h * 1.15);
    if (this.gk !== w + 'x' + h) { this.gk = w + 'x' + h; const r = seeded(29), side = s => { const a = []; for (let i = 1; i <= 11; i++) { const p = i / 11; a.push([peak[0] + s * half * Math.pow(p, 1.12) + (r() - .5) * half * .07, peak[1] + (base - peak[1]) * p + (r() - .5) * h * .035]); } return a; }; this.L = side(-1); this.R = side(1); this.M = []; for (let i = 1; i <= 11; i++) { const p = i / 11; this.M.push([peak[0] + (r() - .35) * half * .3 * p, peak[1] + (base - peak[1]) * p]); } }
    return { peak, base, half };
  }
  push(winId) { // resolves when the summit is reached
    const rest = this.people.filter(p => p.id !== winId).sort(() => Math.random() - .5), n = rest.length;
    this.win = this.people.find(p => p.id === winId); this.flag = null; this.dur = calm ? 1500 : 12500;
    rest.forEach((p, i) => { const left = n - i; p.out = left <= 3 ? .93 - left * .035 : left <= 9 ? .82 - (left - 3) * .035 : .12 + .47 * (i / Math.max(1, n - 9)); });
    this.t0 = performance.now(); this.t = 0;
    return new Promise(r => { this.done = r; });
  }
  skip() { if (this.t >= 0 && !this.flag) this.t0 = performance.now() - this.dur; }
  reset() { this.t = -1; this.flag = null; this.win = null; for (const p of this.people) p.out = Infinity; }
  draw() {
    const [c, w, h] = fitCanvas(this.cv); if (!w) return; this.n++; const { peak, base, half } = this.geo(w, h); c.clearRect(0, 0, w, h);
    if (this.t >= 0) { this.t = Math.min(1, (performance.now() - this.t0) / this.dur); if (this.t >= 1 && !this.flag) { this.flag = this.n; for (let i = 0; i < 3; i++) this.fire.burst(peak[0] + rnd(-.25, .25) * w, peak[1] + rnd(-.1, .1) * h, BUFF[i], 1.3); this.done?.(this.win); } }
    if (this.flag && this.n - this.flag < 600 && (this.n - this.flag) % 26 === 0) this.fire.launch(rnd(.08, .92) * w, h * .75, h * rnd(.06, .34)); this.fire.step(c);
    const poly = (pts, f) => { c.fillStyle = f; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.closePath(); c.fill(); };
    poly([[0, h * .74], [w * .12, h * .6], [w * .24, h * .7], [w * .36, h * .57], [w * .5, h * .7], [w * .66, h * .56], [w * .79, h * .69], [w * .9, h * .58], [w, h * .7], [w, h], [0, h]], '#2c3a6e');
    poly([peak, ...this.R, [peak[0], h * 1.1], ...this.L.slice().reverse()], '#43639a'); poly([peak, ...this.R, ...this.M.slice().reverse()], '#2a3768');
    const cap = (S, f) => { const a = [peak]; for (let i = 0; i < 4; i++) a.push(S[i]); a.push([S[3][0] * .75 + this.M[3][0] * .25, S[3][1] - h * .05], [S[3][0] * .5 + this.M[3][0] * .5, S[3][1] + h * .03], [S[3][0] * .25 + this.M[3][0] * .75, S[2][1]], this.M[3]); for (let i = 3; i--;) a.push(this.M[i]); poly(a, f); }; cap(this.L, '#f3f7fb'); cap(this.R, '#b9cbe0');
    poly([[0, h * .9], [w * .1, h * .84], [w * .2, h * .91], [w * .33, h * .83], [w * .47, h * .92], [w * .6, h * .85], [w * .74, h * .93], [w * .86, h * .84], [w, h * .9], [w, h], [0, h]], '#b5305f'); poly([[0, h * .97], [w * .16, h * .92], [w * .3, h * .98], [w * .55, h * .93], [w * .7, h * .985], [w * .9, h * .93], [w, h * .97], [w, h], [0, h]], '#5a2150');
    const ease = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2, going = this.t >= 0 ? this.people.filter(p => this.t < p.out) : [];
    const spot = p => { const t = Math.max(0, this.t), a = Math.min(t, p.out), top = p === this.win; let q = p.base + (1 - p.base) * ease(a) * (top ? 1 : .97); if (!top) q = Math.min(q, .965); q = Math.max(0, q + (top && t >= 1 ? 0 : Math.sin(a * 22 + p.w) * .012)); const y = base - h * .16 - (base - h * .16 - peak[1]) * q, x = peak[0] + p.u * half * .8 * (1 - q) + (t >= 1 && top ? 0 : Math.sin(a * 30 + p.w) * 7); return [x, y, q]; };
    const tags = [], names = going.length <= 9; let lead = 0; c.font = '600 14px Hanken, sans-serif'; c.textAlign = 'left'; c.textBaseline = 'middle';
    for (const p of this.people) {
      const [x, y, q] = spot(p), up = this.t < 0 || this.t < p.out; if (up) lead = Math.max(lead, q);
      if (up) { const R = p.r * 6 * (1 + .12 * Math.sin(this.n / 14 + p.w)), g = c.createRadialGradient(x, y, 0, x, y, R); g.addColorStop(0, 'rgba(255,226,150,.95)'); g.addColorStop(.25, 'rgba(255,209,102,.5)'); g.addColorStop(1, 'rgba(255,209,102,0)'); c.fillStyle = g; c.beginPath(); c.arc(x, y, R, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, p.r * .75, 0, 7); c.fill(); }
      else { c.fillStyle = '#f0596c'; const s = p.r * 1.7; c.beginPath(); c.moveTo(x - s, y + s * .7); c.lineTo(x, y - s * .7); c.lineTo(x + s, y + s * .7); c.fill(); }
      if (names && up && this.t >= 0 && !this.flag) tags.push([x, y, p.name, p.u]);
    }
    for (const sd of [-1, 1]) { let ly = -99; for (const [x, y, n] of tags.filter(t => (t[3] < 0) === (sd < 0)).sort((a, b) => a[1] - b[1])) { ly = Math.max(ly + 28, y); const tw = c.measureText(n).width, off = Math.max(26, w * .035), lx = Math.max(12, Math.min(w - tw - 12, sd > 0 ? x + off : x - off - tw)); c.strokeStyle = '#ffd166'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, y); c.lineTo(sd > 0 ? lx - 6 : lx + tw + 6, ly); c.stroke(); c.fillStyle = '#141634'; c.fillRect(lx - 7, ly - 12, tw + 14, 24); c.fillStyle = '#fff'; c.fillText(n, lx, ly + 1); } }
    if (this.flag) { const k = Math.min(1, (this.n - this.flag) / 24), H = 64 * k, x = peak[0], y = peak[1]; c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - H); c.stroke(); ['#5b86b5', '#f0596c', '#b5305f', '#5a2150'].forEach((f, i) => { c.fillStyle = f; c.beginPath(); for (let j = 0; j <= 10; j++) c.lineTo(x + 2 + j * 5.4 * k, y - H + i * 8.5 * k + Math.sin(this.n / 9 + j * .55) * 3 * j / 10); for (let j = 10; j >= 0; j--) c.lineTo(x + 2 + j * 5.4 * k, y - H + (i + 1) * 8.5 * k + .5 + Math.sin(this.n / 9 + j * .55) * 3 * j / 10); c.fill(); }); }
    this.onTick?.({ metres: Math.round(lead * TOP), left: going.length, count: this.t >= 0 && !this.flag ? Math.ceil((1 - this.t) * this.dur / 1000) : 0 });
  }
}
