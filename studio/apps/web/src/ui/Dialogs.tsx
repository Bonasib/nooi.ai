import { useTranslation } from "react-i18next";
import { useEffect, useMemo, useRef, useState } from "react";
import { Btn, Icon, Seg } from "@nooi/ui";
import { CINE_CODECS, CINE_FPS, CINE_SIZES, exportFrame, PRESETS, PLATFORMS, rigUsed, checkProject, toEDL, toFCPXML, toMLT, duration, frameSize, aspectOf, emptyProject, COMMANDS } from "@nooi/editor-core";
import type { ExportSettings } from "@nooi/editor-core";
import { editor, toast, toasts, ui, useProject, useUI, openProject, cloudId, autosave, playerRef } from "../state";
import { exportProject, loudFor, videoBitrate } from "../engine/export";
import { exportOnServer } from "../engine/server";
import { api } from "../api";
import { getJSON } from "../media/idb";
import * as A from "../actions";
import { NATIVE, TAURI, at } from "../site";
import { exportDesktop, saveFile } from "../engine/native";
import { sendTo } from "./Interchange355";
import { Smooth120 } from "./Fps357";

const DEV334 = new Set(["glowEdge", "aurora", "filmGate", "goldFrame", "slit", "styleCycle", "paintFlow", "blurSlideU", "blurSlideD", "focusPull", "passBy", "flareBurst", "filmFlash", "discFlip", "smokeT", "archUp", "filmStrip", "punchCut", "styleFlick", "glowWipe"]);
export function Modal({ title, onClose, children, wide, cls }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean; cls?: string }) {
  const ref = useRef<HTMLDivElement>(null); const close = useRef(onClose); close.current = onClose;
  // focus moves in once, when the dialog opens (a field first) — never again while you type
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") close.current(); }; window.addEventListener("keydown", k); const r = ref.current; (r?.querySelector<HTMLElement>("input,select,textarea") || r?.querySelector<HTMLElement>(".mhead ~ * button, button"))?.focus(); return () => window.removeEventListener("keydown", k); }, []);
  return <div className="modal" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}><div className={"sheet" + (wide ? " wide" : "") + (cls ? " " + cls : "")} role="dialog" aria-modal="true" aria-label={title} ref={ref}><div className="mhead"><h2 className="ns-h2">{title}</h2><Btn icon="close" ghost label="×" onClick={onClose} /></div>{children}</div></div>;
}

