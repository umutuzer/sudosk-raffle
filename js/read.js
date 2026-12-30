// Sends photos to the background reader and hands it the blank card when it asks.
import { openImage, canvasOf, bitsOf } from './ui.js?v=13';
let worker = null, broken = false, n = 0; const open = new Map();
async function blank(L, urlOf) { const im = await openImage(await urlOf(L)), c = canvasOf(L.w, L.h), x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, L.w, L.h); x.drawImage(im, 0, 0, L.w, L.h); return bitsOf(c); }
const direct = async (L, img, urlOf) => (await import('./scanner.js?v=13')).scan(L, img, () => blank(L, urlOf));
function start() {
  worker = new Worker(new URL('./worker.js?v=13', import.meta.url), { type: 'module' });
  worker.onmessage = async ({ data: d }) => { const j = open.get(d.n); if (!j) return; if (d.need) { try { worker.postMessage({ id: d.need, ref: await blank(j.L, j.urlOf) }); } catch (e) { worker.terminate(); worker = null; fail(e); } return; } open.delete(d.n); d.err ? j.no(new Error(d.err)) : j.yes(d.r); };
  worker.onerror = e => { e.preventDefault?.(); broken = true; worker = null; for (const [k, j] of open) { open.delete(k); direct(j.L, j.img, j.urlOf).then(j.yes, j.no); } }; // no module workers here: read on the page itself
}
const fail = e => { for (const [k, j] of open) { open.delete(k); j.no(e); } };
export function readPhoto(L, img, urlOf) { // urlOf(L): address of the blank card picture
  if (broken || typeof Worker === 'undefined') return direct(L, img, urlOf); if (!worker) try { start(); } catch { broken = true; return direct(L, img, urlOf); }
  return new Promise((yes, no) => { const k = ++n; open.set(k, { L, img, urlOf, yes, no }); worker.postMessage({ n: k, L, img }); });
}
