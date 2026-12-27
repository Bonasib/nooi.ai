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
export type { RoomLike } from "./toStudio";
type P = readonly [string, string];
export type FreeTool = "light" | "camera" | "angle" | "look";
export interface Free { rig?: MediaClip["rig"]; color?: Partial<MediaClip["color"]>; to?: "in" | "out" | "left" | "right" | "up" | "down"; amount?: number; zoom?: number; at?: [number, number] }
/** what an edit's choice does (null: an unknown choice) */
export function freeOf(tool: string, o: { free?: string; amount?: number; at?: [number, number] }): Free | null {
  const id = o.free || "";
  if (tool === "light") { const rig = C.setupRig(id); return rig ? { rig } : null; }
  if (tool === "look") { const l = C.LOOKS.find((x) => x.id === id); return l && id !== "none" ? { color: l.set as Free["color"] } : null; }
  if (tool === "camera") return ["in", "out", "left", "right", "up", "down"].includes(id) ? { to: id as Free["to"], amount: Math.max(0.06, Math.min(0.5, o.amount || 0.18)) } : null;
  if (tool === "angle") { const z = { near: 1.3, face: 1.65, detail: 2.1 }[id]; return z ? { zoom: z, at: o.at || [0.5, 0.42] } : null; }
  return null;
}
const names = (l: { id: string; en: string; ar: string }[]) => l.map((x) => ({ id: x.id, n: [x.en, x.ar] as P }));
export const CHOICES: Record<FreeTool, { id: string; n: P }[]> = {
  light: names(C.LIGHT_SETUPS), look: names(C.LOOKS.filter((l) => l.id !== "none")),
  camera: [{ id: "in", n: ["Push in", "اقتراب"] }, { id: "out", n: ["Pull out", "ابتعاد"] }, { id: "left", n: ["Slide left", "انزلاق يساراً"] }, { id: "right", n: ["Slide right", "انزلاق يميناً"] }, { id: "up", n: ["Rise", "صعود"] }, { id: "down", n: ["Sink", "نزول"] }],
  angle: [{ id: "near", n: ["Closer", "أقرب"] }, { id: "face", n: ["Close-up", "لقطة قريبة"] }, { id: "detail", n: ["Very close", "قريبة جداً"] }] };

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
export async function samples(tool: FreeTool, frame: ImageBitmap, k = 0.55): Promise<Record<string, string>> {
  const W = 200, H = 2 * Math.round((W * 3) / 8), cv = document.createElement("canvas"), comp = new Compositor(cv); comp.resize(W, H); const crop = Object.assign(document.createElement("canvas"), { width: W * 2, height: H * 2 }), z = Math.max(crop.width / frame.width, crop.height / frame.height); crop.getContext("2d")!.drawImage(frame, (crop.width - frame.width * z) / 2, (crop.height - frame.height * z) * 0.35, frame.width * z, frame.height * z); const out: Record<string, string> = {};
  for (const c of CHOICES[tool]) { const p = studioProject({ name: "", url: "x", dur: 4, w: W, h: H, pieces: [{ a: 0, b: 4, name: "", free: freeOf(tool, { free: c.id, amount: 0.4 })! }] }); drawMoment(comp, p, 4 * k, () => ({ src: crop, w: crop.width, h: crop.height, key: "f", dynamic: true }), () => null); out[c.id] = cv.toDataURL("image/jpeg", 0.8); await new Promise((r) => setTimeout(r)); }
  comp.gl.getExtension("WEBGL_lose_context")?.loseContext(); return out;
}
/** the finished film (or only its seconds a … b) made on this device */
export async function film(r: RoomLike, on: (k: number) => void, range?: [number, number]): Promise<Blob> {
  const p = studioProject(r), { exactOf } = await import("../engine/exact360"), x = await exactOf(p.assets.rm0, 24).catch(() => null), fps = x?.fps && x.fps >= 5 && x.fps <= 121 ? x.fps : 30; p.fps = fps;
  const k = Math.min(1, 3840 / Math.max(r.w, r.h)), o = { ...p.export, codec: null, size: null, fps, quality: "high" as const, width: 2 * Math.round((r.w * k) / 2), height: 2 * Math.round((r.h * k) / 2), range: range || ([0, r.dur] as [number, number]), loud: null, onProgress: (n: number) => on(n) };
  return (await exportProject(p, { ...o, format: "mp4" }).catch((e) => { if ((e as { code?: string }).code !== "NO_ENCODER") throw e; return exportProject(p, { ...o, format: "webm" }); })).blob;
}
