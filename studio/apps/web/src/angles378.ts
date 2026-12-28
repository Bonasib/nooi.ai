// (v378) More angles from one take. Free, at once: the clip is cut where the speaker pauses and every second piece is shown closer on
// the person — one camera looks like two. With AI: the same seconds filmed from another camera position (lib/angles378.js); the
// result is the whole video with those seconds changed, so it lines up with the original by itself and only the picture of that piece
// is swapped — the words, the lips' moments and the cuts after it stay where they were.
import * as C from "@nooi/editor-core";
import type { MediaClip } from "@nooi/editor-core";
import { editor, toast } from "./state";
import * as A from "./actions";
import { api } from "./api";
import type { Job } from "./api";
import i18n from "./i18n";
import { assetFromJob, decodeSound, fileOf, monoOf } from "./media/library";
import { ensureOnServer } from "./ui/AIPanel";

export const ANGLES: { id: string; en: string; ar: string; d: string }[] = [   // d: a small drawing of where the camera is (24×24)
  { id: "close", en: "Close-up", ar: "قريبة", d: "M12 4.5a4.5 4.5 0 1 1 0 9a4.5 4.5 0 0 1 0-9M3 21c1-4 4.5-5.5 9-5.5s8 1.5 9 5.5" },
  { id: "profile", en: "From the side", ar: "من الجانب", d: "M10 3c4 0 5.5 2.5 5.5 5l1.5 3h-1.5v2.5c0 1-1 1.5-3 1.5v3M7 21v-6c-2-1.5-3-3.5-3-6c0-3.5 2.5-6 6-6" },
  { id: "over", en: "Over the shoulder", ar: "من فوق الكتف", d: "M2 21c0-5 2-8 6-8s6 3 6 8M8 5a4 4 0 1 1 0 8a4 4 0 0 1 0-8M18 7a2 2 0 1 1 0 4a2 2 0 0 1 0-4M15.5 16c.3-1.7 1.2-2.5 2.5-2.5s2.7 1 3 3" },
  { id: "wide", en: "Wide", ar: "واسعة", d: "M2 5h20v14H2zM12 10a1.5 1.5 0 1 1 0 3a1.5 1.5 0 0 1 0-3M9.5 19c0-3 .8-4.5 2.5-4.5s2.5 1.5 2.5 4.5" },
  { id: "top", en: "From above", ar: "من الأعلى", d: "M12 2v6M9 5l3 3l3-3M12 12a3 3 0 1 1 0 6a3 3 0 0 1 0-6M5 15c0-3 3-5 7-5s7 2 7 5s-3 5-7 5s-7-2-7-5" },
  { id: "low", en: "From below", ar: "من الأسفل", d: "M12 22v-6M9 19l3-3l3 3M12 3a2.5 2.5 0 1 1 0 5a2.5 2.5 0 0 1 0-5M8 14l1.5-4h5l1.5 4" },
  { id: "hidden", en: "From behind something", ar: "من خلف شيء", d: "M2 3v18M2 9c4 0 5 3 5 6M2 5c3 0 6 1 6 4M15 6a3 3 0 1 1 0 6a3 3 0 0 1 0-6M10 20c.5-3.5 2-5 5-5s4.5 1.5 5 5" },
  { id: "window", en: "Through a window", ar: "من النافذة", d: "M4 3h16v18H4zM12 3v18M4 12h16M15 6l2-1.5M15 9l3-2.5" },
  { id: "hands", en: "Hands and details", ar: "اليدان والتفاصيل", d: "M7 12V6a1.5 1.5 0 0 1 3 0v5V4.5a1.5 1.5 0 0 1 3 0V11V6a1.5 1.5 0 0 1 3 0v8c0 4-2 7-5.5 7S6 19 4.5 16L3 13c1.5-1 3 0 4 1.5" },
  { id: "inside", en: "From inside the object", ar: "من داخل الشيء", d: "M2 2l5 5h10l5-5M2 22l5-5h10l5 5M7 7v10M17 7v10M12 10a2 2 0 1 1 0 4a2 2 0 0 1 0-4" },
];
const r2 = (x: number) => Math.round(x * 100) / 100;
export const videoClip378 = (): MediaClip | null => { const ok = (c: C.Clip | null | undefined): c is MediaClip => c?.type === "media" && editor.project.assets[(c as MediaClip).asset]?.kind === "video";
  const s = A.sel1(); if (ok(s)) return s; const t = A.now(), vids = editor.project.tracks.filter((x) => x.kind === "video" && !x.hidden); const main = vids[vids.length - 1]; return (main?.clips.find((c) => ok(c) && t >= c.start && t < c.start + c.dur) || main?.clips.find(ok) || null) as MediaClip | null; };
