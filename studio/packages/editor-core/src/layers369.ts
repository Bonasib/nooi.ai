// (v369) Layered scene: pictures cut out like paper stand at different depths (z 0 = right in front of the lens … 1 = the far
// background) and one camera moves between them, so near pieces slide and grow faster than far ones. Pieces can drop in with a
// bounce, and the whole scene can run "on twos" like stop motion. A clip keeps its own place (transform): what is stored here is
// only its depth, how it comes in and which scene it belongs to. Everything is worked out from the time alone, so the preview and
// the export are the same.
import type { Clip, Id, Project } from "./schema";
import { addTrack } from "./timeline";

export type Enter369 = "none" | "drop" | "rise" | "left" | "right" | "pop" | "swing" | "unfold";
export type Cam369 = "push" | "pull" | "fly" | "panR" | "panL" | "crane" | "orbit" | "still";
export interface Lay369 { s: Id; z: number; enter: Enter369; at: number; cover?: boolean; bob?: number; src?: Id; cut?: string }
export interface Scene369 { id: Id; name: string; cam: Cam369; strength: number; step: number; wobble: number; dof: number; focus: number; shake: number }

export const CAMS369: Cam369[] = ["push", "fly", "pull", "panR", "panL", "crane", "orbit", "still"];
export const ENTERS369: Enter369[] = ["none", "drop", "rise", "left", "right", "pop", "swing", "unfold"];
export const scene369 = (id: Id, name: string): Scene369 => ({ id, name, cam: "push", strength: 0.6, step: 12, wobble: 0.35, dof: 0.15, focus: 0.4, shake: 0 });

/** a layer's distance from the camera at the start (1 = the front plane) */
export const dist369 = (z: number) => 1 + Math.max(0, Math.min(1, z)) * 3.2;
const NEAR = 0.14;
const smooth = (k: number) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
const soft = (k: number) => { k = Math.max(0, Math.min(1, k)); return 0.35 * k + 0.65 * smooth(k); };   // starts and ends gently but never stands still
const rnd = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
export const seed369 = (id: string) => { let h = 7; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 9973; return h; };

