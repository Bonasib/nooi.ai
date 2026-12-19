// (v360) Editable text behind moving subjects — the pure part (no DOM): a named composite with an explicit order, its linked
// timing, a four-corner (perspective) pin for a title and a planar track of a surface (four points, both directions, with
// confidence), reveal timing per letter or word in frames, the old-lettering mask and the clean plate made from neighbouring
// frames registered to the camera's motion. What is exact and what is approximate is said where it is done.
import type { Clip, Id, MediaClip, Project, TextClip, Track } from "./schema";
import { clipEnd, findClip } from "./timeline";
import { track as mkTrack, uid } from "./defaults";

// ---------------------------------------------------------------- perspective (homography)
export type Pt = [number, number];
export type Quad = [Pt, Pt, Pt, Pt];   // top-left, top-right, bottom-right, bottom-left
export type H3 = number[];             // 3×3, row-major
/** the homography that maps the four `src` points onto the four `dst` points (8 unknowns, h33 = 1) */
export function homography(src: Quad, dst: Quad): H3 {
  const A: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i], [u, v] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]); A.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  for (let c = 0; c < 8; c++) {   // Gaussian elimination with partial pivoting
    let piv = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
    [A[c], A[piv]] = [A[piv], A[c]]; const d = A[c][c] || 1e-12;
    for (let k = c; k < 9; k++) A[c][k] /= d;
    for (let r = 0; r < 8; r++) if (r !== c) { const f = A[r][c]; if (f) for (let k = c; k < 9; k++) A[r][k] -= f * A[c][k]; }
  }
  return [A[0][8], A[1][8], A[2][8], A[3][8], A[4][8], A[5][8], A[6][8], A[7][8], 1];
}
export function applyH(H: H3, x: number, y: number): Pt { const w = H[6] * x + H[7] * y + H[8]; return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w]; }
export function invH(H: H3): H3 {
  const [a, b, c, d, e, f, g, h, i] = H; const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, det = a * A + b * B + c * C || 1e-12;
  return [A / det, -(b * i - c * h) / det, (b * f - c * e) / det, B / det, (a * i - c * g) / det, -(a * f - c * d) / det, C / det, -(a * h - b * g) / det, (a * e - b * d) / det];
}
export const FRAME_Q: Quad = [[0, 0], [1, 0], [1, 1], [0, 1]];

// ---------------------------------------------------------------- the planar track of a surface (four points)
export interface Gray360 { w: number; h: number; data: Float32Array | Uint8Array | Uint8ClampedArray }
/** a plane tracked on a video clip: per sample (source seconds) the four points and each one's confidence (0..1). `fix` are the
 *  frames corrected by hand — they win over the tracker, and the frames next to them blend towards them */
export interface Plane360 { t0: number; pts: { t: number; q: Quad; c: [number, number, number, number] }[]; fix?: { t: number; q: Quad }[] }
function ncc(g: Gray360, x0: number, y0: number, tpl: Float32Array, tn: number, pw: number, ph: number): number {
  if (x0 < 0 || y0 < 0 || x0 + pw > g.w || y0 + ph > g.h) return -1;
  let m = 0; for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) m += g.data[(y0 + y) * g.w + x0 + x];
  m /= pw * ph; let dot = 0, cn = 0;
  for (let y = 0; y < ph; y++) { const r = (y0 + y) * g.w + x0, t = y * pw; for (let x = 0; x < pw; x++) { const v = g.data[r + x] - m; dot += v * tpl[t + x]; cn += v * v; } }
  return dot / (Math.sqrt(cn * tn) + 1e-6);
}
function patchOf(g: Gray360, cx: number, cy: number, pw: number, ph: number): { tpl: Float32Array; tn: number } | null {
  const x0 = Math.round(cx - pw / 2), y0 = Math.round(cy - ph / 2); if (x0 < 0 || y0 < 0 || x0 + pw > g.w || y0 + ph > g.h) return null;
  const tpl = new Float32Array(pw * ph); let m = 0;
  for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) { const v = g.data[(y0 + y) * g.w + x0 + x]; tpl[y * pw + x] = v; m += v; }
  m /= tpl.length; let tn = 0; for (let k = 0; k < tpl.length; k++) { tpl[k] -= m; tn += tpl[k] * tpl[k]; } return { tpl, tn };
}
/** follow one point from frame `i0` through `order` (indices), by normalised correlation of a small patch; confidence = the best
 *  correlation (a point that isn't found keeps its last place and gets confidence 0) */
