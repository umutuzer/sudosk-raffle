import { CARD_2027, routesOf, pointsOf } from './card.js?v=14';
import * as db from './db.js?v=14';
import { ask, askName, checkKey } from './ai.js?v=14';
import { sky, Summit, calm, seeded } from './scene.js?v=14';
import { $, el, num, plural, dlg, toast, canvasOf, toUrl, openPhoto, draw, bitsOf } from './ui.js?v=14';
import { readPhoto } from './read.js?v=14';
import { lab } from './newcard.js?v=14';
import { qrcode } from './qrcode.js';

const app = $('#app');
const label = id => ROUTES.find(r => r.id === id)?.label || id;
const norm = s => (s || '').toLocaleLowerCase('tr').replace(/[ıi̇]/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const who = c => c.name || 'Name on card';
const thumb = c => safeImg(c?.crop) ? el('img', { src: safeImg(c.crop), alt: '', style: L === CARD_2027 ? null : 'object-position:50% 50%' }) : el('span', { class: 'noimg' }, c?.manual ? 'Added by hand' : '');
const many = (n, w) => `${num(n)} ${w}${n === 1 ? '' : /(s|x|sh|ch)$/.test(w) ? 'es' : 's'}`;
const safeImg = u => typeof u === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(u) ? u : '';

/* ---------- state worked out from the shared records ---------- */
/* One raffle after another: the 2026-2027 one is built in, later ones come with their own card and settings. */
const FIRST = { title: 'New Year climbing raffle', year: '2027', half: true, layout: CARD_2027.id };
const LAST = 'sudosk-raffle-title'; let EV = FIRST, L = CARD_2027, ROUTES = routesOf(L);
const layouts = () => [CARD_2027, ...Object.entries(db.files()).filter(([p, x]) => p.startsWith('layouts/') && x?.groups?.length && x?.marks?.length).map(([, x]) => x)];
const eventOf = id => id ? db.files()[`events/${id}/event.json`] : FIRST;
const closed = () => db.shown() !== db.current(); // an older raffle: look, do not touch
const refUrl = l => /^layouts\//.test(l.ref) ? db.picture(l.ref) : l.ref;
const marksOf = c => { const m = {}; if (c.m) { for (const r of ROUTES) { const k = +c.m[r.id]; if (k && r.g.cols[k - 1]) m[r.id] = k; } return m; } for (const r of ROUTES) { if (c.flashes?.includes?.(r.id)) m[r.id] = 2; else if (c.tops?.includes?.(r.id)) m[r.id] = 1; } return m; };
const pack = m => L.id === CARD_2027.id ? { tops: ROUTES.filter(r => m[r.id] === 1).map(r => r.id), flashes: ROUTES.filter(r => m[r.id] === 2).map(r => r.id) } : { m: Object.fromEntries(ROUTES.filter(r => m[r.id]).map(r => [r.id, m[r.id]])) };
const tally = m => { const t = new Map(); for (const r of ROUTES) if (m[r.id]) { const k = r.g.cols[m[r.id] - 1].name; t.set(k, [(t.get(k)?.[0] || 0) + 1, m[r.id]]); } return [...t].sort((a, b) => b[1][1] - a[1][1]).map(([k, [n]]) => /^[a-z]+$/i.test(k) ? many(n, k.toLowerCase()) : `${k}: ${n}`).join(', '); };

try { EV = { ...FIRST, ...JSON.parse(localStorage.getItem(LAST)) }; } catch {} // shown until the records arrive

let S = { cards: [], draws: [], won: new Map(), inn: [], total: 0, check: [] }, loaded = false;
function derive() {
  EV = { ...FIRST, half: false, ...eventOf(db.shown()) }; if (EV.layout !== L.id) { L = layouts().find(l => l.id === EV.layout) || CARD_2027; ROUTES = routesOf(L); }
  if (!closed()) try { localStorage.setItem(LAST, JSON.stringify({ title: EV.title, year: EV.year })); } catch {}
  const f = db.files(), C = db.base() + 'cards/', D = db.base() + 'draws/', ids = a => (Array.isArray(a) ? a : []).filter(x => ROUTES.some(r => r.id === x));
  const cards = Object.entries(f).filter(([p]) => p.startsWith(C)).map(([p, c]) => ({ ...c, path: p, id: p.slice(C.length, -5), name: String(c.name || ''), m: marksOf(c), doubts: (c.doubts || []).map(String), notes: (c.notes || []).map(String), routes: ids(c.routes) })).sort((a, b) => (a.at || 0) - (b.at || 0));
  const draws = Object.entries(f).filter(([p]) => p.startsWith(D)).map(([p, d]) => ({ ...d, path: p, seq: +p.slice(D.length, -5) })).sort((a, b) => a.seq - b.seq);
  const won = new Map(draws.filter(d => !d.restored).map(d => [d.card, d])), names = new Map();
  for (const c of cards) {
    c.points = pointsOf(L, c.m); c.tickets = Math.round(EV.half && c.board ? c.points / 2 : c.points); c.won = won.get(c.id); c.why = c.status === 'ok' ? [] : [...c.doubts];
    const k = norm(c.name); if (k && names.has(k) && !c.sameNameOk) c.why.push('Same name as another card. Uploaded twice?'); else if (k) names.set(k, c);
    if (c.status !== 'ok' && !c.why.length) c.why.push('Waiting for someone to confirm it');
    c.check = c.why.length > 0; c.soft = !c.check && !c.won ? c.notes : [];
  }
  const inn = cards.filter(c => !c.check && !c.won && c.tickets > 0);
  S = { cards, draws, won, inn, total: inn.reduce((s, c) => s + c.tickets, 0), check: cards.filter(c => c.check) };
}
let syncing;
let trouble = '';
async function refresh(force) {
  if (!db.store.token) return; if (syncing) return syncing;
  syncing = (async () => { try { const ch = await db.sync(); trouble = ''; if (ch || !loaded || force) { loaded = true; derive(); paint(); } $('#count').classList.remove('off'); } catch (e) { if (e.status === 401 || e.status === 404 && !loaded) { gate(e.message); } else if (e.status !== undefined) { $('#count').classList.add('off'); trouble = e.message; if (!loaded) paint(); if (force) toast(e.message, true); } else console.error(e); } finally { syncing = null; } })();
  return syncing;
}
setInterval(() => { if (!document.hidden) refresh(); }, 6000); document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
const paint = () => { document.title = 'SUDOSK ' + EV.title; $('#past').hidden = !loaded || !closed(); $('#past b').textContent = `${EV.title} ${EV.year}`; $('#count').textContent = loaded ? `${plural(S.inn.length, 'climber')}, ${plural(S.total, 'ticket')} in the raffle` : 'Loading'; cur.update?.(); };

/* ---------- pages ---------- */
let cur = {};
const pages = {
  '': home, upload, cards: () => cards(false), check: () => cards(true), raffle, setup, new: () => lab({ L, layouts, refUrl, events: () => eventsList(), done: async () => { db.look(null); loaded = false; await refresh(true); location.hash = '#/'; } }) };
function go() {
  const m = location.hash.match(/^#t=([\w-]+)/); if (m) { db.store.token = m[1]; history.replaceState(null, '', location.pathname + '#/'); }
  const p = location.hash.replace(/^#\/?/, ''); cur.stop?.(); cur = {}; document.body.className = 'p-' + (p || 'home'); $('#bar').hidden = !p; scrollTo(0, 0);
  if (!db.store.token && p !== 'setup') return gate();
  app.replaceChildren(); cur = (pages[p] || home)() || {}; paint(); if (!loaded) refresh();
}
addEventListener('hashchange', go);

function gate(msg) {
  document.body.className = 'p-gate'; $('#bar').hidden = true; cur.stop?.(); cur = {};
  app.replaceChildren(el('section', { class: 'gate' }, logo(), el('h1', {}, 'Climbing raffle'), el('p', {}, msg || 'This page opens with an invite link. Ask a SUDOSK board member to send it to you or show you the QR code.'), el('a', { href: '#/setup', class: 'btn quiet' }, 'I run the raffle')));
}
const logo = () => el('img', { src: 'assets/sudosk.png', alt: 'sudosk', width: '1054', height: '245', class: 'biglogo' });

function ridge(seed, a, b, snow) { // one layer of the SUDOSK buff, drawn as a mountain ridge
  const r = seeded(seed), pts = []; let x = 0; while (x < 1000) { pts.push([x, 14 + r() * 26], [x + 34 + r() * 40, 58 + r() * 30]); x = pts.at(-1)[0] + 40 + r() * 60; } pts.push([1000, 30 + r() * 30]);
  const line = pts.map(p => p.map(v => v.toFixed(1)).join(',')).join(' ');
  let fac = ''; for (let i = 0; i + 1 < pts.length; i += 2) { const [px, py] = pts[i], [qx, qy] = pts[i + 1]; fac += `M${px} ${py}L${qx} ${qy}L${qx - 6} 100L${(px + 12 + r() * 14).toFixed(1)} 100Z`; }
  const d = document.createElement('div'); d.className = 'ridge-art'; d.innerHTML = `<svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"><polygon points="0,100 ${line} 1000,100" fill="${a}"/><path d="${fac}" fill="${b}"/>${snow ? `<polyline points="${line}" fill="none" stroke="#f3f7fb" stroke-width="3" vector-effect="non-scaling-stroke"/>` : ''}</svg>`; return d;
}
function home() {
  const big = el('b'), tix = el('b'), note = el('span', { class: 'need' }), left = el('span'), n1 = el('span'), n2 = el('span'), year = el('p', { class: 'year' }), title = el('h1');
  const R = (href, cls, seed, a, b, title, sub, extra) => el('a', { href, class: 'ridge ' + cls }, ridge(seed, a, b, seed === 5), el('span', { class: 'in' }, el('strong', {}, title), el('span', { class: 'sub' }, sub, extra)));
  app.append(el('section', { class: 'home' },
    el('div', { class: 'top' }, logo(), el('button', { class: 'quiet', onclick: invite }, 'Invite helpers')),
    el('div', { class: 'hero' }, year, el('div', {}, title, el('p', { class: 'tally' }, big, n1, tix, n2))),
    el('nav', { class: 'ridges', 'aria-label': 'Raffle' },
      R('#/upload', 'r1', 5, '#5b86b5', '#4a719f', 'Upload cards', 'Photograph point cards, one or many at a time'),
      R('#/raffle', 'r2', 12, '#f0596c', '#d94560', 'Draw a winner', left),
      R('#/cards', 'r3', 21, '#9c2756', '#7f1f4e', 'Point cards', note))));
  return { update() { if (loaded || !year.textContent) { year.textContent = EV.year; title.textContent = EV.title; } if (!loaded) { big.textContent = trouble ? 'Not connected' : 'Loading the cards'; n1.textContent = trouble ? '. ' + trouble : ', one moment'; tix.textContent = n2.textContent = note.textContent = ''; return; } big.textContent = num(S.inn.length); n1.textContent = S.inn.length === 1 ? ' climber with ' : ' climbers with '; tix.textContent = num(S.total); n2.textContent = S.total === 1 ? ' ticket' : ' tickets'; left.textContent = S.won.size ? `${plural(S.won.size, 'winner')} so far` : 'One point is one ticket'; note.textContent = S.check.length ? `${plural(S.cards.length, 'card')}, ${S.check.length} ${S.check.length === 1 ? 'needs' : 'need'} a look` : plural(S.cards.length, 'card'); note.classList.toggle('hot', S.check.length > 0); } };
}

/* ---------- upload ---------- */
const over = title => { app.append(el('section', { class: 'wrap' }, el('h1', {}, title), el('p', { class: 'lead' }, 'This raffle is over. Its cards and winners stay as they are.'), el('a', { class: 'btn', href: '#/cards' }, 'See the cards'))); return {}; };
const jobs = []; let working = false;
addEventListener('beforeunload', e => { if (jobs.some(j => !j.end)) e.preventDefault(); });
function upload() {
  if (loaded && closed()) return over('Upload cards');
  const list = el('ol', { class: 'jobs' });
  const pick = (board, title, sub, cls) => { const inp = el('input', { type: 'file', accept: 'image/*', multiple: true, onchange: () => { add([...inp.files], board); inp.value = ''; } });
    const box = el('label', { class: 'pick ' + cls, ondragover: e => { e.preventDefault(); box.classList.add('over'); }, ondragleave: () => box.classList.remove('over'), ondrop: e => { e.preventDefault(); box.classList.remove('over'); add([...e.dataTransfer.files], board); } }, inp, el('strong', {}, title), el('span', {}, sub), el('span', { class: 'btn' }, 'Choose photos')); return box; };
  app.append(el('section', { class: 'wrap' }, el('h1', {}, 'Upload cards'), el('p', { class: 'lead' }, EV.half ? 'Whose cards are these? Pick a side, then add one photo per card.' : 'Add one photo per card. You can choose many at once.'),
    el('div', { class: 'picks' + (EV.half ? '' : ' one') }, EV.half ? [pick(false, 'Normal member', 'Full points', 'm'), pick(true, 'Board member', 'Points are divided by 2', 'b')] : pick(false, 'Point cards', L.title, 'm')), el('button', { class: 'byhand', onclick: () => edit(null) }, el('strong', {}, 'Add without a photo'), el('span', {}, 'Type the name and tap the routes')), list));
  const update = () => list.replaceChildren(...jobs.filter(j => !j.id || j.err || S.cards.some(c => c.id === j.id)).reverse().map(j => { const c = j.id && S.cards.find(c => c.id === j.id);
    return el('li', { class: j.err ? 'bad' : c?.check ? 'check' : j.end ? 'ok' : '' }, thumb(c),
      el('div', {}, el('strong', {}, c ? who(c) : j.file.name), el('span', {}, j.err || (c ? (c.check ? c.why[0] : `${num(c.points)} points${c.board ? `, ${num(c.tickets)} tickets` : ''}`) : j.step))),
      j.err && j.retry ? el('button', { onclick: () => { Object.assign(j, { err: '', end: false, step: 'Waiting' }); update(); run(); } }, 'Try again') : c ? el('button', { class: c.check ? '' : 'quiet', onclick: () => edit(c.id) }, c.check ? 'Check it' : 'Open') : null); }));
  update(); return { update };
}
function add(files, board) { for (const f of files) jobs.push({ file: f, board, base: db.base(), L, step: 'Waiting' }); paint(); run(); }
async function run() { // three at a time: while the AI answers for one card, the next photo is already being read
  if (working) return; working = true;
  const lane = async () => { let j; while ((j = jobs.find(j => !j.end && !j.on))) { j.on = true; try { await handle(j); } catch (e) { console.error(e); j.err = e.message || 'Something went wrong'; j.retry = !e.final; } j.end = true; j.on = false; derive(); paint(); } };
  try { await Promise.all([lane(), lane(), lane()]); } finally { working = false; } if (jobs.some(j => !j.end)) run();
}
const say = (j, s) => { j.step = s; paint(); return new Promise(r => setTimeout(r, 30)); };
const zoomRows = (l, page, ids) => { // the doubtful rows, enlarged, one under another
  const k = 2.4, pad = 26, rows = ids.map(id => { const a = l.marks.filter(m => m[0] === id), r = m => [].concat(m[4], m[4]); return [Math.min(...a.map(m => m[2] - r(m)[0])) - pad * 2, Math.min(...a.map(m => m[3] - r(m)[1])) - pad, Math.max(...a.map(m => m[2] + r(m)[0])) + pad * 2, Math.max(...a.map(m => m[3] + r(m)[1])) + pad]; });
  const w = Math.max(...rows.map(r => r[2] - r[0])), hs = rows.map(r => r[3] - r[1]), c = canvasOf(w * k | 0, (hs.reduce((a, b) => a + b + 8, 0)) * k | 0), x = c.getContext('2d'); let y = 0; rows.forEach((r, i) => { x.drawImage(page, r[0], r[1], r[2] - r[0], hs[i], 0, y * k, (r[2] - r[0]) * k, hs[i] * k); y += hs[i] + 8; }); return c.toDataURL('image/jpeg', .85);
};
export async function analyse(file, key, step = () => {}, l = L) {
  const c = draw(await openPhoto(file), 1800); await step('Finding the boxes'); const r = await readPhoto(l, bitsOf(c), refUrl), whole = () => draw(c, 1400).toDataURL('image/jpeg', .74);
  if (!r.ok) return { photo: whole(), crop: '', card: { name: '', ...pack({}), doubts: ['This does not look like the front of the card, or it is too blurred to line up. Fill it in by hand or upload a new photo.'], notes: [], routes: [] } };
  const page = canvasOf(l.w, l.h), px = page.getContext('2d', { willReadFrequently: true }); px.putImageData(new ImageData(r.page.data, l.w, l.h), 0, 0);
  const photo = r.odd.some(o => o.kind === 'photo') ? whole() : page.toDataURL('image/jpeg', .74), crop = r.small ? toUrl(r.small, .7) : '', card = { name: '', ...pack(r.m), doubts: [], notes: [], routes: [] }; let odd = r.odd, a = null;
  const hold = (text, ids = []) => { card.doubts.push(text); for (const id of ids) if (!card.routes.includes(id)) card.routes.push(id); }, names = ids => ids.map(id => ROUTES.find(x => x.id === id)?.label || id).join(', ');
  if (key) {
    await step('Reading the name'); if (l.phone) { px.fillStyle = '#fff'; px.fillRect(l.phone[0], l.phone[1], l.phone[2] - l.phone[0], l.phone[3] - l.phone[1]); } // the AI never sees phone numbers
    const ids = [...new Set([...odd.filter(o => o.kind === 'mark').flatMap(o => o.ids), ...r.unclear])].slice(0, 8);
    try { a = await ask(key, l, r.big ? toUrl(r.big, .85) : null, page.toDataURL('image/jpeg', .85), ids.length ? { url: zoomRows(l, page, ids), labels: ids.map(id => routesOf(l).find(x => x.id === id).label) } : null); } catch (e) { console.warn('AI', e); }
  }
  if (a) {
    const same = id => (a.m[id] || 0) === (r.m[id] || 0) && !a.cancelled.includes(id);
    odd = odd.filter(o => o.kind !== 'mark' || !o.ids.every(same)); // the second reading agrees: settled
    const rest = r.unclear.filter(id => !same(id) && !odd.some(o => o.ids.includes(id))), canc = a.cancelled.filter(id => r.m[id] && !rest.includes(id) && !odd.some(o => o.ids.includes(id)));
    card.ai = a.model; const fit = closest(a.name); card.name = fit || a.name;
    if (l.name && !a.name) hold('No name found on the card'); else if (!a.sure && !fit) card.notes.push('Name is hard to read'); if (a.name && !fit && EV.people?.length) card.notes.push('Not on the registration list');
    if (rest.length) hold(`${names(rest)}: unclear mark`, rest); if (canc.length && canc.length <= 4) hold(`${names(canc)}: looks cancelled`, canc);
    if (a.note) card.notes.push('Written on the card: ' + a.note);
  } else if (l.name && r.ink < .0012) hold('No name found on the card'); else card.notes.push('Name not typed yet');
  for (const o of odd) hold(o.text, o.ids);
  return { card, photo, crop };
}
/* With a registration list, a name read from handwriting is corrected to the registered spelling. */
const gap = (a, b) => { let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; } return p[b.length]; };
function closest(name) { const k = norm(name), list = EV.people || []; if (k.length < 3 || !list.length) return ''; const s = list.map(n => { const m = norm(n); return [1 - gap(k, m) / Math.max(k.length, m.length), n]; }).sort((a, b) => b[0] - a[0]); return s[0][0] >= .74 && (s.length < 2 || s[0][0] - s[1][0] > .08) ? s[0][1] : ''; }
async function handle(j) {
  await say(j, 'Opening the photo'); if (!loaded) await refresh(true);
  if (!j.res) j.res = await analyse(j.file, db.files()['config.json']?.gemini, s => say(j, s), j.L);
  const { card, photo, crop } = j.res; j.key ||= Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  await say(j, 'Saving'); if (!j.saved) { try { await db.savePhoto(j.key, photo, j.base); } catch (e) { if (e.status !== 422) throw e; } j.saved = true; }
  await db.create(`${j.base}cards/${j.key}.json`, { ...card, crop, board: j.board, status: card.doubts.length ? 'check' : 'ok', at: Date.now() }).catch(async e => { if (e.status !== 422) throw e; await db.sync(); }); j.id = j.key; j.res = null; // 422: an earlier try did arrive
}

const tries = new Map(); let rereading = false;
async function reread(list) { // returns how many names were found
  const key = db.files()['config.json']?.gemini; if (!key || rereading) return 0; rereading = true; let n = 0;
  try { for (const c of list) { if (!safeImg(c.crop)) continue; tries.set(c.id, (tries.get(c.id) || 0) + 1);
    try { const a = await askName(key, c.crop); if (!a.name) continue; await db.change(c.path, o => o.name ? o : { ...o, name: a.name, notes: [...(o.notes || []).filter(x => !x.startsWith('Name not')), ...(a.sure ? [] : ['Name is hard to read'])] }); n++; derive(); paint(); } catch (e) { console.warn('AI', e.message); break; } } } finally { rereading = false; }
  return n;
}
const nameless = () => S.cards.filter(c => !c.name && safeImg(c.crop));
setInterval(() => { if (document.hidden || working || !loaded) return; const c = nameless().find(c => jobs.some(j => j.id === c.id) && (tries.get(c.id) || 0) < 6); if (c) reread([c]); }, 12000);

/* ---------- cards ---------- */
function cards(only) {
  const allB = el('button', { class: 'btn main', onclick: async () => {
    const ok = S.check.filter(c => c.tickets > 0 && !c.why.some(w => w.startsWith('Same name'))); if (!ok.length) return toast('The rest need a person: a possible double upload, or no routes read.', true);
    if (!allB.dataset.sure) { allB.dataset.sure = 1; allB.textContent = `Press again to add ${plural(ok.length, 'card')}`; setTimeout(() => { delete allB.dataset.sure; allB.textContent = 'Accept all as read'; }, 4000); return; }
    allB.disabled = true; let n = 0; for (const c of ok) { allB.textContent = `Adding ${++n} of ${ok.length}`; try { await db.change(c.path, o => ({ ...o, status: 'ok', notes: [...(o.notes || []), ...(o.name ? [] : ['Name not typed yet'])].slice(0, 2), doubts: [] })); } catch (e) { toast(e.message, true); break; } } derive(); paint(); allB.disabled = false; delete allB.dataset.sure; allB.textContent = 'Accept all as read'; toast(`${plural(ok.length, 'card')} added to the raffle`); } }, 'Accept all as read');
  const rr = el('button', { class: 'quiet', onclick: async () => { rr.disabled = true; rr.textContent = 'Reading names'; const n = await reread(nameless()); rr.disabled = false; update(); toast(n ? `${plural(n, 'name')} read` : 'The AI is busy. Try again in a minute, or type the names.', !n); } });
  const away = el('details', { class: 'away' }), missing = () => { const k = new Set(S.cards.map(c => norm(c.name))); return only ? [] : (EV.people || []).filter(n => !k.has(norm(n))); };
  const list = el('ul', { class: 'cards' }), q = el('input', { type: 'search', placeholder: 'Find a climber', 'aria-label': 'Find a climber', oninput: () => update() }), t1 = el('a', { href: '#/cards', class: only ? '' : 'on' }), t2 = el('a', { href: '#/check', class: only ? 'on' : '' });
  app.append(el('section', { class: 'wrap' }, el('h1', {}, only ? 'Cards that need a look' : 'Point cards'), only ? el('div', { class: 'acts' }, el('p', { class: 'lead' }, 'These stay out of the raffle for now. Fix the ones you care about, or accept them all as they were read.'), allB) : null, el('div', { class: 'tools' }, el('nav', { class: 'tabs' }, t1, t2), rr, q), away, list));
  const update = () => { const nl = nameless().length; rr.hidden = !nl || closed(); if (!rr.disabled) rr.textContent = `Read ${plural(nl, 'missing name')}`; allB.hidden = !S.check.length || closed(); const miss = missing(); away.hidden = !miss.length; away.replaceChildren(el('summary', {}, `${plural(miss.length, 'registered climber')} without a card`), el('p', {}, miss.join(', '))); t1.textContent = `All ${S.cards.length}`; t2.textContent = `Needs a look ${S.check.length}`; t2.classList.toggle('hot', S.check.length > 0);
    const k = norm(q.value), rows = (only ? S.check : S.cards.slice().sort((a, b) => b.tickets - a.tickets)).filter(c => !k || norm(c.name).includes(k));
    list.replaceChildren(...rows.map(c => el('li', {}, el('button', { class: 'card' + (c.check ? ' check' : '') + (c.won ? ' won' : ''), onclick: () => edit(c.id) }, thumb(c),
      el('span', { class: 'who' }, el('strong', {}, who(c), c.soft.length ? el('em', {}, c.soft[0]) : null), el('span', {}, c.check ? c.why.join('. ') : c.won ? 'Already won, out of the raffle' : c.board && EV.half ? `Board member, ${num(c.points)} points divided by 2` : tally(c.m) || 'No routes marked')), el('span', { class: 'pts' }, el('b', {}, num(c.tickets)), ' tickets')))));
    if (!rows.length) list.append(el('li', { class: 'empty' }, !loaded ? 'Loading cards' : k ? 'No climber with that name.' : only ? 'Nothing to check. Every card is in the raffle.' : 'No cards yet. Upload the first one.')); };
  return { update };
}
const BLANK = { name: '', m: {}, routes: [], why: [], manual: true };
function edit(id, keep = null) { // id null: a new card typed in by hand, keep: member type carried over from the last one
  const c = id ? S.cards.find(c => c.id === id) : BLANK; if (!c) return; const st = {}, locked = closed(); for (const r of ROUTES) st[r.id] = c.m[r.id] || 0; let board = id ? !!c.board : keep;
  const name = el('input', { value: c.name, placeholder: c.manual ? 'Climber\u2019s name' : 'Name on the card', autocomplete: 'off', autocapitalize: 'words', 'aria-label': 'Name', maxLength: 60 }); name.value = c.name;
  const pic = el('div', { class: 'pic' }, 'Loading photo'), sum = el('p', { class: 'sum' });
  const pts = () => { const p = pointsOf(L, st), half = EV.half && board; sum.replaceChildren(el('b', {}, num(Math.round(half ? p / 2 : p))), half ? ` tickets (${num(p)} points divided by 2)` : ' tickets'); };
  const dark = h => { const v = parseInt(h.slice(1), 16); return (v >> 16) * .3 + (v >> 8 & 255) * .59 + (v & 255) * .11 < 105; };
  const grid = L.groups.map(g => { const f = el('fieldset', { class: 'grp' + (g.cols.length > 2 ? ' wide' : ''), disabled: locked }, el('legend', {}, g.name + ' ' + g.cols.map((x, i) => (g.cols.length === 1 || !i && /^top$/i.test(x.name) ? '' : x.name.toLowerCase() + ' ') + num(x.pts)).join(', ')), ROUTES.filter(r => r.g === g).map(r => {
    const b = el('button', { type: 'button', class: 'rt' + (c.check && c.routes.includes(r.id) ? ' doubt' : ''), onclick: () => { st[r.id] = (st[r.id] + 1) % (g.cols.length + 1); show(); pts(); } }), show = () => { const k = st[r.id]; b.className = b.className.replace(/ (on|full)\b/g, '') + (k ? ' on' : '') + (k && k === g.cols.length && k > 1 ? ' full' : ''); b.replaceChildren(r.no, g.cols.length > 2 && k ? el('small', {}, g.cols[k - 1].name.match(/^\d+\S?/)?.[0] || g.cols[k - 1].name.slice(0, 5)) : ''); b.setAttribute('aria-label', `${r.label}: ${k ? g.cols[k - 1].name.toLowerCase() : 'not climbed'}`); }; show(); return b; }));
    if (/^#[0-9a-f]{6}$/i.test(g.color)) { f.style.setProperty('--k', g.color); f.style.setProperty('--on', dark(g.color) ? '#fff' : '#0c0d20'); } return f; });
  const seg = el('div', { class: 'seg' }); const segs = [[false, 'Normal member'], [true, 'Board member']].map(([v, t]) => el('button', { type: 'button', onclick: () => { board = v; mark(); pts(); } }, t)); const mark = () => segs.forEach((b, i) => b.setAttribute('aria-pressed', String(board === (i === 1)))); seg.append(...segs); mark(); pts();
  const save = el('button', { class: 'btn main', type: 'submit' }, !id ? 'Add to raffle' : c.check ? 'Confirm and add to raffle' : 'Save changes'), del = el('button', { type: 'button', class: 'quiet', onclick: async () => { if (!del.dataset.sure) { del.dataset.sure = 1; del.textContent = 'Press again to delete for everyone'; return; } del.disabled = true; del.textContent = 'Deleting'; try { await db.remove(c.path); for (let i = jobs.length; i--;) if (jobs[i].id === c.id) jobs.splice(i, 1); derive(); paint(); dlg.close(); toast('Card deleted'); if (!c.manual) db.removePhoto(c.id).catch(e => console.warn('photo', e)); } catch (e) { del.disabled = false; toast(e.message, true); } } }, 'Delete card');
  const send = async e => {
    e.preventDefault(); const n = name.value.trim(), label0 = save.textContent;
    if (!n && (c.manual || c.why.some(w => w.startsWith('No name')))) { name.focus(); return toast('Type the climber\u2019s name first', true); }
    if (!EV.half) board = false; if (board === null) { segs[0].focus(); return toast('Choose normal member or board member', true); }
    if (c.manual && !Object.values(st).some(Boolean)) return toast('Tap at least one route', true);
    save.disabled = true; save.textContent = 'Saving';
    try {
      if (id) { await db.change(c.path, o => ({ ...o, name: n, board, ...pack(st), status: 'ok', doubts: [], notes: n ? [] : o.notes || [], routes: [], ...(c?.why?.some(w => w.startsWith('Same name')) ? { sameNameOk: true } : {}) })); derive(); paint(); dlg.close(); return toast(`${n || 'Card'} saved`); }
      const key = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      await db.create(`${db.base()}cards/${key}.json`, { name: n, ...pack(st), doubts: [], notes: [], routes: [], crop: '', board, status: 'ok', manual: true, at: Date.now() });
      jobs.push({ id: key, end: true, file: { name: n } }); derive(); paint(); const made = S.cards.find(x => x.id === key); if (dlg.open) edit(null, board); // ready for the next one
      toast(made?.check ? `${n} is saved but waits for a check: same name as another card` : `${n} added with ${plural(made?.tickets || 0, 'ticket')}`, made?.check);
    } catch (e) { save.disabled = false; save.textContent = label0; toast(e.message, true); }
  };
  dlg.className = 'editor' + (c.manual ? ' solo' : ''); dlg.replaceChildren(el('form', { onsubmit: send, noValidate: true },
    el('button', { type: 'button', class: 'x', 'aria-label': 'Close', onclick: () => dlg.close() }, '\u00d7'), c.manual ? null : pic, el('div', { class: 'side' }, c.manual ? el('h2', {}, id ? 'Added by hand' : 'Add without a photo') : null, c.why.length ? el('ul', { class: 'why' }, c.why.map(w => el('li', {}, w))) : null, name, EV.half ? seg : null, el('p', { class: 'hint' }, locked ? 'This raffle is over, so the card can only be looked at.' : `Tap a route to change it: empty, ${[...new Set(L.groups.flatMap(g => g.cols.map(x => x.name.toLowerCase())))].join(', ')}.`), grid, el('div', { class: 'foot' }, sum, locked ? null : el('div', { class: 'acts' }, save, id ? del : null)))));
  if (!dlg.open) dlg.showModal(); if (!id) name.focus(); else if (c.name) dlg.querySelector('.x').focus(); name.disabled = locked;
  if (!c.manual) db.photo(id).then(u => pic.replaceChildren(el('img', { src: u, alt: 'Photo of the point card', onclick: () => pic.classList.toggle('zoom') }))).catch(() => pic.textContent = 'The photo could not be loaded.');
}
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });

/* ---------- raffle ---------- */
function pickTicket(total) { const lim = Math.floor(4294967296 / total) * total, b = new Uint32Array(1); do crypto.getRandomValues(b); while (b[0] >= lim); return b[0] % total; }
function raffle() {
  const cv = el('canvas', { class: 'mount', 'aria-hidden': 'true' }), alt = el('p', { class: 'alt' }), cd = el('p', { class: 'cd', 'aria-hidden': 'true' }), res = el('div', { class: 'res', 'aria-live': 'assertive' }), info = el('p', { class: 'info' }), list = el('ol', { class: 'winners' }), skip = el('button', { class: 'quiet', hidden: true, onclick: () => sc.skip() }, 'Skip to the summit');
  const drawB = el('button', { class: 'btn main', onclick: draw }, 'Start the climb'), undo = el('button', { class: 'quiet', onclick: () => back(S.draws.filter(d => !d.restored).slice(-1)) }, 'Undo last draw'), all = el('button', { class: 'quiet', onclick: () => { if (!all.dataset.sure) { all.dataset.sure = 1; all.textContent = 'Press again to put everyone back'; setTimeout(() => { delete all.dataset.sure; all.textContent = 'Put everyone back'; }, 4000); return; } back(S.draws.filter(d => !d.restored)); } }, 'Put everyone back');
  app.append(el('section', { class: 'stage' }, cv, alt, cd, res, el('div', { class: 'panel' }, info, el('div', { class: 'acts' }, drawB, skip), list, el('div', { class: 'acts small' }, undo, all))));
  const sc = new Summit(cv); let busy = false, hide = null;
  sc.onTick = ({ metres, left, count }) => { if (!busy) { alt.textContent = ''; cd.textContent = ''; return; } alt.replaceChildren(el('b', {}, num(metres) + ' m'), ` ${plural(left, 'climber')} still moving`); cd.textContent = count && count <= 5 ? count : ''; };
  async function draw() {
    if (busy) return; busy = true; drawB.disabled = true; res.replaceChildren(); res.className = 'res'; sc.reset(); update();
    try {
      await db.sync(); derive(); paint(); if (!S.inn.length) throw new Error('Nobody is in the raffle yet.');
      const pool = S.inn.slice(), total = S.total, ticket = pickTicket(total); let n = ticket, w; for (w of pool) { if (n < w.tickets) break; n -= w.tickets; }
      sc.setPeople(pool.map(p => ({ ...p, name: who(p) }))); const seq = Math.max(0, ...S.draws.map(d => d.seq)) + 1, path = `${db.base()}draws/${String(seq).padStart(4, '0')}.json`; hide = path; mine[path] = 1;
      try { await db.create(path, { card: w.id, name: who(w), tickets: w.tickets, ticket: ticket + 1, total, at: Date.now() }); } catch (e) { hide = null; if (e.status === 422 || e.status === 409) { await refresh(true); throw new Error('Someone else just drew a winner. The list is updated, press again for the next one.'); } throw e; }
      derive(); skip.hidden = false; const climb = sc.push(w.id); paint(); await climb; skip.hidden = true; hide = null; derive();
      res.replaceChildren(el('p', {}, 'First to the summit'), w.name ? el('h2', {}, w.name) : safeImg(w.crop) ? el('img', { class: 'hand', src: safeImg(w.crop), alt: 'Handwritten name on the card' }) : el('h2', {}, who(w)), el('p', {}, `${num(w.tickets)} of ${num(total)} tickets.${/new year|yılbaşı|yeni yıl/i.test(EV.title) ? ' Happy New Year!' : ''}`)); res.className = 'res on';
    } catch (e) { toast(e.message, true); skip.hidden = true; sc.reset(); } finally { busy = false; drawB.disabled = false; drawB.textContent = 'Draw the next winner'; paint(); }
  }
  async function back(ds) { if (!ds.length || busy) return; undo.disabled = all.disabled = true; try { for (const d of ds) await db.change(d.path, o => ({ ...o, restored: true })); res.replaceChildren(); res.className = 'res'; sc.reset(); toast(ds.length === 1 ? `${ds[0].name} is back in the raffle` : 'Everyone is back in the raffle'); } catch (e) { toast(e.message, true); } derive(); paint(); }
  function update() {
    sc.setPeople(S.inn.map(p => ({ ...p, name: who(p) }))); const act = S.draws.filter(d => !d.restored && d.path !== hide && (d.path in mine || Date.now() - d.at > 14000)); // other phones wait for the reveal
    if (!loaded) info.textContent = trouble || 'Loading the cards, one moment'; else info.replaceChildren(el('b', {}, num(S.inn.length + (hide ? 1 : 0))), ' climbers, ', el('b', {}, num(S.total + (hide ? S.draws.find(d => d.path === hide)?.tickets || 0 : 0))), ' tickets', S.check.length ? el('a', { href: '#/check' }, `${plural(S.check.length, 'card')} not in yet`) : '');
    drawB.hidden = busy || closed(); drawB.disabled = busy || !S.inn.length; undo.hidden = all.hidden = !act.length || closed(); undo.disabled = all.disabled = busy;
    list.replaceChildren(...act.map(d => el('li', {}, S.cards.find(c => c.id === d.card && !c.name && safeImg(c.crop)) ? el('img', { src: safeImg(S.cards.find(c => c.id === d.card).crop), alt: 'Handwritten name' }) : el('strong', {}, S.cards.find(c => c.id === d.card)?.name || String(d.name)), el('span', {}, `${num(+d.tickets || 0)} tickets`), closed() ? null : el('button', { class: 'quiet', disabled: busy, onclick: () => back([d]) }, 'Put back'))));
  }
  return { update, stop: () => sc.stop() };
}
const mine = {};

/* ---------- setup and invites ---------- */
const link = () => location.origin + location.pathname + '#t=' + db.store.token;
function invite() {
  const q = qrcode(0, 'M'); q.addData(link()); q.make(); const n = q.getModuleCount(), c = canvasOf((n + 8) * 8, (n + 8) * 8), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#141634'; for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) if (q.isDark(a, b)) x.fillRect((b + 4) * 8, (a + 4) * 8, 8, 8);
  dlg.className = 'inv'; dlg.replaceChildren(el('button', { class: 'x', 'aria-label': 'Close', onclick: () => dlg.close() }, '\u00d7'), el('h2', {}, 'Invite helpers'), el('p', {}, 'Anyone with this link can add, change and draw cards, so send it only to people helping you.'), c, el('button', { class: 'btn main', onclick: async () => { try { await navigator.clipboard.writeText(link()); toast('Link copied'); } catch { toast('Copying is blocked here. Let them scan the code.', true); } } }, 'Copy the link'), el('a', { href: '#/setup', class: 'plain', onclick: () => dlg.close() }, 'Raffle settings')); dlg.showModal();
}
$('#invite').onclick = invite;
const eventsList = () => [['', FIRST], ...Object.keys(db.files()).map(p => p.match(/^events\/([\w-]+)\/event\.json$/)?.[1]).filter(Boolean).map(id => [id, eventOf(id)]).sort((a, b) => (a[1].at || 0) - (b[1].at || 0))].reverse();
const go2 = async id => { db.look(id); loaded = false; S = { cards: [], draws: [], won: new Map(), inn: [], total: 0, check: [] }; location.hash = '#/'; await refresh(true); };
$('#past button').onclick = () => go2(null);
function setup() {
  const rows = el('ul', { class: 'evs' }), evs = el('section', { class: 'set' }, el('h2', {}, 'Competitions'), el('p', {}, 'Each competition keeps its own cards and winners. Starting a new one leaves the older ones as they are.'), rows, el('a', { class: 'btn', href: '#/new' }, 'Start a new competition'));
  const showEvs = () => { evs.hidden = !loaded; rows.replaceChildren(...eventsList().map(([id, e]) => { const now = id === db.current(), sw = el('button', { class: 'quiet', onclick: async () => { if (!sw.dataset.sure) { sw.dataset.sure = 1; sw.textContent = 'Press again to switch everyone'; setTimeout(() => { if (sw.isConnected) { delete sw.dataset.sure; sw.textContent = 'Use again'; } }, 4000); return; } sw.disabled = true; try { await db.change('config.json', o => ({ ...o, event: id })); await go2(null); } catch (x) { sw.disabled = false; toast(x.message, true); } } }, 'Use again'); return el('li', {}, el('div', {}, el('strong', {}, `${e.title} ${e.year}`), el('span', {}, now ? 'Current, everyone works on this one' : 'Over')), now ? (closed() ? el('button', { class: 'quiet', onclick: () => go2(null) }, 'Go back to it') : null) : [el('button', { class: 'quiet', onclick: () => go2(id) }, 'Look'), sw]); })); };
  const box = (title, text, ph, ok, go) => { const i = el('input', { type: 'password', placeholder: ph, autocomplete: 'off', 'aria-label': title }), b = el('button', { class: 'btn', type: 'submit' }, 'Save'), s = el('p', { class: 'state' }, ok()); return el('form', { class: 'set', onsubmit: async e => { e.preventDefault(); const v = i.value.trim(); if (!v) return i.focus(); b.disabled = true; s.textContent = 'Checking'; try { await go(v); i.value = ''; s.textContent = ok(); } catch (e) { s.textContent = e.message; } b.disabled = false; } }, el('h2', {}, title), el('p', {}, text), el('div', { class: 'row' }, i, b), s); };
  const ai = box('AI key', 'Reads the handwritten names and double-checks odd marks. The free Google AI Studio key works.', 'Paste the key', () => db.files()['config.json']?.gemini ? 'Saved. Names are read automatically.' : 'Not set. Handwritten names are shown as pictures instead of text.', async v => { if (!db.store.token) throw new Error('Save the database token first.'); await checkKey(v); await db.change('config.json', o => ({ ...o, gemini: v })); });
  app.append(el('section', { class: 'wrap narrow' }, el('h1', {}, 'Raffle settings'), box('Database token', 'Lets this site save cards in the private sudosk-raffle-data repository.', 'Paste the GitHub token', () => db.store.token ? 'Connected on this device.' : 'Not connected yet.', async v => { await db.check(v); db.store.token = v; loaded = false; await refresh(true); }), ai, evs, el('button', { class: 'btn main', onclick: () => db.store.token ? invite() : toast('Save the database token first', true) }, 'Show the invite link')));
  let sig = ''; return { update() { const now = JSON.stringify([loaded, db.current(), db.shown(), eventsList()]); if (now !== sig) { sig = now; showEvs(); } const s = ai.querySelector('.state'); if (s.textContent.startsWith('Not set') && db.files()['config.json']?.gemini) s.textContent = 'Saved. Names are read automatically.'; } };
}

sky($('#sky'), () => document.body.className === 'p-home');
go();
