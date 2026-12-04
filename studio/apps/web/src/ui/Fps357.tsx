// (v357) Smooth 120 fps. A 24 / 30 / 60 fps video exported at 120 fps would show each of its frames 5 / 4 / 2 times — the motion
// still steps. Here every video clip under 100 fps gets a 120 fps copy made on nooi's server with motion-compensated
// interpolation (ffmpeg minterpolate: real in-between frames, not blended ones — the browser has no frame maker of its own),
// kept on the asset as `smooth120`; the device export reads that copy, everything else (titles, effects, motion graphics) is drawn
// at 120 fps by the device itself. The copy has the same length, so the clip's in / out points don't move.
import { useTranslation } from "react-i18next";
import { useEffect, useState } from "react";
import { Btn, Icon } from "@nooi/ui";
import { ALL_FORMATS, BlobSource, Input, UrlSource } from "mediabunny";
import type { Asset, Project } from "@nooi/editor-core";
import { api } from "../api";
import { editor, autosave, useEditorVersion } from "../state";
import { fileOf, serverPath, uploadAsset } from "../media/library";
import { at } from "../site";
import { waitJob } from "./AIPanel";

/** a video's own frame rate, read from its packets (null when it can't be read) */
export async function fpsOf357(a: Asset): Promise<number | null> {
  if (a.fps) return a.fps;
  try {
    const src = a.src.startsWith("local:") ? new BlobSource((await fileOf(a))!) : new UrlSource(at(a.src));
    const inp = new Input({ source: src, formats: ALL_FORMATS }); const vt = await inp.getPrimaryVideoTrack(); if (!vt) return null;
    const st = await vt.computePacketStats(90); const r = st.averagePacketRate; if (!(r > 1)) return null;
    // the usual rates (23.976 → 24 …) — keeps "24 fps" readable and the same file the same number every time
    const fps = [23.976, 24, 25, 29.97, 30, 48, 50, 59.94, 60, 90, 100, 119.88, 120].find((x) => Math.abs(x - r) < 0.35) || Math.round(r * 100) / 100;
    editor.run("fps", (d) => { if (d.assets[a.id]) d.assets[a.id].fps = fps; }); editor.past.pop(); return fps;
  } catch { return null; }
}
/** the video assets a 120 fps export plays (each once), with their frame rates */
export const videosUsed357 = (p: Project) => [...new Set(p.tracks.flatMap((t) => t.clips.filter((c) => c.type === "media").map((c) => (c as { asset: string }).asset)))].map((id) => p.assets[id]).filter((a): a is Asset => !!a && a.kind === "video");