// ---------------- Export
export function ExportDialog() {
  const { t } = useTranslation(); const p = useProject(); const lang = useUI((s) => s.lang);
  // (v293) the platform shown chosen matches the project's shape: a 9:16 edit opened with "YouTube 16:9" lit up
  const [o, setO] = useState<ExportSettings>(() => { const a = aspectOf(p.width, p.height); if (PRESETS.find((x) => x.id === p.export.preset)?.aspect === a) return { ...p.export };
    const m = PRESETS.find((x) => x.aspect === a); return m ? { ...p.export, preset: m.id, res: m.res, fps: m.fps } : { ...p.export }; }); const [prog, setProg] = useState<{ k: number; note: string } | null>(null);
  const [res, setRes] = useState<{ url: string; name: string; blob: Blob; size: number } | null>(null); const [kept, setKept] = useState<{ k: number; url?: string } | null>(null); const [err, setErr] = useState(""); const ab = useRef<AbortController | null>(null);
  const close = () => { ab.current?.abort(); ui.set({ exportOpen: false }); };
  // where it is made: this device (no upload) or the nooi server (FFmpeg on the VPS — for long or 4K videos and weak devices)
  const [loud, setLoud] = useState(true); const [srvOn, setSrvOn] = useState(false); const [where, setWhere] = useState<"device" | "server" | "ffmpeg">(TAURI ? "ffmpeg" : "device"); const [srv, setSrv] = useState<{ url: string; name: string } | null>(null);
  // (v292) the status (progress, the file, an error) sits by the Export button and is scrolled into view — it used to appear
  // above a long checklist, out of sight, so a press looked like it did nothing
  const endRef = useRef<HTMLDivElement | null>(null); const shown = !!prog + "|" + !!res + "|" + !!err + "|" + !!srv;
  useEffect(() => { if (shown !== "false|false|false|false") endRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [shown]);
  useEffect(() => { let live = true; const ask = () => void api.renderOn().then((x) => live && setSrvOn(x && api.me.signedIn)); ask(); const off = api.on(ask); return () => { live = false; off(); }; }, []);   // (v378: again when the site answers later than the window opened)
  // (v228) nooi Motion graphics are drawn here frame by frame first; the nooi server / this computer's FFmpeg then lays them in
  const moving = p.tracks.some((tr) => !tr.hidden && tr.clips.some((c) => c.type === "text" && !!c.motion)); const placeOf = where;
  // (v277) motion blur, track mattes, colour masks, 360° and tracking are drawn by this device's compositor
  const proUsed = p.tracks.some((tr) => tr.clips.some((c) => !!c.lay || (c.mblur || 0) > 0 || !!c.follow || Object.keys(c.keyframes).some((k) => k.includes(".")) || (c.type === "media" && (!!c.matte || !!c.cmask?.on || !!c.pano?.on || !!c.track?.lock || c.effects.some((e) => e.enabled && (e.type === "roundPic" || e.type === "dropShadow" || DEV334.has(e.type))) || rigUsed(c.rig)))))
    || p.transitions.some((x) => DEV334.has(x.type));   // (v334) the new effects and cuts are drawn on the device only
  const preset = PRESETS.find((x) => x.id === o.preset); const { w, h } = exportFrame(p, o); const d = duration(p);
  const cine = CINE_CODECS.find((x) => x.id === o.codec) || null;   // (v355) a cinema codec
  const cineHere = !cine || cine.where === "both" || (cine.where === "device" ? placeOf === "device" : placeOf !== "device");
  const est = Math.round(((videoBitrate(o) + (o.quality === "low" ? 128e3 : 192e3)) * d) / 8 / 1e6);
  const pick = (id: string) => { const x = PRESETS.find((y) => y.id === id)!; const fs = frameSize(x.aspect, "1080p");
    if (aspectOf(p.width, p.height) !== x.aspect) { A.run("format", (q) => { q.width = fs.w; q.height = fs.h; }); playerRef.current?.resize(); }
    setO({ ...o, preset: id, res: x.res, fps: x.fps, format: x.format, codec: null, size: null }); };
  const go = async () => {
    if (duration(editor.project) <= 0) { setErr(t("x360.expEmpty")); return; }   // (v360) nothing to make
    if (!d) { setErr(t("exp.empty")); return; }
    if (!cineHere) { setErr(cine?.where === "device" ? t("cine355.onlyDevice") : srvOn || TAURI ? t("cine355.pickPlace") : t("cine355.needServer")); return; }
    setErr(""); setRes(null); setKept(null); setSrv(null); setProg({ k: 0, note: placeOf === "server" ? "upload" : "media" }); playerRef.current?.pause(); ab.current = new AbortController();
    A.run("export settings", (q) => { q.export = { ...o }; });
    if (placeOf === "server") {
      try {
        const r = await exportOnServer(editor.project, { ...o, signal: ab.current.signal, onProgress: (k, note) => setProg({ k, note }) });
        setProg(null);
        if (r.status === "done" && r.url) setSrv({ url: r.url, name: (p.name || "nooi").replace(/[^\p{L}\p{N} _-]+/gu, "").trim().slice(0, 60) + "." + o.format });
        else if (r.status !== "cancelled") setErr(r.error || t("exp.srvFail"));
      } catch (e) {
        setProg(null); const x = e as Error & { code?: string; status?: number };
        if (x.name !== "AbortError") setErr(x.status === 429 ? t("exp.srvBusy") : x.code === "missing" ? t("exp.srvMissing", { name: x.message }) : String(x.message || e));
      }
      return;
    }
    try {
      const r = placeOf === "ffmpeg" ? await exportDesktop(editor.project, { ...o, signal: ab.current.signal, onProgress: (k, note) => setProg({ k, note }) })
        : await exportProject(editor.project, { ...o, loud: loud ? loudFor(o.preset) : null, signal: ab.current.signal, onProgress: (k, note) => setProg({ k, note }) });
      setRes({ url: URL.createObjectURL(r.blob), name: r.name, blob: r.blob, size: r.blob.size }); setProg(null);
      toast(t("exp.ready", { name: r.name }), "ok");
      if (preset?.maxSec && d > preset.maxSec) toast(t("exp.tooLong", { name: preset.name, s: preset.maxSec }), "warn");
    } catch (e) { setProg(null); if ((e as Error).name !== "AbortError") { const m = (e as { code?: string }).code === "NO_ENCODER" ? t("exp.noEncoder") : String((e as Error).message || e); setErr(m); toast(t("exp.failed", { msg: m }), "warn"); } }
  };
  // (v245) the edit for another editor: a small text file; the media stays where it is (same file names next to it)
  const nle = async (k: "fcpxml" | "edl" | "mlt") => { const q = editor.project, base = (q.name || "nooi").replace(/[^\p{L}\p{N} _-]+/gu, "").trim().slice(0, 60) || "nooi";
    const text = k === "fcpxml" ? toFCPXML(q) : k === "edl" ? toEDL(q) : toMLT(q); const name = base + (k === "fcpxml" ? ".fcpxml" : k === "edl" ? ".edl" : ".mlt"), blob = new Blob([text], { type: k === "edl" ? "text/plain" : "application/xml" });
    if (NATIVE) { await saveFile(blob, name); return; } const u = URL.createObjectURL(blob), a = Object.assign(document.createElement("a"), { href: u, download: name }); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); toast(t("nle.done", { name }), "ok"); };
  // (v330) "Save to my account": the file goes up (with progress) and becomes one of your videos in the library, with a link
  // that opens on any device. Before, it was only uploaded — it never showed in the library and no link came back.
  const save = async () => { if (!res || (kept && !kept.url && kept.k >= 0)) return; setKept({ k: 0 });
    try { const url = await api.upload(res.blob, res.name, (k) => setKept({ k }));
      const title = (editor.project.name || res.name).slice(0, 80);
      await api.req("/v1/clips140", { json: { url, title, dur: duration(editor.project) } }).catch(() => null);
      setKept({ k: 1, url: at(url) }); toast(t("exp.saved"), "ok"); }
    catch { setKept(null); toast(t("exp.saveFail"), "warn"); } };
  return (
    <Modal title={t("exp.title")} onClose={close} wide>
      <div className="expgrid">
        <div>
          <span className="ns-lbl">{t("exp.for")}</span>
          <div className="ns-grid">{PRESETS.map((x) => <button key={x.id} type="button" className="ns-tile" aria-pressed={o.preset === x.id} onClick={() => pick(x.id)} data-testid={"preset-" + x.id}><i className="ratio" style={{ aspectRatio: x.aspect.replace(":", "/") }} /><span>{lang === "ar" ? x.nameAr : x.name}</span><small dir="ltr">{x.aspect} · {x.res}</small></button>)}</div>
          <span className="ns-lbl">{t("nle.title")}</span>
          <div className="nlerow" data-testid="nle">{([["fcpxml", "FCPXML", "Final Cut · Resolve · Premiere"], ["edl", "EDL", t("nle.any")], ["mlt", "MLT", "Shotcut · Kdenlive"]] as const).map(([k, name, apps]) =>
            <button key={k} type="button" className="ns-tile nlet" onClick={() => void nle(k)} data-testid={"nle-" + k}><Icon name="nle" size={18} /><b>{name}</b><small>{apps}</small></button>)}
            {([["xmeml", "Premiere XML", "Premiere · Resolve · Avid"], ["otio", "OTIO", "OpenTimelineIO · Resolve · Nuke"]] as const).map(([k, name, apps]) =>
            <button key={k} type="button" className="ns-tile nlet" onClick={() => void sendTo(k).then((n) => toast(t("nle.done", { name: n }), "ok"))} data-testid={"nle-" + k}><Icon name="nle" size={18} /><b>{name}</b><small>{apps}</small></button>)}</div>
          <p className="hint">{t("nle.hint")}</p>
        </div>
        <div>
          <span className="ns-lbl">{t("exp.format")}</span>
          <Seg label={t("exp.format")} value={cine ? ("" as never) : o.format} onChange={(v) => setO({ ...o, format: v, codec: null })} options={(["mp4", "webm", "mov", "gif", "mp3", "wav"] as const).map((v) => ({ v, label: v.toUpperCase() }))} />
          <details className="cine355" open={!!cine || !!o.size} data-testid="exp-cine"><summary><Icon name="film2" size={16} />{t("cine355.title")}{cine ? " · " + cine.en : o.size ? " · " + o.size.join("×") : ""}</summary>
            <span className="ns-lbl">{t("cine355.codec")}</span>
            <div className="chips277">{CINE_CODECS.map((c) => <button key={c.id} type="button" className="chip277" aria-pressed={o.codec === c.id} title={lang === "ar" ? c.dAr : c.dEn}
              onClick={() => { const off = o.codec === c.id; setO({ ...o, codec: off ? null : c.id, format: off ? "mp4" : c.format }); if (!off && c.where === "ffmpeg" && placeOf === "device") setWhere(TAURI ? "ffmpeg" : srvOn ? "server" : "device"); if (!off && c.where === "device") setWhere("device"); }} data-testid={"cine-" + c.id}>{lang === "ar" ? c.ar : c.en}</button>)}</div>
            {cine && <p className={"hint" + (cineHere ? "" : " motionnote")} data-testid="cine-where">{lang === "ar" ? cine.dAr : cine.dEn} · {cine.where === "device" ? t("cine355.device") : cine.where === "both" ? t("cine355.both") : t("cine355.ffmpeg")}</p>}
            <span className="ns-lbl">{t("cine355.frame")}</span>
            <div className="chips277"><button type="button" className="chip277" aria-pressed={!o.size} onClick={() => setO({ ...o, size: null })} data-testid="cine-size-project">{t("cine355.projectShape")}</button>
              {CINE_SIZES.map((x) => <button key={x.id} type="button" className="chip277" aria-pressed={!!o.size && o.size[0] === x.w && o.size[1] === x.h} onClick={() => setO({ ...o, size: [x.w, x.h] })} data-testid={"cine-size-" + x.id}>{lang === "ar" ? x.ar : x.en}<small dir="ltr"> {x.w}×{x.h}</small></button>)}</div>
            {o.size && Math.abs(o.size[0] / o.size[1] - p.width / p.height) > 0.02 && <p className="hint">{t("cine355.letterbox")}</p>}
          </details>
          {!["mp3", "wav"].includes(o.format) && <>{!o.size && <><span className="ns-lbl">{t("exp.res")}</span><Seg label={t("exp.res")} value={o.res} onChange={(v) => setO({ ...o, res: v })} options={[{ v: "720p", label: "720p" }, { v: "1080p", label: "1080p" }, { v: "4k", label: "4K" }]} /></>}
            <span className="ns-lbl">{t("exp.fps")}</span><Seg label={t("exp.fps")} value={String(o.fps)} onChange={(v) => setO({ ...o, fps: +v })} options={(o.codec || o.size ? [...CINE_FPS, 120] : [24, 25, 30, 60, 120]).map((v) => ({ v: String(v), label: String(v) }))} />
            {o.fps >= 100 && <Smooth120 fps={o.fps} />}
            <span className="ns-lbl">{t("exp.quality")}</span><Seg label={t("exp.quality")} value={o.quality} onChange={(v) => setO({ ...o, quality: v })} options={[{ v: "high", label: t("exp.high") }, { v: "medium", label: t("exp.medium") }, { v: "low", label: t("exp.low") }]} /></>}
          <p className="hint" dir="ltr">{!["mp3", "wav"].includes(o.format) ? `${w}×${h} · ` : ""}{d.toFixed(1)}s · ~{Math.max(1, est)} MB</p>
          {(srvOn || TAURI) && <><span className="ns-lbl">{t("exp.where")}</span><Seg label={t("exp.where")} value={placeOf} onChange={(v) => setWhere(v)} options={[...(TAURI ? [{ v: "ffmpeg" as const, label: t("exp.computer") }] : []), { v: "device" as const, label: TAURI ? t("exp.browser") : t("exp.device") }, ...(srvOn ? [{ v: "server" as const, label: t("exp.server") }] : [])]} /></>}
          <p className="hint">{placeOf === "server" ? t("exp.serverHint") : placeOf === "ffmpeg" ? t("exp.ffmpegHint") : t("exp.local")}</p>
          {moving && placeOf !== "device" && <p className="hint motionnote" data-testid="exp-motion">{t("exp.motionFirst")}</p>}
          {proUsed && placeOf !== "device" && <p className="hint motionnote" data-testid="exp-pro">{t("pro.expDevice")}</p>}
          {placeOf === "device" && o.format !== "gif" && <label className="row" data-testid="exp-loud"><input type="checkbox" checked={loud} onChange={(e) => setLoud(e.target.checked)} /> {t("exp.loud", { n: loudFor(o.preset) })}</label>}
          <div className="row wrap378 more378"><Btn icon="layers" onClick={() => ui.set({ exportOpen: false, verOpen: true })} disabled={!!prog} testid="exp-versions">{t("ver378.title")}</Btn><Btn icon="link" onClick={() => ui.set({ exportOpen: false, revOpen: true })} disabled={!!prog} testid="exp-review">{t("rev378.title")}</Btn></div>
          <BatchExport o={o} busy={!!prog} />
          {(() => { const pl = PLATFORMS.find((x) => x.id === o.preset); if (!pl) return null; const iss = checkProject(p, pl, { fps: o.fps }).filter((x) => x.level !== "ok");
            return <div className="expcheck" data-testid="exp-check">{iss.length ? <ul className="chk-list">{iss.map((i, k) => <li key={k} className={"chk-" + i.level} data-testid={"exp-i-" + i.code}><span dir="auto">{t("chk.i." + i.code, { n: i.n, p: lang === "ar" ? pl.nameAr : pl.name, l: pl.lufs })}</span></li>)}</ul>
              : <p className="hint okline">{t("chk.i.ok", { p: lang === "ar" ? pl.nameAr : pl.name })}</p>}
              <button type="button" className="linkbtn" onClick={() => { ui.set({ exportOpen: false, rail: "auto" as never, panelOpen: true }); }} data-testid="exp-check-more">{t("auto.check")}</button></div>; })()}
          <div ref={endRef} />
          {prog && <div className="aibusy" role="status" data-testid="exp-prog"><span>{t("exp.step." + prog.note)} · {Math.round(prog.k * 100)}%</span><i style={{ width: Math.round(prog.k * 100) + "%" }} /></div>}
          {err && <p className="err" role="alert">{err}</p>}
          {res && <div className="expdone"><Icon name="check" size={20} /><span>{res.name} · {(res.size / 1e6).toFixed(1)} MB</span>
            {NATIVE ? <Btn icon="export" primary onClick={() => void saveFile(res.blob, res.name)} testid="download">{t("exp.save")}</Btn> : <a className="ns-btn primary" href={res.url} download={res.name} data-testid="download">{t("exp.download")}</a>}
            {api.me.signedIn && !kept?.url && <Btn icon="cloud" onClick={save} disabled={!!kept} testid="exp-keep">{kept ? t("exp.keeping", { n: Math.round(kept.k * 100) }) : t("exp.toAccount")}</Btn>}
            {kept?.url && <a className="ns-btn" href={kept.url} target="_blank" rel="noopener" data-testid="exp-kept">{t("exp.keptLink")}</a>}
            {kept?.url && !["mp3", "wav", "gif"].includes(o.format) && <a className="ns-btn" href={at("/?view=subs&dub=" + encodeURIComponent(new URL(kept.url, location.href).pathname) + "&t=" + encodeURIComponent(p.name || "") + "&d=" + Math.round(d))} data-testid="exp-dub"><Icon name="mic" size={16} />{t("exp.dub")}</a>}</div>}
          {srv && <div className="expdone"><Icon name="check" size={20} /><span>{srv.name} · {t("exp.kept")}</span>
            {NATIVE ? <Btn icon="export" primary onClick={() => void fetch(at(srv.url)).then((r) => r.blob()).then((b) => saveFile(b, srv.name))} testid="download">{t("exp.save")}</Btn> : <a className="ns-btn primary" href={at(srv.url) + "?download=1"} download={srv.name} data-testid="download">{t("exp.download")}</a>}</div>}
          {!prog && duration(p) <= 0 && <p className="hint" role="status" data-testid="exp-empty">{t("x360.expEmpty")}</p>}
          <div className="row end">{prog ? <Btn icon="close" onClick={() => ab.current?.abort()}>{t("exp.cancel")}</Btn> : <Btn icon="export" primary onClick={go} disabled={duration(p) <= 0} testid="export-go">{t("exp.go")}</Btn>}</div>
        </div>
      </div>
    </Modal>
  );
}

