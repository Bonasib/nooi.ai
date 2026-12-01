// (v244) Speed ramps: one clip played at changing speeds along a curve (fast → slow-motion → fast, a sudden jump, an ease in…).
// The clip is cut into equal parts of its source, each part at the curve's speed, so the preview, the device export and FFmpeg all
// play it with no new engine; the clips after it on the track move along. Our own curves.
import type { Id, MediaClip, Project } from "./schema";
import * as T from "./timeline";
import { uid } from "./defaults";
import { spineOf } from "./anchors";

export interface Ramp { id: string; en: string; ar: string; curve: number[] }   // speeds (× the clip's own) for equal parts of the source
export const RAMPS: Ramp[] = [
  { id: "hero", en: "Hero moment", ar: "لحظة البطل", curve: [1, 1, 1, 0.6, 0.3, 0.25, 0.3, 0.6, 1, 1] },
  { id: "bullet", en: "Bullet time", ar: "وقت الرصاصة", curve: [3, 3, 2, 0.25, 0.2, 0.2, 0.25, 2, 3, 3] },
  { id: "montage", en: "Montage", ar: "مونتاج", curve: [1, 3, 3, 1, 0.5, 1, 3, 3, 1, 0.5] },
  { id: "jump", en: "Jump cut", ar: "قفزة", curve: [1, 1, 1, 1, 6, 6, 1, 1, 1, 1] },
  { id: "flashIn", en: "Flash in", ar: "دخول سريع", curve: [5, 4, 3, 2, 1.4, 1, 1, 1, 1, 1] },
  { id: "flashOut", en: "Flash out", ar: "خروج سريع", curve: [1, 1, 1, 1, 1, 1.4, 2, 3, 4, 5] },
  { id: "smooth", en: "Smooth rise", ar: "تسارع ناعم", curve: [0.5, 0.7, 1, 1.4, 2, 2, 1.4, 1, 0.7, 0.5] },
  { id: "slowEnd", en: "Slow finish", ar: "نهاية بطيئة", curve: [1, 1, 1, 1, 1, 0.8, 0.6, 0.45, 0.35, 0.3] },
];
const r6 = (v: number) => Math.round(v * 1e6) / 1e6;
/** a clip's new length when ramped (its source over the curve's speeds) */
export const rampedDur = (c: MediaClip, curve: number[]) => { const L = c.dur * c.speed, n = curve.length; return r6(curve.reduce((s, k) => s + L / n / Math.max(0.1, Math.min(10, c.speed * k)), 0)); };
/** where the picture is (0..1 of its source) at a share of the ramped clip's time — for the examples */
export function rampAt(curve: number[], q: number): number {
  const w = curve.map((k) => 1 / k), tot = w.reduce((a, b) => a + b, 0); let t = q * tot;
  for (let i = 0; i < curve.length; i++) { if (t <= w[i]) return (i + t / w[i]) / curve.length; t -= w[i]; } return 1;
}
/** (v294) a preset's few speeds as a smooth curve of `n` parts: the speed eases between the points (on a log scale, so ½× → 2× is
 *  as gentle as 2× → ½×) instead of jumping at ten steps you can see */
export function smoothCurve(curve: number[], n: number): number[] {
  const m = curve.length; if (m < 2 || n <= m) return curve.slice();
  const L = curve.map((k) => Math.log(Math.max(0.1, k)));
  // Catmull-Rom through the points (its slope is continuous, so no part jumps more than the curve itself climbs), clamped to the
  // range of the two points around it so it never overshoots below the slowest or above the fastest
  const at = (i: number) => L[Math.max(0, Math.min(m - 1, i))];
  return Array.from({ length: n }, (_, i) => { const x = Math.max(0, Math.min(m - 1, ((i + 0.5) / n) * m - 0.5)), a = Math.min(m - 2, Math.floor(x)), f = x - a;
    const p0 = at(a - 1), p1 = at(a), p2 = at(a + 1), p3 = at(a + 2), f2 = f * f, f3 = f2 * f;
    const v = 0.5 * (2 * p1 + (-p0 + p2) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f2 + (-p0 + 3 * p1 - 3 * p2 + p3) * f3);
    return r6(Math.exp(Math.max(Math.min(p1, p2), Math.min(Math.max(p1, p2), v)))); });
}
/** how many parts a smooth ramp of this clip gets: about one per 0.15 s of the result, 10 … 30 */
export const rampParts = (c: MediaClip, curve: number[]) => Math.max(curve.length, Math.min(30, Math.round(rampedDur(c, curve) / 0.15)));
/** ramp a video clip (not one running backwards or frozen): it becomes parts in a row at the curve's speeds; returns the parts' ids.
 *  `smooth` (v294): the curve is first eased into that many parts (see smoothCurve) */