function followPoint(frames: Gray360[], order: number[], p0: Pt, size: number, radius: number): { p: Pt; c: number }[] {
  const g0 = frames[order[0]]; const pw = Math.max(7, Math.round(size * g0.w)) | 1, ph = pw; let cx = p0[0] * g0.w, cy = p0[1] * g0.h;
  const first = patchOf(g0, cx, cy, pw, ph); const out: { p: Pt; c: number }[] = [{ p: [p0[0], p0[1]], c: first ? 1 : 0 }]; let cur = first;
  const R = Math.max(3, Math.round(radius * Math.max(g0.w, g0.h)));
  for (let k = 1; k < order.length; k++) {
    const g = frames[order[k]]; if (!cur || !first) { out.push({ p: [cx / g.w, cy / g.h], c: 0 }); continue; }
    let best = -2, bx = cx, by = cy;
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const v = ncc(g, Math.round(cx + dx - pw / 2), Math.round(cy + dy - ph / 2), cur.tpl, cur.tn, pw, ph); if (v > best) { best = v; bx = cx + dx; by = cy + dy; } }
    // sub-pixel: a parabola through the best and its neighbours on each axis
    const at = (dx: number, dy: number) => ncc(g, Math.round(bx + dx - pw / 2), Math.round(by + dy - ph / 2), cur!.tpl, cur!.tn, pw, ph);
    const l = at(-1, 0), r = at(1, 0), u = at(0, -1), d = at(0, 1); const sx = l > -1 && r > -1 ? (l - r) / (2 * (l - 2 * best + r) || 1e-9) : 0, sy = u > -1 && d > -1 ? (u - d) / (2 * (u - 2 * best + d) || 1e-9) : 0;
    const c = Math.max(0, best);
    if (c >= 0.5) { cx = bx + Math.max(-0.5, Math.min(0.5, sx)); cy = by + Math.max(-0.5, Math.min(0.5, sy)); const now = patchOf(g, cx, cy, pw, ph); if (now) { const n = new Float32Array(now.tpl.length); let tn = 0; for (let q = 0; q < n.length; q++) { n[q] = 0.7 * cur.tpl[q] + 0.3 * now.tpl[q]; tn += n[q] * n[q]; } cur = { tpl: n, tn }; } }
    out.push({ p: [cx / g.w, cy / g.h], c });
  }
  return out;
}
/** four points followed from frame `i0` forwards and backwards. A point lost (confidence < 0.5) is put where the other three say it
 *  is (the affine of the three), so one hand crossing a corner doesn't tear the surface */
