// One moment of the timeline → the compositor. The preview and the export both use this; they only differ in where frames come from.
import { brushOn, brushPhase, compsOf, flowMap, fxPasses, followOffset, followTurn, layersAt, lockOffset, panoAt, pinAt, place369, propAt, rigAt, sourceTime, srcLimit, twinOf, viewMembers, withParams } from "@nooi/editor-core";
import type { View360 } from "@nooi/editor-core";
import type { Asset, MediaClip, Project } from "@nooi/editor-core";
import type { Compositor, LayerDraw, Src } from "./compositor";
import { textCanvas } from "./text";
import { motionCanvas } from "../motion/render";

export interface Frame { src: Src; w: number; h: number; key: string; dynamic: boolean; fid?: number }   // fid: the video frame shown (unchanged → not uploaded again)
export type FrameFor = (clip: MediaClip, asset: Asset, srcT: number) => Frame | null;
export type LutFor = (assetId: string) => { tex: WebGLTexture; size: number } | null;

/** (v360) how a "behind subject" composite is shown in the preview: everything (comp), the original alone, the clean plate, the
 *  foreground's alpha (white on black), the title alone, or the difference from the original. Set by its panel; the export always
 *  draws the composite */
const hw393 = (f: { w: number; h: number }, c: MediaClip) => { const [l, t, r, b] = c.transform.crop; return (f.h * Math.max(0.05, 1 - t - b)) / Math.max(1, f.w * Math.max(0.05, 1 - l - r)); };
/** (v393) the editor's preview only: one effect alone, or the clip without its effects and motion brush (the "before" view) */
export const FX393: { solo: { clip: string; fx: string } | null; plain: string | null } = { solo: null, plain: null };
export const VIEW360: { comp: string | null; mode: View360 } = { comp: null, mode: "comp" };
export function drawMoment(comp: Compositor, p: Project, t: number, frameFor: FrameFor, lutFor: LutFor): number {
  const cv = VIEW360.comp && VIEW360.mode !== "comp" && comp.preview ? compsOf(p).find((x) => x.id === VIEW360.comp) || null : null;
  const show = cv ? viewMembers(cv, VIEW360.mode) : null, members = cv ? new Set([cv.base, cv.plate, cv.title, cv.fg, cv.matte, cv.mask].filter(Boolean) as string[]) : null;
  comp.begin(cv && (VIEW360.mode === "alpha" || VIEW360.mode === "title") ? "#000000" : p.background); comp.time = t; let n = 0;
  const layers = layersAt(p, t);
  // (v277) track mattes: a clip with a matte uses the top clip of the track just above it at this moment, which isn't drawn itself
  const matteOf = new Map<number, number>(), used = new Set<number>();
  layers.forEach((L, i) => {
    const c = L.clip; if (c.type !== "media" || !c.matte) return; const ti = p.tracks.indexOf(L.track); if (ti <= 0) return;
    const above = p.tracks[ti - 1]; let j = -1; layers.forEach((M, k) => { if (M.track === above) j = k; });
    if (j >= 0) { matteOf.set(i, j); used.add(j); }
  });
  const build = (L: (typeof layers)[number], local0: number, dt = 0): LayerDraw | null => {
    const local = local0 + dt, at = Math.max(0, Math.min(L.clip.dur, local)), c = withParams(twinOf(p, L.clip), at);   // (v357) a cut-out copy moves with its original   // (v294) keyframed colour, effect amounts, spacing
    const opacity = Math.max(0, Math.min(1, propAt(c, "opacity", at)));
    const fo = c.follow ? followOffset(p, c, t + dt, comp.W, comp.H) : [0, 0], ft = c.follow ? followTurn(p, c, t + dt) : { rot: 0, scale: 1 };   // (v325) a tracked hand turns / sizes it too
    const base = { transform: c.transform, x: propAt(c, "x", at) + fo[0], y: propAt(c, "y", at) + fo[1], scale: propAt(c, "scale", at) * ft.scale, rotation: propAt(c, "rotation", at) + ft.rot, trans: L.trans || null };
    // (v369) a piece of a layered scene, seen through the scene's camera
    const pl = c.lay ? place369(p, c, t + dt, base, comp.W / comp.H) : null; if (pl) { if (pl.opacity <= 0.002) return null; base.x = pl.x; base.y = pl.y; base.scale = pl.scale; base.rotation = pl.rotation; }
    const layOp = pl ? pl.opacity : 1; const fxs = pl && pl.blur > 0.015 && c.type === "media" ? [...c.effects, { id: "_dof369", type: "blur", enabled: true, params: { amount: Math.min(1.6, pl.blur) } }] : c.type === "media" ? c.effects : [];
    if (c.type === "media" && c.adjust) {   // (v278) an adjustment layer: its colour, LUT and effects on everything under it
      const lut = c.lut ? lutFor(c.lut.asset) : null;
      return { src: null as unknown as Src, w: comp.W, h: comp.H, key: "", tex: comp.current(), flipY: true, premul: false, transform: { ...c.transform, crop: [0, 0, 0, 0], flipH: false, flipV: false }, x: 0, y: 0, scale: 1, rotation: 0, trans: L.trans || null,
        opacity, blend: c.blend, color: c.color, effects: c.effects, lut: lut ? { ...lut, amount: c.lut!.amount } : null, fit: "frame", rig: rigAt(c.rig, at) };
    }
    if (c.type === "media") {
      const a = p.assets[c.asset]; if (!a || a.kind === "audio") return null;
      const lq = c.choppy && c.choppy > 0 ? Math.floor(local0 * c.choppy + 1e-6) / c.choppy : local0, f = frameFor(c, a, sourceTime(c, lq, srcLimit(p, c))); if (!f) return null;   // (v317) stop motion holds each picture
      if (c.track?.lock) { const lk = lockOffset(c, a, at, comp.W, comp.H); base.x += lk.dx; base.y += lk.dy; base.scale *= lk.zoom; }
      const lut = c.lut ? lutFor(c.lut.asset) : null; const pa = panoAt(c, at); const r = Math.PI / 180;
      return { ...f, ...base, opacity: opacity * layOp, blend: c.blend, color: c.color, effects: fxs, lut: lut ? { ...lut, amount: c.lut!.amount } : null, fit: pa ? "frame" : "contain", stacked: a.alpha === "stacked" && a.kind === "video", premul: !!(a as Asset & { premul?: boolean }).premul,   // (premul: a baked motion graphic, its colour over black)
        flow: brushOn(c.brush) && !(comp.preview && FX393.plain === c.id) ? { key: c.id + JSON.stringify([c.brush.strokes, c.brush.pins]), map: () => flowMap(c.brush!, 1 / hw393(f, c)), n: 96, amount: 0.02 + 0.13 * c.brush.amount, phase: brushPhase(c.brush, at, c.dur), hw: hw393(f, c) } : null,
        cmask: c.cmask || null, rig: rigAt(c.rig, at), pano: pa ? { yaw: pa.yaw * r, pitch: pa.pitch * r, roll: pa.roll * r, fov: Math.max(10, Math.min(170, pa.fov)) * r } : null };
    }
    const rr = c.motion ? motionCanvas(c, local0, comp.W, comp.H, p) : textCanvas(c, local0, comp.W, comp.H, p.fps || comp.fps || 30);
    return { src: rr.cv as unknown as Src, w: comp.W, h: comp.H, key: "txt:" + c.id, dynamic: rr.changed && dt === 0, ...base,
      x: base.x + rr.look.dx, y: base.y + rr.look.dy, scale: base.scale * rr.look.scale, rotation: base.rotation + ((rr.look as { rot?: number }).rot || 0), opacity: opacity * layOp * rr.look.opacity, blend: "normal", fit: "frame" };
  };
  layers.forEach((L, i) => {
    if (used.has(i)) return;
    if (members && members.has(L.clip.id) && !show!.has(L.clip.id) && !(VIEW360.mode === "diff")) return;
    const c = L.clip, local = L.local; const d = build(L, local); if (!d) return;
    const pq = pinAt(p, c, t); if (pq) d.pin = pq;   // (v360) a title pinned in perspective (and bound to a tracked surface)
    if (cv && VIEW360.mode === "alpha" && c.id === cv.fg) d.aview = true;
    const mj = matteOf.get(i); if (mj != null && c.type === "media" && c.matte) { const md = build(layers[mj], layers[mj].local); if (md) d.matte = { tex: comp.alone(md), mode: c.matte.mode, invert: !!c.matte.invert, feather: c.matte.feather }; }
    // (v277) motion blur: only where the layer really moves within the shutter
    const sh = Math.max(0, Math.min(1, c.mblur || 0)) / Math.max(1, comp.fps);
    if (sh > 0) {
      const N = Math.max(2, comp.blurN), ss: LayerDraw[] = [];
      for (let k = 0; k < N; k++) { const s = build(L, local, (k / (N - 1) - 0.5) * sh); if (s) ss.push(s); }
      const a0 = ss[0], a1 = ss[ss.length - 1];
      const moves = a0 && a1 && (Math.abs(a0.x - a1.x) * comp.W + Math.abs(a0.y - a1.y) * comp.H + Math.abs(a0.scale - a1.scale) * comp.H + Math.abs(a0.rotation - a1.rotation) * 8 > 0.75);
      if (moves) { comp.blurred(ss, { opacity: d.opacity, blend: d.blend, matte: d.matte || null }); n++; return; }
    }
    // (v298) a picture of another shape with "blurred background": the same frame, enlarged to cover the frame and blurred, drawn first
    if (c.type === "media" && c.fillBg === "blur" && d.fit === "contain" && !d.pano && !d.matte) { const g = bgLayer(d, comp.W, comp.H); if (g) { comp.draw(g); n++; } }
    // (v393) effects in an order of their own (or over a motion brush), one pass each; in the preview one can be looked at alone or none at all
    if (c.type === "media" && !c.adjust && d.effects?.length) {
      if (comp.preview && FX393.plain === c.id) d.effects = d.effects.filter((e) => e.type === "key"); else if (comp.preview && FX393.solo?.clip === c.id) d.effects = d.effects.filter((e) => e.type === "key" || e.id === FX393.solo!.fx);
      const ps = d.pin ? [d.effects] : fxPasses(c, d.effects); if (ps.length > 1) { comp.passes(d, ps); n++; return; }
    }
    comp.draw(d); n++;
  });
  if (cv && VIEW360.mode === "diff") { const bi = layers.findIndex((L) => L.clip.id === cv.base); if (bi >= 0) { const d = build(layers[bi], layers[bi].local); if (d) { comp.draw({ ...d, blend: "difference", opacity: 1 }); n++; } } }
  comp.present(); return n;
}

/** (v298) the blurred copy behind a picture that doesn't fill the frame: enlarged until it covers the frame, a little darker */
export function bgLayer(d: LayerDraw, W: number, H: number): LayerDraw | null {
  const cr = d.transform?.crop || [0, 0, 0, 0], sw = d.w * (1 - cr[0] - cr[2]), sh = d.h * (1 - cr[1] - cr[3]); if (!(sw > 0 && sh > 0)) return null;
  const fa = W / H, sa = sw / sh, k = Math.max(fa / sa, sa / fa); if (k < 1.02) return null;
  const color = d.color ? { ...d.color, exposure: (d.color.exposure || 0) - 0.18 } : d.color;
  return { ...d, key: d.key, x: 0, y: 0, scale: Math.max(1, d.scale) * k * 1.08, rotation: 0, color, effects: [{ id: "_bg298", type: "blur", enabled: true, params: { amount: 2 } }], blend: "normal", matte: null };
}

