// How a layer comes and goes, and how one gives way to the next. Pure numbers: a move, a fade, a soft focus, or how much of it is uncovered.
import type { Appear, AppearInput, Layer } from "@forge/contracts"; import { clamp, ease, type Mat, move, mul, size, spring, turn } from "./math.ts";
type Kind = Appear["kind"];
/** [English, Arabic, does it have a direction, the direction it takes by itself] */
export const APPEARS: Record<Kind, readonly [string, string, boolean, number]> = { fade: ["Fade", "تلاشٍ", false, 0], slide: ["Slide", "انزلاق", true, 270], push: ["Push", "دفع كامل", true, 180], rise: ["Rise", "صعود", true, 270], pop: ["Pop", "قفز", false, 0], zoom: ["Zoom", "تكبير", false, 0], drop: ["Drop", "سقوط", true, 90], spin: ["Spin", "دوران", false, 0], roll: ["Roll in", "تدحرج", true, 0], flip: ["Flip", "انقلاب", true, 0], swing: ["Swing", "تأرجح", true, 90], stretch: ["Stretch", "تمدد", true, 0], squash: ["Squash", "انضغاط", true, 90], whip: ["Whip", "خطفة سريعة", true, 180], blur: ["Out of focus", "من ضبابية", false, 0], glitch: ["Glitch", "تشويش", false, 0], wipe: ["Wipe", "مسح", true, 0], iris: ["Iris", "دائرة تفتح", false, 0], clock: ["Clock", "عقرب ساعة", false, 0], blinds: ["Blinds", "ستائر", true, 90], bars: ["Bars", "أعمدة متتابعة", true, 90], checker: ["Tiles", "مربعات", false, 0], dissolve: ["Dissolve", "ذوبان", false, 0], halftone: ["Halftone", "تنقيط", false, 0], torn: ["Torn paper", "ورق ممزق", true, 0], draw: ["Draws itself", "يرسم نفسه", false, 0] };
const UNCOVER = ["wipe", "iris", "clock", "blinds", "bars", "checker", "dissolve", "halftone", "torn"] as const;
/** What is uncovered of a layer: `k` 0 nothing … 1 all of it. */
export interface Uncover { kind: number; k: number; angle: number; soft: number; n: number; out: boolean }
export interface Coming { /** before the layer's own place, in the picture */ over: Mat; /** round the layer's anchor */ own: Mat; opacity: number; tilt: [number, number]; blur: number; smear: [number, number]; glitch: number; uncover: Uncover[]; drawn: number }
const EASY: Partial<Record<Kind, Appear["ease"]>> = { fade: "linear", drop: "bounceOut", glitch: "linear", clock: "easeInOut", dissolve: "linear", halftone: "easeInOut", torn: "easeInOut", draw: "easeInOut", blinds: "easeInOut", bars: "easeInOut", checker: "easeInOut", blur: "easeInOut", iris: [0.6, 0, 0.1, 1], wipe: [0.6, 0, 0.1, 1], push: [0.7, 0, 0.1, 1], whip: [0.5, 0, 0.05, 1] }, SPRUNG: Partial<Record<Kind, { stiffness: number; damping: number }>> = { pop: { stiffness: 230, damping: 14 }, squash: { stiffness: 260, damping: 11 }, stretch: { stiffness: 190, damping: 15 }, swing: { stiffness: 120, damping: 8 } };
/** How far it has come (0 … 1, a spring goes a little past) at `f` frames after it begins. */
const far = (a: Appear, f: number, fps: number, out: boolean) => { const x = clamp((f - (out ? 0 : a.delay)) / a.frames); if (out) { const e = a.ease ?? "easeIn"; return ease(e, x); } const s = a.spring ?? (a.ease ? undefined : SPRUNG[a.kind]); if (s) { const T = a.frames / fps, g = spring(s), rest = 4.6 / ((s.damping ?? 14) / (2 * ("mass" in s ? ((s as { mass?: number }).mass ?? 1) : 1))); return x >= 1 ? 1 : g(x * Math.max(T, 0.01) * Math.max(1, rest / Math.max(T, 0.01))); } return ease(a.ease ?? EASY[a.kind] ?? [0.16, 1, 0.3, 1], x); };
/** Where a layer is in its coming and going at its own frame. null when it is simply there. */
export function comingAt(l: Layer, local: number, fps: number, W: number, H: number): Coming | null {
  if (!l.enter && !l.exit) return null; const c: Coming = { over: move(0, 0), own: move(0, 0), opacity: 1, tilt: [0, 0], blur: 0, smear: [0, 0], glitch: 0, uncover: [], drawn: 1 }; let any = false;
  const one = (a: Appear, p: number, out: boolean) => { if (p === 1) return; if (a.kind === "draw" && l.type !== "shape") a = { ...a, kind: "wipe", angle: a.angle ?? (l.type === "text" && /[\u0590-\u08ff]/.test(l.text) ? 180 : 0) }; any = true; const q = 1 - p, k = a.amount, D = APPEARS[a.kind], deg = a.angle ?? D[3], r = (deg * Math.PI) / 180, s = out ? 1 : -1, dx = Math.cos(r) * s, dy = Math.sin(r) * s, seen = clamp(p * 1.6), shift = (m: number) => { c.over = mul(move(dx * m * q, dy * m * q), c.over); }, own = (m: Mat) => { c.own = mul(c.own, m); }, along = (x: number, y: number) => own(mul(mul(turn(deg), size(x, y)), turn(-deg)));
    switch (a.kind) {
      case "fade": c.opacity *= clamp(p); break; case "slide": shift(Math.min(W, H) * 0.22 * k); c.opacity *= seen; break; case "rise": shift(Math.min(W, H) * 0.07 * k); c.opacity *= seen; break;
      case "push": shift((Math.abs(dx) * W + Math.abs(dy) * H) * k); break; case "whip": shift((Math.abs(dx) * W + Math.abs(dy) * H) * 1.05 * k); c.smear = [Math.min(260, 900 * q * p * k + 60 * q), deg]; break;
      case "drop": shift((Math.abs(dx) * W + Math.abs(dy) * H) * 0.75 * k); c.opacity *= clamp(p * 6 + (out ? 0 : 0.2)); break;
      case "pop": { const z = Math.max(0.001, 1 - q * k); own(size(z, z)); c.opacity *= clamp(p * 5); break; } case "zoom": { const z = Math.exp(q * (out ? 1.1 : -1.1) * k); own(size(z, z)); c.opacity *= clamp(p * 1.4); c.blur += 26 * q * k; break; }
      case "spin": { const z = Math.max(0.001, 1 - q * 0.9); own(mul(turn(-200 * q * k * -s), size(z, z))); c.opacity *= clamp(p * 3); break; } case "roll": shift(Math.min(W, H) * 0.7 * k); own(turn((dx > 0 ? -1 : 1) * 300 * q * k * s * -s)); c.opacity *= clamp(p * 3); break;
      case "flip": c.tilt[0] += -dy * 92 * q * k; c.tilt[1] += -dx * 92 * q * k; c.opacity *= clamp(p * 4); break; case "swing": own(turn(38 * q * k)); c.tilt[0] += 40 * q * k; c.opacity *= clamp(p * 4); break;
      case "stretch": { const z = Math.max(0.01, 1 - q); along(1 + 2.4 * q * k, Math.max(0.02, z)); c.opacity *= clamp(p * 5); break; } case "squash": { const z = Math.max(0.02, 1 - q * k); along(z, 1 + 0.6 * q * k); c.opacity *= clamp(p * 8); break; }
      case "blur": c.blur += 42 * q * k; c.opacity *= clamp(p * 1.3); break; case "glitch": c.glitch = Math.max(c.glitch, clamp(q * 1.4 * k)); c.opacity *= p < 0.001 ? 0 : 1; break; case "draw": c.drawn *= clamp(p); break;
      default: c.uncover.push({ kind: (UNCOVER as readonly string[]).indexOf(a.kind), k: clamp(p), angle: deg, soft: a.soft, n: a.count, out }); } };
  if (l.enter) one(l.enter, far(l.enter, local - (l.inFrame - l.start), fps, false), false); if (l.exit) { const a = l.exit; one(a, 1 - far(a, local - (l.outFrame - l.start - a.frames - a.delay), fps, true), true); } return any ? c : null;
}
/** Something is still coming or going (so a still picture of it won't do). */
export const settled = (l: Layer, local: number): boolean => (!l.enter || local - (l.inFrame - l.start) >= l.enter.frames + l.enter.delay) && (!l.exit || local < l.outFrame - l.start - l.exit.frames - l.exit.delay);
type Pair = { out: AppearInput; in: AppearInput; /** the one that goes lies on top */ over?: boolean };
/** From one layer to the next: [English, Arabic, has a direction, how the first goes and the second comes]. */
/* (a second one that starts where the first ends begins a frame sooner: never an empty frame between them) */
export const TRANSITIONS: Record<string, readonly [string, string, boolean, (n: number, angle?: number) => Pair]> = {
  crossfade: ["Crossfade", "تداخل", false, (n) => ({ out: { kind: "fade", frames: n, ease: "hold" }, in: { kind: "fade", frames: n } })],
  push: ["Push", "دفع", true, (n, a = 180) => ({ out: { kind: "push", frames: n, angle: a, ease: [0.7, 0, 0.1, 1] }, in: { kind: "push", frames: n, angle: a, ease: [0.7, 0, 0.1, 1] } })],
  cover: ["Cover", "تغطية", true, (n, a = 180) => ({ out: { kind: "slide", frames: n, angle: a, ease: "hold" }, in: { kind: "push", frames: n, angle: a } })],
  uncover: ["Uncover", "كشف", true, (n, a = 270) => ({ out: { kind: "push", frames: n, angle: a, ease: [0.7, 0, 0.1, 1] }, in: { kind: "fade", frames: 1 }, over: true })],
  whip: ["Whip pan", "خطفة كاميرا", true, (n, a = 180) => ({ out: { kind: "whip", frames: n, angle: a, ease: [0.6, 0, 0.2, 1] }, in: { kind: "whip", frames: n, angle: a, ease: [0.6, 0, 0.2, 1] } })],
  zoom: ["Zoom through", "عبور بالتكبير", false, (n) => ({ out: { kind: "zoom", frames: n, amount: 1.6, ease: "easeIn" }, in: { kind: "zoom", frames: n, amount: 1.2 }, over: true })],
  spin: ["Spin", "دوران", false, (n) => ({ out: { kind: "spin", frames: n }, in: { kind: "spin", frames: n } })],
  flip: ["Card flip", "قلب بطاقة", true, (n, a = 0) => ({ out: { kind: "flip", frames: Math.max(1, n / 2), delay: Math.max(1, n / 2), angle: a, ease: "easeIn" }, in: { kind: "flip", frames: Math.max(1, n / 2), delay: Math.max(0, n / 2 - 1), angle: a, ease: "easeOut" } })],
  stretch: ["Stretch", "تمدد مطاطي", true, (n, a = 0) => ({ out: { kind: "stretch", frames: Math.max(1, n / 2), delay: Math.max(1, n / 2), angle: a }, in: { kind: "stretch", frames: Math.max(2, n / 2 + 10), delay: Math.max(1, n / 2 - 1), angle: a } })],
  wipe: ["Wipe", "مسح", true, (n, a = 0) => ({ out: { kind: "fade", frames: n, ease: "hold" }, in: { kind: "wipe", frames: n, angle: a } })],
  iris: ["Iris", "دائرة تفتح", false, (n) => ({ out: { kind: "fade", frames: n, ease: "hold" }, in: { kind: "iris", frames: n } })],
  clock: ["Clock", "عقرب ساعة", false, (n) => ({ out: { kind: "fade", frames: n, ease: "hold" }, in: { kind: "clock", frames: n } })],
  blinds: ["Blinds", "ستائر", true, (n, a = 90) => ({ out: { kind: "fade", frames: n, ease: "hold" }, in: { kind: "blinds", frames: n, angle: a, count: 10 } })],
  bars: ["Bars", "أعمدة متتابعة", true, (n, a = 90) => ({ out: { kind: "fade", frames: n, ease: "hold" }, in: { kind: "bars", frames: n, angle: a, count: 7 } })],
  checker: ["Tiles", "مربعات", false, (n) => ({ out: { kind: "fade", frames: n, ease: "hold" }, in: { kind: "checker", frames: n, count: 9 } })],
  dissolve: ["Dissolve", "ذوبان", false, (n) => ({ out: { kind: "fade", frames: n, ease: "hold" }, in: { kind: "dissolve", frames: n } })],
  halftone: ["Halftone", "تنقيط", false, (n) => ({ out: { kind: "fade", frames: n, ease: "hold" }, in: { kind: "halftone", frames: n, count: 26 } })],
  torn: ["Torn paper", "ورق ممزق", true, (n, a = 0) => ({ out: { kind: "fade", frames: n, ease: "hold" }, in: { kind: "torn", frames: n, angle: a } })],
  blur: ["Refocus", "ضبابية بينهما", false, (n) => ({ out: { kind: "blur", frames: n }, in: { kind: "blur", frames: n } })],
  glitch: ["Glitch", "تشويش", false, (n) => ({ out: { kind: "glitch", frames: Math.max(1, n / 2), delay: Math.max(1, n / 2) }, in: { kind: "glitch", frames: Math.max(1, n / 2), delay: Math.max(0, n / 2 - 1) } })],
};