export function trackPlane(frames: Gray360[], q0: Quad, i0: number, times: number[], o: { size?: number; radius?: number } = {}): Plane360 {
  const n = frames.length, size = o.size ?? 0.06, radius = o.radius ?? 0.05; const fwd = [...Array(n - i0)].map((_, k) => i0 + k), back = [...Array(i0 + 1)].map((_, k) => i0 - k);
  const per = q0.map((p) => { const f = followPoint(frames, fwd, p, size, radius), b = followPoint(frames, back, p, size, radius); const all: { p: Pt; c: number }[] = new Array(n); f.forEach((x, k) => (all[i0 + k] = x)); b.forEach((x, k) => (all[i0 - k] = x)); return all; });
  const pts: Plane360["pts"] = [];
  for (let i = 0; i < n; i++) {
    const q = per.map((a) => a[i].p.slice() as Pt) as Quad, c = per.map((a) => a[i].c) as [number, number, number, number];
    const good = [0, 1, 2, 3].filter((k) => c[k] >= 0.5);
    if (good.length === 3) { const lost = [0, 1, 2, 3].find((k) => !good.includes(k))!; q[lost] = affine3(q0, q, good, lost); }
    pts.push({ t: times[i], q, c });
  }
  return { t0: times[i0], pts };
}
function affine3(q0: Quad, q: Quad, good: number[], lost: number): Pt {
  // solve x' = a x + b y + c, y' = d x + e y + f from three points, then map the lost one
  const [p, r, s] = good.map((k) => q0[k]), [P, R, S] = good.map((k) => q[k]);
  const det = p[0] * (r[1] - s[1]) - p[1] * (r[0] - s[0]) + (r[0] * s[1] - s[0] * r[1]) || 1e-12;
  const solve = (u: number, v: number, w: number) => [(u * (r[1] - s[1]) - p[1] * (v - w) + (v * s[1] - w * r[1])) / det, (p[0] * (v - w) - u * (r[0] - s[0]) + (r[0] * w - s[0] * v)) / det, (p[0] * (r[1] * w - s[1] * v) - p[1] * (r[0] * w - s[0] * v) + u * (r[0] * s[1] - s[0] * r[1])) / det];
  const ax = solve(P[0], R[0], S[0]), ay = solve(P[1], R[1], S[1]); const L = q0[lost];
  return [ax[0] * L[0] + ax[1] * L[1] + ax[2], ay[0] * L[0] + ay[1] * L[1] + ay[2]];
}
/** the plane at source time t: samples interpolated, a hand correction wins, and the frames within `blend` s of it lean towards it */
export function planeAt(pl: Plane360 | null | undefined, t: number, blend = 0.25): { q: Quad; c: number } | null {
  if (!pl || !pl.pts.length) return null; const P = pl.pts; let q: Quad, c: number;
  if (t <= P[0].t) { q = P[0].q; c = Math.min(...P[0].c); } else if (t >= P[P.length - 1].t) { const z = P[P.length - 1]; q = z.q; c = Math.min(...z.c); }
  else { let i = 1; while (P[i].t < t) i++; const a = P[i - 1], b = P[i], k = (t - a.t) / (b.t - a.t || 1); q = a.q.map((p, j) => [p[0] + (b.q[j][0] - p[0]) * k, p[1] + (b.q[j][1] - p[1]) * k]) as Quad; c = Math.min(Math.min(...a.c), Math.min(...b.c)); }
  for (const f of pl.fix || []) { const d = Math.abs(f.t - t); if (d < 1e-4) return { q: f.q, c: 1 }; if (d < blend) { const k = 1 - d / blend; q = q.map((p, j) => [p[0] + (f.q[j][0] - p[0]) * k, p[1] + (f.q[j][1] - p[1]) * k]) as Quad; c = Math.max(c, k); } }
  return { q, c };
}
/** the title's four corners at clip time `local`: its own pin (frame fractions), moved with the plane of the clip it is bound to
 *  (relative to the plane at the moment the pin was set), plus its offset — the artist's own keys are never rewritten */
export interface Pin360 { q: Quad; plane?: Id | null; at?: number; off?: Pt }
export function pinAt(p: Project, c: Clip, t: number): Quad | null {
  const pin = (c as TextClip & { pin360?: Pin360 }).pin360; if (!pin) return null; let q = pin.q.map((x) => [x[0], x[1]]) as Quad;
  if (pin.plane) {
    const f = findClip(p, pin.plane); const pl = f && (f.clip as MediaClip & { plane360?: Plane360 }).plane360;
    if (f && pl) { const mc = f.clip as MediaClip, src = (tt: number) => mc.in + (tt - mc.start) * (mc.speed || 1);
      const a = planeAt(pl, src(pin.at ?? f.clip.start)), b = planeAt(pl, src(t)); if (a && b) { const H = homography(a.q, b.q); q = q.map((x) => applyH(H, x[0], x[1])) as Quad; } }
  }
  if (pin.off) q = q.map((x) => [x[0] + pin.off![0], x[1] + pin.off![1]]) as Quad;
  return q;
}

