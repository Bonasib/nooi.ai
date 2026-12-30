// What is on screen at a frame: every layer that shows, its matrix, its own time, its mask and its effects with their values at that
// moment. No drawing here — the same list is drawn by the browser's preview and by the final export.
import type { Animated, BlendMode, Composition, Effect, Layer, TimelineGraph, WorldLayer, WorldThing } from "@forge/contracts";
import { comingAt, type Uncover } from "./appear.ts"; import { apply, ID, isAnimated, type Mat, move, mul, size, turn, valueAt } from "./math.ts";
type Flat<T> = T extends { type: string } ? { [K in keyof T]: T[K] extends Animated<infer _V> | infer _ ? unknown : T[K] } : never;
export type FlatEffect = { type: Effect["type"]; id: string } & Record<string, unknown>;
export interface Draw { layer: Layer; frame: number; matrix: Mat; opacity: number; blend: BlendMode; effects: FlatEffect[]; mask: { draw: Draw; mode: "alpha" | "luma"; inverted: boolean } | null; source: number | null; sub: number; seconds: number; /** leaned in depth: degrees, and how far the eye is */ tilt: Tilt | null; /** coming or going: what is uncovered of it, how much of its lines is drawn */ uncover: Uncover[] | null; mix: NonNullable<ReturnType<typeof comingAt>>["mix"]; drawn: number; /** an echo of where it was */ ghost?: boolean }
export type Tilt = { x: number; y: number; d: number };
/** A point of a layer (from its anchor) after leaning in depth, and how much farther it is than the anchor (1 = as far). */
export function lean(t: Tilt | null, x: number, y: number): [number, number, number] { if (!t) return [x, y, 1]; const a = (t.x * Math.PI) / 180, b = (t.y * Math.PI) / 180, z = -y * Math.sin(a), X = x * Math.cos(b) + z * Math.sin(b), Z = z * Math.cos(b) - x * Math.sin(b), w = (t.d + Z) / t.d; return [X / w, (y * Math.cos(a)) / w, w]; }
export type { Flat };
export const compOf = (t: TimelineGraph, id: string): Composition => { const c = t.comps.find((x) => x.id === id); if (!c) throw new Error("no composition called " + id); return c; };

