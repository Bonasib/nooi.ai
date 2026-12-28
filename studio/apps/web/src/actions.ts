// What the buttons, the keys and ⌘K do — one place, so every way of asking does the same thing (and is one undo step).
import { addWhenKnown } from "./exactfill360";
import * as C from "@nooi/editor-core";
import type { Asset, Clip, MediaClip, Project, TextClip } from "@nooi/editor-core";
import i18n from "./i18n";
import { autosave, editor, playerRef, toast, ui, markPick } from "./state";
import { importFiles } from "./media/library";
import { libList } from "./media/lib368";
import { SFX } from "./media/sfx";
import { defaultsOf, templateOf } from "./motion/templates";

const t = (k: string, o?: Record<string, unknown>) => i18n.t(k, o) as string;
export const now = () => playerRef.current?.clock.t ?? editor.playhead;
export const selected = (): Clip[] => editor.selection.map((id) => C.findClip(editor.project, id)?.clip).filter(Boolean) as Clip[];
export const sel1 = (): Clip | null => selected()[0] || null;
export function run<T>(label: string, fn: (p: Project) => T): T { const r = editor.run(label, fn); autosave(); return r; }

export function addAsset(a: Asset, at?: number, trackId?: string | null) {
  if (a.kind === "lut") { applyLut(a.id); return; }
  if (a.kind === "font") { toast(t("toast.fontReady", { name: a.name }), "ok"); return; }
  // (v360) a video or sound goes on the timeline only once its real length is known (never a 4 s placeholder)
  if ((a.kind === "video" || a.kind === "audio") && !(a as { still?: boolean }).still && !C.exactDur(a)) {
    if (!editor.project.assets[a.id]) run("import", (p) => { p.assets[a.id] = a; });
    void addWhenKnown(a, (b) => addAsset(b, at, trackId)); return;
  }
  const c = run("add", (p) => { if (!p.assets[a.id]) p.assets[a.id] = a; return C.addAssetClip(p, p.assets[a.id], at ?? (a.kind === "audio" ? now() : C.mainTrackEnd(p, "video")), trackId || null); });
  editor.select([c.id]); playerRef.current?.resize();
  return c;
}
export function addAssets(list: Asset[]) { run("import", (p) => { for (const a of list) p.assets[a.id] = a; }); }
export function addText(templateId = "title", text?: string) {
  const tpl = C.TEXT_TEMPLATES.find((x) => x.id === templateId) || C.TEXT_TEMPLATES[0];
  const c = run("text", (p) => C.addClip(p, C.textClip(text || t("text.default"), now(), { style: C.textStyle0(tpl.style as Partial<C.TextStyle>), animIn: { type: tpl.animIn, dur: 0.4 }, animOut: { type: tpl.animOut, dur: 0.3 }, template: tpl.id })));
  markPick(); editor.select([c.id]); ui.set({ inspector: "text" }); return c;
}
/** (v227) a nooi Motion graphic at the playhead: a title clip drawn frame by frame by its template, with the template's own props */
export function addMotion(id: string, at = now()) {
  const tpl = templateOf(id); if (!tpl) return null; const lang = ui.get().lang, name = lang === "ar" ? tpl.ar : tpl.en;
  const c = run("motion graphic", (p) => C.addClip(p, C.textClip(name, at, { dur: tpl.dur, name, animIn: { type: "none", dur: 0 }, animOut: { type: "none", dur: 0 }, motion: { tpl: id, props: defaultsOf(tpl, lang) } })));
  markPick(); editor.select([c.id]); ui.set({ inspector: "mg" }); return c;
}
/** one of the picked motion graphic's props (a slider drags as one undo step through `live`) */
export function setMotionProp(k: string, v: unknown) { setProp("motion.props." + k, v, "motion graphic"); }
export function split() {
  editor.prune(); const ids = editor.selection.filter((id) => { const f = C.findClip(editor.project, id); return f && now() > f.clip.start && now() < C.clipEnd(f.clip); });   // selected clips under the playhead; none → every track
  const out = run("split", (p) => C.splitAt(p, now(), new Set(ids)));
  if (!out.length) toast(t("toast.nothingToSplit"), "info");
}
export function del(ripple = false) {
  const ids = editor.selection; if (!ids.length) return;
  // the magnetic main track closes its gaps: a plain delete on V1 ripples (what is attached downstream moves with it)
  const sp = C.spineOf(editor.project); if (!ripple && editor.project.magnetic !== false && sp && ids.every((id) => sp.clips.some((c) => c.id === id))) ripple = true;
  run(ripple ? "rippleDelete" : "delete", (p) => C.deleteClips(p, ids, ripple)); editor.select([]); playerRef.current?.prune();
}
export function duplicate() { const ids = editor.selection; if (!ids.length) return; const out = run("duplicate", (p) => C.duplicate(p, ids)); editor.select(out.map((c) => c.id)); }
let clip: Clip[] = [];
export function copy() { clip = selected().map((c) => JSON.parse(JSON.stringify(c))); if (clip.length) toast(t("toast.copied", { n: clip.length }), "info"); }
export function paste() {
  if (!clip.length) return; const at = now(), first = Math.min(...clip.map((c) => c.start));
  const out = run("paste", (p) => clip.map((c) => C.addClip(p, { ...JSON.parse(JSON.stringify(c)), id: C.uid("c"), start: at + (c.start - first) } as Clip)));
  editor.select(out.map((c) => c.id));
}
export function marker() { run("marker", (p) => C.addMarker(p, now(), "")); }
export function nextMarker(dir: 1 | -1) {
  const p = editor.project, tt = now(); const pts = [...p.markers.map((m) => m.t), ...p.tracks.flatMap((x) => x.clips.flatMap((c) => [c.start, C.clipEnd(c)]))].sort((a, b) => a - b);
  const n = dir > 0 ? pts.find((x) => x > tt + 1e-3) : [...pts].reverse().find((x) => x < tt - 1e-3); if (n != null) playerRef.current?.seek(n);
}
export function speed(v: number) { const c = sel1(); if (c?.type === "media") run("speed", (p) => C.setSpeed(p, c.id, v)); }
export function reverse() { const c = sel1(); if (c?.type === "media") run("reverse", (p) => C.COMMANDS.reverse.run(p, { id: c.id })); }
export function freeze() { const c = sel1(); if (c?.type !== "media") return; const f = run("freeze", (p) => C.freezeFrame(p, c.id, now(), 2)); if (f) { editor.select([f.id]); toast(t("toast.frozen"), "ok"); } }
export function detach() {
  const c = sel1(); if (c?.type !== "media") return; const s = run("detach", (p) => C.detachAudio(p, c.id));
  if (s) toast(t("toast.detached"), "ok"); else toast(t("toast.noSound"), "info");
}
export function setProp(path: string, value: unknown, label = "change") { const ids = editor.selection; if (!ids.length) return; run(label, (p) => { for (const id of ids) C.setPath(p, id, path, value); }); }
// a slider: one undo step for the whole drag
export const live = {
  start(label: string) { editor.begin(label); },
  set(path: string, value: unknown) { const ids = editor.selection; if (!editor.inTx) editor.begin("change"); editor.live((p) => { for (const id of ids) C.setPath(p, id, path, value); }); },
  end() { editor.commit(); autosave(); },
};
export function keyframe(prop: C.KfProp) {
  const c = sel1(); if (!c) return; const local = now() - c.start; if (local < 0 || local > c.dur) { toast(t("toast.playheadOutside"), "info"); return; }
  const has = (c.keyframes[prop] || []).some((k) => Math.abs(k.t - local) < 1e-3);
  run("keyframe", (p) => { const f = C.findClip(p, c.id)!; f.clip.keyframes = has ? C.removeKeyframe(f.clip.keyframes, prop, local) : C.setKeyframe(f.clip.keyframes, prop, local, C.propAt(f.clip, prop, local)); });
}
/** (v294) ◆ for a colour value, an effect's amount or a title's letter spacing: a keyframe at the playhead (or removed when one is there) */
export function keyParam(k: C.ParamKey) {
  const c = sel1(); if (!c) return; const local = now() - c.start; if (local < 0 || local > c.dur) { toast(t("toast.playheadOutside"), "info"); return; }
  if (C.paramBase(c, k) == null) return; const has = (c.keyframes[k] || []).some((x) => Math.abs(x.t - local) < 1e-3);
  run("keyframe", (p) => { const f = C.findClip(p, c.id)!; f.clip.keyframes = has ? C.removeKeyframe(f.clip.keyframes, k, local) : C.setKeyframe(f.clip.keyframes, k, local, C.paramAt(f.clip, k, local)); });
}
export function applyEffect(type: string) {
  const c = sel1(); if (c?.type !== "media") { toast(t("toast.pickClip"), "info"); return; }
  run("effect", (p) => { const m = C.findClip(p, c.id)!.clip as MediaClip; if (!m.effects.some((e) => e.type === type)) m.effects.push({ id: C.uid("e"), type, enabled: true, params: C.BOX_EFFECTS.has(type) ? { amount: 1, x: 0.35, y: 0.35, w: 0.3, h: 0.3 } : { amount: C.effectAmount(type) } }); });
  ui.set({ inspector: "effects" });
}
export function applyLook(id: string) {
  const c = sel1(); if (c?.type !== "media") { toast(t("toast.pickClip"), "info"); return; }
  const look = C.LOOKS.find((l) => l.id === id)!; run("look", (p) => { const m = C.findClip(p, c.id)!.clip as MediaClip; m.color = { ...C.color0(), ...look.set }; });
}
export function applyLut(assetId: string) {
  const c = sel1(); if (c?.type !== "media") { toast(t("toast.pickClip"), "info"); return; }
  run("lut", (p) => { const m = C.findClip(p, c.id)!.clip as MediaClip; m.lut = { asset: assetId, amount: 1 }; }); ui.set({ inspector: "color" });
}
export function applyTransition(type: string, clipId?: string, o: { sound?: boolean } = {}) {
  const id = clipId || sel1()?.id; if (!id) { toast(t("toast.pickCut"), "info"); return; }
  // (v334) each transition has its own length (a coin flip or smoke needs longer than a punch-in cut)
  const tr = run("transition", (p) => C.addTransition(p, id, type, C.TRANS_DUR[type] ?? 0.6));
  if (!tr) { editor.undo(); toast(t("toast.noNext"), "info"); return; }
  toast(t("toast.transition"), "ok");
  // (v334) its sound (nooi's own, made on the device) placed so it lands on the cut — one per cut: a new pick replaces the old one,
  // and a pick with the sound off takes the cut's old sound away (it belonged to the transition that was there)
  if (o.sound) void transitionSound(tr); else dropTrSound(tr);
}
const trKey = (tr: C.Transition) => tr.a + ">" + tr.b;
function dropTrSound(tr: C.Transition) {
  if (!editor.project.tracks.some((x) => x.clips.some((c) => (c as { trSfx334?: string }).trSfx334 === trKey(tr)))) return;
  run("transition sound", (p) => { for (const tk of p.tracks) tk.clips = tk.clips.filter((c) => (c as { trSfx334?: string }).trSfx334 !== trKey(tr)); });
}
export async function transitionSound(tr: C.Transition) {
  const sfx = C.TRANS_SFX[tr.type]; const b = C.findClip(editor.project, tr.b)?.clip; if (!sfx || !b) return null;
  const { sfxFile } = await import("./media/sfx"); const f = await sfxFile(sfx); if (!f) return null;
  dropTrSound(tr);
  const at = Math.max(0, b.start - (C.SFX_LEAD[sfx] ?? 0.2));
  const c = await addMade(f, { kind: "sound", at }); if (!c) return null;
  run("transition sound", (p) => { const k = C.findClip(p, c.id)?.clip as (Clip & { trSfx334?: string }) | undefined; if (k) { k.trSfx334 = trKey(tr); if (k.type === "media") k.volume = 0.8; } });
  return c;
}
export function format(aspect: C.Aspect | string) {
  // (v293) an agent or a script may pass a platform ("tiktok") or a wrong value: a platform takes its aspect,
  // anything else is refused — before, it wrote NaN into the project's height and the picture disappeared
  const a = (C.ASPECTS as string[]).includes(aspect) ? aspect as C.Aspect : C.PRESETS.find((x) => x.id === aspect)?.aspect;
  if (!a) { toast(t("toast.badFormat"), "info"); return; }
  const { w, h } = C.frameSize(a, "1080p"); run("format", (p) => { p.width = w; p.height = h; }); playerRef.current?.resize();
}
export function textSet(path: string, value: unknown) { const c = sel1(); if (c?.type === "text") run("text", (p) => C.setPath(p, c.id, path, value)); }
export const isText = (c: Clip | null): c is TextClip => !!c && c.type === "text";
export function undo() { const l = editor.undo(); if (l) { autosave(); playerRef.current?.prune(); } }
export function redo() { const l = editor.redo(); if (l) autosave(); }
export function toggleMagnetic() {
  const on = editor.project.magnetic === false;
  run("magnetic", (p) => { p.magnetic = on; if (on) C.anchorAll(p); else for (const t of p.tracks) for (const c of t.clips) delete c.anchor; });
  toast(t(on ? "mag.on" : "mag.off"), "info");
}
export function zoom(f: number) { ui.set((s) => ({ zoom: Math.max(4, Math.min(600, s.zoom * f)) })); }

