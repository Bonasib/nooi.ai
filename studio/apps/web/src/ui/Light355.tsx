// (v355) Studio lighting — light a clip like a film set: set-ups a gaffer builds (three-point, Rembrandt, butterfly, noir,
// neon…), up to six lights of 15 kinds with gels or a colour temperature, placed by dragging them on a small stage, animated
// (flicker, candle, police, TV, lightning…). On an adjustment layer the rig lights everything under it ("the whole video").
// Drawn by the WebGL compositor on this device — the preview and the export show the same light.
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Btn, Icon, Slider } from "@nooi/ui";
import * as C from "@nooi/editor-core";
import type { LightAnim, LightRig, LightType, MediaClip, StudioLight } from "@nooi/editor-core";
import { editor, autosave, toast, ui, useProject, useUI } from "../state";
import * as A from "../actions";
import * as P from "../actions278";
import { urlOf } from "../media/library";

const ANIMS: LightAnim[] = ["none", "flicker", "candle", "pulse", "police", "strobe", "tv", "lightning"];
const ANGLED = new Set<LightType>(["spot", "strip", "rim", "window", "blinds", "neon"]);
const ANGLE_ONLY = new Set<LightType>(["rim", "neon"]);

// ---- editing the rig: one undo step per tap, one per drag
function edit(id: string, label: string, fn: (r: LightRig, c: MediaClip) => void) {
  A.run(label, (p) => { const f = C.findClip(p, id); if (f?.clip.type !== "media") return; const c = f.clip as MediaClip; c.rig = c.rig ? c.rig : C.rig0(); fn(c.rig, c); });
}
const live = {
  set(id: string, fn: (r: LightRig) => void) { if (!editor.inTx) editor.begin("light"); editor.live((p) => { const f = C.findClip(p, id); if (f?.clip.type !== "media") return; const c = f.clip as MediaClip; c.rig = c.rig ? c.rig : C.rig0(); fn(c.rig); }); },
  end() { if (editor.inTx) { editor.commit(); autosave(); } },
};

// ---- small drawings: each light kind (its own line icon) and each set-up (a plan of the lights around a person)
const TYPE_D: Record<LightType, string> = {
  softbox: "M4 6h16v10H4z M7 9h10 M7 12h10 M12 16v4 M8 20h8",
  fresnel: "M9 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10z M9 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4z M14 9l6-3 M14 15l6 3 M14 12h6",
  spot: "M5 10l4-4 3 3-4 4z M10 11l9 8 M12 9l8 6 M9 12l7 9",
  ring: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z",
  beauty: "M4 12a8 5 0 0 0 16 0z M12 12v-2 M12 17v3 M9 20h6",
  strip: "M10 3h4v14h-4z M12 17v4 M7 6h1 M7 10h1 M7 14h1",
  rim: "M12 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6z M6 21c0-4 3-6 6-6s6 2 6 6 M18 6a8 8 0 0 1 2 6 M4 12a8 8 0 0 1 2-6",
  fill: "M4 6l7 12 M20 6l-7 12 M4 6h16 M8 12h8",
  window: "M5 4h14v16H5z M12 4v16 M5 12h14",
  blinds: "M4 5h16 M4 9h16 M4 13h16 M4 17h16 M12 3v18",
  neon: "M4 8c3-3 5 3 8 0s5 3 8 0 M4 16c3-3 5 3 8 0s5 3 8 0",
  practical: "M9 3h6l3 7H6z M12 10v8 M8 21h8 M10 14a2 2 0 1 0 4 0 2 2 0 0 0-4 0",
  under: "M12 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6z M7 21l5-6 5 6 M12 15v-3",
  top: "M7 3l5 6 5-6 M12 9v3 M12 13a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  flag: "M5 4v17 M5 4h13v9H5",
};
function TypeIcon({ t }: { t: LightType }) {
  return <svg className="ns-ic s20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{TYPE_D[t].split(" M").map((s, i) => <path key={i} d={(i ? "M" : "") + s} />)}</svg>;
}
const spotOf = (l: Pick<StudioLight, "type" | "x" | "y" | "angle">): [number, number] => ANGLE_ONLY.has(l.type) ? [0.5 + 0.42 * Math.cos((l.angle * Math.PI) / 180), 0.5 - 0.42 * Math.sin((l.angle * Math.PI) / 180)] : [l.x, l.y];
function SetupArt({ s }: { s: C.LightSetup }) {
  const ls = s.lights.map(({ type, ...o }) => C.newLight(type, o)); const id = "g355" + s.id;
  return (<svg viewBox="0 0 64 40" className="lsart" aria-hidden="true">
    <rect width="64" height="40" rx="5" fill={`rgb(${Math.round(20 + s.ambient * 40)},${Math.round(22 + s.ambient * 40)},${Math.round(28 + s.ambient * 40)})`} />
    {ls.map((l, i) => { const [x, y] = spotOf(l); const c = C.lightColor(l); return <g key={i}><defs><radialGradient id={id + i}><stop offset="0" stopColor={c} stopOpacity={l.type === "flag" ? 0 : 0.85} /><stop offset="1" stopColor={c} stopOpacity="0" /></radialGradient></defs>
      <circle cx={x * 64} cy={y * 40} r={Math.max(5, l.size * 26)} fill={`url(#${id + i})`} />{l.type === "flag" ? <rect x={x * 64 - 4} y={y * 40 - 7} width="8" height="14" fill="#000" opacity=".7" /> : <circle cx={x * 64} cy={y * 40} r="1.8" fill={c} />}</g>; })}
    <circle cx="32" cy="17" r="5.5" fill="#0c0d10" stroke="#ffffff30" /><path d="M21 40c0-8 5-12 11-12s11 4 11 12" fill="#0c0d10" stroke="#ffffff30" />
  </svg>);
}

