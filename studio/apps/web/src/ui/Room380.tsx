// (v380) The simple editor: one screen that shows what can be done to a video and what each change does. On the start side the video
// comes in and the tools stand as cards; a card opens its own panel (examples, choices, seconds, versions, price). Beside it the
// picture before and after, ready examples, and a timeline where every change is a block over the seconds it changes. The full
// editor (the same project) is one tap away: "Professional" at the top. Logic: ../room380.ts, tools: ../tools380.ts, look: app.css "v380".
import { useTranslation } from "react-i18next";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { PointerEvent as RPE } from "react";
import { Btn, Icon } from "@nooi/ui";
import * as C from "@nooi/editor-core";
import type { Edit380, MediaClip, Project } from "@nooi/editor-core";
import { autosave, editor, openProject, playerRef, toast, ui, useProject, useUI } from "../state";
import { Player } from "../engine/player";
import { api } from "../api";
import type { Job } from "../api";
import { at } from "../site";
import { getJSON } from "../media/idb";
import { assetFromJob } from "../media/library";
import * as A from "../actions";
import * as R from "../room380";
import { rs } from "../room380";
import { toolOf } from "../tools380";
import { Preview } from "./Preview";
import { Pop } from "./Shell";
import { ExThumb, Side380, UploadZone } from "./RoomSide380";

export const useRS = <T,>(f: (s: R.RoomUI) => T): T => useSyncExternalStore(rs.subscribe, () => f(rs.get()));
export const time380 = (s: number, d = false) => { const x = Math.max(0, s), m = Math.floor(x / 60), r = x - m * 60; return d ? `${m}:${r.toFixed(1).padStart(4, "0")}` : `${String(m).padStart(2, "0")}:${String(Math.floor(r)).padStart(2, "0")}`; };
/** the clock, redrawn on every move of the playhead */
export function useClock() { const [, f] = useState(0); useEffect(() => { let off: (() => void) | undefined, id = 0; const hook = () => { const pl = playerRef.current; if (!pl) { id = window.setTimeout(hook, 120); return; } off = pl.onClock(() => f((n) => n + 1)); f((n) => n + 1); }; hook(); return () => { clearTimeout(id); off?.(); }; }, []); return playerRef.current?.clock || { t: 0, playing: false, buffering: false }; }