export function speedRamp(p: Project, id: Id, curve0: number[], o: { smooth?: number } = {}): Id[] | null {
  const f0 = T.findClip(p, id); const curve = o.smooth && f0 && f0.clip.type === "media" ? smoothCurve(curve0, o.smooth) : curve0;
  const f = T.findClip(p, id); if (!f || f.track.locked || f.clip.type !== "media") return null; const c = f.clip as MediaClip;
  if (c.reverse || c.freeze != null || p.assets[c.asset]?.kind === "image" || curve.length < 2) return null;
  const L = c.dur * c.speed, n = curve.length, end0 = T.clipEnd(c), parts: MediaClip[] = [], base = JSON.parse(JSON.stringify(c)) as MediaClip; let at = c.start;
  for (let i = 0; i < n; i++) {
    const sp = Math.max(0.1, Math.min(10, base.speed * curve[i])), part: MediaClip = i ? { ...JSON.parse(JSON.stringify(base)), id: uid("c") } : c;
    part.in = r6(base.in + (L * i) / n); part.speed = r6(sp); part.start = r6(at); part.dur = r6(L / n / sp); part.keyframes = i ? {} : part.keyframes;
    if (i) part.fadeIn = 0; if (i < n - 1) part.fadeOut = 0; at += part.dur; parts.push(part);
  }
  parts[0].fadeOut = 0; parts[n - 1].fadeOut = base.fadeOut;
  const delta = at - end0;
  // (v311) what is on the other tracks follows the ramp: a title or sound attached to this clip stays on its own picture (its anchor
  // moves to the part that holds that picture), a title that lasted exactly this clip now lasts all its parts, and a bed that ran to
  // the end of the main track runs on to its new end (as far as its file goes)
  const trEnd = Math.max(end0, ...f.track.clips.filter((x) => x !== c).map((x) => T.clipEnd(x)));
  const onSpine = spineOf(p) === f.track;
  for (const tr of p.tracks) { if (tr === f.track) continue; for (const o of tr.clips) {
    const was = o.anchor && o.anchor.clip === c.id ? o.anchor.at : null;
    const whole = was != null ? Math.abs(was - base.in) < 0.02 && Math.abs(o.dur - base.dur) < 0.02 : Math.abs(o.start - base.start) < 0.02 && Math.abs(T.clipEnd(o) - end0) < 0.02;
    if (was != null) { const pt = parts.find((x) => was >= x.in - 1e-6 && was < x.in + x.dur * x.speed - 1e-6) || parts[n - 1]; o.anchor = { clip: pt.id, at: was }; }
    if (whole) { o.dur = r6(at - c.start); continue; }
    if (onSpine && Math.abs(T.clipEnd(o) - trEnd) < 0.05 && o.start < base.start + 1e-6 && delta > 0) {
      let max = Infinity; if (o.type === "media") { const a = p.assets[o.asset]; if (a && a.kind !== "image" && a.duration) max = (a.duration - o.in) / Math.max(0.01, o.speed); }
      o.dur = r6(Math.max(o.dur, Math.min(max, o.dur + delta)));
    }
  } }
  for (const o of f.track.clips) if (o !== c && o.start >= end0 - T.EPS) o.start = r6(o.start + delta);
  f.track.clips.splice(f.index + 1, 0, ...parts.slice(1));
  for (const tr of p.transitions) if (tr.a === c.id) tr.a = parts[n - 1].id;
  T.validTransitions(p); return parts.map((x) => x.id);
}
