// (v297) AI voice-over in nooi Studio (Audio): type what is said, pick a voice, hear its sample, see the price, and the spoken
// file lands on an audio track at the playhead. The words are made by the site's own natural-voice tool (/v1/voice/natural:
// written for the ear, the voice engine the owner connected, polished to a room sound) — the same tool the Voice page uses.
// "Name: line" lines become speakers (two people in one take); "(laughs)" style cues are kept as the engine's audio tags.
import { useTranslation } from "react-i18next";
import { useEffect, useRef, useState } from "react";
import { Btn, Icon } from "@nooi/ui";
import { editor, toast, useUI, useEditorVersion } from "../state";
import * as A from "../actions";
import { api } from "../api";
import { at } from "../site";
import { importFiles, sitePath } from "../media/library";
import { speakerLines } from "@nooi/editor-core";
import { scriptCaptions } from "./Auto";
import { ClonePanel, LipsRow, useClones } from "./Voice327";   // (v327) cloned voices · lips that follow the voice

type V = { id: string; name: string; gender: string; age?: string; tone?: string; sample?: string };
type DV = { id: string; name: string; nameAr: string; gender: string; age: string; dialect: string; sample: string | null };
type Lib = { ready: boolean; voices: V[]; per900: number; staff: boolean; dialectVoices?: DV[] };
const AR = /[؀-ۿ]/;
// (v326) the Arabic dialect the words are written and spoken in — server lib/voice.js DIALECTS
const DIALECTS = ["najdi", "hijazi", "gulf", "egy", "lev", "msa"];

/** "Name: words" lines → speakers (v302: in editor-core; "Firstly:", "أولاً:", "Step 2:" are labels said aloud, not names) */
export const linesOf = speakerLines;