// back to the middle at full size, not turned (position, size and turn keyframes go too; crop and flips stay)
export function resetTransform() {
  const c = sel1(); if (!c) return;
  run("reset position", (p) => { const f = C.findClip(p, c.id); if (!f) return; Object.assign(f.clip.transform, { x: 0, y: 0, scale: 1, rotation: 0 }); for (const k of ["x", "y", "scale", "rotation"] as const) delete f.clip.keyframes[k]; });
}
// a motion preset: ordinary keyframes on the picked clip (its x / y / scale / turn / opacity points are replaced)
export function applyMotion(id: string, clipId?: string) {
  const c = clipId ? C.findClip(editor.project, clipId)?.clip : sel1(); if (!c) { toast(t("toast.pickClip"), "info"); return; }
  run("motion", (p) => { const f = C.findClip(p, c.id); if (!f) return; for (const k of ["x", "y", "scale", "rotation", "opacity"] as const) delete f.clip.keyframes[k];
    Object.assign(f.clip.keyframes, id.startsWith("ac:") ? C.animateKeyframes(id.slice(3), f.clip, pictureBox(p, f.clip)) : C.motionKeyframes(id, f.clip)); });   // ("ac:" — the classic editor's motions)
}
// where a clip's picture sits in the frame (fractions of the frame, centre and size) — its source fitted into the frame, cropped,
// scaled and moved as it is at `local` seconds (titles: about the size of their words)
export function pictureBox(p: Project, c: Clip, local = 0): { cx: number; cy: number; w: number; h: number } {
  let x = C.propAt(c, "x", local), y = C.propAt(c, "y", local), s = C.propAt(c, "scale", local);
  const pl = c.lay && local > 0 ? C.place369(p, c, c.start + local, { x, y, scale: s, rotation: 0 }, p.width / p.height) : null; if (pl) { x = pl.x; y = pl.y; s = pl.scale; }   // (v369) where the scene's camera shows it
  if (c.type === "text" && c.motion) return { cx: 0.5 + x, cy: 0.5 + y, w: s, h: s };   // (v227) a motion graphic is drawn on the whole frame
  if (c.type === "text") { const n = Math.max(1, ...c.text.replace(c.style.accent ? /\*/g : /$^/, "").split("\n").map((l) => l.length)), lines = c.text.split("\n").length, fw = c.style.fitW && !c.style.spread ? Math.max(0.2, Math.min(1, c.style.fitW)) : 0, w = (fw || Math.min(1, c.style.size * 0.55 * n * (p.height / p.width))) * s;
    // (v332) a text anchored by its start / end edge has its middle half a width away from its place (mirrored for Arabic)
    const an = c.style.anchor, sh = an === "start" || an === "end" ? ((an === "start") !== /[\u0590-\u08ff]/.test(c.text) ? 1 : -1) * w / 2 : 0;
    return { cx: 0.5 + x + sh, cy: 0.5 + y, w, h: Math.min(1, c.style.size * 1.3 * lines * (c.style.stretch || 1) * (fw ? fw / Math.max(0.05, c.style.size * 0.5 * n * (p.height / p.width)) : 1)) * s }; }
  const a = p.assets[c.asset]; const aw = a?.w || p.width, ah = a?.h || p.height, cr = c.transform.crop;
  const cw = aw * Math.max(0.05, 1 - cr[0] - cr[2]), ch = ah * Math.max(0.05, 1 - cr[1] - cr[3]), k = Math.min(p.width / cw, p.height / ch);
  return { cx: 0.5 + x, cy: 0.5 + y, w: ((cw * k) / p.width) * s, h: ((ch * k) / p.height) * s };
}

