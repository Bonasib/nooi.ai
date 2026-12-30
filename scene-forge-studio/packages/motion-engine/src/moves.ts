// 3D worlds without three.js: the names of the things, camera moves ready to use, and a world to start from. (The studio's panel
// needs these before anything 3D is loaded.)
import type { Animated, WorldLayer, WorldThingInput } from "@forge/contracts"; import { valueAt } from "./math.ts";
type V3 = [number, number, number]; type Kind = WorldThingInput["kind"];
/** [English, Arabic, group] of everything a world can hold. */
export const THINGS: Record<Kind, readonly [string, string, "screens" | "room" | "desk" | "shapes"]> = { glasses: ["Glasses", "نظارة", "desk"], key: ["Key", "مفتاح", "desk"], pen: ["Pen", "قلم حبر", "desk"], column: ["Column", "عمود", "room"],
  phone: ["Phone", "هاتف", "screens"], laptop: ["Laptop", "حاسوب محمول", "screens"], monitor: ["Monitor", "شاشة", "screens"], panel: ["Floating card", "بطاقة طافية", "screens"],
  desk: ["Desk", "مكتب", "room"], table: ["Round table", "طاولة دائرية", "room"], chair: ["Chair", "كرسي", "room"], divider: ["Curved screen", "فاصل منحنٍ", "room"], board: ["Pin board", "لوحة حائط", "room"], shelf: ["Shelf", "رف", "room"], plant: ["Plant", "نبتة", "room"], cove: ["Studio sweep", "خلفية استديو", "room"], floor: ["Floor", "أرضية", "room"],
  cup: ["Cup", "كوب", "desk"], tumbler: ["Paper cup", "كوب ورقي", "desk"], lamp: ["Desk lamp", "مصباح مكتب", "desk"], headphones: ["Headphones", "سماعات", "desk"], keyboard: ["Keyboard", "لوحة مفاتيح", "desk"], mouse: ["Mouse", "فأرة", "desk"], books: ["Books", "كتب", "desk"], pencils: ["Pencil cup", "كوب أقلام", "desk"], clock: ["Clock", "ساعة", "desk"], speaker: ["Speaker", "مكبر صوت", "desk"], notes: ["Sticky notes", "أوراق ملاحظات", "desk"],
  box: ["Box", "صندوق", "shapes"], sphere: ["Ball", "كرة", "shapes"], cylinder: ["Cylinder", "أسطوانة", "shapes"], ring: ["Ring", "حلقة", "shapes"], icon: ["Raised icon", "أيقونة بارزة", "shapes"], wave: ["nooi mark", "شعار نوي", "shapes"], group: ["Group", "مجموعة", "shapes"], model: ["Your 3D file", "ملفك ثلاثي الأبعاد", "shapes"],
};
export const CAMERA_MOVES = { push: ["Push in", "اقتراب"], pull: ["Pull back", "ابتعاد"], orbit: ["Orbit", "دوران"], crane: ["Crane down", "رافعة"], slide: ["Slide past", "مرور جانبي"], fly: ["Fly in", "تحليق للداخل"], drift: ["Gentle drift", "انسياب هادئ"], focus: ["Find focus", "التقاط التركيز"] } as const;
export type CameraMove = keyof typeof CAMERA_MOVES;
const r3 = (x: number) => Math.round(x * 1000) / 1000, smooth = (u: number) => u * u * u * (u * (u * 6 - 15) + 10);
/** The camera moving between two frames of the layer; where it stands at `frame` is what the move is made round. Nothing else of it changes. */
export function moveCamera(l: WorldLayer, move: CameraMove, a: { from: number; to: number; frame: number; fps: number }): WorldLayer["camera"] {
  const c = l.camera, at = <X,>(v: Animated<X>) => valueAt(v, a.frame, a.fps), p = at(c.position as Animated<V3>), t = at(c.target as Animated<V3>), from = Math.round(a.from), to = Math.max(from + 2, Math.round(a.to)), d: V3 = [p[0] - t[0], p[1] - t[1], p[2] - t[2]], far = Math.hypot(...d), flat = Math.atan2(d[0], d[2]), ring = Math.hypot(d[0], d[2]);
  const path = (n: number, f: (u: number) => V3) => ({ keys: [...new Set(Array.from({ length: n + 1 }, (_, i) => Math.round(from + ((to - from) * i) / n)))].map((k) => ({ f: k, v: f((k - from) / (to - from)).map(r3) as V3, ease: "linear" as const })) }), go = (x: V3, y: V3, ease: "easeInOut" | [number, number, number, number] = [0.5, 0, 0.12, 1]) => ({ keys: [{ f: from, v: x.map(r3) as V3, ease }, { f: to, v: y.map(r3) as V3, ease: "linear" as const }] }), off = (k: number, up = 0): V3 => [t[0] + d[0] * k, t[1] + d[1] * k + up, t[2] + d[2] * k], held = { ...c, position: p, target: t };
  const turn = (q: number, k = 1, up = 0): V3 => [t[0] + Math.sin(flat + q) * ring * k, p[1] + up, t[2] + Math.cos(flat + q) * ring * k];
  switch (move) {
    case "push": return { ...held, position: go(off(1.55), p) };
    case "pull": return { ...held, position: go(off(0.55), p) };
    case "orbit": return { ...held, position: path(28, (u) => turn((smooth(u) - 0.5) * 1.5)) };
    case "crane": return { ...held, position: go([p[0], p[1] + far * 0.75, p[2] + far * 0.12], p) };
    case "slide": { const s = far * 0.42, x = Math.cos(flat) * s, z = -Math.sin(flat) * s; return { ...held, position: go([p[0] - x, p[1], p[2] - z], [p[0] + x, p[1], p[2] + z], "easeInOut"), target: go([t[0] - x * 0.45, t[1], t[2] - z * 0.45], [t[0] + x * 0.45, t[1], t[2] + z * 0.45], "easeInOut") }; }
    case "fly": return { ...held, position: path(28, (u) => { const s = 1 - smooth(u); return turn(-s * 1.1, 1 + s * 2.2, s * far * 1.15); }) };
    case "drift": return { ...held, position: path(24, (u) => turn(Math.sin(u * Math.PI * 2) * 0.09, 1 - 0.06 * u, Math.sin(u * Math.PI * 2 + 1.2) * far * 0.02)) };
    case "focus": return { ...c, blur: Math.max(0.45, typeof c.blur === "number" ? c.blur : 0.45), focus: { keys: [{ f: from, v: r3(Math.max(0.05, far * 0.25)), ease: "easeInOut" as const }, { f: Math.min(to, from + Math.round(a.fps * 1.2)), v: r3(far), ease: "linear" as const }] } };
  }
}
/** Turns the camera round what it looks at by degrees, and goes nearer or further by a factor. */
export function orbitBy(p: V3, t: V3, az: number, el: number, k = 1): V3 { const d = [p[0] - t[0], p[1] - t[1], p[2] - t[2]] as const, r = Math.max(0.05, Math.hypot(...d)) * k, a = Math.atan2(d[0], d[2]) + (az * Math.PI) / 180, e = Math.max(-1.45, Math.min(1.45, Math.asin(d[1] / Math.max(0.05, Math.hypot(...d))) + (el * Math.PI) / 180)); return [r3(t[0] + Math.sin(a) * Math.cos(e) * r), r3(t[1] + Math.sin(e) * r), r3(t[2] + Math.cos(a) * Math.cos(e) * r)]; }
/** How large a thing is put into a world, and at what height, so that it can be seen beside the rest. */
export const STAND: Partial<Record<Kind, { scale?: number; y?: number }>> = { phone: { scale: 4, y: 3.6 }, laptop: { scale: 2 }, monitor: { scale: 1 }, panel: { scale: 1.4, y: 3 }, cup: { scale: 2 }, tumbler: { scale: 2 }, clock: { scale: 1.5, y: 3 }, notes: { y: 3 }, books: { scale: 1.2 }, headphones: { scale: 1.6 }, pencils: { scale: 1.6 }, box: { scale: 2, y: 1 }, sphere: { scale: 1.2, y: 1.2 }, ring: { scale: 1.5, y: 1.6 }, icon: { scale: 2, y: 2 }, wave: { scale: 1, y: 2.6 }, model: { scale: 5 } };
export const worldStart = (tall: boolean): { light: "studio"; background: string; fog: number; camera: object; things: WorldThingInput[] } => ({ light: "studio", background: "#e6eadf", fog: 34, camera: { position: tall ? [5, 6.5, 26] : [5, 5.6, 17], target: [0, 3.2, 0], fov: 30, blur: 0.15 }, things: [{ id: "ground", kind: "floor", size: [500, 0.3, 500], color: "#e6eadf" }, { id: "phone", kind: "phone", position: [0, 3.6, 0], rotation: [-4, -18, 2], scale: 4 }, { id: "ball", kind: "sphere", position: [-3.1, 0.9, -1.4], scale: 0.9, color: "#d9f43b", finish: "gloss" }] });
