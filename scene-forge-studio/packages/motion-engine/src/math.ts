// The curves, springs and matrices of the motion core. Pure functions of their inputs: the same frame always gives the same picture.
import { type Animated, type EaseT, type ExprEnv, readExpr, runExpr, type SpringT } from "@forge/contracts";
export type V2 = readonly [number, number]; export type Mat = readonly [number, number, number, number, number, number];   // a b c d e f (as in canvas: x' = ax + cy + e)
export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v), mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** The frame shown at a moment (never one early because of a rounding of 0.1 + 0.2). */
export const frameAtTime = (seconds: number, fps: number) => Math.floor(seconds * fps + 1e-6);
export const timeAtFrame = (frame: number, fps: number) => frame / fps;

/** cubic-bezier(x1, y1, x2, y2) as in CSS: y for a given x. */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): (x: number) => number {
  const c = (a: number, b: number, t: number) => ((1 - 3 * b + 3 * a) * t + (3 * b - 6 * a)) * t * t + 3 * a * t, d = (a: number, b: number, t: number) => 3 * (1 - 3 * b + 3 * a) * t * t + 2 * (3 * b - 6 * a) * t + 3 * a;
  return (x) => { if (x <= 0) return 0; if (x >= 1) return 1; let t = x;
    for (let i = 0; i < 8; i++) { const e = c(x1, x2, t) - x; if (Math.abs(e) < 1e-9) return c(y1, y2, t); const s = d(x1, x2, t); if (Math.abs(s) < 1e-7) break; t -= e / s; }
    let lo = 0, hi = 1; t = x; for (let i = 0; i < 60; i++) { const e = c(x1, x2, t) - x; if (Math.abs(e) < 1e-10) break; if (e > 0) hi = t; else lo = t; t = (lo + hi) / 2; } return c(y1, y2, t); };
}
/** A damped spring from 0 to 1 at rest length 1, worked out exactly (no step-by-step simulation): t in seconds. */
export function spring(cfg: Partial<SpringT> = {}): (t: number) => number {
  const { mass = 1, stiffness = 120, damping = 14, velocity = 0 } = cfg, w0 = Math.sqrt(stiffness / mass), z = damping / (2 * Math.sqrt(stiffness * mass));
  return (t) => { if (t <= 0) return 0; const x0 = -1, v0 = velocity;
    if (z < 1 - 1e-6) { const wd = w0 * Math.sqrt(1 - z * z), A = x0, B = (v0 + z * w0 * x0) / wd; return 1 + Math.exp(-z * w0 * t) * (A * Math.cos(wd * t) + B * Math.sin(wd * t)); }
    if (z <= 1 + 1e-6) return 1 + Math.exp(-w0 * t) * (x0 + (v0 + w0 * x0) * t);
    const s = Math.sqrt(z * z - 1), r1 = -w0 * (z - s), r2 = -w0 * (z + s), B = (v0 - r1 * x0) / (r2 - r1), A = x0 - B; return 1 + A * Math.exp(r1 * t) + B * Math.exp(r2 * t); };
}
const back = 1.70158, bounce = (x: number): number => { const n = 7.5625, d = 2.75; if (x < 1 / d) return n * x * x; if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75; if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375; return n * (x -= 2.625 / d) * x + 0.984375; };
const EASE: Record<string, (x: number) => number> = { linear: (x) => x, hold: (x) => (x >= 1 ? 1 : 0), easeIn: cubicBezier(0.42, 0, 1, 1), easeOut: cubicBezier(0, 0, 0.58, 1), easeInOut: cubicBezier(0.42, 0, 0.58, 1),
  backIn: (x) => (back + 1) * x ** 3 - back * x * x, backOut: (x) => 1 + (back + 1) * (x - 1) ** 3 + back * (x - 1) ** 2, elasticOut: (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 2 ** (-10 * x) * Math.sin(((x * 10 - 0.75) * 2 * Math.PI) / 3) + 1), bounceOut: bounce,
  expoOut: (x) => (x >= 1 ? 1 : 1 - 2 ** (-10 * x)), expoInOut: (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x < 0.5 ? 2 ** (20 * x - 10) / 2 : (2 - 2 ** (-20 * x + 10)) / 2) };
const made = new Map<string, (x: number) => number>();
export function ease(e: EaseT, x: number): number { if (typeof e === "string") return EASE[e]!(clamp(x)); const k = e.join(); let f = made.get(k); if (!f) { if (made.size > 500) made.clear(); made.set(k, (f = cubicBezier(e[0], e[1], e[2], e[3]))); } return f(clamp(x)); }

