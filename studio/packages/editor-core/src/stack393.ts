// (v393) The rest of the editing plan, as pure sums (tested without a browser): each effect's own settings and the order effects are
// applied in, where a transition sits on its cut and the footage it needs, two recordings lined up by their sound, a motion brush
// for a still picture, a reference video read into cuts and camera moves, and a match cut.
import { EFFECTS } from "./catalog";
import type { Clip, Effect, MediaClip, Project, Transition } from "./schema";
import { clipEnd, findClip } from "./timeline";

// ---- effect settings beside the amount
export interface FxParam { k: string; en: string; ar: string; min: number; max: number; def: number; step?: number; unit?: string }
const deg = (def = 0): FxParam => ({ k: "angle", en: "Direction", ar: "الاتجاه", min: -180, max: 180, def, step: 1, unit: "°" });
export const EFFECT_PARAMS: Record<string, FxParam[]> = {
  glow: [{ k: "threshold", en: "Starts at brightness", ar: "يبدأ من سطوع", min: 0, max: 0.95, def: 0.55 }],
  grain: [{ k: "seed", en: "Pattern", ar: "النمط", min: 0, max: 99, def: 0, step: 1 }, { k: "size", en: "Grain size", ar: "حجم الحبيبات", min: 1, max: 6, def: 1, step: 0.5 }],
  vignette: [{ k: "radius", en: "Clear middle", ar: "الوسط الصافي", min: 0.05, max: 0.6, def: 0.35 }],
  rgbSplit: [deg()],
  dirBlur: [deg(0)],
  displace: [{ k: "size", en: "Wave size", ar: "حجم الموجة", min: 0, max: 1, def: 0.5 }, { k: "speed", en: "Movement", ar: "الحركة", min: 0, max: 2, def: 0.4 }],
  flashFx: [{ k: "rate", en: "Flashes a second (0 = steady)", ar: "ومضات في الثانية (0 = ثابت)", min: 0, max: 3, def: 1, step: 0.5 }],
};
export const fxParam = (e: Effect, k: string): number => { const d = EFFECT_PARAMS[e.type]?.find((x) => x.k === k); const v = e.params[k]; return typeof v === "number" && isFinite(v) ? v : d ? d.def : 0; };
/** the settings the shader reads for one pass (the same numbers in the preview and in every export) */
export function fxUniforms(list: Effect[]): { q: [number, number, number, number]; q2: [number, number, number, number] } {
  const of = (t: string) => list.find((e) => e.type === t && e.enabled), v = (t: string, k: string) => { const e = of(t); return e ? fxParam(e, k) : EFFECT_PARAMS[t].find((x) => x.k === k)!.def; }, r = Math.PI / 180;
  return { q: [v("dirBlur", "angle") * r, v("glow", "threshold"), v("grain", "seed"), v("grain", "size")], q2: [v("rgbSplit", "angle") * r, v("vignette", "radius"), of("flashFx") ? v("flashFx", "rate") : 0, v("displace", "size") + 10 * Math.round(v("displace", "speed") * 100)] };
}
/** an effect back to how it is when first added (its place in the list, and a blurred part's box, stay) */
export function resetFx(e: Effect, amount: number): Effect { const keep: Effect["params"] = {}; for (const k of ["x", "y", "w", "h"]) if (k in e.params) keep[k] = e.params[k]; return { ...e, enabled: true, params: { ...keep, amount } }; }
/** one effect up (−1) or down (+1); from then on this clip's effects are applied one after another in the list's order */
export function moveFx(c: MediaClip, id: string, by: -1 | 1): boolean {
  const vis = c.effects.filter((e) => e.type !== "key"), i = vis.findIndex((e) => e.id === id), j = i + by; if (i < 0 || j < 0 || j >= vis.length) return false;
  [vis[i], vis[j]] = [vis[j], vis[i]]; c.effects = [...c.effects.filter((e) => e.type === "key"), ...vis]; c.fxOrder = true; return true;
}
const live = (e: Effect) => e.enabled && +(e.params.amount ?? 0.5) > 0;
/** effects measured on the clip's own picture (a box on it, its corners, its shadow, its halves): always in the first pass, whatever the order */
export const ON_PICTURE = new Set(["blurBox", "pixelBox", "roundPic", "dropShadow", "glowEdge", "goldFrame", "mirror", "mirrorV"]);
/** the passes a clip's effects are drawn in. One pass (as always) unless the clip has an order of its own, or a motion brush under
 *  effects that read the picture around each point; the colour key belongs to the first pass */
