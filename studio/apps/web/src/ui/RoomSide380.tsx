// (v380) The start side of the simple editor: the video comes in, the tools as cards, and a tool's own panel — its example, what it can
// become (each choice shown on your own picture or as a moving example), the seconds, the versions made, and one button with its price.
import { useTranslation } from "react-i18next";
import { useEffect, useRef, useState } from "react";
import { Btn, Icon, Slider } from "@nooi/ui";
import * as C from "@nooi/editor-core";
import type { Edit380, Free380, MediaClip } from "@nooi/editor-core";
import { editor, playerRef, toast, ui, useProject, useUI } from "../state";
import type { Rail } from "../state";
import { api } from "../api";
import { at } from "../site";
import * as R from "../room380";
import { rs } from "../room380";
import type { Pic380 } from "../room380";
import { TOOLS380, toolOf } from "../tools380";
import type { Choice380 } from "../tools380";
import { setBrush, time380, useBrush, useRS } from "./Room380";
import { Panel } from "./Panels";
import { Inspector } from "./Inspector";

export function UploadZone({ big, pill }: { big?: boolean; pill?: boolean }) {
  const { t } = useTranslation(); const ref = useRef<HTMLInputElement>(null); const [over, setOver] = useState(false); const busy = useRS((s) => s.busy); const inp = <input ref={ref} type="file" accept="video/*,.mov,.mkv,.m4v,.webm" multiple hidden onChange={(e) => { const f = [...(e.target.files || [])]; e.target.value = ""; void R.upload380(f); }} data-testid={pill ? "up-pill-in" : big ? "up-big-in" : "up-in"} />;
  if (pill) return <><Btn icon="upload" primary onClick={() => ref.current?.click()} disabled={!!busy} testid="up-pill">{t("r380.yours")}</Btn>{inp}</>;
  return <button type="button" className={"r380up" + (over ? " over" : "") + (big ? " big" : "")} disabled={busy === "upload" || busy === "cutting"} onClick={() => ref.current?.click()} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); e.stopPropagation(); setOver(false); void R.upload380([...e.dataTransfer.files]); }} data-testid={big ? "up-big" : "up"}>
    <i><Icon name="upload" size={20} /></i><b>{t("r380.upload")}</b><small>{t("r380.uploadD")}</small>{inp}</button>;
}
/** a still from nooi's example clips that plays while it is pointed at (or all the time) */
export function ExThumb({ ex, play }: { ex?: [string, string]; play?: boolean }) {
  const sheets = useRS((s) => s.ex); const [on, setOn] = useState(false); const [ok, setOk] = useState(false); const s = ex && sheets?.[ex[0]], i = s?.keys?.indexOf(ex![1]) ?? -1, url = R.exUrl(ex); const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const bg = s?.poster && i >= 0 && s.cols && s.rows ? { backgroundImage: `url(${at(s.poster)})`, backgroundSize: `${s.cols * 100}% ${s.rows * 100}%`, backgroundPosition: `${s.cols > 1 ? ((i % s.cols) / (s.cols - 1)) * 100 : 0}% ${s.rows > 1 ? (Math.floor(i / s.cols) / (s.rows - 1)) * 100 : 0}%` } : undefined;
  return <span className={"r380ext" + (bg || url ? "" : " none")} style={bg} onPointerEnter={() => setOn(true)} onPointerLeave={() => { setOn(false); setOk(false); }}>{url && !still && (play || on) && <video src={at(url)} muted loop autoPlay playsInline preload="auto" className={ok ? "in" : ""} onPlaying={() => setOk(true)} />}</span>;
}
// a free choice drawn on the person's own picture: its lights as glows, its colours as a filter, its move as a small animation
function look380(f: Free380): { cls: string; img: React.CSSProperties; over: React.CSSProperties } {
  const img: React.CSSProperties = {}, over: React.CSSProperties = {}; let cls = "";
  if (f.rig) { const g = f.rig.lights.filter((l) => l.on && l.type !== "flag").map((l) => { const [r, gg, b] = C.hexRgb(C.lightColor(l)).map((v) => Math.round(v * 255)), k = Math.min(0.6, 0.12 + l.intensity * 0.28), s = Math.round(30 + l.size * 60); return `radial-gradient(${s}% ${s}% at ${Math.round(l.x * 100)}% ${Math.round(l.y * 100)}%, rgba(${r},${gg},${b},${k.toFixed(2)}), transparent)`; }); img.filter = `brightness(${(0.25 + f.rig.ambient * 0.62).toFixed(2)})`; over.backgroundImage = g.join(","); over.mixBlendMode = "screen"; }
  if (f.color) { const c = f.color as Record<string, number>, w = c.temperature || 0; img.filter = `brightness(${1 + (c.exposure || 0) * 0.6}) contrast(${1 + (c.contrast || 0) * 0.7}) saturate(${Math.max(0, 1 + (c.saturation || 0) + (c.vibrance || 0) * 0.4)}) sepia(${Math.max(0, w) * 0.6})`; if (w < 0) { over.background = `rgba(40,110,255,${(-w * 0.45).toFixed(2)})`; over.mixBlendMode = "soft-light"; } if ((c.shadows || 0) > 0) { over.background = `rgba(255,255,255,${(c.shadows * 0.25).toFixed(2)})`; } }
  if (f.move) cls = "mv-" + f.move; if (f.zoom) img.transform = `scale(${f.zoom.scale})`; return { cls, img, over };
}
function Tile({ c, on, onClick, thumb, badge }: { c: Choice380; on: boolean; onClick: () => void; thumb?: string; badge?: string }) {
  const { i18n } = useTranslation(); const n = i18n.language === "ar" ? c.ar : c.en; const l = c.free && look380(c.free), pic = thumb || "";
  return <button type="button" role="radio" aria-checked={on} className="r380tile" onClick={onClick} data-testid={"ch-" + c.id}>{l && pic ? <span className="mine"><i className={l.cls} style={{ backgroundImage: `url(${pic})`, ...l.img }} /><i style={l.over} /></span> : c.ex ? <ExThumb ex={c.ex} /> : <span className="r380ext none">{badge && <Icon name={badge} size={24} />}</span>}<span className="n">{n}</span>{on && <em aria-hidden="true"><Icon name="check" size={14} /></em>}</button>;
}

