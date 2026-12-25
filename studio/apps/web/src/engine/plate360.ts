// (v360) On this device, for "behind subject": the frames of a clip's range read once, a clean plate made from them (the old
// lettering filled from neighbouring frames registered to the camera's move — see behind360.ts), its confidence as a grey video,
// and mattes / masks drawn frame by frame as grey videos. Nothing is uploaded and nothing is charged. Limits (said in the panel):
// up to 12 s and 960 px wide; the camera's move is matched as a slide (turns, zooms and perspective are not undone); what no
// frame ever showed is guessed from the hole's edge and shown as low confidence.
import { ALL_FORMATS, BlobSource, BufferTarget, CanvasSink, CanvasSource, Input, Output, UrlSource, WebMOutputFormat } from "mediabunny";
import * as C from "@nooi/editor-core";
import type { Asset, Gray360, Mask360, MediaClip, RGBA } from "@nooi/editor-core";
import { fileOf } from "../media/library";
import { at } from "../site";

export const MAX_SEC360 = 12, MAX_W360 = 960;
export interface Frames360 { w: number; h: number; fps: number; times: number[]; rgba: RGBA[]; gray: Gray360[] }
/** the clip's frames between source times a and b, at `fps`, scaled to at most MAX_W360 wide */
export async function readFrames(a: Asset, from: number, to: number, fps: number, onStep?: (k: number) => void, maxW = MAX_W360): Promise<Frames360> {
  const src = a.src?.startsWith("local:") ? new BlobSource((await fileOf(a))!) : new UrlSource(at(a.src));
  const inp = new Input({ source: src, formats: ALL_FORMATS }); const vt = await inp.getPrimaryVideoTrack(); if (!vt) throw new Error("no picture");
  const sw = vt.displayWidth, sh = vt.displayHeight, k = Math.min(1, maxW / sw), w = Math.max(2, Math.round((sw * k) / 2) * 2), h = Math.max(2, Math.round((sh * k) / 2) * 2);
  const sink = new CanvasSink(vt, { width: w, height: h, fit: "fill", poolSize: 2 });
  const n = Math.max(1, Math.min(Math.round(MAX_SEC360 * fps), Math.round((to - from) * fps))); const times = [...Array(n)].map((_, i) => from + (i + 0.25) / fps);
  const rgba: RGBA[] = [], gray: Gray360[] = []; const cv = new OffscreenCanvas(w, h), x = cv.getContext("2d", { willReadFrequently: true })!; let i = 0, blank = 0;
  for await (const fr of sink.canvasesAtTimestamps(times)) {
    if (!fr && blank === i) blank++;   // before the file's first frame
    if (fr) x.drawImage(fr.canvas as CanvasImageSource, 0, 0); const d = x.getImageData(0, 0, w, h).data; const g = new Float32Array(w * h);
    for (let q = 0; q < w * h; q++) g[q] = d[q * 4] * 0.299 + d[q * 4 + 1] * 0.587 + d[q * 4 + 2] * 0.114;
    rgba.push({ w, h, data: new Uint8ClampedArray(d) }); gray.push({ w, h, data: g }); onStep?.(++i / n);
  }
  if (blank < rgba.length) for (let q = 0; q < blank; q++) { rgba[q] = rgba[blank]; gray[q] = gray[blank]; }   // (v370) those moments show the first frame, not black
  return { w, h, fps, times, rgba, gray };
}
/** a run of frames drawn by `draw(i, ctx)` → a WebM (VP9) of that many frames at `fps` */
export async function encode360(n: number, fps: number, w: number, h: number, draw: (i: number, x: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D) => void, onStep?: (k: number) => void): Promise<Blob> {
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h; const x = cv.getContext("2d")!;
  const out = new Output({ format: new WebMOutputFormat(), target: new BufferTarget() });
  const vs = new CanvasSource(cv, { codec: "vp9", bitrate: 6e6, keyFrameInterval: 1, latencyMode: "realtime" }); out.addVideoTrack(vs, { frameRate: fps }); await out.start();
  for (let i = 0; i < n; i++) { draw(i, x); await vs.add(i / fps, 1 / fps); onStep?.((i + 1) / n); }
  await out.finalize(); return new Blob([(out.target as BufferTarget).buffer!], { type: "video/webm" });
}
/** the clean plate and its confidence for a clip (source range), with the old lettering's mask */
export async function makePlate360(a: Asset, c: MediaClip, mask: Mask360, fps: number, onStep?: (k: number, what: string) => void): Promise<{ plate: Blob; conf: Blob; filled: number; guessed: number; frames: number; w: number; h: number }> {
  const from = c.in, to = c.in + c.dur * (c.speed || 1);
  const F = await readFrames(a, from, to, fps, (k) => onStep?.(k * 0.3, "read"));
  const masks = F.times.map((t) => C.rasterMask(C.maskAt(mask, t), F.w, F.h, Math.max(1, Math.round((mask.grow ?? 0.004) * F.w))));
  const path = C.cameraPath(F.gray, masks, Math.round(F.w * 0.04)); onStep?.(0.35, "move");
  const res = F.rgba.map((_, i) => { const r = C.cleanFrame(F.rgba, F.gray, masks, i, path, Math.round(F.fps * 2)); onStep?.(0.35 + (0.35 * (i + 1)) / F.rgba.length, "fill"); return r; });
  const plate = await encode360(res.length, fps, F.w, F.h, (i, x) => x.putImageData(new ImageData(res[i].rgba as unknown as Uint8ClampedArray<ArrayBuffer>, F.w, F.h), 0, 0), (k) => onStep?.(0.7 + k * 0.15, "plate"));
  const conf = await encode360(res.length, fps, F.w, F.h, (i, x) => { const d = new Uint8ClampedArray(F.w * F.h * 4); const cf = res[i].conf, m = masks[i];
    for (let q = 0; q < F.w * F.h; q++) { const v = m[q] ? Math.round(cf[q] * 255) : 255; d[q * 4] = m[q] && cf[q] === 0 ? 255 : v; d[q * 4 + 1] = v; d[q * 4 + 2] = v; d[q * 4 + 3] = 255; } x.putImageData(new ImageData(d, F.w, F.h), 0, 0); }, (k) => onStep?.(0.85 + k * 0.15, "conf"));
  return { plate, conf, filled: res.reduce((s, r) => s + r.filled, 0), guessed: res.reduce((s, r) => s + r.guessed, 0), frames: res.length, w: F.w, h: F.h };
}
/** a painted matte as a grey video the length of the clip: on black, the strokes white and the negative strokes black; on white
 *  (refining a cut-out that already has its own edges), only the negative strokes take away */