export function fxPasses(c: MediaClip, effects: Effect[]): Effect[][] {
  const on = effects.filter((e) => e.type !== "key" && live(e)), keys = effects.filter((e) => e.type === "key");
  if (on.length === 0 || (!c.fxOrder && !(c.brush && brushOn(c.brush)))) return [effects];
  const own = on.filter((e) => ON_PICTURE.has(e.type)), free = on.filter((e) => !ON_PICTURE.has(e.type)), head = [...keys, ...own], rest = c.fxOrder ? free.map((e) => [e]) : free.length ? [free] : [];
  if (c.brush && brushOn(c.brush) || !rest.length) return [head, ...rest]; return [[...head, ...rest[0]], ...rest.slice(1)];
}
/** saved effect presets: only known effects and plain numbers come in (a preset may come from an older version or by hand) */
export interface FxPreset { name: string; order: boolean; list: { type: string; params: Record<string, number> }[] }
export function toPreset(name: string, c: MediaClip): FxPreset { return { name: name.trim().slice(0, 40) || "Effects", order: !!c.fxOrder, list: c.effects.filter((e) => e.type !== "key").map((e) => ({ type: e.type, params: Object.fromEntries(Object.entries(e.params).filter(([, v]) => typeof v === "number")) as Record<string, number> })) }; }
export function cleanPreset(x: unknown): FxPreset | null {
  const o = x as FxPreset; if (!o || typeof o !== "object" || !Array.isArray(o.list)) return null; const known = new Set(EFFECTS.map((e) => e.id));
  const list = o.list.filter((e) => e && known.has(e.type)).slice(0, 20).map((e) => ({ type: e.type, params: Object.fromEntries(Object.entries(e.params || {}).filter(([k, v]) => /^\w{1,12}$/.test(k) && typeof v === "number" && isFinite(v))) as Record<string, number> }));
  return list.length ? { name: String(o.name || "").slice(0, 40) || "Effects", order: !!o.order, list } : null;
}

// ---- transitions: where they sit on the cut, and the footage they need
export type TransAlign = "center" | "start" | "end";
/** the seconds a transition covers: around the cut (as always), all after it ("start"), or all before it ("end") */
export function transWindow(tr: Pick<Transition, "dur" | "align">, cut: number): [number, number] {
  return tr.align === "start" ? [cut, cut + tr.dur] : tr.align === "end" ? [cut - tr.dur, cut] : [cut - tr.dur / 2, cut + tr.dur / 2];
}
const spareAfter = (p: Project, c: Clip): number => {   // timeline seconds of the file left after the clip's last frame
  if (c.type !== "media" || c.freeze != null) return Infinity; const a = p.assets[c.asset]; if (!a || a.kind === "image" || !a.duration) return Infinity;
  return Math.max(0, (c.reverse ? c.in : a.duration - (c.in + c.dur * c.speed)) / c.speed);
};
/** how long the first clip stands still on its last frame because its file has no more (0 = it keeps moving) */
export function transHeld(p: Project, tr: Transition): number {
  const a = findClip(p, tr.a)?.clip, b = findClip(p, tr.b)?.clip; if (!a || !b) return 0; const [, w1] = transWindow(tr, b.start);
  const miss = Math.max(0, w1 - clipEnd(a)) - spareAfter(p, a); return miss > 1 / Math.max(1, p.fps) - 1e-6 ? Math.round(miss * 1000) / 1000 : 0;
}

