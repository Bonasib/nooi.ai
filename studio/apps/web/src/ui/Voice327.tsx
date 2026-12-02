// (v327) Lips that follow a voice-over, and the customer's own cloned voice — in Audio → AI voice-over.
// Lips: the video under a voice-over shows a person saying other words; a voice laid over it can't move the mouth. "Match the
// lips" sends the seconds of video under the voice + the voice to the site's lip-sync engine (lib/voice327.js /v1/lips327) and
// puts the redrawn shot over the original for exactly that time, muted (the voice-over clip stays the sound).
// Cloning: a 10 s – 5 min recording of one person (consent ticked) → a voice in the voice list (lib/voice327.js).
import { useTranslation } from "react-i18next";
import { useEffect, useRef, useState } from "react";
import { Btn, Icon } from "@nooi/ui";
import * as C from "@nooi/editor-core";
import type { MediaClip } from "@nooi/editor-core";
import { editor, toast } from "../state";
import * as A from "../actions";
import { api } from "../api";
import { at } from "../site";
import { importFiles, serverPath, uploadAsset } from "../media/library";
import { waitJob } from "./AIPanel";

export type Clone = { id: string; name: string; engine: string; at: number; gender?: string | null };
export type Clones = { clones: Clone[]; engine: string | null; max: number; left: number; price: number; staff: boolean };
type T = (k: string, o?: Record<string, unknown>) => string;
const errOf = (e: unknown, lang: string) => (lang === "ar" && (e as { errorAr?: string }).errorAr) || (e as Error).message;

// the video clip under an audio clip (the one that covers most of its time), and the part they share
export function lipsTarget(audioId: string) {
  const p = editor.project, fa = C.findClip(p, audioId); if (!fa || fa.clip.type !== "media") return null;
  const au = fa.clip as MediaClip, t0 = au.start, t1 = au.start + au.dur; let best: { v: MediaClip; s: number; e: number } | null = null;
  for (const tr of p.tracks) if (tr.kind === "video" && !tr.hidden) for (const c of tr.clips) {
    if (c.type !== "media" || p.assets[(c as MediaClip).asset]?.kind !== "video") continue;
    const s = Math.max(t0, c.start), e = Math.min(t1, c.start + c.dur); if (e - s < 1) continue;
    if (!best || e - s > best.e - best.s) best = { v: c as MediaClip, s, e };
  }
  return best ? { audio: au, ...best } : null;
}
async function onServer(assetId: string): Promise<string | null> {
  const a = editor.project.assets[assetId]; if (!a) return null; const s = serverPath(a.src); if (s) return s;
  const up = await uploadAsset(a); if (!up) return null; const sp = serverPath(up) || up;
  editor.run("uploaded", (d) => { if (d.assets[assetId]) d.assets[assetId].src = sp; }); editor.past.pop(); return sp;
}
export async function matchLips(t: T, lang: string, audioId: string, onStep?: (s: string) => void) {
  const g = lipsTarget(audioId); if (!g) { toast(t("lp.noVideo"), "info"); return false; }
  if (Math.abs((g.v.speed || 1) - 1) > 0.01 || Math.abs((g.audio.speed || 1) - 1) > 0.01) { toast(t("lp.speed"), "info"); return false; }
  onStep?.("up"); const video = await onServer(g.v.asset), audio = await onServer(g.audio.asset);
  if (!video || !audio) { toast(t("lp.upload"), "warn"); return false; }
  const from = g.v.in + (g.s - g.v.start), aFrom = g.audio.in + (g.s - g.audio.start), len = g.e - g.s;
  onStep?.("send");
  const j = await api.req<{ id: string }>("/v1/lips327", { json: { video, from, to: from + len, audio, aFrom, aTo: aFrom + len, title: t("lp.title") } });
  onStep?.("wait"); const r = await waitJob(j.id, () => onStep?.("wait"));
  if (r.status !== "done") throw Object.assign(new Error((r as unknown as { error?: string }).error || t("lp.fail")), { errorAr: (r as unknown as { errorAr?: string }).errorAr });
  const url = (r as unknown as { url?: string }).url || r.resultUrl; if (!url) throw new Error(t("lp.fail"));
  const b = await (await fetch(at(url))).blob(); const f = new File([b], t("lp.title") + ".mp4", { type: b.type || "video/mp4" });
  const im = await importFiles([f]); const na = im.assets[0]; if (!na) throw new Error(t("lp.fail"));
  const src = (serverPath(url) || url);
  A.run("lips", (p) => {
    p.assets[na.id] = { ...na, src };
    const below = C.findClip(p, g.v.id); const vids = p.tracks.filter((tr) => tr.kind === "video");
    const i = below ? vids.indexOf(below.track) : -1;   // a free video track above the original, else a new one on top
    const tr = vids.slice(0, Math.max(0, i)).reverse().find((x) => !x.locked && !C.overlaps(x, g.s, g.e)) || C.addTrack(p, "video", 0);
    const nc = C.addAssetClip(p, p.assets[na.id], g.s, tr.id) as MediaClip;
    nc.in = 0; nc.dur = Math.min(len, na.duration || len); nc.muted = true;
    nc.transform = JSON.parse(JSON.stringify(g.v.transform)); if (g.v.color) nc.color = JSON.parse(JSON.stringify(g.v.color)); if (g.v.fillBg) nc.fillBg = g.v.fillBg;
  });
  void api.refresh(); return true;
}