// a file made in the studio (sticker, logo, sound effect) → the library, then onto the overlay video track (V2) or the second
// sound track (A2) at the playhead, with a size / place / length of its own
/** (v380) a sound from the library shows its own name on the timeline, not the file's (snd-m-whoosh-hard) */
function soundName380(file: string, ar: boolean): string {
  const m = /^(snd|sfx)-(.+)\.\w+$/.exec(file); if (!m) return "";
  const x = m[1] === "snd" ? libList().find((s) => s.id === m[2]) : SFX.find((s) => s.id === m[2]); return x ? (ar ? x.ar : x.en) : "";
}
export async function addMade(file: File, o: { kind: "overlay" | "sound"; dur?: number; scale?: number; x?: number; y?: number; at?: number }) {
  const r = await importFiles([file]); const a = r.assets[0]; if (!a) return null;
  const c = run(o.kind === "sound" ? "sound effect" : "sticker", (p) => {
    p.assets[a.id] = a;
    // the preferred track (V2 / A2) if it is free for that time, else another free one (never the main V1 for an overlay), else a
    // new track on top — so a logo for the whole video starts at 0 even when a sticker is already there
    const at = o.at ?? now(), len = o.dur || (a.kind === "image" ? 4 : a.duration || 1);
    const vids = p.tracks.filter((t) => t.kind === "video"), auds = p.tracks.filter((t) => t.kind === "audio"), main = vids[vids.length - 1];
    const pool = o.kind === "sound" ? [...auds.filter((t) => t.name === "A2"), ...auds.filter((t) => t.name !== "A2").reverse()] : [...vids.filter((t) => t.name === "V2"), ...vids.filter((t) => t.name !== "V2" && t !== main)];
    const tr = pool.find((t) => !t.locked && !C.overlaps(t, at, at + len)) || (o.kind === "sound" ? C.addTrack(p, "audio") : C.addTrack(p, "video", 0));
    const clip = C.addAssetClip(p, p.assets[a.id], at, tr.id);
    const nm = soundName380(file.name, ui.get().lang === "ar"); if (nm) clip.name = nm;
    if (o.dur) clip.dur = o.dur; if (o.scale != null) clip.transform.scale = o.scale; if (o.x != null) clip.transform.x = o.x; if (o.y != null) clip.transform.y = o.y;
    return clip;
  });
  markPick(); editor.select([c.id]); playerRef.current?.resize(); return c;
}
// a logo / picture in a corner: its place worked out from the frame and the picture's own shape
export function cornerOf(p: Project, a: { w?: number; h?: number }, corner: "tl" | "tr" | "bl" | "br", scale = 0.18, margin = 0.035) {
  const W = p.width, H = p.height, w = a.w || 512, h = a.h || 512, k = Math.min(W / w, H / h), cw = (w * k * scale) / W, ch = (h * k * scale) / H;
  const x = 0.5 - cw / 2 - margin * (H / W), y = 0.5 - ch / 2 - margin;
  return { x: corner.endsWith("l") ? -x : x, y: corner.startsWith("t") ? -y : y };
}
export function placeCorner(corner: "tl" | "tr" | "bl" | "br") {
  const c = sel1(); if (c?.type !== "media") { toast(t("toast.pickClip"), "info"); return; }
  run("corner", (p) => { const f = C.findClip(p, c.id); if (!f || f.clip.type !== "media") return; const a = p.assets[f.clip.asset]; const s = f.clip.transform.scale < 0.6 ? f.clip.transform.scale : 0.18; Object.assign(f.clip.transform, { scale: s }, cornerOf(p, a || {}, corner, s)); });
}

