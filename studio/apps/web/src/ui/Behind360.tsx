// (v360) Behind subject (خلف العنصر) — an editable title placed behind a moving subject, as one named composite with a fixed
// order (bottom → top): the original, the clean plate (when the old lettering is removed), the editable title, the original's
// foreground through its matte. Everything is made on this device; nothing is uploaded or charged. The subject's matte can come
// from the device's cut-out, a matte video you bring (checked: rate, length, inversion) or your own strokes (+ / −); the old
// lettering is painted (with its shadow) and filled from neighbouring frames, the places no frame showed are reported as guessed.
// The title can be pinned in perspective (four corners) and bound to a tracked surface (four points, both directions, lost frames
// marked on the timeline), with an offset that never rewrites its own corners.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { PointerEvent as RPE } from "react";
import { useTranslation } from "react-i18next";
import { Btn, Icon, Seg } from "@nooi/ui";
import * as C from "@nooi/editor-core";
import type { Asset, Composite360, Mask360, MaskShape, MediaClip, Pin360, Plane360, Pt, Quad, TextClip, View360 } from "@nooi/editor-core";
import { createStore, editor, playerRef, toast, ui, useProject, autosave } from "../state";
import * as A from "../actions";
import { importFiles } from "../media/library";
import { VIEW360 } from "../engine/render";
import { checkMatte360, makePlate360, paintMatte360, readFrames } from "../engine/plate360";
import { fillExact } from "../exactfill360";

type Mode = null | "pin" | "plane" | "subject" | "old";
interface St { mode: Mode; base: string | null; title: string | null; words: string; sub: "cut" | "import" | "paint"; neg: boolean; rect: boolean; brush: number;
  subject: Mask360; old: Mask360; matte: string | null; invert: boolean; luma: boolean; checks: string[] | null; plate: string | null; conf: string | null;
  stats: { filled: number; guessed: number } | null; busy: { k: number; what: string } | null; pts: Pt[]; view: View360; comp: string | null }
const st0 = (): St => ({ mode: null, base: null, title: null, words: "ORBIT", sub: "cut", neg: false, rect: true, brush: 0.03, subject: { keys: [] }, old: { keys: [] }, matte: null, invert: false, luma: true, checks: null, plate: null, conf: null, stats: null, busy: null, pts: [], view: "comp", comp: null });
export const bh360 = createStore<St>(st0());
const useBh = <T,>(f: (s: St) => T) => useSyncExternalStore(bh360.subscribe, () => f(bh360.get()));
const base360 = (): MediaClip | null => { const id = bh360.get().base; const f = id ? C.findClip(editor.project, id) : null; return f && f.clip.type === "media" ? (f.clip as MediaClip) : null; };
const srcNow = (c: MediaClip) => c.in + Math.max(0, Math.min(c.dur, (playerRef.current?.clock.t ?? 0) - c.start)) * (c.speed || 1);
const refresh = () => playerRef.current?.resize();
/** the open composite's view in the preview */
function setView(comp: string | null, v: View360) { VIEW360.comp = comp; VIEW360.mode = v; bh360.set({ view: v, comp }); refresh(); }
function addStroke(m: "subject" | "old", s: MaskShape) {
  const c = base360(); if (!c) return; const t = srcNow(c); const cur = bh360.get()[m]; const keys = [...cur.keys];
  const at = keys.findIndex((k) => Math.abs(k.t - t) < 1e-3); const prev = C.maskAt(cur, t);
  if (at >= 0) keys[at] = { t: keys[at].t, shapes: [...keys[at].shapes, s] }; else { keys.push({ t, shapes: [...prev, s] }); keys.sort((a, b) => a.t - b.t); }
  bh360.set({ [m]: { ...cur, keys } } as Partial<St>);
}
/** a file from this device made into an asset of the project (the clean plate, its confidence, a painted matte) */
async function blobAsset(b: Blob, name: string): Promise<Asset | null> {
  const r = await importFiles([new File([b], name + ".webm", { type: b.type || "video/webm" })], null, (a) => A.addAssets([a]));
  const a = r.assets[0]; if (!a) return null; await fillExact(); return editor.project.assets[a.id] || a;
}

