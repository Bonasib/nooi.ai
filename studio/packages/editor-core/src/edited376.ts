// (v376) Which clips on the timeline were edited: each of them gets a green strip under it. "Edited" = something about the clip
// itself was changed (its picture or sound, colour, effects, size and place in the frame, speed, volume, words, keyframes, a new
// version made by the AI…). Where it sits and how long it is — moving, trimming, splitting — is not an edit: in a montage every
// clip is trimmed, and a strip under all of them would say nothing.
// The first change to a clip notes how it was (`was`), so putting everything back takes the strip away again, and so does undo.
import type { Clip, MediaClip, Project } from "./schema";
import { color0 } from "./defaults";

const SKIP = new Set(["id", "start", "dur", "in", "name", "anchor", "link", "backdrop", "twin", "split", "vers375", "orig359", "trSfx334", "track", "nested", "steadyOf", "was", "asset"]);
// one way to write a value: keys in order, "not there", null, false, 0 and empty all the same
function plain(v: unknown): unknown {
  if (typeof v === "number") return Math.round(v * 1e4) / 1e4;
  if (Array.isArray(v)) return v.map(plain);
  if (v && typeof v === "object") { const o: Record<string, unknown> = {}; for (const k of Object.keys(v).sort()) { if (k === "id") continue; const x = plain((v as Record<string, unknown>)[k]); if (!x || (typeof x === "object" && !Object.keys(x as object).length)) continue; o[k] = x; } return o; }
  return v ?? null;
}
function hash(s: string) { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } return ((a ^ (a >>> 15)) >>> 0).toString(36) + ((b ^ (b >>> 13)) >>> 0).toString(36); }
const memo = new WeakMap<Clip, string>();
const look = (c: Clip) => { const o: Record<string, unknown> = {}; for (const k of Object.keys(c)) if (!SKIP.has(k)) o[k] = (c as unknown as Record<string, unknown>)[k]; if (c.type === "media" && c.track?.lock) o.lock = c.track.lock; return hash(JSON.stringify(plain(o))); };
const lookOf = (c: Clip) => { let h = memo.get(c); if (h == null) memo.set(c, (h = look(c))); return h; };   // only for a clip of a finished state (it never changes again)
const fileOf = (c: Clip) => (c.type === "media" ? c.asset : "");

/** after an edit: a clip changed for the first time remembers how it was. `before` is the state the edit started from. */
export function noteEdits(before: Project, after: Project) {
  if (before === after) return; const old = new Map<string, Clip>(); for (const t of before.tracks) for (const c of t.clips) old.set(c.id, c);
  for (const t of after.tracks) for (const c of t.clips) { const o = c.was ? null : old.get(c.id); if (!o || o === c) continue; const h = lookOf(o); if (h !== look(c) || fileOf(o) !== fileOf(c)) c.was = { a: fileOf(o), h }; }
}

const C0 = JSON.stringify(plain(color0()));
/** a clip that already carries an edit whatever its past is (projects from before this version, and clips an agent made with one) */
function touched(c: MediaClip) {
  const o = c as MediaClip & { orig359?: string }; const v = c.vers375?.[0];
  return c.speed !== 1 || c.reverse || c.freeze != null || c.effects.length > 0 || !!c.lut || !!c.afx || !!c.rig?.on || !!c.cmask?.on || !!c.matte || !!c.denoise || !!c.choppy || !!c.fillBg || !!c.steadyOf || !!c.track?.lock || !!c.adjust || c.blend !== "normal"
    || c.transform.flipH || c.transform.flipV || c.transform.crop.some((x) => x) || Object.values(c.keyframes).some((l) => l && l.length) || !!(o.orig359 && o.orig359 !== c.asset) || !!(v && v.asset !== c.asset) || JSON.stringify(plain(c.color)) !== C0;
}
export function isEdited(c: Clip): boolean {
  if (c.was && (c.was.h !== look(c) || c.was.a !== fileOf(c))) return true;
  return c.type === "media" && touched(c);
}
/** cutting a clip takes the fade off the cut side: that alone doesn't make its pieces "edited" */
export function keepPlain(c: Clip, wasEdited: boolean) { if (!wasEdited) c.was = { a: fileOf(c), h: look(c) }; }