// ---------------- ⌘K: every command and panel by name
export function Palette() {
  const { t } = useTranslation(); const [q, setQ] = useState(""); const [i, setI] = useState(0);
  const items = useMemo(() => {
    const list: { title: string; run: () => void; kbd?: string }[] = [
      { title: t("act.split"), run: A.split, kbd: "S" }, { title: t("act.delete"), run: () => A.del(false), kbd: "Del" }, { title: t("act.rippleDelete"), run: () => A.del(true), kbd: "Shift+Del" },
      { title: t("act.duplicate"), run: A.duplicate, kbd: "Ctrl+D" }, { title: t("act.undo"), run: A.undo, kbd: "Ctrl+Z" }, { title: t("act.redo"), run: A.redo, kbd: "Ctrl+Shift+Z" },
      { title: t("act.marker"), run: A.marker, kbd: "M" }, { title: t("preview.play"), run: () => playerRef.current?.toggle(), kbd: "Space" }, { title: t("top.export"), run: () => ui.set({ exportOpen: true }), kbd: "Ctrl+E" },
      { title: t("insp.freeze"), run: A.freeze }, { title: t("insp.detach"), run: A.detach }, { title: t("insp.reverse"), run: A.reverse }, { title: t("text.add"), run: () => A.addText("title"), kbd: "T" },
      { title: t("tl.snap"), run: () => ui.set({ snap: !ui.get().snap }), kbd: "N" }, { title: t("top.projects"), run: () => ui.set({ projectsOpen: true }) },
      ...(["select", "ripple", "roll", "slip", "slide"] as const).map((x) => ({ title: t("tool.label") + ": " + t("tool." + x), run: () => ui.set({ tool: x }) })),
      ...(["media", "stock", "templates", "titles", "transitions", "effects", "light", "audio", "stickers"] as const).map((x) => ({ title: t("palette.panel") + ": " + t("rail." + x), run: () => ui.set({ rail: x, panelOpen: true }) })),
      ...Object.entries(COMMANDS).slice(0, 0).map(([k]) => ({ title: k, run: () => undefined })),
    ];
    const s = q.trim().toLowerCase(); return s ? list.filter((x) => x.title.toLowerCase().includes(s)) : list;
  }, [q, t]);
  const go = (k: number) => { const x = items[k]; if (!x) return; ui.set({ paletteOpen: false }); setTimeout(x.run, 0); };
  return (
    <Modal title={t("palette.open")} onClose={() => ui.set({ paletteOpen: false })}>
      <input className="ns-input" autoFocus value={q} placeholder={t("palette.search")} onChange={(e) => { setQ(e.target.value); setI(0); }} data-testid="palette-q"
        onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); setI(Math.min(items.length - 1, i + 1)); } if (e.key === "ArrowUp") { e.preventDefault(); setI(Math.max(0, i - 1)); } if (e.key === "Enter") go(i); }} aria-label={t("palette.search")} />
      <ul className="pal" role="listbox">{items.map((x, k) => <li key={x.title} role="option" aria-selected={k === i}><button type="button" onClick={() => go(k)}>{x.title}{x.kbd && <kbd>{x.kbd}</kbd>}</button></li>)}</ul>
    </Modal>
  );
}

