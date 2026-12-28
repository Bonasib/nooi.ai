// (v371) AI agents (Claude, ChatGPT… through nooi's MCP connection) build in nooi Studio. An agent's request is a list of plain
// edits — "put this clip here", "this title from 2 to 4 s", "this motion code", "a whip to the next clip" — applied together as one
// step. This file is the only place that knows what each edit does: nooi's server runs it on the copy kept on the account and an
// open editor runs the same edits on what is on the screen, with the same ids (withIds), so both end up with the same project.
// Times are seconds on the timeline; places are fractions of the frame from its middle (x −0.5 left … 0.5 right, y −0.5 top … 0.5
// bottom); a text's size is a fraction of the frame's height.
import { noteEdits } from "./edited376";
import { follow } from "./anchors";
import { animateKeyframes } from "./animate";
import { linkComps } from "./behind360";
import { BOX_EFFECTS, EFFECTS, LOOKS, MOTIONS, TEXT_ANIMS, TEXT_TEMPLATES, TRANSITIONS, TRANS_DUR, effectAmount, motionKeyframes } from "./catalog";
import { cutRange } from "./commands";
import { color0, mediaClip, textClip, textStyle0, uid, withIds } from "./defaults";
import { EASINGS } from "./easing";
import { ASPECTS, frameSize, type Aspect } from "./presets";
import { RAMPS, speedRamp } from "./ramps";
import { BLEND_MODES, KF_PROPS, PARAM_COLORS } from "./schema";
import type { TextClip, Asset, Clip, Easing, Id, Keyframe, Keyframes, MediaClip, Project, TextStyle, Track, TrackKind } from "./schema";
import * as T from "./timeline";
import { onLaptop, talkBroll, videoInWords } from "./layouts380";

export type Edit371 = { do: string } & Record<string, unknown>;
export interface Op371 { n: number; seed: string; edits: Edit371[]; label?: string; at: number; by?: string }
export interface Done371 { edit: number; do: string; ids?: Id[]; note?: string; error?: string }

const fail = (m: string): never => { throw new Error(m); };
const num = (v: unknown, lo: number, hi: number, what: string): number => { const n = typeof v === "string" && v.trim() ? +v : v; if (typeof n !== "number" || !isFinite(n)) fail(`${what} must be a number`); return Math.min(hi, Math.max(lo, n as number)); };
const opt = (v: unknown, lo: number, hi: number, what: string, d: number) => (v == null ? d : num(v, lo, hi, what));
const str = (v: unknown, max = 400) => String(v ?? "").slice(0, max);
const r3 = (n: number) => Math.round(n * 1000) / 1000;
const pick = <I extends { id: string }>(list: readonly I[], id: unknown, what: string): I => list.find((x) => x.id === id) || list.find((x) => x.id.toLowerCase() === String(id).toLowerCase()) || fail(`There's no ${what} "${str(id, 40)}" — nooi_studio_catalog lists them`);
export const mainTrack371 = (p: Project): Track | null => { for (let i = p.tracks.length - 1; i >= 0; i--) if (p.tracks[i].kind === "video") return p.tracks[i]; return null; };

/** a clip by its id, by the name given with `as`, or by its number on the main video track (1 = the first) */
export function refClip371(p: Project, ref: unknown): { track: Track; clip: Clip; index: number } {
  const s = String(ref ?? "").trim(); if (!s) fail("Say which clip (its id, its name, or its number on the main track)");
  const f = T.findClip(p, s); if (f) return f;
  if (/^\d+$/.test(s)) { const m = mainTrack371(p), c = m && [...m.clips].sort((a, b) => a.start - b.start)[+s - 1]; if (c) return T.findClip(p, c.id)!; }
  const all = p.tracks.flatMap((t) => t.clips), n = s.replace(/^@/, "").toLowerCase(), hit = all.filter((c) => (c.name || "").toLowerCase() === n);
  if (hit.length > 1) fail(`${hit.length} clips are named "${s}" — use one's id: ${hit.map((c) => c.id).join(", ")}`);
  return hit[0] ? T.findClip(p, hit[0].id)! : fail(`There's no clip "${s}". On the timeline: ${all.slice(0, 40).map((c) => `${c.id} (${(c.name || "").slice(0, 20)})`).join(", ") || "nothing yet"}`);
}
const refTrack = (p: Project, ref: unknown): Track => p.tracks.find((t) => t.id === ref) || p.tracks.find((t) => t.name.toLowerCase() === String(ref).toLowerCase()) || fail(`There's no track "${str(ref, 30)}" — there are ${p.tracks.map((t) => t.name).join(", ")}`);
const open = (t: Track) => { if (t.locked) fail(`Track ${t.name} is locked by the user`); return t; };