// a split-screen collage: the picked video / picture clips — or, with nothing picked, the clips on the main video track (v303:
// not the newest files of the library) — each fill a cell, cropped to the cell's shape, never stretched, on tracks of their own,
// from the playhead (or where those clips start), as long as the shortest. The clips used leave the main track, so nothing plays
// twice underneath; only the first cell keeps its sound (every cell talking at once is noise — unmute another in its settings).
export function splitScreen(cols: number, rows: number) {
  const n = cols * rows, p0 = editor.project;
  const isVis = (c: { type: string; asset?: string }) => c.type === "media" && ["video", "image"].includes(p0.assets[(c as MediaClip).asset]?.kind || "");
  let src = selected().filter(isVis) as MediaClip[];
  if (!src.length) { const mt = [...p0.tracks].reverse().find((x) => x.kind === "video" && !x.locked); src = ((mt?.clips || []).filter(isVis) as MediaClip[]).sort((a, b) => a.start - b.start); }
  src = src.slice(0, n);
  type One = { a: Asset; c?: MediaClip };
  const use: One[] = src.length ? src.map((c) => ({ a: p0.assets[c.asset], c })) : Object.values(p0.assets).filter((a) => a.kind === "video" || a.kind === "image").sort((a, b) => b.createdAt - a.createdAt).slice(0, n).map((a) => ({ a }));
  if (!use.length) { toast(t("tpl.needClips"), "info"); return; }
  const start = src.length ? Math.min(...src.map((c) => c.start)) : now();
  const dur = Math.max(1, Math.min(...use.map((u) => (u.c ? u.c.dur : u.a.kind === "image" ? 5 : u.a.duration || 5))));
  const ids = run("split screen", (p) => {
    if (src.length) C.deleteClips(p, src.map((c) => c.id), false);
    const W = p.width, H = p.height, cwF = 1 / cols, chF = 1 / rows, A = (cwF * W) / (chF * H);
    return use.map(({ a, c: from }, i) => {
      const tr = C.addTrack(p, "video"); const c = C.addAssetClip(p, p.assets[a.id] || a, start, tr.id) as MediaClip; c.dur = dur;
      if (from) { c.in = from.in; c.speed = from.speed; c.reverse = from.reverse; c.volume = from.volume; c.muted = from.muted; c.color = structuredClone(from.color); c.effects = structuredClone(from.effects); }
      if (i > 0) c.muted = true;
      const w = a.w || 1920, h = a.h || 1080; let l = 0, tp = 0;
      if (w / h > A) l = (1 - (h * A) / w) / 2; else tp = (1 - w / A / h) / 2;
      const cw = w * (1 - 2 * l), ch = h * (1 - 2 * tp), k = Math.min(W / cw, H / ch);
      const col = i % cols, row = Math.floor(i / cols);
      c.transform = { ...c.transform, crop: [l, tp, l, tp], scale: (cwF * W) / (cw * k), x: (col + 0.5) * cwF - 0.5, y: (row + 0.5) * chF - 0.5 };
      return c.id;
    });
  });
  editor.select(ids); playerRef.current?.resize();
  if (use.length < n) toast(t("tpl.more", { n: n - use.length }), "info");
}
/** (v303) how much of the frame the visual clips together cover at time t (a 24×24 grid) — a split screen's cells cover it all */
export function covered(p: Project, t: number): number {
  const G = 24, hit = new Uint8Array(G * G);
  for (const tr of p.tracks) { if (tr.kind !== "video" || tr.hidden) continue;
    for (const c of tr.clips) { if (c.type !== "media" || c.adjust || t < c.start || t > c.start + c.dur) continue; const a = p.assets[c.asset]; if (!a || a.kind === "audio") continue;
      if (c.fillBg) return 1;
      const b = pictureBox(p, c, Math.max(0, t - c.start)), x0 = Math.max(0, Math.floor((b.cx - b.w / 2) * G + 0.01)), x1 = Math.min(G, Math.ceil((b.cx + b.w / 2) * G - 0.01)), y0 = Math.max(0, Math.floor((b.cy - b.h / 2) * G + 0.01)), y1 = Math.min(G, Math.ceil((b.cy + b.h / 2) * G - 0.01));
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) hit[y * G + x] = 1; } }
  let n = 0; for (const v of hit) n += v; return n / (G * G);
}
// Instant mode: the library's videos and pictures one after another on V1 (3 s each) with cross dissolves
export function instantMontage() {
  const list = Object.values(editor.project.assets).filter((a) => a.kind === "video" || a.kind === "image").sort((a, b) => a.createdAt - b.createdAt).slice(0, 20);
  if (list.length < 2) { toast(t("tpl.needClips"), "info"); return; }
  const ids = run("instant montage", (p) => {
    const at0 = C.mainTrackEnd(p, "video"); let at = at0; const out: string[] = [];
    for (const a of list) { const c = C.addAssetClip(p, p.assets[a.id], at, null) as MediaClip; c.dur = Math.min(3, a.kind === "image" ? 3 : a.duration || 3); at = c.start + c.dur; out.push(c.id); }
    for (let i = 0; i < out.length - 1; i++) C.addTransition(p, out[i], "fade", 0.5);
    return out;
  });
  editor.select([]); toast(t("tpl.montaged", { n: ids.length }), "ok");
}

