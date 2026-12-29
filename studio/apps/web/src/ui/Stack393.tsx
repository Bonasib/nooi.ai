// (v393) The clip's effects as a stack (order, alone, off, reset, saved sets), the motion brush for a still picture with its painting
// on the preview, a transition's place on its cut, and two recordings lined up by their sound — heard before it is kept.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { PointerEvent as RPE } from "react";
import { useTranslation } from "react-i18next";
import { Btn, Icon, Seg, Slider } from "@nooi/ui";
import * as C from "@nooi/editor-core";
import type { BrushStroke, Clip, FxPreset, MediaClip, Project, Transition } from "@nooi/editor-core";
import { autosave, createStore, editor, playerRef, toast, ui, useProject, useUI } from "../state";
import * as A from "../actions";
import { FX393 } from "../engine/render";
import { decodeSound, fileOf, monoOf } from "../media/library";
import { Modal } from "./Dialogs";
import { useSyncExternalStore } from "react";

const put = (id: string, label: string, fn: (c: MediaClip) => void) => A.run(label, (q) => { const f = C.findClip(q, id); if (f && f.clip.type === "media") fn(f.clip); });
const redraw = () => playerRef.current?.resize();
const read = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) || "") as T; } catch { return d; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };

// ---- favourites (the star on a tile) and saved sets, kept on this device
export const fav393 = createStore<{ list: string[] }>({ list: read<string[]>("nooi.fav393", []).filter((x) => typeof x === "string").slice(0, 80) });
export const useFav = () => useSyncExternalStore(fav393.subscribe, () => fav393.get().list);
export function toggleFav(k: string) { const l = fav393.get().list; const n = l.includes(k) ? l.filter((x) => x !== k) : [k, ...l].slice(0, 80); fav393.set({ list: n }); write("nooi.fav393", n); }
const presets = (): FxPreset[] => read<unknown[]>("nooi.fxp393", []).map(C.cleanPreset).filter((x): x is FxPreset => !!x).slice(0, 24);

