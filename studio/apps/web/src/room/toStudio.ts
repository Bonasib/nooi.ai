// (v380) An Edit Room project (or one of its examples) as a project of the full editor: the video on the main track, cut where an
// edit begins and ends, each piece showing its edit's file. "Back to the original" works on every piece (orig359).
import * as C from "@nooi/editor-core";
import type { Asset, MediaClip, Project } from "@nooi/editor-core";
export interface Piece { a: number; b: number; url: string; job?: string; name: string }
export interface RoomLike { name: string; url: string; job?: string; dur: number; w: number; h: number; pieces: Piece[] }   // pieces: bottom first
export function studioProject(r: RoomLike): Project {
  const sz = r.w / r.h, near = [[1920, 1080], [1080, 1920], [1080, 1080], [1080, 1350], [1440, 1080]].find(([w, h]) => Math.abs(w / h - sz) < 0.03) || [r.w - (r.w % 2), r.h - (r.h % 2)];
  const p = C.emptyProject({ name: r.name, width: near[0], height: near[1] }), mk = (id: string, url: string, name: string, job?: string): Asset => ({ id, kind: "video", name, src: url, duration: r.dur, w: r.w, h: r.h, hasAudio: true, createdAt: Date.now(), ...(job ? { job } : {}) });
  const base = mk("rm0", r.url, r.name, r.job); p.assets[base.id] = base; r.pieces.forEach((x, i) => { p.assets["rm" + (i + 1)] = mk("rm" + (i + 1), x.url, x.name, x.job); });
  const ts = [...new Set([0, r.dur, ...r.pieces.flatMap((x) => [x.a, x.b])].map((t) => Math.round(Math.max(0, Math.min(r.dur, t)) * 1000) / 1000))].sort((a, b) => a - b), main = p.tracks.filter((t) => t.kind === "video").pop()!; let last: (MediaClip & { orig359?: string }) | null = null;
  for (let i = 0; i < ts.length - 1; i++) { const a = ts[i], b = ts[i + 1], m = (a + b) / 2; if (b - a < 0.02) continue; let k = -1; r.pieces.forEach((x, n) => { if (m >= x.a && m < x.b) k = n; }); const id = "rm" + (k + 1);
    if (last && last.asset === id) { last.dur = Math.round((last.dur + b - a) * 1000) / 1000; continue; }
    const c = C.mediaClip(p.assets[id], a, { in: a, dur: b - a, name: k < 0 ? r.name : r.pieces[k].name }) as MediaClip & { orig359?: string }; if (k >= 0) c.orig359 = "rm0"; main.clips.push(c); last = c; }
  return p;
}
