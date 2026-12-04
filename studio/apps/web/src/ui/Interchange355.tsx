// (v355) Open an edit made in another editor — Final Cut Pro / DaVinci Resolve (FCPXML), Premiere Pro / Resolve / Avid (XML),
// OpenTimelineIO (.otio), any editor's EDL, CapCut drafts (draft_content.json) — and bring its media: the files are matched by
// name (pick them, or the whole folder); anything not found stays "offline" in the library and is relinked when its file is
// added later. Also the "send to another editor" buttons (Premiere XML and OTIO join FCPXML, EDL and MLT).
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Btn, Icon } from "@nooi/ui";
import * as C from "@nooi/editor-core";
import type { Asset, Imported } from "@nooi/editor-core";
import { editor, autosave, openProject, toast, ui } from "../state";
import { importFiles, uploadAsset } from "../media/library";
import { Modal } from "./Dialogs";
import { saveFile } from "../engine/native";
import { NATIVE } from "../site";

const FORMAT_NAME: Record<string, string> = { fcpxml: "Final Cut Pro · DaVinci Resolve (FCPXML)", xmeml: "Premiere Pro · Resolve · Avid (XML)", otio: "OpenTimelineIO", edl: "EDL (CMX3600)", capcut: "CapCut" };
export const TIMELINE_ACCEPT = ".fcpxml,.xml,.edl,.otio,.json,application/xml,text/xml";

export async function sendTo(k: "xmeml" | "otio") {
  const q = editor.project, base = (q.name || "nooi").replace(/[^\p{L}\p{N} _-]+/gu, "").trim().slice(0, 60) || "nooi";
  const text = k === "xmeml" ? C.toXMEML(q) : C.toOTIO(q); const name = base + (k === "xmeml" ? ".xml" : ".otio");
  const blob = new Blob([text], { type: k === "xmeml" ? "application/xml" : "application/json" });
  if (NATIVE) { await saveFile(blob, name); return name; }
  const u = URL.createObjectURL(blob), a = Object.assign(document.createElement("a"), { href: u, download: name }); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); return name;
}