/** A layer's own frame → the frame of what it plays (a video, numbered pictures, another composition). */
export function sourceFrame(l: Layer, local: number, fps: number, of: { fps: number; frames: number }): number {
  if (!("speed" in l)) return 0; let f: number;
  if (l.freezeFrame !== undefined) f = l.freezeFrame; else if (l.timeRemap !== undefined) f = valueAt(l.timeRemap, local, fps); else f = (local / fps) * l.speed * of.fps;
  f = Math.floor(f + 1e-6); if (l.loop && l.freezeFrame === undefined && of.frames > 0) f = ((f % of.frames) + of.frames) % of.frames; return Math.max(0, Math.min(of.frames - 1, f));
}
/** What the screen of a thing in a world shows at the layer's own frame: a whole frame of its composition, and the part of one after it (motion blur). */
export function screenAt(t: TimelineGraph, q: WorldThing, frame: number, sub: number, fps: number): { frame: number; sub: number } | null { const s = q.screen; if (!s) return null; const c = compOf(t, s.comp), whole = Math.round(frame - sub), f = s.freezeFrame ?? ((whole - s.at) / fps) * s.speed * c.fps, n = c.durationFrames; let i = Math.floor(f + 1e-6); if (s.loop && s.freezeFrame === undefined) i = ((i % n) + n) % n; const held = s.freezeFrame !== undefined || (!s.loop && (i < 0 || i >= n)); return { frame: Math.max(0, Math.min(n - 1, i)), sub: held ? 0 : (sub / fps) * s.speed * c.fps }; }
/** Where a point of a world is in its picture (parts of it, y down) and how far away; null behind the camera. */
export function seen(l: WorldLayer, frame: number, fps: number, aspect: number, p: readonly [number, number, number]): [number, number, number] | null { const v = <T,>(a: Animated<T>) => valueAt(a, frame, fps), c = l.camera, o = v(c.position as Animated<[number, number, number]>), g = v(c.target as Animated<[number, number, number]>); let f = [g[0] - o[0], g[1] - o[1], g[2] - o[2]]; const n = Math.hypot(...f) || 1; f = f.map((x) => x / n); let r = [-f[2]!, 0, f[0]!]; const m = Math.hypot(...r) || 1; r = r.map((x) => x / m); const u = [r[1]! * f[2]! - r[2]! * f[1]!, r[2]! * f[0]! - r[0]! * f[2]!, r[0]! * f[1]! - r[1]! * f[0]!], d = [p[0] - o[0], p[1] - o[1], p[2] - o[2]], dot = (a: number[]) => a[0]! * d[0]! + a[1]! * d[1]! + a[2]! * d[2]!, z = dot(f); if (z < 0.02) return null; const k = 1 / (Math.tan((v(c.fov as Animated<number>) * Math.PI) / 360) * z); return [0.5 + (dot(r) * k) / aspect / 2, 0.5 - (dot(u) * k) / 2, z]; }
/** Where a thing's middle is in its world at a frame (what it hangs on taken with its turn and size). */
export function whereIs(l: WorldLayer, id: string, frame: number, fps: number): [number, number, number] { const v = <T,>(a: Animated<T>) => valueAt(a, frame, fps); let q = l.things.find((x) => x.id === id), p = q ? ([...v(q.position as Animated<[number, number, number]>)] as [number, number, number]) : ([0, 0, 0] as [number, number, number]); while (q?.parent) { q = l.things.find((x) => x.id === q!.parent); if (!q) break; const s = v(q.scale as Animated<number>), [a, b, c] = (v(q.rotation as Animated<[number, number, number]>) as [number, number, number]).map((x) => (x * Math.PI) / 180) as [number, number, number], o = v(q.position as Animated<[number, number, number]>); let [x, y, z] = p.map((w) => w * s) as [number, number, number]; [x, y] = [x * Math.cos(c) - y * Math.sin(c), x * Math.sin(c) + y * Math.cos(c)]; [x, z] = [x * Math.cos(b) + z * Math.sin(b), z * Math.cos(b) - x * Math.sin(b)]; [y, z] = [y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)]; p = [x + o[0], y + o[1], z + o[2]]; } return p; }
const flatten = (e: Effect, f: number, fps: number): FlatEffect => { const o: Record<string, unknown> = {}; for (const [k, v] of Object.entries(e)) o[k] = isAnimated(v) ? valueAt(v as Animated<number>, f, fps) : v; return o as FlatEffect; };