// ---------------- the picture: after, and before
class BeforePlayer extends Player { private bv = -1; private bp: Project | null = null; get project(): Project { if (this.bv !== this.editor.version || !this.bp) { this.bv = this.editor.version; this.bp = C.before380(this.editor.project); } return this.bp; } }
function Before() {
  const ref = useRef<HTMLCanvasElement>(null); const box = useRef<HTMLDivElement>(null); const p = useProject(); const pl = useRef<BeforePlayer | null>(null); const [size, setSize] = useState<[number, number]>([320, 180]);
  useEffect(() => {
    let b: BeforePlayer; try { b = new BeforePlayer(editor, ref.current!); } catch { return; } b.volume = 0; pl.current = b;
    // it has no clock of its own: it goes where the main picture goes (never touching the playhead or the sound)
    let raf = 0; const tick = () => { const m = playerRef.current; if (m) { if (b.clock.playing !== m.clock.playing) b.clock.playing = m.clock.playing; if (!m.clock.playing ? b.clock.t !== m.clock.t : Math.abs(b.clock.t - m.clock.t) > 0.08) b.clock.t = m.clock.t; } raf = requestAnimationFrame(tick); }; tick();
    return () => { cancelAnimationFrame(raf); b.clock.playing = false; b.dispose(); pl.current = null; };
  }, []);
  useEffect(() => { pl.current?.resize(); }, [p.width, p.height]);
  useLayoutEffect(() => { const el = box.current!; const fit = () => { const w = el.clientWidth, h = el.clientHeight, k = Math.min(w / p.width, h / p.height); setSize([Math.max(20, Math.floor(p.width * k)), Math.max(20, Math.floor(p.height * k))]); }; fit(); const ro = new ResizeObserver(fit); ro.observe(el); return () => ro.disconnect(); }, [p.width, p.height]);
  useEffect(() => { pl.current?.fitTo(size[0], size[1]); }, [size[0], size[1]]);
  return <div className="r380before" ref={box}><canvas ref={ref} style={{ width: size[0], height: size[1] }} role="img" aria-label="" data-testid="r380-before" /></div>;
}
type Dot = [number, number, number];
/** the brush: strokes are kept in shares of the frame; what is sent is the box around them, in shares of the video itself */
function BrushLayer({ e }: { e: Edit380 }) {
  const { t } = useTranslation(); const ref = useRef<HTMLCanvasElement>(null); const p = useProject(); const dots = useRef<Dot[]>([]); const size = useBrush((s) => s.size), erase = useBrush((s) => s.erase);
  const draw = () => { const c = ref.current; if (!c) return; const w = (c.width = Math.max(2, c.clientWidth)), h = (c.height = Math.max(2, c.clientHeight)), x = c.getContext("2d")!; x.clearRect(0, 0, w, h); x.fillStyle = "#D9F43B"; for (const [a, b, r] of dots.current) { x.beginPath(); x.arc(a * w, b * h, r * h, 0, 7); x.fill(); } };
  useEffect(() => { dots.current = ((e.opt.dots as Dot[]) || []).slice(); draw(); }, [e.id, e.opt.dots]);
  useEffect(() => { const ro = new ResizeObserver(draw); ro.observe(ref.current!); return () => ro.disconnect(); }, []);
  const save = () => { const d = dots.current, host = C.hostOf(p, e); let area: number[] | null = null; if (d.length && host) { const asp = p.height / p.width, x0 = Math.min(...d.map((q) => q[0] - q[2] * asp)), x1 = Math.max(...d.map((q) => q[0] + q[2] * asp)), y0 = Math.min(...d.map((q) => q[1] - q[2])), y1 = Math.max(...d.map((q) => q[1] + q[2])), b = A.pictureBox(p, host), u = (v: number) => Math.max(0, Math.min(1, (v - (b.cx - b.w / 2)) / b.w)), v = (n: number) => Math.max(0, Math.min(1, (n - (b.cy - b.h / 2)) / b.h)), r3 = (n: number) => Math.round(n * 1000) / 1000; area = [r3(u(x0)), r3(v(y0)), r3(u(x1) - u(x0)), r3(v(y1) - v(y0))]; } R.setOpt(e.id, { dots: d.slice(), area }); };
  const down = (ev: RPE) => { ev.preventDefault(); ev.stopPropagation(); playerRef.current?.pause(); const c = ref.current!, r = c.getBoundingClientRect(); let last: [number, number] | null = null; const rad = size / 100;
    const put = (x: number, y: number) => { const a = (x - r.left) / r.width, b = (y - r.top) / r.height; if (erase) dots.current = dots.current.filter((q) => Math.hypot((q[0] - a) * r.width, (q[1] - b) * r.height) > rad * r.height); else if (!last || Math.hypot((a - last[0]) * r.width, (b - last[1]) * r.height) > rad * r.height * 0.35) { if (dots.current.length < 900) dots.current.push([+a.toFixed(3), +b.toFixed(3), +rad.toFixed(3)]); last = [a, b]; } draw(); };
    put(ev.clientX, ev.clientY); const mv = (q: PointerEvent) => put(q.clientX, q.clientY), up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); removeEventListener("pointercancel", up); save(); }; addEventListener("pointermove", mv); addEventListener("pointerup", up); addEventListener("pointercancel", up); };
  return <canvas className="r380brush" ref={ref} onPointerDown={down} role="img" aria-label={t("r380.paint")} data-testid="r380-brush" />;
}
interface BrushS { size: number; erase: boolean } let brush: BrushS = { size: 8, erase: false }; const bl = new Set<() => void>();
export const setBrush = (o: Partial<BrushS>) => { brush = { ...brush, ...o }; bl.forEach((f) => f()); };
export const useBrush = <T,>(f: (s: BrushS) => T): T => useSyncExternalStore((g) => { bl.add(g); return () => { bl.delete(g); }; }, () => f(brush));