/** what stands above the clip's effects: before / after, saved sets */
export function FxHead({ c }: { c: MediaClip }) {
  const { t } = useTranslation(); const [list, setList] = useState(presets); const [name, setName] = useState<string | null>(null); const [, tick] = useState(0); const own = c.effects.filter((e) => e.type !== "key"), any = own.length > 0 || C.brushOn(c.brush);
  useEffect(() => () => { if (FX393.solo || FX393.plain) { FX393.solo = null; FX393.plain = null; redraw(); } }, [c.id]);
  const plain = (on: boolean) => { FX393.plain = on ? c.id : null; redraw(); tick((n) => n + 1); };
  const save = () => { const p = C.toPreset(name || "", c); if (!p.list.length) return; const n = [p, ...list.filter((x) => x.name !== p.name)].slice(0, 24); write("nooi.fxp393", n); setList(n); setName(null); toast(t("s393.saved", { n: p.name }), "ok"); };
  const apply = (p: FxPreset) => put(c.id, "effect preset", (m) => { m.effects = [...m.effects.filter((e) => e.type === "key"), ...p.list.map((e) => ({ id: C.uid("e"), type: e.type, enabled: true, params: { ...e.params } }))]; m.fxOrder = p.order || undefined; });
  return (<div className="fxh393">
    {any && <div className="row wrap378"><button type="button" className="chip" aria-pressed={FX393.plain === c.id} onClick={() => plain(FX393.plain !== c.id)} data-testid="fx-before"><Icon name="eye" size={14} />{t("s393.before")}</button>
      {own.length > 0 && (name == null ? <button type="button" className="chip" onClick={() => setName("")} data-testid="fx-save"><Icon name="plus" size={14} />{t("s393.save")}</button>
        : <span className="fxn393"><input className="ns-input" autoFocus maxLength={40} value={name} placeholder={t("s393.name")} aria-label={t("s393.name")} dir="auto" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") save(); if (e.key === "Escape") { e.stopPropagation(); setName(null); } }} data-testid="fx-name" /><Btn icon="check" label={t("s393.save")} onClick={save} testid="fx-name-ok" /></span>)}</div>}
    {list.length > 0 && <div className="fxp393" role="group" aria-label={t("s393.sets")}>{list.map((p) => <span key={p.name}><button type="button" className="chip" onClick={() => apply(p)} title={t("s393.use")} data-testid="fx-set"><bdi>{p.name}</bdi></button><button type="button" className="x393" aria-label={t("s393.del", { n: p.name })} title={t("s393.del", { n: p.name })} onClick={() => { const n = list.filter((x) => x !== p); write("nooi.fxp393", n); setList(n); }}><Icon name="close" size={14} /></button></span>)}</div>}
  </div>);
}
/** one effect's own row of tools */
export function FxTools({ c, i }: { c: MediaClip; i: number }) {
  const { t } = useTranslation(); const [, tick] = useState(0); const e = c.effects[i], vis = c.effects.filter((x) => x.type !== "key"), k = vis.indexOf(e), solo = FX393.solo?.fx === e.id;
  return (<div className="fxt393">
    <Btn icon="up393" ghost label={t("s393.up")} disabled={k <= 0} onClick={() => put(c.id, "effect order", (m) => void C.moveFx(m, e.id, -1))} testid={"fx-up-" + e.type} />
    <Btn icon="down393" ghost label={t("s393.down")} disabled={k >= vis.length - 1} onClick={() => put(c.id, "effect order", (m) => void C.moveFx(m, e.id, 1))} testid={"fx-down-" + e.type} />
    <Btn icon="eye" ghost pressed={solo} label={t("s393.solo")} onClick={() => { FX393.solo = solo ? null : { clip: c.id, fx: e.id }; redraw(); tick((n) => n + 1); }} testid={"fx-solo-" + e.type} />
    <Btn icon="undo" ghost label={t("s393.reset")} onClick={() => put(c.id, "effect reset", (m) => { m.effects[i] = C.resetFx(m.effects[i], C.effectAmount(e.type)); const kf = { ...m.keyframes } as Record<string, unknown>; delete kf["fx." + e.id]; m.keyframes = kf as MediaClip["keyframes"]; })} testid={"fx-reset-" + e.type} />
  </div>);
}
export function FxParams({ c, i }: { c: MediaClip; i: number }) {
  const lang = useUI((s) => s.lang); const e = c.effects[i], l = C.EFFECT_PARAMS[e.type]; if (!l) return null;
  return <>{l.map((d) => <Slider key={d.k} label={lang === "ar" ? d.ar : d.en} value={C.fxParam(e, d.k)} min={d.min} max={d.max} step={d.step} unit={d.unit} onChange={(v) => A.live.set("effects." + i + ".params." + d.k, v)} onCommit={A.live.end} testid={"fxp-" + e.type + "-" + d.k} />)}</>;
}

// ---- the motion brush
interface BSt { clip: string | null; tool: "move" | "hold" | "pin"; r: number }
export const brush393 = createStore<BSt>({ clip: null, tool: "move", r: 0.08 });
const useBrush = () => useSyncExternalStore(brush393.subscribe, () => brush393.get());
const setBrush = (id: string, label: string, fn: (b: C.MotionBrush) => void) => put(id, label, (m) => { const b = m.brush ? { ...m.brush, strokes: [...m.brush.strokes], pins: [...m.brush.pins] } : C.BRUSH0(); fn(b); m.brush = b.strokes.length || b.pins.length ? b : null; });
/** flow · keep still · pin, and the brush's size (in the settings; on a phone they lie on the picture, where the painting is) */
function BrushTools() { const { t } = useTranslation(); const s = useBrush(); return <><Seg label={t("s393.b.tool")} value={s.tool} onChange={(v) => brush393.set({ tool: v })} options={(["move", "hold", "pin"] as const).map((v) => ({ v, label: t("s393.b." + v) }))} />
  {s.tool !== "pin" && <Slider label={t("s393.b.size")} value={s.r} min={0.02} max={0.25} fmt={(v) => Math.round(v * 100) + "%"} onChange={(v) => brush393.set({ r: v })} />}</>; }
export function BrushSection({ c }: { c: MediaClip }) {
  const { t } = useTranslation(); const s = useBrush(), b = c.brush, on = s.clip === c.id;
  const start = () => { if (on) { brush393.set({ clip: null }); return; } const pl = playerRef.current; pl?.pause(); if (pl && (pl.clock.t < c.start || pl.clock.t >= C.clipEnd(c))) pl.seek(c.start); brush393.set({ clip: c.id }); };
  const loop = () => { const pl = playerRef.current; if (!pl) return; brush393.set({ clip: null }); ui.set({ loop: true }); pl.seek(c.start); pl.play(); };
  return (<div className="pro277" data-testid="brush">
    <p className="hint">{t("s393.b.hint")}</p>
    <Btn icon="brush" primary={!on && !b} pressed={on} onClick={start} testid="brush-paint">{t(on ? "s393.b.done" : "s393.b.paint")}</Btn>
    {on && <BrushTools />}
    {b && <><Slider label={t("s393.b.amount")} value={b.amount} min={0} max={1} fmt={(v) => Math.round(v * 100) + "%"} onChange={(v) => A.live.set("brush.amount", v)} onCommit={A.live.end} testid="brush-amount" />
      <Slider label={t("s393.b.loop")} value={b.loop} min={1} max={8} step={0.5} unit="s" onChange={(v) => A.live.set("brush.loop", v)} onCommit={A.live.end} />
      <div className="row wrap378"><Btn icon="play" onClick={loop} testid="brush-play">{t("s393.b.see")}</Btn><Btn icon="undo" onClick={() => setBrush(c.id, "brush stroke", (x) => { if (x.strokes.length) x.strokes.pop(); else x.pins.pop(); })}>{t("s393.b.last")}</Btn><Btn icon="trash" ghost danger onClick={() => put(c.id, "brush off", (m) => { m.brush = null; })} testid="brush-clear">{t("s393.b.clear")}</Btn></div></>}
  </div>);
}
/** (a phone) the brush at the foot of the screen, in the place of the clip's tools */
export function BrushBar() { const { t } = useTranslation(); const s = useBrush(); return <div className="brbar393" role="group" aria-label={t("s393.b.title")}><BrushTools /><div className="row"><Btn icon="undo" onClick={() => s.clip && setBrush(s.clip, "brush stroke", (x) => { if (x.strokes.length) x.strokes.pop(); else x.pins.pop(); })}>{t("s393.b.last")}</Btn><Btn primary icon="check" onClick={() => brush393.set({ clip: null })} testid="brush-ok">{t("s393.b.done")}</Btn></div></div>; }
/** painting on the preview: places are kept in the clip's own picture, so they stay with it when it is moved, sized or cropped */
export function BrushOverlay() {
  const { t } = useTranslation(); const s = useBrush(); const p = useProject(); const box = useRef<HTMLDivElement>(null); const [live, setLive] = useState<[number, number][] | null>(null);
  useEffect(() => (s.clip ? editor.subscribe(() => { if (!editor.selection.includes(s.clip!)) brush393.set({ clip: null }); }) : undefined), [s.clip]);   // (another clip picked: painting ends)
  const f = s.clip ? C.findClip(p, s.clip) : null, c = f?.clip.type === "media" ? (f.clip as MediaClip) : null; if (!c) return null;
  const local = Math.max(0, Math.min(c.dur, (playerRef.current?.clock.t ?? c.start) - c.start)), b = A.pictureBox(p, c, local), rot = (C.propAt(c, "rotation", local) * Math.PI) / 180, F = p.width / p.height, cr = c.transform.crop, cw = 1 - cr[0] - cr[2], ch = 1 - cr[1] - cr[3];
  // frame place → picture place, and back for drawing the strokes
  const toPic = (x: number, y: number): [number, number] => { const dx = (x - b.cx) * F, dy = y - b.cy, u = (dx * Math.cos(-rot) - dy * Math.sin(-rot)) / F / b.w, v = (dx * Math.sin(-rot) + dy * Math.cos(-rot)) / b.h; return [c.transform.flipH ? 0.5 - u : 0.5 + u, c.transform.flipV ? 0.5 - v : 0.5 + v]; };
  const toFrame = ([u0, v0]: [number, number]): [number, number] => { const u = (c.transform.flipH ? 0.5 - u0 : u0 - 0.5) * b.w * F, v = (c.transform.flipV ? 0.5 - v0 : v0 - 0.5) * b.h; return [b.cx + (u * Math.cos(rot) - v * Math.sin(rot)) / F, b.cy + u * Math.sin(rot) + v * Math.cos(rot)]; }; void cw; void ch;
  const at = (e: { clientX: number; clientY: number }): [number, number] => { const r = box.current!.getBoundingClientRect(); return toPic((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); };
  const down = (e: RPE) => {
    e.preventDefault(); e.stopPropagation(); const p0 = at(e); if (p0[0] < 0 || p0[0] > 1 || p0[1] < 0 || p0[1] > 1) return;
    if (s.tool === "pin") { setBrush(c.id, "brush pin", (x) => { x.pins.push(p0); }); return; }
    const pts = [p0]; setLive([p0]); (e.target as Element).setPointerCapture?.(e.pointerId);
    const mv = (ev: PointerEvent) => { const q = at(ev), l = pts[pts.length - 1]; if (Math.hypot(q[0] - l[0], q[1] - l[1]) < 0.012) return; pts.push([Math.max(0, Math.min(1, q[0])), Math.max(0, Math.min(1, q[1]))]); setLive([...pts]); };
    const up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); removeEventListener("pointercancel", up); setLive(null); if (s.tool === "move" && pts.length < 2) { toast(t("s393.b.drag"), "info"); return; } setBrush(c.id, "brush stroke", (x) => { x.strokes.push({ kind: s.tool as "move" | "hold", pts: pts.slice(0, 400), r: s.r }); }); };
    addEventListener("pointermove", mv); addEventListener("pointerup", up); addEventListener("pointercancel", up);
  };
  const line = (x: BrushStroke, i: number | string) => { const q = x.pts.map(toFrame), w = x.r * 2 * b.w; const a = q[Math.max(0, q.length - 4)], z = q[q.length - 1], L = Math.hypot((z[0] - a[0]) * F, z[1] - a[1]) || 1, ux = ((z[0] - a[0]) * F) / L, uy = (z[1] - a[1]) / L, k = 0.03; const head = [[z[0], z[1]], [z[0] - ((ux + uy * 0.6) * k) / F, z[1] - (uy - ux * 0.6) * k], [z[0] - ((ux - uy * 0.6) * k) / F, z[1] - (uy + ux * 0.6) * k]];
    return <g key={i} className={x.kind}><polyline points={(q.length > 1 ? q : [q[0], q[0]]).map((y) => y[0] * F + "," + y[1]).join(" ")} style={{ strokeWidth: w * F }} />{x.kind === "move" && q.length > 1 && <><polyline className="ar" points={q.map((y) => y[0] * F + "," + y[1]).join(" ")} /><polygon points={head.map((y) => y[0] * F + "," + y[1]).join(" ")} /></>}</g>; };
  return (<div className="bhov brov393" ref={box} onPointerDown={down} role="application" aria-label={t("s393.b.how." + s.tool)} data-testid="brush-overlay"><span className="tag277">{t("s393.b.how." + s.tool)}</span>
    <svg viewBox={`0 0 ${F} 1`} preserveAspectRatio="none" aria-hidden="true">{(c.brush?.strokes || []).map(line)}{live && line({ kind: s.tool === "hold" ? "hold" : "move", pts: live, r: s.r }, "l")}{(c.brush?.pins || []).map((q, i) => { const [x, y] = toFrame(q); return <circle key={i} cx={x * F} cy={y} r={0.014} className="ppt" />; })}</svg>
    <button type="button" className="x277" onPointerDown={(e) => e.stopPropagation()} onClick={() => brush393.set({ clip: null })} data-testid="brush-done">{t("s393.b.done")}</button></div>);
}

// ---- a transition on its cut
/** its settings stand over the page beside its button (inside the timeline they were cut off at its edge) */
export function TransPop({ from, onClose, children }: { from: React.RefObject<HTMLButtonElement | null>; onClose: () => void; children: React.ReactNode }) {
  const { t } = useTranslation(); const ref = useRef<HTMLDivElement>(null); const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => { const put = () => { const b = from.current?.getBoundingClientRect(), r = ref.current?.getBoundingClientRect(); if (!b || !r) return; const up = b.top - r.height - 8; setAt({ left: Math.max(8, Math.min(innerWidth - r.width - 8, b.left + b.width / 2 - r.width / 2)), top: up >= 8 ? up : Math.max(8, Math.min(innerHeight - r.height - 8, b.bottom + 8)) }); };
    put(); const ro = new ResizeObserver(put); if (ref.current) ro.observe(ref.current); addEventListener("resize", put); return () => { ro.disconnect(); removeEventListener("resize", put); }; }, []);
  useEffect(() => { const out = (e: Event) => { const x = e.target as Node; if (!ref.current?.contains(x) && !from.current?.contains(x)) onClose(); }, key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); from.current?.focus(); } }; addEventListener("pointerdown", out, true); addEventListener("keydown", key, true); return () => { removeEventListener("pointerdown", out, true); removeEventListener("keydown", key, true); }; }, []);
  return createPortal(<div className="trpop p393t" ref={ref} role="dialog" aria-label={t("s393.t.title")} style={{ left: at?.left ?? 0, top: at?.top ?? 0, visibility: at ? "visible" : "hidden" }}>{children}</div>, document.body);
}
export function TransProps({ tr }: { tr: Transition }) {
  const { t } = useTranslation(); const p = useProject(), held = C.transHeld(p, tr), n = Math.round(tr.dur * p.fps); const set = (fn: (x: Transition) => void) => A.run("transition", (q) => { const x = q.transitions.find((y) => y.id === tr.id); if (x) fn(x); });
  const max = Math.max(1, Math.floor(Math.min(...[tr.a, tr.b].map((id) => (C.findClip(p, id)?.clip.dur || 0.1) * 0.9)) * p.fps));
  return (<div className="trp393" data-testid="trans-props">
    <label className="ns-field"><span>{t("s393.t.frames")}</span><input className="ns-input" type="number" min={1} max={max} step={1} value={n} onChange={(e) => { const v = Math.max(1, Math.min(max, Math.round(+e.target.value) || 1)); set((x) => { x.dur = v / p.fps; }); }} data-testid="trans-frames" /></label>
    <Seg label={t("s393.t.place")} value={tr.align || "center"} onChange={(v) => set((x) => { x.align = v === "center" ? undefined : (v as "start" | "end"); })} options={(["end", "center", "start"] as const).map((v) => ({ v, label: t("s393.t." + v) }))} />
    <label className="row"><input type="checkbox" checked={tr.ease === "smooth"} onChange={(e) => { const v = e.target.checked; set((x) => { x.ease = v ? "smooth" : undefined; }); }} /> {t("s393.t.smooth")}</label>
    {held > 0 && <div className="hint warnline" role="status" data-testid="trans-held">{t("s393.t.held", { n: Math.round(held * p.fps) })} {tr.align !== "end" && <button type="button" className="linkbtn" onClick={() => set((x) => { x.align = "end"; })} data-testid="trans-fix">{t("s393.t.fix")}</button>}</div>}
    <Btn icon="target" onClick={() => void matchCut(tr, t)} testid="trans-match">{t("s393.t.match")}</Btn>
  </div>);
}
/** the second clip placed so its subject stands where the first one's did, easing back to its own place in 0.6 s */
async function matchCut(tr: Transition, t: (k: string) => string) {
  const p = editor.project, a = C.findClip(p, tr.a)?.clip, b = C.findClip(p, tr.b)?.clip; if (a?.type !== "media" || b?.type !== "media") { toast(t("s393.t.noSubject"), "info"); return; }
  toast(t("s393.t.looking"), "info");
  try {
    const { subjectBox } = await import("../media/track"); const end = { ...a, in: a.reverse ? a.in : a.in + Math.max(0, a.dur - 0.12) * a.speed, dur: Math.min(0.12, a.dur), reverse: false } as MediaClip, first = { ...b, in: b.reverse ? b.in + Math.max(0, b.dur - 0.12) * b.speed : b.in, dur: Math.min(0.12, b.dur), reverse: false } as MediaClip;
    const [x, y] = [await subjectBox(p, end, { fast: true }), await subjectBox(p, first, { fast: true })]; if (!x || !y) { toast(t("s393.t.noSubject"), "warn"); return; }
    // the boxes are shares of each clip's own picture: put into the frame as each clip stands at the cut
    const inFrame = (c: MediaClip, q: [number, number, number, number], l: number): C.Box393 => { const f = A.pictureBox(p, c, l); return [f.cx + (q[0] - 0.5) * f.w, f.cy + (q[1] - 0.5) * f.h, q[2] * f.w, q[3] * f.h]; };
    const now = { x: C.propAt(b, "x", 0), y: C.propAt(b, "y", 0), scale: C.propAt(b, "scale", 0) }, m = C.matchPlace(inFrame(a, x, a.dur), inFrame(b, y, 0), now), back = Math.min(0.6, b.dur * 0.6);
    A.run("match cut", (q) => { const f = C.findClip(q, b.id); if (!f) return; for (const k of ["x", "y", "scale"] as const) if (!(f.clip.keyframes[k] || []).length) f.clip.keyframes[k] = [{ t: 0, v: m[k], ease: "easeInOut" }, { t: back, v: now[k], ease: "easeInOut" }]; }); toast(t("s393.t.matched"), "ok");
  } catch { toast(t("s393.t.noSubject"), "warn"); }
}

