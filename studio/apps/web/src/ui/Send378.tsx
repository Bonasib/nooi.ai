// (v378) the two windows opened from Export and the header: Versions (one edit → other shapes and languages) and Client review (a
// link to watch, write notes on the exact moment and approve).
import { useTranslation } from "react-i18next";
import { useEffect, useRef, useState } from "react";
import { Btn, Icon } from "@nooi/ui";
import { aspectOf, duration, findClip, PRESETS } from "@nooi/editor-core";
import type { Aspect, Project } from "@nooi/editor-core";
import { cloudId, editor, playerRef, slimForCloud, toast, ui, useProject, useUI } from "../state";
import { exportProject } from "../engine/export";
import { saveFile } from "../engine/native";
import { api } from "../api";
import { at, NATIVE } from "../site";
import { getJSON, putJSON } from "../media/idb";
import { Modal } from "./Dialogs";
import { LANGS378, SHAPES378, newProject378, shape378, translate378, words378 } from "../versions378";
import { doneNote378, dropLink378, loadReviews378, makeLink378, open378, rev378 } from "../review378";

const msgOf = (e: unknown, ar: boolean, d: string) => { const x = e as { message?: string; errorAr?: string }; return (ar && x.errorAr) || x.message || d; };
const film = (p: Project, k: (n: number) => void, signal: AbortSignal) => { const pr = PRESETS.find((x) => x.aspect === aspectOf(p.width, p.height) && x.format === "mp4") || PRESETS[0]; return exportProject(p, { ...p.export, preset: pr.id, format: "mp4", res: "1080p", fps: p.export.fps > 60 ? 30 : p.export.fps || 30, quality: "high", codec: null, size: null, loud: -14, onProgress: (n) => k(n), signal }); };

export function VersionsDialog() {
  const { t } = useTranslation(); const ar = useUI((s) => s.lang) === "ar"; const p = useProject(); const here = aspectOf(p.width, p.height);
  const [shapes, setShapes] = useState<Aspect[]>([here]); const [langs, setLangs] = useState<string[]>([]); const [run, setRun] = useState<{ i: number; n: number; k: number; name: string } | null>(null); const [out, setOut] = useState<{ name: string; url?: string; blob?: Blob }[]>([]); const [err, setErr] = useState(""); const ab = useRef<AbortController | null>(null); useEffect(() => () => ab.current?.abort(), []);   /* (v393) closed any other way than its button: the film stops being made too */
  const words = words378(p).length, voice = p.tracks.some((x) => x.clips.some((c) => c.type === "media" && !!p.assets[c.asset]?.script)); const ls: (string | null)[] = langs.length ? langs : [null];
  const list = ls.flatMap((lang) => shapes.map((aspect) => ({ lang, aspect }))).filter((v) => v.lang || v.aspect !== here); const nameL = (id: string | null) => { const x = LANGS378.find((y) => y[0] === id); return x ? (ar ? x[2] : x[1]) : ""; };
  const label = (v: { lang: string | null; aspect: Aspect }) => [nameL(v.lang), v.aspect].filter(Boolean).join(" · "); const tog = <T,>(l: T[], x: T) => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x]);
  const go = async (films: boolean) => {
    if (!list.length) return; setErr(""); setOut([]); ab.current = new AbortController(); playerRef.current?.pause(); const base = JSON.parse(JSON.stringify(editor.project)) as Project, tr = new Map<string, Project>(), done: { name: string; url?: string; blob?: Blob }[] = [];
    try { for (let i = 0; i < list.length; i++) { const v = list[i], nm = label(v); setRun({ i, n: list.length, k: 0, name: nm }); if (v.lang && !tr.has(v.lang)) tr.set(v.lang, await translate378(base, v.lang)); if (ab.current.signal.aborted) break;
        const q = newProject378(shape378(v.lang ? tr.get(v.lang)! : base, v.aspect), v, nm);
        if (films) { const r = await film(q, (k) => setRun({ i, n: list.length, k, name: nm }), ab.current.signal); done.push({ name: r.name, url: URL.createObjectURL(r.blob), blob: r.blob }); }
        else { await putJSON("proj_" + q.id, q); const idx = (await getJSON<{ id: string; name: string; updated: number }[]>("projects")) || []; await putJSON("projects", [{ id: q.id, name: q.name, updated: Date.now() }, ...idx].slice(0, 100)); if (api.online && api.me.signedIn) await api.saveProject(cloudId(q.id), q.name, slimForCloud(q)); done.push({ name: q.name }); }
        setOut([...done]); }
      if (done.length) toast(t(films ? "ver378.filmsDone" : "ver378.projDone", { n: done.length }), "ok");
    } catch (e) { if ((e as Error).name !== "AbortError") setErr(msgOf(e, ar, t("ai.failed"))); } finally { setRun(null); } };
  const close = () => { ab.current?.abort(); ui.set({ verOpen: false }); }; const needSign = langs.length > 0 && (!api.online || !api.me.signedIn);
  return (<Modal title={t("ver378.title")} onClose={close} cls="v378m"><div className="v378b" data-testid="versions">
    <p className="hint">{t("ver378.what")}</p>
    <span className="ns-lbl">{t("ver378.shapes")}</span><div className="shp378">{SHAPES378.map((a) => { const [w, h] = a.split(":").map(Number), k = 26 / Math.max(w, h); return <button key={a} type="button" aria-pressed={shapes.includes(a)} onClick={() => setShapes(tog(shapes, a))} data-testid={"ver-" + a}><i style={{ width: w * k, height: h * k }} /><span dir="ltr">{a}</span>{a === here && <small>{t("ver378.now")}</small>}</button>; })}</div>
    <span className="ns-lbl">{t("ver378.langs")}</span><div className="chips277">{LANGS378.map((l) => <button key={l[0]} type="button" className="chip277" aria-pressed={langs.includes(l[0])} disabled={!words} onClick={() => setLangs(tog(langs, l[0]))} data-testid={"ver-l-" + l[0]}>{ar ? l[2] : l[1]}</button>)}</div>
    <p className="hint">{t(!words ? "ver378.noWords" : voice ? "ver378.voice" : "ver378.words", { n: words })}</p>
    {needSign && <p className="hint warnline">{t("ver378.sign")}</p>}
    {run && <div className="aibusy" role="status" data-testid="ver-run"><span>{t("pro.batchRun", { i: run.i + 1, n: run.n, name: run.name })} · {Math.round(run.k * 100)}%</span><i style={{ width: Math.round(run.k * 100) + "%" }} /></div>}
    {err && <p className="err" role="alert">{err}</p>}
    {out.length > 0 && <ul className="batchdone">{out.map((d) => <li key={d.name + (d.url || "")} data-testid="ver-done">{!d.url ? <span dir="auto">{d.name}</span> : NATIVE ? <button type="button" className="linkbtn" onClick={() => void saveFile(d.blob!, d.name)}>{d.name}</button> : <a href={d.url} download={d.name}>{d.name}</a>}</li>)}</ul>}
    <div className="row end wrap378">{run ? <Btn icon="close" onClick={() => ab.current?.abort()}>{t("exp.cancel")}</Btn> : <><Btn icon="folder" disabled={!list.length || needSign} onClick={() => void go(false)} testid="ver-proj">{t("ver378.goProj", { count: list.length })}</Btn><Btn icon="export" primary disabled={!list.length || needSign || duration(p) <= 0} onClick={() => void go(true)} testid="ver-films">{t("ver378.goFilms", { count: list.length })}</Btn></>}</div>
  </div></Modal>);
}