// ---------------------------------------------------------------- the composite (named, explicit order, linked timing)
export type View360 = "comp" | "orig" | "plate" | "alpha" | "title" | "diff";
/** bottom → top: the original (kept, under everything), the clean plate, the editable title, the original's foreground through its
 *  matte. Every member is a clip on its own track in that order, so nothing relies on "titles are always on top" */
export interface Composite360 { id: Id; name: string; base: Id; plate?: Id | null; title: Id; fg: Id; matte?: Id | null; mask?: Id | null; created: number }
export const compsOf = (p: Project): Composite360[] => ((p as Project & { comps360?: Composite360[] }).comps360 ||= []);
export const membersOf = (c: Composite360) => [c.base, c.plate, c.title, c.fg, c.matte, c.mask].filter(Boolean) as Id[];
export function compOf(p: Project, clipId: Id): Composite360 | null { return compsOf(p).find((c) => membersOf(c).includes(clipId)) || null; }
/** make the composite: tracks are put in order above the original's track (a new one each), the title and the foreground placed
 *  over exactly the original's span. Returns it; nothing the person made is moved */
export function makeComposite(p: Project, o: { base: Id; title: TextClip; name?: string; plate?: MediaClip | null; fg: MediaClip; matte?: Clip | null; mask?: Clip | null }): Composite360 {
  const f = findClip(p, o.base); if (!f) throw new Error("no such clip");
  let ti = p.tracks.indexOf(f.track);
  const put = (kind: Track["kind"], name: string, c: Clip) => { const tr = mkTrack(kind, name); p.tracks.splice(ti, 0, tr); tr.clips.push(c); return tr; };   // ti stays: each new track sits right above the last
  const span = (c: Clip) => { c.start = f.clip.start; c.dur = f.clip.dur; return c; };
  const id = uid("comp"); const nm = o.name || "Behind · " + (o.title.text || "title").slice(0, 24);
  if (o.plate) put("video", "Plate", span(o.plate));
  put("text", "Title", span(o.title));
  put("video", "Foreground", span(o.fg));
  if (o.matte) put("video", "Matte", span(o.matte));   // the foreground's track matte reads the track right above it
  else if (o.mask) put("text", "Mask", span(o.mask));
  const comp: Composite360 = { id, name: nm, base: o.base, plate: o.plate?.id || null, title: o.title.id, fg: o.fg.id, matte: o.matte?.id || null, mask: o.mask?.id || null, created: Date.now() };
  compsOf(p).push(comp); void ti; return comp;
}
const TIMING: (keyof MediaClip)[] = ["start", "dur", "in", "speed", "reverse"];
/** after any change: if one member of a composite was moved, trimmed, slowed or reversed, the others follow it (one undo step — this
 *  runs inside the same change). A member that was deleted leaves the composite; with the original gone the composite goes */
export function linkComps(before: Project | null, p: Project) {
  const list = (p as Project & { comps360?: Composite360[] }).comps360; if (!list || !list.length) return;
  for (const comp of [...list]) {
    const ms = membersOf(comp).map((id) => ({ id, now: findClip(p, id), was: before ? findClip(before, id) : null }));
    if (!ms[0].now) { list.splice(list.indexOf(comp), 1); continue; }
    for (const m of ms) if (!m.now) { for (const k of ["plate", "matte", "mask"] as const) if (comp[k] === m.id) comp[k] = null; }
    const lead = ms.find((m) => m.now && m.was && TIMING.some((k) => (m.now!.clip as unknown as Record<string, unknown>)[k] !== (m.was!.clip as unknown as Record<string, unknown>)[k]));
    if (!lead) continue; const L = lead.now!.clip as MediaClip;
    for (const m of ms) if (m.now && m.id !== lead.id) { const c = m.now.clip as MediaClip; c.start = L.start; c.dur = L.dur;
      if (c.type === "media" && L.type === "media") { if (c.id === comp.fg || c.id === comp.matte || c.id === comp.plate) { c.in = L.in; c.speed = L.speed; c.reverse = L.reverse; } } }
  }
}