// ---- two recordings lined up by their sound
function envelope(x: Float32Array, rate: number, hz: number): Float32Array {
  const step = rate / hz, n = Math.floor(x.length / step), e = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; const a = Math.floor(i * step), b = Math.min(x.length, Math.floor((i + 1) * step)); for (let k = a; k < b; k++) s += x[k] * x[k]; e[i] = Math.log(1e-7 + s / Math.max(1, b - a)); }
  const f = new Float32Array(n); for (let i = 1; i < n; i++) f[i] = Math.max(0, e[i] - e[i - 1]);   // onsets: level and room differ between microphones, attacks don't
  let m = 0; for (const v of f) m += v; m /= Math.max(1, n); for (let i = 0; i < n; i++) f[i] -= m; return f;
}
/** normalised correlation of a[i + lag] with b[i], over what overlaps */
function corr(a: Float32Array, b: Float32Array, lag: number, minN: number): number {
  const i0 = Math.max(0, -lag), i1 = Math.min(b.length, a.length - lag); if (i1 - i0 < minN) return -1;
  let ab = 0, aa = 0, bb = 0; for (let i = i0; i < i1; i++) { const u = a[i + lag], v = b[i]; ab += u * v; aa += u * u; bb += v * v; } return aa > 0 && bb > 0 ? ab / Math.sqrt(aa * bb) : 0;
}
export interface SoundMatch { offset: number; samples: number; rate: number; confidence: number }
/** where recording b begins inside recording a: `offset` seconds (negative = b began first), exact to the sample. The confidence says
 *  how much better this place fits than any other (under 0.35: don't trust it) */
export function alignSound(a: Float32Array, b: Float32Array, rate: number): SoundMatch | null {
  if (a.length < rate || b.length < rate) return null;
  const lo = 20, ea = envelope(a, rate, lo), eb = envelope(b, rate, lo), minN = Math.min(lo * 2, Math.floor(Math.min(ea.length, eb.length) * 0.5));
  let best = 0, bs = -2, second = -2; const all: number[] = []; const from = -eb.length + minN, to = ea.length - minN;
  for (let l = from; l <= to; l++) { const s = corr(ea, eb, l, minN) * Math.sqrt(Math.min(1, (Math.min(eb.length, ea.length - l) - Math.max(0, -l)) / (lo * 8))); all.push(s); if (s > bs) { bs = s; best = l; } }
  all.forEach((s, i) => { if (Math.abs(i + from - best) > lo * 0.4 && s > second) second = s; });
  const hi = 200, fa = envelope(a, rate, hi), fb = envelope(b, rate, hi); let b2 = best * (hi / lo), s2 = -2;
  for (let l = Math.round((best - 1.5) * (hi / lo)); l <= (best + 1.5) * (hi / lo); l++) { const s = corr(fa, fb, l, hi); if (s > s2) { s2 = s; b2 = l; } }
  // to the sample: the waves themselves, over the loudest second and a half both have
  const c0 = Math.round((b2 / hi) * rate), W = Math.min(Math.round(rate * 1.5), b.length), step = Math.max(1, Math.floor(W / 8)); let at = 0, pw = -1;
  for (let i = 0; i + W <= b.length; i += step) { if (i + c0 < rate * 0.01 || i + c0 + W + rate * 0.01 > a.length) continue; let s = 0; for (let k = i; k < i + W; k += 16) s += b[k] * b[k]; if (s > pw) { pw = s; at = i; } }
  let lag = c0, sm = -2; const R = Math.ceil(rate * 0.008), skip = Math.max(1, Math.round(rate / 8000));
  if (pw > 0) for (const [d, sk, r] of [[skip, skip, R], [1, 1, skip * 2]]) { const mid = lag; sm = -2; for (let l = mid - r; l <= mid + r; l += d) { let ab = 0, aa = 0, bb = 0; for (let k = at; k < at + W; k += sk) { const u = a[k + l] || 0, v = b[k]; ab += u * v; aa += u * u; bb += v * v; } const s = aa && bb ? ab / Math.sqrt(aa * bb) : -1; if (s > sm) { sm = s; lag = l; } } }
  if (sm < 0.2) lag = c0;   // two microphones too different to compare wave by wave: the onsets' place (5 ms) stays
  const confidence = Math.max(0, Math.min(1, bs * 0.6 + Math.max(0, bs - Math.max(0, second)) * 1.4)); return { offset: lag / rate, samples: lag, rate, confidence: Math.round(confidence * 100) / 100 };
}