function Stage({ phone }: { phone?: boolean }) {
  const { t } = useTranslation(); const p = useProject(); const box = useRef<HTMLDivElement>(null); const view = useRS((s) => s.view), sel = useRS((s) => s.sel), busy = useRS((s) => s.busy); const [d, setD] = useState<{ w: number; h: number; col: boolean }>({ w: 320, h: 180, col: true });
  const has = p.tracks.some((x) => x.clips.length), edits = C.live380(p), both = view === "both" && edits.some((e) => e.clip); const e = R.editOf(sel, p), demo = R.isDemo(p);
  useLayoutEffect(() => { const el = box.current!; const fit = () => { const W = el.clientWidth, H = el.clientHeight, k = p.width / p.height, g = 4; if (!both) { const w = Math.min(W, H * k); setD({ w, h: w / k, col: true }); return; }
    const a = Math.min(W, ((H - g) / 2) * k), b = Math.min((W - g) / 2, H * k); setD(a >= b ? { w: a, h: a / k, col: true } : { w: b, h: b / k, col: false }); }; fit(); const ro = new ResizeObserver(fit); ro.observe(el); return () => ro.disconnect(); }, [p.width, p.height, both]);
  return (<div className={"r380stage" + (phone ? " ph" : "")} data-testid="r380-stage"><div className="r380fit" ref={box}>
    <div className={"r380pics" + (d.col ? " col" : "")} style={{ opacity: has ? 1 : 0 }}>
      <div className="r380pic" style={{ width: d.w, height: d.h }} data-testid="r380-final"><Preview />{has && edits.length > 0 && <b className="r380tag on">{t("r380.after")}</b>}{e?.tool === "brush" && <BrushLayer e={e} />}</div>
      {both && <div className="r380pic" style={{ width: d.w, height: d.h }}><Before /><b className="r380tag">{t("r380.beforeTag")}</b></div>}
    </div>
    {!has && <div className="r380empty"><UploadZone big /></div>}
  </div>
    {demo && has && e?.tool !== "brush" && <div className="r380demo" role="status"><span>{t("r380.demo")}</span><UploadZone pill /></div>}
    {(busy === "upload" || busy === "cutting") && <div className="r380busy" role="status" data-testid="r380-busy"><i className="spin292" aria-hidden="true" />{t(busy === "upload" ? "r380.reading" : "r380.cutting")}</div>}
  </div>);
}

// ---------------- the ready examples
function Examples() {
  const { t, i18n } = useTranslation(); const ar = i18n.language === "ar"; const ex = useRS((s) => s.ex), busy = useRS((s) => s.busy); const p = useProject(); const demo = C.roomOf(p).demo; const list = useMemo(() => (ex ? R.exReady() : []), [ex]); if (!list.length) return null;
  return <ul className="r380ex" aria-label={t("r380.examples")}>{list.map((x) => <li key={x.id}><button type="button" aria-pressed={demo === x.id} aria-label={ar ? x.ar : x.en} title={ar ? x.ar : x.en} disabled={!!busy} onClick={() => void R.openExample(x)} data-testid={"ex-" + x.id}><ExThumb ex={x.shots[x.shots.length - 1]} />{busy === "ex:" + x.id && <i className="spin292" aria-hidden="true" />}</button></li>)}</ul>;
}