/** (v298) clips of another shape that leave empty bars at time t (the bottom-most picture showing there), or every such clip */
export function barClips(p = editor.project, t: number | null = null): string[] {
  const out: string[] = [];
  const vis = p.tracks.filter((tr) => tr.kind === "video" && !tr.hidden);
  for (const tr of vis) for (const c of tr.clips) {
    if (c.type !== "media" || c.fillBg || c.adjust || c.lay || c.placed) continue; const a = p.assets[c.asset]; if (!a || a.kind === "audio" || !a.w || !a.h) continue;
    if (t != null && (t < c.start || t > c.start + c.dur)) continue;
    if (c.pano?.on) continue;
    // (v309) a clip that moves (a slow zoom, a pan) is checked across its length: bars at any moment count — a zoom from 1× leaves them
    const moving = !!(c.keyframes.scale?.length || c.keyframes.x?.length || c.keyframes.y?.length);
    const at = moving ? [0, 0.25, 0.5, 0.75, 1].map((k) => k * c.dur) : [0];
    let cov = 1; for (const l of at) { const b = pictureBox(p, c, l), ox = Math.max(0, Math.min(1, b.cx + b.w / 2) - Math.max(0, b.cx - b.w / 2)), oy = Math.max(0, Math.min(1, b.cy + b.h / 2) - Math.max(0, b.cy - b.h / 2)); cov = Math.min(cov, ox * oy); }
    if (cov < 0.93 && cov > 0.2 && covered(p, t ?? c.start + Math.min(0.05, c.dur / 2)) < 0.97) out.push(c.id);   // (v303) not when other clips fill the rest
  }
  return out;
}
/** (v298) fill the empty bars: "blur" puts the same picture, enlarged and blurred, behind it; "fill" enlarges the clip itself to cover */
export function barsFix(mode: "blur" | "fill", ids = barClips()) {
  if (!ids.length) return 0; const p = editor.project;
  run(mode === "blur" ? "blurred background" : "fill the frame", (q) => { for (const id of ids) { const f = C.findClip(q, id); if (!f || f.clip.type !== "media") continue; const c = f.clip;
    if (mode === "blur") { c.fillBg = "blur"; continue; }
    const a = p.assets[c.asset]; const aw = a?.w || q.width, ah = a?.h || q.height; const cw = aw * (1 - c.transform.crop[0] - c.transform.crop[2]), ch = ah * (1 - c.transform.crop[1] - c.transform.crop[3]);
    const rw = q.width / cw, rh = q.height / ch, need = Math.round(Math.max(rw, rh) / Math.min(rw, rh) * 1000) / 1000;
    const ks = c.keyframes.scale;
    if (ks?.length) {   // (v309) a moving clip keeps its move: every scale point is raised so its smallest one covers the frame
      const lo = Math.min(...ks.map((k) => k.v)); if (lo < need) { const f = need / lo; for (const k of ks) k.v = Math.round(k.v * f * 1000) / 1000; c.transform.scale = Math.round(c.transform.scale * f * 1000) / 1000; }
    } else Object.assign(c.transform, { x: 0, y: 0, scale: need }); } });
  return ids.length;
}
