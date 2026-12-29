// The properties of what is picked — each value with a ◆ to set a keyframe at the playhead; with nothing picked, the project's own.
import { no375, open375 } from "../inside375";
import { Reveal360Props } from "./Behind360";
import { useTranslation } from "react-i18next";
import { Btn, Icon, Seg, Slider } from "@nooi/ui";
import { BLEND_MODES, EFFECTS, FONTS, HUE_BANDS, PRESETS, TEXT_ANIMS, findClip, propAt, paramAt, frameSize, BOX_EFFECTS, boxOf, aspectOf } from "@nooi/editor-core";
import type { Clip, KfProp, MediaClip, ParamKey, TextClip } from "@nooi/editor-core";
import { editor, ui, useProject, useUI, playerRef, autosave } from "../state";
import * as A from "../actions";
import { loadFont } from "../engine/text";
import { useEffect, useRef, useState } from "react";
import { MotionTiles } from "./Extras";
import { FontPicker, TextFxGrid } from "./TextFx";
import { MotionProps } from "../motion/Gallery";
import { BackdropSection } from "./Backdrop";
import { RampTiles } from "./Ramps";
import { ColorMaskSection, MatteRow, MotionBlurRow, PanoRow, TrackRow } from "./Pro";
import { CurvesEditor, WheelsEditor, Scopes, SoundFx, ProClip } from "./Grade278";
import { BrushSection, FxHead, FxParams, FxTools, canAlign } from "./Stack393";
import { lookCube } from "../engine/cube355";
import { toast } from "../state";

// (v233) the settings in sections, in the order pro editors use: each with its icon and a title; a tap folds or opens it (remembered)
function Sec({ id, icon, title, children }: { id: string; icon: string; title: string; children: React.ReactNode }) {
  const key = "nooi-isec-" + id; const [open, setOpen] = useState<boolean>(() => { try { return localStorage.getItem(key) !== "0"; } catch { return true; } });
  return (<div className={"isec" + (open ? " open" : "")} data-sec={id}>
    <button type="button" className="isech" aria-expanded={open} onClick={() => { const v = !open; setOpen(v); try { localStorage.setItem(key, v ? "1" : "0"); } catch { /* private mode */ } }} data-testid={"sec-" + id}>
      <span className="isic"><Icon name={icon} size={16} /></span><b>{title}</b><span className="isarr"><Icon name="chevron" size={14} /></span></button>
    {open && <div className="isecb">{children}</div>}
  </div>);
}
/** (v393) to a section of the tab: opened if it was folded, and brought into view */
function jump(id: string) { const el = document.querySelector<HTMLElement>(`.inspector [data-sec="${id}"]`); if (!el) return; if (!el.classList.contains("open")) el.querySelector<HTMLButtonElement>(".isech")?.click(); requestAnimationFrame(() => el.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })); }
const KF: Partial<Record<string, KfProp>> = { "transform.x": "x", "transform.y": "y", "transform.scale": "scale", "transform.rotation": "rotation", opacity: "opacity", volume: "volume" };
function Prop({ c, path, label, min, max, step, unit, fmt }: { c: Clip; path: string; label: string; min: number; max: number; step?: number; unit?: string; fmt?: (v: number) => string }) {
  const { t } = useTranslation(); const kp = KF[path]; const local = (playerRef.current?.clock.t ?? 0) - c.start;
  const val = kp ? propAt(c, kp, Math.max(0, Math.min(c.dur, local))) : (path.split(".").reduce((o: unknown, k) => (o as Record<string, unknown>)?.[k], c) as number) ?? 0;
  const keyed = kp && (c.keyframes[kp] || []).length > 0; const here = kp && (c.keyframes[kp] || []).some((k) => Math.abs(k.t - local) < 1e-3);
  const set = (v: number) => {
    if (kp && keyed) { if (!editor.inTx) editor.begin("keyframe"); editor.live((p) => { const f = findClip(p, c.id); if (!f) return; const l = local; const list = f.clip.keyframes[kp] || []; const i = list.findIndex((k) => Math.abs(k.t - l) < 1e-3); const nl = [...list]; if (i >= 0) nl[i] = { ...nl[i], v }; else { nl.push({ t: l, v, ease: "easeInOut" }); nl.sort((a, b) => a.t - b.t); } f.clip.keyframes = { ...f.clip.keyframes, [kp]: nl }; }); }
    else A.live.set(path, v);
  };
  return (
    <div className="prop">
      <Slider label={label} value={val} min={min} max={max} step={step} unit={unit} fmt={fmt} onChange={set} onCommit={A.live.end} />
      {kp && <button type="button" className={"kf" + (here ? " on" : keyed ? " some" : "")} onClick={() => A.keyframe(kp)} aria-label={t("insp.keyframe", { p: label })} title={t("insp.keyframe", { p: label })}><Icon name="keyframe" size={14} /></button>}
    </div>
  );
}
/** (v294) a slider whose value can be keyframed like the transform: colour values, an effect's amount, a title's letter spacing.
 *  ◆ adds (or removes) a keyframe at the playhead; once keyed, moving the slider changes the keyframe at the playhead */