// ---------------------------------------------------------------- reveal per letter / word, in frames
export interface Reveal360 { unit: "char" | "word"; start: number; per: number; hold?: number; overlap?: number; ease?: "linear" | "out" | "inOut" | "back"; dir?: "none" | "left" | "right" | "up" | "down"; blur?: number; blurAngle?: number; keys?: Record<number, number>; out?: { start: number; per: number } | null }
/** the units of a text, in reading order: graphemes (a letter with its marks stays one unit) or words (spaces kept with the word) */
export function revealUnits(text: string, unit: "char" | "word"): string[] {
  const Seg = (Intl as unknown as { Segmenter?: new (l?: string, o?: { granularity: string }) => { segment(s: string): Iterable<{ segment: string; isWordLike?: boolean }> } }).Segmenter;
  if (unit === "char") return Seg ? [...new Seg(undefined, { granularity: "grapheme" }).segment(text)].map((s) => s.segment) : Array.from(text);
  const parts = Seg ? [...new Seg(undefined, { granularity: "word" }).segment(text)].map((s) => s.segment) : text.split(/(\s+)/);
  const out: string[] = []; for (const s of parts) { if (/^\s+$/.test(s) && out.length) out[out.length - 1] += s; else out.push(s); } return out.filter((x) => x.length);
}
const EASE: Record<string, (k: number) => number> = { linear: (k) => k, out: (k) => 1 - (1 - k) ** 3, inOut: (k) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2), back: (k) => 1 + 2.70158 * (k - 1) ** 3 + 1.70158 * (k - 1) ** 2 };
/** how far each unit has come in (0..1) at frame `f` of the clip: unit i starts at `start + i·(per − overlap)` frames (or its own key)
 *  and takes `per` frames; `out` takes them away again in the same order. Frames are whole frames of the project */
export function revealAt(rv: Reveal360, n: number, f: number): number[] {
  const e = EASE[rv.ease || "out"] || EASE.out, step = Math.max(0, rv.per - (rv.overlap || 0)), per = Math.max(1, rv.per);
  return [...Array(n)].map((_, i) => {
    const s = rv.keys && rv.keys[i] != null ? rv.keys[i] : rv.start + i * step + (rv.hold || 0) * 0;
    let k = Math.max(0, Math.min(1, (f - s) / per)); k = k <= 0 ? 0 : k >= 1 ? 1 : e(k);
    if (rv.out) { const so = rv.out.start + i * Math.max(0, rv.out.per - (rv.overlap || 0)), ko = Math.max(0, Math.min(1, (f - so) / Math.max(1, rv.out.per))); k = Math.min(k, 1 - (ko <= 0 ? 0 : ko >= 1 ? 1 : e(ko))); }
    return k;
  });
}

// ---------------------------------------------------------------- the old lettering's mask and the clean plate
/** a mask of the old lettering (with its shadow): rectangles and brush strokes in frame fractions, kept per frame by keys (held
 *  between keys). `neg` strokes take away (to protect foreground pixels inside the box) */
