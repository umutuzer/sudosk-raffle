import { GROUPS, ROUTES, read, judge, page, nameCrop, nameInk, hidePhone, score } from './reader.js?v=12';
import * as db from './db.js?v=12';
import { ask, askName, checkKey } from './ai.js?v=12';
import { sky, Summit, calm, seeded } from './scene.js?v=12';
import { qrcode } from './qrcode.js';

const $ = s => document.querySelector(s), app = $('#app'), dlg = $('#dlg');
const el = (t, a = {}, ...kids) => { const e = document.createElement(t); for (const [k, v] of Object.entries(a)) { if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.className = v; else if (k in e && k !== 'list' && typeof v !== 'string') e[k] = v; else e.setAttribute(k, v === true ? '' : v); } e.append(...kids.flat().filter(k => k != null && k !== false)); return e; };
const num = n => n.toLocaleString('en-US').replace(/,/g, ' ');
const plural = (n, w) => `${num(n)} ${w}${n === 1 ? '' : 's'}`;
let tt; const tost = $('#toast'), toast = (m, bad) => { const t = tost; (dlg.open ? dlg : document.body).append(t); t.textContent = m; t.className = 'on' + (bad ? ' bad' : ''); clearTimeout(tt); tt = setTimeout(() => t.className = '', bad ? 7000 : 3200); };
const label = id => ROUTES.find(r => r.id === id)?.label || id;
const norm = s => (s || '').toLocaleLowerCase('tr').replace(/[ıi̇]/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const who = c => c.name || 'Name on card';
const thumb = c => safeImg(c?.crop) ? el('img', { src: safeImg(c.crop), alt: '' }) : el('span', { class: 'noimg' }, c?.manual ? 'Added by hand' : '');
const safeImg = u => typeof u === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(u) ? u : '';

/* ---------- state worked out from the shared records ---------- */
let S = { cards: [], draws: [], won: new Map(), inn: [], total: 0, check: [] }, loaded = false;
function derive() {
  const f = db.files(), ids = a => (Array.isArray(a) ? a : []).filter(x => ROUTES.some(r => r.id === x));
  const cards = Object.entries(f).filter(([p]) => p.startsWith('cards/')).map(([p, c]) => ({ ...c, path: p, id: p.slice(6, -5), name: String(c.name || ''), tops: ids(c.tops), flashes: ids(c.flashes), doubts: (c.doubts || []).map(String), notes: (c.notes || []).map(String), routes: ids(c.routes) })).sort((a, b) => (a.at || 0) - (b.at || 0));
  const draws = Object.entries(f).filter(([p]) => p.startsWith('draws/')).map(([p, d]) => ({ ...d, path: p, seq: +p.slice(6, -5) })).sort((a, b) => a.seq - b.seq);
  const won = new Map(draws.filter(d => !d.restored).map(d => [d.card, d])), names = new Map();
  for (const c of cards) {
    c.points = score(c.tops, c.flashes); c.tickets = c.board ? c.points / 2 : c.points; c.won = won.get(c.id); c.why = c.status === 'ok' ? [] : [...c.doubts];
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
const paint = () => { $('#count').textContent = loaded ? `${plural(S.inn.length, 'climber')}, ${plural(S.total, 'ticket')} in the raffle` : 'Loading'; cur.update?.(); };

/* ---------- pages ---------- */
let cur = {};
const pages = {
  '': home, upload, cards: () => cards(false), check: () => cards(true), raffle, setup };
function go() {
  const m = location.hash.match(/^#t=([\w-]+)/); if (m) { db.store.token = m[1]; history.replaceState(null, '', location.pathname + '#/'); }
  const p = location.hash.replace(/^#\/?/, ''); cur.stop?.(); cur = {}; document.body.className = 'p-' + (p || 'home'); $('#bar').hidden = !p; scrollTo(0, 0);
  if (!db.store.token && p !== 'setup') return gate();
  app.replaceChildren(); cur = (pages[p] || home)() || {}; paint(); if (!loaded) refresh();
}
addEventListener('hashchange', go);

function gate(msg) {
  document.body.className = 'p-gate'; $('#bar').hidden = true; cur.stop?.(); cur = {};
  app.replaceChildren(el('section', { class: 'gate' }, logo(), el('h1', {}, 'New Year climbing raffle'), el('p', {}, msg || 'This page opens with an invite link. Ask a SUDOSK board member to send it to you or show you the QR code.'), el('a', { href: '#/setup', class: 'btn quiet' }, 'I run the raffle')));
}
const logo = () => el('img', { src: 'assets/sudosk.png', alt: 'sudosk', width: '1054', height: '245', class: 'biglogo' });

function ridge(seed, a, b, snow) { // one layer of the SUDOSK buff, drawn as a mountain ridge
  const r = seeded(seed), pts = []; let x = 0; while (x < 1000) { pts.push([x, 14 + r() * 26], [x + 34 + r() * 40, 58 + r() * 30]); x = pts.at(-1)[0] + 40 + r() * 60; } pts.push([1000, 30 + r() * 30]);
  const line = pts.map(p => p.map(v => v.toFixed(1)).join(',')).join(' ');
  let fac = ''; for (let i = 0; i + 1 < pts.length; i += 2) { const [px, py] = pts[i], [qx, qy] = pts[i + 1]; fac += `M${px} ${py}L${qx} ${qy}L${qx - 6} 100L${(px + 12 + r() * 14).toFixed(1)} 100Z`; }
  const d = document.createElement('div'); d.className = 'ridge-art'; d.innerHTML = `<svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"><polygon points="0,100 ${line} 1000,100" fill="${a}"/><path d="${fac}" fill="${b}"/>${snow ? `<polyline points="${line}" fill="none" stroke="#f3f7fb" stroke-width="3" vector-effect="non-scaling-stroke"/>` : ''}</svg>`; return d;
}
function home() {
  const big = el('b'), tix = el('b'), note = el('span', { class: 'need' }), left = el('span'), n1 = el('span'), n2 = el('span');
  const R = (href, cls, seed, a, b, title, sub, extra) => el('a', { href, class: 'ridge ' + cls }, ridge(seed, a, b, seed === 5), el('span', { class: 'in' }, el('strong', {}, title), el('span', { class: 'sub' }, sub, extra)));
  app.append(el('section', { class: 'home' },
    el('div', { class: 'top' }, logo(), el('button', { class: 'quiet', onclick: invite }, 'Invite helpers')),
    el('div', { class: 'hero' }, el('p', { class: 'year', 'aria-label': '2027' }, '2027'), el('div', {}, el('h1', {}, 'New Year climbing raffle'), el('p', { class: 'tally' }, big, n1, tix, n2))),
    el('nav', { class: 'ridges', 'aria-label': 'Raffle' },
      R('#/upload', 'r1', 5, '#5b86b5', '#4a719f', 'Upload cards', 'Photograph point cards, one or many at a time'),
      R('#/raffle', 'r2', 12, '#f0596c', '#d94560', 'Draw a winner', left),
      R('#/cards', 'r3', 21, '#9c2756', '#7f1f4e', 'Point cards', note))));
  return { update() { if (!loaded) { big.textContent = trouble ? 'Not connected' : 'Loading the cards'; n1.textContent = trouble ? '. ' + trouble : ', one moment'; tix.textContent = n2.textContent = note.textContent = ''; return; } big.textContent = num(S.inn.length); n1.textContent = S.inn.length === 1 ? ' climber with ' : ' climbers with '; tix.textContent = num(S.total); n2.textContent = S.total === 1 ? ' ticket' : ' tickets'; left.textContent = S.won.size ? `${plural(S.won.size, 'winner')} so far` : 'One point is one ticket'; note.textContent = S.check.length ? `${plural(S.cards.length, 'card')}, ${S.check.length} ${S.check.length === 1 ? 'needs' : 'need'} a look` : plural(S.cards.length, 'card'); note.classList.toggle('hot', S.check.length > 0); } };
}

/* ---------- upload ---------- */
const jobs = []; let working = false;
addEventListener('beforeunload', e => { if (jobs.some(j => !j.end)) e.preventDefault(); });
function upload() {
  const list = el('ol', { class: 'jobs' });
  const pick = (board, title, sub, cls) => { const inp = el('input', { type: 'file', accept: 'image/*', multiple: true, onchange: () => { add([...inp.files], board); inp.value = ''; } });
    const box = el('label', { class: 'pick ' + cls, ondragover: e => { e.preventDefault(); box.classList.add('over'); }, ondragleave: () => box.classList.remove('over'), ondrop: e => { e.preventDefault(); box.classList.remove('over'); add([...e.dataTransfer.files], board); } }, inp, el('strong', {}, title), el('span', {}, sub), el('span', { class: 'btn' }, 'Choose photos')); return box; };
  app.append(el('section', { class: 'wrap' }, el('h1', {}, 'Upload cards'), el('p', { class: 'lead' }, 'Whose cards are these? Pick a side, then add one photo per card.'),
    el('div', { class: 'picks' }, pick(false, 'Normal member', 'Full points', 'm'), pick(true, 'Board member', 'Points are divided by 2', 'b')), el('button', { class: 'byhand', onclick: () => edit(null) }, el('strong', {}, 'Add without a photo'), el('span', {}, 'Type the name and tap the routes')), list));
  const update = () => list.replaceChildren(...jobs.filter(j => !j.id || j.err || S.cards.some(c => c.id === j.id)).reverse().map(j => { const c = j.id && S.cards.find(c => c.id === j.id);
    return el('li', { class: j.err ? 'bad' : c?.check ? 'check' : j.end ? 'ok' : '' }, thumb(c),
      el('div', {}, el('strong', {}, c ? who(c) : j.file.name), el('span', {}, j.err || (c ? (c.check ? c.why[0] : `${num(c.points)} points${c.board ? `, ${num(c.tickets)} tickets` : ''}`) : j.step))),
      j.err && j.retry ? el('button', { onclick: () => { Object.assign(j, { err: '', end: false, step: 'Waiting' }); update(); run(); } }, 'Try again') : c ? el('button', { class: c.check ? '' : 'quiet', onclick: () => edit(c.id) }, c.check ? 'Check it' : 'Open') : null); }));
  update(); return { update };
}
function add(files, board) { for (const f of files) jobs.push({ file: f, board, step: 'Waiting' }); paint(); run(); }
async function run() { if (working) return; working = true; let j; while ((j = jobs.find(j => !j.end))) { try { await handle(j); } catch (e) { console.error(e); j.err = e.message || 'Something went wrong'; j.retry = !e.final; } j.end = true; derive(); paint(); } working = false; }
const say = (j, s) => { j.step = s; paint(); return new Promise(r => setTimeout(r, 30)); };
const canvasOf = (w, h) => { const c = el('canvas'); c.width = w; c.height = h; return c; };
const toUrl = (p, q) => { const c = canvasOf(p.width, p.height); c.getContext('2d').putImageData(new ImageData(p.data, p.width, p.height), 0, 0); return c.toDataURL('image/jpeg', q); };
async function pixels(file) {
  const u = URL.createObjectURL(file), im = new Image(); im.src = u;
  try { await im.decode(); } catch { throw Object.assign(new Error('This file did not open as a photo. Save it as JPG and add it again.'), { final: true }); } finally { setTimeout(() => URL.revokeObjectURL(u), 5000); }
  const k = Math.min(1, 1800 / Math.max(im.naturalWidth, im.naturalHeight)), c = canvasOf(Math.round(im.naturalWidth * k), Math.round(im.naturalHeight * k)), x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height); return { img: x.getImageData(0, 0, c.width, c.height), c };
}
export async function analyse(file, key, step = () => {}) {
  const { img, c } = await pixels(file); await step('Finding the boxes');
  const r = read(img); let card, photo, crop = '', aiPage, aiName;
  let j;
  if (r.ok) { const p = page(img, r.h); j = judge(r); photo = toUrl(p, .74); crop = toUrl(nameCrop(img, r.h, 420), .7); aiPage = toUrl(hidePhone(p), .85); aiName = toUrl(nameCrop(img, r.h, 900), .85); card = { name: '', tops: j.tops, flashes: j.flashes, doubts: j.doubts, notes: [], routes: j.routes }; }
  else { const k = Math.min(1, 1200 / Math.max(c.width, c.height)), s = canvasOf(c.width * k | 0, c.height * k | 0); s.getContext('2d').drawImage(c, 0, 0, s.width, s.height); photo = s.toDataURL('image/jpeg', .74); card = { name: '', tops: [], flashes: [], doubts: ['The card could not be lined up. Fill it in by hand or upload a flatter photo.'], notes: [], routes: [] }; return { card, photo, crop }; }
  let a = null; if (key) { await step('Reading the name'); try { a = await ask(key, aiName, aiPage); } catch (e) { console.warn('AI', e); } }
  const st = (t, f, id) => f.includes(id) ? 2 : t.includes(id) ? 1 : 0;
  if (a) {
    card.ai = a.model; card.name = a.name; if (!a.name) card.doubts.push('No name found on the card'); else if (!a.sure) card.notes.push('Name is hard to read');
    const differ = id => st(card.tops, card.flashes, id) !== st(a.top, a.flash, id);
    j.faint = j.faint.filter(f => differ(f.id)); // second reading agrees: settled
    const odd = [...j.unclear].filter(id => differ(id) && !j.faint.some(f => f.id === id)); if (odd.length) { card.doubts.push(`${odd.map(label).join(', ')}: unclear mark`); card.routes.push(...odd); }
    const canc = a.cancelled.filter(id => !card.routes.includes(id) && st(card.tops, card.flashes, id)); if (canc.length && canc.length <= 4) { card.doubts.push(`${canc.map(label).join(', ')}: looks cancelled`); card.routes.push(...canc); }
    if (a.note) card.notes.push('Written on the card: ' + a.note);
  } else if (nameInk(img, r.h) < .0012) card.doubts.push('No name found on the card'); else card.notes.push('Name not typed yet');
  card.doubts.push(...j.faint.map(f => f.text));
  return { card, photo, crop };
}
async function handle(j) {
  await say(j, 'Opening the photo'); if (!loaded) await refresh(true);
  if (!j.res) j.res = await analyse(j.file, db.files()['config.json']?.gemini, s => say(j, s));
  const { card, photo, crop } = j.res; j.key ||= Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  await say(j, 'Saving'); if (!j.saved) { try { await db.savePhoto(j.key, photo); } catch (e) { if (e.status !== 422) throw e; } j.saved = true; }
  await db.create(`cards/${j.key}.json`, { ...card, crop, board: j.board, status: card.doubts.length ? 'check' : 'ok', at: Date.now() }).catch(async e => { if (e.status !== 422) throw e; await db.sync(); }); j.id = j.key; j.res = null; // 422: an earlier try did arrive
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
  const list = el('ul', { class: 'cards' }), q = el('input', { type: 'search', placeholder: 'Find a climber', 'aria-label': 'Find a climber', oninput: () => update() }), t1 = el('a', { href: '#/cards', class: only ? '' : 'on' }), t2 = el('a', { href: '#/check', class: only ? 'on' : '' });
  app.append(el('section', { class: 'wrap' }, el('h1', {}, only ? 'Cards that need a look' : 'Point cards'), only ? el('div', { class: 'acts' }, el('p', { class: 'lead' }, 'These stay out of the raffle for now. Fix the ones you care about, or accept them all as they were read.'), allB) : null, el('div', { class: 'tools' }, el('nav', { class: 'tabs' }, t1, t2), rr, q), list));
  const update = () => { const nl = nameless().length; rr.hidden = !nl; if (!rr.disabled) rr.textContent = `Read ${plural(nl, 'missing name')}`; allB.hidden = !S.check.length; t1.textContent = `All ${S.cards.length}`; t2.textContent = `Needs a look ${S.check.length}`; t2.classList.toggle('hot', S.check.length > 0);
    const k = norm(q.value), rows = (only ? S.check : S.cards.slice().sort((a, b) => b.tickets - a.tickets)).filter(c => !k || norm(c.name).includes(k));
    list.replaceChildren(...rows.map(c => el('li', {}, el('button', { class: 'card' + (c.check ? ' check' : '') + (c.won ? ' won' : ''), onclick: () => edit(c.id) }, thumb(c),
      el('span', { class: 'who' }, el('strong', {}, who(c), c.soft.length ? el('em', {}, c.soft[0]) : null), el('span', {}, c.check ? c.why.join('. ') : c.won ? 'Already won, out of the raffle' : c.board ? `Board member, ${num(c.points)} points divided by 2` : [c.flashes.length && plural(c.flashes.length, 'flash').replace('flashs', 'flashes'), c.tops.length && plural(c.tops.length, 'top')].filter(Boolean).join(', ') || 'No routes marked')), el('span', { class: 'pts' }, el('b', {}, num(c.tickets)), ' tickets')))));
    if (!rows.length) list.append(el('li', { class: 'empty' }, !loaded ? 'Loading cards' : k ? 'No climber with that name.' : only ? 'Nothing to check. Every card is in the raffle.' : 'No cards yet. Upload the first one.')); };
  return { update };
}
const BLANK = { name: '', tops: [], flashes: [], routes: [], why: [], manual: true };
function edit(id, keep = null) { // id null: a new card typed in by hand, keep: member type carried over from the last one
  const c = id ? S.cards.find(c => c.id === id) : BLANK; if (!c) return; const st = {}; for (const r of ROUTES) st[r.id] = c.flashes.includes(r.id) ? 2 : c.tops.includes(r.id) ? 1 : 0; let board = id ? !!c.board : keep;
  const name = el('input', { value: c.name, placeholder: c.manual ? 'Climber\u2019s name' : 'Name on the card', autocomplete: 'off', autocapitalize: 'words', 'aria-label': 'Name', maxLength: 60 }); name.value = c.name;
  const pic = el('div', { class: 'pic' }, 'Loading photo'), sum = el('p', { class: 'sum' }), words = ['not climbed', 'top', 'flash'];
  const pts = () => { const p = score(ROUTES.filter(r => st[r.id] === 1).map(r => r.id), ROUTES.filter(r => st[r.id] === 2).map(r => r.id)); sum.replaceChildren(el('b', {}, num(board ? p / 2 : p)), board ? ` tickets (${num(p)} points divided by 2)` : ' tickets'); };
  const grid = GROUPS.map(g => el('fieldset', { class: 'grp ' + g.key }, el('legend', {}, `${g.name} ${g.pts}, flash ${g.pts * 1.2}`), ROUTES.filter(r => r.g === g.key).map(r => { const b = el('button', { type: 'button', class: 'rt' + (c.check && c.routes.includes(r.id) ? ' doubt' : ''), onclick: () => { st[r.id] = (st[r.id] + 1) % 3; show(); pts(); } }), show = () => { b.dataset.s = st[r.id]; b.textContent = r.id.slice(1); b.setAttribute('aria-label', `${r.label}: ${words[st[r.id]]}`); }; show(); return b; })));
  const seg = el('div', { class: 'seg' }); const segs = [[false, 'Normal member'], [true, 'Board member']].map(([v, t]) => el('button', { type: 'button', onclick: () => { board = v; mark(); pts(); } }, t)); const mark = () => segs.forEach((b, i) => b.setAttribute('aria-pressed', String(board === (i === 1)))); seg.append(...segs); mark(); pts();
  const save = el('button', { class: 'btn main', type: 'submit' }, !id ? 'Add to raffle' : c.check ? 'Confirm and add to raffle' : 'Save changes'), del = el('button', { type: 'button', class: 'quiet', onclick: async () => { if (!del.dataset.sure) { del.dataset.sure = 1; del.textContent = 'Press again to delete for everyone'; return; } del.disabled = true; del.textContent = 'Deleting'; try { await db.remove(c.path); for (let i = jobs.length; i--;) if (jobs[i].id === c.id) jobs.splice(i, 1); derive(); paint(); dlg.close(); toast('Card deleted'); if (!c.manual) db.removePhoto(c.id).catch(e => console.warn('photo', e)); } catch (e) { del.disabled = false; toast(e.message, true); } } }, 'Delete card');
  const send = async e => {
    e.preventDefault(); const n = name.value.trim(), tops = ROUTES.filter(r => st[r.id] === 1).map(r => r.id), flashes = ROUTES.filter(r => st[r.id] === 2).map(r => r.id), label0 = save.textContent;
    if (!n && (c.manual || c.why.some(w => w.startsWith('No name')))) { name.focus(); return toast('Type the climber\u2019s name first', true); }
    if (board === null) { segs[0].focus(); return toast('Choose normal member or board member', true); }
    if (c.manual && !tops.length && !flashes.length) return toast('Tap at least one route', true);
    save.disabled = true; save.textContent = 'Saving';
    try {
      if (id) { await db.change(c.path, o => ({ ...o, name: n, board, tops, flashes, status: 'ok', doubts: [], notes: n ? [] : o.notes || [], routes: [], ...(c?.why?.some(w => w.startsWith('Same name')) ? { sameNameOk: true } : {}) })); derive(); paint(); dlg.close(); return toast(`${n || 'Card'} saved`); }
      const key = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      await db.create(`cards/${key}.json`, { name: n, tops, flashes, doubts: [], notes: [], routes: [], crop: '', board, status: 'ok', manual: true, at: Date.now() });
      jobs.push({ id: key, end: true, file: { name: n } }); derive(); paint(); const made = S.cards.find(x => x.id === key); if (dlg.open) edit(null, board); // ready for the next one
      toast(made?.check ? `${n} is saved but waits for a check: same name as another card` : `${n} added with ${plural(made?.tickets || 0, 'ticket')}`, made?.check);
    } catch (e) { save.disabled = false; save.textContent = label0; toast(e.message, true); }
  };
  dlg.className = 'editor' + (c.manual ? ' solo' : ''); dlg.replaceChildren(el('form', { onsubmit: send, noValidate: true },
    el('button', { type: 'button', class: 'x', 'aria-label': 'Close', onclick: () => dlg.close() }, '\u00d7'), c.manual ? null : pic, el('div', { class: 'side' }, c.manual ? el('h2', {}, id ? 'Added by hand' : 'Add without a photo') : null, c.why.length ? el('ul', { class: 'why' }, c.why.map(w => el('li', {}, w))) : null, name, seg, el('p', { class: 'hint' }, 'Tap a route to change it: empty, top, flash.'), grid, el('div', { class: 'foot' }, sum, el('div', { class: 'acts' }, save, id ? del : null)))));
  if (!dlg.open) dlg.showModal(); if (!id) name.focus(); else if (c.name) dlg.querySelector('.x').focus();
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
      sc.setPeople(pool.map(p => ({ ...p, name: who(p) }))); const seq = Math.max(0, ...S.draws.map(d => d.seq)) + 1, path = `draws/${String(seq).padStart(4, '0')}.json`; hide = path; mine[path] = 1;
      try { await db.create(path, { card: w.id, name: who(w), tickets: w.tickets, ticket: ticket + 1, total, at: Date.now() }); } catch (e) { hide = null; if (e.status === 422 || e.status === 409) { await refresh(true); throw new Error('Someone else just drew a winner. The list is updated, press again for the next one.'); } throw e; }
      derive(); skip.hidden = false; const climb = sc.push(w.id); paint(); await climb; skip.hidden = true; hide = null; derive();
      res.replaceChildren(el('p', {}, 'First to the summit'), w.name ? el('h2', {}, w.name) : safeImg(w.crop) ? el('img', { class: 'hand', src: safeImg(w.crop), alt: 'Handwritten name on the card' }) : el('h2', {}, who(w)), el('p', {}, `${num(w.tickets)} of ${num(total)} tickets. Happy New Year!`)); res.className = 'res on';
    } catch (e) { toast(e.message, true); skip.hidden = true; sc.reset(); } finally { busy = false; drawB.disabled = false; drawB.textContent = 'Draw the next winner'; paint(); }
  }
  async function back(ds) { if (!ds.length || busy) return; undo.disabled = all.disabled = true; try { for (const d of ds) await db.change(d.path, o => ({ ...o, restored: true })); res.replaceChildren(); res.className = 'res'; sc.reset(); toast(ds.length === 1 ? `${ds[0].name} is back in the raffle` : 'Everyone is back in the raffle'); } catch (e) { toast(e.message, true); } derive(); paint(); }
  function update() {
    sc.setPeople(S.inn.map(p => ({ ...p, name: who(p) }))); const act = S.draws.filter(d => !d.restored && d.path !== hide && (d.path in mine || Date.now() - d.at > 14000)); // other phones wait for the reveal
    if (!loaded) info.textContent = trouble || 'Loading the cards, one moment'; else info.replaceChildren(el('b', {}, num(S.inn.length + (hide ? 1 : 0))), ' climbers, ', el('b', {}, num(S.total + (hide ? S.draws.find(d => d.path === hide)?.tickets || 0 : 0))), ' tickets', S.check.length ? el('a', { href: '#/check' }, `${plural(S.check.length, 'card')} not in yet`) : '');
    drawB.hidden = busy; drawB.disabled = busy || !S.inn.length; undo.hidden = all.hidden = !act.length; undo.disabled = all.disabled = busy;
    list.replaceChildren(...act.map(d => el('li', {}, S.cards.find(c => c.id === d.card && !c.name && safeImg(c.crop)) ? el('img', { src: safeImg(S.cards.find(c => c.id === d.card).crop), alt: 'Handwritten name' }) : el('strong', {}, S.cards.find(c => c.id === d.card)?.name || String(d.name)), el('span', {}, `${num(+d.tickets || 0)} tickets`), el('button', { class: 'quiet', disabled: busy, onclick: () => back([d]) }, 'Put back'))));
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
function setup() {
  const box = (title, text, ph, ok, go) => { const i = el('input', { type: 'password', placeholder: ph, autocomplete: 'off', 'aria-label': title }), b = el('button', { class: 'btn', type: 'submit' }, 'Save'), s = el('p', { class: 'state' }, ok()); return el('form', { class: 'set', onsubmit: async e => { e.preventDefault(); const v = i.value.trim(); if (!v) return i.focus(); b.disabled = true; s.textContent = 'Checking'; try { await go(v); i.value = ''; s.textContent = ok(); } catch (e) { s.textContent = e.message; } b.disabled = false; } }, el('h2', {}, title), el('p', {}, text), el('div', { class: 'row' }, i, b), s); };
  const ai = box('AI key', 'Reads the handwritten names and double-checks odd marks. The free Google AI Studio key works.', 'Paste the key', () => db.files()['config.json']?.gemini ? 'Saved. Names are read automatically.' : 'Not set. Handwritten names are shown as pictures instead of text.', async v => { if (!db.store.token) throw new Error('Save the database token first.'); await checkKey(v); await db.change('config.json', o => ({ ...o, gemini: v })); });
  app.append(el('section', { class: 'wrap narrow' }, el('h1', {}, 'Raffle settings'), box('Database token', 'Lets this site save cards in the private sudosk-raffle-data repository.', 'Paste the GitHub token', () => db.store.token ? 'Connected on this device.' : 'Not connected yet.', async v => { await db.check(v); db.store.token = v; loaded = false; await refresh(true); }), ai, el('button', { class: 'btn main', onclick: () => db.store.token ? invite() : toast('Save the database token first', true) }, 'Show the invite link')));
  return { update() { const s = ai.querySelector('.state'); if (s.textContent.startsWith('Not set') && db.files()['config.json']?.gemini) s.textContent = 'Saved. Names are read automatically.'; } };
}

sky($('#sky'), () => document.body.className === 'p-home');
go();