function ParamSlider({ c, k, path, label, min, max, step, fmt, testid }: { c: Clip; k: ParamKey; path: string; label: string; min: number; max: number; step?: number; fmt?: (v: number) => string; testid?: string }) {
  const { t } = useTranslation(); const local = Math.max(0, Math.min(c.dur, (playerRef.current?.clock.t ?? 0) - c.start));
  const list = c.keyframes[k] || []; const keyed = list.length > 0; const here = list.some((x) => Math.abs(x.t - local) < 1e-3);
  const set = (v: number) => {
    if (!keyed) { A.live.set(path, v); return; }
    if (!editor.inTx) editor.begin("keyframe"); editor.live((p) => { const f = findClip(p, c.id); if (!f) return; const l = [...(f.clip.keyframes[k] || [])]; const i = l.findIndex((x) => Math.abs(x.t - local) < 1e-3);
      if (i >= 0) l[i] = { ...l[i], v }; else { l.push({ t: local, v, ease: "easeInOut" }); l.sort((a, b) => a.t - b.t); } f.clip.keyframes = { ...f.clip.keyframes, [k]: l }; });
  };
  return (<div className="prop">
    <Slider label={label} value={paramAt(c, k, local)} min={min} max={max} step={step} fmt={fmt} onChange={set} onCommit={A.live.end} testid={testid} />
    <button type="button" className={"kf" + (here ? " on" : keyed ? " some" : "")} onClick={() => A.keyParam(k)} aria-label={t("insp.keyframe", { p: label })} title={t("insp.keyframe", { p: label })} data-testid={testid ? "kf-" + testid : undefined}><Icon name="keyframe" size={14} /></button>
  </div>);
}
export function Inspector() {
  const { t } = useTranslation(); const p = useProject(); const tab = useUI((s) => s.inspector); const lang = useUI((s) => s.lang);
  // (v225) the values follow the playhead when it is moved by hand (keyframed values change with time); not while it plays
  const [, tick] = useState(0); useEffect(() => playerRef.current?.onClock(() => { if (!playerRef.current?.clock.playing) tick((x) => x + 1); }), [playerRef.current]);
  const clips = editor.selection.map((id) => findClip(p, id)?.clip).filter(Boolean) as Clip[]; const c = clips[0];
  if (!c) return <ProjectProps />;
  // the spec's four tabs (§4.4): Video (basic, effects, animation) · Color · Audio · Speed — and Text for titles
  const tabs = c.type === "text" ? ((c as TextClip).motion ? ["mg", "video"] : ["text", "video"]) : p.assets[c.asset]?.kind === "audio" ? ["audio", "speed"] : ["video", "color", "audio", "speed"];
  const want = tab === "effects" || tab === "motion" ? "video" : tab; const cur = tabs.includes(want) ? want : tabs[0];
  return (
    <section className="inspector" aria-label={t("insp.label")}>
      <div className="ihead"><h2 className="ns-h2">{c.type === "text" ? ((c as TextClip).motion ? t("insp.mg") : t("insp.text")) : t("insp.clip")}</h2><span className="iname" dir="auto">{c.name || (c.type === "media" ? p.assets[c.asset]?.name : (c as TextClip).text)}</span>
        <Btn icon="close" ghost label={t("insp.close")} onClick={() => editor.select([])} /></div>
      {clips.length > 1 && <p className="hint">{t("insp.many", { n: clips.length })}</p>}
      {canAlign(p, editor.selection) && <Btn icon="sync393" onClick={() => ui.set({ align393: [...editor.selection] })} testid="align-open">{t("s393.a.title")}</Btn>}
      {!no375(c) && <button type="button" className="in375i" onClick={() => open375(c.id)} data-testid="insp-inside"><Icon name="inside" size={18} /><span><b>{t("in.title")}</b><small>{t("in.open")}</small></span></button>}
      <div className="subtabs" role="tablist">{tabs.map((x) => <button key={x} role="tab" type="button" aria-selected={cur === x} onClick={() => ui.set({ inspector: x })} data-testid={"insp-" + x}>{t("insp." + x)}</button>)}</div>
      <div className="ibody" onPointerUp={() => { if (editor.inTx) A.live.end(); }}>
        {cur === "mg" && c.type === "text" && <MotionProps c={c as TextClip} />}
        {cur === "video" && <><nav className="jump393" aria-label={t("s393.jump")}>{([["transform", "transform"], ["crop", "crop"], ["matte277", "mask"], ["anim", "anim"], ["brush393", "brush"], ["fx", "fx"]] as const).filter(([id]) => c.type === "media" || id === "transform" || id === "anim").map(([id, k]) => <button key={id} type="button" className="chip" onClick={() => jump(id)} data-testid={"jump-" + k}>{t("s393.j." + k)}</button>)}</nav>
          <Sec id="transform" icon="fit" title={t("isec.transform")}>
          <Prop c={c} path="transform.x" label={t("insp.x")} min={-1} max={1} />
          <Prop c={c} path="transform.y" label={t("insp.y")} min={-1} max={1} />
          <Prop c={c} path="transform.scale" label={t("insp.scale")} min={0.05} max={4} fmt={(v) => Math.round(v * 100) + "%"} />
          <Prop c={c} path="transform.rotation" label={t("insp.rotation")} min={-180} max={180} step={1} unit="°" />
          <div className="row"><Btn icon="flip" pressed={c.transform.flipH} onClick={() => A.setProp("transform.flipH", !c.transform.flipH)}>{t("insp.flipH")}</Btn><Btn icon="flip" pressed={c.transform.flipV} onClick={() => A.setProp("transform.flipV", !c.transform.flipV)}>{t("insp.flipV")}</Btn>
            <Btn icon="rotate" onClick={() => A.setProp("transform.rotation", ((c.transform.rotation + 90 + 180) % 360) - 180)}>90°</Btn>
            <Btn icon="undo" onClick={A.resetTransform} testid="reset-transform">{t("insp.reset")}</Btn></div>
          </Sec>
          <Sec id="compose" icon="layout" title={t("isec.compose")}>
          <Prop c={c} path="opacity" label={t("insp.opacity")} min={0} max={1} fmt={(v) => Math.round(v * 100) + "%"} />
          {c.type === "media" && <label className="ns-field"><span>{t("insp.blend")}</span><select className="ns-input" value={(c as MediaClip).blend} onChange={(e) => A.setProp("blend", e.target.value)}>{BLEND_MODES.map((b) => <option key={b} value={b}>{t("blend." + b)}</option>)}</select></label>}
          </Sec>
          {c.type === "media" && <Sec id="crop" icon="crop" title={t("insp.crop")}>
            {(["left", "top", "right", "bottom"] as const).map((k, i) => <Slider key={k} label={t("insp." + k)} value={c.transform.crop[i]} min={0} max={0.45} fmt={(v) => Math.round(v * 100) + "%"} onChange={(v) => { const cr = [...c.transform.crop] as [number, number, number, number]; cr[i] = v; A.live.set("transform.crop", cr); }} onCommit={A.live.end} />)}
          </Sec>}
          <Sec id="keys" icon="keyframe" title={t("insp.keyframes")}><KfList c={c} /></Sec>
          {c.type === "media" && editor.project.assets[(c as MediaClip).asset]?.kind !== "audio" && <Sec id="bk" icon="cutout" title={t("bk.sec")}><BackdropSection c={c} /></Sec>}
          {c.type === "media" && editor.project.assets[(c as MediaClip).asset]?.kind === "video" && <Sec id="ex" icon="speed" title={t("ex.sec")}><p className="hint">{t("ex.secHint")}</p><Btn icon="sparkle" onClick={() => ui.set((s) => ({ rail: "stock", panelOpen: true, sub: { ...s.sub, stock: "extend" } }))} testid="ex-open">{t("ex.open")}</Btn></Sec>}
          {c.type === "media" && (editor.project.assets[(c as MediaClip).asset]?.kind === "video" || (c as MediaClip).nested) && <Sec id="pro278" icon="follow" title={t("pro2.secPro")}><ProClip c={c as MediaClip} /></Sec>}
          {c.type === "media" && (c as MediaClip).adjust && <p className="hint adj278">{t("pro2.adjustHint")}</p>}
          <Sec id="track277" icon="target" title={t("pro.secTrack")}><TrackRow c={c} /></Sec>
          <Sec id="mblur277" icon="speed" title={t("pro.mblur")}><MotionBlurRow c={c} /></Sec>
          {c.type === "media" && editor.project.assets[(c as MediaClip).asset]?.kind !== "audio" && <Sec id="matte277" icon="layout" title={t("pro.matte")}><MatteRow c={c as MediaClip} /></Sec>}
          {c.type === "media" && editor.project.assets[(c as MediaClip).asset]?.kind === "video" && <Sec id="pano277" icon="cube" title={t("pro.pano")}><PanoRow c={c as MediaClip} /></Sec>}
          {c.type === "media" && !c.adjust && editor.project.assets[(c as MediaClip).asset]?.kind !== "audio" && <Sec id="brush393" icon="brush" title={t("s393.b.title")}><BrushSection c={c as MediaClip} /></Sec>}
          {c.type === "media" && <Sec id="fx" icon="effects" title={t("insp.effects")}><EffectsSection c={c} focus={tab === "effects"} /></Sec>}
          <Sec id="anim" icon="sparkle" title={t("insp.animation")}><span id="isec-motion" />
          <MotionTiles /></Sec>
        </>}
        {cur === "speed" && c.type === "media" && <Sec id="speed" icon="speed" title={t("insp.speed")}>
          <Slider label={t("insp.speed")} value={c.speed} min={0.1} max={10} step={0.05} fmt={(v) => v.toFixed(2) + "×"} onChange={(v) => { if (!editor.inTx) editor.begin("speed"); editor.live((q) => { const f = findClip(q, c.id); if (f && f.clip.type === "media") { const src = f.clip.dur * f.clip.speed; f.clip.speed = v; f.clip.dur = Math.max(0.1, src / v); } }); }} onCommit={A.live.end} testid="speed" />
          <div className="chips">{[0.25, 0.5, 1, 1.5, 2, 4].map((v) => <button type="button" key={v} className="chip" aria-pressed={Math.abs(c.speed - v) < 1e-3} onClick={() => A.speed(v)}>{v}×</button>)}</div>
          <div className="row"><Btn icon="reverse" pressed={c.reverse} onClick={A.reverse} testid="reverse">{t("insp.reverse")}</Btn><Btn icon="freeze" onClick={A.freeze} testid="freeze">{t("insp.freeze")}</Btn></div>
          {(c as MediaClip).speed < 0.8 && <label className="row"><input type="checkbox" checked={(c as MediaClip).smooth ?? true} onChange={(e) => A.setProp("smooth", e.target.checked, "smooth slow motion")} data-testid="smooth" /> {t("insp.smooth")}</label>}
          <p className="hint">{t("insp.speedHint")}</p>
        </Sec>}
        {cur === "speed" && c.type === "media" && editor.project.assets[(c as MediaClip).asset]?.kind === "video" && <Sec id="ramps" icon="ramp" title={t("rmp.title")}><RampTiles clip={c as MediaClip} /></Sec>}
        {cur === "audio" && c.type === "media" && <>
          <Sec id="volume" icon="volume" title={t("isec.volume")}>
          <Prop c={c} path="volume" label={t("insp.volume")} min={0} max={2} fmt={(v) => Math.round(v * 100) + "%"} />
          <Slider label={t("insp.fadeIn")} value={c.fadeIn} min={0} max={Math.min(5, c.dur / 2)} step={0.05} unit="s" onChange={(v) => A.live.set("fadeIn", v)} onCommit={A.live.end} />
          <Slider label={t("insp.fadeOut")} value={c.fadeOut} min={0} max={Math.min(5, c.dur / 2)} step={0.05} unit="s" onChange={(v) => A.live.set("fadeOut", v)} onCommit={A.live.end} />
          </Sec>
          {c.type === "media" && <Sec id="sfx278" icon="mic" title={t("pro2.soundFx")}><SoundFx c={c as MediaClip} /></Sec>}
          <Sec id="clean" icon="denoise" title={t("isec.clean")}>
          <div className="row"><Btn icon={c.muted ? "mute" : "volume"} pressed={c.muted} onClick={() => A.setProp("muted", !c.muted)}>{t("insp.mute")}</Btn>
            {p.assets[c.asset]?.kind === "video" && <Btn icon="detach" onClick={A.detach} testid="detach">{t("insp.detach")}</Btn>}
            <Btn icon="denoise" pressed={!!c.denoise} onClick={() => A.setProp("denoise", !c.denoise)}>{t("insp.denoise")}</Btn></div>
          {c.denoise && <p className="hint">{t("insp.denoiseHint")}</p>}
          </Sec>
        </>}
        {cur === "color" && c.type === "media" && <ColorProps c={c} />}
        {cur === "color" && c.type === "media" && <Sec id="cmask277" icon="eyedrop" title={t("pro.cmask")}><ColorMaskSection c={c as MediaClip} /></Sec>}
        {cur === "color" && c.type === "media" && <><Sec id="curves278" icon="chart" title={t("pro2.curves")}><CurvesEditor c={c as MediaClip} /></Sec>
          <Sec id="wheels278" icon="color" title={t("pro2.wheels")}><WheelsEditor c={c as MediaClip} /></Sec>
          <Sec id="scopes278" icon="chart" title={t("pro2.scopes")}><Scopes /></Sec></>}
        {cur === "text" && c.type === "text" && <TextProps c={c} />}
      </div>
    </section>
  );
}
function EffectsSection({ c, focus }: { c: MediaClip; focus: boolean }) {
  const { t } = useTranslation(); const lang = useUI((s) => s.lang); const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => { if (focus) ref.current?.scrollIntoView({ block: "start", behavior: "smooth" }); }, [focus, c.effects.length]);
  return (<>
    <span ref={ref} id="isec-fx" />
          <FxHead c={c} />
          {!c.effects.some((e) => e.type !== "key") && <p className="hint">{t("insp.noEffects")}</p>}
          {c.effects.map((e, i) => e.type === "key" ? null : <div key={e.id} className="fxrow">
            <label className="row"><input type="checkbox" checked={e.enabled} onChange={(ev) => A.run("effect", (q) => { const f = findClip(q, c.id); if (f && f.clip.type === "media") f.clip.effects[i].enabled = ev.target.checked; })} /> {lang === "ar" ? EFFECTS.find((x) => x.id === e.type)?.ar : EFFECTS.find((x) => x.id === e.type)?.en}</label>
            <ParamSlider c={c} k={("fx." + e.id) as ParamKey} path={"effects." + i + ".params.amount"} label={t("insp.amount")} min={0} max={e.type === "letterbox" ? 2 : 1} fmt={(v) => Math.round(v * 100) + "%"} testid={"fx-" + e.type} />
            <FxParams c={c} i={i} />
            {BOX_EFFECTS.has(e.type) && (["x", "y", "w", "h"] as const).map((k) => <Slider key={k} label={t("insp.box." + k)} value={boxOf(e)[k]} min={k === "w" || k === "h" ? 0.03 : 0} max={1} fmt={(v) => Math.round(v * 100) + "%"} onChange={(v) => A.live.set("effects." + i + ".params." + k, v)} onCommit={A.live.end} testid={"box-" + k} />)}
            <div className="fxe393"><FxTools c={c} i={i} /><Btn icon="trash" ghost danger label={t("insp.removeFx")} onClick={() => A.run("effect", (q) => { const f = findClip(q, c.id); if (f && f.clip.type === "media") f.clip.effects.splice(i, 1); })} /></div>
          </div>)}
          {c.fxOrder && <p className="hint">{t("s393.ordered")} <button type="button" className="linkbtn" onClick={() => A.setProp("fxOrder", undefined)}>{t("s393.unorder")}</button></p>}
          <Btn icon="plus" onClick={() => ui.set({ rail: "effects", panelOpen: true })}>{t("insp.addFx")}</Btn>
          </>);
}
function KfList({ c }: { c: Clip }) {
  const { t } = useTranslation(); const lang = useUI((s) => s.lang); const props = Object.entries(c.keyframes).filter(([, l]) => l && l.length);
  // (v294) colour values, effect amounts and letter spacing are keyframed too: their names come from where they are set
  const kfName = (k: string) => { if (k.startsWith("color.")) return t("col." + k.slice(6)); if (k === "style.letterSpacing") return t("text.spacing");
    if (k.startsWith("fx.")) { const e = c.type === "media" ? c.effects.find((x) => x.id === k.slice(3)) : null; const it = e && EFFECTS.find((x) => x.id === e.type); return it ? (lang === "ar" ? it.ar : it.en) : t("insp.amount"); }
    return t("kf." + k); };
  if (!props.length) return <p className="hint">{t("insp.kfHint")}</p>;
  return (<>
    {props.map(([k, list]) => <div key={k} className="kfrow"><b>{kfName(k)}</b>{list!.map((x, i) => (
      <span key={i} className="kfdot"><button type="button" onClick={() => playerRef.current?.seek(c.start + x.t)} title={x.t.toFixed(2) + "s"}>◆ {x.t.toFixed(1)}s</button>
        <select aria-label={t("insp.ease")} value={typeof x.ease === "string" ? x.ease : "easeInOut"} onChange={(e) => A.run("ease", (q) => { const f = findClip(q, c.id); const l = f?.clip.keyframes[k as KfProp]; if (l) l[i] = { ...l[i], ease: e.target.value as "linear" }; })}>
          {["linear", "easeIn", "easeOut", "easeInOut", "hold"].map((e) => <option key={e} value={e}>{t("ease." + e)}</option>)}</select></span>))}</div>)}
  </>);
}
function ColorProps({ c }: { c: MediaClip }) {
  const { t } = useTranslation(); const p = useProject();
  const S = (k: keyof MediaClip["color"], label: string) => <ParamSlider key={k} c={c} k={("color." + k) as ParamKey} path={"color." + k} label={label} min={-1} max={1} fmt={(v) => (v > 0 ? "+" : "") + Math.round(v * 100)} testid={"color-" + k} />;
  return (<>
    <Sec id="cbasic" icon="color" title={t("isec.cbasic")}>{S("exposure", t("col.exposure"))}{S("contrast", t("col.contrast"))}{S("saturation", t("col.saturation"))}{S("temperature", t("col.temperature"))}{S("tint", t("col.tint"))}</Sec>
    <Sec id="clight" icon="sun" title={t("isec.clight")}>{S("highlights", t("col.highlights"))}{S("shadows", t("col.shadows"))}{S("vibrance", t("col.vibrance"))}</Sec>
    <Sec id="hsl" icon="wand" title="HSL">
    {HUE_BANDS.map((b) => <details key={b} className="hsl"><summary><i className={"hue " + b} />{t("hue." + b)}</summary>
      {(["hue", "sat", "lum"] as const).map((k, i) => <Slider key={k} label={t("hsl." + k)} value={c.color.hsl[b][i]} min={-1} max={1} onChange={(v) => { const arr = [...c.color.hsl[b]] as [number, number, number]; arr[i] = v; A.live.set("color.hsl." + b, arr); }} onCommit={A.live.end} />)}</details>)}
    </Sec>
    <Sec id="lut" icon="film" title="LUT">
    {c.lut ? <><Slider label={(p.assets[c.lut.asset]?.name || "LUT") + " · " + t("insp.amount")} value={c.lut.amount} min={0} max={1} fmt={(v) => Math.round(v * 100) + "%"} onChange={(v) => A.live.set("lut.amount", v)} onCommit={A.live.end} />
      <Btn icon="close" ghost onClick={() => A.setProp("lut", null)}>{t("col.removeLut")}</Btn></> : <p className="hint">{t("col.lutHint")}</p>}
      <Btn icon="download" onClick={() => void lookCube(editor.project, c).then((txt) => { const n = (c.name || "look").replace(/[^\p{L}\p{N} _-]+/gu, "").trim().slice(0, 40) || "look"; const u = URL.createObjectURL(new Blob([txt], { type: "text/plain" })); const a = Object.assign(document.createElement("a"), { href: u, download: n + ".cube" }); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); toast(t("cine355.cubeDone", { name: n + ".cube" }), "ok"); }).catch(() => toast(t("cine355.cubeFail"), "warn"))} testid="look-cube">{t("cine355.cube")}</Btn>
    </Sec>
    <Btn icon="undo" ghost onClick={() => A.run("reset color", (q) => { const f = findClip(q, c.id); if (f && f.clip.type === "media") { f.clip.color = { ...f.clip.color, exposure: 0, contrast: 0, saturation: 0, temperature: 0, tint: 0, highlights: 0, shadows: 0, vibrance: 0, hsl: Object.fromEntries(HUE_BANDS.map((b) => [b, [0, 0, 0]])) as MediaClip["color"]["hsl"] }; } })}>{t("col.reset")}</Btn>
  </>);
}
function TextProps({ c }: { c: TextClip }) {
  const { t } = useTranslation(); const s = c.style; const lang = useUI((x) => x.lang);
  const set = (path: string, v: unknown) => A.setProp(path, v, "text");
  return (<>
    <Sec id="twords" icon="text" title={t("text.words")}>
    <label className="ns-field"><span className="sr-only">{t("text.words")}</span><textarea className="ns-input" rows={3} dir="auto" value={c.text} onChange={(e) => { if (!editor.inTx) editor.begin("text"); editor.live((q) => { const f = findClip(q, c.id); if (f && f.clip.type === "text") { f.clip.text = e.target.value; f.clip.name = e.target.value.slice(0, 24); } }); }} onBlur={() => { editor.commit(); autosave(); }} data-testid="text-words" /></label>
    </Sec>
    <Sec id="tfont" icon="text" title={t("text.font")}><FontPicker c={c} /></Sec>
    <Sec id="tfx" icon="sparkle" title={t("text.effects")}><TextFxGrid /></Sec>
    <Sec id="tstyle" icon="color" title={t("isec.tstyle")}>
    <Slider label={t("text.size")} value={s.size} min={0.02} max={0.3} fmt={(v) => Math.round(v * 1000) / 10 + "%"} onChange={(v) => A.live.set("style.size", v)} onCommit={A.live.end} />
    <Slider label={t("text.arc")} value={s.arc ?? 0} min={-1} max={1} fmt={(v) => (Math.abs(v) < 0.01 ? t("text.arcNone") : Math.round(v * 100) + "%")} onChange={(v) => A.live.set("style.arc", Math.abs(v) < 0.03 ? null : v)} onCommit={A.live.end} testid="text-arc" />
    <ParamSlider c={c} k="style.letterSpacing" path="style.letterSpacing" label={t("text.spacing")} min={-0.05} max={0.6} step={0.005} fmt={(v) => Math.round(v * 100) + "%"} testid="text-spacing" />
    <div className="row"><Seg label={t("text.weight")} value={String(s.weight)} onChange={(v) => set("style.weight", +v)} options={[{ v: "400", label: t("text.regular") }, { v: "700", label: t("text.bold") }, { v: "900", label: t("text.black") }]} />
      <Seg label={t("text.align")} value={s.align} onChange={(v) => set("style.align", v)} options={[{ v: "start", label: t("text.start") }, { v: "center", label: t("text.center") }, { v: "end", label: t("text.end") }]} /></div>
      {/* (v360, QA N10) the writing direction beside the alignment: Auto follows the first strong letter; Arabic / English force it */}
      <Seg label={t("x360.dir")} value={s.dir || "auto"} onChange={(v) => set("style.dir", v)} options={[{ v: "auto", label: t("x360.dAuto") }, { v: "ltr", label: "LTR" }, { v: "rtl", label: "RTL" }]} />
    <label className="ns-field row"><span>{t("text.color")}</span><input type="color" value={s.color} onChange={(e) => A.live.set("style.color", e.target.value)} onBlur={A.live.end} /></label>
    {/* (v332) accent words (*like this*) and where the clip's place sits on the text */}
    <label className="row"><input type="checkbox" checked={!!s.accent} onChange={(e) => set("style.accent", e.target.checked ? "#c1ff72" : null)} data-testid="text-accent-on" /> {t("text.accent")}</label>
    {s.accent && <div className="row"><input type="color" value={s.accent} onChange={(e) => A.live.set("style.accent", e.target.value)} onBlur={A.live.end} aria-label={t("text.accentColor")} data-testid="text-accent" /><span className="hint">{t("text.accentHint")}</span></div>}
    {s.accent && <label className="ns-field row"><span>{t("text.accentFont")}</span><select value={s.accentFont || ""} onChange={(e) => set("style.accentFont", e.target.value || null)} data-testid="text-accent-font">
      <option value="">{t("text.accentFontSame")}</option>{["Playfair Display", "Instrument Serif", "DM Serif Display", "Great Vibes", "Caveat", "Pacifico", "Permanent Marker", "Aref Ruqaa", "Reem Kufi"].map((f) => <option key={f} value={f}>{f}</option>)}</select></label>}
    <Seg label={t("text.anchor")} value={s.anchor || "center"} onChange={(v) => set("style.anchor", v === "center" ? null : v)} options={[{ v: "start", label: t("text.start") }, { v: "center", label: t("text.center") }, { v: "end", label: t("text.end") }]} />
    <label className="row"><input type="checkbox" checked={!!s.stroke} onChange={(e) => set("style.stroke", e.target.checked ? { color: "#000000", width: 0.004 } : null)} /> {t("text.stroke")}</label>
    {s.stroke && <div className="row"><input type="color" value={s.stroke.color} onChange={(e) => set("style.stroke.color", e.target.value)} aria-label={t("text.strokeColor")} /><Slider label={t("text.strokeWidth")} value={s.stroke.width} min={0.001} max={0.02} step={0.0005} fmt={(v) => (v * 1000).toFixed(1)} onChange={(v) => A.live.set("style.stroke.width", v)} onCommit={A.live.end} /></div>}
    <label className="row"><input type="checkbox" checked={!!s.shadow} onChange={(e) => set("style.shadow", e.target.checked ? { color: "rgba(0,0,0,0.6)", blur: 0.012, x: 0, y: 0.004 } : null)} /> {t("text.shadow")}</label>
    <label className="row"><input type="checkbox" checked={!!s.box} onChange={(e) => set("style.box", e.target.checked ? { color: "#000000", opacity: 0.55, pad: 0.25, radius: 0.2 } : null)} /> {t("text.box")}</label>
    {s.box && <div className="row"><input type="color" value={s.box.color} onChange={(e) => set("style.box.color", e.target.value)} aria-label={t("text.boxColor")} /><Slider label={t("text.boxOpacity")} value={s.box.opacity} min={0} max={1} onChange={(v) => A.live.set("style.box.opacity", v)} onCommit={A.live.end} /></div>}
    </Sec>
    <Sec id="tanim" icon="play" title={t("isec.tanim")}>
    <span className="ns-lbl">{t("text.animIn")}</span>
    <select className="ns-input" value={c.animIn.type} onChange={(e) => set("animIn.type", e.target.value)} aria-label={t("text.animIn")}>{TEXT_ANIMS.map((a) => <option key={a.id} value={a.id}>{lang === "ar" ? a.ar : a.en}</option>)}</select>
    <Slider label={t("text.animDur")} value={c.animIn.dur} min={0} max={2} step={0.05} unit="s" onChange={(v) => A.live.set("animIn.dur", v)} onCommit={A.live.end} />
    <span className="ns-lbl">{t("text.animOut")}</span>
    <select className="ns-input" value={c.animOut.type} onChange={(e) => set("animOut.type", e.target.value)} aria-label={t("text.animOut")}>{TEXT_ANIMS.map((a) => <option key={a.id} value={a.id}>{lang === "ar" ? a.ar : a.en}</option>)}</select>
    <Slider label={t("text.animDur")} value={c.animOut.dur} min={0} max={2} step={0.05} unit="s" onChange={(v) => A.live.set("animOut.dur", v)} onCommit={A.live.end} />
    <Reveal360Props c={c} />
    </Sec>
  </>);
}
/** (v360) the preset shown as chosen: the stored one when the frame is still its shape, else Custom ("") */
function presetOn360(p: { width: number; height: number; export: { preset: string } }): string {
  const x = PRESETS.find((q) => q.id === p.export.preset); if (!x) return "";
  return aspectOf(p.width, p.height) === x.aspect ? (x.id === "youtube4k" ? "youtube" : x.id) : "";
}
const resOf360 = (p: { width: number; height: number }) => { const s = Math.min(p.width, p.height); return s >= 1800 ? "4k" : s >= 1000 ? "1080p" : "720p"; };
function ProjectProps() {
  const { t } = useTranslation(); const p = useProject(); const lang = useUI((s) => s.lang);
  return (
    <section className="inspector" aria-label={t("insp.project")}>
      <div className="ihead"><h2 className="ns-h2">{t("insp.project")}</h2></div>
      <div className="ibody">
        <span className="ns-lbl">{t("insp.format")}</span>
        {/* (v360, N04) one destination at a time: the tile of the chosen preset, or Custom — never every preset of the same shape */}
        <div className="ns-grid">{PRESETS.slice(0, 9).filter((x) => x.res !== "4k").map((x) => { const on = presetOn360(p) === x.id; return (
          <button key={x.id} type="button" className="ns-tile" aria-pressed={on} onClick={() => A.run("format", (q) => { const { w, h } = frameSize(x.aspect, resOf360(q)); q.width = w; q.height = h; q.export.preset = x.id; })} data-testid={"fmt-" + x.id}>
            <i className="ratio" style={{ aspectRatio: frameSize(x.aspect, "1080p").w + "/" + frameSize(x.aspect, "1080p").h }} /><span>{lang === "ar" ? x.nameAr : x.name}</span><small dir="ltr">{x.aspect}</small></button>); })}
          <button type="button" className="ns-tile" aria-pressed={presetOn360(p) === ""} onClick={() => A.run("format", (q) => { q.export.preset = ""; })} data-testid="fmt-custom"><i className="ratio" style={{ aspectRatio: p.width + "/" + p.height }} /><span>{t("x360.custom")}</span><small dir="ltr">{p.width}×{p.height}</small></button></div>
        <span className="ns-lbl">{t("x360.res")}</span>
        <Seg label={t("x360.res")} value={resOf360(p)} onChange={(v) => A.run("resolution", (q) => { const asp = aspectOf(q.width, q.height); const { w, h } = frameSize(asp, v as "720p" | "1080p" | "4k"); q.width = w; q.height = h; q.export.res = v as "720p" | "1080p" | "4k"; })}
          options={[{ v: "720p", label: "HD 720p" }, { v: "1080p", label: "Full HD" }, { v: "4k", label: "4K UHD" }]} />
        <span className="ns-lbl">{t("insp.fps")}</span>
        <Seg label={t("insp.fps")} value={String(p.fps)} onChange={(v) => A.run("fps", (q) => { q.fps = +v; q.export.fps = +v; })} options={["24", "25", "30", "60"].map((v) => ({ v, label: v }))} />
        <label className="ns-field row"><span>{t("insp.background")}</span><input type="color" value={p.background} onChange={(e) => A.run("background", (q) => { q.background = e.target.value; })} /></label>
        <p className="hint">{t("insp.pickHint")}</p>
      </div>
    </section>
  );
}