const MORE: { id: string; icon: string; rail: Rail; sub?: string }[] = [
  { id: "captions", icon: "captions", rail: "titles", sub: "captions" }, { id: "silence", icon: "cut", rail: "auto" }, { id: "music", icon: "audio", rail: "audio", sub: "audio" }, { id: "sounds", icon: "volume", rail: "audio", sub: "sfx" }, { id: "titles", icon: "text", rail: "titles", sub: "text" }, { id: "motion", icon: "shorts", rail: "titles", sub: "mgfx" },
  { id: "transitions", icon: "transitions", rail: "transitions" }, { id: "effects", icon: "effects", rail: "effects" }, { id: "stickers", icon: "sticker", rail: "stickers" }, { id: "stock", icon: "stock", rail: "stock", sub: "library378" }, { id: "templates", icon: "template", rail: "templates" }, { id: "files", icon: "media", rail: "media" } ];
export const openMore = (id: string) => { const m = MORE.find((x) => x.id === id); if (!m) return; if (R.editOf(rs.get().sel)) R.leaveEdit(); if (["transitions", "effects"].includes(m.id) && !editor.selection.length) { const c = R.cutAt(playerRef.current?.clock.t ?? 0); if (c) editor.select([c.id]); } ui.set((s) => ({ rail: m.rail, panelOpen: true, sub: m.sub ? { ...s.sub, [m.rail]: m.sub } : s.sub })); rs.set({ panel: id, tab: "edit" }); };

