// (v380) The simple editor's edits. An edit is one change made to some seconds of a video on the main track: a new light, another
// camera, another place… It never touches the clip under it: its picture is a clip of its own on a track above, so it can be hidden,
// swapped for another version, stacked under a second edit or thrown away, and the professional editor and every export simply see
// one more clip. The edit is tied to the video's OWN seconds (not to the timeline's), so cutting, deleting and re-timing the main
// track carries it along. Everything lives in `project.room380`; `sync380` puts the clips where the edits say.
import { duration, findClip, split } from "./timeline";
import { emptyProject, track as mkTrack, uid } from "./defaults";
import { spineOf } from "./anchors";
import type { Asset, Id, Keyframe, MediaClip, Project } from "./schema";

/** a change the device makes by itself, at once (no AI, no credits) */
export interface Free380 { rig?: MediaClip["rig"]; color?: Partial<MediaClip["color"]>; move?: "in" | "out" | "left" | "right" | "up" | "down"; amount?: number; zoom?: { scale: number; x: number; y: number } }
/** one finished picture for an edit. clip: starts at second 0 of the timeline and shows the source seconds s … e; for an AI version
 *  its file is the whole video with those seconds changed, so the same source seconds are the same moments */
export interface Ver380 { id: Id; s: number; e: number; clip: MediaClip; free?: Free380 | null; at: number; name?: string }
export interface Edit380 { id: Id; tool: string; asset: Id; s: number; e: number; opt: Record<string, unknown>; vers: Ver380[]; cur: Id | null; hidden?: boolean; clip?: Id | null; dirty?: boolean }
export interface Room380 { edits: Edit380[]; tracks: Id[]; demo?: string | null; kept?: boolean }
export type WithRoom = Project & { room380?: Room380 };

const E = 1e-3, r4 = (n: number) => Math.round(n * 1e4) / 1e4;
export const roomOf = (p: Project): Room380 => (p as WithRoom).room380 || { edits: [], tracks: [] };
export function room(p: Project): Room380 { const q = p as WithRoom; if (!q.room380 || !Array.isArray(q.room380.edits)) q.room380 = { edits: [], tracks: [] }; return q.room380; }
/** the cuts of the main track an edit can be made on: a video that plays forwards */
export const cuts380 = (p: Project): MediaClip[] => (spineOf(p)?.clips || []).filter((c): c is MediaClip => c.type === "media" && p.assets[c.asset]?.kind === "video" && !c.reverse && c.freeze == null);
const srcEnd = (c: MediaClip) => c.in + c.dur * c.speed;
/** the main clip an edit sits on: the one that shows the middle of its seconds (else any it still overlaps) */
export function hostOf(p: Project, e: Pick<Edit380, "asset" | "s" | "e">): MediaClip | null {
  const l = cuts380(p).filter((c) => c.asset === e.asset), m = (e.s + e.e) / 2;
  return l.find((c) => m >= c.in - E && m < srcEnd(c) + E) || l.find((c) => Math.min(e.e, srcEnd(c)) - Math.max(e.s, c.in) > 0.1) || null;
}
/** the stretch of the main track around a clip where the same video runs on without a jump (cuts that were only split) */
export function runOf(p: Project, c: MediaClip): { t0: number; t1: number; s: number; e: number } {
  const l = spineOf(p)!.clips as MediaClip[]; let i = l.findIndex((x) => x.id === c.id), j = i;
  const joins = (a: MediaClip, b: MediaClip) => a && b && a.type === "media" && b.type === "media" && a.asset === b.asset && Math.abs(a.speed - b.speed) < E && Math.abs(srcEnd(a) - b.in) < 0.02 && Math.abs(a.start + a.dur - b.start) < 0.02 && !b.reverse && b.freeze == null;
  while (i > 0 && joins(l[i - 1], l[i])) i--; while (j < l.length - 1 && joins(l[j], l[j + 1])) j++;
  return { t0: l[i].start, t1: l[j].start + l[j].dur, s: l[i].in, e: srcEnd(l[j]) };
}
/** where an edit is on the timeline now, or null when its seconds were cut out of the video */
export function rangeOf(p: Project, e: Pick<Edit380, "asset" | "s" | "e">): [number, number] | null {
  const c = hostOf(p, e); if (!c) return null; const r = runOf(p, c), at = (x: number) => c.start + (x - c.in) / c.speed;
  const a = Math.max(r.t0, at(e.s)), b = Math.min(r.t1, at(e.e)); return b - a > 0.05 ? [r4(a), r4(b)] : null;
}
/** timeline seconds → the source seconds of the video under them (kept inside one unbroken stretch) */
export function sourceRange(p: Project, a: number, b: number): { asset: Id; s: number; e: number } | null {
  const m = (a + b) / 2, c = cuts380(p).find((x) => m >= x.start - E && m < x.start + x.dur + E) || cuts380(p).find((x) => a < x.start + x.dur && b > x.start); if (!c) return null;
  const r = runOf(p, c), at = (t: number) => c.in + (t - c.start) * c.speed; return { asset: c.asset, s: r4(Math.max(r.s, at(Math.max(a, r.t0)))), e: r4(Math.min(r.e, at(Math.min(b, r.t1)))) };
}
/** which row each edit is on (0 = just over the video): over every earlier edit it shares seconds with */
export function rows380(p: Project): Map<Id, number> {
  const out = new Map<Id, number>(), seen: [Edit380, [number, number]][] = [];
  for (const e of roomOf(p).edits) { const r = rangeOf(p, e); if (!r) continue; let k = 0;
    for (const [f, g] of seen) if (r[0] < g[1] - E && g[0] < r[1] - E) k = Math.max(k, out.get(f.id)! + 1);
    out.set(e.id, k); seen.push([e, r]); }
  return out;
}
/** a piece of a clip, its keyframes and fades cut to fit (the timeline's own split does the work, on a scratch project) */
export function piece380(p: Project, clip: MediaClip, t0: number, t1: number): MediaClip {
  const q = emptyProject({ fps: p.fps, magnetic: false }); q.assets = p.assets; const tr = mkTrack("video", "x"); const c = structuredClone(clip); delete c.anchor; tr.clips = [c]; q.tracks = [tr];
  let id = c.id; if (t0 > c.start + E) { const b = split(q, id, t0); if (b) id = b.id; }
  if (t1 < findClip(q, id)!.clip.start + findClip(q, id)!.clip.dur - E) split(q, id, t1);
  return structuredClone(findClip(q, id)!.clip) as MediaClip;
}
/** what an edit is made from: the highest finished edit under it that covers all its seconds, else the video itself.
 *  The answer starts at second 0 and shows exactly s … e */
