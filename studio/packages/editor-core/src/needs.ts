// Which renderer a server export needs. The FFmpeg graph (ffmpeg.ts) is fast but draws only part of what the editor can: anything
// else is made by the studio's own engine in a browser without a window on the server, which draws exactly what the device export
// draws. This says why a project needs that (an empty list = FFmpeg draws all of it). A new clip field, effect or transition that
// ffmpeg.ts doesn't draw goes here too — an effect or transition not listed as drawn by FFmpeg already counts.
import { HUE_BANDS } from "./schema";
import type { Asset, ColorAdjust, Keyframe, MediaClip, Project, TextClip } from "./schema";
import { clipEnd } from "./timeline";
import { mediaClip } from "./defaults";
import { diffScreen, keyOf } from "./key";
import { rigUsed } from "./light";
import { brushOn } from "./stack393";

const FX_FFMPEG = new Set(["mono", "sepia", "invert", "blur", "vignette", "deblur", "key"]);
const TRANS_FFMPEG = new Set(["fade", "white", "black"]);           // the others become a cross-fade there
const moves = (k?: Keyframe[]) => !!k && k.length > 1 && k.some((x) => x.v !== k[0].v);
const slow = (c: MediaClip) => c.speed < 0.8 && (c.smooth ?? true) && !c.reverse && c.freeze == null;   // (mixed from two frames, export.ts `blends`)
function gradeUsed(c: ColorAdjust): boolean {
  return !!(c.tint || c.highlights || c.shadows || c.vibrance || c.curves || c.wheels) || HUE_BANDS.some((b) => c.hsl?.[b]?.some((v) => v !== 0));
}
export type NeedReason = "keyframes" | "motion" | "textAnim" | "text3d" | "follow" | "motionBlur" | "layers" | "adjust" | "grade" | "blend" | "mask" | "pano" | "track" | "light" | "key" | "background"
  | "stack" | "slowMotion" | "transition" | "sound" | `effect:${string}`;

/** why this project can't be drawn completely by the FFmpeg graph; [] when it can. `format`: a sound-only export looks at the sound only */
export function browserReasons(p: Project, format: string = "mp4"): NeedReason[] {
  const out = new Set<NeedReason>(), picture = format !== "mp3" && format !== "wav", sound = format !== "gif";
  const solo = p.tracks.some((t) => t.solo), seen = new Set<string>();
  for (const tr of p.tracks) {
    const drawn = picture && !tr.hidden && tr.kind !== "audio", heard = sound && tr.kind !== "text" && !tr.muted && (!solo || tr.solo);
    for (const c of tr.clips) {
      if (c.type === "media" && heard && !c.muted && c.freeze == null) {
        const a = p.assets[c.asset];
        if (a && a.kind !== "image" && a.hasAudio !== false && (moves(c.keyframes.volume) || c.denoise || (c.afx && (c.afx.comp || c.afx.eq?.some((v) => v !== 0) || (!!c.afx.voice && c.afx.voice !== "none"))) || (p.ducking.enabled && tr.duck != null))) out.add("sound");
      }
      if (!drawn) continue; seen.add(c.id);
      if ((["x", "y", "scale", "rotation", "opacity"] as const).some((k) => moves(c.keyframes[k])) || Object.keys(c.keyframes).some((k) => k.includes(".") && (c.keyframes as Record<string, Keyframe[]>)[k]?.length)) out.add("keyframes");
      if ((c.mblur || 0) > 0) out.add("motionBlur");
      if (c.follow) out.add("follow");
      if (c.lay) out.add("layers");
      if (c.twin) out.add("follow");
      if (c.type === "text") {
        const x = c as TextClip & { pin360?: unknown; reveal360?: unknown };
        if (x.motion) { out.add("motion"); continue; }
        if ([x.animIn, x.animOut].some((a) => a && a.dur > 0 && a.type !== "none" && a.type !== "fade")) out.add("textAnim");
        if (x.pin360 || x.reveal360) out.add("text3d");
        continue;
      }
      const m = c as MediaClip, a = p.assets[m.asset], key = keyOf(m);
      if (m.adjust) out.add("adjust");
      if (gradeUsed(m.color) || (m.lut && m.lut.amount < 1)) out.add("grade");
      if (m.blend !== "normal") out.add("blend");
      if (m.matte || m.cmask?.on) out.add("mask");
      if (m.pano?.on) out.add("pano");
      if (m.track?.lock) out.add("track");
      if (rigUsed(m.rig)) out.add("light");
      if (key && (a?.alpha === "stacked" || (!diffScreen(key) && key.algo === "diff"))) out.add("key");
      if (m.fillBg === "blur" && (m.transform.rotation || a?.alpha || key)) out.add("background");
      if (a?.kind === "video" && slow(m)) out.add("slowMotion");
      if (brushOn(m.brush) || (m.fxOrder && m.effects.filter((e) => e.enabled && e.type !== "key").length > 1)) out.add("stack");   // (v393) a motion brush, or effects in an order of their own
      if (m.effects.some((e) => e.enabled && e.type === "vignette" && e.params.radius != null)) out.add("stack");
      for (const e of m.effects) if (e.enabled && !FX_FFMPEG.has(e.type)) out.add(`effect:${e.type}`);
    }
  }
  if (picture) for (const t of p.transitions) if (seen.has(t.a) && seen.has(t.b) && (!TRANS_FFMPEG.has(t.type) || (t.align && t.align !== "center") || t.ease === "smooth")) out.add("transition");
  return [...out];
}
export const needsBrowser = (p: Project, format?: string) => browserReasons(p, format).length > 0;