export function LipsRow({ audioId }: { audioId: string | null }) {
  const { t, i18n } = useTranslation(); const [cost, setCost] = useState<number | null>(null); const [st, setSt] = useState("");
  const g = audioId ? lipsTarget(audioId) : null;
  useEffect(() => { if (!g) return; let on = true; api.quote({ kind: "lipsync" }).then((r) => on && setCost(r.cost)).catch(() => on && setCost(null)); return () => { on = false; }; }, [audioId, !!g]);
  if (!audioId) return <p className="hint lp327h" data-testid="lp-why">{t("lp.why")}</p>;
  if (!g) return <p className="hint lp327h" data-testid="lp-none">{t("lp.noVideo")}</p>;
  const go = async () => { setSt("up");
    try { const ok = await matchLips(t as T, i18n.language, audioId, setSt); if (ok) toast(t("lp.done"), "ok"); }
    catch (e) { toast(errOf(e, i18n.language), "warn"); } finally { setSt(""); } };
  return <div className="lp327" data-testid="lp-row">
    <p className="hint">{t("lp.why")}</p>
    <Btn icon="sparkle" disabled={!!st} onClick={() => void go()} testid="lp-go">
      {st ? t("lp.st." + st) : t("lp.go", { s: Math.round(g.e - g.s) })}{!st && cost ? <span className="vxc"> · <Icon name="sparkle" size={14} />{cost}</span> : null}</Btn>
  </div>;
}

