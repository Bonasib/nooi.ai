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

export function Smooth120({ fps }: { fps: number }) {
  const { t } = useTranslation(); useEditorVersion(); const p = editor.project;
  const [rates, setRates] = useState<Record<string, number | null>>({}); const [busy, setBusy] = useState<Record<string, number>>({}); const [err, setErr] = useState(""); const [cost, setCost] = useState<number | null>(null);
  const vids = videosUsed357(p);
  useEffect(() => { let on = true; (async () => { for (const a of vids) { if (!on) return; if (rates[a.id] !== undefined) continue; const r = await fpsOf357(a); if (on) setRates((s) => ({ ...s, [a.id]: r })); } })(); return () => { on = false; }; }, [vids.map((a) => a.id).join()]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void api.quote({ kind: "finish", meta: { tool: "interp", fps: 120 } }).then((r) => setCost(r.cost)).catch(() => setCost(null)); }, []);
  if (fps < 100 || !vids.length) return null;
  const need = vids.filter((a) => !a.smooth120 && (rates[a.id] == null || rates[a.id]! < 100));
  const smooth = async (a: Asset) => {
    if (busy[a.id] != null) return; setErr(""); setBusy((s) => ({ ...s, [a.id]: 0 }));
    try {
      let src = serverPath(a.src); if (!src) { const up = await uploadAsset(a, (k) => setBusy((s) => ({ ...s, [a.id]: k * 0.25 }))); src = up ? serverPath(up) || up : null; if (up) { editor.run("uploaded", (d) => { if (d.assets[a.id]) d.assets[a.id].src = up; }); editor.past.pop(); } }
      if (!src) throw new Error(t("f357.signIn"));
      const j = await api.startJob({ kind: "finish", title: "120 fps · " + a.name, prompt: "", meta: { tool: "interp", fps: 120, sourceUrl: src, isVideo: true, f357: a.id } });
      const done = await waitJob(j.id, (x) => setBusy((s) => ({ ...s, [a.id]: !x.progress && (x.status === "rendering" || x.status === "queued") ? -1 : 0.25 + 0.75 * Math.min(0.95, (x.progress || 0) / 100) })));   // -1: being made on the server (no percent)
      const url = (done as unknown as { url?: string }).url || done.resultUrl;   // (the job's answer carries `url`)
      if (done.status !== "done" || !url) throw new Error(done.error || t("f357.fail"));
      editor.run("120 fps", (d) => { if (d.assets[a.id]) d.assets[a.id].smooth120 = serverPath(url) || url; }); autosave();
    } catch (e) { setErr(((e as Error).message || t("f357.fail")) + " · " + a.name); }
    finally { setBusy((s) => { const o = { ...s }; delete o[a.id]; return o; }); }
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
