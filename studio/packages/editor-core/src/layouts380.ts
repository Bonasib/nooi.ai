// (v380) Ready layouts: an edit put together in one step from what is already on the timeline — the original and the finished video
// one above the other ("before and after"), a person talking with pictures over them, the video on a laptop screen, the video inside
// big words, a wall of cut-out poses, an outfit every beat. Pure functions on a project: the editor, its agents and a connected
// assistant all use the same ones.
import type { Asset, Clip, Id, MediaClip, Project, TextClip, Track } from "./schema";
import { uid, mediaClip, textClip, textStyle0, color0 } from "./defaults";
import { addTrack, clipEnd, findClip, split } from "./timeline";
import { spineOf } from "./anchors";
import type { Quad } from "./behind360";

export interface Box380 { x: number; y: number; w: number; h: number }   // the box's middle and size, shares of the frame
const r4 = (x: number) => Math.round(x * 10000) / 10000, cl = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** a picture made to fill a box: cropped around `focus` (a point of the picture, 0–1), never stretched */
export function fitBox(p: Project, c: MediaClip, a: Asset, b: Box380, focus: [number, number] = [0.5, 0.5], zoom = 1) {
  const w = a.w || 1920, h = a.h || 1080, want = (b.w * p.width) / (b.h * p.height); let cw = 1, ch = 1; if (w / h > want) cw = (h * want) / w; else ch = w / want / h; cw /= zoom; ch /= zoom;
  const l = cl(focus[0] - cw / 2, 0, 1 - cw), t = cl(focus[1] - ch / 2, 0, 1 - ch), k = Math.min(p.width / (w * cw), p.height / (h * ch));
  c.transform = { ...c.transform, crop: [r4(l), r4(t), r4(1 - cw - l), r4(1 - ch - t)], scale: r4((b.w * p.width) / (w * cw * k)), x: r4(b.x - 0.5), y: r4(b.y - 0.5), rotation: 0 }; c.fillBg = null; c.placed = true; for (const f of ["x", "y", "scale", "rotation"] as const) delete c.keyframes[f];
}
const visual = (p: Project, c: Clip): c is MediaClip => c.type === "media" && !(c as MediaClip).adjust && ["video", "image"].includes(p.assets[(c as MediaClip).asset]?.kind || "");
export const spineClips = (p: Project): MediaClip[] => { const s = spineOf(p); return s ? (s.clips.filter((c) => visual(p, c)) as MediaClip[]).sort((a, b) => a.start - b.start) : []; };
const end = (L: Clip[]) => L.reduce((m, c) => Math.max(m, clipEnd(c)), 0);
export function motionClip(tpl: string, props: Record<string, unknown>, start: number, dur: number, name: string): TextClip { return textClip(name, start, { dur, name, motion: { tpl, props }, animIn: { type: "none", dur: 0 }, animOut: { type: "none", dur: 0 } }); }