// ---- lined up by sound
const heard = (p: Project, c: Clip | undefined): c is MediaClip => !!c && c.type === "media" && c.freeze == null && !c.reverse && p.assets[c.asset]?.kind !== "image" && p.assets[c.asset]?.hasAudio !== false;
export const canAlign = (p: Project, ids: string[]) => ids.length === 2 && ids.every((id) => heard(p, C.findClip(p, id)?.clip)) && C.findClip(p, ids[0])!.track.id !== C.findClip(p, ids[1])!.track.id;
export function AlignDialog({ ids }: { ids: string[] }) {
  const { t } = useTranslation(); const [r, setR] = useState<(C.SoundMatch & { move: string; to: number; from: number; ref: string }) | null>(null), [err, setErr] = useState(""), [on, setOn] = useState(false); const done = useRef(false);
  const name = (id: string) => { const c = C.findClip(editor.project, id)?.clip as MediaClip | undefined; return c ? c.name || editor.project.assets[c.asset]?.name || "" : ""; };
  useEffect(() => {
    let live = true; void (async () => {
      try {
        const p = editor.project; let [x, y] = ids.map((id) => C.findClip(p, id)!); if (x.track.locked && y.track.locked) { setErr(t("s393.a.locked")); return; }
        // the main track's picture stays: the other recording moves to it; a locked track never moves
        if (!x.track.locked && (y.track.locked || (y.track.kind === "video" && x.track.kind === "audio"))) [x, y] = [y, x]; const A0 = x.clip as MediaClip, B0 = y.clip as MediaClip;
        const snd = async (c: MediaClip) => { const f = await fileOf(p.assets[c.asset]), b = f && (await decodeSound(f)); if (!b) return null; const m = monoOf(b), i = Math.floor(c.in * b.sampleRate); return { x: m.subarray(i, Math.min(m.length, i + Math.floor(c.dur * c.speed * b.sampleRate))), rate: b.sampleRate }; };
        const [a, b] = [await snd(A0), await snd(B0)]; if (!live) return; if (!a || !b) { setErr(t("s393.a.noSound")); return; } if (Math.abs(A0.speed - 1) > 1e-3 || Math.abs(B0.speed - 1) > 1e-3) { setErr(t("s393.a.speed")); return; }
        await new Promise((ok) => setTimeout(ok, 30)); const to16 = (q: { x: Float32Array; rate: number }) => { if (q.rate === a.rate) return q.x; const n = Math.floor((q.x.length * a.rate) / q.rate), o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = q.x[Math.floor((i * q.rate) / a.rate)]; return o; };
        const m = C.alignSound(a.x, to16(b), a.rate); if (!live) return; if (!m) { setErr(t("s393.a.short")); return; } setR({ ...m, move: B0.id, ref: A0.id, from: B0.start, to: A0.start + m.offset });
      } catch (e) { if (live) setErr(String((e as Error).message || e)); }
    })(); return () => { live = false; if (!done.current && editor.inTx) { playerRef.current?.pause(); editor.cancel(); } };
  }, []);
  // a clip that would begin before 0 has its first seconds cut instead (what is before the edit's start can't be placed)
  const place = (q: Project) => { const f = C.findClip(q, r!.move); if (!f) return; const c = f.clip as MediaClip; if (r!.to >= 0) c.start = r!.to; else { c.start = 0; c.in += -r!.to * c.speed; c.dur = Math.max(0.1, c.dur + r!.to); } const near = f.track.clips.some((o) => o.id !== c.id && o.start < C.clipEnd(c) - 1e-3 && C.clipEnd(o) > c.start + 1e-3); if (near) { const tr = C.addTrack(q, f.track.kind); f.track.clips = f.track.clips.filter((o) => o.id !== c.id); tr.clips.push(c); } delete c.anchor; };
  const listen = (v: boolean) => { const pl = playerRef.current; setOn(v); pl?.pause(); if (editor.inTx) editor.cancel(); if (v) { editor.begin("align by sound"); editor.live(place); } const a = C.findClip(editor.project, r!.ref)!.clip, b = C.findClip(editor.project, r!.move)!.clip; pl?.seek(Math.max(a.start, b.start)); setTimeout(() => pl?.play(), 60); };
  const apply = () => { done.current = true; playerRef.current?.pause(); if (!editor.inTx) { editor.begin("align by sound"); editor.live(place); } editor.commit(); autosave(); ui.set({ align393: null }); toast(t("s393.a.done"), "ok"); };
  const sure = r ? (r.confidence >= 0.6 ? "high" : r.confidence >= 0.35 ? "mid" : "low") : "";
  return (<Modal title={t("s393.a.title")} onClose={() => ui.set({ align393: null })}><div className="al393" data-testid="align">
    <p className="hint">{t("s393.a.what")}</p>{!r && !err && <div className="aibusy" role="status"><span>{t("s393.a.hearing")}</span></div>}{err && <p className="err" role="alert">{err}</p>}
    {r && <><dl><dt>{t("s393.a.moves")}</dt><dd dir="auto">{name(r.move)}</dd><dt>{t("s393.a.by")}</dt><dd data-testid="align-by"><bdi dir="ltr">{(r.to - r.from >= 0 ? "+" : "−") + Math.abs(r.to - r.from).toFixed(3)} s</bdi> · <bdi dir="ltr">{Math.abs(Math.round((r.to - r.from) * r.rate)).toLocaleString("en")}</bdi> {t("s393.a.samples")}</dd><dt>{t("s393.a.sure")}</dt><dd className={"sure " + sure} data-testid="align-sure">{Math.round(r.confidence * 100)}% · {t("s393.a." + sure)}</dd></dl>
      <Seg label={t("s393.a.listen")} value={on ? "after" : "before"} onChange={(v) => listen(v === "after")} options={[{ v: "before", label: t("s393.a.before") }, { v: "after", label: t("s393.a.after") }]} />
      <div className="row end"><Btn onClick={() => ui.set({ align393: null })}>{t("exp.cancel")}</Btn><Btn primary icon="check" onClick={apply} testid="align-apply">{t("s393.a.apply")}</Btn></div></>}
  </div></Modal>);
}