export function ReviewDialog() {
  const { t } = useTranslation(); const ar = useUI((s) => s.lang) === "ar"; const p = useProject(); const [, tick] = useState(0); const [run, setRun] = useState<{ k: number; step: string } | null>(null); const [err, setErr] = useState(""); const [sure, setSure] = useState(""); const ab = useRef<AbortController | null>(null); useEffect(() => () => ab.current?.abort(), []);   /* (v393) closed any other way than its button: the film stops being made too */ const [me, setMe] = useState(api.me);
  useEffect(() => { const f = () => tick((n) => n + 1); rev378.ls.add(f); void api.init().then(() => { setMe({ ...api.me }); void loadReviews378(); }); const tm = setInterval(() => void loadReviews378(), 20000); return () => { rev378.ls.delete(f); clearInterval(tm); }; }, []);
  const close = () => { ab.current?.abort(); ui.set({ revOpen: false }); }; const link = (tk: string) => (at("/review/" + tk).startsWith("http") ? at("/review/" + tk) : location.origin + at("/review/" + tk));
  const copy = async (tk: string) => { const u = link(tk); try { if (NATIVE || !navigator.clipboard) throw 0; await navigator.clipboard.writeText(u); toast(t("rev378.copied"), "ok"); } catch { window.prompt(t("rev378.copyBy"), u); } };
  const share = async (tk: string) => { const u = link(tk); if (navigator.share && matchMedia("(pointer: coarse)").matches) { try { await navigator.share({ title: p.name, url: u }); } catch { /* closed */ } } else await copy(tk); };
  const send = async () => { setErr(""); ab.current = new AbortController(); playerRef.current?.pause(); try { setRun({ k: 0, step: t("rev378.film") }); const r = await film(editor.project, (k) => setRun({ k: k * 0.75, step: t("rev378.film") }), ab.current.signal); const url = await api.upload(r.blob, r.name, (k) => setRun({ k: 0.75 + k * 0.24, step: t("rev378.up") })); const l = await makeLink378(url, p.name || "Video"); toast(t("rev378.ready"), "ok"); void l; } catch (e) { if ((e as Error).name !== "AbortError") setErr(msgOf(e, ar, t("ai.failed"))); } finally { setRun(null); } };
  const goto = (s: number) => { playerRef.current?.pause(); playerRef.current?.seek(Math.min(s, Math.max(0, duration(editor.project) - 0.05))); close(); };
  // the agents get the note with the clip at that moment picked, so "make it faster" means that clip
  const agents = (s: number, text: string) => { goto(s); const vids = editor.project.tracks.filter((x) => x.kind === "video"), c = vids[vids.length - 1]?.clips.find((x) => s >= x.start && s < x.start + x.dur); if (c && findClip(editor.project, c.id)) editor.select([c.id]); ui.set({ mate: true, who: "team", mateQ: text }); };
  const T = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  const links = rev378.links;
  return (<Modal title={t("rev378.title")} onClose={close} cls="v378m"><div className="v378b" data-testid="review">
    <p className="hint">{t("rev378.what")}</p>
    {!api.online ? <p className="hint">{t("ai.offline")}</p> : !me.signedIn ? <a className="ns-btn primary" href={at("/?signin=1")}>{t("ai.signInBtn")}</a>
      : run ? <><div className="aibusy" role="status"><span>{run.step} · {Math.round(run.k * 100)}%</span><i style={{ width: Math.round(run.k * 100) + "%" }} /></div><div className="row end"><Btn icon="close" onClick={() => ab.current?.abort()}>{t("exp.cancel")}</Btn></div></>
        : <Btn primary icon="link" disabled={duration(p) <= 0} onClick={() => void send()} testid="rev-send">{t(links.length ? "rev378.again" : "rev378.send")}</Btn>}
    {err && <p className="err" role="alert">{err}</p>}
    {links.map((l, i) => <section key={l.token} className="lnk378" data-testid="rev-link"><div className="row"><b dir="auto">{l.title}</b>{i === 0 && links.length > 1 && <small className="new">{t("rev378.latest")}</small>}<small>{new Date(l.at).toLocaleDateString(ar ? "ar" : "en", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</small></div>
      <p className={"hint" + (l.approved ? " okline" : "")}>{l.approved ? t("rev378.approved", { name: l.approved.name }) : l.seen ? t("rev378.seen", { n: l.seen }) : t("rev378.notSeen")}</p>
      <div className="row wrap378"><Btn icon="link" onClick={() => void share(l.token)} testid="rev-copy">{t("rev378.copy")}</Btn><a className="ns-btn" href={link(l.token)} target="_blank" rel="noopener">{t("rev378.open")}</a><Btn icon="trash" ghost onClick={() => { if (sure !== l.token) { setSure(l.token); return; } void dropLink378(l.token).catch((e) => setErr(msgOf(e, ar, t("ai.failed")))); }}>{t(sure === l.token ? "rev378.sure" : "rev378.del")}</Btn></div>
      {l.notes.length > 0 && <ul className="nts378">{[...l.notes].sort((a, b) => a.t - b.t).map((n) => <li key={n.id} className={n.done ? "done" : ""} data-testid="rev-note"><button type="button" className="at378" dir="ltr" onClick={() => goto(n.t)} aria-label={t("rev378.goto", { t: T(n.t) })}>{T(n.t)}</button><div><p dir="auto">{n.text}</p><small dir="auto">{n.name}</small>
        <div className="row wrap378">{!n.done && <button type="button" className="chip" onClick={() => agents(n.t, n.text)} data-testid="rev-agents"><Icon name="sparkle" size={14} />{t("rev378.agents")}</button>}<button type="button" className="chip" aria-pressed={n.done} onClick={() => void doneNote378(l.token, n.id, !n.done).catch((e) => setErr(msgOf(e, ar, t("ai.failed"))))} data-testid="rev-done"><Icon name="check" size={14} />{t(n.done ? "rev378.undone" : "rev378.done")}</button></div></div></li>)}</ul>}
    </section>)}
  </div></Modal>);
}
/** the header's button: notes waiting on this project */
export function ReviewBtn() {
  const { t } = useTranslation(); const [, tick] = useState(0); const p = useProject();
  useEffect(() => { const f = () => tick((n) => n + 1); rev378.ls.add(f); return () => { rev378.ls.delete(f); }; }, []);
  useEffect(() => { let tm = 0; void api.init().then(() => loadReviews378()); const again = () => { if (!document.hidden && rev378.links.length) void loadReviews378(); }; tm = window.setInterval(again, 60000); return () => clearInterval(tm); }, [p.id]);
  const n = open378(); return <button type="button" className="ns-btn icon ghost rvb378" onClick={() => ui.set({ revOpen: true })} aria-label={t("rev378.title") + (n ? " · " + t("rev378.open_n", { n }) : "")} title={t("rev378.title")} data-testid="review-open"><Icon name="chat" />{n > 0 && <i>{n > 99 ? "99+" : n}</i>}</button>;
}
