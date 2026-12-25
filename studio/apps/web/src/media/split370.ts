// (v370) Split a picture or a clip into layers, on this device and free: public/layers370/worker.js finds the things and cuts them
// out (EfficientSAM), and fills what was behind them (our own patch matching). A picture gives a filled background and each thing as
// a see-through PNG exactly in its place; a clip gives the thing followed through its frames (a stacked see-through video) and / or
// the clip with it gone. Nothing is uploaded here.
import { ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, Mp4OutputFormat, Output, QUALITY_HIGH, WebMOutputFormat, getFirstEncodableVideoCodec } from "mediabunny";
import * as C from "@nooi/editor-core";
import type { Asset, MediaClip } from "@nooi/editor-core";
import { at } from "../site";
import { putFile } from "./idb";
import { fileOf } from "./library";
import { cutoutVideo } from "./cutout";
import { readFrames } from "../engine/plate360";

export interface Thing { id: string; name: string; kind?: string; a: Uint8Array; box: [number, number, number, number]; share: number; pts: [number, number, number][]; on: boolean; en?: string; part?: boolean }
type Msg = Record<string, unknown> & { id: number; ok?: boolean; error?: string; step?: number };
let W: Worker | null = null, seq = 0; const wait = new Map<number, { ok: (m: Msg) => void; bad: (e: Error) => void; step?: (k: number) => void }>(); let ready: Promise<{ gpu: boolean }> | null = null;
const abs = (p: string) => new URL(at(p), location.href).href;
function call<T>(op: string, m: Record<string, unknown> = {}, tr: Transferable[] = [], step?: (k: number) => void): Promise<T> {
  if (!W) { const u = URL.createObjectURL(new Blob([`import ${JSON.stringify(abs("/layers370/worker.js"))};`], { type: "text/javascript" })); W = new Worker(u, { type: "module" });
    W.onmessage = (e) => { const d = e.data as Msg, w = wait.get(d.id); if (!w) return; if (d.step != null && d.ok == null) return w.step?.(d.step); wait.delete(d.id); if (d.ok) w.ok(d); else w.bad(new Error(d.error || "worker")); };
    W.onerror = (e) => { for (const w of wait.values()) w.bad(new Error(e.message || "worker")); wait.clear(); W?.terminate(); W = null; ready = null; }; }
  const id = ++seq; return new Promise((ok, bad) => { wait.set(id, { ok: ok as (m: Msg) => void, bad, step }); W!.postMessage({ ...m, id, op }, tr); });
}
// (started from a blob so the desktop and phone apps, which run from their own address, can load the site's worker too)
export function start370(): Promise<{ gpu: boolean }> { return (ready = ready || (async () => { await fetch(abs("/layers370/worker.js")).then((r) => { if (!r.ok) throw new Error("worker " + r.status); }); return call<{ gpu: boolean }>("init", { ort: abs("/vendor/ort/"), base: abs("/layers370/") }); })().catch((e) => { ready = null; throw e; })); }
export const look370 = async (src: ImageBitmapSource) => { await start370(); const bmp = await createImageBitmap(src); return call<{ w: number; h: number; gpu: boolean }>("look", { bmp }, [bmp]); };
export const pick370 = (o: { pts?: [number, number, number][]; box?: number[]; prev?: Uint8Array; fast?: boolean }) => call<{ a: Uint8Array; iou: number }>("pick", o);
export const auto370 = (have: Uint8Array[], fine: boolean, step?: (k: number) => void) => call<{ list: { a: Uint8Array; score: number }[] }>("auto", { have, fine }, [], step).then((r) => r.list);
export const fill370 = (im: ImageData, hole: Uint8Array, ban?: Uint8Array) => { const rgba = new Uint8ClampedArray(im.data); return call<{ rgba: Uint8ClampedArray<ArrayBuffer> }>("fill", { rgba, w: im.width, h: im.height, hole, ban }, [rgba.buffer]).then((r) => new ImageData(r.rgba, im.width, im.height)); };