export function under380(p: Project, e: Pick<Edit380, "asset" | "s" | "e"> & { id?: Id }): MediaClip | null {
  const r = rangeOf(p, e), host = hostOf(p, e); if (!r || !host) return null; const rows = rows380(p), me = e.id ? rows.get(e.id) ?? Infinity : Infinity; let best: { c: MediaClip; k: number } | null = null;
  for (const x of roomOf(p).edits) { if (x.id === e.id || x.hidden || !x.clip || x.asset !== e.asset) continue; const k = rows.get(x.id) ?? -1, f = findClip(p, x.clip); if (!f || k >= me || k < 0) continue;
    if (f.clip.start <= r[0] + 0.05 && f.clip.start + f.clip.dur >= r[1] - 0.05 && (!best || k > best.k)) best = { c: f.clip as MediaClip, k }; }
  let src = best?.c;
  if (!src) { const run = runOf(p, host); src = { ...structuredClone(host), start: run.t0, dur: run.t1 - run.t0, in: run.s };
    if (run.t0 < host.start - E || run.t1 > host.start + host.dur + E) src.keyframes = {}; }   // (over several cuts: only what they share)
  const c = piece380(p, src, r[0], r[1]); c.start = 0; delete c.was; return c;
}
const MOVE = (c: MediaClip, mv: NonNullable<Free380["move"]>, amount: number) => {
  const d = Math.max(0.2, c.dur), s = c.transform.scale || 1, big = s * (1 + amount), x = c.transform.x || 0, y = c.transform.y || 0, sh = amount / 2.5;
  const kk = (a: number, b: number): Keyframe[] => [{ t: 0, v: r4(a), ease: "easeInOut" }, { t: d, v: r4(b), ease: "easeInOut" }], k = c.keyframes; delete k.scale; delete k.x; delete k.y;
  if (mv === "in") k.scale = kk(s, big); else if (mv === "out") k.scale = kk(big, s);
  else { k.scale = kk(big, big); if (mv === "left") k.x = kk(x + sh, x - sh); if (mv === "right") k.x = kk(x - sh, x + sh); if (mv === "up") k.y = kk(y + sh, y - sh); if (mv === "down") k.y = kk(y - sh, y + sh); }
};
export function applyFree380(c: MediaClip, f: Free380): MediaClip {
  if (f.rig) c.rig = structuredClone(f.rig); if (f.color) c.color = { ...c.color, ...f.color };
  if (f.zoom) { c.transform = { ...c.transform, ...f.zoom }; delete c.keyframes.scale; delete c.keyframes.x; delete c.keyframes.y; }
  if (f.move) MOVE(c, f.move, f.amount ?? 0.18); return c;
}
/** a version from the clip under it: another file (AI) or a change drawn on the device (free) */
export function version380(p: Project, e: Edit380, o: { asset?: Asset; free?: Free380 | null; id?: Id; name?: string; s?: number; en?: number }): Ver380 | null {
  const s = o.s ?? e.s, en = o.en ?? e.e, base = under380(p, { id: e.id, asset: e.asset, s, e: en }); if (!base) return null; let c = base;
  if (o.asset) { p.assets[o.asset.id] = o.asset; c.asset = o.asset.id; }
  if (o.free) c = applyFree380(c, o.free);
  c.muted = true; c.volume = 0; c.fadeIn = 0; c.fadeOut = 0; delete c.anchor; c.link = null;
  return { id: o.id || uid("v"), s, e: en, clip: c, free: o.free || null, at: Date.now(), name: o.name };
}
export function addEdit380(p: Project, tool: string, a: number, b: number, opt: Record<string, unknown> = {}): Edit380 | null {
  const r = sourceRange(p, a, b); if (!r || r.e - r.s < 0.2) return null; const e: Edit380 = { id: uid("e"), tool, ...r, opt, vers: [], cur: null }; room(p).edits.push(e); return e;
}
export function putVersion380(p: Project, id: Id, v: Ver380) { const e = room(p).edits.find((x) => x.id === id); if (!e) return; e.vers = [...e.vers.filter((x) => x.id !== v.id), v].slice(-12); e.cur = v.id; e.hidden = false; e.dirty = false; }
const drop = (p: Project, id?: Id | null) => { if (!id) return; for (const t of p.tracks) { const n = t.clips.length; t.clips = t.clips.filter((c) => c.id !== id); if (t.clips.length !== n) p.transitions = p.transitions.filter((x) => x.a !== id && x.b !== id); } };
export function removeEdit380(p: Project, id: Id) { const R = room(p), e = R.edits.find((x) => x.id === id); if (!e) return; drop(p, e.clip); R.edits = R.edits.filter((x) => x !== e); }
/** the edits still there: one whose clip was deleted in the professional editor is gone too */
export const live380 = (p: Project): Edit380[] => roomOf(p).edits.filter((e) => rangeOf(p, e) && (!e.cur || e.hidden || !e.clip || !!findClip(p, e.clip)));
/** put every edit's clip where the edit says: its seconds, its version, its row (tracks of their own just above the main one) */
export function sync380(p: Project) {
  const R = room(p), sp = spineOf(p); if (!sp) return; const keep = new Set(live380(p).map((e) => e.id));
  for (const e of R.edits) if (!keep.has(e.id)) drop(p, e.clip);
  R.edits = R.edits.filter((e) => keep.has(e.id));
  const rows = rows380(p), want: [number, MediaClip][] = [];
  for (const e of R.edits) {
    drop(p, e.clip); const v = e.vers.find((x) => x.id === e.cur) || null, host = hostOf(p, e), r = rangeOf(p, e); if (!v || !host || !r || e.hidden) { e.clip = null; continue; }
    const at = (x: number) => host.start + (x - host.in) / host.speed, a = Math.max(r[0], at(v.s)), b = Math.min(r[1], at(v.e));
    if (b - a < 0.1) { e.cur = null; e.dirty = true; e.clip = null; continue; }
    const full: MediaClip = { ...structuredClone(v.clip), start: r4(at(v.s)), dur: r4((v.e - v.s) / host.speed), speed: host.speed }; const c = piece380(p, full, a, b);
    c.id = e.clip = e.clip || uid("c"); c.name = v.name || c.name; want.push([rows.get(e.id) || 0, c]);
  }
  const ids = new Set(p.tracks.map((t) => t.id)); let tr = R.tracks.filter((id) => ids.has(id) && id !== sp.id);
  const n = want.length ? Math.max(...want.map((x) => x[0])) + 1 : 0;
  for (let k = tr.length; k < n; k++) { const t = mkTrack("video", "E" + (k + 1)); p.tracks.splice(p.tracks.findIndex((x) => x.id === (k ? tr[k - 1] : sp.id)), 0, t); tr.push(t.id); }
  for (const [k, c] of want) { const t = p.tracks.find((x) => x.id === tr[k])!; t.clips.push(c); t.clips.sort((x, y) => x.start - y.start); }
  const empty = tr.filter((id) => !p.tracks.find((t) => t.id === id)!.clips.length); p.tracks = p.tracks.filter((t) => !empty.includes(t.id)); R.tracks = tr.filter((id) => !empty.includes(id));
}
/** the project without its edits — the "before" picture */
export function before380(p: Project): Project { const ids = new Set(roomOf(p).edits.map((e) => e.clip).filter(Boolean)); return ids.size ? { ...p, tracks: p.tracks.map((t) => (t.clips.some((c) => ids.has(c.id)) ? { ...t, clips: t.clips.filter((c) => !ids.has(c.id)) } : t)) } : p; }
export const len380 = (p: Project) => { const c = spineOf(p)?.clips || []; return Math.max(duration(p), c.length ? c[c.length - 1].start + c[c.length - 1].dur : 0); };
