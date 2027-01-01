// What a transition sounds like. A hit falls on its strongest moment; a long sound (fire, water, a zip) lasts as long as the picture changes.
import type { Cue } from "./blocks.ts"; import { MIXES, type MixKind } from "./mix.ts";
/** [sound, loudness, where in the change its hit falls (0 … 1)] or, for a long one, [sound, loudness, "over", from which second of the file] */
type S = readonly [string, number, number] | readonly [string, number, "over", number];
const OVER: Partial<Record<MixKind, number>> = { curtain: 0.75, drapes: 0.35, page: 0, folds: 2.6, burn: 1, melt: 0, blueprint: 0, scan: 0, tiles: 0.1, blind: 0 }, AT: Partial<Record<MixKind, number>> = { shatter: 0.14, ripple: 0.06, ink: 0.15, portal: 0.1, doors: 0.35, frost: 0.05, behind: 0.6, smoke: 0.1, mosh: 0.05, leak: 0.5, liquid: 0.1, flow: 0.05, rip: 0.24, sheet: 0.1, toss: 0.3 };
const PLAIN: Record<string, S> = { push: ["m-whoosh-fast", -6, 0.35], cover: ["m-whoosh-fast", -7, 0.35], uncover: ["m-whoosh-slow", -7, 0.4], whip: ["m-whoosh-hard", -4, 0.45], zoom: ["m-zip-in", -6, 0.5], spin: ["m-spin", -7, 0.4], flip: ["m-swish", -4, 0.5], stretch: ["m-spring", -8, 0.4], wipe: ["m-swish", -5, 0.4], iris: ["camera", -5, 0.5], clock: ["m-swish", -6, 0.4], blinds: ["ratchet", -9, "over", 0], bars: ["m-swish", -4, 0.35], checker: ["cards", -5, "over", 0.1], dissolve: ["m-dissolve", -8, 0.05], halftone: ["ui-pop", -8, 0.4], torn: ["paper-cut", -3, 0.2], blur: ["m-whoosh-slow", -10, 0.5], glitch: ["ui-glitch", -4, 0.1], crossfade: ["m-shimmer", -14, 0.1],
  slide: ["m-swish", -7, 0.3], push_in: ["m-swish", -7, 0.3], rise: ["m-swish", -9, 0.3], pop: ["m-pop", -7, 0.2], drop: ["thump", -7, 0.6], roll: ["m-spin", -10, 0.4], swing: ["swing", -9, 0.3], squash: ["m-bounce", -9, 0.2], draw: ["marker", -9, "over", 0.1] };
/** A transition's own sounds: `f` counted from its first frame. */
export function transitionCues(kind: string, frames: number, fps: number): Cue[] {
  const m = (MIXES as Record<string, { sound: readonly [string, number] }>)[kind], k = kind as MixKind, s: S | undefined = m ? (OVER[k] !== undefined ? [m.sound[0], m.sound[1], "over", OVER[k]!] : [m.sound[0], m.sound[1], AT[k] ?? 0.4]) : PLAIN[kind]; if (!s) return [];
  return [s[2] === "over" ? { f: 0, id: s[0], db: s[1], from: s[3]!, seconds: +(frames / fps + 0.2).toFixed(3) } : { f: Math.round(frames * s[2]), id: s[0], db: s[1] }];
}
