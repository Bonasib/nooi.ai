// What a sound does, moment by moment, kept in the project as numbers: how strong its bass, its voice, its bright part and the whole of it
// are, when something strikes, and its beats. Formulas read it (bass(), voice(), treble(), loud(), hit(), beats()) and every layer can react
// to it (`react`), the same in the preview, the export and on the server.
import { z } from "zod";
const B64 = z.string().max(60_000).regex(/^[A-Za-z0-9+/=]*$/, "numbers as base64");
export const RHYTHM_RATE = 30;
export const Rhythm = z.strictObject({ /** the sound it was read from; it moves with that sound on the timeline */ asset: z.string().min(1).max(120), bass: B64, voice: B64, treble: B64, loud: B64, /** seconds of the sound at which something strikes */ hits: z.array(z.number().min(0).max(36_000)).max(6000), beats: z.array(z.number().min(0).max(36_000)).max(6000), bpm: z.number().min(0).max(400).default(0) });
export type RhythmT = z.infer<typeof Rhythm>;
export const RHYTHM_PARTS = ["bass", "voice", "treble", "loud", "hit", "beats"] as const; export type RhythmPart = (typeof RHYTHM_PARTS)[number];
/** What a layer can do with it (motion-engine/src/react.ts). */
export const REACTIONS = ["expand", "contract", "swell", "breathe", "pull", "press", "widen", "drag", "bend", "twist", "lean", "wave", "turn", "swing", "tilt", "near", "apart", "shake", "shape", "texture", "recolour", "vivid", "brush", "paint", "letters", "grow", "glow", "flash"] as const; export type Reaction = (typeof REACTIONS)[number];
export const React = z.strictObject({ kind: z.enum(REACTIONS), /** the part of the sound it follows */ to: z.enum(RHYTHM_PARTS).default("bass"), /** how strongly (1 = as it is meant) */ much: z.number().min(0).max(4).default(1), /** seconds behind the sound */ late: z.number().min(0).max(4).default(0) }); export type ReactT = z.infer<typeof React>;
// ---- the moment that is being drawn
interface Read { bass: Uint8Array; voice: Uint8Array; treble: Uint8Array; loud: Uint8Array; hits: readonly number[]; beats: readonly number[] }
const read = new WeakMap<RhythmT, Read>(), bytes = (s: string) => { const b = atob(s), o = new Uint8Array(b.length); for (let i = 0; i < o.length; i++) o[i] = b.charCodeAt(i); return o; };
let R: Read | null = null, NOW = 0;
/** From here on formulas speak of this second of the film, and of the sound that is heard in it. */
export function setMoment(t: { rhythm?: RhythmT | undefined; audio: readonly { asset: string; startFrame: number; fromSeconds: number }[] } | null, seconds: number, fps: number): void { const r = t?.rhythm; if (!r) { R = null; NOW = seconds; return; } let x = read.get(r); if (!x) read.set(r, (x = { bass: bytes(r.bass), voice: bytes(r.voice), treble: bytes(r.treble), loud: bytes(r.loud), hits: r.hits, beats: r.beats })); R = x; const a = t!.audio.find((q) => q.asset === r.asset); NOW = seconds - (a ? a.startFrame / fps - a.fromSeconds : 0); }
export const momentKey = (): string => (R ? NOW.toFixed(3) : "-");
const last = (l: readonly number[], t: number): number => { let a = 0, b = l.length; while (a < b) { const m = (a + b) >> 1; if (l[m]! <= t) a = m + 1; else b = m; } return a - 1; };
/** 0 … 1: how strong a part of the sound is, so many seconds ago. */
export function heard(part: RhythmPart, ago = 0, fall = 7): number { if (!R) return 0; const t = NOW - ago + 1e-6; if (part === "hit") { const i = last(R.hits, t); return i < 0 ? 0 : Math.exp(-(t - R.hits[i]!) * fall); } if (part === "beats") { const l = R.beats, i = last(l, t); if (i < 0) return 0; const next = l[i + 1] ?? l[i]! + (i ? l[i]! - l[i - 1]! : 0.5); return i + Math.min(1, (t - l[i]!) / Math.max(1e-3, next - l[i]!)); } const q = R[part], x = t * RHYTHM_RATE; if (x < 0 || x >= q.length) return 0; const i = Math.floor(x), k = x - i; return ((q[i] ?? 0) * (1 - k) + (q[i + 1] ?? q[i] ?? 0) * k) / 255; }
