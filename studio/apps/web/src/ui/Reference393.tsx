// (v393) Read a reference: a video you like is read on this device into its cuts, the length of its shots, its camera moves and its
// tempo — each cut with how sure it is, kept or refused by you. What is kept becomes markers, or your own clips are cut to the same
// rhythm (one undo step). Nothing of the reference's picture, words or layers is copied; soft dissolves aren't found.
import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ALL_FORMATS, BlobSource, CanvasSink, Input, UrlSource } from "mediabunny";
import { Btn, Icon } from "@nooi/ui";
import * as C from "@nooi/editor-core";
import type { Asset, RefFrame, RefMove, RefShot } from "@nooi/editor-core";
import { editor, toast, useProject } from "../state";
import * as A from "../actions";
import { decodeSound, fileOf, monoOf } from "../media/library";
import { at } from "../site";
import { mainTrack } from "./Auto";

const MAX = 180, FPS = 10, MOVE: Partial<Record<RefMove, string>> = { in: "zoomIn", out: "zoomOut", left: "panL", right: "panR", up: "panU", down: "panD", free: "handheld" };
async function framesOf(a: Asset, onStep: (k: number) => void, stop: () => boolean): Promise<RefFrame[]> {
  const src = a.src?.startsWith("local:") ? new BlobSource((await fileOf(a))!) : new UrlSource(at(a.src)); const inp = new Input({ source: src, formats: ALL_FORMATS }), vt = await inp.getPrimaryVideoTrack(); if (!vt) return [];
  const w = 96, h = Math.max(24, Math.min(170, Math.round((w * vt.displayHeight) / vt.displayWidth))), n = Math.max(2, Math.floor(Math.min(MAX, a.duration || 1) * FPS)), sink = new CanvasSink(vt, { width: w, height: h, fit: "fill", poolSize: 2 });
  const cv = new OffscreenCanvas(w, h), x = cv.getContext("2d", { willReadFrequently: true })!, out: RefFrame[] = []; let i = 0;
  for await (const f of sink.canvasesAtTimestamps(Array.from({ length: n }, (_, k) => (k + 0.25) / FPS))) { if (stop()) break; if (f) { x.drawImage(f.canvas as CanvasImageSource, 0, 0); const d = x.getImageData(0, 0, w, h).data, rgb = new Uint8Array(w * h * 3); for (let q = 0; q < w * h; q++) { rgb[q * 3] = d[q * 4]; rgb[q * 3 + 1] = d[q * 4 + 1]; rgb[q * 3 + 2] = d[q * 4 + 2]; } out.push({ t: i / FPS, w, h, rgb }); } i++; if (i % 10 === 0) onStep(i / n); }
  return out;
}
export function ReferenceCard() {
  const { t } = useTranslation(); const p = useProject(); const vids = Object.values(p.assets).filter((a) => a.kind === "video" && a.src && !a.offline && !a.unreadable && a.bin !== "matte");
  const [pick, setPick] = useState(""), [busy, setBusy] = useState(0), [r, setR] = useState<{ id: string; shots: RefShot[]; bpm: string } | null>(null), [no, setNo] = useState<Set<number>>(new Set()), [moves, setMoves] = useState(true); const stop = useRef(false);
  const id = vids.some((a) => a.id === pick) ? pick : vids[0]?.id || ""; const a = p.assets[id];
  // a refused cut joins its two shots
  const kept = useMemo(() => { const o: RefShot[] = []; for (const [i, s] of (r?.shots || []).entries()) { if (i && no.has(i)) o[o.length - 1] = { ...o[o.length - 1], end: s.end }; else o.push(s); } return o; }, [r, no]);
  const go = async () => {
    if (!a) return; stop.current = false; setBusy(0.01); setR(null); setNo(new Set());
    try { const f = await framesOf(a, (k) => setBusy(Math.max(0.01, k * 0.9)), () => stop.current); if (stop.current) return; if (f.length < 4) { toast(t("ref393.none"), "warn"); return; } await new Promise((ok) => setTimeout(ok, 20)); const shots = C.readReference(f);
      let bpm = ""; if (a.hasAudio !== false) { try { const b = await fileOf(a), ab = b && (await decodeSound(b)); if (ab) { const m = C.beatTrack(monoOf(ab), ab.sampleRate); if (m.beats.length > 8) bpm = m.tempos ? m.tempos.map((x) => Math.round(x.bpm)).join(" → ") : String(Math.round(m.bpm)); } } catch { /* no sound */ } }
      setR({ id: a.id, shots, bpm }); setNo(new Set(shots.map((s, i) => (i && s.conf < 0.5 ? i : -1)).filter((i) => i > 0)));
    } catch (e) { toast(t("ref393.none") + " " + String((e as Error).message || e).slice(0, 60), "warn"); } finally { setBusy(0); }
  };
  const marks = () => { A.run("reference cuts", (q) => { for (const s of kept.slice(1)) C.addMarker(q, s.start, t("ref393.cut"), "#7AD7FF"); }); toast(t("ref393.marked", { n: kept.length - 1 }), "ok"); };
  const rhythm = () => { const tr = mainTrack(editor.project), own = tr?.clips.filter((c) => c.type === "media" && c.asset !== r?.id).length || 0; if (!tr || !own) { toast(t("ref393.noClips"), "info"); return; } if (tr.locked) { toast(t("auto.r.locked"), "info"); return; } let n = 0;
    A.run("cut to the reference", (q) => { n = C.applyRhythm(q, tr.id, kept.map((s) => s.end - s.start)); if (moves) { const tk = q.tracks.find((x) => x.id === tr.id)!; [...tk.clips].sort((x, y) => x.start - y.start).forEach((c, i) => { const m = MOVE[kept[i % kept.length].move]; if (m && c.type === "media" && !["x", "y", "scale"].some((k) => (c.keyframes as Record<string, unknown[]>)[k]?.length)) Object.assign(c.keyframes, C.motionKeyframes(m, c)); }); } }); toast(t("ref393.cutDone", { n }), "ok"); };
  const len = (s: RefShot) => (s.end - s.start).toFixed(1) + "s", avg = kept.length ? kept.reduce((n, s) => n + s.end - s.start, 0) / kept.length : 0;
  return (<div className="autoc ref393" data-testid="ref393">
    <div className="autot"><Icon name="film" size={16} /><b>{t("ref393.title")}</b></div><p className="hint">{t("ref393.what")}</p>
    {!vids.length ? <p className="hint warnline">{t("ref393.empty")}</p> : <><label className="ns-field"><span>{t("ref393.pick")}</span><select className="ns-input" value={id} onChange={(e) => { setPick(e.target.value); setR(null); }} data-testid="ref-pick">{vids.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></label>
      {(a?.duration || 0) > MAX && <p className="hint">{t("ref393.long")}</p>}
      {busy ? <div className="row"><div className="aibusy" role="status"><span>{t("ref393.reading")} · {Math.round(busy * 100)}%</span><i style={{ width: Math.round(busy * 100) + "%" }} /></div><Btn icon="close" label={t("exp.cancel")} onClick={() => { stop.current = true; }} /></div> : <Btn icon="film" onClick={() => void go()} testid="ref-go">{t(r ? "ref393.again" : "ref393.go")}</Btn>}</>}
    {r && <div className="rev388" data-testid="ref-list"><b>{t("ref393.found", { n: kept.length, s: avg.toFixed(1) })}{r.bpm && " · " + r.bpm + " BPM"}</b>
      <div className="rfbar" aria-hidden="true">{kept.map((s, i) => <i key={i} style={{ flexGrow: Math.max(0.05, s.end - s.start) }} />)}</div>
      <ul>{r.shots.map((s, i) => <li key={i} className={no.has(i) ? "off" : ""}><label>{i ? <input type="checkbox" checked={!no.has(i)} onChange={() => setNo((o) => { const n = new Set(o); if (!n.delete(i)) n.add(i); return n; })} aria-label={t("ref393.keep", { t: s.start.toFixed(1) })} /> : <span className="rf0" />}<time dir="ltr">{s.start.toFixed(1)}</time></label><span>{len(s)} · {t("ref393.m." + s.move)}</span><em dir="ltr">{i ? Math.round(s.conf * 100) + "%" : ""}</em></li>)}</ul>
      <label className="row"><input type="checkbox" checked={moves} onChange={(e) => setMoves(e.target.checked)} /> {t("ref393.moves")}</label>
      <div className="row wrap378"><Btn primary icon="cut" onClick={rhythm} testid="ref-rhythm">{t("ref393.rhythm")}</Btn><Btn icon="marker" disabled={kept.length < 2} onClick={marks} testid="ref-marks">{t("ref393.marks")}</Btn></div></div>}
  </div>);
}