// ---------------- the timeline
const strip = (p: Project, c: MediaClip): React.CSSProperties => { const a = p.assets[c.asset]; return a?.strip || a?.thumb ? { backgroundImage: `url(${a.strip || a.thumb})` } : {}; };
function Line() {
  const { t, i18n } = useTranslation(); const ar = i18n.language === "ar"; const p = useProject(); const clock = useClock(); const sel = useRS((s) => s.sel), cut = useRS((s) => s.cut), zoom = useRS((s) => s.zoom), runs = useRS((s) => s.runs); const scr = useRef<HTMLDivElement>(null); const [W, setW] = useState(600);
  useLayoutEffect(() => { const el = scr.current!; const f = () => setW(Math.max(120, el.clientWidth - 20)); f(); const ro = new ResizeObserver(f); ro.observe(el); return () => ro.disconnect(); }, []);
  const D = Math.max(0.5, C.len380(p)), px = (W / D) * zoom, cuts = C.cuts380(p), sp = C.spineOf(p), edits = C.live380(p), rows = C.rows380(p), n = edits.length ? Math.max(...edits.map((e) => rows.get(e.id) || 0)) + 1 : 0; const mine = new Set(C.roomOf(p).edits.map((e) => e.clip));
  const extra = p.tracks.filter((x) => x !== sp).flatMap((x) => x.clips.filter((c) => !mine.has(c.id)).map((c) => ({ c, kind: x.kind })));
  useEffect(() => { const el = scr.current; if (!el || zoom <= 1) return; const x = clock.t * px; if (x < el.scrollLeft || x > el.scrollLeft + el.clientWidth - 30) el.scrollLeft = Math.max(0, x - el.clientWidth / 2); }, [zoom, Math.round(clock.t * 4)]);
  const toT = (x: number) => { const el = scr.current!, r = el.getBoundingClientRect(); return Math.max(0, Math.min(D, (x - r.left - 10 + el.scrollLeft) / px)); };
  const scrub = (e: RPE) => { if (e.button > 0) return; e.preventDefault(); const pl = playerRef.current; pl?.pause(); pl?.seek(toT(e.clientX)); const mv = (v: PointerEvent) => pl?.seek(toT(v.clientX)), up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); removeEventListener("pointercancel", up); }; addEventListener("pointermove", mv); addEventListener("pointerup", up); addEventListener("pointercancel", up); };
  const grab = (ev: RPE, e: Edit380, part: "l" | "r" | "body") => { if (ev.button > 0) return; ev.stopPropagation(); const r0 = C.rangeOf(p, e); if (!r0) return; if (sel !== e.id) R.pickEdit(e.id); if (part === "body" && ev.pointerType === "touch") return; const x0 = ev.clientX; let moved = false;
    const pts = [...cuts.flatMap((c) => [c.start, c.start + c.dur]), playerRef.current?.clock.t ?? 0, ...edits.filter((x) => x.id !== e.id).flatMap((x) => C.rangeOf(p, x) || [])], near = (v: number) => C.snap(v, pts, 7 / px).t;
    const mv = (v: PointerEvent) => { const dx = v.clientX - x0; if (!moved && Math.abs(dx) < 3) return; if (!moved) { moved = true; editor.begin("range"); } const d = dx / px; let a = r0[0], b = r0[1]; if (part === "l") a = Math.min(b - 0.3, near(a + d)); else if (part === "r") b = Math.max(a + 0.3, near(b + d)); else { const s = near(a + d) - a; a += s; b += s; } editor.live((q) => { R.moveRange(q, e.id, a, b); C.sync380(q); }); };
    const up = (v: PointerEvent) => { if (v.type === "pointerup") mv(v); removeEventListener("pointermove", mv); removeEventListener("pointerup", up); removeEventListener("pointercancel", up); if (moved) { editor.commit(); autosave(); playerRef.current?.prune(); } }; addEventListener("pointermove", mv); addEventListener("pointerup", up); addEventListener("pointercancel", up); };
  const step = (ev: React.KeyboardEvent, e: Edit380) => { const k = { ArrowLeft: -0.1, ArrowRight: 0.1 }[ev.key]; if (!k) return; ev.preventDefault(); ev.stopPropagation(); const r = C.rangeOf(p, e); if (r) R.setRange(e.id, ev.shiftKey ? r[0] : r[0] + k, r[1] + k); };
  const lanes = Array.from({ length: n + 1 }, (_, i) => n - i);
  return (<div className="r380line" dir="ltr">
    <div className="r380scr tlscroll" ref={scr} data-testid="r380-line"><div className="r380in" style={{ width: D * px }}>
      <div className="r380ruler" onPointerDown={scrub} role="slider" aria-label={t("r380.playhead")} aria-valuemin={0} aria-valuemax={Math.round(D)} aria-valuenow={Math.round(clock.t)} aria-valuetext={time380(clock.t)} tabIndex={0} onKeyDown={(ev) => { const k = { ArrowLeft: -1, ArrowRight: 1 }[ev.key]; if (k) { ev.preventDefault(); ev.stopPropagation(); playerRef.current?.seek(clock.t + k * (ev.shiftKey ? 1 : 0.1)); } }} data-testid="r380-ruler"><span style={{ left: Math.max(14, Math.min(D * px - 14, clock.t * px)) }} data-testid="r380-head">{time380(clock.t)}</span></div>
      {lanes.map((k) => <div key={k} className={"lane r380lane" + (k === n ? " new" : "")} onPointerDown={(ev) => { if (ev.target === ev.currentTarget) scrub(ev); }}>
        {k === n && cuts.map((c, i) => <button key={c.id} type="button" className="r380add" style={{ left: c.start * px, width: Math.max(4, c.dur * px - 3) }} onClick={() => { R.pickCut(c.id, c.start + 0.02); toast(t("r380.pickTool", { n: i + 1 }), "info"); }} aria-label={t("r380.addTo", { n: i + 1 })} title={t("r380.addTo", { n: i + 1 })} data-testid={"add-" + i}><Icon name="plus" size={14} /></button>)}
        {edits.filter((e) => (rows.get(e.id) || 0) === k).map((e) => { const r = C.rangeOf(p, e); if (!r) return null; const d = toolOf(e.tool), run = runs.find((x) => x.edit === e.id && x.state === "run"), v = e.vers.find((x) => x.id === e.cur), st = run ? "making" : !v ? "draft" : e.dirty ? "dirty" : "ready", name = ar ? d.ar : d.en;
          return <div key={e.id} className={"r380edit " + st + (sel === e.id ? " on" : "") + (e.hidden ? " off" : "")} style={{ left: r[0] * px, width: Math.max(16, (r[1] - r[0]) * px - 2) }} data-testid={"edit-" + e.tool} data-clip={e.clip || undefined} role="button" tabIndex={0} aria-pressed={sel === e.id} aria-label={`${name} · ${t("r380.st." + st)} · ${time380(r[0], true)}–${time380(r[1], true)}`} onPointerDown={(ev) => grab(ev, e, "body")} onKeyDown={(ev) => { if (ev.key === "Enter") R.pickEdit(e.id); else step(ev, e); }}>
            <span className="h"><Icon name={d.icon} size={14} /><b>{name}</b></span><i className="s" style={v ? strip(p, v.clip) : undefined}>{run && <u style={{ width: Math.round(run.k * 100) + "%" }} />}</i>
            <span className="g l" onPointerDown={(ev) => grab(ev, e, "l")} aria-hidden="true" /><span className="g r" onPointerDown={(ev) => grab(ev, e, "r")} aria-hidden="true" /></div>; })}
      </div>)}
      <div className="r380base"><ul className="lane r380cuts" aria-label={t("r380.cuts")}>{(sp?.clips || []).map((c, i) => <li key={c.id} style={{ left: c.start * px, width: Math.max(4, c.dur * px - 2) }}><button type="button" data-clip={c.id} className={cut === c.id ? "on" : ""} style={c.type === "media" ? strip(p, c) : undefined} aria-pressed={cut === c.id} aria-label={t("r380.cutN", { n: i + 1 }) + " · " + time380(c.dur, true)} onClick={(ev) => R.pickCut(cut === c.id ? null : c.id, toT(ev.clientX))} data-testid={"cut-" + i}><b>{i + 1}</b></button></li>)}</ul>
      {extra.length > 0 && <div className="lane r380extra" data-testid="r380-extra">{extra.map(({ c, kind }) => <button key={c.id} type="button" data-clip={c.id} className={kind + (editor.selection.includes(c.id) ? " on" : "")} style={{ left: c.start * px, width: Math.max(8, c.dur * px - 2) }} onClick={() => { rs.set({ sel: null, cut: null, panel: "clip" }); editor.select([c.id]); }} title={c.type === "text" ? c.text : c.name}><Icon name={kind === "audio" ? "audio" : kind === "text" ? "text" : "film"} size={14} /><span dir="auto">{c.type === "text" ? c.text : c.name}</span></button>)}</div>}</div>
      <div className="playhead r380ph" style={{ left: clock.t * px }} />
    </div></div>
    <Transport D={D} clock={clock} />
  </div>);
}
function Transport({ D, clock }: { D: number; clock: { t: number; playing: boolean } }) {
  const { t } = useTranslation(); const zoom = useRS((s) => s.zoom); const [vol, setVol] = useState(1); const [mute, setMute] = useState(false); useEffect(() => { const pl = playerRef.current; if (pl) pl.volume = mute ? 0 : vol; }, [vol, mute]);
  const full = () => { const el = document.querySelector(".r380stage"); if (document.fullscreenElement) void document.exitFullscreen(); else void el?.requestFullscreen?.().catch(() => undefined); };
  return (<div className="r380tr" role="toolbar" aria-label={t("r380.controls")}>
    <Btn icon={clock.playing ? "pause" : "play"} label={clock.playing ? t("preview.pause") : t("preview.play")} kbd="Space" onClick={() => playerRef.current?.toggle()} testid="r380-play" />
    <span className="r380vol"><Btn icon={mute || !vol ? "mute" : "volume"} label={t("r380.sound")} pressed={mute} onClick={() => setMute(!mute)} testid="r380-mute" /><input type="range" min={0} max={1} step={0.05} value={mute ? 0 : vol} onChange={(e) => { setVol(+e.target.value); setMute(false); }} aria-label={t("r380.volume")} /></span>
    <span className="r380time" data-testid="r380-time">{time380(clock.t)}<small> / {time380(D)}</small></span>
    <span className="sp" /><Btn icon="cut" onClick={R.cutHere} kbd="S" testid="r380-cut">{t("r380.cutHere")}</Btn><span className="sp" />
    <span className="r380zoom"><Btn icon="zoomOut" label={t("tl.zoomOut")} onClick={() => rs.set({ zoom: Math.max(1, zoom / 1.4) })} disabled={zoom <= 1} /><input type="range" min={1} max={12} step={0.1} value={zoom} onChange={(e) => rs.set({ zoom: +e.target.value })} aria-label={t("tl.zoom")} data-testid="r380-zoom" /><Btn icon="zoomIn" label={t("tl.zoomIn")} onClick={() => rs.set({ zoom: Math.min(12, zoom * 1.4) })} /></span>
    <Btn icon="full" label={t("r380.full")} onClick={full} testid="r380-full" />
  </div>);
}