// ---------------- Projects: this device and the account
export function Projects() {
  const { t } = useTranslation(); const [local, setLocal] = useState<{ id: string; name: string; updated: number }[]>([]); const [cloud, setCloud] = useState<{ id: string; name: string; updated: number }[] | null>(null);
  useEffect(() => { getJSON<typeof local>("projects").then((x) => setLocal(x || [])); api.init().then(() => api.me.signedIn ? api.listProjects() : []).then((l) => setCloud(l.filter((x) => x.id.startsWith("st")))); }, []);
  const openLocal = async (id: string) => { const p = await getJSON("proj_" + id); if (p) { await openProject(p); ui.set({ projectsOpen: false }); } };
  const openCloud = async (id: string) => { try { const r = await api.getProject(id); if (r.doc && (r.doc as { studio?: unknown }).studio) { await openProject((r.doc as { studio: unknown }).studio); ui.set({ projectsOpen: false }); } } catch (e) { toast(String((e as Error).message), "warn"); } };
  const fresh = () => { openProject(emptyProject({ name: t("proj.untitled") })); ui.set({ projectsOpen: false }); autosave(); };
  const fmt = (n: number) => new Date(n).toLocaleString(document.documentElement.lang === "ar" ? "ar" : "en", { dateStyle: "medium", timeStyle: "short" });
  return (
    <Modal title={t("top.projects")} onClose={() => ui.set({ projectsOpen: false })}>
      <Btn icon="plus" primary onClick={fresh} testid="new-project">{t("proj.new")}</Btn>
      <span className="ns-lbl">{t("proj.device")}</span>
      {local.length ? <ul className="plist">{local.map((x) => <li key={x.id}><button type="button" onClick={() => openLocal(x.id)} aria-current={x.id === editor.project.id}><b dir="auto">{x.name}</b><small>{fmt(x.updated)}</small></button></li>)}</ul> : <p className="hint">{t("proj.none")}</p>}
      <span className="ns-lbl">{t("proj.account")}</span>
      {cloud == null ? <p className="hint">…</p> : !api.me.signedIn ? <p className="hint">{t("proj.signIn")}</p> : cloud.length ? <ul className="plist">{cloud.map((x) => <li key={x.id}><button type="button" onClick={() => openCloud(x.id)} aria-current={x.id === cloudId(editor.project.id)}><b dir="auto">{x.name}</b><small>{fmt(x.updated)}</small></button></li>)}</ul> : <p className="hint">{t("proj.none")}</p>}
      {!NATIVE && <p className="hint classic">{t("proj.classicHint")} <a href="/?classic=1" data-testid="classic">{t("proj.classic")}</a></p>}
    </Modal>
  );
}
export function Toasts() {
  const [s, set] = useState(toasts.get()); useEffect(() => toasts.subscribe(() => set(toasts.get())), []);
  return <div className="toasts" role="status" aria-live="polite">{s.list.map((x) => <div key={x.id} className={"toast " + x.kind}><span>{x.text}</span>{x.action && <button type="button" onClick={x.action.run}>{x.action.label}</button>}</div>)}</div>;
}