export function BehindPanel() {
  const { t } = useTranslation(); const p = useProject(); const s = useBh((x) => x);
  const comps = C.compsOf(p); const sel = A.sel1();
  // the clip it is for: the picked video, else the main track's clip under the playhead
  useEffect(() => { if (sel && sel.type === "media" && p.assets[(sel as MediaClip).asset]?.kind === "video" && !C.compOf(p, sel.id)) bh360.set({ base: sel.id }); }, [sel?.id]);
  useEffect(() => () => { if (bh360.get().mode) bh360.set({ mode: null }); }, []);
  const base = base360(); const ba = base ? p.assets[base.asset] : null;
  const texts = p.tracks.filter((x) => x.kind === "text").flatMap((x) => x.clips).filter((c) => c.type === "text" && !(c as TextClip).motion) as TextClip[];
  const mode = (m: Mode) => bh360.set({ mode: s.mode === m ? null : m, pts: [] });
  const strokes = (m: "subject" | "old") => s[m].keys.reduce((n, k) => n + k.shapes.length, 0);
  const pickMatte = async (f: File) => {
    if (!base || !ba) return; const r = await importFiles([f], null, (a) => A.addAssets([a])); const a = r.assets[0]; if (!a) return; await fillExact();
    const m = editor.project.assets[a.id] || a; A.run("matte file", (d) => { if (d.assets[m.id]) d.assets[m.id].bin = "matte"; });
    const ck = await checkMatte360(m, base, ba, p.fps); bh360.set({ matte: m.id, checks: ck.issues, invert: ck.inverted, luma: m.alpha !== "own" });
    toast(ck.ok ? t("x360.b.matteOk") : t("x360.b.matteIssues", { list: ck.issues.map((i) => t("x360.b.mi." + i)).join(", ") }), ck.ok ? "ok" : "warn");
  };
  const makePlate = async () => {
    if (!base || !ba) return; if (!strokes("old")) { toast(t("x360.b.paintOldFirst"), "info"); return; }
    bh360.set({ busy: { k: 0, what: "read" } });
    try { const r = await makePlate360(ba, base, s.old, Math.min(30, p.fps || 24), (k, what) => bh360.set({ busy: { k, what } }));
      const pa = await blobAsset(r.plate, "Clean plate · " + ba.name), ca = await blobAsset(r.conf, "Plate confidence · " + ba.name);
      bh360.set({ plate: pa?.id || null, conf: ca?.id || null, stats: { filled: r.filled, guessed: r.guessed }, busy: null });
      toast(t("x360.b.plateDone", { g: Math.round((100 * r.guessed) / Math.max(1, r.filled + r.guessed)) }), r.guessed ? "warn" : "ok");
    } catch (e) { bh360.set({ busy: null }); toast(t("x360.b.plateFail") + " " + String((e as Error).message || e).slice(0, 80), "warn"); }
  };
  const create = async () => {
    if (!base || !ba) { toast(t("x360.b.pickClip"), "info"); return; }
    let matte = s.matte ? p.assets[s.matte] : null;
    if (s.sub === "paint") {   // the subject's own strokes → a grey matte video of the clip's length
      if (!strokes("subject")) { toast(t("x360.b.paintSubjectFirst"), "info"); return; }
      bh360.set({ busy: { k: 0.1, what: "matte" } }); const fps = Math.min(30, p.fps || 24), n = Math.max(1, Math.round(base.dur * (base.speed || 1) * fps));
      const w = Math.min(960, ba.w || 960), h = Math.round((w * (ba.h || 540)) / (ba.w || 960) / 2) * 2;
      matte = await blobAsset(await paintMatte360(s.subject, n, fps, w, h, base.in), "Subject matte · " + ba.name); bh360.set({ busy: null });
      if (matte) A.run("matte bin", (d) => { if (d.assets[matte!.id]) d.assets[matte!.id].bin = "matte"; });
    }
    if (s.sub === "import" && !matte) { toast(t("x360.b.matteFirst"), "info"); return; }
    let fgId = "", titleId = "";
    const comp = A.run("behind subject", (d) => {
      const f = C.findClip(d, base.id); if (!f) return null; const bc = f.clip as MediaClip;
      let title: TextClip; const ex = s.title ? C.findClip(d, s.title) : null;
      if (ex && ex.clip.type === "text") { title = ex.clip as TextClip; ex.track.clips = ex.track.clips.filter((c) => c.id !== title.id); }
      else { title = C.textClip(s.words || "ORBIT", bc.start, { style: C.textStyle0({ size: 0.16, weight: 800, color: "#f3ede2" }) }); }
      const fg = JSON.parse(JSON.stringify(bc)) as MediaClip; fg.id = C.uid("c"); fg.muted = true; fg.twin = bc.id; fg.track = null; fg.keyframes = {} as MediaClip["keyframes"];
      if (matte) fg.matte = { mode: s.luma ? "luma" : "alpha", invert: s.invert };
      const mc = matte ? C.mediaClip(d.assets[matte.id], bc.start, { dur: bc.dur, in: bc.in }) : null; if (mc) { mc.muted = true; mc.speed = bc.speed; }
      const pc = s.plate && d.assets[s.plate] ? C.mediaClip(d.assets[s.plate], bc.start, { dur: bc.dur, in: 0 }) : null; if (pc) { pc.muted = true; pc.speed = bc.speed; pc.transform = { ...bc.transform }; }
      const r = C.makeComposite(d, { base: bc.id, title, fg, matte: mc, plate: pc, name: "Behind · " + (title.text || "").slice(0, 24) });
      fgId = fg.id; titleId = title.id; return r;
    });
    if (!comp) return;
    if (s.sub === "cut") { const fgc = C.findClip(editor.project, fgId)?.clip as MediaClip | undefined; if (fgc) { const { cutClip } = await import("./Backdrop"); bh360.set({ busy: { k: 0.2, what: "cut" } }); await cutClip(t as never, fgc); bh360.set({ busy: null }); } }
    bh360.set({ comp: comp.id, mode: null }); editor.select([titleId]); ui.set({ inspector: "text" }); autosave();
    toast(t("x360.b.made", { name: comp.name }), "ok");
  };
  const removeComp = (c: Composite360) => A.run("remove composite", (d) => {
    for (const id of [c.fg, c.matte, c.mask, c.plate]) if (id) { const f = C.findClip(d, id); if (f) f.track.clips = f.track.clips.filter((x) => x.id !== id); }
    d.tracks = d.tracks.filter((tr) => tr.clips.length || !["Plate", "Foreground", "Matte", "Mask"].includes(tr.name));
    const l = (d as typeof d & { comps360?: Composite360[] }).comps360; if (l) l.splice(l.findIndex((x) => x.id === c.id), 1);
  });
  const VIEWS: View360[] = ["comp", "orig", "plate", "alpha", "title", "diff"];
  return (<div className="bh360" data-testid="behind">
    <p className="hint">{t("x360.b.intro")}</p>
    {comps.map((c) => <div key={c.id} className="bhcomp" data-testid={"comp-" + c.id}>
      <b dir="auto">{c.name}</b><small className="hint">{t("x360.b.order")}</small>
      <Seg label={t("x360.b.view")} value={VIEW360.comp === c.id ? s.view : "comp"} onChange={(v) => setView(c.id, v as View360)} options={VIEWS.map((v) => ({ v, label: t("x360.b.v." + v) }))} />
      <div className="binrow">
        <Btn icon="text" onClick={() => { editor.select([c.title]); ui.set({ inspector: "text" }); }}>{t("x360.b.editTitle")}</Btn>
        <Btn icon="crop" onClick={() => { editor.select([c.title]); bh360.set({ mode: "pin", title: c.title, base: c.base, comp: c.id }); }} testid="bh-pin">{t("x360.b.pin")}</Btn>
        <Btn icon="target" onClick={() => { editor.select([c.title]); bh360.set({ mode: "plane", title: c.title, base: c.base, comp: c.id, pts: [] }); }} testid="bh-plane">{t("x360.b.plane")}</Btn>
        <Btn icon="trash" ghost label={t("x360.b.remove")} onClick={() => removeComp(c)} />
      </div>
    </div>)}
    <h3 className="ns-lbl">{t("x360.b.new")}</h3>
    <ol className="bhsteps">
      <li><b>{t("x360.b.s1")}</b> {base && ba ? <span dir="auto">{ba.name} · {C.framesIn(base.dur, p.fps)} {t("x360.b.frames")}</span> : <span className="hint">{t("x360.b.pickClip")}</span>}</li>
      <li><b>{t("x360.b.s2")}</b>
        <Seg label={t("x360.b.s2")} value={s.sub} onChange={(v) => bh360.set({ sub: v as St["sub"] })} options={[{ v: "cut", label: t("x360.b.cut") }, { v: "import", label: t("x360.b.import") }, { v: "paint", label: t("x360.b.paint") }]} />
        {s.sub === "cut" && <p className="hint">{t("x360.b.cutHint")}</p>}
        {s.sub === "import" && <><label className="ns-btn"><Icon name="upload" size={16} /><span>{s.matte ? p.assets[s.matte]?.name : t("x360.b.matteFile")}</span><input type="file" hidden accept="video/*,image/*" data-testid="bh-matte" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void pickMatte(f); }} /></label>
          {s.checks && <p className={"hint" + (s.checks.length ? " warn" : "")} data-testid="bh-checks">{s.checks.length ? t("x360.b.matteIssues", { list: s.checks.map((i) => t("x360.b.mi." + i)).join(", ") }) : t("x360.b.matteOk")}</p>}
          <label className="row"><input type="checkbox" checked={s.invert} onChange={(e) => bh360.set({ invert: e.target.checked })} data-testid="bh-invert" /> {t("x360.b.invert")}</label>
          <label className="row"><input type="checkbox" checked={!s.luma} onChange={(e) => bh360.set({ luma: !e.target.checked })} /> {t("x360.b.alphaMatte")}</label></>}
        {s.sub === "paint" && <><Btn icon="brush" pressed={s.mode === "subject"} onClick={() => mode("subject")} testid="bh-paint-subject">{t("x360.b.paintSubject")}</Btn>
          <small className="hint">{t("x360.b.strokes", { n: strokes("subject") })}</small></>}
      </li>
      <li><b>{t("x360.b.s3")}</b>
        <select value={s.title || ""} onChange={(e) => bh360.set({ title: e.target.value || null })} data-testid="bh-title"><option value="">{t("x360.b.newTitle")}</option>{texts.map((c) => <option key={c.id} value={c.id}>{c.text.slice(0, 30)}</option>)}</select>
        {!s.title && <input className="ns-input" dir="auto" value={s.words} onChange={(e) => bh360.set({ words: e.target.value.slice(0, 60) })} aria-label={t("x360.b.words")} data-testid="bh-words" />}
      </li>
      <li><b>{t("x360.b.s4")}</b> <small className="hint">{t("x360.b.s4hint")}</small>
        <div className="binrow"><Btn icon="brush" pressed={s.mode === "old"} onClick={() => mode("old")} testid="bh-paint-old">{t("x360.b.paintOld")}</Btn>
          <Btn icon="layers" onClick={() => void makePlate()} disabled={!!s.busy || !base} testid="bh-plate">{t("x360.b.makePlate")}</Btn></div>
        <small className="hint">{t("x360.b.strokes", { n: strokes("old") })}</small>
        {s.stats && <p className={"hint" + (s.stats.guessed ? " warn" : "")} data-testid="bh-stats">{t("x360.b.stats", { f: s.stats.filled, g: s.stats.guessed })}</p>}
      </li>
    </ol>
    {(s.mode === "subject" || s.mode === "old") && <div className="binrow bhtools">
      <Seg label={t("x360.b.tool")} value={s.rect && s.mode === "old" ? "rect" : s.neg ? "neg" : "pos"} onChange={(v) => bh360.set({ rect: v === "rect", neg: v === "neg" })}
        options={[...(s.mode === "old" ? [{ v: "rect", label: t("x360.b.rect") }] : []), { v: "pos", label: t("x360.b.add") }, { v: "neg", label: t("x360.b.subtract") }]} />
      <label className="row"><span>{t("x360.b.brush")}</span><input type="range" min={0.005} max={0.12} step={0.005} value={s.brush} onChange={(e) => bh360.set({ brush: +e.target.value })} /></label>
      <Btn icon="undo" ghost label={t("x360.b.undoStroke")} onClick={() => { const m = s.mode as "subject" | "old"; const cur = bh360.get()[m]; const keys = cur.keys.map((k) => ({ ...k, shapes: k.shapes.slice() })); const c = base360(); const tt = c ? srcNow(c) : 0; let k = keys.length - 1; while (k > 0 && keys[k].t > tt + 1e-3) k--; if (k >= 0) keys[k].shapes.pop(); bh360.set({ [m]: { ...cur, keys } } as Partial<St>); }} />
    </div>}
    {s.busy && <div className="aibusy" role="status" data-testid="bh-busy"><span>{t("x360.b.w." + s.busy.what)} · {Math.round(s.busy.k * 100)}%</span><i style={{ width: Math.round(s.busy.k * 100) + "%" }} /></div>}
    <Btn icon="layers" primary onClick={() => void create()} disabled={!!s.busy || !base} testid="bh-create">{t("x360.b.create")}</Btn>
    <p className="hint">{t("x360.b.limits")}</p>
  </div>);
}