// ---- the stage: the clip's picture with each light as a dot you drag (angle-only lights move round the edge; aimed ones have a handle)
function Stage({ c, sel, setSel }: { c: MediaClip; sel: string | null; setSel: (id: string) => void }) {
  const { t } = useTranslation(); const p = useProject(); const box = useRef<HTMLDivElement>(null); const drag = useRef<{ id: string; mode: "pos" | "ang" } | null>(null);
  const a = p.assets[c.asset]; const ar = c.adjust || !a?.w || !a?.h ? p.width / p.height : a.w / a.h;
  const [bg, setBg] = useState<string | null>(null);
  useEffect(() => { let on = true; if (!a || c.adjust) setBg(null); else if (a.thumb) setBg(a.thumb); else if (a.kind === "image") void urlOf(a).then((u) => { if (on) setBg(u || null); }); else setBg(null); return () => { on = false; }; }, [a?.id, a?.thumb, c.adjust]);
  const rig = c.rig || C.rig0();
  const at = (e: React.PointerEvent) => { const r = box.current!.getBoundingClientRect(); return [Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))]; };
  const move = (e: React.PointerEvent) => {
    const d = drag.current; if (!d) return; const [x, y] = at(e); const l = rig.lights.find((q) => q.id === d.id); if (!l) return;
    if (d.mode === "ang" || ANGLE_ONLY.has(l.type)) { const [cx, cy] = d.mode === "ang" ? [l.x, l.y] : [0.5, 0.5]; const ang = Math.round((Math.atan2(-(y - cy) / ar, x - cx) * 180) / Math.PI); live.set(c.id, (r) => { const q = r.lights.find((z) => z.id === d.id); if (q) q.angle = (ang + 360) % 360; }); }
    else live.set(c.id, (r) => { const q = r.lights.find((z) => z.id === d.id); if (q) { q.x = Math.round(x * 1000) / 1000; q.y = Math.round(y * 1000) / 1000; } });
  };
  const up = () => { if (drag.current) { drag.current = null; live.end(); } };
  return (
    <div ref={box} className="lstage" style={{ aspectRatio: String(ar), ["--ar" as string]: String(ar), backgroundImage: bg ? `url("${bg}")` : undefined, filter: undefined }} data-testid="light-stage"
      onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-label={t("light355.stage")}>
      <i className="lsdim" style={{ opacity: Math.max(0, Math.min(0.85, 1 - rig.ambient)) }} />
      {rig.lights.map((l, i) => { const [x, y] = spotOf(l); const col = C.lightColor(l); const ang = (l.angle * Math.PI) / 180;
        return (<span key={l.id}>
          {l.on && l.type !== "flag" && <i className="lsglow" style={{ left: x * 100 + "%", top: y * 100 + "%", width: Math.max(14, l.size * 100) + "%", background: `radial-gradient(circle, ${col}aa 0%, ${col}00 70%)` }} />}
          <button type="button" className={"lsdot" + (sel === l.id ? " on" : "") + (l.on ? "" : " off")} style={{ left: x * 100 + "%", top: y * 100 + "%", background: l.type === "flag" ? "#111" : col }}
            aria-label={t("light355.t." + l.type) + " " + (i + 1)} data-testid={"light-dot-" + i}
            onPointerDown={(e) => { e.preventDefault(); (e.currentTarget.parentElement?.parentElement as HTMLElement)?.setPointerCapture?.(e.pointerId); setSel(l.id); drag.current = { id: l.id, mode: "pos" }; editor.begin("light"); }}>{i + 1}</button>
          {ANGLED.has(l.type) && !ANGLE_ONLY.has(l.type) && sel === l.id && <button type="button" className="lsang" aria-label={t("light355.angle")} data-testid="light-angle"
            style={{ left: `calc(${x * 100}% + ${Math.cos(ang) * 26}px)`, top: `calc(${y * 100}% - ${Math.sin(ang) * 26}px)` }}
            onPointerDown={(e) => { e.preventDefault(); (e.currentTarget.parentElement?.parentElement as HTMLElement)?.setPointerCapture?.(e.pointerId); drag.current = { id: l.id, mode: "ang" }; editor.begin("light"); }} />}
        </span>); })}
    </div>
  );
}

