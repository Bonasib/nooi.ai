import { useTranslation } from "react-i18next";
import { TransPop, TransProps } from "./Stack393";
import { transHeld, transWindow } from "@nooi/editor-core";
import { ProButtons } from "./Grade278";
import { memo, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { DragEvent, PointerEvent as RPE } from "react";
import { Btn, Icon, Seg } from "@nooi/ui";
import * as C from "@nooi/editor-core";
import type { Clip, MediaClip, Project, Track } from "@nooi/editor-core";
import { editor, playerRef, toast, ui, useProject, useUI, autosave, markPick } from "../state";
import type { Tool } from "../state";
import i18n from "../i18n";
import * as A from "../actions";
import { in375 } from "../inside375";
import { InsideButton } from "./Inside375";
import { AiHub, HistoryMenu, Pop, RenderStatus, SpeedMenu, VoiceButton } from "./Shell";

// ◆ on the toolbar: a keyframe for position, size, turn and opacity at the playhead (one undo step); again on the same spot removes them
export function keyAll() {
  const c = A.sel1(); if (!c) return; const local = A.now() - c.start; if (local < 0 || local > c.dur) { toast(i18n.t("toast.playheadOutside"), "info"); return; }
  const props = ["x", "y", "scale", "rotation", "opacity"] as const; const has = props.every((k) => (c.keyframes[k] || []).some((x) => Math.abs(x.t - local) < 1e-3));
  A.run("keyframe", (p) => { const f = C.findClip(p, c.id); if (!f) return; for (const k of props) f.clip.keyframes = has ? C.removeKeyframe(f.clip.keyframes, k, local) : C.setKeyframe(f.clip.keyframes, k, local, C.propAt(f.clip, k, local)); });
}
const HEAD = 150, RULER = 26, LANE: Record<Track["kind"], number> = { video: 56, audio: 44, text: 34 };
// (v360, N05) an empty track folds to a thin row (still a place to drop things) — except the main video track and the first sound
// and title tracks — so V1 and A1 are in view on a small screen instead of empty V2 / V3 rows above them
const SLIM = 22;
export function laneH(tr: Track, p: Project): number {
  if (tr.clips.length) return LANE[tr.kind];
  const first = p.tracks.find((x) => x.kind === tr.kind); const keep = tr === C.spineOf(p) || (tr.kind !== "video" && first === tr);
  return keep ? LANE[tr.kind] : SLIM;
}
/** (v360) the timeline made just tall enough for its tracks (between 160 px and 70 % of the editor), kept on this device */
export function fitTracks() {
  const p = editor.project; const bar = (document.querySelector(".timeline .tlbar") as HTMLElement | null)?.offsetHeight || 40;
  const ws = (document.querySelector(".workspace") as HTMLElement | null)?.clientHeight || innerHeight;
  setTlh(Math.round(Math.max(160, Math.min(ws * 0.7, bar + RULER + p.tracks.reduce((n, x) => n + laneH(x, p), 0) + 26))));
}
export function setTlh(h: number) { try { if (h) localStorage.setItem("nooi.tlh360", String(Math.round(h))); else localStorage.removeItem("nooi.tlh360"); } catch { /* private window */ } dispatchEvent(new CustomEvent("nooi-tlh", { detail: h })); }
function startSize(e: RPE) {
  const tl = (e.currentTarget as HTMLElement).closest(".timeline") as HTMLElement | null; if (!tl) return; e.preventDefault();
  const y0 = e.clientY, h0 = tl.getBoundingClientRect().height, ws = (tl.closest(".workspace") as HTMLElement | null)?.clientHeight || innerHeight;
  const mv = (ev: PointerEvent) => setTlh(Math.round(Math.max(120, Math.min(ws * 0.8, h0 + (y0 - ev.clientY)))));
  const up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); removeEventListener("pointercancel", up); };
  addEventListener("pointermove", mv); addEventListener("pointerup", up); addEventListener("pointercancel", up);
}
/** (v377) one + for a new track: video, sound or titles */
function AddTrack() {
  const { t } = useTranslation(); const [open, setOpen] = useState(false); const add = (k: Track["kind"]) => { setOpen(false); A.run("track", (q) => (k === "text" ? C.addTrack(q, k, 0) : C.addTrack(q, k))); };
  return <span className="popwrap"><Btn icon="plus" label={t("ag377.addTrack")} pressed={open} onClick={() => setOpen(!open)} testid="add-track" />
    <Pop open={open} onClose={() => setOpen(false)} label={t("ag377.addTrack")} className="menu" w={190}><div role="menu">{(["video", "audio", "text"] as const).map((k) => <button key={k} type="button" role="menuitem" className="mitem" onClick={() => add(k)} data-testid={"add-" + k}><Icon name={k === "video" ? "film" : k} size={16} /><span>{t("ag377.tracks." + k)}</span></button>)}</div></Pop></span>;
}
/** `lean` (v377, computers and tablets): the tools stand in their own column beside the timeline, so its head is one quiet row */
export function Timeline({ lean }: { lean?: boolean } = {}) {
  const { t } = useTranslation(); const p = useProject(); const zoom = useUI((s) => s.zoom); const tool = useUI((s) => s.tool); const snapOn = useUI((s) => s.snap); useSyncExternalStore(in375.subscribe, () => Object.keys(in375.get().runs).join());   // (v375) a clip being changed keeps its icon
  const scroll = useRef<HTMLDivElement>(null); const heads = useRef<HTMLDivElement>(null); const [snapAt, setSnapAt] = useState<number | null>(null); const [dropX, setDropX] = useState<number | null>(null);
  const spine = C.spineOf(p); const mag = p.magnetic !== false;
  // (v278) big projects: only the clips near what is in view are drawn (the selected ones always)
  const [vw, setVw] = useState<[number, number]>([0, 4000]); const many = p.tracks.reduce((n, x) => n + x.clips.length, 0) > 150;
  useEffect(() => { const el = scroll.current; if (!el || !many) return; let raf = 0; const f = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => setVw([el.scrollLeft, el.clientWidth])); }; f(); el.addEventListener("scroll", f, { passive: true }); window.addEventListener("resize", f); return () => { el.removeEventListener("scroll", f); window.removeEventListener("resize", f); cancelAnimationFrame(raf); }; }, [many]);
  const near = (c: C.Clip) => !many || editor.selection.includes(c.id) || (c.start * zoom < vw[0] + vw[1] + 1200 && (c.start + c.dur) * zoom > vw[0] - 1200);
  const dur = C.duration(p), width = Math.max((dur + 30) * zoom, 800);
  const xToT = (clientX: number) => { const r = scroll.current!.getBoundingClientRect(); return Math.max(0, (clientX - r.left + scroll.current!.scrollLeft) / zoom); };
  const laneAt = (clientY: number): string | null => { const el = document.elementsFromPoint(scroll.current!.getBoundingClientRect().left + 4, clientY).find((e) => (e as HTMLElement).dataset?.lane) as HTMLElement | undefined; return el?.dataset.lane || null; };
  const snapT = (t0: number, skip: Set<string>) => { if (!snapOn) { setSnapAt(null); return t0; } const pts = C.snapPoints(editor.project, { skip, playhead: playerRef.current?.clock.t }); const s = C.snap(t0, pts, 9 / zoom); setSnapAt(s.snapped ? s.t : null); return s.t; };
  // ---- dragging a clip (move / trim / ripple / roll / slip / slide)
  const startDrag = (e: RPE, c: Clip, part: "body" | "l" | "r") => {
    if (e.button > 0) return; e.stopPropagation();
    // (v232) a finger: a quick tap picks the clip, a swipe scrolls the timeline (it never moves or picks a clip by accident),
    // and a press held still for 0.4 s lifts the clip to move or trim it
    if (e.pointerType === "touch" && !(e as RPE & { held232?: boolean }).held232) {
      const x0 = e.clientX, y0 = e.clientY, t0 = performance.now(), pid = e.pointerId, tgt = e.currentTarget as HTMLElement; let done = false;
      const stop = () => { done = true; clearTimeout(tm); window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", stop); };
      const mv = (ev: PointerEvent) => { if (ev.pointerId === pid && Math.hypot(ev.clientX - x0, ev.clientY - y0) > 8) stop(); };   // a swipe: the browser scrolls
      const up = (ev: PointerEvent) => { if (ev.pointerId !== pid) return; const tap = !done && performance.now() - t0 < 400; stop(); if (tap) { markPick(); editor.select([c.id]); } };
      const tm = setTimeout(() => { if (done) return; stop(); try { navigator.vibrate?.(12); } catch { /* */ }
        const block = (te: TouchEvent) => te.preventDefault(); window.addEventListener("touchmove", block, { passive: false });   // (held: the finger moves the clip, not the page)
        const end = () => { window.removeEventListener("touchmove", block); window.removeEventListener("pointerup", end); window.removeEventListener("pointercancel", end); };
        window.addEventListener("pointerup", end); window.addEventListener("pointercancel", end);
        startDrag({ held232: true, currentTarget: tgt, clientX: x0, clientY: y0, pointerId: pid, button: 0, pointerType: "touch", stopPropagation() { /* */ }, preventDefault() { /* */ }, shiftKey: false, metaKey: false, ctrlKey: false } as unknown as RPE, c, part); }, 400);
      window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", stop);
      return;
    }
    const f = C.findClip(editor.project, c.id); if (!f) return;
    if (f.track.locked) { toast(t("tl.locked"), "info"); return; }
    if (e.shiftKey || e.metaKey || e.ctrlKey) { editor.select(editor.selection.includes(c.id) ? editor.selection.filter((x) => x !== c.id) : [...editor.selection, c.id]); return; }
    markPick(); if (!editor.selection.includes(c.id)) editor.select([c.id]);
    const x0 = e.clientX, s0 = c.start, e0 = C.clipEnd(c); let moved = false; const skip = new Set([c.id]); const tl = tool as Tool;
    const target = e.currentTarget as HTMLElement; target.setPointerCapture?.(e.pointerId);
    const mode = part === "body" ? (tl === "slip" ? "slip" : tl === "slide" ? "slide" : "move") : tl === "roll" ? "roll" : "trim";
    const mv = (ev: PointerEvent) => {
      const dx = ev.clientX - x0; if (!moved && Math.abs(dx) < 3 && Math.abs(ev.clientY - e.clientY) < 3) return;
      if (!moved) { moved = true; editor.begin(mode); }
      const dt = dx / zoom;
      editor.live((q) => {
        if (mode === "move") { let ns = s0 + dt; const a = snapT(ns, skip), b = snapT(ns + c.dur, skip) - c.dur; ns = Math.abs(a - ns) <= Math.abs(b - ns) ? a : b; C.moveClip(q, c.id, ns, laneAt(ev.clientY)); }
        else if (mode === "trim") { const edge = part === "l" ? "start" : "end"; const tt = snapT((part === "l" ? s0 : e0) + dt, skip); C.trim(q, c.id, edge, tt, tl === "ripple"); }
        else if (mode === "roll") { const a = part === "r" ? c.id : C.neighbours(q, c.id)?.prev?.id; if (a) C.roll(q, a, snapT((part === "r" ? e0 : s0) + dt, skip)); }
        else if (mode === "slip") C.slip(q, c.id, -dt * (c.type === "media" ? c.speed : 1));
        else if (mode === "slide") C.slide(q, c.id, dt);
      });
    };
    const up = () => { window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); setSnapAt(null); if (moved) { editor.commit(); autosave(); } };
    window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up);
  };
  // ---- the ruler: scrub
  const scrub = (e: RPE) => {
    if (e.button > 0) return; e.stopPropagation(); e.preventDefault(); const seek = (x: number) => playerRef.current?.seek(snapOn ? C.snap(xToT(x), C.snapPoints(editor.project, {}), 6 / zoom).t : xToT(x));
    playerRef.current?.pause(); seek(e.clientX);
    // (v232) near the timeline's edge it scrolls along, so the playhead stays in view while the pin is dragged
    let lastX = e.clientX, raf = 0; const edge = () => { const el = scroll.current; if (el) { const r = el.getBoundingClientRect(), pad = Math.min(48, r.width * 0.12), lft = r.left;
      const v = lastX > r.right - pad ? Math.min(24, (lastX - (r.right - pad)) / 2 + 4) : lastX < lft + pad ? -Math.min(24, (lft + pad - lastX) / 2 + 4) : 0;
      if (v) { el.scrollLeft += v; seek(lastX); } } raf = requestAnimationFrame(edge); }; raf = requestAnimationFrame(edge);
    const mv = (ev: PointerEvent) => { lastX = ev.clientX; seek(ev.clientX); }; const up = () => { cancelAnimationFrame(raf); window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); };
    window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
  };
  // ---- drops from the panels: media, a text template, a transition
  const onDrop = (e: DragEvent, laneId: string | null) => {
    e.preventDefault(); setDropX(null); const at = snapT(xToT(e.clientX), new Set()); setSnapAt(null);
    const asset = e.dataTransfer.getData("application/x-nooi-asset"), tpl = e.dataTransfer.getData("application/x-nooi-text"), tr = e.dataTransfer.getData("application/x-nooi-transition");
    if (asset) { const a = editor.project.assets[asset]; if (a) A.addAsset(a, at, laneId); }
    else if (tpl) { playerRef.current?.seek(at); A.addText(tpl); }
    else if (tr) { const lane = editor.project.tracks.find((x) => x.id === laneId); const cut = lane?.clips.find((c) => Math.abs(C.clipEnd(c) - at) < 1.5 / Math.max(0.1, zoom / 60)) || lane?.clips.find((c) => at >= c.start && at < C.clipEnd(c)); if (cut) A.applyTransition(tr, cut.id, { sound: ui.get().trSound }); }
    else if (e.dataTransfer.files.length) toast(t("tl.dropToLibrary"), "info");
  };
  const allow = (e: DragEvent) => { const ty = e.dataTransfer.types; if (ty.includes("application/x-nooi-asset") || ty.includes("application/x-nooi-text") || ty.includes("application/x-nooi-transition")) { e.preventDefault(); setDropX(xToT(e.clientX) * zoom); } };
  // ---- zoom: ctrl/⌘ + wheel, pinch
  useEffect(() => {
    const el = scroll.current!; const pts = new Map<number, number>(); let d0 = 0, z0 = 60;
    const wheel = (e: WheelEvent) => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); A.zoom(e.deltaY < 0 ? 1.12 : 1 / 1.12); } };
    const down = (e: PointerEvent) => { if (e.pointerType === "touch") { pts.set(e.pointerId, e.clientX); if (pts.size === 2) { const [a, b] = [...pts.values()]; d0 = Math.abs(a - b); z0 = ui.get().zoom; } } };
    const move = (e: PointerEvent) => { if (pts.has(e.pointerId)) { pts.set(e.pointerId, e.clientX); if (pts.size === 2 && d0 > 10) { const [a, b] = [...pts.values()]; ui.set({ zoom: Math.max(4, Math.min(600, (z0 * Math.abs(a - b)) / d0)) }); } } };
    const up = (e: PointerEvent) => { pts.delete(e.pointerId); };
    el.addEventListener("wheel", wheel, { passive: false }); el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
    return () => { el.removeEventListener("wheel", wheel); el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); };
  }, []);
  // keep the playhead in view while playing
  useEffect(() => playerRef.current?.onClock(() => { const pl = playerRef.current!, el = scroll.current; if (!el || !pl.clock.playing) return; const x = pl.clock.t * ui.get().zoom; if (x > el.scrollLeft + el.clientWidth - 60 || x < el.scrollLeft) el.scrollLeft = Math.max(0, x - 80); }), [playerRef.current]);
  const pro = useUI((x) => x.level) === "pro";
  const tools: { v: Tool; label: string }[] = [{ v: "select", label: t("tool.select") }, { v: "ripple", label: t("tool.ripple") }, { v: "roll", label: t("tool.roll") }, { v: "slip", label: t("tool.slip") }, { v: "slide", label: t("tool.slide") }];
  return (
    <section className="timeline" aria-label={t("tl.label")}>
      <div className="tlsize" role="separator" aria-orientation="horizontal" aria-label={t("x360.tlsize")} title={t("x360.tlsize")} tabIndex={0} onPointerDown={startSize} onDoubleClick={() => setTlh(0)}
        onKeyDown={(e) => { if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return; e.preventDefault(); const h = (e.currentTarget.closest(".timeline") as HTMLElement).getBoundingClientRect().height; setTlh(Math.max(120, h + (e.key === "ArrowUp" ? 24 : -24))); }} data-testid="tl-size" />
      {lean ? <div className="tlbar lean" role="toolbar" aria-label={t("tl.tools")}>
        <Btn icon="magnet" label={t("tl.snap")} pressed={snapOn} onClick={() => ui.set({ snap: !snapOn })} testid="snap" />
        {pro && <Btn icon="link" label={t("mag.label")} pressed={p.magnetic !== false} onClick={A.toggleMagnetic} testid="magnetic" />}
        <Btn icon="marker" label={t("act.marker")} kbd="M" onClick={A.marker} testid="marker" />
        <AddTrack />
        <span className="sp" />
        <RenderStatus />
        <Btn icon="fit" label={t("x360.fit")} onClick={fitTracks} testid="fit-tracks" />
        <span className="zoomgrp"><Btn icon="minus" label={t("tl.zoomOut")} onClick={() => A.zoom(1 / 1.25)} /><input className="zoomr" type="range" min={4} max={600} value={zoom} onChange={(e) => ui.set({ zoom: +e.target.value })} aria-label={t("tl.zoom")} /><Btn icon="plus" label={t("tl.zoomIn")} onClick={() => A.zoom(1.25)} /><b dir="ltr">{Math.round((zoom / 60) * 100)}%</b></span>
      </div> : <div className="tlbar" role="toolbar" aria-label={t("tl.tools")}>
        <Btn icon="undo" label={t("act.undo")} kbd="Ctrl+Z" onClick={A.undo} disabled={!editor.canUndo} testid="undo" />
        <Btn icon="redo" label={t("act.redo")} kbd="Ctrl+Shift+Z" onClick={A.redo} disabled={!editor.canRedo} testid="redo" />
        <HistoryMenu />
        <span className="sep" />
        <Btn icon="split" label={t("act.split")} kbd="S" onClick={A.split} testid="split" />
        <Btn icon="trash" label={t("act.delete")} kbd="Del" onClick={() => A.del(false)} disabled={!editor.selection.length} testid="delete" />
        <Btn icon="ripple" label={t("act.rippleDelete")} kbd="Shift+Del" onClick={() => A.del(true)} disabled={!editor.selection.length} testid="ripple-delete" />
        <Btn icon="crop" label={t("rf.title")} onClick={() => ui.set({ reframeOpen: true })} disabled={!editor.selection.length} testid="reframe-open" />
        <SpeedMenu />
        <Btn icon="color" label={t("insp.color")} onClick={() => ui.set({ inspector: "color" })} disabled={!editor.selection.length} testid="tb-color" />
        <AiHub />
        <Btn icon="keyframe" label={t("tb.keyframe")} onClick={keyAll} disabled={editor.selection.length !== 1} testid="tb-keyframe" />
        <VoiceButton />
        <span className="sep" />
        <Btn icon="copy" label={t("act.duplicate")} kbd="Ctrl+D" onClick={A.duplicate} disabled={!editor.selection.length} />
        <Btn icon="freeze" label={t("insp.freeze")} onClick={A.freeze} disabled={!editor.selection.length} />
        <Btn icon="detach" label={t("insp.detach")} onClick={A.detach} disabled={!editor.selection.length} />
        <Btn icon="marker" label={t("act.marker")} kbd="M" onClick={A.marker} testid="marker" />
        <ProButtons />
        <span className="sep" />
        <Seg label={t("tool.label")} value={tool} onChange={(v) => ui.set({ tool: v })} options={tools} />
        <span className="sp" />
        <RenderStatus />
        <Btn icon="plus" label={t("tl.addVideo")} onClick={() => A.run("track", (q) => C.addTrack(q, "video"))}>V</Btn>
        <Btn icon="plus" label={t("tl.addAudio")} onClick={() => A.run("track", (q) => C.addTrack(q, "audio"))}>A</Btn>
        <Btn icon="plus" label={t("tl.addText")} onClick={() => A.run("track", (q) => C.addTrack(q, "text", 0))}>T</Btn>
        <Btn icon="fit" label={t("x360.fit")} onClick={fitTracks} testid="fit-tracks" />
        <Btn icon="link" label={t("mag.label")} pressed={p.magnetic !== false} onClick={A.toggleMagnetic} testid="magnetic" />
        <Btn icon="magnet" label={t("tl.snap")} pressed={snapOn} onClick={() => ui.set({ snap: !snapOn })} testid="snap" />
        <span className="zoomgrp"><Btn icon="minus" label={t("tl.zoomOut")} onClick={() => A.zoom(1 / 1.25)} /><input className="zoomr" type="range" min={4} max={600} value={zoom} onChange={(e) => ui.set({ zoom: +e.target.value })} aria-label={t("tl.zoom")} /><Btn icon="plus" label={t("tl.zoomIn")} onClick={() => A.zoom(1.25)} /><b dir="ltr">{Math.round((zoom / 60) * 100)}%</b></span>
        <i className="fadeend" aria-hidden="true" />
      </div>}
      <div className="tlgrid" dir="ltr">
        <div className="theads" style={{ width: HEAD }} ref={heads}>
          <div style={{ height: RULER }} className="rulerpad" />
          {p.tracks.map((tr) => <Head key={tr.id} tr={tr} p={p} spine={tr === spine} />)}
        </div>
        <div className="tlscroll" ref={scroll} onScroll={(e) => { if (heads.current) heads.current.scrollTop = e.currentTarget.scrollTop; }} onDragOver={allow} onDragLeave={() => setDropX(null)} onDrop={(e) => onDrop(e, laneAt(e.clientY))}
          onPointerDown={(e) => { if ((e.target as HTMLElement).closest(".clip,.trb,.mk,.in375a")) return; if ((e.target as HTMLElement).dataset.lane) { editor.select([]); playerRef.current?.seek(xToT(e.clientX)); } }}>
          <div className="tlcontent" style={{ width }}>
            <Ruler p={p} zoom={zoom} width={width} onDown={scrub} />
            {p.tracks.map((tr) => (
              <div key={tr.id} className={"lane " + tr.kind + (tr.locked ? " locked" : "") + (tr.hidden ? " hidden" : "") + (laneH(tr, p) === SLIM ? " empty" : "")} data-lane={tr.id} style={{ height: laneH(tr, p) }}>
                {tr.clips.filter(near).map((c) => <ClipView key={c.id} c={c} p={p} zoom={zoom} sel={editor.selection.includes(c.id)} kind={tr.kind} onDown={startDrag} anchored={mag && !!c.anchor} />)}
                {tr.clips.map((c) => (editor.selection.includes(c.id) || in375.get().runs[c.id] ? <InsideButton key={"in" + c.id} c={c} zoom={zoom} /> : null))}
                {p.transitions.filter((x) => x.track === tr.id).map((x) => { const b = tr.clips.find((c) => c.id === x.b); const [w0, w1] = b ? transWindow(x, b.start) : [0, 0]; return b ? <TransBadge key={x.id} id={x.id} at={((w0 + w1) / 2) * zoom} w={x.dur * zoom} type={x.type} held={transHeld(p, x) > 0} /> : null; })}
              </div>
            ))}
            <Playhead zoom={zoom} onDown={scrub} />
            {snapAt != null && <div className="snapline" style={{ left: snapAt * zoom }} />}
            {dropX != null && <div className="dropline" style={{ left: dropX }} />}
          </div>
        </div>
      </div>
    </section>
  );
}
function Head({ tr, p, spine }: { tr: Track; p: Project; spine: boolean }) {
  const { t } = useTranslation(); const set = (k: string, v: boolean) => A.run("track", (q) => C.COMMANDS.track.run(q, { id: tr.id, [k]: v }));
  return (
    <div className={"thead " + tr.kind + (laneH(tr, p) === SLIM ? " empty" : "")} style={{ height: laneH(tr, p) }} data-head={tr.id}>
      <Icon name={tr.kind === "audio" ? "audio" : tr.kind === "text" ? "text" : "film"} size={14} />
      <b title={tr.name}>{tr.name}</b>{spine && p.magnetic !== false && <i className="spine" title={t("mag.spine")} data-testid="spine">{t("mag.main")}</i>}
      <span className="hb">
        <button type="button" aria-pressed={tr.locked} onClick={() => set("locked", !tr.locked)} aria-label={t("tl.lock", { n: tr.name })} title={t("tl.lock", { n: tr.name })}><Icon name={tr.locked ? "lock" : "unlock"} size={14} /></button>
        {tr.kind !== "audio" && <button type="button" aria-pressed={tr.hidden} onClick={() => set("hidden", !tr.hidden)} aria-label={t("tl.hide", { n: tr.name })} title={t("tl.hide", { n: tr.name })}><Icon name={tr.hidden ? "eyeoff" : "eye"} size={14} /></button>}
        {tr.kind !== "text" && <button type="button" aria-pressed={tr.muted} onClick={() => set("muted", !tr.muted)} aria-label={t("tl.mute", { n: tr.name })} title={t("tl.mute", { n: tr.name })}>M</button>}
        {tr.kind !== "text" && <button type="button" aria-pressed={tr.solo} onClick={() => set("solo", !tr.solo)} aria-label={t("tl.solo", { n: tr.name })} title={t("tl.solo", { n: tr.name })}>S</button>}
        {!tr.clips.length && p.tracks.filter((x) => x.kind === tr.kind).length > 1 && <button type="button" onClick={() => A.run("remove track", (q) => C.removeTrack(q, tr.id))} aria-label={t("tl.removeTrack", { n: tr.name })} title={t("tl.removeTrack", { n: tr.name })}><Icon name="close" size={14} /></button>}
      </span>
    </div>
  );
}
function Ruler({ p, zoom, width, onDown }: { p: Project; zoom: number; width: number; onDown: (e: RPE) => void }) {
  const step = zoom > 150 ? 0.5 : zoom > 60 ? 1 : zoom > 25 ? 2 : zoom > 10 ? 5 : 10; const ticks: number[] = []; for (let x = 0; x * zoom < width; x += step) ticks.push(x);
  return (
    <div className="ruler" style={{ height: RULER }} onPointerDown={onDown} data-testid="ruler">
      {ticks.map((x) => <span key={x} style={{ left: x * zoom }}>{Number.isInteger(x) ? (x >= 60 ? Math.floor(x / 60) + ":" + String(x % 60).padStart(2, "0") : x + "s") : ""}</span>)}
      {p.tracks.filter((x) => x.kind === "video").flatMap((x) => x.clips).map((c) => { const heavy = (c.type === "media" && (c.effects.length > 0 || !!c.lut)) || p.transitions.some((x) => x.a === c.id || x.b === c.id);
        return <i key={"c" + c.id} className={"cache " + (heavy ? "r" : "g")} style={{ left: c.start * zoom, width: c.dur * zoom }} />; })}
      {p.beats.map((b, i) => <i key={"b" + i} className="beat" style={{ left: b * zoom }} />)}
      {p.markers.map((m) => <button key={m.id} type="button" className="mk" style={{ left: m.t * zoom, background: m.color }} title={m.name || C.uid("").slice(0, 0) + m.t.toFixed(2) + "s"}
        onPointerDown={(e) => { e.stopPropagation(); const x0 = e.clientX, t0 = m.t; let mv0 = false; editor.begin("marker");
          const mv = (ev: PointerEvent) => { mv0 = true; editor.live((q) => { const k = q.markers.find((y) => y.id === m.id); if (k) k.t = Math.max(0, t0 + (ev.clientX - x0) / zoom); }); };
          const up = () => { window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); if (mv0) { editor.commit(); autosave(); } else { editor.cancel(); playerRef.current?.seek(m.t); } };
          window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up); }}
        onDoubleClick={() => { const n = prompt("", m.name); if (n != null) A.run("marker", (q) => { const k = q.markers.find((y) => y.id === m.id); if (k) k.name = n.slice(0, 40); }); }}
        onContextMenu={(e) => { e.preventDefault(); A.run("marker", (q) => { q.markers = q.markers.filter((y) => y.id !== m.id); }); }} aria-label={m.name || "marker"} />)}
    </div>
  );
}
const ClipView = memo(function ClipView({ c, p, zoom, sel, kind, onDown, anchored }: { c: Clip; p: Project; zoom: number; sel: boolean; kind: Track["kind"]; onDown: (e: RPE, c: Clip, part: "body" | "l" | "r") => void; anchored?: boolean }) {
  const a = c.type === "media" ? p.assets[c.asset] : null; const w = Math.max(2, c.dur * zoom);
  const isAudio = kind === "audio" || a?.kind === "audio";
  const style: React.CSSProperties = { left: c.start * zoom, width: w };
  if (!isAudio && (a?.strip || a?.thumb)) { style.backgroundImage = `url(${a.strip || a.thumb})`; }
  const { t } = useTranslation(); const ed = C.isEdited(c);
  const kfs = Object.values(c.keyframes).flatMap((l) => (l || []).map((k) => k.t));
  return (<>
    <div className={"clip " + (c.type === "text" ? "text" + (c.motion ? " mg" : "") : isAudio ? "audio" : "video") + (sel ? " sel" : "") + (ed ? " ed" : "")} style={style} onPointerDown={(e) => onDown(e, c, "body")} data-clip={c.id} title={(c.name || "") + (ed ? " · " + t("tl.edited") : "")} role="button" aria-pressed={sel} aria-label={(c.name || (c.type === "text" ? c.text : a?.name)) + (ed ? " · " + t("tl.edited") : "")}>
      {isAudio && a?.waveform && <ClipWave c={c as MediaClip} peaks={a.waveform} dur={a.duration || 1} />}
      <span className="cn" dir="auto">{c.type === "text" ? c.text : c.name || a?.name}</span>
      {anchored && <i className="anc" aria-hidden="true" />}
      {c.type === "media" && c.speed !== 1 && <span className="badge">{c.speed.toFixed(2).replace(/\.?0+$/, "")}×</span>}
      {c.type === "media" && c.reverse && <span className="badge">↺</span>}
      {c.type === "media" && c.effects.length > 0 && <span className="badge">fx</span>}
      {c.type === "media" && c.freeze != null && <span className="badge">❄</span>}
      {kfs.map((x, i) => <i key={i} className="kfm" style={{ left: x * zoom }} />)}
      {c.type === "media" && c.fadeIn > 0 && <i className="fade l" style={{ width: c.fadeIn * zoom }} />}
      {c.type === "media" && c.fadeOut > 0 && <i className="fade r" style={{ width: c.fadeOut * zoom }} />}
      <span className="eh l" onPointerDown={(e) => onDown(e, c, "l")} aria-hidden="true" />
      <span className="eh r" onPointerDown={(e) => onDown(e, c, "r")} aria-hidden="true" />
    </div>
    {ed && <i className="edl" style={{ left: c.start * zoom, width: w }} aria-hidden="true" />}
  </>);
});
function ClipWave({ c, peaks, dur }: { c: MediaClip; peaks: number[]; dur: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { const cv = ref.current; if (!cv) return; const W = (cv.width = Math.min(4000, cv.clientWidth)), H = (cv.height = cv.clientHeight); const x = cv.getContext("2d")!; x.clearRect(0, 0, W, H); x.fillStyle = "rgba(255,255,255,.55)";
    const a0 = c.in / dur, a1 = (c.in + c.dur * c.speed) / dur, n = peaks.length;
    for (let i = 0; i < W; i++) { const k = c.reverse ? 1 - i / W : i / W; const v = peaks[Math.floor((a0 + (a1 - a0) * k) * n)] || 0; const h = Math.max(1, v * H * 0.85 * Math.min(2, c.volume)); x.fillRect(i, (H - h) / 2, 1, h); } }, [c.in, c.dur, c.speed, c.volume, c.reverse, peaks, dur]);
  return <canvas ref={ref} className="cwave" aria-hidden="true" />;
}
function TransBadge({ id, at, w, type, held }: { id: string; at: number; w: number; type: string; held?: boolean }) {
  const { t } = useTranslation(); const [open, setOpen] = useState(false); const ref = useRef<HTMLButtonElement>(null); const tr = editor.project.transitions.find((x) => x.id === id);
  return (<>
    <button type="button" ref={ref} aria-expanded={open} className={"trb" + (held ? " held393" : "")} style={{ left: at - Math.max(10, w) / 2, width: Math.max(10, w) }} onClick={() => setOpen(!open)} title={type} aria-label={t("tl.transition", { n: type })}><Icon name="transitions" size={14} /></button>
    {open && tr && <TransPop from={ref} onClose={() => setOpen(false)}>
      <label className="ns-field"><span>{t("tl.transDur")}<b>{tr.dur.toFixed(2)}s</b></span><input className="ns-range" type="range" min={0.1} max={3} step={0.05} value={tr.dur} onChange={(e) => A.run("transition", (q) => { const x = q.transitions.find((y) => y.id === id); if (x) x.dur = +e.target.value; })} /></label>
      <TransProps tr={tr} />
      <div className="row"><Btn icon="trash" danger onClick={() => { A.run("transition", (q) => { q.transitions = q.transitions.filter((y) => y.id !== id); }); setOpen(false); }}>{t("act.delete")}</Btn><Btn icon="check" onClick={() => setOpen(false)}>{t("act.done")}</Btn></div>
    </TransPop>}
  </>);
}
// the playhead: moved straight on the page as the time runs (no redraw of the timeline); its pin (the head and the line) can be
// grabbed and dragged to scrub — with a finger too
function Playhead({ zoom, onDown }: { zoom: number; onDown: (e: RPE) => void }) {
  const ref = useRef<HTMLDivElement>(null); const z = useRef(zoom); z.current = zoom;
  useEffect(() => { const pl = playerRef.current; if (!pl) return; const put = () => { if (ref.current) ref.current.style.left = pl.clock.t * z.current + "px"; }; put(); return pl.onClock(put); }, [playerRef.current]);
  useEffect(() => { if (ref.current) ref.current.style.left = (playerRef.current?.clock.t ?? 0) * zoom + "px"; }, [zoom]);
  return <div className="playhead" ref={ref} style={{ left: (playerRef.current?.clock.t ?? 0) * zoom }} data-testid="playhead"><i /><b className="pin" onPointerDown={onDown} data-testid="playhead-pin" aria-hidden="true" /></div>;
}