export function ImportDialog() {
  const { t } = useTranslation(); const tl = useRef<HTMLInputElement>(null), md = useRef<HTMLInputElement>(null), dir = useRef<HTMLInputElement>(null);
  const [imp, setImp] = useState<Imported | null>(null); const [file, setFile] = useState(""); const [err, setErr] = useState(""); const [files, setFiles] = useState<File[]>([]); const [busy, setBusy] = useState(false);
  const [fps, setFps] = useState(0); const [raw, setRaw] = useState("");
  const close = () => ui.set({ ixOpen: false } as never);
  const read = async (f: File, rate = 0) => {
    setErr(""); setImp(null); setFile(f.name);
    try { const text = await f.text(); setRaw(text); const x = C.detectTimeline(f.name, text) === "edl" ? C.fromEDL(text, rate) : C.importTimeline(f.name, text); setImp(x); setFps(x.fps); }
    catch (e) { setErr((e as { code?: string }).code === "format" ? t("ix355.notTimeline") : t("ix355.bad", { msg: String((e as Error).message || e).slice(0, 160) })); }
  };
  const lib = Object.values(editor.project.assets).filter((a) => a.src && a.kind !== "lut" && a.kind !== "font");
  const libOf = (m: C.ImpMedia) => lib.find((a) => C.sameName(a.name, m.name)) || null;
  const fileFor = (m: C.ImpMedia) => files.find((f) => C.sameName(f.name, m.name)) || null;
  const found = imp ? imp.media.filter((m) => libOf(m) || fileFor(m)).length : 0;
  const clipsN = imp ? imp.video.reduce((n, x) => n + x.clips.length, 0) + imp.audio.reduce((n, x) => n + x.clips.length, 0) : 0;
  const open = async () => {
    if (!imp) return; setBusy(true);
    try {
      const want = imp.media.map((m) => ({ m, f: libOf(m) ? null : fileFor(m) })).filter((x) => x.f);
      const r = await importFiles(want.map((x) => x.f!)); const made = new Map<string, Asset>();
      for (const x of want) { const a = r.assets.find((q) => C.sameName(q.name, x.f!.name)); if (a) made.set(x.m.key, a); }
      const b = C.buildProject(imp, (m) => made.get(m.key) || libOf(m));
      await openProject(b.project); autosave(); close();
      toast(b.offline.length ? t("ix355.openedMissing", { name: b.project.name, n: b.clips, m: b.offline.length }) : t("ix355.opened", { name: b.project.name, n: b.clips }), b.offline.length ? "warn" : "ok");
      if (imp.notes.length) setTimeout(() => toast([...new Set(imp.notes)].map((n) => t("ix355.note." + noteKey(n), { defaultValue: n })).join(" · "), "info"), 600);
      // the new files go to the account in the background, like any upload
      for (const a of made.values()) void uploadAsset(a).then((url) => { if (url) { editor.run("uploaded", (d) => { if (d.assets[a.id]) d.assets[a.id] = { ...d.assets[a.id], src: url }; }); editor.past.pop(); autosave(); } });
    } catch (e) { setErr(String((e as Error).message || e)); } finally { setBusy(false); }
  };
  return (
    <Modal title={t("ix355.title")} onClose={close} cls="ix355">
      <p className="hint">{t("ix355.intro")}</p>
      <div className="ixfmts">{Object.entries(FORMAT_NAME).map(([k, v]) => <span key={k} className="chip" aria-current={imp?.format === k}>{v}</span>)}</div>
      <div className="row"><Btn icon="upload" primary={!imp} onClick={() => tl.current?.click()} testid="ix-pick">{imp ? t("ix355.other") : t("ix355.pick")}</Btn>{file && <small dir="ltr" className="hint">{file}</small>}</div>
      <input ref={tl} type="file" hidden accept={TIMELINE_ACCEPT} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void read(f); }} data-testid="ix-input" />
      {err && <p className="err" role="alert">{err}</p>}
      {imp && <div className="ixsum" data-testid="ix-summary">
        <p><b dir="auto">{imp.name}</b> · {FORMAT_NAME[imp.format]}</p>
        <p className="hint" dir="ltr">{imp.width}×{imp.height} · {Math.round(imp.fps * 1000) / 1000} fps · {t("ix355.clips", { n: clipsN, count: clipsN })} · {t("ix355.titles", { n: imp.titles.length, count: imp.titles.length })}</p>
        {imp.format === "edl" && <label className="row">{t("ix355.rate")} <select value={String(fps)} onChange={(e) => { const r = +e.target.value; setFps(r); const x = C.fromEDL(raw, r); setImp(x); }} data-testid="ix-fps">{[23.976, 24, 25, 29.97, 30, 50, 60].map((v) => <option key={v} value={v}>{v}</option>)}</select></label>}
        <span className="ns-lbl">{t("ix355.media", { found, n: imp.media.length })}</span>
        <ul className="ixmedia">{imp.media.map((m) => { const ok = !!(libOf(m) || fileFor(m)); return <li key={m.key} className={ok ? "ok" : "miss"}><Icon name={ok ? "check" : "link"} size={14} /><span dir="auto">{m.name}</span><small>{ok ? (libOf(m) ? t("ix355.inLib") : t("ix355.added")) : t("ix355.needed")}</small></li>; })}</ul>
        <div className="row">
          <Btn icon="media" onClick={() => md.current?.click()} testid="ix-media">{t("ix355.addFiles")}</Btn>
          <Btn icon="folder" onClick={() => dir.current?.click()}>{t("ix355.addFolder")}</Btn>
        </div>
        <input ref={md} type="file" multiple hidden accept="video/*,image/*,audio/*,.mov,.mxf,.mp4,.wav" onChange={(e) => { const l = Array.from(e.target.files || []); e.target.value = ""; setFiles((s) => [...s, ...l]); }} data-testid="ix-files" />
        <input ref={dir} type="file" multiple hidden {...({ webkitdirectory: "", directory: "" } as Record<string, string>)} onChange={(e) => { const l = Array.from(e.target.files || []).filter((f) => /^(video|audio|image)\//.test(f.type) || /\.(mov|mxf|mp4|m4v|wav|aif+|mp3|png|jpe?g)$/i.test(f.name)); e.target.value = ""; setFiles((s) => [...s, ...l]); }} />
        <p className="hint">{found < imp.media.length ? t("ix355.offlineHint") : t("ix355.allFound")}</p>
        <p className="hint">{t("ix355.replaces")}</p>
        <div className="row end"><Btn icon="check" primary onClick={() => void open()} disabled={busy} testid="ix-open">{busy ? t("ix355.opening") : t("ix355.open")}</Btn></div>
      </div>}
    </Modal>
  );
}
const noteKey = (n: string) => /transitions/.test(n) ? "trans" : /compound|multicam/.test(n) ? "compound" : /effects/.test(n) ? "effects" : /dissolve/.test(n) ? "dissolve" : /nested/.test(n) ? "nested" : "other";

/** (v355) a file added to the library takes the place of an offline one with the same name (the edit plays again) */
export function relinkOffline(added: Asset[]): Map<string, string> {
  const moved = new Map<string, string>(); const off = Object.values(editor.project.assets).filter((a) => a.offline && !a.src); if (!off.length || !added.length) return moved;
  const pairs: [Asset, Asset][] = []; for (const a of added) { const o = off.find((x) => !pairs.some((p) => p[0].id === x.id) && (C.sameName(x.offline || "", a.name) || C.sameName(x.name, a.name))); if (o) pairs.push([o, a]); }
  if (!pairs.length) return moved;
  editor.run("relink", (d) => { for (const [o, a] of pairs) { if (!d.assets[a.id] || !d.assets[o.id]) continue; const keep = d.assets[o.id];
    d.assets[o.id] = { ...d.assets[a.id], id: o.id, folder: keep.folder ?? null, offline: undefined }; delete d.assets[a.id]; moved.set(a.id, o.id); } });
  autosave(); return moved;
}