/** the track a new or moved clip goes on, free for that time: beside another clip (above / below it), a named track, or the usual one */
function spot(p: Project, kind: TrackKind, start: number, dur: number, e: Record<string, unknown>, skip = new Set<Id>(), graphic = false): Track {
  const free = (t: Track) => t.kind === kind && !t.locked && !T.overlaps(t, start, start + dur, skip), main = mainTrack371(p);
  const by = e.above ?? e.below;
  if (by != null && kind !== "audio") {
    const i = p.tracks.indexOf(refClip371(p, by).track), j = e.above != null ? i - 1 : i + 1, n = p.tracks[j];
    if (n && free(n) && n !== main) return n; return T.addTrack(p, kind, e.above != null ? i : i + 1);
  }
  if (e.track != null && !["main", "over"].includes(String(e.track))) { const t = open(refTrack(p, e.track)); if (t.kind !== kind) fail(`Track ${t.name} holds ${t.kind} clips, this is a ${kind} clip`); if (T.overlaps(t, start, start + dur, skip)) fail(`Track ${t.name} already has a clip between ${r3(start)} and ${r3(start + dur)} s`); return t; }
  if (kind === "audio") return p.tracks.find(free) || T.addTrack(p, "audio");
  if (kind === "text") {   // what is added later lies on top (a title under a full picture is never seen) — but a graphic or a motion scene never hides a title
    const hits = (g: boolean) => p.tracks.flatMap((t, i) => (t.kind === "text" && t.clips.some((c) => !skip.has(c.id) && c.start < start + dur - 1e-6 && c.start + c.dur > start + 1e-6 && !!(c as TextClip).motion === g) ? [i] : []));
    const gs = hits(true), ts = hits(false), top = Math.min(...gs, ...(graphic ? [] : ts), p.tracks.length), under = graphic ? Math.max(-1, ...ts) : -1;
    const ok = p.tracks.filter((t, i) => i < top && i > under && free(t)); if (ok.length) return ok[ok.length - 1];
    const first = p.tracks.findIndex((t) => t.kind === "text"); return T.addTrack(p, "text", under >= 0 ? under + 1 : gs.length || ts.length ? top : Math.max(0, first));
  }
  // over the main video, under the titles
  const over = [...p.tracks].reverse().find((t) => t !== main && free(t)); return over || T.addTrack(p, "video");
}
const put = (p: Project, t: Track, c: Clip) => { const at = c.start; T.addClip(p, c, t.id); if (Math.abs(c.start - at) > 0.05) fail(`There's no room at ${r3(at)} s on ${t.name}`); return c; };

function place(c: Clip, e: Record<string, unknown>) {
  const pl = (e.place || {}) as Record<string, unknown>; for (const k of ["x", "y"] as const) if (pl[k] != null) c.transform[k] = num(pl[k], -3, 3, k);
  if (pl.scale != null) c.transform.scale = num(pl.scale, 0.01, 20, "scale"); if (pl.rotation != null) c.transform.rotation = num(pl.rotation, -3600, 3600, "rotation");
  if (e.opacity != null) c.opacity = num(e.opacity, 0, 1, "opacity"); if (e.as) c.name = str(e.as, 60);
}
const easeOf = (v: unknown): Easing | undefined => { if (v == null) return undefined; if (Array.isArray(v) && v.length === 4 && v.every((x) => typeof x === "number" && isFinite(x))) return { bezier: v as [number, number, number, number] };
  const s = String(v); if (["linear", "easeIn", "easeOut", "easeInOut", "hold"].includes(s)) return s as Easing; const b = (EASINGS as Record<string, [number, number, number, number]>)[s]; return b ? { bezier: b } : fail(`Unknown easing "${s.slice(0, 20)}" — linear, easeIn, easeOut, easeInOut, hold or a [x1, y1, x2, y2] curve`); };
