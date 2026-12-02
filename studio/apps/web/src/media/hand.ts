// (v325) Hand tracking on this device: MediaPipe's Hand Landmarker (Apache-2.0, served by our own server from /studio/vendor, nothing
// sent anywhere) finds the 21 points of each hand in the clip's own frames (decoded with WebCodecs through mediabunny). One hand is
// kept from start to end — the one in the box you drew, else the biggest — and for every moment we keep the point you chose (palm,
// index fingertip, thumb tip or wrist), the hand's turn and its size. Frames where the hand isn't seen are filled in from both sides,
// and the path is smoothed so a clip that follows it doesn't shake. A clip that follows can move, turn and grow with the hand.
import { ALL_FORMATS, BlobSource, CanvasSink, Input } from "mediabunny";
import type { MediaClip, Project, TrackPath } from "@nooi/editor-core";
import { fileOf } from "./library";

export type HandPoint = "palm" | "index" | "thumb" | "wrist";
const BASE = (import.meta.env.BASE_URL || "/studio/") + "vendor/mediapipe-0.10.21/";
const abs = (f: string) => new URL(BASE + f, location.href).href;
interface Lm { x: number; y: number; z: number }
interface HandResult { landmarks?: Lm[][]; handedness?: { categoryName: string; score: number }[][] }
interface Landmarker { detectForVideo(img: TexImageSource, ts: number): HandResult; close(): void }
let lmk: Promise<Landmarker> | null = null;
/** the hand finder (about 8 MB, downloaded once from our server, then kept by the browser) */
export function handFinder(): Promise<Landmarker> {
  if (!lmk) lmk = (async () => {
    const V = await import(/* @vite-ignore */ abs("vision_bundle.mjs"));
    const make = (delegate: "GPU" | "CPU") => V.HandLandmarker.createFromOptions({ wasmLoaderPath: abs("vision_wasm_internal.js"), wasmBinaryPath: abs("vision_wasm_internal.wasm") },
      { baseOptions: { modelAssetPath: abs("hand_landmarker.task"), delegate }, runningMode: "VIDEO", numHands: 2, minHandDetectionConfidence: 0.4, minHandPresenceConfidence: 0.4, minTrackingConfidence: 0.4 }) as Promise<Landmarker>;
    // (v325b) the graphics card when the browser gives one (several times faster), else the processor
    try { const g = await make("GPU"); const t = new OffscreenCanvas(64, 64); t.getContext("2d")!.fillRect(0, 0, 64, 64); g.detectForVideo(t as unknown as TexImageSource, (clock += 40)); return g; } catch { return await make("CPU"); }
  })().catch((e) => { lmk = null; throw e; });
  return lmk;
}
let clock = 0;

/** one hand's sample: the chosen point (picture fractions), its turn (degrees, y down) and size (share of the picture's width) */
interface S { x: number; y: number; a: number; s: number; cx: number; cy: number; side: string }
export function handSample(l: Lm[], W: number, H: number, point: HandPoint, side = ""): S {
  const avg = (ix: number[]) => ({ x: ix.reduce((v, i) => v + l[i].x, 0) / ix.length, y: ix.reduce((v, i) => v + l[i].y, 0) / ix.length });
  const pt = point === "index" ? l[8] : point === "thumb" ? l[4] : point === "wrist" ? l[0] : avg([0, 5, 9, 13, 17]);
  const dx = (l[9].x - l[0].x) * W, dy = (l[9].y - l[0].y) * H, c = avg([0, 5, 9, 13, 17]);
  return { x: pt.x, y: pt.y, a: (Math.atan2(dy, dx) * 180) / Math.PI + 90, s: Math.hypot(dx, dy) / W, cx: c.x, cy: c.y, side };
}
/** fills the moments where the hand wasn't seen (linear from both sides; held at the ends) and smooths the path (turn unwrapped first) */
export function fillSmooth(raw: (S | null)[]): S[] | null {
  const idx = raw.map((v, i) => (v ? i : -1)).filter((i) => i >= 0); if (!idx.length) return null;
  const out: S[] = raw.map((v) => (v ? { ...v } : null)) as S[];
  for (let k = 1; k < idx.length; k++) { let d = out[idx[k]].a - out[idx[k - 1]].a; d = ((d + 540) % 360) - 180; out[idx[k]].a = out[idx[k - 1]].a + d; }   // unwrap
  for (let i = 0; i < out.length; i++) {
    if (out[i]) continue; const nx = idx.find((j) => j > i), pv = [...idx].reverse().find((j) => j < i);
    if (pv == null) out[i] = { ...out[nx!] }; else if (nx == null) out[i] = { ...out[pv] };
    else { const k = (i - pv) / (nx - pv), A = out[pv], B = out[nx]; out[i] = { x: A.x + (B.x - A.x) * k, y: A.y + (B.y - A.y) * k, a: A.a + (B.a - A.a) * k, s: A.s + (B.s - A.s) * k, cx: A.cx + (B.cx - A.cx) * k, cy: A.cy + (B.cy - A.cy) * k, side: A.side }; }
  }
  const W = [1, 2, 3, 2, 1];
  return out.map((_, i) => { let x = 0, y = 0, a = 0, s = 0, n = 0;
    for (let k = -2; k <= 2; k++) { const j = i + k; if (j < 0 || j >= out.length) continue; const w = W[k + 2]; x += out[j].x * w; y += out[j].y * w; a += out[j].a * w; s += out[j].s * w; n += w; }
    return { ...out[i], x: x / n, y: y / n, a: a / n, s: s / n }; });
}
/** the hand to keep in one frame: near the box first (or the biggest), then the one nearest where it was (same side preferred) */
export function chooseHand(c: S[], prev: S | null, hint: [number, number, number, number] | null, side = ""): S | null {
  if (!c.length) return null;
  // (v325b) the hand keeps its side (left / right as the finder reads it): the other hand is never taken, even when this one is hidden
  if (side) c = c.filter((h) => !h.side || h.side === side); if (!c.length) return null;
  if (prev) { let best: S | null = null, bd = 1e9; for (const h of c) { const d = Math.hypot(h.cx - prev.cx, h.cy - prev.cy); if (d < bd) { bd = d; best = h; } } return bd < 0.3 ? best : null; }
  if (hint) { const hx = hint[0] + hint[2] / 2, hy = hint[1] + hint[3] / 2; let best: S | null = null, bd = 1e9; for (const h of c) { const d = Math.hypot(h.cx - hx, h.cy - hy); if (d < bd) { bd = d; best = h; } } return bd < Math.max(0.25, Math.hypot(hint[2], hint[3])) ? best : null; }
  return c.reduce((a, b) => (b.s > a.s ? b : a));
}