// (v358) a 120 fps copy is made on the server whether the page stays open or not. The editor used to know about it only while
// the dialog it was started from stayed open: closed or reloaded, the finished copy was never put on its video and a second tap
// started (and paid for) another one. Now each job says which video it is for (`f357`), the editor follows it from here
// (once per job, whatever dialog is open), picks it up again when the dialog opens, and puts a finished copy on its video.
const FOL358 = new Set<string>(); const SET358: { busy: ((f: (s: Record<string, number>) => Record<string, number>) => void) | null; err: ((m: string) => void) | null } = { busy: null, err: null };
const step358 = (id: string, k: number | null) => SET358.busy?.((s) => { const o = { ...s }; if (k == null) delete o[id]; else o[id] = k; return o; });
async function follow358(a: Asset, jobId: string, failMsg: string) {
  if (FOL358.has(jobId)) return; FOL358.add(jobId);
  try {
    const done = await waitJob(jobId, (x) => step358(a.id, !x.progress && (x.status === "rendering" || x.status === "queued") ? -1 : 0.25 + 0.75 * Math.min(0.95, (x.progress || 0) / 100)));   // -1: being made on the server (no percent)
    const url = (done as unknown as { url?: string }).url || done.resultUrl;   // (the job's answer carries `url`)
    if (done.status !== "done" || !url) throw new Error(done.error || failMsg);
    if (editor.project.assets[a.id]) { editor.run("120 fps", (d) => { if (d.assets[a.id]) d.assets[a.id].smooth120 = serverPath(url) || url; }); autosave(); }
  } catch (e) { SET358.err?.(((e as Error).message || failMsg) + " · " + a.name); }
  finally { FOL358.delete(jobId); step358(a.id, null); }
}
const RUN358 = new Map<string, string>();   // video → the job making its copy now
type J358 = { id: string; status: string; f357?: string; url?: string | null; created?: number | string };
export function Smooth120({ fps }: { fps: number }) {
  const { t } = useTranslation(); useEditorVersion(); const p = editor.project;
  const [rates, setRates] = useState<Record<string, number | null>>({}); const [busy, setBusy] = useState<Record<string, number>>({}); const [err, setErr] = useState(""); const [cost, setCost] = useState<number | null>(null);
  SET358.busy = setBusy; SET358.err = setErr;
  useEffect(() => () => { SET358.busy = null; SET358.err = null; }, []);
  const vids = videosUsed357(p);
  useEffect(() => { let on = true; (async () => { for (const a of vids) { if (!on) return; if (rates[a.id] !== undefined) continue; const r = await fpsOf357(a); if (on) setRates((s) => ({ ...s, [a.id]: r })); } })(); return () => { on = false; }; }, [vids.map((a) => a.id).join()]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void api.quote({ kind: "finish", meta: { tool: "interp", fps: 120 } }).then((r) => setCost(r.cost)).catch(() => setCost(null)); }, []);
  // (v358) the copies started before: a finished one goes on its video, one being made shows (and is followed) here
  useEffect(() => { if (fps < 100 || !vids.length) return; void api.jobs().then((js) => {
    const mine = (js as unknown as J358[]).filter((j) => j.f357).sort((x, y) => +new Date(y.created || 0) - +new Date(x.created || 0));
    for (const a of vids) { const j = mine.find((x) => x.f357 === a.id); if (!j) continue;
      if (j.status === "done" && j.url && !editor.project.assets[a.id]?.smooth120) { editor.run("120 fps", (d) => { if (d.assets[a.id]) d.assets[a.id].smooth120 = serverPath(j.url!) || j.url!; }); autosave(); }
      else if (j.status === "queued" || j.status === "rendering") { RUN358.set(a.id, j.id); step358(a.id, -1); void follow358(a, j.id, t("f357.fail")).finally(() => RUN358.delete(a.id)); } }
  }); }, [fps, vids.map((a) => a.id).join()]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (fps < 100 || !vids.length) return null;
  const need = vids.filter((a) => !a.smooth120 && (rates[a.id] == null || rates[a.id]! < 100));
  const smooth = async (a: Asset) => {
    if (busy[a.id] != null || RUN358.has(a.id)) return; setErr(""); setBusy((s) => ({ ...s, [a.id]: 0 }));
    try {
      let src = serverPath(a.src); if (!src) { const up = await uploadAsset(a, (k) => setBusy((s) => ({ ...s, [a.id]: k * 0.25 }))); src = up ? serverPath(up) || up : null; if (up) { editor.run("uploaded", (d) => { if (d.assets[a.id]) d.assets[a.id].src = up; }); editor.past.pop(); } }
      if (!src) throw new Error(t("f357.signIn"));
      // (v358) a cut-out (picture on top, its mask below) is made half by half, so neither half bleeds into the other
      const j = await api.startJob({ kind: "finish", title: "120 fps · " + a.name, prompt: "", meta: { tool: "interp", fps: 120, sourceUrl: src, isVideo: true, f357: a.id, ...(a.alpha === "stacked" ? { stacked358: true } : {}) } });
      RUN358.set(a.id, j.id); await follow358(a, j.id, t("f357.fail")); RUN358.delete(a.id);
    } catch (e) { setErr(((e as Error).message || t("f357.fail")) + " · " + a.name); setBusy((s) => { const o = { ...s }; delete o[a.id]; return o; }); }
  };
  const all = async () => { for (const a of need) await smooth(a); };
  return (
    <div className="f357" data-testid="f357">
      <p className="hint"><Icon name="film2" size={14} /> {t("f357.what")}</p>
      <ul className="f357l">{vids.map((a) => { const r = rates[a.id], b = busy[a.id];
        return <li key={a.id} data-testid={"f357-" + a.id}><span className="n" dir="auto">{a.name}</span>
          <span className="r" dir="ltr">{r == null ? (r === null ? "?" : "…") : r + " fps"}</span>
          <span className="s">{a.smooth120 ? <b className="ok">{t("f357.ready")}</b> : b != null ? (b < 0 ? <i className="bar ind" title={t("f357.making")}><i /></i> : <i className="bar"><i style={{ width: Math.round(b * 100) + "%" }} /></i>) : r != null && r >= 100 ? <b className="ok">{t("f357.already")}</b> : <button type="button" className="linkbtn" onClick={() => void smooth(a)} data-testid={"f357-go-" + a.id}>{t("f357.one")}</button>}</span></li>; })}</ul>
      {need.length > 0 && api.me.signedIn && <Btn icon="sparkle" onClick={() => void all()} disabled={Object.keys(busy).length > 0} testid="f357-all">{t("f357.all", { n: need.length })}{cost ? t("f357.cost", { n: cost * need.length }) : ""}</Btn>}
      {need.length > 0 && !api.me.signedIn && <p className="hint motionnote">{t("f357.signIn")}</p>}
      {need.length > 0 && <p className="hint">{t("f357.without")}</p>}
      {err && <p className="err" role="alert">{err}</p>}
    </div>
  );
}