// (v277) batch export: the same edit made for several platforms in one go, one after another, on this device
function BatchExport({ o, busy }: { o: ExportSettings; busy: boolean }) {
  const { t } = useTranslation(); const lang = useUI((s) => s.lang); const p = useProject();
  const [pick, setPick] = useState<string[]>([]); const [run, setRun] = useState<{ i: number; n: number; k: number; name: string } | null>(null); const [done, setDone] = useState<{ name: string; url: string; blob: Blob }[]>([]);
  const ab = useRef<AbortController | null>(null);
  const vids = PRESETS.filter((x) => !["mp3", "wav"].includes(x.format));
  const go = async () => {
    const list = vids.filter((x) => pick.includes(x.id)); if (!list.length || !duration(p)) return; setDone([]); ab.current = new AbortController(); playerRef.current?.pause();
    const out: { name: string; url: string; blob: Blob }[] = [];
    try {
      for (let i = 0; i < list.length; i++) {
        const x = list[i]; const fs = frameSize(x.aspect, x.res); setRun({ i, n: list.length, k: 0, name: lang === "ar" ? x.nameAr : x.name });
        const r = await exportProject(editor.project, { ...o, loud: loudFor(x.id), format: x.format, res: x.res, fps: x.fps, preset: x.id, width: fs.w, height: fs.h, signal: ab.current.signal, onProgress: (k) => setRun({ i, n: list.length, k, name: lang === "ar" ? x.nameAr : x.name }) });
        const name = r.name.replace(/(\.[a-z0-9]+)$/i, " · " + x.id + "$1"); out.push({ name, url: URL.createObjectURL(r.blob), blob: r.blob }); setDone([...out]);
      }
      toast(t("pro.batchDone", { n: out.length }), "ok");
    } catch (e) { if ((e as Error).name !== "AbortError") toast(String((e as Error).message || e), "warn"); }
    finally { setRun(null); }
  };
  return (<div className="batch277" data-testid="batch">
    <span className="ns-lbl">{t("pro.batch")}</span>
    <div className="chips277">{vids.map((x) => <button key={x.id} type="button" className="chip277" aria-pressed={pick.includes(x.id)} onClick={() => setPick(pick.includes(x.id) ? pick.filter((y) => y !== x.id) : [...pick, x.id])} data-testid={"batch-" + x.id}>{lang === "ar" ? x.nameAr : x.name}</button>)}</div>
    {run && <div className="aibusy" role="status"><span>{t("pro.batchRun", { i: run.i + 1, n: run.n, name: run.name })} · {Math.round(run.k * 100)}%</span><i style={{ width: Math.round(run.k * 100) + "%" }} /></div>}
    {done.length > 0 && <ul className="batchdone">{done.map((d) => <li key={d.url}>{NATIVE ? <button type="button" className="linkbtn" onClick={() => void saveFile(d.blob, d.name)}>{d.name}</button> : <a href={d.url} download={d.name} data-testid="batch-file">{d.name}</a>} · {(d.blob.size / 1e6).toFixed(1)} MB</li>)}</ul>}
    <div className="row end">{run ? <Btn icon="close" onClick={() => ab.current?.abort()}>{t("exp.cancel")}</Btn> : <Btn icon="export" disabled={!pick.length || busy} onClick={() => void go()} testid="batch-go">{t("pro.batchGo", { n: pick.length })}</Btn>}</div>
  </div>);
}