/** the camera at a share k (0…1) of the scene: x / y in frames, z forward (1 = as far as the front plane), r in degrees */
export function camera369(sc: Scene369, k: number): { x: number; y: number; z: number; r: number } {
  const e = soft(k), s = Math.max(0, Math.min(1, sc.strength));
  switch (sc.cam) {
    case "push": return { x: 0, y: 0, z: 0.62 * s * e, r: 0 };
    case "pull": return { x: 0, y: 0, z: 0.62 * s * (1 - e), r: 0 };
    case "fly": return { x: 0, y: -0.04 * s * e, z: 1.9 * s * e, r: 0 };
    case "panR": return { x: (e - 0.5) * 0.9 * s, y: 0, z: 0.1 * s, r: 0 };
    case "panL": return { x: (0.5 - e) * 0.9 * s, y: 0, z: 0.1 * s, r: 0 };
    case "crane": return { x: 0, y: (0.5 - e) * 0.8 * s, z: 0.18 * s * e, r: 0 };
    case "orbit": return { x: Math.sin((e - 0.5) * Math.PI) * 0.5 * s, y: -0.05 * s * Math.sin(e * Math.PI), z: 0.28 * s * Math.sin(e * Math.PI), r: (0.5 - e) * 3 * s };
    default: return { x: 0, y: 0, z: 0, r: 0 };
  }
}
/** where a point (x, y from the frame's centre, in frames) on a layer lands, its size and how much of it is left (it fades as the camera passes it) */
export function project369(x: number, y: number, z: number, c: { x: number; y: number; z: number; r: number }) {
  const D = dist369(z), d = D - c.z, m = 1 / Math.max(NEAR, d), a = (c.r * Math.PI) / 180;
  const px = (x * D - c.x) * m, py = (y * D - c.y) * m, cs = Math.cos(a), sn = Math.sin(a);
  return { x: px * cs - py * sn, y: px * sn + py * cs, scale: D * m, rotation: c.r, seen: Math.max(0, Math.min(1, (d - NEAR) / 0.22)) };
}
const spring = (t: number, f = 2.1, dmp = 5.2) => (t <= 0 ? 0 : 1 - Math.exp(-dmp * t) * Math.cos(2 * Math.PI * f * t));
/** how a piece comes in: `t` = seconds since its entrance began */
export function enter369(e: Enter369, t: number): { dx: number; dy: number; scale: number; rot: number; op: number } {
  const o = { dx: 0, dy: 0, scale: 1, rot: 0, op: 1 }; if (e === "none") return o; if (t < 0) return { ...o, op: 0 }; if (t > 1.6) return o;
  const s = spring(t), left = 1 - s;
  if (e === "drop") { o.dy = -1.15 * left; o.rot = 7 * left; } else if (e === "rise") { o.dy = 1.15 * left; o.rot = -5 * left; }
  else if (e === "left") { o.dx = -1.2 * left; o.rot = -8 * left; } else if (e === "right") { o.dx = 1.2 * left; o.rot = 8 * left; }
  else if (e === "pop") { o.scale = Math.max(0.001, s); o.rot = 10 * left; }
  else if (e === "swing") { o.rot = 38 * Math.exp(-3 * t) * Math.cos(2 * Math.PI * 1.5 * t); o.dy = -0.5 * Math.exp(-9 * t); }
  else if (e === "unfold") { o.scale = 0.55 + 0.45 * s; o.dy = 0.25 * left; o.op = Math.min(1, t * 8); }
  return o;
}
type LC = Clip & { lay?: Lay369 | null };
export type P369 = Project & { scenes369?: Record<Id, Scene369> };
export const layOf = (c: Clip) => (c as LC).lay || null;
export const sceneClips369 = (p: Project, s: Id): Clip[] => p.tracks.flatMap((t) => t.clips.filter((c) => layOf(c)?.s === s));
export function span369(p: Project, s: Id): { start: number; dur: number } | null {
  let a = Infinity, b = -Infinity; for (const c of sceneClips369(p, s)) { a = Math.min(a, c.start); b = Math.max(b, c.start + c.dur); }
  return b > a ? { start: a, dur: b - a } : null;
}
/** the scene that covers a moment, else the first one */
export function sceneAt369(p: Project, t: number): Scene369 | null {
  const all = Object.values((p as P369).scenes369 || {}); let first: Scene369 | null = null;
  for (const s of all) { const r = span369(p, s.id); if (!r) continue; first = first || s; if (t >= r.start - 1e-6 && t < r.start + r.dur) return s; } return first;
}
export interface Placed369 { x: number; y: number; scale: number; rotation: number; opacity: number; blur: number }
/** a clip of a layered scene at time t: its own place seen through the scene's camera. `aspect` = frame width / height */
export function place369(p: Project, c: Clip, t: number, at: { x: number; y: number; scale: number; rotation: number }, aspect = 1): Placed369 | null {
  const l = layOf(c), sc = l && (p as P369).scenes369?.[l.s]; if (!l || !sc) return null; const sp = span369(p, sc.id); if (!sp) return null;
  const q = sc.step > 0 ? Math.floor((t - sp.start) * sc.step + 1e-6) / sc.step : t - sp.start;
  const cam = camera369(sc, q / Math.max(0.01, sp.dur)); const sd = seed369(c.id), n = Math.floor((t - sp.start) * (sc.step > 0 ? Math.min(6, sc.step / 2) : 6) + 1e-6);
  if (sc.shake > 0) { cam.x += 0.02 * sc.shake * Math.sin(q * 2.3); cam.y += 0.016 * sc.shake * Math.sin(q * 3.1 + 1.3); cam.r += 0.7 * sc.shake * Math.sin(q * 1.7 + 0.4); }
  const e = enter369(l.enter, q - l.at), w = l.cover ? 0 : sc.wobble;
  const bob = l.bob ? Math.sin(q * 1.9 + sd) * 0.012 * l.bob : 0;
  // a background always covers the frame through the whole move, whatever the camera or the frame's shape becomes (its own scale only enlarges it)
  let size = at.scale; if (l.cover && c.type === "media") { const a = p.assets[c.asset]; size = Math.max(1, at.scale) * coverScale369(sc, l.z, a?.w && a.h ? a.w / a.h : aspect, aspect); at = { ...at, x: 0, y: 0 }; }
  const pr = project369(at.x + e.dx + rnd(sd, n) * 0.0016 * w, at.y + e.dy + bob + rnd(sd + 3, n) * 0.0016 * w * aspect, l.z, cam);
  return { x: pr.x, y: pr.y, scale: size * pr.scale * e.scale, rotation: at.rotation + e.rot + pr.rotation + rnd(sd + 7, n) * 0.5 * w, opacity: e.op * pr.seen,
    blur: sc.dof > 0 ? Math.max(0, Math.abs(Math.log(Math.max(NEAR, dist369(l.z) - cam.z) / Math.max(NEAR, dist369(sc.focus) - cam.z))) - 0.18) * sc.dof * 0.55 : 0 };
}
/** the scale a background needs so its edges never show while the camera moves (picture and frame shapes as width / height) */
export function coverScale369(sc: Scene369, z: number, src: number, frame: number): number {
  const fit = src > frame ? src / frame : frame / src; let k = 1;   // "contain" → cover
  for (let i = 0; i <= 24; i++) { const c = camera369(sc, i / 24), pr = project369(0, 0, z, c), a = Math.abs((pr.rotation * Math.PI) / 180), g = 1 + Math.sin(a) * Math.max(frame, 1 / frame);
    k = Math.max(k, ((1 + 2 * Math.max(Math.abs(pr.x), Math.abs(pr.y))) * g) / pr.scale); }
  return fit * k * (sc.shake > 0 ? 1.08 : 1.015);
}
/** the tracks follow the depth: far pieces low, near pieces high — each on a track that is free at its time (a new one when none is) */
export function layoutScene369(p: Project, s: Id): void {
  const list = sceneClips369(p, s).sort((a, b) => layOf(b)!.z - layOf(a)!.z || seed369(a.id) - seed369(b.id)); if (!list.length) return;
  const ids = new Set(list.map((c) => c.id)); for (const t of p.tracks) t.clips = t.clips.filter((c) => !ids.has(c.id));
  let under = p.tracks.findIndex((t) => t.kind === "audio"); if (under < 0) under = p.tracks.length;   // the index just under the next free place (tracks run top → bottom)
  for (const c of list) { const kind = c.type === "text" ? "text" : "video"; let at = -1;
    for (let i = under - 1; i >= 0; i--) { const t = p.tracks[i]; if (t.kind === kind && !t.locked && t.clips.every((x) => x.start >= c.start + c.dur - 1e-4 || x.start + x.dur <= c.start + 1e-4)) { at = i; break; } }
    if (at < 0) { addTrack(p, kind, 0); at = 0; }
    p.tracks[at].clips.push(c); p.tracks[at].clips.sort((a, b) => a.start - b.start); under = at; }
}
/** scenes with no pieces left are forgotten */
export function pruneScenes369(p: Project): void { const m = (p as P369).scenes369; if (!m) return; for (const k of Object.keys(m)) if (!sceneClips369(p, k).length) delete m[k]; }