/** The matrix of a layer's place in its composition, without its own size (its anchor is at 0,0 of it). `f` is the layer's own frame. */
function place(l: Layer, comp: Composition, frameOf: (x: Layer) => number, opacity: { v: number }): Mat {
  const f = frameOf(l), t = l.transform, v = <T>(a: Animated<T>) => valueAt(a, f, comp.fps), p = v(t.position as Animated<[number, number]>), s = v(t.scale as Animated<[number, number]>);
  const W = comp.width, H = comp.height, C = comingAt(l, f, comp.fps, W, H); let own = move(p[0] * W, p[1] * H); if (C) own = mul(mul(C.over, own), C.own);
  // pulled long the way it goes, thinner across: the faster, the longer
  const pull = t.stretch === undefined ? 0 : v(t.stretch as Animated<number>); if (pull > 0) { const at = (g: number): [number, number] => { const q = valueAt(t.position as Animated<[number, number]>, g, comp.fps), c = comingAt(l, g, comp.fps, W, H); return c ? apply(c.over, [q[0] * W, q[1] * H]) : [q[0] * W, q[1] * H]; }, h = 0.5, a = at(f - h), b = at(f + h), dx = (b[0] - a[0]) / (2 * h), dy = (b[1] - a[1]) / (2 * h), go = Math.hypot(dx, dy); if (go > 0.01) { const k = 1 + (pull * 1.6 * go) / (go + Math.min(W, H) * 0.06), deg = (Math.atan2(dy, dx) * 180) / Math.PI; own = mul(own, mul(mul(turn(deg), size(k, 1 / Math.sqrt(k))), turn(-deg))); } }
  own = mul(own, turn(v(t.rotation))); if (t.skew !== undefined) { const k = v(t.skew as Animated<[number, number]>); own = mul(own, [1, Math.tan((Math.max(-85, Math.min(85, k[1])) * Math.PI) / 180), Math.tan((-Math.max(-85, Math.min(85, k[0])) * Math.PI) / 180), 1, 0, 0]); } if (t.squash !== undefined) { const k = 1 + Math.max(-0.95, v(t.squash as Animated<number>)); own = mul(own, size(1 / Math.sqrt(k), k)); } own = mul(own, size(s[0], s[1])); let m = own, up = l.parent, i = 0;
  // a parent takes its children with it: a parent at the middle of the picture, unturned, at scale 1, changes nothing
  while (up && i++ < 500) { const q = comp.layers.find((x) => x.id === up); if (!q) break; const g = frameOf(q), w = <T>(a: Animated<T>) => valueAt(a, g, comp.fps), pp = w(q.transform.position as Animated<[number, number]>), ps = w(q.transform.scale as Animated<[number, number]>);
    m = mul(mul(mul(mul(move(pp[0] * comp.width, pp[1] * comp.height), turn(w(q.transform.rotation))), size(ps[0], ps[1])), move(-comp.width / 2, -comp.height / 2)), m); up = q.parent; }
  opacity.v = Math.max(0, Math.min(1, v(t.opacity))); return m;
}
/**
 * The layers to draw at `frame` (a whole number), bottom first. `sub` is a part of a frame for motion blur: what moves is taken at
 * frame + sub, but what is on screen and which picture of a video plays stay those of the whole frame.
 */