// ---- masks
export function boxOf(a: Uint8Array, w: number, h: number): { box: [number, number, number, number]; share: number } { let x0 = w, y0 = h, x1 = -1, y1 = -1, n = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (a[y * w + x] > 127) { n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return { box: n ? [x0 / w, y0 / h, (x1 + 1) / w, (y1 + 1) / h] : [0, 0, 0, 0], share: n / (w * h) }; }
export const overlap = (a: Uint8Array, b: Uint8Array) => { let i = 0, na = 0, nb = 0; for (let k = 0; k < a.length; k += 3) { const p = a[k] > 127, q = b[k] > 127; if (p) na++; if (q) nb++; if (p && q) i++; } return { iou: i / Math.max(1, na + nb - i), inA: i / Math.max(1, na), inB: i / Math.max(1, nb) }; };
/** a mask grown by r pixels (box passes: quick at any size), as 0 / 1 */
export function grow(a: Uint8Array, w: number, h: number, r: number, thr = 60): Uint8Array {
  const t = new Uint8Array(w * h), o = new Uint8Array(w * h); r = Math.max(0, Math.round(r));
  for (let y = 0; y < h; y++) { let last = -1e9; for (let x = 0; x < w; x++) { if (a[y * w + x] > thr) last = x; if (x - last <= r) t[y * w + x] = 1; } last = 1e9; for (let x = w - 1; x >= 0; x--) { if (a[y * w + x] > thr) last = x; if (last - x <= r) t[y * w + x] = 1; } }
  for (let x = 0; x < w; x++) { let last = -1e9; for (let y = 0; y < h; y++) { if (t[y * w + x]) last = y; if (y - last <= r) o[y * w + x] = 1; } last = 1e9; for (let y = h - 1; y >= 0; y--) { if (t[y * w + x]) last = y; if (last - y <= r) o[y * w + x] = 1; } }
  return o;
}
const cvs = (w: number, h: number) => new OffscreenCanvas(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
const g2 = (c: OffscreenCanvas) => c.getContext("2d", { willReadFrequently: true })!;
/** a mask as a canvas: white with the mask in its alpha */
export function maskCanvas(a: Uint8Array | Float32Array, w: number, h: number, k = 1): OffscreenCanvas { const c = cvs(w, h), d = new ImageData(w, h); for (let i = 0; i < w * h; i++) { d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = 255; d.data[i * 4 + 3] = a[i] * k; } g2(c).putImageData(d, 0, 0); return c; }
const toUrl = async (c: OffscreenCanvas) => { const b = await c.convertToBlob({ type: "image/jpeg", quality: 0.75 }); return await new Promise<string>((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.readAsDataURL(b); }); };
async function saveImage(c: OffscreenCanvas, name: string, png: boolean): Promise<Asset> {
  const blob = await c.convertToBlob(png ? { type: "image/png" } : { type: "image/jpeg", quality: 0.94 }), id = C.uid("a"), key = "f_" + id; await putFile(key, new File([blob], name + (png ? ".png" : ".jpg"), { type: blob.type }));
  const k = Math.min(1, 160 / Math.max(c.width, c.height)), th = cvs(c.width * k, c.height * k), x = g2(th); x.fillStyle = "#3a3d44"; x.fillRect(0, 0, th.width, th.height); x.drawImage(c, 0, 0, th.width, th.height);
  return { id, kind: "image", name: name.slice(0, 80), src: "local:" + key, size: blob.size, mime: blob.type, w: c.width, h: c.height, thumb: await toUrl(th), ...(png ? { alpha: "own" as const } : {}), createdAt: Date.now() };
}

// ---- a picture
export interface Piece { asset: Asset; name: string; cx: number; cy: number; w: number; h: number; thing: Thing }   // where it sits, as shares of the picture
const MAX = 2560, WORK = 1024;
async function sourceOf(a: Asset): Promise<OffscreenCanvas> { const f = await fileOf(a); if (!f) throw new Error("file"); const b = await createImageBitmap(f), k = Math.min(1, MAX / Math.max(b.width, b.height)), c = cvs(b.width * k, b.height * k), x = g2(c); x.imageSmoothingQuality = "high"; x.drawImage(b, 0, 0, c.width, c.height); b.close(); return c; }
/** the picture with some things gone (what was behind them filled in), the same size */
export async function erased370(src: OffscreenCanvas, things: Thing[], w: number, h: number, others: Thing[] = [], patch?: CanvasImageSource): Promise<OffscreenCanvas> {
  const r = Math.max(3, Math.round(Math.max(w, h) * 0.009)), all = new Uint8Array(w * h); for (const t of things) for (let i = 0; i < all.length; i++) if (t.a[i] > all[i]) all[i] = t.a[i]; const hole = grow(all, w, h, r);
  const small = cvs(w, h), sx = g2(small); sx.imageSmoothingQuality = "high"; sx.drawImage(src, 0, 0, w, h); let ban: Uint8Array | undefined; if (others.length) { const o = new Uint8Array(w * h); for (const t of others) for (let i = 0; i < o.length; i++) if (t.a[i] > 127) o[i] = 255; ban = grow(o, w, h, 2); }
  if (!patch) { const f = await fill370(sx.getImageData(0, 0, w, h), hole, ban); sx.putImageData(f, 0, 0); } else sx.drawImage(patch, 0, 0, w, h);
  // only the hole is laid over the picture, with a soft rim, so everything else keeps its own pixels
  const big = cvs(src.width, src.height), bx = g2(big); bx.imageSmoothingQuality = "high"; const m = maskCanvas(hole, w, h, 255), k = src.width / w; bx.filter = `blur(${Math.max(0.6, 1.4 * k)}px)`; bx.drawImage(m, 0, 0, big.width, big.height); bx.filter = "none"; bx.globalCompositeOperation = "source-in"; bx.drawImage(patch || small, 0, 0, big.width, big.height);
  const out = cvs(src.width, src.height), ox = g2(out); ox.drawImage(src, 0, 0); ox.drawImage(big, 0, 0); return out;
}
/** things bigger than what lies on them go under it: the order far → near */
export const order370 = (l: Thing[]) => [...l].sort((a, b) => { const o = overlap(a.a, b.a); return o.inB > 0.6 && b.share < a.share ? -1 : o.inA > 0.6 && a.share < b.share ? 1 : b.share - a.share; });
export async function splitImage(a: Asset, things: Thing[], all: Thing[], w: number, h: number, o: { onStep?: (k: number, s: string) => void; whole?: boolean; ai?: (erased: Blob) => Promise<CanvasImageSource | null> } = {}): Promise<{ bg: Asset; pieces: Piece[] }> {
  const src = await sourceOf(a), S = { w: src.width, h: src.height }; o.onStep?.(0.05, "fill"); let bgC = await erased370(src, things, w, h, all.filter((t) => !things.includes(t)));
  if (o.ai) { o.onStep?.(0.2, "ai"); const p = await o.ai(await bgC.convertToBlob({ type: "image/jpeg", quality: 0.92 })); if (p) bgC = await erased370(src, things, w, h, [], p); }
  const bg = await saveImage(bgC, a.name.replace(/\.\w+$/, "") + " · background", false); const list = order370(things), pieces: Piece[] = [];
  for (let i = 0; i < list.length; i++) { const t = list[i]; o.onStep?.(0.45 + (0.55 * i) / list.length, "cut");
    // what lies on this thing is its own layer: the place under it is filled from the thing itself
    const over = list.slice(i + 1).filter((x) => overlap(x.a, t.a).inA > 0.25); let base = src, al = t.a; if (over.length) { const not = Uint8Array.from(t.a, (v) => (v > 127 ? 0 : 255)); const under = Uint8Array.from(t.a); for (const x of over) { const g = grow(x.a, w, h, 3); for (let q = 0; q < under.length; q++) if (g[q] && x.a[q] > 60 && t.a[q] > 60) under[q] = 255; }
      const others: Thing[] = [{ ...t, a: not }], inside = over.map((x) => ({ ...x, a: Uint8Array.from(x.a, (v, q) => (t.a[q] > 60 ? v : 0)) })); base = await erased370(src, inside, w, h, others); al = under; }
    const c = cvs(S.w, S.h), x = g2(c); x.imageSmoothingQuality = "high"; x.drawImage(maskCanvas(al, w, h), 0, 0, S.w, S.h);
    // the edge pulled in by about half a working pixel, so no rim of the old background comes along
    const im = x.getImageData(0, 0, S.w, S.h), d = im.data, bd = g2(base).getImageData(0, 0, S.w, S.h).data; for (let q = 0; q < d.length; q += 4) { const v = Math.max(0, Math.min(255, (d[q + 3] - 72) * 1.55)); d[q] = bd[q]; d[q + 1] = bd[q + 1]; d[q + 2] = bd[q + 2]; d[q + 3] = v; } x.putImageData(im, 0, 0);
    if (o.whole) { pieces.push({ asset: await saveImage(c, t.name, true), name: t.name, cx: 0.5, cy: 0.5, w: 1, h: 1, thing: t }); continue; }
    const pad = 3, x0 = Math.max(0, Math.floor(t.box[0] * S.w) - pad), y0 = Math.max(0, Math.floor(t.box[1] * S.h) - pad), x1 = Math.min(S.w, Math.ceil(t.box[2] * S.w) + pad), y1 = Math.min(S.h, Math.ceil(t.box[3] * S.h) + pad), p = cvs(x1 - x0, y1 - y0); g2(p).drawImage(c, -x0, -y0);
    pieces.push({ asset: await saveImage(p, t.name, true), name: t.name, cx: (x0 + x1) / 2 / S.w, cy: (y0 + y1) / 2 / S.h, w: (x1 - x0) / S.w, h: (y1 - y0) / S.h, thing: t }); }
  o.onStep?.(1, "done"); return { bg, pieces };
}
/** one thing alone on white (what the picture engine gets when it is changed with words) */
export async function onWhite(a: Asset): Promise<Blob> { const f = await fileOf(a); if (!f) throw new Error("file"); const b = await createImageBitmap(f), k = Math.min(1, 1200 / Math.max(b.width, b.height)), s = Math.round(Math.max(b.width, b.height) * k * 1.12), c = cvs(s, s), x = g2(c); x.fillStyle = "#fff"; x.fillRect(0, 0, s, s); x.drawImage(b, (s - b.width * k) / 2, (s - b.height * k) / 2, b.width * k, b.height * k); b.close(); return c.convertToBlob({ type: "image/jpeg", quality: 0.94 }); }

// ---- a clip
export const MAX_SEC370 = 8, VW = 640;
/** the mask snapped to the frame's own edges (a guided filter on its brightness) */
function guided(I: ArrayLike<number>, p: Float32Array, w: number, h: number, r: number, eps: number): Float32Array {
  const n = w * h, box = (s: Float32Array) => { const t = new Float32Array(n), o = new Float32Array(n); for (let y = 0; y < h; y++) { let a = 0; const q = y * w; for (let x = -r; x < w; x++) { if (x + r < w) a += s[q + x + r]; if (x - r - 1 >= 0) a -= s[q + x - r - 1]; if (x >= 0) t[q + x] = a / (Math.min(w - 1, x + r) - Math.max(0, x - r) + 1); } }
    for (let x = 0; x < w; x++) { let a = 0; for (let y = -r; y < h; y++) { if (y + r < h) a += t[(y + r) * w + x]; if (y - r - 1 >= 0) a -= t[(y - r - 1) * w + x]; if (y >= 0) o[y * w + x] = a / (Math.min(h - 1, y + r) - Math.max(0, y - r) + 1); } } return o; };
  const g = new Float32Array(n), ip = new Float32Array(n), ii = new Float32Array(n); for (let i = 0; i < n; i++) { g[i] = I[i] / 255; ip[i] = g[i] * p[i]; ii[i] = g[i] * g[i]; } const mI = box(g), mp = box(p), mip = box(ip), mii = box(ii), a = new Float32Array(n), b = new Float32Array(n);
  for (let i = 0; i < n; i++) { a[i] = (mip[i] - mI[i] * mp[i]) / (mii[i] - mI[i] * mI[i] + eps); b[i] = mp[i] - a[i] * mI[i]; } const ma = box(a), mb = box(b), o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = Math.max(0, Math.min(1, ma[i] * g[i] + mb[i])); return o;
}
/** how far the masked thing slid from one frame to another (pixels) */
function slide(a: ArrayLike<number>, b: ArrayLike<number>, m: Float32Array, w: number, h: number, R: number): [number, number] {
  const px: number[] = []; for (let y = 2; y < h - 2; y += 3) for (let x = 2; x < w - 2; x += 3) if (m[y * w + x] > 0.5) px.push(y * w + x); if (px.length < 12) return [0, 0]; const st = Math.max(1, Math.floor(px.length / 1400)); let best = Infinity, bx = 0, by = 0;
  const go = (dx: number, dy: number) => { let s = 0, n = 0; for (let i = 0; i < px.length; i += st) { const o = px[i], x = (o % w) + dx, y = ((o / w) | 0) + dy; if (x < 0 || y < 0 || x >= w || y >= h) continue; s += Math.abs(a[o] - b[y * w + x]); n++; } const v = n > px.length / st / 2 ? s / n + 0.02 * (Math.abs(dx) + Math.abs(dy)) : Infinity; if (v < best) { best = v; bx = dx; by = dy; } };
  for (let dy = -R; dy <= R; dy += 2) for (let dx = -R; dx <= R; dx += 2) go(dx, dy); const cx = bx, cy = by; for (let dy = cy - 1; dy <= cy + 1; dy++) for (let dx = cx - 1; dx <= cx + 1; dx++) go(dx, dy); return [bx, by];
}
const shift = (m: Float32Array, w: number, h: number, dx: number, dy: number) => { const o = new Float32Array(w * h); dx = Math.round(dx); dy = Math.round(dy); for (let y = Math.max(0, dy); y < Math.min(h, h + dy); y++) { const a = Math.max(0, dx), b = Math.min(w, w + dx); if (b > a) o.set(m.subarray((y - dy) * w + a - dx, (y - dy) * w + b - dx), y * w + a); } return o; };
const resize = (a: Uint8Array, w: number, h: number, W2: number, H2: number) => { const c = cvs(W2, H2), x = g2(c); x.imageSmoothingQuality = "high"; x.drawImage(maskCanvas(a, w, h), 0, 0, W2, H2); const d = x.getImageData(0, 0, W2, H2).data, o = new Float32Array(W2 * H2); for (let i = 0; i < o.length; i++) o[i] = d[i * 4 + 3] / 255; return o; };
export interface VideoOut { layer?: Asset; plate?: Asset; pts: [number, number, number][]; box: [number, number, number, number]; lost: number; from: number; dur: number }
/** a thing picked at source second `t0` followed through the clip's seconds; its own layer and / or the clip without it */
export async function splitVideo(a: Asset, c: MediaClip, thing: Thing, mw: number, mh: number, t0: number, want: { layer: boolean; plate: boolean }, o: { gpu: boolean; ai?: (erased: Blob) => Promise<CanvasImageSource | null>; onStep?: (k: number, s: string) => void; signal?: AbortSignal }): Promise<VideoOut> {
  const from = c.in, to = Math.min(c.in + c.dur * (c.speed || 1), c.in + MAX_SEC370), fps = Math.min(30, Math.max(8, a.fps || 24)); const stop = () => { if (o.signal?.aborted) throw new DOMException("Cancelled", "AbortError"); };
  const F = await readFrames(a, from, to, fps, (k) => o.onStep?.(k * 0.12, "read"), VW); const { w, h } = F, n = F.rgba.length; if (!n) throw new Error("video"); const i0 = Math.max(0, Math.min(n - 1, Math.round((t0 - from) * fps)));
  const step = o.gpu ? 2 : Math.max(4, Math.round(fps / 5)); const R = Math.max(6, Math.round(w * 0.05)); const mv: [number, number][] = Array(n).fill([0, 0]);   // mv[i] = the thing's slide from frame i − 1 to i
  const key = new Map<number, Float32Array>([[i0, resize(thing.a, mw, mh, w, h)]]); let lost = 0, done = 0; const cv = cvs(w, h), cx = g2(cv);
  const seek = async (i: number, j: number, cur: Float32Array): Promise<{ m: Float32Array; ok: number }> => { const dir = j > i ? 1 : -1; let m = cur;
    for (let q = i; q !== j; q += dir) { const s = slide(F.gray[q].data, F.gray[q + dir].data, m, w, h, R); mv[dir > 0 ? q + 1 : q] = dir > 0 ? s : [-s[0], -s[1]]; m = shift(m, w, h, s[0], s[1]); }
    cx.putImageData(new ImageData(new Uint8ClampedArray(F.rgba[j].data), w, h), 0, 0); const L = await look370(cv), pc = cvs(L.w, L.h), px = g2(pc); px.drawImage(maskCanvas(m, w, h, 255), 0, 0, L.w, L.h); const pd = px.getImageData(0, 0, L.w, L.h).data, pm = new Uint8Array(L.w * L.h); for (let q = 0; q < pm.length; q++) pm[q] = pd[q * 4 + 3];
    const b = boxOf(pm, L.w, L.h); if (b.share < 0.0003) return { m, ok: 0 }; const gx = (b.box[2] - b.box[0]) * 0.06, gy = (b.box[3] - b.box[1]) * 0.06; const r = await pick370({ box: [Math.max(0, b.box[0] - gx), Math.max(0, b.box[1] - gy), Math.min(1, b.box[2] + gx), Math.min(1, b.box[3] + gy)], prev: pm, fast: true }); return { m: resize(r.a, L.w, L.h, w, h), ok: overlap(r.a, pm).iou }; };
  for (const dir of [1, -1]) { let i = i0, cur = key.get(i0)!, hop = step;
    while (dir > 0 ? i < n - 1 : i > 0) { stop(); const j = Math.max(0, Math.min(n - 1, i + dir * hop)); const r = await seek(i, j, cur);
      if (r.ok < 0.72 && Math.abs(j - i) > 1) { hop = Math.max(1, Math.floor(Math.abs(j - i) / 2)); continue; }   // it changed a lot in between: look closer
      if (r.ok < 0.4) { lost++; key.set(j, cur); } else { cur = r.m; key.set(j, cur); } i = j; hop = Math.min(step, hop * 2); done = dir > 0 ? (i - i0) / Math.max(1, n - 1) : (n - 1 - i) / Math.max(1, n - 1); o.onStep?.(0.12 + 0.5 * done, "follow"); } }
  // between the frames that were looked at, both neighbours' masks slide with the thing and meet; every frame's edge is then its own
  const ks = [...key.keys()].sort((x, y) => x - y), masks: Uint8Array[] = []; const far = (m: Float32Array, i: number, j: number) => { let x = 0, y = 0; for (let q = i; q < j; q++) { x += mv[q + 1][0]; y += mv[q + 1][1]; } for (let q = i; q > j; q--) { x -= mv[q][0]; y -= mv[q][1]; } return shift(m, w, h, x, y); };
  for (let i = 0; i < n; i++) { let m = key.get(i); if (!m) { let p = 0; while (ks[p + 1] < i) p++; const A = ks[p], B = ks[p + 1], u = (i - A) / (B - A), x = far(key.get(A)!, A, i), y = far(key.get(B)!, B, i); m = new Float32Array(w * h); let both = 0, one = 0; for (let q = 0; q < m.length; q += 5) { if (x[q] > 0.5 && y[q] > 0.5) both++; if (x[q] > 0.5 || y[q] > 0.5) one++; } const same = both > one * 0.8;   // two neighbours that disagree aren't mixed (a cut, a turn): the nearer one is used
      for (let q = 0; q < m.length; q++) m[q] = same ? x[q] * (1 - u) + y[q] * u : u < 0.5 ? x[q] : y[q]; }
    const g = guided(F.gray[i].data, m, w, h, 4, 0.0009), u8 = new Uint8Array(w * h); for (let q = 0; q < g.length; q++) { const t = Math.max(0, Math.min(1, (g[q] - 0.3) / 0.42)); u8[q] = 255 * t * t * (3 - 2 * t); } masks.push(u8); if (i % 12 === 0) { stop(); o.onStep?.(0.62 + (0.08 * i) / n, "edge"); await new Promise((r) => setTimeout(r)); } }
  const pts = masks.map((m, i) => { const b = boxOf(m, w, h).box; return [Math.round((i / fps / (c.speed || 1)) * 1000) / 1000, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2] as [number, number, number]; }).filter((p) => p[1] > 0 || p[2] > 0); const box = boxOf(masks[Math.min(n - 1, 0)], w, h).box;
  const idx = (s: number) => Math.max(0, Math.min(n - 1, Math.floor(s * fps + 0.26))); const out: VideoOut = { pts, box, lost, from, dur: n / fps }; const nm = a.name.replace(/\.\w+$/, "");
  if (want.layer) { const m = cvs(w, h), x = g2(m); let last = -1; out.layer = (await cutoutVideo(a, from, to, { signal: o.signal, name: thing.name + " · " + nm, onProgress: (k) => o.onStep?.(0.7 + k * (want.plate ? 0.1 : 0.29), "layer"), matte: (s) => { const i = idx(s); if (i !== last) { last = i; const d = new ImageData(w, h), q = masks[i]; for (let z = 0; z < q.length; z++) { d.data[z * 4] = d.data[z * 4 + 1] = d.data[z * 4 + 2] = q[z]; d.data[z * 4 + 3] = 255; } x.putImageData(d, 0, 0); } return m; } })).asset; }
  if (want.plate) { const big = masks.map((m) => grow(m, w, h, Math.max(3, w * 0.012), 24)); const path = C.cameraPath(F.gray, big, Math.round(w * 0.04)); stop(); const reach = Math.round(fps * 2.5);
    const res = F.rgba.map((_, i) => { o.onStep?.(0.8 + (0.08 * i) / n, "behind"); return C.cleanFrame(F.rgba, F.gray, big, i, path, reach); });
    // what no frame ever showed is filled once, on the middle frame, and then moves with the camera — so it doesn't boil
    const am = Math.floor(n / 2), un = new Uint8Array(w * h); let miss = 0; for (let q = 0; q < un.length; q++) if (big[am][q] && res[am].conf[q] === 0) { un[q] = 1; miss++; } let anchor: ImageData | null = null; if (miss || res.some((r) => r.guessed > 40)) { anchor = await fill370(new ImageData(new Uint8ClampedArray(res[am].rgba), w, h), un);
      if (o.ai && miss) { o.onStep?.(0.88, "ai"); const c0 = cvs(w, h), x0 = g2(c0); x0.putImageData(anchor, 0, 0); const p = await o.ai(await c0.convertToBlob({ type: "image/jpeg", quality: 0.92 })); if (p) { const c1 = cvs(w, h), x1 = g2(c1); x1.imageSmoothingQuality = "high"; x1.drawImage(p, 0, 0, w, h); const d1 = x1.getImageData(0, 0, w, h).data; for (let q = 0; q < un.length; q++) if (un[q]) for (let z = 0; z < 3; z++) anchor.data[q * 4 + z] = d1[q * 4 + z]; } } }
    if (anchor) for (let i = 0; i < n; i++) { const dx = Math.round(path[i][0] - path[am][0]), dy = Math.round(path[i][1] - path[am][1]), r = res[i]; for (let q = 0; q < un.length; q++) if (big[i][q] && r.conf[q] === 0) { const X = (q % w) + dx, Y = ((q / w) | 0) + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const z = (Y * w + X) * 4; r.rgba[q * 4] = anchor.data[z]; r.rgba[q * 4 + 1] = anchor.data[z + 1]; r.rgba[q * 4 + 2] = anchor.data[z + 2]; } }
    out.plate = await plateVideo(a, from, to, (s) => { const i = idx(s); return { rgba: res[i].rgba, hole: big[i], i }; }, w, h, nm + " · −" + thing.name, (k) => o.onStep?.(0.88 + k * 0.12, "plate"), o.signal); }
  o.onStep?.(1, "done"); return out;
}
/** the clip's seconds again at their own size, with the filled patch laid over the hole of every frame; its sound stays with the original */
async function plateVideo(a: Asset, from: number, to: number, patch: (s: number) => { rgba: Uint8ClampedArray; hole: Uint8Array; i: number }, w: number, h: number, name: string, onProgress: (k: number) => void, signal?: AbortSignal): Promise<Asset> {
  const f = await fileOf(a); if (!f) throw new Error("file"); const input = new Input({ source: new BlobSource(f), formats: ALL_FORMATS }), vt = await input.getPrimaryVideoTrack(); if (!vt) throw new Error("video"); const k = Math.min(1, 1920 / Math.max(vt.displayWidth, vt.displayHeight)), ev = (v: number) => Math.max(2, Math.round((v * k) / 2) * 2), W2 = ev(vt.displayWidth), H2 = ev(vt.displayHeight); to = Math.min(to, await input.computeDuration());
  let format: WebMOutputFormat | Mp4OutputFormat = new WebMOutputFormat(), codec = await getFirstEncodableVideoCodec(format.getSupportedVideoCodecs(), { width: W2, height: H2 }); if (!codec) { format = new Mp4OutputFormat({ fastStart: "in-memory" }); codec = await getFirstEncodableVideoCodec(format.getSupportedVideoCodecs(), { width: W2, height: H2 }); } if (!codec) throw Object.assign(new Error("This browser can't encode video here."), { code: "NO_ENCODER" });
  const out = new Output({ format, target: new BufferTarget() }), cv = cvs(W2, H2), x = g2(cv), pc = cvs(w, h), px = g2(pc), mb = cvs(W2, H2), mx = mb.getContext("2d")!; let last = -1, thumb = "";
  const conv = await Conversion.init({ input, output: out, trim: { start: from, end: to }, showWarnings: false, audio: { discard: true }, video: { forceTranscode: true, codec, bitrate: QUALITY_HIGH, width: W2, height: H2, fit: "fill", processedWidth: W2, processedHeight: H2, keyFrameInterval: 2, process: (s) => { if (signal?.aborted) throw new DOMException("Cancelled", "AbortError"); s.draw(x, 0, 0, W2, H2); const p = patch(s.timestamp - from);
    if (p.i !== last) { last = p.i; px.putImageData(new ImageData(p.rgba as Uint8ClampedArray<ArrayBuffer>, w, h), 0, 0); mx.globalCompositeOperation = "copy"; mx.filter = `blur(${Math.max(0.8, (1.2 * W2) / w)}px)`; mx.drawImage(maskCanvas(p.hole, w, h, 255), 0, 0, W2, H2); mx.filter = "none"; mx.globalCompositeOperation = "source-in"; mx.imageSmoothingQuality = "high"; mx.drawImage(pc, 0, 0, W2, H2); }
    x.drawImage(mb, 0, 0); if (!thumb && s.timestamp - from >= (to - from) * 0.4) { thumb = "x"; const t = cvs(160, (160 * H2) / W2); g2(t).drawImage(cv, 0, 0, t.width, t.height); void toUrl(t).then((u) => (thumb = u)); } onProgress(Math.min(0.99, (s.timestamp - from) / (to - from))); return cv; } } }); if (!conv.isValid) throw new Error("This video can't be read here."); signal?.addEventListener("abort", () => void conv.cancel(), { once: true }); await conv.execute();
  const blob = new Blob([(out.target as BufferTarget).buffer!], { type: format instanceof Mp4OutputFormat ? "video/mp4" : "video/webm" }), id = C.uid("a"), key = "f_" + id; await putFile(key, blob);
  return { id, kind: "video", name: name.slice(0, 80), src: "local:" + key, size: blob.size, mime: blob.type, w: W2, h: H2, duration: Math.round((to - from) * 1000) / 1000, fps: a.fps, hasAudio: false, createdAt: Date.now(), thumb: thumb.length > 9 ? thumb : undefined };
}