/** follows a hand through the clip; `hint` (the clip's own picture, fractions x y w h) says which hand when there are two */
export async function trackHand(p: Project, c: MediaClip, point: HandPoint, hint: [number, number, number, number] | null, onProgress?: (k: number) => void, signal?: AbortSignal): Promise<TrackPath> {
  const a = p.assets[c.asset]; if (!a || a.kind !== "video") throw new Error("Hand tracking works on videos.");
  const b = await fileOf(a); if (!b) throw new Error("This video isn't on this device.");
  const L = await handFinder(); onProgress?.(0.04);
  const inp = new Input({ source: new BlobSource(b), formats: ALL_FORMATS });
  try {
    const vt = await inp.getPrimaryVideoTrack(); if (!vt) throw new Error("No picture in this file.");
    const W = 512, H = Math.max(2, Math.round((W * (vt.displayHeight || 9)) / (vt.displayWidth || 16) / 2) * 2);
    const sink = new CanvasSink(vt, { width: W, height: H, fit: "fill", poolSize: 1 });
    const secs = Math.min(180, c.dur), step = secs <= 20 ? 1 / 12 : 0.1; const times: number[] = []; for (let s = 0; s <= secs + 1e-6; s += step) times.push(+s.toFixed(4));
    const raw: (S | null)[] = []; let prev: S | null = null, last: S | null = null, miss = 0, side = "";
    for (let i = 0; i < times.length; i++) {
      if (signal?.aborted) throw new DOMException("Cancelled", "AbortError");
      const local = times[i]; const src = c.reverse ? c.in + (c.dur - local) * c.speed : c.in + local * c.speed;
      const w = await sink.getCanvas(Math.max(0, src)); const cv = w?.canvas as HTMLCanvasElement | OffscreenCanvas | undefined;
      let got: S | null = null;
      if (cv) { const r = L.detectForVideo(cv as unknown as TexImageSource, (clock += 40));
        const hs = (r.landmarks || []).map((l, k) => handSample(l, W, H, point, r.handedness?.[k]?.[0]?.categoryName || ""));
        got = chooseHand(hs, prev, prev ? null : hint, side);
        if (!got && !prev && side && last) got = chooseHand(hs, last, null, side) || chooseHand(hs, null, null, side); }   // found again after being lost: the same side, nearest where it was
      if (got) { prev = got; last = got; miss = 0; if (!side && got.side) side = got.side; } else if (++miss > 20) prev = null;
      raw.push(got); onProgress?.(0.04 + ((i + 1) / times.length) * 0.94);
    }
    const sm = fillSmooth(raw); if (!sm) throw Object.assign(new Error("No hand was found in this clip."), { code: "NO_HAND" });
    onProgress?.(1);
    const f = sm[0], box: [number, number, number, number] = hint || [Math.max(0, f.cx - f.s * 0.8), Math.max(0, f.cy - (f.s * 0.8 * W) / H), Math.min(1, f.s * 1.6), Math.min(1, (f.s * 1.6 * W) / H)];
    return { box, kind: "hand", point, lock: c.track?.lock || 0,
      pts: sm.map((q, i) => [+times[i].toFixed(3), +q.x.toFixed(5), +q.y.toFixed(5)] as [number, number, number]),
      rs: sm.map((q) => [+q.a.toFixed(2), +q.s.toFixed(5)] as [number, number]) };
  } finally { try { inp.dispose(); } catch { /* */ } }
}
