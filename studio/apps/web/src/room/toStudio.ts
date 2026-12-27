// (v380) An Edit Room project (or one of its examples) as a project of the full editor: the video on the main track, cut where an
// edit begins and ends, each piece showing its edit's file and carrying the free edits over it (light, colours, moves) as ordinary
// settings. An edit that blends in softly lies on a track of its own above. "Back to the original" works on every piece (orig359).
import * as C from "@nooi/editor-core";
import type { Asset, MediaClip, Project } from "@nooi/editor-core";
import type { Free } from "./free";
export interface Piece { a: number; b: number; url?: string; job?: string; name: string; soft?: boolean; free?: Free | null }
export interface RoomLike { name: string; url: string; job?: string; dur: number; w: number; h: number; pieces: Piece[] }   // pieces: bottom first
const r3 = (x: number) => Math.round(x * 1000) / 1000, ease = (x: number) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };
type Pose = [number, number, number, number];   // size, x, y (shares of the frame), turn (degrees)
/** the size a picture needs so that turning it shows no empty corner */
const cover = (deg: number, ar: number) => { const a = Math.abs((deg * Math.PI) / 180), k = Math.max(ar, 1 / ar); return Math.cos(a) + k * Math.sin(a); };
const wave = (t: number, s: number) => Math.sin(t * 1.9 + s) * 0.5 + Math.sin(t * 3.1 + s * 2.3) * 0.32 + Math.sin(t * 5.3 + s * 4.1) * 0.18;
/** where a free move or closer frame has the picture at a share k of its len seconds (ar: the picture's shape) */
function pose(f: Free, k: number, len: number, ar: number): Pose {
  if (f.zoom) { const tl = f.tilt || 0, c = cover(tl, ar), z = f.zoom * c, [u0, v] = f.at || [0.5, 0.42], u = f.flip ? 1 - u0 : u0, room = Math.max(0, z / c - 1) / 2, fit = (q: number) => Math.max(-room, Math.min(room, -(q - 0.5) * z)); return [z, fit(u), fit(v), tl]; }
  const n = f.amount || 0.18, big = 1 + n, sh = n / 2.5, q = f.ease === "steady" ? Math.max(0, Math.min(1, k)) : f.ease === "quick" ? 1 - (1 - Math.max(0, Math.min(1, k))) ** 3 : ease(k), d = 1 - 2 * q, [u, v] = f.at || [0.5, 0.5], on = (s: number): Pose => [s, (0.5 - u) * (s - 1), (0.5 - v) * (s - 1), 0], t = k * len;   // (the camera going left moves the picture right)
  switch (f.to) { case "in": return on(1 + n * q); case "out": return on(big - n * q); case "left": return [big, -sh * d, 0, 0]; case "right": return [big, sh * d, 0, 0]; case "up": return [big, 0, -sh * d, 0]; case "down": return [big, 0, sh * d, 0];
    case "inL": case "inR": { const s = 1 + n * 0.55 + n * 0.75 * q, m = ((s - 1) / 2.4) * (f.to === "inL" ? -1 : 1); return [s, m * d, 0, 0]; }
    case "crash": return on(1 + n * 1.9 * ease((t - Math.min(len * 0.35, 1)) / 0.45));
    case "breath": return on(1 + n * 0.5 * (0.5 - 0.5 * Math.cos((2 * Math.PI * t) / Math.max(3, len / Math.max(1, Math.round(len / 4))))));
    case "hand": { const g = n * 0.16, r = n * 4 * wave(t * 0.8, 5), s = cover(n * 4, ar) + 2 * g + n * 0.1; return [s, g * wave(t, 0), g * wave(t, 2.2), r]; }
    case "roll": { const r = n * 16 * (q - 0.5) * 2; return [cover(n * 16, ar), 0, 0, r]; }
    default: return [1, 0, 0, 0]; }
}
function dress(c: MediaClip, on: Piece[], a: number, b: number, ar: number) {
  const moves = on.filter((x) => x.free!.zoom || x.free!.to); for (const x of on) { if (x.free!.rig) c.rig = structuredClone(x.free!.rig); if (x.free!.color) c.color = { ...c.color, ...x.free!.color }; }
  if (!moves.length) return; if (moves.filter((m) => m.free!.flip).length % 2) c.transform = { ...c.transform, flipH: true };
  const at = (t: number): Pose => moves.reduce<Pose>((p, m) => { const q = pose(m.free!, (t - m.a) / (m.b - m.a), m.b - m.a, ar); return [p[0] * q[0], p[1] * q[0] + q[1], p[2] * q[0] + q[2], p[3] + q[3]]; }, [1, 0, 0, 0]);
  if (moves.every((m) => m.free!.zoom)) { const [s, x, y, rotation] = at(a); c.transform = { ...c.transform, scale: s, x, y, rotation }; return; }
  const wild = moves.some((m) => /^(hand|crash|breath)$/.test(m.free!.to || "")), one = moves.length === 1 && !wild && Math.abs(moves[0].a - a) < 0.002 && Math.abs(moves[0].b - b) < 0.002, n = one ? 1 : Math.max(2, Math.ceil((b - a) * (wild ? 14 : 8))), ks = Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n), ps = ks.map(at);
  (["scale", "x", "y", "rotation"] as const).forEach((k, i) => { if (ps.every((p) => Math.abs(p[i] - ps[0][i]) < 1e-5)) c.transform = { ...c.transform, [k]: ps[0][i] }; else c.keyframes[k] = ps.map((p, j) => ({ t: r3(ks[j] - a), v: Math.round(p[i] * 1e5) / 1e5, ease: one && moves[0].free!.ease !== "steady" ? (moves[0].free!.ease === "quick" ? "easeOut" : "easeInOut") : "linear" })); });
}
export function studioProject(r: RoomLike): Project {
  const sz = r.w / r.h, near = [[1920, 1080], [1080, 1920], [1080, 1080], [1080, 1350], [1440, 1080]].find(([w, h]) => Math.abs(w / h - sz) < 0.03) || [r.w - (r.w % 2), r.h - (r.h % 2)];
  const p = C.emptyProject({ name: r.name, width: near[0], height: near[1] }), mk = (id: string, url: string, name: string, job?: string): Asset => ({ id, kind: "video", name, src: url, duration: r.dur, w: r.w, h: r.h, hasAudio: true, createdAt: Date.now(), ...(job ? { job } : {}) });
  const base = mk("rm0", r.url, r.name, r.job), P = r.pieces; p.assets[base.id] = base; P.forEach((x, i) => { if (x.url) p.assets["rm" + (i + 1)] = mk("rm" + (i + 1), x.url, x.name, x.job); });
  const ts = [...new Set([0, r.dur, ...P.flatMap((x) => [x.a, x.b])].map((t) => r3(Math.max(0, Math.min(r.dur, t)))))].sort((a, b) => a - b), main = p.tracks.filter((t) => t.kind === "video").pop()!;
  /** the stretches of file k (0 = the video itself): [a, b, the free edits over it] */
  const lay = (k: number, soft: boolean) => { const out: MediaClip[] = []; let last: { key: string; c: MediaClip; on: Piece[]; a: number } | null = null; const end = () => { if (last) dress(last.c, last.on, last.a, last.a + last.c.dur, sz); };
    for (let i = 0; i < ts.length - 1; i++) { const a = ts[i], b = ts[i + 1], m = (a + b) / 2, has = (x: Piece) => m >= x.a && m < x.b; if (b - a < 0.02) continue; let top = 0; P.forEach((x, n) => { if (x.url && !x.soft && has(x)) top = n + 1; }); const f = soft ? k : top; if (soft && (!has(P[k - 1]) || top > k)) { end(); last = null; continue; }
      const on = P.filter((x, n) => n >= f && x.free && has(x)), key = f + ":" + on.map((x) => P.indexOf(x)).join(","); if (last && last.key === key) { last.c.dur = r3(last.c.dur + b - a); continue; } end();
      const id = "rm" + f, c = C.mediaClip(p.assets[id], a, { in: a, dur: r3(b - a), name: on.length ? on[on.length - 1].name : f ? P[f - 1].name : r.name }) as MediaClip & { orig359?: string }; if (f) c.orig359 = "rm0"; out.push(c); last = { key, c, on, a }; }
    end(); return out; };
  main.clips.push(...lay(0, false));
  P.forEach((x, n) => { if (!x.url || !x.soft) return; const l = lay(n + 1, true); if (!l.length) return; const s = Math.min(0.4, (x.b - x.a) / 4), f = (t: number) => Math.min(x.a > 0.05 ? (t - x.a) / s : 1, x.b < r.dur - 0.05 ? (x.b - t) / s : 1, 1);
    for (const c of l) { c.muted = true; const q = [c.start, x.a + s, x.b - s, c.start + c.dur].filter((t) => t >= c.start - 1e-6 && t <= c.start + c.dur + 1e-6); if (q.some((t) => f(t) < 0.999)) c.keyframes.opacity = [...new Set(q)].map((t) => ({ t: r3(t - c.start), v: Math.max(0, r3(f(t))), ease: "linear" as const })); }
    const tr = C.track("video", "E" + (n + 1)); tr.clips = l; p.tracks.splice(p.tracks.indexOf(main), 0, tr); });
  return p;
}