// ---- colours: sRGB ↔ linear light
export const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), toSrgb = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
export const hexLinear = (h: string): [number, number, number] => [1, 3, 5].map((i) => toLinear(parseInt(h.slice(i, i + 2), 16) / 255)) as [number, number, number];
const hex2 = (v: number) => Math.round(clamp(toSrgb(clamp(v))) * 255).toString(16).padStart(2, "0");
/** Two values and how far between them; colours are mixed in linear light. */
export function between<T>(a: T, b: T, t: number): T {
  if (typeof a === "number") return mix(a, b as number, t) as T;
  if (typeof a === "string") { if (t <= 0) return a; if (t >= 1) return b; const A = hexLinear(a), B = hexLinear(b as string); return ("#" + A.map((v, i) => hex2(mix(v, B[i]!, t))).join("")) as T; }
  return (a as number[]).map((v, i) => mix(v, (b as number[])[i]!, t)) as T;
}
const coloured = (a: unknown): boolean => typeof a === "string" || (!!a && typeof a === "object" && "keys" in a && typeof (a as { keys: { v: unknown }[] }).keys[0]?.v === "string");
/** What an animated value is at a frame (the frame may be between two: motion blur). */
export function valueAt<T>(a: Animated<T>, f: number, fps: number, env?: Partial<ExprEnv>): T {
  if (typeof a !== "object" || a === null || Array.isArray(a)) return a as T; if ("expr" in a) { const x = a as { expr: string; of: Animated<T> }; if (coloured(x.of)) { /* a colour: how far along its keys */ const k = (x.of as unknown as { keys?: { f: number }[] }).keys; if (!k) return valueAt(x.of, f, fps); const p = clamp(runExpr(x.expr, 0, { t: f / fps, f, fps, ...env })), a0 = k[0]!.f; return valueAt(x.of, a0 + p * (k[k.length - 1]!.f - a0), fps); } return runExpr(x.expr, valueAt(x.of, f, fps), { t: f / fps, f, fps, ...env }); }
  if ("spring" in a) { const s = a as { spring: SpringT; from: T; to: T; at: number }; return between(s.from, s.to, spring(s.spring)((f - s.at) / fps)); }
  const k = (a as { keys: { f: number; v: T; ease: EaseT }[] }).keys, n = k.length; if (f <= k[0]!.f) return k[0]!.v; if (f >= k[n - 1]!.f) return k[n - 1]!.v;
  let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (k[m]!.f <= f) lo = m; else hi = m; } const p = k[lo]!, q = k[hi]!; return between(p.v, q.v, ease(p.ease, (f - p.f) / (q.f - p.f)));
}
export const isAnimated = (a: unknown): a is { keys: unknown[] } | { spring: unknown } | { expr: string; of: unknown } => typeof a === "object" && a !== null && !Array.isArray(a) && ("keys" in a || "spring" in a || "expr" in a);
/** The frame after which a value stays as it is (a formula that goes on by itself: never). */
export function endOf(a: unknown, fps: number): number { if (!isAnimated(a)) return -1e9; if ("expr" in a) { let m = true; try { m = readExpr(a.expr).moves; } catch { /* said when it was read */ } return m ? Infinity : endOf(a.of, fps); } const k = a as unknown as { keys?: { f: number }[]; at?: number }; return k.keys ? k.keys[k.keys.length - 1]!.f : k.at! + fps * 4; }

// ---- 2D matrices
export const ID: Mat = [1, 0, 0, 1, 0, 0];
export const mul = (m: Mat, n: Mat): Mat => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
export const move = (x: number, y: number): Mat => [1, 0, 0, 1, x, y], turn = (deg: number): Mat => { const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r); return [c, s, -s, c, 0, 0]; }, size = (x: number, y: number): Mat => [x, 0, 0, y, 0, 0];
export const apply = (m: Mat, [x, y]: V2): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
export function invert(m: Mat): Mat | null { const d = m[0] * m[3] - m[1] * m[2]; if (Math.abs(d) < 1e-12) return null; return [m[3] / d, -m[1] / d, -m[2] / d, m[0] / d, (m[2] * m[5] - m[3] * m[4]) / d, (m[1] * m[4] - m[0] * m[5]) / d]; }
/** A repeatable random number 0..1 from whole numbers (the shaders use the same one). */
export function hash(...n: number[]): number { let h = 0x9e3779b9; for (const v of n) { h = Math.imul(h ^ (v | 0), 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; } return (h >>> 0) / 4294967296; }