/** where the speaker pauses inside a clip (seconds on the timeline from the clip's start) */
export async function pauses378(c: MediaClip): Promise<number[]> {
  try { const a = editor.project.assets[c.asset], b = a && (await fileOf(a)); if (!b || b.size > 300e6) return []; const ab = await decodeSound(b); if (!ab) return []; const rate = ab.sampleRate, m = monoOf(ab).subarray(Math.floor(c.in * rate), Math.floor((c.in + c.dur * c.speed) * rate)); const g = C.voicedRanges(m, rate); const out: number[] = [];
    for (let i = 1; i < g.length; i++) if (g[i][0] - g[i - 1][1] >= 0.18) out.push((g[i][0] - Math.min(0.12, (g[i][0] - g[i - 1][1]) / 2)) / c.speed); return c.reverse ? [] : out; } catch { return []; }
}
/** the cut nearest to `want` at a pause, when there is one within `near` seconds */
export const atPause = (want: number, p: number[], near: number) => { let b = want, d = near; for (const x of p) if (Math.abs(x - want) < d) { d = Math.abs(x - want); b = x; } return b; };

export function pieces378(len: number, pauses: number[], every = 3.4): number[] {
  const cuts: number[] = []; let last = 0; while (len - last > every * 1.35) { const k = Math.max(last + 1.2, Math.min(len - 1.2, atPause(last + every, pauses, 1.4))); if (k <= last + 1) break; cuts.push(r2(k)); last = k; } return cuts;
}
/** free: cut at the pauses, every second piece closer on the person. Returns how many closer pieces were made */
export async function closeUps378(clipId: string): Promise<number> {
  const f0 = C.findClip(editor.project, clipId); if (!f0 || f0.clip.type !== "media") return 0; const c = f0.clip as MediaClip; if (c.keyframes.x?.length || c.keyframes.y?.length || c.keyframes.scale?.length) return -1;
  const { subjectBox } = await import("./media/track"); const [box, ps] = await Promise.all([subjectBox(editor.project, c).catch(() => null), pauses378(c)]);
  const cuts = pieces378(c.dur, ps); if (!cuts.length) return 0;
  // the middle of the face: the top part of the person that was found (no person: a little above the middle)
  const u = box ? box[0] + box[2] / 2 : 0.5, v = box ? box[1] + Math.min(box[3] * 0.22, 0.2) : 0.42, ZOOM = [1.32, 1.6, 1.24]; let n = 0;
  A.run("close-ups", (p) => { let cur = clipId; const ids = [clipId]; for (const k of cuts) { const s = C.split(p, cur, c.start + k); if (!s) continue; cur = s.id; ids.push(cur); }
    ids.forEach((id, i) => { if (i % 2 === 0) return; const g = C.findClip(p, id); if (!g || g.clip.type !== "media") return; const m = g.clip as MediaClip, b = A.pictureBox(p, m), z = ZOOM[((i - 1) / 2) % 3], w = b.w * z, h = b.h * z; const fit = (want: number, size: number) => (size >= 1 ? Math.min(size / 2, Math.max(1 - size / 2, want)) : 0.5);
      const cx = fit(0.5 - (u - 0.5) * w, w), cy = fit(0.44 - (v - 0.5) * h, h); m.transform = { ...m.transform, scale: r2(m.transform.scale * z), x: Math.round((cx - 0.5) * 1000) / 1000, y: Math.round((cy - 0.5) * 1000) / 1000 }; n++; }); });
  return n;
}