/** on the preview: corner handles (perspective), four taps (the surface to track), or the brush */
export function Behind360Overlay() {
  const { t } = useTranslation(); const s = useBh((x) => x); const box = useRef<HTMLDivElement>(null); useProject(); const [live, setLive] = useState<Pt[] | null>(null);
  if (!s.mode) return null;
  const at = (e: { clientX: number; clientY: number }): Pt => { const b = box.current!.getBoundingClientRect(); return [Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)), Math.max(0, Math.min(1, (e.clientY - b.top) / b.height))]; };
  const tc = s.title ? C.findClip(editor.project, s.title)?.clip as (TextClip & { pin360?: Pin360 }) | undefined : undefined;
  const q: Quad = (tc && C.pinAt(editor.project, tc, playerRef.current?.clock.t ?? 0)) || tc?.pin360?.q || C.FRAME_Q;
  const dragCorner = (i: number) => (e: RPE) => { e.preventDefault(); e.stopPropagation(); if (!tc) return; (e.target as Element).setPointerCapture?.(e.pointerId);
    const q0 = (tc.pin360?.q || C.FRAME_Q).map((x) => [...x]) as Quad, p0 = at(e); editor.begin("perspective");
    const mv = (ev: PointerEvent) => { const p1 = at(ev); editor.live((d) => { const f = C.findClip(d, tc.id); if (!f) return; const c = f.clip as TextClip & { pin360?: Pin360 }; const nq = q0.map((x) => [...x]) as Quad; nq[i] = [q0[i][0] + p1[0] - p0[0], q0[i][1] + p1[1] - p0[1]]; c.pin360 = { ...(c.pin360 || { q: C.FRAME_Q }), q: nq }; }); };
    const up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); editor.commit(); autosave(); };
    addEventListener("pointermove", mv); addEventListener("pointerup", up); };
  const down = (e: RPE) => {
    if (s.mode === "pin") return; e.preventDefault(); e.stopPropagation(); const p0 = at(e);
    if (s.mode === "plane") { const pts = [...s.pts, p0]; bh360.set({ pts }); if (pts.length === 4) void trackSurface(pts as unknown as Quad, t); return; }
    const m = s.mode as "subject" | "old"; (e.target as Element).setPointerCapture?.(e.pointerId); const pts: Pt[] = [p0]; setLive(pts.slice());
    const mv = (ev: PointerEvent) => { const p1 = at(ev); if (s.rect && m === "old") pts[1] = p1; else pts.push(p1); setLive(pts.slice()); };
    const up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); setLive(null);
      if (s.rect && m === "old") { if (pts.length > 1) addStroke(m, { kind: "rect", pts: [pts[0], pts[1]] }); } else addStroke(m, { kind: "brush", r: s.brush, neg: s.neg, pts }); };
    addEventListener("pointermove", mv); addEventListener("pointerup", up);
  };
  const c = base360(); const shapes = c && (s.mode === "subject" || s.mode === "old") ? C.maskAt(s[s.mode], srcNow(c)) : [];
  const how = t("x360.b.how." + s.mode, { n: 4 - s.pts.length });
  return (<div className={"bhov " + s.mode} ref={box} onPointerDown={down} data-testid="bh-overlay" role="application" aria-label={how}>
    <span className="tag277">{how}</span>
    <svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
      {shapes.map((sh, i) => sh.kind === "rect" ? <rect key={i} x={Math.min(sh.pts[0][0], sh.pts[1][0])} y={Math.min(sh.pts[0][1], sh.pts[1][1])} width={Math.abs(sh.pts[1][0] - sh.pts[0][0])} height={Math.abs(sh.pts[1][1] - sh.pts[0][1])} className={sh.neg ? "neg" : "pos"} />
        : <polyline key={i} points={sh.pts.map((p) => p.join(",")).join(" ")} className={sh.neg ? "neg" : "pos"} style={{ strokeWidth: (sh.r || 0.02) * 2 }} />)}
      {live && (s.rect && s.mode === "old" && live[1] ? <rect x={Math.min(live[0][0], live[1][0])} y={Math.min(live[0][1], live[1][1])} width={Math.abs(live[1][0] - live[0][0])} height={Math.abs(live[1][1] - live[0][1])} className="pos" /> : <polyline points={live.map((p) => p.join(",")).join(" ")} className={s.neg ? "neg" : "pos"} style={{ strokeWidth: s.brush * 2 }} />)}
      {s.mode === "pin" && <polygon points={q.map((p) => p.join(",")).join(" ")} className="pinq" />}
      {s.mode === "plane" && s.pts.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r={0.012} className="ppt" />)}
    </svg>
    {s.mode === "pin" && q.map((p, i) => <button key={i} type="button" className="pinh" style={{ left: p[0] * 100 + "%", top: p[1] * 100 + "%" }} onPointerDown={dragCorner(i)} aria-label={t("x360.b.corner", { n: i + 1 })} data-testid={"pin-" + i} />)}
    <button type="button" className="x277" onPointerDown={(e) => e.stopPropagation()} onClick={() => bh360.set({ mode: null, pts: [] })} data-testid="bh-done">{t("x360.b.done")}</button>
  </div>);
}

