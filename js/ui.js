// Small helpers shared by the pages.
export const $ = s => document.querySelector(s);
export const el = (t, a = {}, ...kids) => { const e = document.createElement(t); for (const [k, v] of Object.entries(a)) { if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.className = v; else if (k in e && k !== 'list' && typeof v !== 'string') e[k] = v; else e.setAttribute(k, v === true ? '' : v); } e.append(...kids.flat().filter(k => k != null && k !== false)); return e; };
export const num = n => n.toLocaleString('en-US').replace(/,/g, ' ');
export const plural = (n, w) => `${num(n)} ${w}${n === 1 ? '' : 's'}`;
export const dlg = $('#dlg'); const tost = $('#toast'); let tt;
export const toast = (m, bad) => { const t = tost; (dlg.open ? dlg : document.body).append(t); t.textContent = m; t.className = 'on' + (bad ? ' bad' : ''); clearTimeout(tt); tt = setTimeout(() => t.className = '', bad ? 7000 : 3200); };
export const canvasOf = (w, h) => { const c = el('canvas'); c.width = w; c.height = h; return c; };
export const toUrl = (p, q) => { const c = canvasOf(p.width, p.height); c.getContext('2d').putImageData(new ImageData(p.data, p.width, p.height), 0, 0); return c.toDataURL('image/jpeg', q); };
export async function openImage(src) { const im = new Image(); im.src = src; await im.decode(); return im; }
export function draw(im, long, white) { // any picture -> canvas no longer than `long`
  const w = im.naturalWidth || im.width, h = im.naturalHeight || im.height, k = Math.min(white ? 9 : 1, long / Math.max(w, h)), c = canvasOf(Math.round(w * k), Math.round(h * k)), x = c.getContext('2d', { willReadFrequently: true }); if (white) { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); } x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height); return c;
}
export const bitsOf = c => c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height);
export async function openPhoto(file) { const u = URL.createObjectURL(file); try { return await openImage(u); } catch { throw Object.assign(new Error('This file did not open as a photo. Save it as JPG and add it again.'), { final: true }); } finally { setTimeout(() => URL.revokeObjectURL(u), 5000); } }