/** the files a render reads besides the clips' own: LUTs, pictures in motion graphics, 3D models given to a scene (by address) */
export function renderAssets(p: Project): { assets: string[]; files: string[] } {
  const ids = new Set<string>(), files = new Set<string>();
  for (const t of p.tracks) for (const c of t.clips) {
    if (c.type === "media") { ids.add(c.asset); if (c.lut) ids.add(c.lut.asset); continue; }
    const q = c.motion?.props; if (!q || t.hidden) continue;
    if (Array.isArray(q.pics)) for (const x of q.pics) if (x && p.assets[String(x)]) ids.add(String(x));
    for (const u of [...Object.values((q.models || {}) as Record<string, unknown>), q.file]) if (typeof u === "string" && u) files.add(u);
  }
  return { assets: [...ids], files: [...files] };
}

/** the seconds of a source file a project uses (what a very long file is cut to before it is decoded) */
export function usedRange(p: Project, asset: string): [number, number] {
  let a = Infinity, b = 0;
  for (const t of p.tracks) for (const c of t.clips) if (c.type === "media" && c.asset === asset) {
    if (c.freeze != null) { a = Math.min(a, c.freeze); b = Math.max(b, c.freeze); continue; }
    a = Math.min(a, c.in); b = Math.max(b, c.in + (clipEnd(c) - c.start) * c.speed);
  }
  return a === Infinity ? [0, 0] : [a, b];
}

/** a product shot in 3D: hours without a graphics card — drawn on the person's device first and sent as a video (web motion/bake.ts) */
export const is3dShot = (c: { type: string; motion?: { tpl: string } | null }) => c.type === "text" && !!c.motion && (c.motion.tpl === "scene3d" || c.motion.tpl.startsWith("p3-"));
/** motion graphics that come as videos (colour over black on top, transparency below) put in the place of their clips, for the browser
 *  renderer: `ids` are the clips that have one; the video is the asset "_m_<clip id>" */
export function layMotions(p: Project, ids: Iterable<string>): Project {
  const has = new Set(ids); if (!has.size) return p; const q = structuredClone(p);
  for (const t of q.tracks) t.clips = t.clips.map((c) => {
    if (c.type !== "text" || !c.motion || !has.has(c.id)) return c;
    const a: Asset & { premul: boolean } = { id: "_m_" + c.id, kind: "video", name: c.text || "motion", src: "", duration: c.dur, hasAudio: false, alpha: "stacked", premul: true, createdAt: 0 }; q.assets[a.id] = a;
    return { ...mediaClip(a, c.start, { id: c.id, dur: c.dur }), transform: c.transform, keyframes: c.keyframes, opacity: c.opacity, mblur: c.mblur, follow: c.follow, lay: c.lay };
  });
  return q;
}
/** how long a render is in seconds of 1080p at 30 frames a second: what the browser renderer's limits count */
export const browserWork = (seconds: number, w: number, h: number, fps: number) => seconds * Math.max(0.25, (w * h * fps) / (1920 * 1080 * 30));