// ---- the motion brush: parts of a still picture that flow, for ever, without a seam
export interface BrushStroke { kind: "move" | "hold"; pts: [number, number][]; r: number }
/** strokes and pins in the picture's own places (0–1 from the top-left; r = share of its width); loop = seconds until it repeats */
export interface MotionBrush { on: boolean; strokes: BrushStroke[]; pins: [number, number][]; amount: number; loop: number }
export const BRUSH0 = (): MotionBrush => ({ on: true, strokes: [], pins: [], amount: 0.5, loop: 3 });
export const brushOn = (b?: MotionBrush | null): b is MotionBrush => !!b && b.on && b.amount > 0 && b.strokes.some((s) => s.kind === "move" && s.pts.length > 1);
/** the direction every place moves in, as a small picture (N × N, RG = direction, 128 = still): a "move" stroke pulls along the way it
 *  was drawn, "hold" strokes and pins keep their place still with a soft edge */
export function flowMap(b: MotionBrush, aspect: number, N = 96): Uint8Array {
  const vx = new Float32Array(N * N), vy = new Float32Array(N * N), out = new Uint8Array(N * N * 4), ay = 1 / Math.max(0.1, aspect);   // heights in shares of the width
  const seg = (px: number, py: number, s: BrushStroke) => { let d = 1e9, tx = 0, ty = 0; const q = s.pts;
    if (q.length === 1) return { d: Math.hypot(px - q[0][0], py - q[0][1] * ay), tx, ty };
    for (let i = 1; i < q.length; i++) { const ax = q[i - 1][0], a2 = q[i - 1][1] * ay, dx = q[i][0] - ax, dy = q[i][1] * ay - a2, L = dx * dx + dy * dy; if (L < 1e-9) continue; const k = Math.max(0, Math.min(1, ((px - ax) * dx + (py - a2) * dy) / L)), h = Math.hypot(px - ax - dx * k, py - a2 - dy * k); if (h < d) { d = h; const n = Math.sqrt(L); tx = dx / n; ty = dy / n; } } return { d, tx, ty }; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const px = (x + 0.5) / N, py = ((y + 0.5) / N) * ay; let sx = 0, sy = 0, w = 0, top = 0, hold = 1;
    for (const s of b.strokes) { const r = Math.max(0.005, s.r), g = seg(px, py, s); if (s.kind === "hold") { hold = Math.min(hold, Math.max(0, Math.min(1, (g.d - r) / (r * 0.6)))); continue; }
      const k = Math.max(0, 1 - Math.max(0, g.d - r * 0.6) / (r * 0.6)), f = k * k * (3 - 2 * k); sx += g.tx * f; sy += g.ty * f; w += f; top = Math.max(top, f); }
    for (const p of b.pins) hold = Math.min(hold, Math.max(0, Math.min(1, (Math.hypot(px - p[0], py - p[1] * ay) - 0.02) / 0.06)));
    if (w > 0) { const e = Math.min(px, 1 - px, py, ay - py), edge = Math.max(0, Math.min(1, e / 0.03)); vx[y * N + x] = (sx / w) * top * hold * edge; vy[y * N + x] = (sy / w) * top * hold * edge; }   // (still at the picture's edge: nothing outside it can flow in)
  }
  for (let i = 0; i < N * N; i++) { out[i * 4] = Math.round(128 + vx[i] * 127); out[i * 4 + 1] = Math.round(128 + vy[i] * 127); out[i * 4 + 3] = 255; } return out;
}
/** where the loop stands at `local` seconds. The loop is stretched a little so a whole number of them fits the clip: its last frame
 *  runs into its first */
export function brushPhase(b: MotionBrush, local: number, dur: number): number { const L = Math.max(0.5, b.loop || 3), n = Math.max(1, Math.round(dur / L)), T = dur / n; return (((local / T) % 1) + 1) % 1; }

