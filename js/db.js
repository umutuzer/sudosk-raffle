// Shared records live as small JSON files in a private GitHub repository.
const REPO = 'umutuzer/sudosk-raffle-data';
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
const API = (LOCAL ? '/mock' : 'https://api.github.com') + '/repos/' + REPO;
const KEY = 'sudosk-raffle-token';
export const store = { get token() { try { return localStorage.getItem(KEY) || mem; } catch { return mem; } }, set token(v) { mem = v; try { v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY); } catch {} } };
let mem = '';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const b64 = s => { const b = new TextEncoder().encode(s); let o = ''; for (let i = 0; i < b.length; i += 8192) o += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(o); };
const un64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0)));

async function call(path, opt = {}, token = store.token) {
  let r; try { r = await fetch(API + path, { cache: 'no-store', ...opt, headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...opt.headers } }); }
  catch { throw Object.assign(new Error('No connection to the database. Check the internet and try again.'), { status: 0 }); }
  if (r.ok || r.status === 304) return r;
  const m = (await r.json().catch(() => ({}))).message || '';
  throw Object.assign(new Error(r.status === 401 ? 'The invite link has expired or was cancelled.' : r.status === 404 ? 'This link has no access to the database.' : r.status === 403 || r.status === 429 ? 'GitHub is asking us to slow down. Try again in a minute.' : 'Database error ' + r.status + ' ' + m), { status: r.status });
}
export const check = token => call('/contents', {}, token);

let etag = '', shas = {}; const data = {};
// Records already downloaded on this device, so opening the page again is quick. The key file is never kept.
const CACHE = 'sudosk-raffle-cards'; let kept = {}; try { kept = JSON.parse(localStorage.getItem(CACHE)) || {}; } catch {}
const keep = () => { try { localStorage.setItem(CACHE, JSON.stringify(Object.fromEntries(Object.keys(data).filter(p => p !== 'config.json').map(p => [p, [shas[p], data[p]]])))); } catch {} };
export const files = () => data;
export async function sync() { // resolves true when something changed
  const r = await call('/git/trees/main?recursive=1', etag ? { headers: { 'If-None-Match': etag } } : {});
  if (r.status === 304) return false;
  const tag = r.headers.get('etag') || '', tree = (await r.json()).tree.filter(f => f.type === 'blob' && /^(cards|draws)\/.+\.json$|^config\.json$/.test(f.path));
  for (const [p, r] of recent) if (Date.now() > r.until) recent.delete(p);
  const stale = p => recent.has(p), todo = tree.filter(f => shas[f.path] !== f.sha && !stale(f.path)), live = new Set(tree.map(f => f.path)); let ch = false, bad = false;
  await Promise.all(Array.from({ length: 16 }, async () => { let f; while ((f = todo.pop())) { try { if (kept[f.path]?.[0] === f.sha) { data[f.path] = kept[f.path][1]; shas[f.path] = f.sha; ch = true; continue; } const b = await (await call('/git/blobs/' + f.sha)).json(); data[f.path] = JSON.parse(un64(b.content)); shas[f.path] = f.sha; ch = true; } catch (e) { bad = true; if (e.status === 401) throw e; } } }));
  for (const p of Object.keys(data)) if (!live.has(p) && !fresh.has(p) && !stale(p)) { delete data[p]; delete shas[p]; ch = true; }
  for (const p of live) fresh.delete(p);
  etag = bad || recent.size ? '' : tag; kept = {}; if (ch) keep(); return ch;
}
const recent = new Map(), touch = p => recent.set(p, { until: Date.now() + 15000 }); // GitHub's listing can lag behind our own edits for a few seconds
const fresh = new Set(); // written here, may not be in GitHub's listing yet
let chain = Promise.resolve();
const queue = fn => (chain = chain.then(fn, fn));
async function put(path, text, sha, msg) {
  for (let i = 0; ; i++) {
    try { return await (await call('/contents/' + path, { method: 'PUT', body: JSON.stringify({ message: msg || 'Save ' + path, content: b64(text), branch: 'main', ...(sha ? { sha } : {}) }) })).json(); }
    catch (e) { // 409: someone else saved another card at the same moment
      if (i < 8 && (e.status === 409 && !/does not match/.test(e.message) || e.status >= 500 || e.status === 0)) { await sleep(250 * (i + 1) + Math.random() * 700); continue; }
      throw e;
    }
  }
}
export const create = (path, obj) => queue(async () => { const r = await put(path, JSON.stringify(obj)); data[path] = obj; shas[path] = r.content.sha; fresh.add(path); etag = ''; return obj; });
export const change = (path, fn) => queue(async () => {
  for (let i = 0; i < 4; i++) {
    let cur = {}, sha; try { const f = await (await call('/contents/' + path + '?ref=main')).json(); cur = JSON.parse(un64(f.content)); sha = f.sha; } catch (e) { if (e.status !== 404) throw e; }
    const next = fn(cur); try { const r = await put(path, JSON.stringify(next), sha); data[path] = next; shas[path] = r.content.sha; touch(path); etag = ''; return next; } catch (e) { if (![409, 422].includes(e.status) || i === 3) throw e; await sleep(300 + Math.random() * 600); }
  }
});
const drop = async path => {
  for (let i = 0; i < 6; i++) try {
    const f = await (await call('/contents/' + path.split('/')[0] + '?ref=main')).json(), hit = f.find(x => x.path === path); if (!hit) return;
    await call('/contents/' + path, { method: 'DELETE', body: JSON.stringify({ message: 'Delete ' + path, sha: hit.sha, branch: 'main' }) }); return;
  } catch (e) { if (e.status === 404) return; if (![409, 422].includes(e.status) || i === 5) throw e; await sleep(400 + Math.random() * 600); }
};
export const remove = path => queue(async () => {
  await drop(path); delete data[path]; delete shas[path]; fresh.delete(path); touch(path); etag = '';
});
export const removePhoto = id => queue(async () => { seen.delete(id); await drop('photos/' + id + '.txt'); });
export const savePhoto = (id, url) => queue(() => put('photos/' + id + '.txt', url));
const seen = new Map();
export async function photo(id) {
  if (!seen.has(id)) seen.set(id, call('/contents/photos/' + id + '.txt?ref=main', { headers: { Accept: 'application/vnd.github.raw+json' } }).then(r => r.text()).then(t => /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(t.trim()) ? t.trim() : Promise.reject(new Error('Photo is damaged'))).catch(e => { seen.delete(id); throw e; }));
  return seen.get(id);
}
