// (v380) The free edits: drawn on the device at once, no AI and no credits — a new light, a camera move or a closer frame on the
// picture itself, other colours. The very same drawing code as the full editor makes the preview, the export and the small pictures.
// (This file carries the editor's drawing engine, so it is loaded only when a free edit or its choices are needed.)
import * as C from "@nooi/editor-core";
import type { MediaClip, Project } from "@nooi/editor-core";
import { Compositor } from "../engine/compositor";
import { drawMoment } from "../engine/render";
import type { Frame } from "../engine/render";
import { exportProject } from "../engine/export";
import { studioProject } from "./toStudio";
import type { RoomLike } from "./toStudio";
import { tiltOf, zoomOf } from "./data";
import type { Lamp, Opts } from "./data";
export type { RoomLike } from "./toStudio";
type P = readonly [string, string];
export type FreeTool = "light" | "camera" | "angle" | "look";
export type MoveTo = "in" | "out" | "left" | "right" | "up" | "down" | "inL" | "inR" | "hand" | "crash" | "roll" | "breath";
export interface Free { rig?: MediaClip["rig"]; color?: Partial<MediaClip["color"]>; to?: MoveTo; ease?: Opts["ease"]; amount?: number; zoom?: number; at?: [number, number]; tilt?: number; flip?: boolean }
const n100 = (v: number | undefined, d: number) => Math.max(0, Math.min(150, v ?? d)) / 100;
/** a set-up turned up or down (1 = as it was built), or with its lights on the other side */
function tune(rig: NonNullable<MediaClip["rig"]>, k: number, flip?: boolean) {
  rig.ambient = Math.max(0.02, 1 - (1 - rig.ambient) * k); rig.haze = (rig.haze || 0) * Math.min(1, k);
  for (const l of rig.lights) { l.intensity *= k > 1 ? 1 + (k - 1) * 0.5 : k; if (flip) { l.x = 1 - l.x; l.angle = 180 - l.angle; } } return rig;
}
/** the lights someone placed: in front of the subject a soft pool that comes from there, behind it a back light */
export function lampRig(lamps: Lamp[], dim = 60): MediaClip["rig"] {
  const R = C.rig0(); R.setup = null; R.ambient = Math.max(0.03, 1 - 0.95 * (Math.max(0, Math.min(100, dim)) / 100));
  R.lights = lamps.flatMap((l) => { const s = l.soft / 100, p = (l.power / 100) * 1.7, far = Math.hypot(l.x, l.y), a = (Math.atan2(-l.y, l.x) * 180) / Math.PI;
    if (l.back) return [C.newLight("rim", { angle: far < 0.15 ? 90 : a, color: l.color, intensity: p * 1.25 })];
    // (the further to the side, the more it is a wash from that side than a pool on the face)
    const side = Math.max(0, Math.min(1, (far - 0.35) / 0.6)), out = [C.newLight("softbox", { x: 0.5 + l.x * 0.5, y: 0.5 + l.y * 0.5, size: 0.3 + 0.55 * s, soft: 0.45 + 0.55 * s, color: l.color, intensity: p * (1 - 0.45 * side) })];
    if (side > 0.05) out.push(C.newLight("neon", { angle: a, size: 0.5 + 0.7 * s, color: l.color, intensity: p * 0.6 * side })); return out; }).slice(0, 6);
  return R;
}
/** what an edit's choice does (null: an unknown choice) */
export function freeOf(tool: string, o: Opts): Free | null {
  const id = o.free || "";
  if (tool === "light") { if (id === "custom") return o.lights?.length ? { rig: lampRig(o.lights, o.dim) } : null; const rig = C.setupRig(id); return rig ? { rig: tune(rig, n100(o.k, 100), o.flip) } : null; }
  if (tool === "look") { const l = C.LOOKS.find((x) => x.id === id); if (!l) return null; const c: Record<string, number> = {}, k = n100(o.k, 100); for (const [p, v] of Object.entries(l.set)) c[p] = v * k; for (const [p, v] of Object.entries(o.tone || {})) c[p] = Math.max(-1, Math.min(1, (c[p] || 0) + (v || 0) / 100)); return Object.keys(c).length ? { color: c as Free["color"] } : null; }
  if (tool === "camera") return CHOICES.camera.some((c) => c.id === id) ? { to: id as MoveTo, ease: o.ease, at: o.at, amount: Math.max(0.06, Math.min(0.5, o.amount || 0.18)) } : null;
  if (tool === "angle") return CHOICES.angle.some((c) => c.id === id) ? { zoom: zoomOf(o), at: o.at || [0.5, 0.42], tilt: tiltOf(o), flip: (id === "mirror") !== !!o.flip } : null;
  return null;
}
const names = (l: { id: string; en: string; ar: string }[]) => l.map((x) => ({ id: x.id, n: [x.en, x.ar] as P }));
export const CHOICES: Record<FreeTool, { id: string; n: P }[]> = {
  light: names(C.LIGHT_SETUPS), look: names(C.LOOKS.filter((l) => l.id !== "none")),
  camera: [{ id: "in", n: ["Push in", "اقتراب"] }, { id: "out", n: ["Pull out", "ابتعاد"] }, { id: "left", n: ["Slide left", "انزلاق يساراً"] }, { id: "right", n: ["Slide right", "انزلاق يميناً"] }, { id: "up", n: ["Rise", "صعود"] }, { id: "down", n: ["Sink", "نزول"] },
    { id: "inL", n: ["Drift in, left", "اقتراب مع انزلاق يساراً"] }, { id: "inR", n: ["Drift in, right", "اقتراب مع انزلاق يميناً"] }, { id: "crash", n: ["Crash zoom", "تقريب خاطف"] }, { id: "breath", n: ["Breathing", "تنفّس"] }, { id: "hand", n: ["Handheld", "محمولة باليد"] }, { id: "roll", n: ["Slow roll", "ميلان بطيء"] }],
  angle: [{ id: "near", n: ["Closer", "أقرب"] }, { id: "face", n: ["Close-up", "لقطة قريبة"] }, { id: "detail", n: ["Very close", "قريبة جداً"] }, { id: "tiltL", n: ["Tilted left", "مائلة يساراً"] }, { id: "tiltR", n: ["Tilted right", "مائلة يميناً"] }, { id: "mirror", n: ["Mirrored", "معكوسة"] }] };