export interface MaskShape { kind: "rect" | "brush"; neg?: boolean; r?: number; pts: Pt[] }
export interface Mask360 { keys: { t: number; shapes: MaskShape[] }[]; grow?: number }
export function maskAt(m: Mask360 | null | undefined, t: number): MaskShape[] {
  if (!m || !m.keys.length) return []; let k = m.keys[0]; for (const x of m.keys) if (x.t <= t + 1e-6) k = x; return k.shapes;
}
/** rasterise shapes into a w×h coverage map (1 = masked), grown by `grow` pixels so shadows and soft edges are inside */
export function rasterMask(shapes: MaskShape[], w: number, h: number, grow = 2): Uint8Array {
  const m = new Uint8Array(w * h);
  const paint = (s: MaskShape, v: number) => {
    if (s.kind === "rect" && s.pts.length >= 2) { const x0 = Math.floor(Math.min(s.pts[0][0], s.pts[1][0]) * w) - grow, x1 = Math.ceil(Math.max(s.pts[0][0], s.pts[1][0]) * w) + grow, y0 = Math.floor(Math.min(s.pts[0][1], s.pts[1][1]) * h) - grow, y1 = Math.ceil(Math.max(s.pts[0][1], s.pts[1][1]) * h) + grow;
      for (let y = Math.max(0, y0); y < Math.min(h, y1); y++) for (let x = Math.max(0, x0); x < Math.min(w, x1); x++) m[y * w + x] = v; return; }
    const r = Math.max(1, (s.r || 0.02) * Math.max(w, h)) + grow;
    for (let i = 0; i < s.pts.length; i++) { const a = s.pts[i], b = s.pts[Math.min(s.pts.length - 1, i + 1)]; const ax = a[0] * w, ay = a[1] * h, bx = b[0] * w, by = b[1] * h;
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / Math.max(1, r / 2)));
      for (let k = 0; k <= n; k++) { const cx = ax + ((bx - ax) * k) / n, cy = ay + ((by - ay) * k) / n;
        for (let y = Math.max(0, Math.floor(cy - r)); y < Math.min(h, Math.ceil(cy + r)); y++) for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(w, Math.ceil(cx + r)); x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) m[y * w + x] = v; } }
  };
  for (const s of shapes) if (!s.neg) paint(s, 1); for (const s of shapes) if (s.neg) paint(s, 0);
  return m;
}
/** the camera's move from frame a to frame b as a shift in pixels (translation only — turns, zooms and perspective are not
 *  compensated), found by matching the unmasked parts of both pictures on a coarse then fine search */
export function shiftOf(a: Gray360, b: Gray360, ma: Uint8Array | null, mb: Uint8Array | null, R = 24): Pt {
  const w = a.w, h = a.h; let best = Infinity, bx = 0, by = 0;
  const sad = (dx: number, dy: number, step: number) => { let s = 0, n = 0;
    for (let y = Math.max(0, -dy); y < Math.min(h, h - dy); y += step) for (let x = Math.max(0, -dx); x < Math.min(w, w - dx); x += step) { const i = y * w + x, j = (y + dy) * w + x + dx; if ((ma && ma[i]) || (mb && mb[j])) continue; s += Math.abs(a.data[i] - b.data[j]); n++; }
    return n > 20 ? s / n : Infinity; };
  for (let dy = -R; dy <= R; dy += 2) for (let dx = -R; dx <= R; dx += 2) { const v = sad(dx, dy, 3); if (v < best) { best = v; bx = dx; by = dy; } }
  const cx = bx, cy = by; best = Infinity;
  for (let dy = cy - 2; dy <= cy + 2; dy++) for (let dx = cx - 2; dx <= cx + 2; dx++) { const v = sad(dx, dy, 1); if (v < best) { best = v; bx = dx; by = dy; } }
  return [bx, by];
}
export interface RGBA { w: number; h: number; data: Uint8ClampedArray }
/** one frame of the clean plate: each masked pixel is taken from the nearest frame (registered to the camera) where that spot is not
 *  masked; `conf` is 1 for a pixel seen in the very next frame, lower further away, and 0 where no frame ever showed it — those are
 *  filled from the edge of the hole inwards (a guess, shown as low confidence, never claimed to be what was there) */