// ---- the plan of a scene from words (the text AI writes it; this checks it)
export interface Piece369 { what: string; name: string; x: number; y: number; size: number; z: number; enter: Enter369 }
export interface Plan369 { bg: string; pieces: Piece369[]; cam: Cam369 }
const num = (v: unknown, a: number, b: number, d: number) => { const n = Number(v); return isFinite(n) ? Math.max(a, Math.min(b, n)) : d; };
export function cleanPlan369(r: unknown, max = 8): Plan369 | null {
  const o = (r || {}) as Record<string, unknown>; const bg = String(o.background || o.bg || "").trim().slice(0, 300); const list = Array.isArray(o.pieces) ? o.pieces : [];
  const pieces = list.slice(0, max).map((x, i) => { const v = (x || {}) as Record<string, unknown>; const what = String(v.what || "").trim().slice(0, 240); return { what, name: String(v.name || what).trim().slice(0, 40), x: num(v.x, -0.6, 0.6, 0), y: num(v.y, -0.6, 0.6, 0.1), size: num(v.size, 0.1, 1.6, 0.5), z: num(v.depth ?? v.z, 0, 0.95, 0.8 - i * 0.1), enter: (ENTERS369 as string[]).includes(String(v.enter)) ? (v.enter as Enter369) : (["rise", "drop", "left", "right"] as Enter369[])[i % 4] }; }).filter((x) => x.what);
  return bg && pieces.length ? { bg, pieces, cam: (CAMS369 as string[]).includes(String(o.camera)) ? (o.camera as Cam369) : "push" } : null;
}
/** with no text AI: the words' own list ("a mountain: a train, two trees and a moon") */
export function wordsPlan369(text: string): Plan369 | null {
  const parts = text.replace(/[.\n؛;]+/g, "،").split(/[:،,]| and | with |\s+مع\s+|\s+و(?=\S{3})/).map((s) => s.trim()).filter((s) => s.length > 1); if (!parts.length) return null;
  const bg = parts[0], rest = parts.slice(1, 7); const n = rest.length;
  return { bg, cam: "push", pieces: rest.map((w, i) => ({ what: w, name: w.slice(0, 40), x: n > 1 ? ((i % 2 ? 1 : -1) * (0.12 + 0.07 * i)) : 0, y: 0.12 + 0.03 * i, size: 0.5 + 0.06 * i, z: Math.max(0.08, 0.75 - (0.65 * i) / Math.max(1, n - 1)), enter: (["rise", "drop", "left", "right"] as Enter369[])[i % 4] })) };
}