export async function paintMatte360(mask: Mask360, n: number, fps: number, w: number, h: number, t0: number, base: "black" | "white" = "black"): Promise<Blob> {
  return encode360(n, fps, w, h, (i, x) => {
    const shapes = C.maskAt(mask, t0 + i / fps); const pos = base === "black" ? C.rasterMask(shapes, w, h, 0) : null;
    const neg = C.rasterMask(shapes.filter((q) => q.neg).map((q) => ({ ...q, neg: false })), w, h, 0); const d = new Uint8ClampedArray(w * h * 4);
    for (let q = 0; q < w * h; q++) { const v = neg[q] ? 0 : pos ? (pos[q] ? 255 : 0) : 255; d[q * 4] = v; d[q * 4 + 1] = v; d[q * 4 + 2] = v; d[q * 4 + 3] = 255; }
    x.putImageData(new ImageData(d, w, h), 0, 0); });
}
/** a matte video brought in by the person, checked against its clip: the same rate, a length that covers the clip (frames), and
 *  whether it looks inverted (mostly white where a subject matte is mostly black around the subject) */
export async function checkMatte360(m: Asset, c: MediaClip, base: Asset, fps: number): Promise<{ ok: boolean; issues: string[]; inverted: boolean; white: number }> {
  const issues: string[] = []; const bf = base.fps || fps, mf = m.fps || 0;
  if (mf && bf && Math.abs(mf - bf) > 0.01) issues.push("rate");
  const need = c.in + c.dur * (c.speed || 1); if ((C.exactDur(m) || 0) + 0.5 / (bf || 24) < need) issues.push("length");
  let white = 0;
  try { const F = await readFrames(m, c.in, Math.min(need, c.in + 3 / (bf || 24)), bf || 24); const g = F.gray[0]; let s = 0; for (const v of g.data) s += v > 127 ? 1 : 0; white = s / g.data.length; } catch { issues.push("decode"); }
  return { ok: !issues.length, issues, inverted: white > 0.7, white };
}
