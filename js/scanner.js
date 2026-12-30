// One photo in, plain results out. Runs inside a worker so the page stays smooth, or directly if workers are missing.
import { prepare, readCard, judgeCard } from './card.js?v=14';
import { flatten, grayOf, evenLight } from './scan.js?v=14';

function penInk(L, ref, page) { // share of handwriting in the name field, printed text left out
  if (!L.name) return 1; const [x0, y0, x1, y1] = L.name.map(Math.round), W = L.w, w = Math.min(x1, L.w) - x0, h = Math.min(y1, L.h) - y0, c = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) c.set(page.data.subarray(((y + y0) * W + x0) * 4, ((y + y0) * W + x0 + w) * 4), y * w * 4);
  const g = evenLight(grayOf({ data: c, width: w, height: h }), w, h), P = ref.print; let n = 0, k = 0;
  for (let y = 5; y < h - 5; y++) for (let x = 5; x < w - 5; x++) { const i = (y + y0) * W + x + x0; let clean = true; for (let b = -4; b <= 4 && clean; b += 2) for (let a = -4; a <= 4; a += 2) if (P[i + b * W + a] < 215) { clean = false; break; } if (!clean) continue; n++; if (g[y * w + x] < 165) k++; }
  return n ? k / n : 1;
}
export async function scan(L, img, loadRef) {
  const ref = await prepare(L, loadRef), r = readCard(L, ref, img); if (!r.ok) return { ok: false, inliers: r.inliers };
  const crop = w => { const c = flatten(img, r.at, L.name, w); return { data: c.data, width: c.width, height: c.height }; };
  return { ok: true, inliers: r.inliers, ...judgeCard(L, r), ink: penInk(L, ref, r.page), page: r.page, small: L.name && crop(420), big: L.name && crop(900) };
}