const KF_RANGE: Record<string, [number, number]> = { x: [-3, 3], y: [-3, 3], scale: [0, 20], rotation: [-3600, 3600], opacity: [0, 1], volume: [0, 2], "style.letterSpacing": [-0.5, 2] };
function keys(c: Clip, points: unknown) {
  if (!points || typeof points !== "object") fail("points: {scale: [[0, 1], [2, 1.3, \"easeOut\"]], x: […]}");
  for (const [k, list] of Object.entries(points as Record<string, unknown>)) {
    if (!(KF_PROPS as readonly string[]).includes(k) && !(PARAM_COLORS as readonly string[]).some((x) => "color." + x === k) && k !== "style.letterSpacing" && !/^fx\.\w+$/.test(k)) fail(`Can't animate "${k.slice(0, 30)}" — ${KF_PROPS.join(", ")}, color.<value>, fx.<effect id>, style.letterSpacing`);
    if (!Array.isArray(list) || !list.length) { delete (c.keyframes as Record<string, unknown>)[k]; continue; }
    const [lo, hi] = KF_RANGE[k] || (k.startsWith("fx.") ? [0, 2] : [-1, 1]);
    const out: Keyframe[] = list.slice(0, 400).map((q) => { if (!Array.isArray(q)) fail(`${k}: each point is [second in the clip, value, easing]`); const [t, v, ez] = q as unknown[]; const kf: Keyframe = { t: r3(num(t, 0, c.dur, `${k} time`)), v: num(v, lo, hi, `${k} value`) }; const z = easeOf(ez); if (z) kf.ease = z; return kf; });
    (c.keyframes as Record<string, Keyframe[]>)[k] = out.sort((a, b) => a.t - b.t).filter((q, i, l) => !i || q.t > l[i - 1].t);
  }
}
const COL = /^#[0-9a-f]{3,8}$|^rgba?\([\d\s.,%]+\)$/i;
const colour = (v: unknown, what: string) => (COL.test(String(v)) ? String(v) : fail(`${what} must be a colour like #FFCC00`));
/** a title's look: only what TextStyle knows, each value checked */
function styleOf(o: unknown): Partial<TextStyle> {
  if (!o || typeof o !== "object") return {}; const s = o as Record<string, unknown>, out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(s)) switch (k) {
    case "stretch": out.stretch = num(v, 0.3, 4, "stretch"); break; case "fitWidth": out.fitW = v ? num(v, 0.2, 1, "fitWidth") : 0; break;
    case "font": out.font = str(v, 60).replace(/["'\\;{}]/g, ""); break;
    case "size": out.size = num(v, 0.01, 1, "size"); break; case "weight": out.weight = num(v, 100, 900, "weight"); break; case "italic": out.italic = !!v; break;
    case "color": out.color = colour(v, "color"); break; case "accent": out.accent = v == null ? null : colour(v, "accent"); break; case "accentFont": out.accentFont = v == null ? null : str(v, 60).replace(/["'\\;{}]/g, ""); break;
    case "align": out.align = ["start", "center", "end"].includes(String(v)) ? v : fail("align: start, center or end"); break; case "anchor": out.anchor = v === "start" || v === "end" ? v : null; break;
    case "dir": out.dir = ["auto", "rtl", "ltr"].includes(String(v)) ? v : "auto"; break; case "lineHeight": out.lineHeight = num(v, 0.6, 3, "lineHeight"); break; case "letterSpacing": out.letterSpacing = num(v, -0.5, 2, "letterSpacing"); break; case "arc": out.arc = num(v, -1, 1, "arc"); break;
    case "gradient": out.gradient = Array.isArray(v) ? [colour(v[0], "gradient"), colour(v[1], "gradient")] : null; break;
    case "stroke": case "outline2": out[k] = v ? { color: colour((v as Record<string, unknown>).color ?? "#000000", k), width: opt((v as Record<string, unknown>).width, 0, 0.1, k + " width", 0.006) } : null; break;
    case "glow": out.glow = v ? { color: colour((v as Record<string, unknown>).color ?? "#ffffff", "glow"), blur: opt((v as Record<string, unknown>).blur, 0, 0.3, "glow blur", 0.03) } : null; break;
    case "extrude": out.extrude = v ? { color: colour((v as Record<string, unknown>).color ?? "#000000", "extrude"), depth: opt((v as Record<string, unknown>).depth, 0, 1, "depth", 0.12) } : null; break;
    case "shadow": { const q = v as Record<string, unknown> | null; out.shadow = q ? { color: colour(q.color ?? "rgba(0,0,0,0.55)", "shadow"), blur: opt(q.blur, 0, 0.2, "shadow blur", 0.012), x: opt(q.x, -0.2, 0.2, "shadow x", 0), y: opt(q.y, -0.2, 0.2, "shadow y", 0.004) } : null; break; }
    case "box": { const q = v as Record<string, unknown> | null; out.box = q ? { color: colour(q.color ?? "#000000", "box"), opacity: opt(q.opacity, 0, 1, "box opacity", 0.6), pad: opt(q.pad, 0, 2, "box pad", 0.25), radius: opt(q.radius, 0, 1, "box radius", 0.2) } : null; break; }
    default: fail(`Unknown text style "${k.slice(0, 30)}"`);
  }
  return out as Partial<TextStyle>;
}
const animOf = (v: unknown, d: { type: string; dur: number }) => { if (v == null) return d; const o = typeof v === "string" ? { type: v } : (v as Record<string, unknown>); return { type: pick(TEXT_ANIMS, o.type ?? "none", "text animation").id, dur: opt((o as Record<string, unknown>).seconds ?? (o as Record<string, unknown>).dur, 0, 5, "animation seconds", d.dur || 0.4) }; };

/** plain values changed on a clip — each one known and kept inside what the editor's own controls allow */
function change(p: Project, c: Clip, e: Record<string, unknown>) {
  place(c, e); if (e.keyframes) keys(c, e.keyframes);
  if (c.type === "text") {
    if (e.text != null) { const own = c.name === c.text.slice(0, 24); c.text = str(e.text, 2000); if (!c.motion && !e.as && own) c.name = c.text.slice(0, 24); }   // (a name given with "as" stays)
    if (e.template != null) { const t = pick(TEXT_TEMPLATES, e.template, "text template"); c.template = t.id; c.style = textStyle0(t.style as Partial<TextStyle>); c.animIn = { type: t.animIn, dur: 0.4 }; c.animOut = { type: t.animOut, dur: 0.3 }; }
    if (e.style) Object.assign(c.style, styleOf(e.style)); if (e.anim_in != null) c.animIn = animOf(e.anim_in, c.animIn); if (e.anim_out != null) c.animOut = animOf(e.anim_out, c.animOut);
    if (e.props || e.code != null || e.fonts || e.models) { if (!c.motion) fail(`${c.id} is a title — props and code are for motion graphics`); c.motion = { ...c.motion!, props: { ...c.motion!.props, ...((e.props || {}) as Record<string, unknown>), ...(e.code != null ? { code: str(e.code, 60000) } : {}), ...(Array.isArray(e.fonts) ? { fonts: (e.fonts as unknown[]).slice(0, 8).map((f) => str(f, 60)) } : {}), ...(e.models ? { models: e.models } : {}) } }; }
    return;
  }
  const sound = p.assets[c.asset]?.kind === "audio";
  if (e.volume != null) c.volume = num(e.volume, 0, 2, "volume"); if (e.muted != null) c.muted = !!e.muted;
  if (e.fade_in != null) c.fadeIn = num(e.fade_in, 0, c.dur, "fade_in"); if (e.fade_out != null) c.fadeOut = num(e.fade_out, 0, c.dur, "fade_out");
  if (sound) return;
  if (e.blend != null) c.blend = (BLEND_MODES as readonly string[]).includes(String(e.blend)) ? (e.blend as MediaClip["blend"]) : fail("blend: " + BLEND_MODES.join(", "));
  if (e.crop != null) { if (!Array.isArray(e.crop) || e.crop.length !== 4) fail("crop: [left, top, right, bottom], each 0 to 0.95"); c.transform.crop = (e.crop as unknown[]).map((v) => num(v, 0, 0.95, "crop")) as [number, number, number, number]; }
  if (e.flip_h != null) c.transform.flipH = !!e.flip_h; if (e.flip_v != null) c.transform.flipV = !!e.flip_v;
  if (e.choppy != null) c.choppy = num(e.choppy, 0, 30, "choppy") || undefined; if (e.motion_blur != null) c.mblur = num(e.motion_blur, 0, 1, "motion_blur");
  if (e.color) for (const [k, v] of Object.entries(e.color as Record<string, unknown>)) { if (!(PARAM_COLORS as readonly string[]).includes(k)) fail(`Unknown colour value "${k.slice(0, 20)}" — ${PARAM_COLORS.join(", ")}`); (c.color as unknown as Record<string, number>)[k] = num(v, -1, 1, k); }
  if (e.fit != null) fit(p, c, String(e.fit));
}
/** a picture of another shape: whole with bars ("fit"), covering the frame ("fill"), or whole over itself blurred ("blur") */
function fit(p: Project, c: MediaClip, how: string) {
  if (!["fit", "fill", "blur"].includes(how)) fail("fit: fit, fill or blur"); c.fillBg = how === "blur" ? "blur" : null; if (how === "blur") return;
  const a = p.assets[c.asset], [l, t, r, b] = c.transform.crop, rw = p.width / ((a?.w || p.width) * (1 - l - r)), rh = p.height / ((a?.h || p.height) * (1 - t - b));
  c.transform.scale = how === "fill" ? Math.ceil((Math.max(rw, rh) / Math.min(rw, rh)) * 1000) / 1000 : 1;
}

const SHAPED = new Set(["media", "text", "graphic", "motion_code", "scene_3d"]);
/** the clips drawn by code an agent (or the user) wrote: flat, or a 3D scene */
const CODED: Record<string, string> = { motion_code: "code", scene_3d: "scene3d" };
/** one edit; returns the ids of what it made or changed */
function one(p: Project, e: Edit371): { ids?: Id[]; note?: string } {
  const at = e.at == null ? null : num(e.at, 0, 36000, "at");
  if (SHAPED.has(e.do) && at == null && e.do !== "media") fail(`${e.do}: say when it starts (at, in seconds)`);
  switch (e.do) {
    case "project": {
      if (e.name) p.name = str(e.name, 80); if (e.background != null) p.background = colour(e.background, "background"); if (e.fps != null) p.fps = num(e.fps, 10, 120, "fps");
      if (e.aspect != null) { if (!(ASPECTS as string[]).includes(String(e.aspect))) fail("aspect: " + ASPECTS.join(", ")); const s = frameSize(e.aspect as Aspect, "1080p"); p.width = s.w; p.height = s.h; }
      return {};
    }
    case "media": {
      const a = e.asset as Asset | undefined; if (!a || !a.id || !a.src) fail("media: which file?"); if (!p.assets[a!.id]) p.assets[a!.id] = structuredClone(a!); const A = p.assets[a!.id], still = A.kind === "image", snd = A.kind === "audio";
      const c = mediaClip(A, 0), full = still ? Infinity : A.duration || c.dur, sp = opt(e.speed, 0.1, 10, "speed", 1);
      c.in = still ? 0 : opt(e.trim_start, 0, Math.max(0, full - 0.05), "trim_start", 0); c.speed = sp;
      const room = (full - c.in) / sp, want = opt(e.length, 0.01, 36000, "length", still ? 4 : room), loop = !!e.loop && !still && want > room + 0.05;
      c.dur = still || loop ? want : Math.min(want, room); const main = mainTrack371(p), over = snd || e.track === "over" || e.above != null || e.below != null || (e.track != null && e.track !== "main");
      c.start = at ?? (snd ? 0 : over ? 0 : main ? main.clips.reduce((m, x) => Math.max(m, T.clipEnd(x)), 0) : 0); change(p, c, e);
      if (loop) {   // a sound bed repeated to the length asked for
        const t = spot(p, snd ? "audio" : "video", c.start, want, e), ids: Id[] = []; let s = c.start; const end = c.start + want;
        while (end - s > 0.02 && ids.length < 400) { const d: MediaClip = structuredClone(c); d.id = ids.length ? uid("c") : c.id; d.start = s; d.dur = Math.min(room, end - s); d.fadeIn = ids.length ? 0 : c.fadeIn; d.fadeOut = end - (s + d.dur) > 0.02 ? 0 : c.fadeOut; put(p, t, d); ids.push(d.id); s = d.start + d.dur; } return { ids };
      }
      if (over) return { ids: [put(p, spot(p, snd ? "audio" : "video", c.start, c.dur, e), c).id] };
      if (!main || main.locked) fail("The main video track is locked by the user");
      T.addClip(p, c, main!.id, T.overlaps(main!, c.start, c.start + c.dur) ? "insert" : "free"); return { ids: [c.id], ...(want > room + 0.05 && !still ? { note: `the file is ${r3(full)} s long — the clip is ${r3(c.dur)} s` } : {}) };
    }
    case "text": {
      if (!str(e.text).trim()) fail("text: which words?"); const t = pick(TEXT_TEMPLATES, e.template ?? "title", "text template");
      const c = textClip(str(e.text, 2000), at!, { dur: opt(e.length, 0.05, 36000, "length", 3), style: textStyle0({ ...(t.style as Partial<TextStyle>), ...styleOf(e.style) }), template: t.id, animIn: { type: t.animIn, dur: 0.4 }, animOut: { type: t.animOut, dur: 0.3 } });
      change(p, c, { ...e, template: null, style: null }); return { ids: [put(p, spot(p, "text", c.start, c.dur, e), c).id] };
    }
    case "graphic": case "motion_code": case "scene_3d": {
      const code = CODED[e.do]; if (code && !str(e.code).trim()) fail(e.do === "scene_3d" ? "scene_3d: write the code that builds the scene and returns how each moment is shot" : "motion_code: write the code that draws one frame");
      const c = textClip(str(e.as || e.name || (code ? (code === "code" ? "Motion code" : "3D scene") : e.graphic), 60), at!, { dur: opt(e.length, 0.05, 600, "length", 5), animIn: { type: "none", dur: 0 }, animOut: { type: "none", dur: 0 }, motion: { tpl: code || str(e.graphic, 60), props: { ...((e.props || {}) as Record<string, unknown>), ...(code ? { code: str(e.code, 60000), ...(Array.isArray(e.fonts) ? { fonts: (e.fonts as unknown[]).slice(0, 8).map((f) => str(f, 60)) } : {}), ...(e.models ? { models: e.models } : {}) } : {}) } } });
      for (const a of (e.assets || []) as Asset[]) if (!p.assets[a.id]) p.assets[a.id] = structuredClone(a);
      place(c, e); if (e.anim_in != null) c.animIn = animOf(e.anim_in, c.animIn); if (e.anim_out != null) c.animOut = animOf(e.anim_out, c.animOut); if (e.keyframes) keys(c, e.keyframes);
      return { ids: [put(p, spot(p, "text", c.start, c.dur, e, undefined, true), c).id] };
    }
    case "change": {
      const list = Array.isArray(e.clips) ? e.clips : [e.clip]; const ids = list.map((r) => { const f = refClip371(p, r); open(f.track); for (const a of (e.assets || []) as Asset[]) if (!p.assets[a.id]) p.assets[a.id] = structuredClone(a); change(p, f.clip, e); return f.clip.id; }); return { ids };
    }
    case "move": {
      const f = refClip371(p, e.clip), c = f.clip; open(f.track); const s = at ?? c.start, main = mainTrack371(p), skip = new Set([c.id]);
      if (e.position != null) {   // another place in the main track's order (1 = first)
        if (f.track !== main) fail("position is for clips on the main track — use at"); const L = main!.clips.filter((x) => x !== c).sort((a, b) => a.start - b.start), t0 = Math.min(...main!.clips.map((x) => x.start)); L.splice(Math.round(num(e.position, 1, L.length + 1, "position")) - 1, 0, c); let t = t0; for (const x of L) { x.start = t; t += x.dur; } main!.clips = L; T.validTransitions(p); return { ids: [c.id] };
      }
      const kind: TrackKind = f.track.kind, stay = e.track == null && e.above == null && e.below == null; let to = f.track;
      if (!stay) { if (e.track === "main") { if (kind !== "video") fail("Only videos and pictures go on the main track"); to = main!; } else to = spot(p, c.type === "text" ? "text" : kind, s, c.dur, e, skip, !!(c as TextClip).motion); }
      if (T.overlaps(to, s, s + c.dur, skip)) { if (to === main) fail(`The main track already has a clip between ${r3(s)} and ${r3(s + c.dur)} s — use position to change the order`); to = spot(p, kind, s, c.dur, {}, skip, !!(c as TextClip).motion); }
      if (to !== f.track) { f.track.clips = f.track.clips.filter((x) => x !== c); to.clips.push(c); } if (to !== f.track || Math.abs(s - c.start) > T.EPS) T.dropTransitions(p, c.id); c.start = T.snapFrame(s, p.fps); T.sortTrack(to); return { ids: [c.id] };
    }
    case "trim": {
      const f = refClip371(p, e.clip), c = f.clip; open(f.track); const rip = e.close_gap !== false && f.track === mainTrack371(p);
      if (e.trim_start != null) { if (c.type !== "media") fail("trim_start is for videos and sounds"); T.slip(p, c.id, num(e.trim_start, 0, 36000, "trim_start") - (c as MediaClip).in); }
      if (e.length != null) T.trim(p, c.id, "end", c.start + num(e.length, 0.01, 36000, "length"), rip); if (e.start != null) T.trim(p, c.id, "start", num(e.start, 0, 36000, "start"), rip); if (e.end != null) T.trim(p, c.id, "end", num(e.end, 0, 36000, "end"), rip);
      return { ids: [c.id], note: `${r3(c.start)}–${r3(T.clipEnd(c))} s` };
    }
    case "split": { if (at == null) fail("split: at which second?"); const only = e.clip != null ? new Set([refClip371(p, e.clip).clip.id]) : undefined, out = T.splitAt(p, at!, only); if (!out.length) fail(`Nothing to split at ${at} s`); return { ids: out.map((c) => c.id) }; }
    case "remove": { const ids = (Array.isArray(e.clips) ? e.clips : [e.clip]).map((r) => { const f = refClip371(p, r); open(f.track); return f.clip.id; }), m = mainTrack371(p); T.deleteClips(p, ids, e.close_gap == null ? ids.every((id) => m?.clips.some((c) => c.id === id)) : !!e.close_gap); return { ids: [], note: `${ids.length} removed` }; }
    case "remove_time": { const a = num(e.from, 0, 36000, "from"), b = num(e.to, 0, 36000, "to"); if (!cutRange(p, a, b)) fail("remove_time: from must be before to"); return { note: `${r3(b - a)} s taken out` }; }
    case "speed": {
      const f = refClip371(p, e.clip); open(f.track); if (f.clip.type !== "media") fail("speed is for videos and sounds");
      if (e.ramp != null) { const r = pick(RAMPS, e.ramp, "speed ramp"), out = speedRamp(p, f.clip.id, r.curve, { smooth: 1 }); if (!out) fail("This clip can't be ramped (reversed, frozen or too short)"); return { ids: out! }; }
      T.setSpeed(p, f.clip.id, num(e.speed, 0.1, 10, "speed")); return { ids: [f.clip.id], note: `now ${r3(f.clip.dur)} s` };
    }
    case "reverse": { const f = refClip371(p, e.clip); open(f.track); if (f.clip.type !== "media") fail("reverse is for videos"); (f.clip as MediaClip).reverse = e.on == null ? !(f.clip as MediaClip).reverse : !!e.on; return { ids: [f.clip.id] }; }
    case "freeze": { const f = refClip371(p, e.clip), c = T.freezeFrame(p, f.clip.id, at ?? T.clipEnd(f.clip) - 1 / p.fps, opt(e.length, 0.05, 60, "length", 2)); if (!c) fail("That moment can't be frozen (outside the clip, or not a video)"); return { ids: [c!.id] }; }
    case "duplicate": { const f = refClip371(p, e.clip), out = T.duplicate(p, [f.clip.id])[0]; if (!out) fail("Couldn't copy it"); if (e.as) out.name = str(e.as, 60); if (at != null) one(p, { do: "move", clip: out.id, at, track: e.track, above: e.above, below: e.below }); return { ids: [out.id] }; }
    case "detach_sound": { const c = T.detachAudio(p, refClip371(p, e.clip).clip.id); if (!c) fail("This clip has no sound of its own"); return { ids: [c!.id] }; }
    case "keyframes": { const f = refClip371(p, e.clip); open(f.track); keys(f.clip, e.points); return { ids: [f.clip.id] }; }
    case "motion": {
      const f = refClip371(p, e.clip), c = f.clip; open(f.track); const id = str(e.motion, 60); if (!id.startsWith("ac:")) pick(MOTIONS, id, "motion"); for (const k of ["x", "y", "scale", "rotation", "opacity"] as const) delete c.keyframes[k];
      Object.assign(c.keyframes, id.startsWith("ac:") ? animateKeyframes(id.slice(3), c, { w: Math.min(1, c.transform.scale), h: Math.min(1, c.transform.scale) }) : motionKeyframes(id, c)); return { ids: [c.id] };
    }
    case "effect": {
      const f = refClip371(p, e.clip), c = f.clip; open(f.track); if (c.type !== "media") fail("Effects go on videos and pictures"); const m = c as MediaClip, d = pick(EFFECTS, e.effect, "effect"); m.effects = m.effects.filter((x) => x.type !== d.id); if (e.remove) return { ids: [c.id] };
      const params: Record<string, number | string | boolean> = BOX_EFFECTS.has(d.id) ? { amount: 1, x: 0.35, y: 0.35, w: 0.3, h: 0.3 } : { amount: effectAmount(d.id) }; if (e.amount != null) params.amount = num(e.amount, 0, 2, "amount");
      for (const [k, v] of Object.entries((e.params || {}) as Record<string, unknown>)) if (/^\w{1,20}$/.test(k) && ["number", "string", "boolean"].includes(typeof v)) params[k] = typeof v === "string" ? v.slice(0, 40) : (v as number | boolean); m.effects.push({ id: uid("e"), type: d.id, enabled: true, params }); return { ids: [c.id] };
    }
    case "look": { const l = pick(LOOKS, e.look, "look"), list = e.clip == null && e.clips == null ? (mainTrack371(p)?.clips || []).map((c) => c.id) : Array.isArray(e.clips) ? e.clips : [e.clip]; return { ids: list.map((r) => { const f = refClip371(p, r); open(f.track); if (f.clip.type !== "media") fail("Looks go on videos and pictures"); (f.clip as MediaClip).color = { ...color0(), ...l.set }; return f.clip.id; }) }; }
    case "transition": {
      const f = refClip371(p, e.clip); open(f.track); p.transitions = p.transitions.filter((x) => x.a !== f.clip.id); if (e.remove) return { ids: [f.clip.id] };
      const t = pick(TRANSITIONS, e.transition, "transition"), tr = T.addTransition(p, f.clip.id, t.id, opt(e.seconds, 0.05, 5, "seconds", TRANS_DUR[t.id] ?? 0.6)); if (!tr) fail("A transition needs another clip starting where this one ends, on the same track"); return { ids: [tr!.id] };
    }
    case "marker": { const m = T.addMarker(p, at ?? 0, str(e.name, 60)); return { ids: [m.id] }; }
    case "beats": { if (!Array.isArray(e.times)) fail("beats: times is a list of seconds"); p.beats = (e.times as unknown[]).slice(0, 5000).map((t) => r3(num(t, 0, 36000, "a beat"))).sort((a, b) => a - b); return { note: `${p.beats.length} beats on the ruler` }; }
    case "track": { const t = refTrack(p, e.track); if (e.muted != null) t.muted = !!e.muted; if (e.hidden != null) t.hidden = !!e.hidden; if (e.name) t.name = str(e.name, 20); if (e.duck != null) t.duck = num(e.duck, 0, 1, "duck"); return {}; }
    case "ducking": {   // the music goes down while a voice speaks
      const v = (Array.isArray(e.voice_tracks) ? e.voice_tracks : e.voice_tracks != null ? [e.voice_tracks] : []).map((r) => refTrack(p, r).id); p.ducking = { enabled: e.on !== false, amount: opt(e.amount, 0, 1, "amount", p.ducking.amount || 0.7), voiceTracks: v.length ? v : p.ducking.voiceTracks }; return {};
    }
    case "layout": {   // (v380) a whole arrangement in one edit
      const f = e.clip != null ? refClip371(p, e.clip) : null, c = f?.clip || (mainTrack371(p)?.clips || []).find((x) => x.type === "media" && p.assets[x.asset]?.kind !== "audio"); if (!c || c.type !== "media") fail("layout: put a video on the main track first"); if (f) open(f.track);
      const k = String(e.layout || ""), had = new Set(p.tracks.flatMap((t) => t.clips.map((x) => x.id)));
      if (k === "laptop") onLaptop(p); else if (k === "words") videoInWords(p, c!.id, str(e.text, 40) || "NOOI", e.color ? colour(e.color, "color") : undefined);
      else if (k === "speaker") { const pics = (Array.isArray(e.media) ? e.media : []).map(String).filter((i) => p.assets[i] && i !== (c as MediaClip).asset); if (!pics.length) fail("layout speaker: media is a list of the pictures or videos to show (ids from nooi_studio_read)"); if (!talkBroll(p, c!.id, pics, Array.isArray(e.cuts) ? e.cuts.map(Number).filter(Number.isFinite) : [])) fail("layout speaker: the clip is too short"); }
      else fail("layout: laptop, words or speaker"); return { ids: p.tracks.flatMap((t) => t.clips.map((x) => x.id)).filter((i) => !had.has(i)) };
    }
    case "captions": {
      if (!Array.isArray(e.lines) || !e.lines.length) fail("captions: lines is a list of {text, start, end}"); const t = pick(TEXT_TEMPLATES, e.template ?? "caption", "text template"), look = styleOf(e.style), y = opt(e.y, -0.5, 0.5, "y", 0.3);
      let tr = p.tracks.find((x) => x.name === "Captions" && x.kind === "text"); if (tr && !tr.locked) { const gone = new Set(tr.clips.map((c) => c.id)); tr.clips = []; p.transitions = p.transitions.filter((x) => !gone.has(x.a) && !gone.has(x.b)); } else { tr = T.addTrack(p, "text", 0); tr.name = "Captions"; }
      const ids: Id[] = []; for (const l of (e.lines as Record<string, unknown>[]).slice(0, 2000)) { const s = num(l.start, 0, 36000, "a line's start"), n = num(l.end, 0, 36000, "a line's end"); if (n <= s || !str(l.text).trim()) continue; const c = textClip(str(l.text, 300), s, { dur: n - s, style: textStyle0({ ...(t.style as Partial<TextStyle>), ...look }), template: t.id, animIn: { type: "none", dur: 0 }, animOut: { type: "none", dur: 0 } }); c.transform.y = y; put(p, tr, c); ids.push(c.id); } return { ids };
    }
  }
  return fail(`Unknown edit "${str(e.do, 40)}" — nooi_studio_guide lists them`);
}
export const EDITS371 = ["project", "media", "text", "graphic", "motion_code", "scene_3d", "captions", "change", "move", "trim", "split", "remove", "remove_time", "speed", "reverse", "freeze", "duplicate", "detach_sound", "keyframes", "motion", "effect", "look", "transition", "marker", "beats", "track", "ducking"];

/** the edits of one request applied to `p` in place. strict (the server): the first edit that can't be done stops everything and
 *  says which; not strict (an open editor whose project may have moved on): it is left out and the others are made */
export function applyEdits371(p: Project, edits: Edit371[], seed: string, strict = true): Done371[] {
  return withIds(seed, () => edits.map((e, i) => {
    try { const r = one(p, e); return { edit: i + 1, do: e.do, ...r }; }
    catch (x) { const m = String((x as Error).message || x); if (strict) throw Object.assign(new Error(`Edit ${i + 1} (${String(e.do).slice(0, 30)}): ${m}`), { edit: i + 1 }); return { edit: i + 1, do: e.do, error: m }; }
  }));
}
/** an op on a copy of the project, with what the editor does after every change (attached clips follow, composites stay together).
 *  Made before (its first new clip is there already): nothing happens twice. */
export function applyOp371(p0: Project, op: Pick<Op371, "seed" | "edits">, strict = true): { project: Project; done: Done371[] } {
  const p: Project = structuredClone(p0); if (seen371(p0, op.seed)) return { project: p0, done: [] };
  const done = applyEdits371(p, op.edits, op.seed, strict); follow(p0, p); linkComps(p0, p); noteEdits(p0, p); T.validTransitions(p); for (const t of p.tracks) T.sortTrack(t); p.updatedAt = Date.now(); return { project: p, done };
}
export const seen371 = (p: Project, seed: string) => p.tracks.some((t) => t.clips.some((c) => c.id.slice(1, 1 + seed.length) === seed)) || p.transitions.some((x) => x.id.includes(seed)) || p.markers.some((m) => m.id.includes(seed));

/** the project in plain words and numbers, for an agent to read */
export function describe371(p: Project, o: { full?: boolean } = {}) {
  const main = mainTrack371(p), box = (c: Clip) => ({ ...(c.transform.x || c.transform.y ? { x: r3(c.transform.x), y: r3(c.transform.y) } : {}), ...(c.transform.scale !== 1 ? { scale: r3(c.transform.scale) } : {}), ...(c.transform.rotation ? { rotation: r3(c.transform.rotation) } : {}), ...(c.opacity !== 1 ? { opacity: c.opacity } : {}) });
  const cut = (v: unknown) => (typeof v === "string" && v.length > 160 && !o.full ? v.slice(0, 160) + "…" : v);
  const one = (c: Clip): Record<string, unknown> => ({ id: c.id, name: c.name || "", start: r3(c.start), end: r3(T.clipEnd(c)),
    ...(c.type === "media" ? { file: p.assets[c.asset]?.name || c.asset, kind: p.assets[c.asset]?.kind, ...(c.in ? { trim_start: r3(c.in) } : {}), ...(c.speed !== 1 ? { speed: c.speed } : {}), ...(c.reverse ? { reversed: true } : {}), ...(c.muted ? { muted: true } : c.volume !== 1 ? { volume: c.volume } : {}), ...(c.effects.length ? { effects: c.effects.map((x) => x.type + " " + (x.params.amount ?? "")) } : {}), ...(c.blend !== "normal" ? { blend: c.blend } : {}), ...(c.fillBg ? { fit: "blur" } : {}) }
      : c.motion ? { [c.motion.tpl === "code" ? "motion_code" : c.motion.tpl === "scene3d" ? "scene_3d" : "graphic"]: c.motion.tpl === "code" || c.motion.tpl === "scene3d" ? cut(c.motion.props.code) : c.motion.tpl, ...(c.motion.tpl === "code" || c.motion.tpl === "scene3d" ? {} : { props: Object.fromEntries(Object.entries(c.motion.props).map(([k, v]) => [k, cut(v)])) }) }
        : { text: c.text, template: c.template, font: c.style.font, size: c.style.size, color: c.style.color, in: c.animIn.type, out: c.animOut.type }),
    ...box(c), ...(Object.keys(c.keyframes).length ? { keyframes: Object.fromEntries(Object.entries(c.keyframes as Keyframes).map(([k, l]) => [k, (l || []).slice(0, o.full ? 400 : 12).map((q) => [q.t, r3(q.v)])])) } : {}) });
  return { name: p.name, size: `${p.width}x${p.height}`, fps: p.fps, seconds: r3(T.duration(p)), background: p.background,
    tracks: p.tracks.map((t) => ({ track: t.name, kind: t.kind, ...(t === main ? { main: true } : {}), ...(t.muted ? { muted: true } : {}), ...(t.hidden ? { hidden: true } : {}), ...(t.locked ? { locked: true } : {}), clips: t.clips.map(one) })).filter((t) => t.clips.length || t.main),
    note: "Tracks are listed from the top: a clip on an upper track is drawn over the ones under it.",
    transitions: p.transitions.map((x) => ({ after: x.a, transition: x.type, seconds: x.dur })), markers: p.markers.map((m) => ({ time: r3(m.t), name: m.name })), ...(p.beats.length ? { beats: p.beats.length, first_beats: p.beats.slice(0, 8).map(r3) } : {}), ...(p.ducking.enabled ? { ducking: true } : {}) };
}