export function AiVoice() {
  const { t } = useTranslation(); const lang = useUI((s) => s.lang);
  const [lib, setLib] = useState<Lib | null>(null); const [err, setErr] = useState(""); const [text, setText] = useState("");
  const [v, setV] = useState<string[]>(["", ""]); const [busy, setBusy] = useState(""); const [caps, setCaps] = useState(true); const [dia, setDia] = useState(() => localStorage.getItem("nooi.dia326") || "najdi"); const audio = useRef<HTMLAudioElement | null>(null);
  useEditorVersion(); const [clones, reloadClones] = useClones(); const [lastVo, setLastVo] = useState<string | null>(null);
  const selAudio = A.selected().find((c) => c.type === "media" && editor.project.assets[(c as { asset: string }).asset]?.kind === "audio")?.id || null;
  const voId = selAudio || (lastVo && editor.project.tracks.some((tr) => tr.clips.some((c) => c.id === lastVo)) ? lastVo : null);
  useEffect(() => { let on = true;
    if (!api.online) { setErr("off"); return; }
    api.req<Lib>("/v1/voice/natural?lang=" + (lang === "ar" ? "ar" : "en")).then((r) => { if (on) { setLib(r); if (!r.ready) setErr("engine"); } })
      .catch((e: { status?: number }) => { if (on) setErr(e.status === 401 || e.status === 403 ? "sign" : "off"); });
    return () => { on = false; audio.current?.pause(); }; }, [lang]);
  const { lines, who } = linesOf(text); const chars = lines.reduce((s, x) => s + x.text.length, 0);
  const cost = !lib ? 0 : chars ? Math.max(1, Math.ceil(chars / 900 * (lib.per900 || 0))) : 0;
  const speakers = Math.max(1, who.length);
  const arab = AR.test(text) || (!text && lang === "ar"), dvs = arab && dia !== "msa" ? (lib?.dialectVoices || []).filter((x) => x.dialect === dia) : [];   // (v328)
  const hear = async (id: string) => {
    if (!id) return; if (id.startsWith("dz:")) { audio.current?.pause(); setBusy("hear:" + id);   // (v328) a native voice of the dialect (made once the first time)
      try { const r = await api.req<{ url: string }>("/v1/voice/sample", { json: { d328: id } }); const el = new Audio(at(r.url)); audio.current = el; await el.play(); }
      catch (e) { toast((lang === "ar" && (e as { errorAr?: string }).errorAr) || (e as Error).message, "warn"); } finally { setBusy(""); } return; }
    if (id.startsWith("cv_")) { audio.current?.pause(); setBusy("hear:" + id);   // (v327) a cloned voice
      try { const r = await api.req<{ url: string }>(`/v1/voice/clones327/${id}/sample`, { json: { lang: AR.test(text) || lang === "ar" ? "ar" : "en" } }); const el = new Audio(at(r.url)); audio.current = el; await el.play(); }
      catch (e) { toast((lang === "ar" && (e as { errorAr?: string }).errorAr) || (e as Error).message, "warn"); } finally { setBusy(""); } return; } audio.current?.pause(); setBusy("hear:" + id);
    try { const r = await api.req<{ url: string }>("/v1/voice/sample", { json: { id, lang: AR.test(text) || lang === "ar" ? "ar" : "en", dialect: AR.test(text) || lang === "ar" ? dia : undefined } });
      const el = new Audio(at(r.url)); audio.current = el; await el.play(); }
    catch (e) { toast((lang === "ar" && (e as { errorAr?: string }).errorAr) || (e as Error).message, "warn"); } finally { setBusy(""); } };
  const make = async () => {
    if (!lines.length) { toast(t("vx.empty"), "info"); return; }
    setBusy("make"); const start = A.now();
    try {
      const voices: Record<string, string> = {}; v.slice(0, speakers).forEach((id, i) => { if (id) voices[i] = id; });
      const r = await api.req<{ url: string; dur: number; cost: number; lines?: { text: string }[] }>("/v1/voice/natural", { json: { lines: lines.map((x) => ({ text: x.text, speaker: x.speaker })), lang: AR.test(text) ? "ar" : undefined, dialect: AR.test(text) ? dia : undefined, voices, tags: true } });
      const b = await (await fetch(at(r.url))).blob(); const name = (lines[0].text.slice(0, 28) || t("vx.name")) + ".mp3";
      const f = new File([b], name, { type: b.type || "audio/mpeg" });
      const im = await importFiles([f], null, (x) => A.addAssets([x])); const a = im.assets[0] ? editor.project.assets[im.assets[0].id] || im.assets[0] : null;
      let capMsg = "";
      if (a) { const said = (r.lines && r.lines.length === lines.length ? r.lines.map((x) => String(x.text || "").replace(/\[[^\]]*\]/g, "").replace(/\s+/g, " ").trim()) : lines.map((x) => x.text)).join("\n");   // (v326) the words really spoken (rewritten in the dialect)
        A.run("ai voice", (p) => { const x = p.assets[a.id]; if (x) { if (r.url && /^\/media\//.test(sitePath(r.url))) x.src = sitePath(r.url); x.script = said; } });   // (v300) the words kept for captions; (v301) the server's copy is the file — it isn't uploaded again when saved to the account
        A.addAsset(editor.project.assets[a.id] || a, start);
        const cl = editor.project.tracks.flatMap((tr) => tr.clips).find((c) => c.type === "media" && c.asset === a.id && Math.abs(c.start - start) < 0.01);
        if (cl) setLastVo(cl.id);
        if (caps && cl) capMsg = await scriptCaptions((k, o) => t(k, o), cl.id); }
      toast(t("vx.added", { s: Math.round(r.dur || 0) }) + (r.cost ? " · " + t("vx.paid", { n: r.cost }) : "") + (capMsg ? " · " + capMsg : ""), "ok"); void api.refresh();
    } catch (e) { toast((lang === "ar" && (e as { errorAr?: string }).errorAr) || (e as Error).message, "warn"); } finally { setBusy(""); } };
  if (err && err !== "engine") return <div className="vx297" data-testid="ai-voice"><p className="hint">{t(err === "sign" ? "vx.sign" : "vx.off")}</p></div>;
  return <div className="vx297" data-testid="ai-voice">
    <textarea className="ns-input" dir="auto" rows={4} value={text} placeholder={t("vx.ph")} onChange={(e) => setText(e.target.value)} data-testid="vx-text" />
    {err === "engine" && <p className="hint">{t("vx.engine")}</p>}
    {lib && Array.from({ length: speakers }, (_, i) => <div className="row vxr" key={i}>
      <span className="vxw">{who[i] || t("vx.voice")}</span>
      <select value={v[i] || ""} onChange={(e) => setV((o) => { const n = [...o]; n[i] = e.target.value; return n; })} data-testid={"vx-voice-" + i}>
        <option value="">{dvs.length ? t("vx.autoDia") : t("vx.auto")}</option>
        {dvs.length > 0 && <optgroup label={t("vx.diaVoices")}>{dvs.map((x) => <option key={x.id} value={x.id}>{lang === "ar" ? x.nameAr : x.name} · {t("vx.g." + (x.gender === "female" ? "f" : "m"))}{x.age === "young" ? " · " + t("vx.young") : ""}</option>)}</optgroup>}
        {clones && clones.clones.length > 0 && <optgroup label={t("cl.title")}>{clones.clones.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>}
        {lib.voices.map((x) => <option key={x.id} value={x.id}>{x.name} · {t("vx.g." + (x.gender === "female" ? "f" : x.gender === "male" ? "m" : "n"))}{x.tone ? " · " + t("vx.tone." + x.tone, { defaultValue: x.tone }) : ""}</option>)}
      </select>
      <Btn icon={busy === "hear:" + v[i] ? "pause" : "play"} ghost disabled={!v[i] || !!busy} label={t("vx.hear")} onClick={() => void hear(v[i])} testid={"vx-hear-" + i} />
    </div>)}
    {lib && (AR.test(text) || (!text && lang === "ar")) && <div className="row vxr"><span className="vxw">{t("vx.dialect")}</span>
      <select value={dia} onChange={(e) => { setDia(e.target.value); localStorage.setItem("nooi.dia326", e.target.value); setV((o) => o.map((x) => (x.startsWith("dz:") ? "" : x))); }} data-testid="vx-dialect">
        {DIALECTS.map((d) => <option key={d} value={d}>{t("vx.d." + d)}</option>)}</select></div>}
    {lib && AR.test(text) && <p className="hint">{t("vx.dhint")}</p>}
    <p className="hint">{t("vx.hint")}</p>
    <label className="row vxcap"><input type="checkbox" checked={caps} onChange={(e) => setCaps(e.target.checked)} data-testid="vx-caps" /><span>{t("vx.caps")}</span></label>
    <div className="row"><Btn icon="mic" primary disabled={!!busy || !lines.length || err === "engine"} onClick={() => void make()} testid="vx-make">
      {busy === "make" ? t("auto.working") : t("vx.make")}{cost ? <span className="vxc"> · <Icon name="sparkle" size={14} />{cost}{lib?.staff ? " · " + t("vx.free") : ""}</span> : null}</Btn></div>
    <span className="ns-lbl">{t("lp.title")}</span>
    <LipsRow audioId={voId} />
    <ClonePanel data={clones} reload={reloadClones} onMade={(id) => setV((o) => { const n = [...o]; n[0] = id; return n; })} />
  </div>;
}