/** draws a room with free edits. video(url): the element that plays that file, or null while it isn't there */
export class Painter {
  cv = document.createElement("canvas"); private comp = new Compositor(this.cv); private of: RoomLike | null = null; private p: Project | null = null;
  constructor() { this.comp.preview = true; }
  draw(r: RoomLike, t: number, W: number, H: number, video: (url: string) => HTMLVideoElement | null): HTMLCanvasElement | null {
    if (this.comp.lost) return null; if (this.of !== r) { this.of = r; this.p = studioProject(r); } const p = this.p!; this.comp.resize(W, H); this.comp.fps = p.fps; let ok = true;
    drawMoment(this.comp, p, Math.min(t, r.dur - 0.001), (_c, a): Frame | null => { const v = video(a.src); if (!v || v.readyState < 2) { if (a.id === "rm0") ok = false; const b = video(r.url); return a.id !== "rm0" && b && b.readyState >= 2 ? { src: b, w: b.videoWidth, h: b.videoHeight, key: "rm0", dynamic: true } : null; } return { src: v, w: v.videoWidth, h: v.videoHeight, key: a.id, dynamic: true }; }, () => null);
    return ok ? this.cv : null;
  }
}
/** one small picture per choice: the video's own frame with that choice on it */
export async function samples(tool: FreeTool, frame: ImageBitmap, k = 0.3): Promise<Record<string, string>> {
  const W = 336, H = 210, cv = document.createElement("canvas"), comp = new Compositor(cv); comp.resize(W, H); const crop = Object.assign(document.createElement("canvas"), { width: W, height: H }), z = Math.max(crop.width / frame.width, crop.height / frame.height); crop.getContext("2d")!.drawImage(frame, (crop.width - frame.width * z) / 2, (crop.height - frame.height * z) * 0.35, frame.width * z, frame.height * z); const out: Record<string, string> = {};
  for (const c of CHOICES[tool]) { const p = studioProject({ name: "", url: "x", dur: 4, w: W, h: H, pieces: [{ a: 0, b: 4, name: "", free: freeOf(tool, { free: c.id, amount: 0.4 }) }] }); drawMoment(comp, p, (tool === "camera" ? 0.55 : k) * 4, () => ({ src: crop, w: crop.width, h: crop.height, key: "f", dynamic: true }), () => null); out[c.id] = cv.toDataURL("image/jpeg", 0.86); await new Promise((r) => setTimeout(r)); }
  comp.gl.getExtension("WEBGL_lose_context")?.loseContext(); return out;
}
/** the finished film (or only its seconds a … b) made on this device */
export async function film(r: RoomLike, on: (k: number) => void, range?: [number, number]): Promise<Blob> {
  const p = studioProject(r), { exactOf } = await import("../engine/exact360"), x = await exactOf(p.assets.rm0, 24).catch(() => null), fps = x?.fps && x.fps >= 5 && x.fps <= 121 ? x.fps : 30; p.fps = fps;
  const k = Math.min(1, 3840 / Math.max(r.w, r.h)), o = { ...p.export, codec: null, size: null, fps, quality: "high" as const, width: 2 * Math.round((r.w * k) / 2), height: 2 * Math.round((r.h * k) / 2), range: range || ([0, r.dur] as [number, number]), loud: null, onProgress: (n: number) => on(n) };
  return (await exportProject(p, { ...o, format: "mp4" }).catch((e) => { if ((e as { code?: string }).code !== "NO_ENCODER") throw e; return exportProject(p, { ...o, format: "webm" }); })).blob;
}