// ---- a reference video read into cuts and camera moves
export interface RefFrame { t: number; w: number; h: number; rgb: Uint8Array }
export type RefMove = "still" | "in" | "out" | "left" | "right" | "up" | "down" | "free";
export interface RefShot { start: number; end: number; conf: number; move: RefMove; amount: number }
const blocks = (f: RefFrame, nx = 8, ny = 6) => { const o = new Float32Array(nx * ny * 3), n = new Float32Array(nx * ny); for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) { const b = Math.floor((y * ny) / f.h) * nx + Math.floor((x * nx) / f.w), i = (y * f.w + x) * 3; o[b * 3] += f.rgb[i]; o[b * 3 + 1] += f.rgb[i + 1]; o[b * 3 + 2] += f.rgb[i + 2]; n[b]++; } for (let b = 0; b < nx * ny; b++) for (let k = 0; k < 3; k++) o[b * 3 + k] /= n[b] * 255 || 1; return o; };
const hist = (f: RefFrame) => { const h = new Float32Array(64), n = f.w * f.h; for (let i = 0; i < n * 3; i += 3) h[(f.rgb[i] >> 6) * 16 + (f.rgb[i + 1] >> 6) * 4 + (f.rgb[i + 2] >> 6)] += 1 / n; return h; };
const gray = (f: RefFrame) => { const g = new Float32Array(f.w * f.h); for (let i = 0; i < g.length; i++) g[i] = f.rgb[i * 3] * 0.299 + f.rgb[i * 3 + 1] * 0.587 + f.rgb[i * 3 + 2] * 0.114; return g; };
/** the picture's own slide and zoom between two frames of a shot (shares of the width; scale 1.02 = 2 % closer) */
export function frameMove(a: RefFrame, b: RefFrame): { x: number; y: number; s: number; err: number } {
  const A = gray(a), B = gray(b), w = a.w, h = a.h; let best = { x: 0, y: 0, s: 1, err: Infinity }; const M = Math.max(2, Math.round(w * 0.08)), mx = Math.round(w * 0.12), my = Math.round(h * 0.12);
  const cost = (dx: number, dy: number, s: number, st: number) => { let e = 0, n = 0; for (let y = my; y < h - my; y += st) for (let x = mx; x < w - mx; x += st) { const u = (x - w / 2) / s + w / 2 - dx, v = (y - h / 2) / s + h / 2 - dy, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i + 1 >= w || j + 1 >= h) continue; const a1 = u - i, b1 = v - j, k = j * w + i; e += Math.abs(B[y * w + x] - (A[k] * (1 - a1) + A[k + 1] * a1) * (1 - b1) - (A[k + w] * (1 - a1) + A[k + w + 1] * a1) * b1); n++; } return n > 20 ? e / n : Infinity; };
  const still = cost(0, 0, 1, 2);
  for (const s of [1, 0.94, 0.97, 1.03, 1.06]) for (let dy = -M; dy <= M; dy += 2) for (let dx = -M; dx <= M; dx += 2) { const e = cost(dx, dy, s, 3) * (1 + 0.004 * (Math.abs(dx) + Math.abs(dy)) + (s === 1 ? 0 : 0.03)); if (e < best.err) best = { x: dx, y: dy, s, err: e }; }
  const c0 = best; for (const s of [c0.s - 0.015, c0.s, c0.s + 0.015]) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const e = cost(c0.x + dx, c0.y + dy, s, 2); if (e < best.err) best = { x: c0.x + dx, y: c0.y + dy, s, err: e }; }
  if (still <= best.err * 1.08 + 0.4) return { x: 0, y: 0, s: 1, err: still }; return { x: best.x / w, y: best.y / w, s: best.s, err: best.err };
}
/** the shots of a video from small frames in order: hard cuts with how sure each is (0–1), and each shot's camera move. A soft
 *  dissolve is one long change and isn't reported as a cut */
