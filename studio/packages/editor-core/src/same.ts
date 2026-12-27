// (v357) The same file is never in the library twice: a file is "the same" when its name (without the extension) and its size in
// bytes match one already there. Importing it again reuses that asset (no new copy, no new upload), and a project saved before
// this — where a made sound or a dropped file was brought in several times — has its copies merged into one asset when it opens.
import type { Asset, Clip, Project } from "./schema";

/** the key two files share when they are the same file */
export const sameKey = (name: string, size: number | undefined | null, kind?: string) =>
  size && size > 0 ? (kind || "") + "|" + String(name).replace(/\.[A-Za-z0-9]{1,5}$/, "").slice(0, 80).trim().toLowerCase() + "|" + size : "";

/** the asset already in the library for this file (name + size), if any — offline assets (waiting for their file) don't count */
export function sameAsset(assets: Record<string, Asset> | Asset[], name: string, size: number, kind?: string): Asset | null {
  const k = sameKey(name, size, kind); if (!k) return null;
  for (const a of Array.isArray(assets) ? assets : Object.values(assets)) if (!(a.offline && !a.src) && sameKey(a.name, a.size, kind ? a.kind : undefined) === k) return a;
  return null;
}

/** merge copies of the same file into one asset (the first one, preferring one already on the server); every clip, LUT and steady
 *  source pointing at a copy points at the kept one. Returns how many copies were removed (0 = nothing changed). Mutates `p`. */
export function mergeSameAssets(p: Project): number {
  const groups = new Map<string, Asset[]>();
  for (const a of Object.values(p.assets)) { if (a.offline && !a.src) continue; const k = sameKey(a.name, a.size, a.kind); if (!k) continue; const g = groups.get(k); g ? g.push(a) : groups.set(k, [a]); }
  const to = new Map<string, string>();
  for (const g of groups.values()) {
    if (g.length < 2) continue;
    const keep = g.find((a) => !String(a.src || "").startsWith("local:")) || g.slice().sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))[0];
    for (const a of g) if (a !== keep) { to.set(a.id, keep.id); if (!keep.thumb && a.thumb) keep.thumb = a.thumb; if (!keep.waveform && a.waveform) keep.waveform = a.waveform; if (!keep.strip && a.strip) keep.strip = a.strip; }
  }
  if (!to.size) return 0;
  const fix = (c: Clip) => {
    if (c.type !== "media") return;
    if (c.was && to.has(c.was.a)) c.was = { ...c.was, a: to.get(c.was.a)! };
    if (to.has(c.asset)) c.asset = to.get(c.asset)!;
    if (c.lut?.asset && to.has(c.lut.asset)) c.lut = { ...c.lut, asset: to.get(c.lut.asset)! };
    if (c.steadyOf && to.has(c.steadyOf)) c.steadyOf = to.get(c.steadyOf)!;
    if (c.nested) for (const t of c.nested.tracks) t.clips.forEach(fix);
  };
  for (const t of p.tracks) t.clips.forEach(fix);
  for (const e of (p as import("./room380").WithRoom).room380?.edits || []) { if (to.has(e.asset)) e.asset = to.get(e.asset)!; for (const v of e.vers) fix(v.clip); }   // (v380) the simple editor's edits and their versions
  for (const id of to.keys()) delete p.assets[id];
  return to.size;
}