/** four taps on the surface (the paper, not the hand or the person): followed both ways from this frame; frames where a point is
 *  lost get a marker on the timeline; the title's corners are bound to it from this moment (its own corners stay as they are) */
async function trackSurface(q0: Quad, t: (k: string, o?: Record<string, unknown>) => string) {
  const s = bh360.get(), c = base360(); if (!c) return; const a = editor.project.assets[c.asset]; if (!a) return;
  const fps = Math.min(24, editor.project.fps || 24); bh360.set({ mode: null, pts: [], busy: { k: 0, what: "track" } });
  try {
    const F = await readFrames(a, c.in, c.in + c.dur * (c.speed || 1), fps, (k) => bh360.set({ busy: { k: k * 0.6, what: "track" } }));
    const now = srcNow(c); let i0 = 0; F.times.forEach((x, i) => { if (Math.abs(x - now) < Math.abs(F.times[i0] - now)) i0 = i; });
    const pl: Plane360 = C.trackPlane(F.gray, q0, i0, F.times);
    const lost = pl.pts.filter((x) => Math.min(...x.c) < 0.5).map((x) => x.t);
    A.run("track the surface", (d) => {
      const f = C.findClip(d, c.id); if (!f) return; (f.clip as MediaClip & { plane360?: Plane360 }).plane360 = pl;
      const tt = s.title ? C.findClip(d, s.title) : null; if (tt) { const tx = tt.clip as TextClip & { pin360?: Pin360 }; tx.pin360 = { q: tx.pin360?.q || C.FRAME_Q, plane: c.id, at: playerRef.current?.clock.t ?? c.start, off: tx.pin360?.off }; }
      let last = -1; for (const lt of lost) { const tl = c.start + (lt - c.in) / (c.speed || 1); if (tl - last > 0.25) { C.addMarker(d, tl, t("x360.b.lost"), "#ff6b6b"); last = tl; } }
    });
    bh360.set({ busy: null }); toast(lost.length ? t("x360.b.trackedLost", { n: lost.length }) : t("x360.b.tracked"), lost.length ? "warn" : "ok");
  } catch (e) { bh360.set({ busy: null }); toast(t("x360.b.trackFail") + " " + String((e as Error).message || e).slice(0, 80), "warn"); }
}