export interface Reel380 { words: { orig: string; final: string; head: string }; loupe?: { at: number; dur: number; focus: [number, number] } | null; finalTop?: boolean; focus?: [number, number]; ar?: boolean }
/** the original and the finished video together in a vertical frame, in time; → a new project (the open one isn't changed) */
export function compareReel(p0: Project, o: Reel380): Project | null {
  const p: Project = JSON.parse(JSON.stringify(p0)); const spine = spineOf(p); const L = spineClips(p); if (!spine || !L.length) return null; const len = end(L), a0 = p.assets[L[0].asset], ratio = (a0.w || 16) / (a0.h || 9);
  p.id = uid("p"); p.width = 1080; p.height = 1920; p.background = "#000000"; p.markers = []; p.createdAt = p.updatedAt = Date.now();
  // wide pictures: one above the other, whole. Tall ones: side by side
  const cols = ratio < 0.95, bh = cols ? 0.5 : cl(1080 / ratio / 1920, 0.2, 0.36), gap = 0.012, mid = 0.52;
  const box = (first: boolean): Box380 => (cols ? { x: first ? 0.2485 : 0.7515, y: mid, w: 0.491, h: bh } : { x: 0.5, y: first ? mid - bh / 2 - gap / 2 : mid + bh / 2 + gap / 2, w: 1, h: bh }), top = o.finalTop !== false, B1 = box(top), B0 = box(!top);
  // what else was on the edit: its sounds and captions stay (the captions between the two pictures), other pictures and titles don't
  const caps = p.tracks.filter((t) => t.kind === "text").flatMap((t) => t.clips.filter((c) => c.type === "text" && !(c as TextClip).motion && (c as TextClip).template === "caption")) as TextClip[];
  const looks = p.tracks.flatMap((t) => t.clips.filter((c) => c.type === "media" && (c as MediaClip).adjust)) as MediaClip[];
  p.tracks = p.tracks.filter((t) => t === spine || t.kind === "audio"); spine.clips = L; p.transitions = p.transitions.filter((x) => x.track === spine.id); delete (p as Project & { comps360?: unknown }).comps360;
  const before: MediaClip[] = L.map((c) => { const x = c as MediaClip & { orig359?: string }; const as = x.orig359 && p.assets[x.orig359] ? x.orig359 : c.asset;
    return { ...mediaClip(p.assets[as], c.start), id: uid("c"), dur: c.dur, in: c.in, speed: c.speed, reverse: c.reverse, freeze: c.freeze, color: color0(), effects: [], muted: true, name: o.words.orig }; });
  for (const c of L) { fitBox(p, c, p.assets[c.asset], B1, o.focus); c.transform.flipH = false; } for (const c of before) fitBox(p, c, p.assets[c.asset], B0, o.focus);
  if (looks.length) { const t = addTrack(p, "video", p.tracks.indexOf(spine)); t.clips = looks; }
  const tb = addTrack(p, "video", 0); tb.name = o.words.orig; tb.clips = before;
  const T = (name: string) => { const t = addTrack(p, "text", 0); t.name = name; return t; };
  if (o.loupe) { const g = o.loupe, u = 0.13, big = 0.34, t2 = addTrack(p, "video", 0), rings = T(o.words.head);
    const add = (src: MediaClip[], B: Box380) => { const c0 = src.find((c) => g.at >= c.start && g.at < clipEnd(c)) || src[src.length - 1], a = p.assets[c0.asset], at = Math.max(c0.start, Math.min(g.at, clipEnd(c0) - 0.5)), dur = Math.min(g.dur, clipEnd(c0) - at), m: MediaClip = { ...JSON.parse(JSON.stringify(c0)), id: uid("c"), start: at, dur, in: c0.in + (at - c0.start) * c0.speed, muted: true, keyframes: {} };
      const aw = a.w || 16, ah = a.h || 9, cr = c0.transform.crop, sx = (g.focus[0] - cr[0]) / (1 - cr[0] - cr[2]), sy = (g.focus[1] - cr[1]) / (1 - cr[1] - cr[3]), X = B.x + (sx - 0.5) * B.w, Y = B.y + (sy - 0.5) * B.h, cw = u * (1 - cr[0] - cr[2]), ch = (cw * aw) / ah, side = cols ? B.x : X > 0.5 ? 0.2 : 0.8, Yb = cols ? B.y + B.h * 0.3 : B.y, W = cols ? 0.24 : big;
      const l = cl(g.focus[0] - cw / 2, 0, 1 - cw), tp = cl(g.focus[1] - ch / 2, 0, 1 - ch); m.transform = { ...m.transform, crop: [r4(l), r4(tp), r4(1 - cw - l), r4(1 - ch - tp)], scale: W, x: r4(side - 0.5), y: r4(Yb - 0.5) }; m.effects = [...m.effects, { id: uid("e"), type: "roundPic", enabled: true, params: { amount: 1 } }];
      m.keyframes = { opacity: [{ t: 0, v: 0, ease: "easeOut" }, { t: 0.3, v: 1, ease: "easeOut" }] }; const tk = t2.clips.length ? addTrack(p, "video", 0) : t2; tk.clips.push(m);
      const rc = motionClip("co-loupe", { x1: X * 100, y1: Y * 100, r1: (u * B.w * 100) / 2 * 1.1, x2: side * 100, y2: Yb * 100, r2: (W * 100) / 2, color: "#D9F43B" }, at, dur, "Magnifier"); const rt = rings.clips.length ? T(o.words.head) : rings; rt.clips.push(rc); };
    add(before, B0); add(L, B1); }
  const lab = (s: string, B: Box380) => { const c = textClip(s, 0, { dur: len, name: s, style: textStyle0({ font: "Inter", weight: 700, size: 0.021, align: "start", anchor: "start", color: "#ffffff", shadow: { color: "rgba(0,0,0,0.6)", blur: 0.006, x: 0, y: 0.001 } }) }); c.transform = { ...c.transform, x: o.ar ? r4(B.x + B.w / 2 - 0.035 - 0.5) : r4(B.x - B.w / 2 + 0.035 - 0.5), y: r4(B.y - B.h / 2 + 0.024 - 0.5) }; return c; };
  T(o.words.orig).clips.push(lab(o.words.orig, B0)); T(o.words.final).clips.push(lab(o.words.final, B1));
  const hd = textClip(o.words.head, 0, { dur: len, name: o.words.head, style: textStyle0({ font: "Inter", weight: 800, size: 0.034, color: "#ffffff", shadow: null }) }); hd.transform = { ...hd.transform, y: r4(mid - (cols ? bh / 2 : bh + gap / 2) - 0.055 - 0.5) }; T(o.words.head).clips.push(hd);
  if (caps.length) { const t = T("Captions"); for (const c of caps) { c.id = uid("x"); c.style = { ...c.style, size: 0.026, box: { color: "#000000", opacity: 0.85, pad: 0.3, radius: 0.2 } }; c.transform = { ...c.transform, x: 0, y: r4(cols ? mid + bh / 2 + 0.03 - 0.5 : mid - 0.5) }; c.keyframes = {}; t.clips.push(c); } }
  for (const t of p.tracks) for (const c of t.clips) { delete c.anchor; delete c.follow; } return p;
}