function Home() {
  const { t, i18n } = useTranslation(); const ar = i18n.language === "ar"; const p = useProject(); const has = C.cuts380(p).length > 0; const cut = useRS((s) => s.cut);
  return (<div className="r380home">
    {cut ? <CutCard id={cut} /> : <div className="r380hero"><h2><svg viewBox="120 576 1760 848" aria-hidden="true"><path d="M205 1367V861A200.5 200.5 0 0 1 606 861V1138A199 199 0 0 0 1004 1138V1056A197.5 197.5 0 0 1 1399 1056V1114A198.5 198.5 0 0 0 1796 1114V889" fill="none" stroke="currentColor" strokeWidth="153" /></svg>{t("r380.title")}</h2><UploadZone /><button type="button" className="ask" onClick={() => ui.set({ mate: true })} data-testid="r380-ask"><Icon name="sparkle" size={14} />{t("r380.ask")}</button></div>}
    <h3 className="r380h">{t(cut ? "r380.changeCut" : "r380.change")}</h3>
    <div className="r380grid">{TOOLS380.map((d) => <button key={d.id} type="button" disabled={!has} onClick={() => R.addTool(d.id)} title={ar ? d.dAr : d.dEn} data-testid={"tool380-" + d.id}><span className="t"><Icon name={d.icon} size={18} />{d.modes.includes("free") && <small>{t("r380.free")}</small>}</span><b>{ar ? d.ar : d.en}</b></button>)}</div>
    <h3 className="r380h">{t("r380.more")}</h3>
    <div className="r380more">{MORE.map((m) => <button key={m.id} type="button" onClick={() => openMore(m.id)} data-testid={"more-" + m.id}><Icon name={m.icon} size={16} /><span>{t("r380.m." + m.id)}</span></button>)}</div>
  </div>);
}
function CutCard({ id }: { id: string }) {
  const { t } = useTranslation(); const p = useProject(); const sp = C.spineOf(p), i = sp ? sp.clips.findIndex((c) => c.id === id) : -1, c = sp?.clips[i]; if (!c || c.type !== "media") return null; const set = (label: string, f: (m: MediaClip) => void) => R.run380(label, (q) => { const x = C.findClip(q, id)?.clip; if (x?.type === "media") f(x); });
  return (<section className="r380cut" data-testid="r380-cutcard"><header><Icon name="film" size={16} /><h2>{t("r380.cutN", { n: i + 1 })}</h2><small dir="ltr">{time380(c.dur, true)}</small><span className="sp" /><Btn icon="close" ghost label={t("insp.close")} onClick={() => R.pickCut(null)} testid="cut-close" /></header>
    <div className="ns-seg" role="radiogroup" aria-label={t("r380.speed")}>{[0.5, 1, 1.5, 2].map((v) => <button key={v} type="button" role="radio" aria-checked={Math.abs(c.speed - v) < 0.01} aria-pressed={Math.abs(c.speed - v) < 0.01} onClick={() => R.run380("speed", (q) => C.setSpeed(q, id, v))} data-testid={"cut-sp-" + v}>{v}×</button>)}</div>
    <div className="row"><Btn icon={c.muted ? "mute" : "volume"} pressed={c.muted} onClick={() => set("mute", (m) => { m.muted = !m.muted; })} testid="cut-mute">{t(c.muted ? "r380.unmute" : "r380.muteCut")}</Btn><Btn icon="settings" onClick={() => rs.set({ panel: "clip" })} testid="cut-all">{t("r380.allSettings")}</Btn><Btn icon="trash" label={t("r380.removeCut")} kbd="Del" onClick={() => R.removeCut(id)} testid="cut-del" /></div></section>);
}