export function cleanFrame(frames: RGBA[], grays: Gray360[], masks: Uint8Array[], i: number, shifts: Pt[], reach = 24): { rgba: Uint8ClampedArray; conf: Float32Array; filled: number; guessed: number } {
  const { w, h } = frames[i]; const out = new Uint8ClampedArray(frames[i].data), conf = new Float32Array(w * h).fill(1); const m = masks[i]; let filled = 0, guessed = 0;
  const order: number[] = []; for (let d = 1; d <= reach; d++) { if (i + d < frames.length) order.push(i + d); if (i - d >= 0) order.push(i - d); }
  const todo: number[] = []; for (let k = 0; k < w * h; k++) if (m[k]) todo.push(k);
  for (const k of todo) {
    const x = k % w, y = (k - x) / w; let done = false;
    for (const j of order) {
      const dx = Math.round(shifts[i][0] - shifts[j][0]), dy = Math.round(shifts[i][1] - shifts[j][1]); const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue;   // the same spot of the world in frame j
      const q = Y * w + X; if (masks[j][q]) continue;
      out[k * 4] = frames[j].data[q * 4]; out[k * 4 + 1] = frames[j].data[q * 4 + 1]; out[k * 4 + 2] = frames[j].data[q * 4 + 2]; out[k * 4 + 3] = 255;
      conf[k] = Math.max(0.2, 1 - (Math.abs(j - i) - 1) / reach); done = true; filled++; break;
    }
    if (!done) { conf[k] = 0; guessed++; }
  }
  if (guessed) {   // what no frame showed: filled from the hole's edge inwards (a few passes of neighbour averaging)
    const hole = new Uint8Array(w * h); for (const k of todo) if (conf[k] === 0) hole[k] = 1;
    for (let pass = 0; pass < 64; pass++) { let left = 0;
      for (let k = 0; k < w * h; k++) if (hole[k]) { const x = k % w; let r = 0, g = 0, b = 0, n = 0;
        for (const q of [k - 1, k + 1, k - w, k + w]) { if (q < 0 || q >= w * h || (q === k - 1 && x === 0) || (q === k + 1 && x === w - 1) || hole[q]) continue; r += out[q * 4]; g += out[q * 4 + 1]; b += out[q * 4 + 2]; n++; }
        if (n) { out[k * 4] = r / n; out[k * 4 + 1] = g / n; out[k * 4 + 2] = b / n; hole[k] = 2; } else left++; }
      for (let k = 0; k < w * h; k++) if (hole[k] === 2) hole[k] = 0; if (!left) break; }
  }
  void grays; return { rgba: out, conf, filled, guessed };
}
/** the camera path for a run of frames: how far the picture's content has slid since the first frame, in pixels (a spot at x in
 *  frame i is at x + path[i] − path[j] in frame j), summed frame to frame with the masked parts ignored */
export function cameraPath(grays: Gray360[], masks: Uint8Array[], R = 16): Pt[] {
  const out: Pt[] = [[0, 0]]; for (let i = 1; i < grays.length; i++) { const s = shiftOf(grays[i - 1], grays[i], masks[i - 1], masks[i], R); out.push([out[i - 1][0] - s[0], out[i - 1][1] - s[1]]); } return out;
}
/** the composite's members drawn in a view: which clips show (ids) — "orig" the original alone, "plate" the clean plate (or the
 *  original when there is none), "title" the title alone, "alpha" the foreground's matte, "comp" everything, "diff" everything and the
 *  original on top as a difference */
export function viewMembers(c: Composite360, v: View360): Set<Id> {
  const all = membersOf(c);
  if (v === "orig") return new Set([c.base]); if (v === "plate") return new Set([c.plate || c.base]); if (v === "title") return new Set([c.title]);
  if (v === "alpha") return new Set([c.fg, ...(c.matte ? [c.matte] : []), ...(c.mask ? [c.mask] : [])]);
  return new Set(all);
}
export function compSpan(p: Project, c: Composite360): [number, number] | null { const f = findClip(p, c.base); return f ? [f.clip.start, clipEnd(f.clip)] : null; }