/** a person talking with pictures: their half of the frame, the pictures over the other half, and the person alone between them.
 *  cuts: where the speaker pauses (timeline seconds); pics: the pictures and videos to show, in order. → how many were placed */
export function talkBroll(p: Project, talk: Id, pics: Id[], cuts: number[], focus: [number, number] = [0.5, 0.35]): number {
  const f = findClip(p, talk); if (!f || f.clip.type !== "media" || !pics.length) return 0; const c0 = f.clip as MediaClip, a = p.assets[c0.asset], s0 = c0.start, e0 = clipEnd(c0), len = e0 - s0; if (len < 3) return 0; const tall = p.height > p.width;
  // one opening on the person, then picture and person take turns; every third picture fills the frame
  const n = Math.max(2, Math.min(pics.length * 2 + 1, Math.round(len / 2.8))), at: number[] = [s0]; for (let i = 1; i < n; i++) { const want = s0 + (len * i) / n; let b = want, d = 0.9; for (const x of cuts) if (Math.abs(x - want) < d && x > at[i - 1] + 1.2 && x < e0 - 1) { d = Math.abs(x - want); b = x; } at.push(Math.max(at[i - 1] + 0.8, b)); }
  const ids = [talk]; for (const x of at.slice(1)) { const s = split(p, ids[ids.length - 1], x); if (s) ids.push(s.id); } const ti = p.tracks.indexOf(f.track), tb = addTrack(p, "video", ti); tb.name = "Pictures"; let k = 0;
  ids.forEach((id, i) => { const g = findClip(p, id); if (!g) return; const c = g.clip as MediaClip, show = i % 2 === 1, whole = show && k % 3 === 2; const half: Box380 = tall ? { x: 0.5, y: 0.75, w: 1, h: 0.5 } : { x: 0.25, y: 0.5, w: 0.5, h: 1 }, other: Box380 = tall ? { x: 0.5, y: 0.25, w: 1, h: 0.5 } : { x: 0.75, y: 0.5, w: 0.5, h: 1 }, full: Box380 = { x: 0.5, y: 0.5, w: 1, h: 1 };
    fitBox(p, c, a, show && !whole ? half : full, focus, !show && i > 0 && i % 4 === 0 ? 1.18 : 1); if (!show) return; const pa = p.assets[pics[k % pics.length]]; k++; if (!pa) return;
    const m = mediaClip(pa, c.start); m.dur = c.dur; m.muted = true; if (pa.kind === "video" && pa.duration && pa.duration < m.dur) m.speed = Math.max(0.25, pa.duration / m.dur); fitBox(p, m, pa, whole ? full : other); tb.clips.push(m); });
  return k;
}
/** where a laptop's screen sits in the frame (the corners: top left, top right, bottom right, bottom left) */
export const SCREEN380 = (tall: boolean): Quad => (tall ? [[0.035, 0.285], [0.9, 0.325], [0.985, 0.6], [0.135, 0.655]] : [[0.215, 0.09], [0.76, 0.12], [0.8, 0.66], [0.25, 0.73]]) as Quad;
/** the main track's pictures shown on a laptop's screen, the laptop drawn under them */
export function onLaptop(p: Project, name = "Laptop"): number {
  const sp = spineOf(p), L = spineClips(p); if (!sp || !L.length) return 0; const tall = p.height > p.width, q = SCREEN380(tall), aspect = 1.6;
  for (const c of L) { const a = p.assets[c.asset], w = a.w || 1920, h = a.h || 1080; let cw = 1, ch = 1; if (w / h > aspect) cw = (h * aspect) / w; else ch = w / aspect / h; c.transform = { ...c.transform, crop: [r4((1 - cw) / 2), r4((1 - ch) / 2), r4((1 - cw) / 2), r4((1 - ch) / 2)], scale: 1, x: 0, y: 0, rotation: 0 }; c.fillBg = null; c.placed = true; for (const f of ["x", "y", "scale", "rotation"] as const) delete c.keyframes[f]; (c as MediaClip & { pin360?: unknown }).pin360 = { q }; }
  const t = addTrack(p, "text", p.tracks.indexOf(sp) + 1); t.name = name; t.clips.push(motionClip("dv-laptop", {}, 0, end(L), name)); p.background = "#050506"; return L.length;
}
/** the picked clip seen only through big letters, on one colour */
export function videoInWords(p: Project, id: Id, words: string, color = "#3a0206"): boolean {
  const f = findClip(p, id); if (!f || f.clip.type !== "media") return false; const c = f.clip as MediaClip, tr: Track = f.track, ti = p.tracks.indexOf(tr);
  const back = addTrack(p, "text", ti + 1); back.name = "Colour"; back.clips.push(motionClip("bg-solid", { color }, c.start, c.dur, "Colour"));
  const w = textClip(words, c.start, { dur: c.dur, name: words.slice(0, 24), style: textStyle0({ font: "Anton", weight: 400, size: 0.3, color: "#ffffff", shadow: null, stretch: /[\u0590-\u08ff]/.test(words) ? 1.12 : p.height > p.width ? 1.6 : 2.1, fitW: 0.9, lineHeight: 1 }), animIn: { type: "none", dur: 0 }, animOut: { type: "none", dur: 0 } });
  w.keyframes = { scale: [{ t: 0, v: 0.94, ease: "linear" }, { t: c.dur, v: 1.12, ease: "linear" }] }; const tw = addTrack(p, "text", ti); tw.name = "Words"; tw.clips.push(w); c.matte = { mode: "alpha", invert: false }; return true;
}
