import { scan } from './scanner.js?v=13';
const waiting = new Map(); // layout id -> resolve, while the blank card is on its way from the page
onmessage = async ({ data: q }) => {
  if (q.ref) return waiting.get(q.id)?.(q.ref);
  try { const r = await scan(q.L, q.img, () => new Promise(ok => { waiting.set(q.L.id, ok); postMessage({ n: q.n, need: q.L.id }); })); postMessage({ n: q.n, r }, ['page', 'small', 'big'].filter(k => r[k]).map(k => r[k].data.buffer)); }
  catch (e) { postMessage({ n: q.n, err: e.message || 'Reading failed' }); }
};