export function readReference(fr: RefFrame[]): RefShot[] {
  if (!fr.length) return []; const B = fr.map((f) => blocks(f)), H = fr.map(hist), d = fr.map(() => 0);
  for (let i = 1; i < fr.length; i++) { let a = 0, b = 0; for (let k = 0; k < B[i].length; k++) a += Math.abs(B[i][k] - B[i - 1][k]); for (let k = 0; k < 64; k++) b += Math.abs(H[i][k] - H[i - 1][k]); d[i] = (a / B[i].length) * 1.6 + b * 0.22; }
  const cuts: { i: number; conf: number }[] = [];
  for (let i = 1; i < fr.length; i++) { const near = d.slice(Math.max(1, i - 8), i + 9).filter((_, k) => k + Math.max(1, i - 8) !== i).sort((x, y) => x - y), med = near[Math.floor(near.length / 2)] || 0, thr = Math.max(0.12, med * 3.2);
    // a flash is a jump there and back: the picture after it is the one before it
    if (d[i] <= thr || d[i] < d[i - 1] || d[i] < (d[i + 1] ?? 0)) continue; const j = Math.min(fr.length - 1, i + 2); let back = 0; for (let k = 0; k < B[i].length; k++) back += Math.abs(B[j][k] - B[i - 1][k]); if (back / B[i].length < 0.03 && j > i) continue;
    let was = Infinity; for (let q = Math.max(0, i - 4); q < i - 1; q++) { let e = 0; for (let k = 0; k < B[i].length; k++) e += Math.abs(B[i][k] - B[q][k]); was = Math.min(was, e / B[i].length); } if (was < 0.03 && d[i - 1] > thr) continue;   // … and its way back
    cuts.push({ i, conf: Math.round(Math.min(1, 0.45 + (d[i] - thr) / 0.5) * 100) / 100 }); }
  const dt = fr.length > 1 ? (fr[fr.length - 1].t - fr[0].t) / (fr.length - 1) : 0.1, edges = [0, ...cuts.map((c) => c.i), fr.length];
  return edges.slice(0, -1).map((a, k) => { const b = edges[k + 1], start = k ? fr[a].t : 0, end = b < fr.length ? fr[b].t : fr[fr.length - 1].t + dt; let x = 0, y = 0, s = 1, n = 0, ab = 0; const step = Math.max(1, Math.round(0.3 / Math.max(0.01, dt)));
    for (let i = a; i + step < b && n < 12; i += step) { const m = frameMove(fr[i], fr[i + step]); x += m.x; y += m.y; s *= m.s; ab += Math.abs(m.x) + Math.abs(m.y); n++; }
    const z = s - 1, net = Math.hypot(x, y), big = Math.max(Math.abs(z), net); let move: RefMove = "still";
    if (big > 0.035) move = Math.abs(z) >= net * 0.8 ? (z > 0 ? "in" : "out") : Math.abs(x) >= Math.abs(y) ? (x > 0 ? "left" : "right") : y > 0 ? "up" : "down"; else if (ab > 0.08) move = "free";   // the picture slides right when the camera turns left
    return { start, end, conf: k ? cuts[k - 1].conf : 1, move, amount: Math.round(big * 1000) / 1000 }; });
}
/** the main track cut to a reference's rhythm: clip after clip takes the length of shot after shot (never longer than its footage has;
 *  the pattern starts again when there are more clips than shots). Returns how many clips changed */
export function applyRhythm(p: Project, trackId: string, lens: number[]): number {
  const tr = p.tracks.find((t) => t.id === trackId); if (!tr || tr.locked || !lens.length) return 0; const list = [...tr.clips].sort((a, b) => a.start - b.start); if (!list.length) return 0; let at = list[0].start, n = 0; const f = 1 / Math.max(1, p.fps);
  list.forEach((c, i) => { const want = Math.max(2 * f, Math.round(lens[i % lens.length] / f) * f), have = c.dur + spareAfter(p, c), d = Math.min(want, have); if (Math.abs(d - c.dur) > f / 2) n++; c.dur = Math.round(d * 1e6) / 1e6; c.start = Math.round(at * 1e6) / 1e6; at += c.dur; }); return n;
}

// ---- a match cut: the subject stays where it was
export type Box393 = [number, number, number, number];
/** where the second picture is put so its subject (box b, shares of the frame as it is now) lands on the first one's (box a). Only ever
 *  bigger, so no edge of the picture shows */
export function matchPlace(a: Box393, b: Box393, now: { x: number; y: number; scale: number }): { x: number; y: number; scale: number } {
  const ha = a[3], hb = Math.max(0.02, b[3]); const k = Math.max(1, Math.min(2.5, ha / hb)), cx = b[0] + b[2] / 2 - 0.5 - now.x, cy = b[1] + b[3] / 2 - 0.5 - now.y; const scale = now.scale * k, lim = Math.max(0, (scale - 1) / 2);
  const cl = (v: number) => Math.max(-lim, Math.min(lim, v)); const r4 = (v: number) => Math.round(v * 1e4) / 1e4 + 0;
  return { scale: r4(scale), x: r4(cl(a[0] + a[2] / 2 - 0.5 - cx * k)), y: r4(cl(a[1] + a[3] / 2 - 0.5 - cy * k)) };
}