function Pics({ e }: { e: Edit380 }) {
  const { t } = useTranslation(); const d = toolOf(e.tool), pics = (e.opt.pics as Pic380[]) || [], ref = useRef<HTMLInputElement>(null); const [busy, setBusy] = useState(false); const who = e.tool === "person";
  const add = async (l: File[]) => { if (!api.me.signedIn) { toast(t("ai.signIn"), "info"); return; } setBusy(true); try { const got: Pic380[] = []; for (const f of l.filter((x) => x.type.startsWith("image/")).slice(0, d.pics! - pics.length)) got.push({ ...(await R.addPic(f)), kind: who ? "person" : undefined }); const now = R.editOf(e.id); if (now && got.length) R.setOpt(e.id, { pics: [...((now.opt.pics as Pic380[]) || []), ...got].slice(0, d.pics) }); } catch (x) { toast(R.msg380(x), "warn"); } finally { setBusy(false); } };
  const edit = (i: number, o: Partial<Pic380> | null) => R.setOpt(e.id, { pics: o ? pics.map((x, k) => (k === i ? { ...x, ...o } : x)) : pics.filter((_, k) => k !== i) });
  return (<div className="r380pics2" onDragOver={(v) => v.preventDefault()} onDrop={(v) => { v.preventDefault(); v.stopPropagation(); void add([...v.dataTransfer.files]); }}>
    {pics.map((x, i) => <div key={x.url} className="p"><img src={x.thumb} alt="" />{who && <select value={x.kind} onChange={(v) => edit(i, { kind: v.target.value })} aria-label={t("r380.picIs")}>{["person", "outfit", "product"].map((k) => <option key={k} value={k}>{t("r380.pic." + k)}</option>)}</select>}<Btn icon="close" ghost label={t("r380.removePic")} onClick={() => edit(i, null)} /></div>)}
    {pics.length < d.pics! && <button type="button" className={"add" + (pics.length ? "" : " wide")} disabled={busy} onClick={() => ref.current?.click()} data-testid="r380-pic"><Icon name={busy ? "sparkle" : "image"} size={18} /><span>{t(busy ? "r380.uploading" : "r380.addPic." + (who ? "person" : e.tool === "place" ? "place" : e.tool === "outfit" ? "outfit" : "thing"))}</span></button>}
    <input ref={ref} type="file" accept="image/*" multiple={d.pics! > 1} hidden onChange={(v) => { const f = [...(v.target.files || [])]; v.target.value = ""; void add(f); }} data-testid="r380-pic-in" />
    {pics.some((x) => x.kind === "person") && <label className="r380chk"><input type="checkbox" checked={!!e.opt.consent} onChange={(v) => R.setOpt(e.id, { consent: v.target.checked })} data-testid="r380-consent" /><span>{t("r380.consent")}</span></label>}
  </div>);
}
/** the words box: it keeps what is typed at once and saves it to the edit when the typing stops */
function Words({ e, hint }: { e: Edit380; hint: string }) {
  const { t } = useTranslation(); const [v, setV] = useState(String(e.opt.words || "")); const tm = useRef(0); const cur = useRef(v); useEffect(() => { const s = String(e.opt.words || ""); if (s !== cur.current) { cur.current = s; setV(s); } }, [e.id, e.opt.words]);
  const save = () => { clearTimeout(tm.current); const n = R.editOf(e.id); if (n && String(n.opt.words || "") !== cur.current) R.setOpt(e.id, { words: cur.current }); };
  useEffect(() => () => save(), [e.id]);
  return <label className="ns-field r380words"><span>{t(e.tool === "brush" ? "r380.brushSay" : toolOf(e.tool).ai?.length ? "r380.orSay" : "r380.say")}</span><textarea dir="auto" rows={3} maxLength={400} value={v} placeholder={hint} onChange={(x) => { cur.current = x.target.value; setV(x.target.value); clearTimeout(tm.current); tm.current = window.setTimeout(save, 500); }} onBlur={save} data-testid="r380-words" /></label>;
}
function Secs({ e }: { e: Edit380 }) {
  const { t } = useTranslation(); const p = useProject(); const r = C.rangeOf(p, e); const [v, setV] = useState<[string, string]>(["", ""]); const key = r ? r.join() : ""; useEffect(() => { if (r) setV([r[0].toFixed(1), r[1].toFixed(1)]); }, [key, e.id]); if (!r) return null; const put = () => { const a = parseFloat(v[0]), b = parseFloat(v[1]); if (isFinite(a) && isFinite(b) && b > a && (Math.abs(a - r[0]) > 0.04 || Math.abs(b - r[1]) > 0.04)) R.setRange(e.id, a, b); else setV([r[0].toFixed(1), r[1].toFixed(1)]); };
  return <div className="r380secs">{[0, 1].map((i) => <label key={i}><span>{t(i ? "r380.end" : "r380.start")}</span><input type="number" inputMode="decimal" min={0} step={0.1} value={v[i]} onChange={(x) => setV((s) => (i ? [s[0], x.target.value] : [x.target.value, s[1]]))} onBlur={put} onKeyDown={(x) => { if (x.key === "Enter") put(); }} data-testid={i ? "r380-to" : "r380-from"} /></label>)}</div>;
}
function Versions({ e }: { e: Edit380 }) {
  const { t } = useTranslation(); const p = useProject(); const runs = useRS((s) => s.runs).filter((r) => r.edit === e.id), making = runs.filter((r) => r.state === "run"); if (!e.vers.length && !runs.length) return null;
  return (<><ul className="r380vers" aria-label={t("r380.versions")}>{making.map((r) => <li key={r.id} className="mk" data-testid="r380-making"><i className="spin292" aria-hidden="true" /><small>{Math.round(r.k * 100)}%</small></li>)}
    {e.vers.slice().reverse().map((v) => { const a = p.assets[v.clip.asset], n = e.vers.indexOf(v) + 1; return <li key={v.id}><button type="button" aria-pressed={e.cur === v.id} onClick={() => R.useVersion(e.id, v.id)} style={a?.thumb ? { backgroundImage: `url(${a.thumb})` } : undefined} aria-label={t("r380.version", { n })} data-testid={"ver-" + n}><b>{v.free ? t("r380.free") : n}</b></button></li>; })}</ul>
    {runs.filter((r) => r.state === "bad").map((r) => <p key={r.id} className="hint warnline" role="alert" data-testid="r380-bad"><span dir="auto">{r.why}</span> <button type="button" className="linkbtn" onClick={() => R.clearRun(r.id)}>{t("ag378.hide")}</button></p>)}</>);
}
function Price({ e }: { e: Edit380 }) {
  const { t } = useTranslation(); const [me, setMe] = useState(api.me); useEffect(() => api.on(() => setMe({ ...api.me })), []); const [q, setQ] = useState<{ total: number; ready: boolean; short: boolean } | null>(null); const [why, setWhy] = useState(""); const miss = R.missing380(e), busy = useRS((s) => s.busy) === e.id; const n = Number(e.opt.n) || 1, whole = e.tool === "upscale" || e.tool === "fps";
  const key = [e.id, e.s, e.e, e.opt.pick, e.opt.real !== false, n, miss].join("|");
  useEffect(() => { setQ(null); setWhy(""); if (miss || !api.online || !me.signedIn) return; let live = true; const tm = setTimeout(() => { R.price380(e).then((r) => { if (!live) return; setQ(r); setWhy(r.short ? t("ae.short") : !r.ready ? t("ae.notReady") : ""); }).catch((x) => live && setWhy(R.msg380(x))); }, 500); return () => { live = false; clearTimeout(tm); }; }, [key, me.signedIn]);
  const go = async () => { if (R.isDemo() && whole) { toast(t("r380.demoWhole"), "info"); return; } setWhy(""); try { await R.make380(e.id); toast(t("r380.started", { count: n }), "ok"); } catch (x) { setWhy(R.msg380(x)); } };
  return (<footer className="r380foot">{!whole && <label className="r380n"><span>{t("r380.versionsN")}</span><select value={n} onChange={(x) => R.setOpt(e.id, { n: +x.target.value })} data-testid="r380-n">{[1, 2, 3, 4].map((x) => <option key={x} value={x}>{x}</option>)}</select></label>}
    {why && <p className="hint warnline" role="alert" data-testid="r380-why">{why}</p>}
    {!api.online ? <p className="hint">{t("ai.offline")}</p> : !me.signedIn ? <a className="ns-btn primary r380go" href={at("/?signin=1")} data-testid="r380-signin">{t("r380.signIn")}</a>
      : <button type="button" className="ns-btn primary r380go" disabled={!!miss || busy || !q || !q.ready || q.short} onClick={() => void go()} data-testid="r380-go"><Icon name="sparkle" size={16} /><span>{miss ? t("r380.miss." + miss) : busy ? t("ae.sending") : !q ? t("ag378.price") : t(e.vers.some((v) => !v.free) ? "r380.again" : "r380.make")}</span>{!miss && q && q.total > 0 && <b data-testid="r380-price">{q.total}</b>}</button>}</footer>);
}
function EditPanel({ e }: { e: Edit380 }) {
  const { t, i18n } = useTranslation(); const ar = i18n.language === "ar"; const p = useProject(); const d = toolOf(e.tool), mode = (e.opt.mode as "free" | "ai") || d.modes[0], r = C.rangeOf(p, e), thumb = p.assets[e.asset]?.thumb; const size = useBrush((s) => s.size), erase = useBrush((s) => s.erase); const list = mode === "free" ? d.free : d.ai; const whole = e.tool === "upscale" || e.tool === "fps"; const act = mode === "free" ? e.opt.free : e.opt.words && !["angle", "upscale", "fps"].includes(e.tool) ? null : e.opt.pick;
  const ex = (list?.find((c) => c.id === act)?.ex) || d.ex; const chips = !!list?.length && mode === "ai" && list.filter((c) => c.ex).length < list.length / 2;   // (mostly without a moving example: words, not empty tiles)
  return (<div className="r380ed" data-testid="r380-panel"><div className="scroll">
    <header className="r380banner"><ExThumb ex={ex} play /><button type="button" className="back" onClick={R.leaveEdit} data-testid="r380-back"><Icon name="chevron" size={14} />{t("r380.allTools")}</button><h2>{ar ? d.ar : d.en}</h2><p>{ar ? d.dAr : d.dEn}</p></header>
    <section className={"r380card" + (e.vers.some((v) => !v.free) || e.dirty ? " vs" : "")}><div className="hd"><Icon name={d.icon} size={16} /><b>{t("r380.part")}</b><small dir="ltr">{r ? (r[1] - r[0]).toFixed(1) + "s" : ""}</small><span className="sp" /><Btn icon={e.hidden ? "eyeoff" : "eye"} ghost label={t(e.hidden ? "r380.show" : "r380.hide")} pressed={!!e.hidden} onClick={() => R.hideEdit(e.id)} disabled={!e.cur} testid="r380-hide" /><Btn icon="trash" ghost label={t("r380.remove")} kbd="Del" onClick={() => R.removeEdit(e.id)} testid="r380-remove" /></div><Secs e={e} /><Versions e={e} />{e.dirty && e.cur && <p className="hint">{t("r380.dirty")}</p>}</section>
    {d.modes.length > 1 && <div className="ns-seg r380mode" role="radiogroup" aria-label={t("r380.howMade")}>{d.modes.map((m) => <button key={m} type="button" role="radio" aria-checked={mode === m} aria-pressed={mode === m} onClick={() => R.setOpt(e.id, { mode: m })} data-testid={"mode-" + m}>{t("r380.mode." + m)}</button>)}</div>}
    {d.modes.length > 1 && <p className="hint r380modeD">{t(`r380.modeD.${e.tool}.${mode}`)}</p>}
    {e.tool === "brush" && <div className="r380brushbar"><p className="hint">{t("r380.brushHow")}</p><div className="ns-seg" role="radiogroup" aria-label={t("r380.brushTool")}>{[false, true].map((x) => <button key={String(x)} type="button" role="radio" aria-checked={erase === x} aria-pressed={erase === x} onClick={() => setBrush({ erase: x })} data-testid={x ? "br-erase" : "br-paint"}>{t(x ? "r380.eraser" : "r380.brush")}</button>)}</div><Slider label={t("r380.brushSize")} min={2} max={25} step={1} value={size} unit="%" onChange={(v) => setBrush({ size: v })} testid="br-size" /><Btn onClick={() => R.setOpt(e.id, { dots: [], area: null })} disabled={!e.opt.area} testid="br-reset">{t("r380.reset")}</Btn></div>}
    {mode === "ai" && !!d.pics && <Pics e={e} />}
    {list && list.length > 0 && (chips ? <div className="r380chips" role="radiogroup" aria-label={t("r380.choices")}>{list.map((c) => <button key={c.id} type="button" role="radio" aria-checked={act === c.id} className={"chip" + (act === c.id ? " on" : "")} aria-pressed={act === c.id} onClick={() => R.setOpt(e.id, { pick: act === c.id && !whole ? null : c.id, words: "" })} data-testid={"ch-" + c.id}>{ar ? c.ar : c.en}</button>)}</div>
      : <div className="r380tiles" role="radiogroup" aria-label={t("r380.choices")}>{list.map((c) => <Tile key={c.id} c={c} thumb={thumb} on={act === c.id} badge={d.icon} onClick={() => (mode === "free" ? R.setFree(e.id, c.id) : R.setOpt(e.id, e.tool === "angle" ? { pick: c.id } : { pick: c.id, words: "" }))} />)}</div>)}
    {mode === "free" && d.amount && <Slider label={t("r380.amount")} min={5} max={50} step={1} value={Math.round((Number(e.opt.amount) || 0.18) * 100)} unit="%" onStart={() => editor.begin("amount")} onChange={(v) => R.liveOpt(e.id, { amount: v / 100 })} onCommit={R.commit380} testid="r380-amount" />}
    {mode === "ai" && d.words && <Words key={e.id} e={e} hint={t("r380.hint." + e.tool)} />}
    {mode === "ai" && !whole && <div className="r380who"><span className="ns-lbl">{t("r380.who")}</span><div className="ns-seg" role="radiogroup" aria-label={t("r380.who")}>{[true, false].map((x) => <button key={String(x)} type="button" role="radio" aria-checked={(e.opt.real !== false) === x} aria-pressed={(e.opt.real !== false) === x} onClick={() => R.setOpt(e.id, { real: x })} data-testid={x ? "who-real" : "who-made"}>{t(x ? "ag378.real" : "ag378.made")}</button>)}</div><p className="hint">{t(e.opt.real !== false ? "ag378.realD" : "ag378.madeD")}</p></div>}
    {whole && <p className="hint">{t("r380.wholeD")}</p>}
  </div>{mode === "ai" ? <Price e={e} /> : <footer className="r380foot"><p className="hint okline" data-testid="r380-free"><Icon name="check" size={14} /> {t("r380.freeDone")}</p></footer>}</div>);
}
export function Side380({ phone }: { phone?: boolean }) {
  const { t } = useTranslation(); const p = useProject(); const sel = useRS((s) => s.sel), panel = useRS((s) => s.panel); useUI((s) => s.rail); const e = R.editOf(sel, p); const ref = useRef<HTMLElement>(null);
  useEffect(() => { if (phone && (sel || panel)) ref.current?.scrollTo?.({ top: 0 }); }, [sel, panel, phone]);
  const back = () => { rs.set({ panel: null }); editor.select([]); };
  return (<aside className="r380side" ref={ref} aria-label={t("r380.tools")}>
    {panel ? <div className="r380pnl"><header><button type="button" className="back" onClick={back} data-testid="r380-pback"><Icon name="chevron" size={14} />{t("r380.allTools")}</button></header>{panel === "clip" ? <Inspector /> : <Panel />}</div> : e ? <EditPanel key={e.id} e={e} /> : <Home />}
  </aside>);
}