// ---- cloned voices
export function useClones(): [Clones | null, () => void] {
  const [c, setC] = useState<Clones | null>(null);
  const load = () => { if (!api.online) return; api.req<Clones>("/v1/voice/clones327").then(setC).catch(() => setC(null)); };
  useEffect(load, []); return [c, load];
}
export function ClonePanel({ data, reload, onMade }: { data: Clones | null; reload: () => void; onMade: (id: string) => void }) {
  const { t, i18n } = useTranslation(); const [open, setOpen] = useState(false); const [name, setName] = useState(""); const [gender, setGender] = useState("");
  const [file, setFile] = useState<Blob | null>(null); const [fname, setFname] = useState(""); const [ok, setOk] = useState(false); const [busy, setBusy] = useState("");
  const rec = useRef<MediaRecorder | null>(null); const [secs, setSecs] = useState(0); const audio = useRef<HTMLAudioElement | null>(null);
  if (!data) return null;
  const record = async () => {
    if (rec.current) { rec.current.stop(); return; }
    try { const s = await navigator.mediaDevices.getUserMedia({ audio: true }); const m = new MediaRecorder(s); const parts: Blob[] = []; const t0 = Date.now();
      const tick = setInterval(() => { const k = Math.round((Date.now() - t0) / 1000); setSecs(k); if (k >= 90) m.stop(); }, 250);
      m.ondataavailable = (e) => parts.push(e.data);
      m.onstop = () => { clearInterval(tick); s.getTracks().forEach((x) => x.stop()); rec.current = null; const b = new Blob(parts, { type: m.mimeType || "audio/webm" }); setFile(b); setFname(t("cl.recorded", { s: Math.round((Date.now() - t0) / 1000) })); setBusy(""); };
      rec.current = m; m.start(); setBusy("rec"); setSecs(0); }
    catch { toast(t("cl.mic"), "warn"); } };
  const make = async () => {
    if (!file) return; setBusy("make");
    try { const url = await api.upload(file, (fname && /\.\w+$/.test(fname) ? fname : "voice.webm"));
      const r = await api.req<{ clone: Clone; cost: number }>("/v1/voice/clones327", { json: { url, name: name.trim() || t("cl.mine"), gender: gender || undefined, consent: ok } });
      toast(t("cl.done", { n: r.clone.name }) + (r.cost ? " · " + t("vx.paid", { n: r.cost }) : ""), "ok"); setOpen(false); setFile(null); setFname(""); setName(""); setOk(false); reload(); onMade(r.clone.id); void api.refresh(); }
    catch (e) { toast(errOf(e, i18n.language), "warn"); } finally { setBusy(""); } };
  const hear = async (id: string) => { audio.current?.pause(); setBusy("hear:" + id);
    try { const r = await api.req<{ url: string }>(`/v1/voice/clones327/${id}/sample`, { json: { lang: i18n.language === "ar" ? "ar" : "en" } }); const el = new Audio(at(r.url)); audio.current = el; await el.play(); }
    catch (e) { toast(errOf(e, i18n.language), "warn"); } finally { setBusy(""); } };
  const del = async (id: string) => { try { await api.req(`/v1/voice/clones327/${id}`, { method: "DELETE" }); reload(); } catch (e) { toast(errOf(e, i18n.language), "warn"); } };
  return <div className="cl327" data-testid="clones">
    <div className="row cl327h"><span className="ns-lbl">{t("cl.title")}</span>
      {data.engine && <Btn icon={open ? "close" : "plus"} ghost onClick={() => setOpen(!open)} testid="cl-open">{open ? t("cl.cancel") : t("cl.new")}</Btn>}</div>
    {!data.engine && <p className="hint">{t("cl.off")}</p>}
    {data.clones.map((c) => <div className="row cl327r" key={c.id} data-testid={"cl-" + c.id}>
      <Icon name="mic" size={16} /><span className="cl327n">{c.name}</span>
      <Btn icon={busy === "hear:" + c.id ? "pause" : "play"} ghost label={t("vx.hear")} disabled={!!busy} onClick={() => void hear(c.id)} />
      <Btn icon="trash" ghost label={t("cl.del")} onClick={() => void del(c.id)} testid={"cl-del-" + c.id} /></div>)}
    {open && <div className="cl327f">
      <p className="hint">{t("cl.how")}</p>
      <input className="ns-input" value={name} placeholder={t("cl.name")} onChange={(e) => setName(e.target.value)} data-testid="cl-name" />
      <select value={gender} onChange={(e) => setGender(e.target.value)} data-testid="cl-gender"><option value="">{t("cl.g")}</option><option value="male">{t("vx.g.m")}</option><option value="female">{t("vx.g.f")}</option></select>
      <div className="row cl327b">
        <label className="ns-btn ghost cl327up"><Icon name="upload" size={16} /><span>{t("cl.file")}</span>
          <input type="file" accept="audio/*,video/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) { setFile(f); setFname(f.name); } }} data-testid="cl-file" /></label>
        <Btn icon={busy === "rec" ? "pause" : "mic"} ghost onClick={() => void record()} testid="cl-rec">{busy === "rec" ? t("cl.stop", { s: secs }) : t("cl.rec")}</Btn></div>
      {fname && <p className="hint" data-testid="cl-picked">{fname}</p>}
      <label className="row vxcap"><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} data-testid="cl-ok" /><span>{t("cl.consent")}</span></label>
      <Btn icon="sparkle" primary disabled={!file || !ok || !!busy || data.left < 1} onClick={() => void make()} testid="cl-make">
        {busy === "make" ? t("auto.working") : t("cl.make")}{data.price ? <span className="vxc"> · <Icon name="sparkle" size={14} />{data.price}</span> : data.staff ? " · " + t("vx.free") : null}</Btn>
      {data.left < 1 && <p className="hint">{t("cl.full", { n: data.max })}</p>}
    </div>}
  </div>;
}