export function LightPanel() {
  const { t } = useTranslation(); const p = useProject(); useUI((s) => s.rail); const lang = useUI((s) => s.lang);
  const c0 = A.sel1(); const c = c0?.type === "media" && p.assets[(c0 as MediaClip).asset]?.kind !== "audio" ? (C.findClip(p, c0.id)?.clip as MediaClip | undefined) : undefined;
  const [sel, setSel] = useState<string | null>(null); const [tab, setTab] = useState<"setups" | "lights">("setups");
  const L = (x: { en: string; ar: string }) => (lang === "ar" ? x.ar : x.en);
  const wholeVideo = async () => {
    const d = C.duration(editor.project); if (!d) { toast(t("light355.empty"), "info"); return; }
    await P.addAdjust(); const s = A.sel1(); if (!s) return;
    A.run("light the whole video", (q) => { const f = C.findClip(q, s.id); if (f?.clip.type !== "media") return; const m = f.clip as MediaClip; m.start = 0; m.dur = C.duration(q) || d; m.name = t("light355.layer"); m.rig = C.setupRig("threePoint"); });
    ui.set({ rail: "light" as never, panelOpen: true }); toast(t("light355.layerAdded"), "ok");
  };
  if (!c) return (<div className="light355" data-testid="light-panel">
    <p className="hint">{t("light355.intro")}</p>
    <div className="empty"><Icon name="lamp" size={20} /><p>{t("light355.pick")}</p></div>
    <Btn icon="lamp" primary onClick={() => void wholeVideo()} testid="light-whole">{t("light355.whole")}</Btn>
    <p className="hint">{t("light355.wholeHint")}</p>
  </div>);
  const rig = c.rig || C.rig0(); const cur = rig.lights.find((l) => l.id === sel) || rig.lights[0] || null;
  const setL = (fn: (l: StudioLight) => void, label = "light") => cur && edit(c.id, label, (r) => { const q = r.lights.find((z) => z.id === cur.id); if (q) fn(q); });
  const liveL = (fn: (l: StudioLight) => void) => cur && live.set(c.id, (r) => { const q = r.lights.find((z) => z.id === cur.id); if (q) fn(q); });
  const add = (ty: LightType) => { if (rig.lights.length >= C.MAX_LIGHTS) { toast(t("light355.max", { n: C.MAX_LIGHTS }), "info"); return; } const l = C.newLight(ty); edit(c.id, "add light", (r) => { r.lights.push(l); r.on = true; r.setup = null; }); setSel(l.id); setTab("lights"); };
  const used = C.rigUsed(c.rig);
  return (
    <div className="light355" data-testid="light-panel">
      <div className="lshead">
        <b dir="auto">{c.adjust ? t("light355.forAll") : t("light355.forClip", { name: c.name || p.assets[c.asset]?.name || "" })}</b>
        <label className="lsonoff"><input type="checkbox" checked={rig.on && used} disabled={!rig.lights.length && Math.abs(rig.ambient - 1) < 1e-3} onChange={(e) => edit(c.id, "lights on", (r) => { r.on = e.target.checked; })} data-testid="light-on" />{t("light355.on")}</label>
      </div>
      <div className="lsstick"><Stage c={c} sel={cur?.id || null} setSel={(id) => { setSel(id); setTab("lights"); }} /></div>
      <Slider label={t("light355.ambient")} value={rig.ambient} min={0.05} max={1.2} fmt={(v) => Math.round(v * 100) + "%"} onChange={(v) => live.set(c.id, (r) => { r.ambient = v; r.on = true; })} onCommit={live.end} testid="light-ambient" />
      <Slider label={t("light355.haze")} value={rig.haze || 0} min={0} max={1} fmt={(v) => Math.round(v * 100) + "%"} onChange={(v) => live.set(c.id, (r) => { r.haze = v; })} onCommit={live.end} testid="light-haze" />
      <div className="subtabs" role="tablist">{(["setups", "lights"] as const).map((x) => <button key={x} role="tab" type="button" aria-selected={tab === x} onClick={() => setTab(x)} data-testid={"light-tab-" + x}>{t("light355." + x)}{x === "lights" && rig.lights.length ? ` · ${rig.lights.length}` : ""}</button>)}</div>
      {tab === "setups" ? (<>
        <div className="lsgrid">{C.LIGHT_SETUPS.map((s) => (
          <button key={s.id} type="button" className="lstile" aria-pressed={rig.setup === s.id} title={L({ en: s.dEn, ar: s.dAr })} data-testid={"light-setup-" + s.id}
            onClick={() => { const r = C.setupRig(s.id)!; A.run("lighting set-up", (q) => { const f = C.findClip(q, c.id); if (f?.clip.type === "media") (f.clip as MediaClip).rig = r; }); setSel(r.lights[0]?.id || null); }}>
            <SetupArt s={s} /><span>{L(s)}</span><small>{L({ en: s.dEn, ar: s.dAr })}</small></button>))}</div>
        <div className="row">
          <Btn icon="copy" onClick={() => { const r = c.rig; if (!r) return; let n = 0; A.run("lights to every clip", (q) => { for (const tr of q.tracks) if (tr.kind === "video") for (const x of tr.clips) if (x.type === "media" && x.id !== c.id && !x.adjust && q.assets[x.asset]?.kind !== "audio") { x.rig = structuredClone(r); n++; } }); toast(t("light355.copied", { n }), "ok"); }} disabled={!used} testid="light-copy-all">{t("light355.copyAll")}</Btn>
          <Btn icon="trash" ghost danger onClick={() => A.run("remove lights", (q) => { const f = C.findClip(q, c.id); if (f?.clip.type === "media") (f.clip as MediaClip).rig = null; })} disabled={!c.rig} testid="light-clear">{t("light355.clear")}</Btn>
        </div>
      </>) : (<>
        <span className="ns-lbl">{t("light355.add")}</span>
        <div className="lstypes">{C.LIGHT_TYPES.map((x) => <button key={x.id} type="button" className="lstype" onClick={() => add(x.id)} title={L({ en: x.dEn, ar: x.dAr })} data-testid={"light-add-" + x.id}><TypeIcon t={x.id} /><span>{L(x)}</span></button>)}</div>
        {rig.lights.length > 0 && <ul className="lslist">{rig.lights.map((l, i) => (
          <li key={l.id} aria-current={cur?.id === l.id}>
            <button type="button" className="lsrow" onClick={() => setSel(l.id)} data-testid={"light-row-" + i}><i style={{ background: l.type === "flag" ? "#111" : C.lightColor(l) }}>{i + 1}</i><TypeIcon t={l.type} /><span>{t("light355.t." + l.type)}</span></button>
            <Btn icon={l.on ? "eye" : "eyeoff"} ghost label={t("light355.toggle")} onClick={() => edit(c.id, "light on/off", (r) => { const q = r.lights.find((z) => z.id === l.id); if (q) q.on = !q.on; })} />
            <Btn icon="copy" ghost label={t("act.duplicate")} onClick={() => { if (rig.lights.length >= C.MAX_LIGHTS) return; const n = { ...structuredClone(l), id: C.uid("lt"), x: Math.min(0.95, l.x + 0.08) }; edit(c.id, "duplicate light", (r) => { r.lights.push(n); }); setSel(n.id); }} />
            <Btn icon="trash" ghost danger label={t("act.delete")} onClick={() => edit(c.id, "delete light", (r) => { r.lights = r.lights.filter((z) => z.id !== l.id); })} testid={"light-del-" + i} />
          </li>))}</ul>}
        {cur && <div className="lsedit" data-testid="light-edit">
          <span className="ns-lbl">{t("light355.gel")}</span>
          <div className="lsgels">{C.GELS.map((g) => <button key={g.id} type="button" className="lsgel" aria-pressed={!cur.kelvin && cur.color.toLowerCase() === g.hex} style={{ background: g.hex }} title={L(g)} aria-label={L(g)} onClick={() => setL((l) => { l.color = g.hex; l.kelvin = null; }, "gel")} data-testid={"light-gel-" + g.id} />)}
            <label className="lsgel own" title={t("light355.own")}><input type="color" value={cur.kelvin ? C.kelvinHex(cur.kelvin) : cur.color} onChange={(e) => liveL((l) => { l.color = e.target.value; l.kelvin = null; })} onBlur={live.end} aria-label={t("light355.own")} /></label></div>
          <label className="row lskel"><input type="checkbox" checked={!!cur.kelvin} onChange={(e) => setL((l) => { l.kelvin = e.target.checked ? 5600 : null; }, "temperature")} data-testid="light-kelvin-on" />{t("light355.kelvin")}</label>
          {!!cur.kelvin && <Slider label={t("light355.kelvin")} value={cur.kelvin} min={1800} max={10000} step={100} fmt={(v) => Math.round(v) + "K"} onChange={(v) => liveL((l) => { l.kelvin = v; })} onCommit={live.end} testid="light-kelvin" />}
          <Slider label={t("light355.intensity")} value={cur.intensity} min={0} max={3} fmt={(v) => Math.round(v * 100) + "%"} onChange={(v) => liveL((l) => { l.intensity = v; })} onCommit={live.end} testid="light-intensity" />
          <Slider label={t("light355.size")} value={cur.size} min={0.05} max={1.6} fmt={(v) => Math.round(v * 100) + "%"} onChange={(v) => liveL((l) => { l.size = v; })} onCommit={live.end} testid="light-size" />
          <Slider label={t("light355.soft")} value={cur.soft} min={0} max={1} fmt={(v) => Math.round(v * 100) + "%"} onChange={(v) => liveL((l) => { l.soft = v; })} onCommit={live.end} testid="light-soft" />
          {ANGLED.has(cur.type) && <Slider label={t("light355.angle")} value={cur.angle} min={0} max={359} step={1} fmt={(v) => Math.round(v) + "°"} onChange={(v) => liveL((l) => { l.angle = v; })} onCommit={live.end} testid="light-angle-s" />}
          <span className="ns-lbl">{t("light355.anim")}</span>
          <div className="chips277">{ANIMS.map((x) => <button key={x} type="button" className="chip277" aria-pressed={(cur.anim || "none") === x} onClick={() => setL((l) => { l.anim = x; }, "light motion")} data-testid={"light-anim-" + x}>{t("light355.a." + x)}</button>)}</div>
          {(cur.anim || "none") !== "none" && <Slider label={t("light355.speed")} value={Math.abs(cur.speed ?? 1)} min={0.2} max={3} fmt={(v) => v.toFixed(1) + "×"} onChange={(v) => liveL((l) => { l.speed = (l.speed ?? 1) < 0 ? -v : v; })} onCommit={live.end} testid="light-speed" />}
          <span className="ns-lbl">{t("light355.kind")}</span>
          <div className="chips277">{C.LIGHT_TYPES.map((x) => <button key={x.id} type="button" className="chip277" aria-pressed={cur.type === x.id} onClick={() => setL((l) => { l.type = x.id; }, "light kind")}>{L(x)}</button>)}</div>
        </div>}
      </>)}
      <p className="hint">{c.adjust ? t("light355.layerHint") : t("light355.clipHint")}</p>
      {!c.adjust && <button type="button" className="linkbtn" onClick={() => void wholeVideo()} data-testid="light-whole">{t("light355.whole")}</button>}
    </div>
  );
}