export interface Seg378 { angle: string; a: number; b: number }   // seconds on the timeline from the clip's start
/** the chosen angles over the clip: it opens on the original, each angle takes a stretch, the original comes back between them */
export function spread378(len: number, angles: string[], pauses: number[]): Seg378[] {
  const n = angles.length; if (!n || len < 2) return []; const blk = len / n, out: Seg378[] = [];
  angles.forEach((angle, i) => { const s0 = i * blk, on = Math.max(2, Math.min(6, blk * 0.62)); let a = r2(Math.max(i ? 0 : Math.max(0, Math.min(1.2, len - 2.2)), atPause(s0 + blk - on, pauses, 0.6))), b = i === n - 1 && len - (s0 + blk) < 0.05 ? len : r2(atPause(s0 + blk, pauses, 0.4)); if (out.length && a < out[out.length - 1].b) a = out[out.length - 1].b; b = Math.min(len, b); if (b - a >= 1.2) out.push({ angle, a, b }); });
  return out;
}
export const srcRange378 = (c: MediaClip, s: Seg378) => ({ from: r2(c.in + s.a * c.speed), to: r2(c.in + s.b * c.speed) });
export interface Run378 { id: string; angle: string; world?: string; stage?: string; k: number; state: "run" | "bad"; why?: string }
export const runs378: { list: Run378[]; ls: Set<() => void> } = { list: [], ls: new Set() };
const tell = () => runs378.ls.forEach((f) => f());
const DONE = "nooi.ag378", doneIds = (): string[] => { try { return JSON.parse(localStorage.getItem(DONE) || "[]"); } catch { return []; } }, markDone = (id: string) => { try { localStorage.setItem(DONE, JSON.stringify([id, ...doneIds()].slice(0, 200))); } catch { /* private mode */ } };
type JobA = Job & { url?: string; errorAr?: string; ag378?: { p: string; asset: string; from: number; to: number; angle: string; world?: string } };
export const WNAME380: { of: (id: string, ar: boolean) => string } = { of: (id) => id };   // (v380) the names of scenes (scenes380.ts fills it)
const nameOf = (id: string, world?: string) => { if (world) return WNAME380.of(world, i18n.language === "ar"); const a = ANGLES.find((x) => x.id === id); return a ? (i18n.language === "ar" ? a.ar : a.en) : id; };
/** a finished angle put in its place: the piece of the original that shows those seconds is cut out and plays the new picture */
export function place378(j: JobA): boolean {
  const g = j.ag378; if (!g || editor.project.id !== g.p || doneIds().includes(j.id)) return false; const url = j.url || j.resultUrl; if (!url) return false;
  const p0 = editor.project, from = g.from, to = g.to; let hit: MediaClip | null = null; for (const tr of p0.tracks) for (const c of tr.clips) if (c.type === "media" && c.asset === g.asset && !(c as MediaClip).reverse) { const m = c as MediaClip, a = m.in, b = m.in + m.dur * m.speed; if (Math.min(b, to) - Math.max(a, from) > Math.min(0.8, (to - from) * 0.5)) { hit = m; break; } }
  const na = assetFromJob({ ...j, resultUrl: url, kind: "video", title: `${p0.assets[g.asset]?.name || "Video"} · ${nameOf(g.angle, g.world)}` }); if (!na) return false; markDone(j.id);
  A.run("another angle", (p) => { const o = p.assets[g.asset]; p.assets[na.id] = { ...na, duration: o?.duration || na.duration, w: o?.w || na.w, h: o?.h || na.h, fps: o?.fps, hasAudio: o?.hasAudio ?? true }; if (!hit) return;
    let id = hit.id; const m0 = C.findClip(p, id)!.clip as MediaClip, t = (s: number) => m0.start + (s - m0.in) / m0.speed; const end = m0.start + m0.dur, t0 = t(from), t1 = t(to); if (t0 > m0.start + 0.04) { const s = C.split(p, id, t0); if (s) id = s.id; } if (t1 < end - 0.04) C.split(p, id, t1);
    const f = C.findClip(p, id); if (f && f.clip.type === "media") { const m = f.clip as MediaClip & { orig359?: string }; m.orig359 = m.orig359 || m.asset; m.asset = na.id; } });
  toast(i18n.t(hit ? "ag378.placed" : "ag378.inLib", { name: nameOf(g.angle, g.world) }), "ok"); return true;
}
export async function follow(id: string, angle: string, world?: string) {
  if (runs378.list.some((x) => x.id === id && x.state === "run")) return; runs378.list = [...runs378.list.filter((x) => x.id !== id), { id, angle, world, k: 0.03, state: "run" }]; tell();
  const set = (p: Partial<Run378>) => { runs378.list = runs378.list.map((x) => (x.id === id ? { ...x, ...p } : x)); tell(); };
  for (let i = 0; i < 1500; i++) { const j = (await api.job(id).catch(() => null)) as JobA | null;
    if (j) { if (j.status === "done") { if (editor.project.id === j.ag378?.p) place378(j); runs378.list = runs378.list.filter((x) => x.id !== id); tell(); api.refresh(); return; }
      if (j.status === "failed" || j.status === "cancelled") { set({ state: "bad", why: (i18n.language === "ar" && j.errorAr) || j.error || i18n.t("ai.failed") }); api.refresh(); return; } set({ k: j.progress || 0.05, stage: (j as { stage?: string }).stage }); }
    await new Promise((r) => setTimeout(r, i < 60 ? 3000 : 6000)); }
}
export async function startAngles378(c: MediaClip, segs: Seg378[], note: string, real: boolean): Promise<number> {
  const a = editor.project.assets[c.asset], w = a && (await ensureOnServer(a)); if (!w) throw new Error(i18n.t("ai.failed")); let n = 0;
  for (const s of segs) { const g = srcRange378(c, s); const j = await api.startJob({ kind: "video", prompt: note.trim(), title: `${a.name} · ${nameOf(s.angle)}`, meta: { edit135: { ...w, ...g, angle: s.angle, ...(real ? { eng: "real" } : {}) }, ag378: { p: editor.project.id, asset: c.asset, ...g, angle: s.angle } } }); n++; void follow(j.id, s.angle); }
  return n;
}
export async function priceAngles378(c: MediaClip, segs: Seg378[], real: boolean): Promise<{ total: number; ready: boolean; short: boolean }> {
  const w = await ensureOnServer(editor.project.assets[c.asset]); if (!w) throw new Error(i18n.t("ai.failed"));
  const q = await Promise.all(segs.map((s) => api.req<{ total: number; ready?: boolean; short?: boolean }>("/v1/edit135/quote", { json: { ...w, ...srcRange378(c, s), ...(real ? { eng: "real" } : {}) } })));
  return { total: q.reduce((t, x) => t + x.total, 0), ready: q.every((x) => x.ready !== false), short: q.some((x) => x.short) };
}
/** angles asked for before the page was reloaded: the finished ones are put in place, the others followed again */
let looked = ""; export async function resume378() { const p = editor.project.id; if (looked === p || !api.online || !api.me.signedIn) return; looked = p; const seen = doneIds();
  for (const j of (await api.jobs()) as JobA[]) if (j.ag378?.p === p && !seen.includes(j.id)) { if (j.status === "done") { if (!editor.project.assets["j_" + j.id]) place378(j); } else if (j.status === "queued" || j.status === "rendering") void follow(j.id, j.ag378.angle, j.ag378.world); } }