/** in a title's settings: reveal per letter or per word (in frames, with holds, overlap, easing, a direction, a blur angle and
 *  per-unit keys that win over the timing), and its perspective pin with an offset */
export function Reveal360Props({ c }: { c: TextClip & { reveal360?: C.Reveal360; pin360?: Pin360 } }) {
  const { t } = useTranslation(); const p = useProject(); const rv = c.reveal360;
  const set = (k: Partial<C.Reveal360> | null) => A.run("reveal", (d) => { const f = C.findClip(d, c.id); if (!f) return; const x = f.clip as TextClip & { reveal360?: C.Reveal360 }; x.reveal360 = k === null ? undefined : { ...(x.reveal360 || { unit: "char", start: 0, per: 2, ease: "out", dir: "up" }), ...k }; });
  const n = rv ? C.revealUnits(c.text.replace(/\*/g, "").replace(/\n/g, " "), rv.unit).length : 0;
  const pin = c.pin360; const setPin = (k: Partial<Pin360> | null) => A.run("perspective", (d) => { const f = C.findClip(d, c.id); if (!f) return; const x = f.clip as TextClip & { pin360?: Pin360 }; x.pin360 = k === null ? undefined : { ...(x.pin360 || { q: C.FRAME_Q }), ...k }; });
  return (<div className="rv360" data-testid="reveal360">
    <label className="row"><input type="checkbox" checked={!!rv} onChange={(e) => set(e.target.checked ? {} : null)} data-testid="rv-on" /> {t("x360.r.on")}</label>
    {rv && <>
      <Seg label={t("x360.r.unit")} value={rv.unit} onChange={(v) => set({ unit: v as "char" | "word" })} options={[{ v: "char", label: t("x360.r.char") }, { v: "word", label: t("x360.r.word") }]} />
      <div className="rvgrid">
        {(["start", "per", "overlap", "hold"] as const).map((k) => <label key={k} className="ns-field"><span>{t("x360.r." + k)}</span><input type="number" min={k === "overlap" ? 0 : 0} max={999} step={1} value={rv[k] ?? 0} onChange={(e) => set({ [k]: Math.max(0, Math.round(+e.target.value || 0)) })} data-testid={"rv-" + k} /></label>)}
      </div>
      <small className="hint" dir="ltr">{t("x360.r.ends", { f: (rv.start + (n - 1) * Math.max(0, rv.per - (rv.overlap || 0)) + rv.per), fps: p.fps })}</small>
      <Seg label={t("x360.r.dir")} value={rv.dir || "up"} onChange={(v) => set({ dir: v as C.Reveal360["dir"] })} options={["none", "left", "right", "up", "down"].map((v) => ({ v, label: t("x360.r.d." + v) }))} />
      <Seg label={t("x360.r.ease")} value={rv.ease || "out"} onChange={(v) => set({ ease: v as C.Reveal360["ease"] })} options={["linear", "out", "inOut", "back"].map((v) => ({ v, label: t("x360.r.e." + v) }))} />
      <div className="rvgrid"><label className="ns-field"><span>{t("x360.r.blur")}</span><input type="number" min={0} max={2} step={0.1} value={rv.blur || 0} onChange={(e) => set({ blur: Math.max(0, +e.target.value || 0) })} /></label>
        <label className="ns-field"><span>{t("x360.r.angle")}</span><input type="number" min={-180} max={180} step={5} value={rv.blurAngle || 0} onChange={(e) => set({ blurAngle: +e.target.value || 0 })} /></label></div>
      <details><summary>{t("x360.r.keys")}</summary><div className="rvkeys" dir="auto">{C.revealUnits(c.text.replace(/\*/g, "").replace(/\n/g, " "), rv.unit).map((u, i) => <label key={i}><span>{u.trim() || "␣"}</span>
        <input type="number" min={0} step={1} value={rv.keys?.[i] ?? ""} placeholder={String(rv.start + i * Math.max(0, rv.per - (rv.overlap || 0)))} onChange={(e) => { const keys = { ...(rv.keys || {}) }; if (e.target.value === "") delete keys[i]; else keys[i] = Math.max(0, Math.round(+e.target.value)); set({ keys }); }} data-testid={"rv-key-" + i} /></label>)}</div></details>
    </>}
    <label className="row"><input type="checkbox" checked={!!pin} onChange={(e) => setPin(e.target.checked ? {} : null)} data-testid="pin-on" /> {t("x360.r.pin")}</label>
    {pin && <><div className="binrow"><Btn icon="crop" onClick={() => bh360.set({ mode: "pin", title: c.id })}>{t("x360.b.pin")}</Btn>
      {pin.plane ? <small className="hint">{t("x360.r.bound")}</small> : null}</div>
      <div className="rvgrid">{[0, 1].map((k) => <label key={k} className="ns-field"><span>{t(k ? "x360.r.offY" : "x360.r.offX")}</span><input type="number" step={0.005} value={pin.off?.[k] ?? 0} onChange={(e) => { const o = [...(pin.off || [0, 0])] as Pt; o[k] = +e.target.value || 0; setPin({ off: o }); }} data-testid={"pin-off-" + k} /></label>)}</div></>}
  </div>);
}