export function evaluate(t: TimelineGraph, compId: string, frame: number, sub = 0): Draw[] {
  const comp = compOf(t, compId), masks = new Set(comp.layers.filter((l) => l.enabled && l.mask).map((l) => l.mask!.layer));
  const one = (l: Layer, ago = 0): Draw => { const s = (l.motionBlur ? sub : 0) - ago, at = (x: Layer) => frame - x.start + (x.motionBlur ? sub : 0) - ago, o = { v: 1 }, matrix = place(l, comp, at, o), local = frame - l.start, C = comingAt(l, local + s, comp.fps, comp.width, comp.height);
    let source: number | null = null, inner = 0; if ("speed" in l) { const of = l.type === "precomp" ? (() => { const c = compOf(t, l.comp); return { fps: c.fps, frames: c.durationFrames }; })() : (() => { const a = t.assets.find((x) => x.id === l.asset) as { fps: number; frames: number }; return a; })();
      source = sourceFrame(l, local, comp.fps, of); if (l.type === "precomp" && s && l.freezeFrame === undefined) { const step = l.timeRemap !== undefined ? valueAt(l.timeRemap, local + s, comp.fps) - valueAt(l.timeRemap, local, comp.fps) : (s / comp.fps) * l.speed * of.fps; inner = step; } }
    const ti = l.transform.tilt === undefined ? null : valueAt(l.transform.tilt as Animated<[number, number]>, local + s, comp.fps), lx = (ti?.[0] ?? 0) + (C?.tilt[0] ?? 0), ly = (ti?.[1] ?? 0) + (C?.tilt[1] ?? 0), tilt = lx || ly ? { x: lx, y: ly, d: l.transform.distance ?? 2200 } : null;
    const m = l.mask && comp.layers.find((x) => x.id === l.mask!.layer);
    const effects = l.effects.filter((e) => e.enabled).map((e) => flatten(e, local + s, comp.fps)); if (C) { if (C.blur > 0.1) effects.push({ type: "blur", id: "~blur", radius: C.blur }); if (C.smear[0] > 0.5) effects.push({ type: "directionalBlur", id: "~smear", distance: C.smear[0], angle: C.smear[1] }); if (C.glitch > 0.01) effects.push({ type: "glitch", id: "~glitch", amount: C.glitch, blocks: 18, fps: 15, seed: 7 }); }
    return { layer: l, frame: local + s, matrix, opacity: o.v * (C ? C.opacity : 1), uncover: C?.uncover.length ? C.uncover : null, mix: C?.mix ?? null, drawn: C ? C.drawn : 1, blend: l.blendMode, effects, mask: m ? { draw: one(m), mode: l.mask!.mode, inverted: l.mask!.inverted } : null, source, sub: inner, seconds: (frame + (l.motionBlur ? sub : 0)) / comp.fps, tilt }; };
  return comp.layers.filter((l) => l.enabled && !masks.has(l.id) && l.type !== "null" && frame >= l.inFrame && frame < l.outFrame).flatMap((l) => { const me = one(l), e = l.trail; if (!e) return [me]; const back: Draw[] = []; for (let k = e.count; k > 0; k--) { const ago = k * e.gap; if (frame - ago < l.inFrame) continue; const g = one(l, ago), z = e.scale ** k; back.push({ ...g, matrix: mul(g.matrix, size(z, z)), opacity: g.opacity * e.fade ** k, ghost: true }); } return [...back, me]; }).filter((d) => d.opacity > 0);
}
/** How fast a layer moves at a frame: pixels a second (and degrees, and scale), from its curve. */
export function velocityAt(t: TimelineGraph, compId: string, layerId: string, frame: number): { x: number; y: number; speed: number; rotation: number; scale: number } {
  const comp = compOf(t, compId), l = comp.layers.find((x) => x.id === layerId); if (!l) throw new Error("no layer called " + layerId); const h = 0.01, o = { v: 1 };
  const at = (f: number) => place(l, comp, (x) => f - x.start, o), a = at(frame - h), b = at(frame + h), k = comp.fps / (2 * h), x = (b[4] - a[4]) * k, y = (b[5] - a[5]) * k, ang = (m: Mat) => (Math.atan2(m[1], m[0]) * 180) / Math.PI, len = (m: Mat) => Math.hypot(m[0], m[1]);
  let r = ang(b) - ang(a); r -= Math.round(r / 360) * 360; return { x, y, speed: Math.hypot(x, y), rotation: r * k, scale: (len(b) - len(a)) * k };
}
/** Which frames of which files the frames from…to need (the export reads only those). */
export function neededFrames(t: TimelineGraph, compId: string, from: number, to: number): Map<string, Set<number>> {
  const out = new Map<string, Set<number>>(), add = (a: string, f: number) => { let s = out.get(a); if (!s) out.set(a, (s = new Set())); s.add(f); }, seen = new Set<string>();
  const walk = (c: string, f: number) => { const k = c + "@" + f; if (seen.has(k)) return; seen.add(k); const see = (d: Draw) => { if (d.mask) see(d.mask.draw); const l = d.layer; if (l.type === "precomp") walk(l.comp, d.source!); else if (l.type === "world") { for (const q of l.things) if (q.enabled !== false) { const x = screenAt(t, q, d.frame, 0, compOf(t, c).fps); if (x) walk(q.screen!.comp, x.frame); if (q.asset) add(q.asset, 0); } } else if ("asset" in l) add(l.asset, d.source ?? 0); }; for (const d of evaluate(t, c, f)) see(d); };
  for (let f = from; f < to; f++) walk(compId, f); for (const c of t.comps) for (const l of c.layers) for (const e of l.effects) if (e.type === "lut") add(e.asset, 0); return out;
}
/** Two corners of a layer drawn at w×h, for the editor's box. */
export const corners = (m: Mat, anchor: readonly [number, number], w: number, h: number, tilt: Tilt | null = null): [number, number][] => ([[0, 0], [w, 0], [w, h], [0, h]] as const).map(([x, y]) => { const q = lean(tilt, x - anchor[0] * w, y - anchor[1] * h); return apply(m, [q[0], q[1]]); });
export { ID };