// ---------------- the head: tabs, the edits made, export
function EditsMenu() {
  const { t, i18n } = useTranslation(); const ar = i18n.language === "ar"; const p = useProject(); const [open, setOpen] = useState(false); const [on, setOn] = useState<string[]>([]); const list = C.live380(p).slice().reverse();
  const file = (e: Edit380) => { const v = e.vers.find((x) => x.id === e.cur), a = v && !v.free ? p.assets[v.clip.asset] : null; return a && !a.src.startsWith("local:") ? at(a.src) : null; };
  const get = (l: Edit380[]) => l.map((e) => [file(e), toolOf(e.tool).en] as const).filter(([u]) => u).forEach(([u, n], i) => setTimeout(() => { const a = document.createElement("a"); a.href = u!; a.download = `${p.name} ${n}`.replace(/[\\/:*?"<>|]+/g, " ") + ".mp4"; document.body.appendChild(a); a.click(); a.remove(); }, i * 400)); const picked = on.length ? list.filter((e) => on.includes(e.id)) : list, files = picked.filter(file).length;
  return (<span className="popwrap"><button type="button" className="ns-btn r380count" aria-haspopup="dialog" aria-expanded={open} disabled={!list.length} onClick={() => setOpen(!open)} data-testid="r380-edits"><Icon name="history" size={16} /><span>{t("r380.nEdits", { count: list.length })}</span><Icon name="chevron" size={14} /></button>
    <Pop open={open} onClose={() => setOpen(false)} label={t("r380.applied")} className="r380pop" w={340}><h3 className="ns-h3">{t("r380.applied")}</h3>
      <ul>{list.map((e) => { const r = C.rangeOf(p, e), d = toolOf(e.tool), v = e.vers.find((x) => x.id === e.cur), a = v && p.assets[v.clip.asset]; return <li key={e.id}><input type="checkbox" checked={on.includes(e.id)} onChange={() => setOn((s) => (s.includes(e.id) ? s.filter((x) => x !== e.id) : [...s, e.id]))} aria-label={t("r380.choose", { name: ar ? d.ar : d.en })} />
        <button type="button" className="go" onClick={() => { setOpen(false); R.pickEdit(e.id); }} data-testid="r380-goedit"><i style={a?.thumb ? { backgroundImage: `url(${a.thumb})` } : undefined}><Icon name={d.icon} size={14} /></i><span><small dir="ltr">{r ? `${time380(r[0])} – ${time380(r[1])}` : ""}</small><b>{v?.name || (ar ? d.ar : d.en)}</b></span></button>
        <Btn icon={e.hidden ? "eyeoff" : "eye"} ghost label={t(e.hidden ? "r380.show" : "r380.hide")} onClick={() => R.hideEdit(e.id)} />{file(e) && <Btn icon="download" ghost label={t("r380.download")} onClick={() => get([e])} />}<Btn icon="trash" ghost label={t("r380.remove")} onClick={() => R.removeEdit(e.id)} /></li>; })}</ul>
      {files > 0 ? <Btn icon="download" onClick={() => get(picked)} testid="r380-dlall">{t(on.length ? "r380.dlSome" : "r380.dlAll", { count: files })}</Btn> : <p className="hint">{t("r380.freeInExport")}</p>}
    </Pop></span>);
}
function Head() {
  const { t } = useTranslation(); const p = useProject(); const tab = useRS((s) => s.tab), view = useRS((s) => s.view); const any = C.live380(p).some((e) => e.clip); const TABS = [["edit", "wand"], ["mine", "folder"], ["how", "play"]] as const;
  return (<div className="r380head"><div role="tablist" aria-label={t("r380.title")} className="r380tabs">{TABS.map(([k, ic]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => rs.set({ tab: k })} data-testid={"r380-tab-" + k}><Icon name={ic} size={16} /><span>{t("r380.tab." + k)}</span></button>)}</div>
    <span className="sp" />
    {tab === "edit" && <>{any && <Btn icon="split" ghost label={t(view === "both" ? "r380.onlyAfter" : "r380.compare")} pressed={view === "both"} onClick={() => rs.set({ view: view === "both" ? "final" : "both" })} testid="r380-compare" />}<EditsMenu />
      <Btn icon="export" className="r380export" onClick={() => ui.set({ exportOpen: true })} disabled={!p.tracks.some((x) => x.clips.length)} testid="r380-export">{t("top.export")}</Btn></>}
  </div>);
}

// ---------------- your videos · how it works
function Mine() {
  const { t } = useTranslation(); type Row = { id: string; name: string; updated: number }; const [k, setK] = useState<"projects" | "made">("projects"); const [local, setLocal] = useState<Row[] | null>(null); const [jobs, setJobs] = useState<(Job & { url?: string })[] | null>(null); const [cloud, setCloud] = useState<Row[]>([]);
  useEffect(() => { void getJSON<Row[]>("projects").then((x) => setLocal(x || [])); void api.init().then(async () => { if (!api.me.signedIn) { setJobs([]); return; } setCloud((await api.listProjects().catch(() => [])).filter((x) => x.id.startsWith("st")) as Row[]); setJobs(((await api.jobs()) as (Job & { url?: string })[]).filter((j) => j.status === "done" && ["video", "chapter", "finish"].includes(j.kind) && (j.url || j.resultUrl) && !/\.(jpe?g|png|webp|mp3|wav)$/i.test(j.url || j.resultUrl || ""))); }); }, []);
  const go = () => rs.set({ tab: "edit", sel: null, cut: null, panel: null }); const fmt = (n: number) => new Date(n).toLocaleDateString(document.documentElement.lang === "ar" ? "ar" : "en", { dateStyle: "medium" });
  const open = async (r: Row, c: boolean) => { try { if (c) { const g = await api.getProject(r.id), s = (g.doc as { studio?: unknown })?.studio; if (s) { await openProject(s); go(); } } else { const q = await getJSON("proj_" + r.id); if (q) { await openProject(q); go(); } } } catch (e) { toast(R.msg380(e), "warn"); } };
  const use = async (j: Job & { url?: string }) => { const a = assetFromJob({ ...j, kind: "video", resultUrl: j.url || j.resultUrl }); if (!a) return; if (R.isDemo() || !C.cuts380(editor.project).length) await openProject(C.emptyProject({ name: a.name })); A.addAsset(a); editor.select([]); go(); };
  const here = new Set((local || []).map((x) => ("st" + x.id.replace(/[^a-z0-9]/gi, "").toLowerCase()).slice(0, 24).padEnd(8, "0"))); const rows = [...(local || []).map((r) => ({ r, c: false })), ...cloud.filter((x) => !here.has(x.id)).map((r) => ({ r, c: true }))].sort((a, b) => b.r.updated - a.r.updated);
  return (<div className="r380mine" data-testid="r380-mine"><div className="subtabs" role="tablist">{(["projects", "made"] as const).map((x) => <button key={x} type="button" role="tab" aria-selected={k === x} onClick={() => setK(x)} data-testid={"r380-mine-" + x}>{t("r380.mine." + x)}</button>)}</div>
    {k === "projects" ? (local == null ? <p className="hint">…</p> : rows.length ? <ul className="r380cards">{rows.map(({ r, c }) => <li key={(c ? "c" : "l") + r.id}><button type="button" aria-current={r.id === editor.project.id} onClick={() => void open(r, c)}><i><Icon name={c ? "cloud" : "film"} size={22} /></i><b dir="auto">{r.name}</b><small>{fmt(r.updated)}</small></button></li>)}</ul> : <div className="empty"><p>{t("r380.mine.none")}</p><UploadZone pill /></div>)
      : jobs == null ? <p className="hint">…</p> : jobs.length ? <ul className="r380cards">{jobs.slice(0, 60).map((j) => <li key={j.id}><button type="button" onClick={() => void use(j)}><video src={at(j.url || j.resultUrl || "") + "#t=0.5"} preload="metadata" muted playsInline /><b dir="auto">{j.title || j.prompt || t("r380.mine.video")}</b><small>{t("r380.mine.use")}</small></button></li>)}</ul> : <div className="empty"><p>{t(api.me.signedIn ? "r380.mine.noMade" : "r380.mine.signIn")}</p></div>}
  </div>);
}
function How() {
  const { t } = useTranslation(); const [i, setI] = useState(0); useEffect(() => { if (matchMedia("(prefers-reduced-motion: reduce)").matches) return; const id = setTimeout(() => setI((x) => (x + 1) % 3), 4200); return () => clearTimeout(id); }, [i]); const EX: [string, string] = ["shot", "medium"];
  return (<div className="r380how" data-testid="r380-how"><div className={"r380demo3 s" + i} aria-hidden="true"><div className="scr"><ExThumb ex={EX} play /><i className="lit" /><b className="split" /></div><div className="trk"><span className="fx a" /><span className="fx b" /><div className="cut"><i /><i /><i /></div></div></div>
    <ol>{[0, 1, 2].map((k) => <li key={k} className={k === i ? "on" : ""}><button type="button" onClick={() => setI(k)} aria-current={k === i ? "step" : undefined}><b>{k + 1}</b><span><strong>{t(`r380.how.${k}t`)}</strong><small>{t(`r380.how.${k}d`)}</small></span></button></li>)}
      <li className="end"><Btn primary icon="wand" onClick={() => rs.set({ tab: "edit" })} testid="r380-start">{t("r380.how.go")}</Btn></li></ol></div>);
}

export function Room380({ phone }: { phone?: boolean }) {
  const p = useProject(); const tab = useRS((s) => s.tab), ex = useRS((s) => s.ex), lang = useUI((s) => s.lang), me = useSyncExternalStore((f) => api.on(f), () => api.me.signedIn); const first = useRef(true);
  useEffect(() => { void R.loadEx380(); void api.init(); ui.set({ tool: "select" }); return () => { playerRef.current?.setOverride(null); }; }, []);
  useEffect(() => { if (api.online && api.me.signedIn) void R.resume380(); }, [p.id, me]);
  // an empty editor opens on an example, so there is something to try before anything is uploaded — once it is known that the account
  // has no newer project to open instead (cloud359)
  useEffect(() => { if (!ex || !first.current) return; first.current = false; if (new URLSearchParams(location.search).get("new") === "1" && !R.isDemo()) return; let live = true;
    void (async () => { await api.init(); for (let i = 0; i < 60 && api.online && api.me.signedIn && !(window as unknown as { __sync359?: string }).__sync359; i++) await new Promise((r) => setTimeout(r, 150)); await new Promise((r) => setTimeout(r, 300)); const l = R.exReady(); if (live && l.length && !editor.project.tracks.some((x) => x.clips.length) && !rs.get().busy && !Object.keys(editor.project.assets).length) void R.openExample(l[0]); })(); return () => { live = false; }; }, [ex]);
  // a block whose edit is gone (undo, another project) is no longer the picked one
  const s0 = useRS((s) => s.sel), c0 = useRS((s) => s.cut); useEffect(() => { if (s0 && !C.live380(p).some((e) => e.id === s0)) rs.set({ sel: null }); if (c0 && !C.findClip(p, c0)) rs.set({ cut: null }); }, [p, s0, c0]);
  // S cuts the video under the playhead (never the blocks over it); Delete removes the picked edit or cut
  useEffect(() => { const k = (e: KeyboardEvent) => { const el = e.target as HTMLElement; if (el?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el?.tagName || "") || e.ctrlKey || e.metaKey || ui.get().exportOpen || ui.get().paletteOpen || ui.get().projectsOpen || ui.get().settingsOpen) return; const s = rs.get(); const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (e.key === "s" || e.key === "S") { stop(); R.cutHere(); } else if (e.key === "Delete" || e.key === "Backspace") { if (s.sel) { stop(); R.removeEdit(s.sel); } else if (s.cut) { stop(); R.removeCut(s.cut); } } else if (e.key === "Escape" && (s.sel || s.cut || s.panel) && !document.querySelector(".pop,.mate")) { R.leaveEdit(); } };
    window.addEventListener("keydown", k, true); return () => window.removeEventListener("keydown", k, true); }, []);
  const work = <>{tab !== "edit" && (tab === "mine" ? <Mine key={lang} /> : <How />)}<div className="r380work" hidden={tab !== "edit"}><div className="r380view"><Stage phone={phone} /><Examples /></div><Line /></div></>;
  return (<main className={"r380" + (phone ? " phone" : "")} data-testid="room380"><Side380 phone={phone} /><section className="r380main"><Head />{work}</section></main>);
}
