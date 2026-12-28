// (v380) Stock & AI → Scenes: one recording becomes a film — each part in its own place, clothes, light and camera, the same
// performance and voice (scenes380.ts). A plan first (a ready idea, or your own words), every scene can be changed, the price of all of
// them before anything is made.
import { useTranslation } from "react-i18next";
import { useEffect, useMemo, useState } from "react";
import { Btn, Icon } from "@nooi/ui";
import type { MediaClip } from "@nooi/editor-core";
import { editor, playerRef, toast, ui, useEditorVersion, useUI } from "../state";
import { api } from "../api";
import { at } from "../site";
import { ANGLES, pauses378, resume378, runs378, videoClip378 } from "../angles378";
import { LENSES, LIGHTS, MOVES, OUTFITS, SETS, WORLDS, WNAME, asks380, cuts380, edited380, fill380, nameOf380, plan380, price380, start380 } from "../scenes380";
import type { Pick380, Scene380 } from "../scenes380";
import { captionClips } from "./Captions";
import { compareReel380 } from "../layouts380";
import { urlOf } from "../media/library";
import { Compare } from "./Recast";

export const ASK380: { idea: string } = { idea: "" };   // the agents hand over an idea
const keep = new Map<string, { L: Scene380[]; set: string }>();   // each clip's plan stays while the editor is open
const mmss = (x: number) => `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, "0")}`;
export function PlacePic({ w, size = 24 }: { w: Pick380; size?: number }) { return <span className="pl380" style={{ background: `linear-gradient(160deg, ${w.c![0]}, ${w.c![1]})` }} aria-hidden="true"><svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"><path d={w.d} /></svg></span>; }

export function ScenesPanel() {
  const { t } = useTranslation(); const ar = useUI((s) => s.lang) === "ar"; useEditorVersion(); const c = videoClip378() as MediaClip | null;
  const [me, setMe] = useState(api.me); useEffect(() => { void api.init().then(() => { setMe({ ...api.me }); void resume378(); }); return api.on(() => setMe({ ...api.me })); }, []);
  const [, tick] = useState(0); useEffect(() => { const f = () => tick((n) => n + 1); runs378.ls.add(f); return () => { runs378.ls.delete(f); }; }, []);
  const key = c ? `${c.id}|${c.in}|${c.dur}|${c.speed}` : ""; const [ps, setPs] = useState<{ id: string; p: number[] }>({ id: "", p: [] });
  const [L, setL0] = useState<Scene380[]>([]); const [set, setSet] = useState(""); const [open, setOpen] = useState(0); const [idea, setIdea] = useState(() => { const i = ASK380.idea; ASK380.idea = ""; return i; });
  const [real, setReal] = useState(true); const [q, setQ] = useState<{ total: number; ready: boolean; short: boolean } | null>(null); const [why, setWhy] = useState(""); const [busy, setBusy] = useState(""); const [cmp, setCmp] = useState<{ a: string; b: string } | null>(null);
  const setL = (n: Scene380[], s = set) => { setL0(n); if (key) keep.set(key, { L: n, set: s }); };
  useEffect(() => { const f = () => { if (ASK380.idea) { setIdea(ASK380.idea); ASK380.idea = ""; } }; window.addEventListener("nooi-sc380", f); return () => window.removeEventListener("nooi-sc380", f); }, []);
  useEffect(() => { let live = true; if (c) void pauses378(c).then((p) => live && setPs({ id: key, p })); return () => { live = false; }; }, [key]);
  useEffect(() => { if (!c) return; const k = keep.get(key); if (k) { setL0(k.L); setSet(k.set); return; } const s = SETS[0]; setSet(s.id); setL0(fill380(cuts380(c.dur, ps.id === key ? ps.p : []), s)); setOpen(0); }, [key, ps]);
  const active = L.filter(asks380).length, sk = JSON.stringify(L.map((s) => [asks380(s), s.a, s.b, !!s.pic, s.world, s.outfit, s.lens]));
  useEffect(() => { setQ(null); setWhy(""); if (!c || !active || !api.online || !me.signedIn) return; let live = true;
    const tm = setTimeout(() => { price380(c, L, real).then((r) => { if (!live) return; setQ(r); setWhy(r.short ? t("ae.short") : !r.ready ? t("ag378.notReady") : ""); }).catch((e: { message?: string; errorAr?: string }) => live && setWhy((ar && e.errorAr) || e.message || t("ai.failed"))); }, 600); return () => { live = false; clearTimeout(tm); }; }, [key, sk, real, me.signedIn]);
  const said = useMemo(() => captionClips(editor.project).flatMap((g) => g.clips).sort((a, b) => a.start - b.start).map((x) => x.text).join(" "), [key]);
  if (!c) return <div className="empty" data-testid="sc-empty"><Icon name="film" size={20} /><p>{t("sc380.pick")}</p></div>;
  const strip = editor.project.assets[c.asset]?.strip, dur0 = editor.project.assets[c.asset]?.duration || c.dur;
  const put = (i: number, p: Partial<Scene380>) => setL(L.map((x, k) => (k === i ? { ...x, ...p } : x)));
  const many = (n: number) => { const cs = cuts380(c.dur, ps.p, n), s = SETS.find((x) => x.id === set) || SETS[0]; const f = fill380(cs, s); setL(f.map((x, i) => (L[i] ? { ...L[i], a: x.a, b: x.b } : x))); };
  const write = async () => { setBusy("plan"); const r = await plan380(L.map((s) => [s.a, s.b]), idea.trim(), said); setBusy(""); if (r) { setL(r, "own"); setSet("own"); setOpen(0); } else toast(t("sc380.noPlan"), "info"); };
  const go = async () => { setBusy("make"); try { const n = await start380(c, L, real); toast(t("sc380.started", { n }), "ok"); void api.refresh(); } catch (e) { const er = e as { message?: string; errorAr?: string }; toast((ar && er.errorAr) || er.message || t("ai.failed"), "warn"); } setBusy(""); };
  const pic = async (i: number, f?: File) => { if (!f) return; setBusy("pic"); try { const u = await api.upload(f, f.name); put(i, { pic: { url: u, thumb: URL.createObjectURL(f) } }); } catch { toast(t("rp.upload"), "warn"); } setBusy(""); };
  const made = edited380(), short = !me.free && me.credits != null && q != null && q.total > me.credits;
  const label = (s: Scene380) => (!s.on ? t("sc380.asFilmed") : [nameOf380(WORLDS, s.world, ar) || t("sc380.ownPlace"), nameOf380(ANGLES, s.angle, ar)].filter(Boolean).join(" · "));
  const row = (i: number, f: "outfit" | "light" | "angle" | "lens" | "move", list: { id: string; en: string; ar: string }[], none: string) => <label className="ns-field"><span>{t("sc380." + f)}</span><select className="ns-input" value={L[i][f] || ""} onChange={(e) => put(i, { [f]: e.target.value || undefined })} data-testid={`sc-${f}`}><option value="">{none}</option>{list.map((x) => <option key={x.id} value={x.id}>{ar ? x.ar : x.en}</option>)}</select></label>;
  const s = L[open];
  return (<div className="sc380" data-testid="sc380">
    <p className="hint">{t("sc380.what")}</p>
    <div className="chips" role="group" aria-label={t("sc380.ideas")}>{SETS.map((x) => <button key={x.id} type="button" className="chip" aria-pressed={set === x.id} onClick={() => { setSet(x.id); setL(fill380(L.length ? L.map((y) => [y.a, y.b]) : cuts380(c.dur, ps.p), x), x.id); }} data-testid={"sc-set-" + x.id}>{ar ? x.ar : x.en}</button>)}</div>
    <div className="row sc380i"><input className="ns-input" dir="auto" value={idea} maxLength={400} onChange={(e) => setIdea(e.target.value)} placeholder={t("sc380.ideaPh")} aria-label={t("sc380.idea")} data-testid="sc-idea" /><Btn icon="wand" disabled={!idea.trim() || !!busy || !me.signedIn || !L.length} onClick={() => void write()} testid="sc-plan">{busy === "plan" ? t("auto.working") : t("sc380.plan")}</Btn></div>
    {!L.length ? <p className="hint warnline" data-testid="sc-short">{t("ag378.short")}</p> : <>
      <label className="ns-field"><span>{t("sc380.count")}<b>{L.length}</b></span><input className="ns-range" type="range" min={1} max={Math.max(1, Math.min(12, Math.floor(c.dur / 4)))} value={L.length} onChange={(e) => many(+e.target.value)} data-testid="sc-count" /></label>
      <ol className="scl380">{L.map((x, i) => { const w = WORLDS.find((y) => y.id === x.world); return <li key={i} className={i === open ? "on" : ""}><button type="button" aria-expanded={i === open} onClick={() => { setOpen(i === open ? -1 : i); playerRef.current?.seek(c.start + x.a + 0.05); }} data-testid={"sc-row-" + i}>
        <i className="th" style={strip ? { backgroundImage: `url(${strip})`, backgroundSize: "600% 100%", backgroundPosition: `${(Math.min(5, Math.floor(((c.in + ((x.a + x.b) / 2) * c.speed) / dur0) * 6)) / 5) * 100}% 0` } : undefined} aria-hidden="true" />
        <Icon name="next" size={14} />{x.on && w ? <PlacePic w={w} size={20} /> : <span className="pl380 none" aria-hidden="true"><Icon name={x.on ? "wand" : "film"} size={16} /></span>}
        <span className="nm"><b>{label(x)}</b><small dir="ltr">{mmss(x.a)} – {mmss(x.b)}</small></span></button></li>; })}</ol>
      {s && <section className="box378 sce380" data-testid="sc-edit"><h3 className="ns-h3">{t("sc380.scene", { n: open + 1 })}</h3>
        <label className="chk"><input type="checkbox" checked={!s.on} onChange={(e) => put(open, { on: !e.target.checked })} data-testid="sc-keep" /> {t("sc380.keep")}</label>
        {s.on && <><span className="ns-lbl">{t("sc380.world")}</span>
          <div className="scw380" role="radiogroup" aria-label={t("sc380.world")}>{WORLDS.map((w) => <button key={w.id} type="button" role="radio" aria-checked={s.world === w.id} onClick={() => put(open, { world: s.world === w.id ? "" : w.id })} data-testid={"sc-w-" + w.id}><PlacePic w={w} /><span>{ar ? w.ar : w.en}</span></button>)}</div>
          <div className="scg380">{row(open, "outfit", OUTFITS, t("sc380.same"))}{row(open, "angle", ANGLES, t("sc380.same"))}{row(open, "light", LIGHTS, t("sc380.auto"))}{row(open, "move", MOVES, t("sc380.same"))}{row(open, "lens", LENSES, t("sc380.same"))}</div>
          <label className="ns-field"><span>{t("sc380.note")}</span><input className="ns-input" dir="auto" value={s.note || ""} maxLength={200} onChange={(e) => put(open, { note: e.target.value })} placeholder={t("sc380.notePh")} data-testid="sc-note" /></label>
          <div className="row scp380">{s.pic ? <><img src={s.pic.thumb} alt="" /><span>{t("sc380.picOn")}</span><Btn ghost icon="close" label={t("sc380.picOff")} onClick={() => put(open, { pic: null })} testid="sc-pic-off" /></> : <label className="ns-btn"><Icon name="image" />{busy === "pic" ? t("auto.working") : t("sc380.pic")}<input type="file" accept="image/*" hidden disabled={!me.signedIn} onChange={(e) => { void pic(open, e.target.files?.[0]); e.target.value = ""; }} data-testid="sc-pic" /></label>}
            {L.length > 1 && <Btn icon="copy" onClick={() => { setL(L.map((x) => ({ ...x, outfit: s.outfit, light: s.light, lens: s.lens }))); toast(t("sc380.toAllDone"), "ok"); }} testid="sc-all">{t("sc380.toAll")}</Btn>}</div></>}
      </section>}
      <span className="ns-lbl">{t("ag378.who")}</span>
      <div className="ns-seg" role="radiogroup"><button type="button" role="radio" aria-checked={real} aria-pressed={real} onClick={() => setReal(true)} data-testid="sc-real">{t("ag378.real")}</button><button type="button" role="radio" aria-checked={!real} aria-pressed={!real} onClick={() => setReal(false)} data-testid="sc-made">{t("ag378.made")}</button></div>
      <p className="hint">{t(real ? "ag378.realD" : "ag378.madeD")}</p>
      {why && <p className="hint warnline" role="alert" data-testid="sc-why">{why}</p>}{short && <p className="hint warnline" data-testid="sc-low">{t("sc380.low", { n: me.credits })}</p>}
      {!api.online ? <p className="hint">{t("ai.offline")}</p> : !me.signedIn ? <a className="ns-btn primary" href={at("/?signin=1")}>{t("ai.signInBtn")}</a>
        : <div className="sgo380"><Btn primary icon="ai" disabled={!!busy || !active || !q || !q.ready || q.short || short} onClick={() => void go()} testid="sc-go">{busy === "make" ? t("auto.working") : !active ? t("sc380.none") : q ? (q.total ? t("sc380.go", { count: active, n: q.total }) : t("sc380.goFree", { count: active })) : t("ag378.price")}</Btn></div>}
      <p className="hint">{t("sc380.first")}</p></>}
    {runs378.list.some((x) => x.world) && <ul className="agr378" aria-live="polite">{runs378.list.filter((x) => x.world).map((r) => <li key={r.id} className={r.state} data-testid="sc-run"><b>{WNAME(r.world!, ar)}</b>{r.state === "bad" ? <><span dir="auto">{r.why}</span><button type="button" className="linkbtn" onClick={() => { runs378.list = runs378.list.filter((x) => x !== r); tick((n) => n + 1); }}>{t("ag378.hide")}</button></> : <><span className="bar"><i style={{ width: Math.round(r.k * 100) + "%" }} /></span><small>{t(r.stage === "wait" ? "sc380.waits" : "ag378.making")}</small></>}</li>)}</ul>}
    {made.length > 0 && <section className="box378" data-testid="sc-done"><h3 className="ns-h3">{t("sc380.doneT", { n: made.length })}</h3>
      <div className="row"><Btn icon="layout" onClick={async () => { const m = made.find((x) => x.c.id === editor.selection[0]) || made[0], [a, b] = await Promise.all([urlOf(editor.project.assets[m.orig]), urlOf(editor.project.assets[m.c.asset])]); if (a && b) setCmp({ a, b }); }} testid="sc-cmp">{t("rc.compare")}</Btn><Btn icon="template" onClick={() => void compareReel380()} testid="sc-reel">{t("lay380.reel")}</Btn></div></section>}
    {cmp && <Compare a={cmp.a} b={cmp.b} onClose={() => setCmp(null)} />}
    <button type="button" className="linkbtn" onClick={() => ui.set((u) => ({ sub: { ...u.sub, stock: "angles378" } }))}>{t("sc380.only")}</button>
  </div>);
}
