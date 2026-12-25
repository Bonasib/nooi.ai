// (v370) "Split into layers", off the main thread: find the things in a picture and cut each one out, on the visitor's own device.
// Messages {id, op, …} → {id, ok, …} (and {id, step} on the way). ops:
//   init {ort}                      ONNX Runtime + the two model files (about 17 MB once, then kept by the browser)
//   look {bmp}                      a picture (ImageBitmap) is read once; everything after works on it → {w, h, gpu}
//   pick {pts:[[x,y,1|0]…], box?, big?, prev?}  one thing by points (1 = part of it, 0 = not) and / or a box, fractions → {a, iou}
//   auto {have:[masks], fine}       everything else, from a grid of points → {list:[{a, score}]}
//   fill {rgba, w, h, hole, ban}    what was behind → {rgba}
// a mask is a Uint8Array w × h (0…255, soft at its edge) at the size `look` answered.
import { patchFill } from "./fill.js";
let ort = null, enc = null, dec = null, gpu = false, emb = null, W = 0, H = 0, x1024 = null, base = "";
const N = 1024;
async function init(m) {
  if (enc && dec) return { gpu }; base = m.base; let real = false;
  try { const ad = m.gpu !== false && self.navigator.gpu && (await self.navigator.gpu.requestAdapter()); real = !!ad && !(ad.info?.isFallbackAdapter ?? ad.isFallbackAdapter) && !/swiftshader|llvmpipe/i.test((ad.info?.architecture || "") + (ad.info?.description || "")); } catch { /* no graphics chip */ }
  ort = await import(m.ort + (real ? "ort.webgpu.min.mjs" : "ort.wasm.min.mjs")); ort.env.wasm.wasmPaths = m.ort; ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
  const get = async (f) => { const r = await fetch(base + f); if (!r.ok) throw new Error(f + " " + r.status); return new Uint8Array(await r.arrayBuffer()); };
  const [e, d] = await Promise.all([get("enc.onnx"), get("dec.onnx")]);
  if (real) try { enc = await ort.InferenceSession.create(e, { executionProviders: ["webgpu"] }); gpu = true; } catch { enc = null; }
  if (!enc) enc = await ort.InferenceSession.create(e, { executionProviders: ["wasm"] });
  dec = await ort.InferenceSession.create(d, { executionProviders: ["wasm"] });
  self.encBytes = e; return { gpu };
}
async function look(m) {
  const k = N / Math.max(m.bmp.width, m.bmp.height); W = Math.max(8, Math.round(m.bmp.width * k)); H = Math.max(8, Math.round(m.bmp.height * k));
  const cv = new OffscreenCanvas(N, N), x = cv.getContext("2d", { willReadFrequently: true }); x.imageSmoothingQuality = "high"; x.drawImage(m.bmp, 0, 0, W, H); m.bmp.close?.();
  const d = x.getImageData(0, 0, N, N).data, f = (x1024 = x1024 || new Float32Array(3 * N * N)), n = N * N; for (let i = 0, j = 0; i < n; i++, j += 4) { f[i] = d[j] / 255; f[n + i] = d[j + 1] / 255; f[2 * n + i] = d[j + 2] / 255; }
  const go = async () => { const o = await enc.run({ batched_images: new ort.Tensor("float32", f, [1, 3, N, N]) }); const t = o.image_embeddings || Object.values(o)[0]; const v = t.getData ? await t.getData() : t.data; if (!isFinite(v[0]) || !isFinite(v[v.length >> 1])) throw new Error("bad numbers"); return new ort.Tensor("float32", Float32Array.from(v), t.dims); };
  try { emb = await go(); } catch (e) { if (!gpu) throw e; gpu = false; enc = await ort.InferenceSession.create(self.encBytes, { executionProviders: ["wasm"] }); emb = await go(); }   // the graphics chip failed: the processor does it
  return { w: W, h: H, gpu };
}
// the three answers for one question, at S × S of the 1024 square: {s: S, m: [logits…], iou: […]}
async function ask(pts, S) {
  const c = new Float32Array(pts.length * 2), l = new Float32Array(pts.length); pts.forEach((p, i) => { c[i * 2] = (p[0] * W * S) / N; c[i * 2 + 1] = (p[1] * H * S) / N; l[i] = p[2]; });
  const o = await dec.run({ image_embeddings: emb, batched_point_coords: new ort.Tensor("float32", c, [1, 1, pts.length, 2]), batched_point_labels: new ort.Tensor("float32", l, [1, 1, pts.length]), orig_im_size: new ort.Tensor("int64", BigInt64Array.from([BigInt(S), BigInt(S)]), [2]) });
  const m = o.output_masks.data, iou = Array.from(o.iou_predictions.data); return { S, m: iou.map((_, i) => m.subarray(i * S * S, (i + 1) * S * S)), iou };
}
/** the logits of the picture's part of the square → a mask W × H, soft at the edge, without crumbs or pinholes */
function toMask(l, S, box, keepAll) {
  const out = new Uint8Array(W * H), k = S / N; for (let y = 0; y < H; y++) { const fy = Math.min(S - 1.001, Math.max(0, (y + 0.5) * k - 0.5)), Y = fy | 0, v = fy - Y;
    for (let x = 0; x < W; x++) { const fx = Math.min(S - 1.001, Math.max(0, (x + 0.5) * k - 0.5)), X = fx | 0, u = fx - X, q = Y * S + X; const z = (l[q] * (1 - u) + l[q + 1] * u) * (1 - v) + (l[q + S] * (1 - u) + l[q + S + 1] * u) * v; const t = Math.max(0, Math.min(1, (z + 1.2) / 2.4)); out[y * W + x] = 255 * t * t * (3 - 2 * t); } }
  return tidy(out, box, keepAll);
}
const Q = { q: null }; function tidy(a, box, keepAll) {
  const n = W * H, lab = new Int32Array(n), q = Q.q && Q.q.length === n ? Q.q : (Q.q = new Int32Array(n)); const comps = [null];
  const flood = (s, id, on) => { let i = 0, j = 0, cx = 0, cy = 0, edge = false; q[j++] = s; lab[s] = id; while (i < j) { const o = q[i++], x = o % W, y = (o / W) | 0; cx += x; cy += y; if (!x || !y || x === W - 1 || y === H - 1) edge = true; if (x && !lab[o - 1] && a[o - 1] > 127 === on) { lab[o - 1] = id; q[j++] = o - 1; } if (x < W - 1 && !lab[o + 1] && a[o + 1] > 127 === on) { lab[o + 1] = id; q[j++] = o + 1; } if (y && !lab[o - W] && a[o - W] > 127 === on) { lab[o - W] = id; q[j++] = o - W; } if (y < H - 1 && !lab[o + W] && a[o + W] > 127 === on) { lab[o + W] = id; q[j++] = o + W; } } return { on, n: j, x: cx / j / W, y: cy / j / H, edge }; };
  for (let s = 0; s < n; s++) if (!lab[s]) { comps.push(null); comps[comps.length - 1] = flood(s, comps.length - 1, a[s] > 127); }
  const big = Math.max(1, ...comps.filter((c) => c && c.on).map((c) => c.n)); const drop = comps.map((c) => !!c && c.on && !keepAll && (c.n < big * 0.012 || (box && c.n < big * 0.6 && (c.x < box[0] - 0.02 || c.x > box[2] + 0.02 || c.y < box[1] - 0.02 || c.y > box[3] + 0.02))));
  const plug = comps.map((c) => !!c && !c.on && !c.edge && c.n < Math.max(24, big * 0.0025)); for (let i = 0; i < n; i++) { const c = lab[i]; if (drop[c]) a[i] = 0; else if (plug[c]) a[i] = 255; } 
  return a;
}
const cover = (l) => { let s = 0; for (let i = 0; i < l.length; i += 7) if (l[i] > 0) s++; return (s * 7) / l.length; };
async function pick(m) {
  const pts = (m.pts || []).map((p) => [p[0], p[1], p[2] ? 1 : 0]); if (m.box) pts.unshift([m.box[0], m.box[1], 2], [m.box[2], m.box[3], 3]); const r = await ask(pts, m.fast ? 512 : 1024); let j = r.iou.indexOf(Math.max(...r.iou));
  if (m.prev) { let best = -1; r.m.forEach((l, i) => { let a = 0, u = 0; for (let y = 0; y < H; y += 6) for (let x = 0; x < W; x += 6) { const p = m.prev[y * W + x] > 127, z = l[(((y * r.S) / N) | 0) * r.S + (((x * r.S) / N) | 0)] > 0; if (p && z) a++; if (p || z) u++; } const v = (u ? a / u : 0) + 0.35 * r.iou[i]; if (v > best) { best = v; j = i; } }); }
  else if (!m.box && pts.length === 1) { const ar = r.m.map(cover), full = (W * H) / (N * N); r.iou.forEach((v, i) => { if (v > r.iou[j] - 0.1 && ar[i] > ar[j] * 1.2 && ar[i] < full * 0.45) j = i; }); }   // one tap means the whole thing, not a part of it
  return { a: toMask(r.m[j], r.S, m.box, !!(m.pts && m.pts.length > 1)), iou: r.iou[j] };
}
// a wall, a road, the sky: a big area lying along two or more sides of the picture isn't a thing (a mask may stop a hair before the side; a person cut by one side is still a person)
function along(at, w, h, n) {
  if (n <= w * h * 0.05) return false; const ex = Math.max(1, Math.round(w * 0.02)), ey = Math.max(1, Math.round(h * 0.02)); let t = 0, b = 0, l = 0, r = 0;
  for (let x = 0; x < w; x++) { for (let k = 0; k < ey; k++) if (at(x, k)) { t++; break; } for (let k = 0; k < ey; k++) if (at(x, h - 1 - k)) { b++; break; } }
  for (let y = 0; y < h; y++) { for (let k = 0; k < ex; k++) if (at(k, y)) { l++; break; } for (let k = 0; k < ex; k++) if (at(w - 1 - k, y)) { r++; break; } }
  const sides = (t > w * 0.1) + (b > w * 0.1) + (l > h * 0.1) + (r > h * 0.1), rim = (t + b + l + r) / Math.sqrt(n); return (sides > 1 && rim > 1.05) || rim > 2.2;
}
async function auto(m, step) {
  const S = 256, w = Math.round((W * S) / N), h = Math.round((H * S) / N), full = w * h, G = m.fine ? 18 : 12, gx = Math.max(4, Math.round(G * Math.sqrt(W / H))), gy = Math.max(4, Math.round(G * Math.sqrt(H / W))); const cand = [], cov = new Uint8Array(S * S);
  const small = (a) => { const o = new Uint8Array(S * S); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) o[y * S + x] = a[Math.min(H - 1, ((y + 0.5) * N) / S | 0) * W + Math.min(W - 1, ((x + 0.5) * N) / S | 0)] > 127 ? 1 : 0; return o; };
  const have = (m.have || []).map(small); for (const a of have) for (let i = 0; i < a.length; i++) if (a[i]) cov[i] = 1;
  const pts = []; for (let y = 0; y < gy; y++) for (let x = 0; x < gx; x++) pts.push([(x + 0.5) / gx, (y + 0.5) / gy]); let done = 0;
  for (const p of pts) { done++; if (done % 6 === 0) step(done / pts.length); if (cov[((p[1] * h) | 0) * S + ((p[0] * w) | 0)]) continue; const r = await ask([[p[0], p[1], 1]], S); const n0 = cand.length; judge(r, p, null);
    // nothing sure from the point alone (a person with a guitar is many parts): the biggest answer's box is asked about as one thing
    if (cand.length === n0 && !m.fine) { let bx = null, bn = 0; r.m.forEach((l, j) => { if (r.iou[j] < 0.45) return; let x0 = w, y0 = h, x1 = 0, y1 = 0, n = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (l[y * S + x] > 0) { n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } if (n > bn && n < full * 0.6) { bn = n; bx = [x0 / w, y0 / h, (x1 + 1) / w, (y1 + 1) / h]; } }); if (bx) judge(await ask([[bx[0], bx[1], 2], [bx[2], bx[3], 3]], S), p, bx); } }
  function judge(r, p, bx) {
    r.m.forEach((l, j) => { if (r.iou[j] < 0.78) return; let n = 0, hi = 0, lo = 0; const a = new Uint8Array(S * S); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = l[y * S + x]; if (v > 1) hi++; if (v > -1) lo++; if (v > 0) { n++; a[y * S + x] = 1; } }
      const st = hi / Math.max(1, lo);
      if (st < 0.82 || n > full * 0.5 || n < full * (m.fine ? 0.0007 : 0.0016) || along((x, y) => a[y * S + x], w, h, n)) return; cand.push({ a, n, s: r.iou[j] * st, p, bx }); if (r.iou[j] * st > 0.86 && !m.fine) for (let i = 0; i < a.length; i++) if (a[i]) cov[i] = 1; }); }
  cand.sort((x, y) => y.s - x.s); const keep = []; const hit = (a, b) => { let k = 0; for (let i = 0; i < a.length; i++) if (a[i] && b[i]) k++; return k; }; const size = have.map((a) => a.reduce((s, v) => s + v, 0));
  for (const c of cand) { if (keep.length >= 48) break; if (keep.some((k) => { const i = hit(c.a, k.a); return i / (c.n + k.n - i) > 0.55; })) continue; if (have.some((a, q) => { const i = hit(c.a, a); return i / (c.n + size[q] - i) > 0.5 || (!m.fine && i / c.n > 0.6); })) continue; keep.push(c); }
  // a part of something already kept (a wheel of the car) is left out, unless small things were asked for
  const top = keep.filter((c) => m.fine || !keep.some((k) => k !== c && k.n > c.n * 1.15 && hit(c.a, k.a) / c.n > 0.8)); top.sort((x, y) => y.n - x.n); const list = [];
  for (const c of top) { const l = await ask(c.bx ? [[c.bx[0], c.bx[1], 2], [c.bx[2], c.bx[3], 3]] : [[c.p[0], c.p[1], 1]], 512); let best = 0, j = 0; l.m.forEach((q, i) => { let a = 0, u = 0; for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) { const z = q[y * 2 * 512 + x * 2] > 0, p = c.a[y * S + x]; if (z && p) a++; if (z || p) u++; } if (a / Math.max(1, u) > best) { best = a / u; j = i; } }); if (best <= 0.5) continue; const a = toMask(l.m[j], 512); let n = 0; for (let i = 0; i < a.length; i++) if (a[i] > 127) n++;
    if (n > W * H * 0.5 || along((x, y) => a[y * W + x] > 127, W, H, n)) continue; list.push({ a, score: c.s }); }
  return { list };
}
let chain = Promise.resolve();
self.onmessage = (e) => { const m = e.data; chain = chain.then(async () => {
  try { const step = (k) => self.postMessage({ id: m.id, step: k }); const r = m.op === "init" ? await init(m) : m.op === "look" ? await look(m) : m.op === "pick" ? await pick(m) : m.op === "auto" ? await auto(m, step) : m.op === "fill" ? { rgba: patchFill(m.rgba, m.w, m.h, m.hole, m.ban) } : null; self.postMessage({ id: m.id, ok: true, ...r }); }
  catch (er) { self.postMessage({ id: m.id, ok: false, error: String((er && er.message) || er) }); } }); };
