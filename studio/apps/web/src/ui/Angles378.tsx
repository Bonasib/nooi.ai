// (v378) Stock & AI → Angles: one take → a scene with several cameras (angles378.ts).
import { useTranslation } from "react-i18next";
import { useEffect, useMemo, useState } from "react";
import { Btn, Icon } from "@nooi/ui";
import type { MediaClip } from "@nooi/editor-core";
import { toast, useEditorVersion, useUI, playerRef } from "../state";
import { api } from "../api";
import { at } from "../site";
import { PICK378 } from "../mate";
import { ANGLES, closeUps378, pauses378, priceAngles378, resume378, runs378, spread378, startAngles378, videoClip378 } from "../angles378";

const P_MAX = 6;
export function AnglesPanel() {
  const { t } = useTranslation(); const ar = useUI((s) => s.lang) === "ar"; useEditorVersion(); const c = videoClip378() as MediaClip | null;
  const [me, setMe] = useState(api.me); useEffect(() => { void api.init().then(() => { setMe({ ...api.me }); void resume378(); }); return api.on(() => setMe({ ...api.me })); }, []);
  const [, tick] = useState(0); useEffect(() => { const f = () => tick((n) => n + 1); runs378.ls.add(f); return () => { runs378.ls.delete(f); }; }, []);
  const [pick, setPick] = useState<string[]>(["close", "profile"]); const [note, setNote] = useState(""); const [real, setReal] = useState(true); const [ps, setPs] = useState<{ id: string; p: number[] }>({ id: "", p: [] });
  const [q, setQ] = useState<{ total: number; ready: boolean; short: boolean } | null>(null); const [why, setWhy] = useState(""); const [busy, setBusy] = useState("");
  useEffect(() => { const f = () => { if (PICK378.ids.length) { setPick(PICK378.ids.slice(0, P_MAX)); PICK378.ids = []; } }; f(); window.addEventListener("nooi-ang378", f); return () => window.removeEventListener("nooi-ang378", f); }, []);
  const key = c ? `${c.id}|${c.asset}|${c.in}|${c.dur}|${c.speed}` : "";
  useEffect(() => { let live = true; if (c) void pauses378(c).then((p) => live && setPs({ id: key, p })); return () => { live = false; }; }, [key]);
  const segs = useMemo(() => (c ? spread378(c.dur, pick, ps.id === key ? ps.p : []) : []), [key, pick.join(), ps]);
  const sk = segs.map((s) => s.angle + s.a + s.b).join();
  useEffect(() => { setQ(null); setWhy(""); if (!c || !segs.length || !api.online || !me.signedIn) return; let live = true; const tm = setTimeout(() => { priceAngles378(c, segs, real).then((r) => { if (!live) return; setQ(r); setWhy(r.short ? t("ae.short") : !r.ready ? t("ag378.notReady") : ""); }).catch((e: { message?: string; errorAr?: string }) => live && setWhy((ar && e.errorAr) || e.message || t("ai.failed"))); }, 500); return () => { live = false; clearTimeout(tm); }; }, [sk, real, me.signedIn]);
  if (!c) return <div className="empty" data-testid="ag-empty"><Icon name="angles" size={20} /><p>{t("ag378.pick")}</p></div>;
  const free = async () => { setBusy("free"); try { const n = await closeUps378(c.id); toast(n > 0 ? t("ag378.freeDone", { n }) : t(n < 0 ? "ag378.moving" : "ag378.tooShort"), n > 0 ? "ok" : "info"); if (n > 0) playerRef.current?.seek(c.start); } catch { toast(t("ai.failed"), "warn"); } finally { setBusy(""); } };
  const go = async () => { setBusy("ai"); try { const n = await startAngles378(c, segs, note, real); toast(t("ag378.started", { n }), "ok"); } catch (e) { const er = e as { message?: string; errorAr?: string }; setWhy((ar && er.errorAr) || er.message || t("ai.failed")); } finally { setBusy(""); } };
  const tog = (id: string) => setPick((x) => (x.includes(id) ? x.filter((y) => y !== id) : x.length < P_MAX ? [...x, id] : x));
  return (<div className="ag378" data-testid="ag378">
    <p className="hint">{t("ag378.what")}</p>
    <section className="box378"><h3 className="ns-h3">{t("ag378.freeT")}</h3><p className="hint">{t("ag378.freeD")}</p>
      <Btn icon="crop" onClick={() => void free()} disabled={!!busy} testid="ag-free">{busy === "free" ? t("auto.working") : t("ag378.freeGo")}</Btn></section>
    <section className="box378"><h3 className="ns-h3">{t("ag378.aiT")}</h3><p className="hint">{t("ag378.aiD")}</p>
      <div className="agt378" role="group" aria-label={t("ag378.aiT")}>{ANGLES.map((a) => { const i = pick.indexOf(a.id); return <button key={a.id} type="button" aria-pressed={i >= 0} disabled={i < 0 && pick.length >= P_MAX} onClick={() => tog(a.id)} data-testid={"ag-" + a.id}><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={a.d} /></svg><span>{ar ? a.ar : a.en}</span>{i >= 0 && <i aria-hidden="true">{i + 1}</i>}</button>; })}</div>
      {segs.length > 0 ? <div className="agl378" dir="ltr" aria-label={t("ag378.plan")} role="img">{segs.map((s) => <i key={s.angle} style={{ left: (s.a / c.dur) * 100 + "%", width: ((s.b - s.a) / c.dur) * 100 + "%" }} title={`${s.a}–${s.b}`}>{pick.indexOf(s.angle) + 1}</i>)}</div> : <p className="hint warnline">{t(pick.length ? "ag378.short" : "ag378.none")}</p>}
      {segs.length > 0 && segs.length < pick.length && <p className="hint warnline">{t("ag378.fewer", { n: segs.length })}</p>}
      <label className="ns-field"><span>{t("ag378.note")}</span><input className="ns-input" dir="auto" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder={t("ag378.noteEx")} data-testid="ag-note" /></label>
      <span className="ns-lbl">{t("ag378.who")}</span>
      <div className="ns-seg" role="radiogroup"><button type="button" role="radio" aria-checked={real} aria-pressed={real} onClick={() => setReal(true)} data-testid="ag-real">{t("ag378.real")}</button><button type="button" role="radio" aria-checked={!real} aria-pressed={!real} onClick={() => setReal(false)} data-testid="ag-made">{t("ag378.made")}</button></div>
      <p className="hint">{t(real ? "ag378.realD" : "ag378.madeD")}</p>
      {why && <p className="hint warnline" role="alert" data-testid="ag-why">{why}</p>}
      {!api.online ? <p className="hint">{t("ai.offline")}</p> : !me.signedIn ? <a className="ns-btn primary" href={at("/?signin=1")}>{t("ai.signInBtn")}</a>
        : <Btn primary icon="ai" disabled={!!busy || !segs.length || !q || !q.ready || q.short} onClick={() => void go()} testid="ag-go">{busy === "ai" ? t("auto.working") : q ? (q.total ? t("ag378.go", { count: segs.length, n: q.total }) : t("ag378.goFree", { count: segs.length })) : t("ag378.price")}</Btn>}
    </section>
    {runs378.list.some((x) => !x.world) && <ul className="agr378" aria-live="polite">{runs378.list.filter((x) => !x.world).map((r) => { const a = ANGLES.find((x) => x.id === r.angle); return <li key={r.id} className={r.state} data-testid="ag-run"><b>{a ? (ar ? a.ar : a.en) : r.angle}</b>{r.state === "bad" ? <><span dir="auto">{r.why}</span><button type="button" className="linkbtn" onClick={() => { runs378.list = runs378.list.filter((x) => x !== r); tick((n) => n + 1); }}>{t("ag378.hide")}</button></> : <><span className="bar"><i style={{ width: Math.round(r.k * 100) + "%" }} /></span><small>{t("ag378.making")}</small></>}</li>; })}</ul>}
    <p className="hint">{t("ag378.keeps")}</p>
  </div>);
}
