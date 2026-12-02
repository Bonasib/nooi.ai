// (v328) The site's AI avatars in nooi Studio — the ready cast (30 people) and The Gatos (10 funny characters), each with a face and
// a voice. Pick one, hear it, and:
//  · make it talk: the words are spoken (in Arabic, in the dialect picked — a native voice of that dialect), then the face is made to
//    say them with the lip-sync engine, and the talking avatar lands on a video track at the playhead — full frame or in a corner;
//  · make it say a voice-over already on the timeline (the picked sound, or the last one made);
//  · put its picture on the timeline.
// The price is shown first; nothing is charged when it fails.
import { useTranslation } from "react-i18next";
import { useEffect, useRef, useState } from "react";
import { Btn, Icon, Seg } from "@nooi/ui";
import * as C from "@nooi/editor-core";
import type { MediaClip } from "@nooi/editor-core";
import { editor, toast, useEditorVersion, useUI } from "../state";
import * as A from "../actions";
import { api } from "../api";
import { at } from "../site";
import { importFiles, serverPath, uploadAsset } from "../media/library";
import { waitJob } from "./AIPanel";

export type Av = { id: string; name: [string, string]; country: [string, string]; gender: string; age: number; who: string; outfit: string; lang: string; kid: boolean; group: string | null;
  face: string | null; thumb: string | null; voice?: { id: string; name: string; gender: string; dialect?: string } };
const AR = /[؀-ۿ]/;
const DIAS = ["najdi", "hijazi", "gulf", "egy", "lev", "msa"];
let CACHE: Av[] | null = null;
export function useCast() {
  const [list, setList] = useState<Av[] | null>(CACHE);
  useEffect(() => { if (CACHE) return; let on = true; fetch(at("/v1/cast")).then((r) => r.json()).then((j: { items: Av[] }) => { const it = j.items || [];
    CACHE = [...it.filter((x) => x.group), ...it.filter((x) => !x.group && !x.kid), ...it.filter((x) => x.kid)]; if (on) setList(CACHE); }).catch(() => on && setList([])); return () => { on = false; }; }, []);
  return list;
}
const nameOf = (a: Av, lang: string) => (lang === "ar" ? a.name[1] : a.name[0]);
const rel = (u: string) => serverPath(u) || u;
const errOf = (e: unknown, lang: string) => (lang === "ar" && (e as { errorAr?: string }).errorAr) || (e as Error).message;
async function audioOnServer(id: string): Promise<string | null> {
  const a = editor.project.assets[id]; if (!a) return null; const s = serverPath(a.src); if (s) return s;
  const up = await uploadAsset(a); if (!up) return null; const sp = serverPath(up) || up;
  editor.run("uploaded", (d) => { if (d.assets[id]) d.assets[id].src = sp; }); editor.past.pop(); return sp;
}
// the talking video → a video track at t (a free one, or a new one on top); corner = a small picture in the bottom corner
function placeTalk(url: string, name: string, t: number, dur: number, corner: boolean) {
  return (async () => {
    const b = await (await fetch(at(url))).blob(); const f = new File([b], name + ".mp4", { type: b.type || "video/mp4" });
    const im = await importFiles([f]); const na = im.assets[0]; if (!na) return null; let id: string | null = null;
    A.run("ai avatar", (p) => {
      p.assets[na.id] = { ...na, src: serverPath(url) || url };
      const len = Math.min(dur || na.duration || 5, na.duration || dur || 5);
      const tr = p.tracks.filter((x) => x.kind === "video" && !x.locked).find((x) => !C.overlaps(x, t, t + len)) || C.addTrack(p, "video", 0);
      const nc = C.addAssetClip(p, p.assets[na.id], t, tr.id) as MediaClip; nc.in = 0; nc.dur = len; id = nc.id;
      if (corner) { nc.transform.scale = 0.36; nc.transform.x = 0.3; nc.transform.y = 0.28; }
    });
    return id;
  })();
}

export function AvatarsPanel() {
  const { t } = useTranslation(); const lang = useUI((s) => s.lang); useEditorVersion();
  const cast = useCast(); const [sel, setSel] = useState<string>(""); const [words, setWords] = useState(""); const [dia, setDia] = useState(() => localStorage.getItem("nooi.dia326") || "najdi");
  const [corner, setCorner] = useState<"full" | "corner">("corner"); const [busy, setBusy] = useState(""); const [cost, setCost] = useState<number | null>(null); const [per900, setPer] = useState(0); const audio = useRef<HTMLAudioElement | null>(null);
  const av = cast?.find((x) => x.id === sel) || null;
  useEffect(() => { let on = true; api.quote({ kind: "lipsync" }).then((r) => on && setCost(r.cost)).catch(() => on && setCost(null));
    api.req<{ per900: number }>("/v1/voice/natural?lang=ar").then((r) => on && setPer(r.per900 || 0)).catch(() => {}); return () => { on = false; audio.current?.pause(); }; }, []);
  const voSel = A.selected().find((c) => c.type === "media" && editor.project.assets[(c as MediaClip).asset]?.kind === "audio") as MediaClip | undefined;
  const hear = async () => { if (!av) return; audio.current?.pause(); setBusy("hear");
    try { const r = await api.req<{ url: string }>("/v1/voice/sample", { json: { cast: av.id } }); const el = new Audio(at(r.url)); audio.current = el; await el.play(); }
    catch (e) { toast(errOf(e, lang), "warn"); } finally { setBusy(""); } };
  const talk = async (fromAudio?: MediaClip) => {
    if (!av || !av.face) return; const t0 = fromAudio ? fromAudio.start : A.now();
    try {
      let lsA: string | null = null, dur = 0;
      if (fromAudio) { setBusy("up"); lsA = await audioOnServer(fromAudio.asset); dur = fromAudio.dur; if (!lsA) throw new Error(t("av.upload")); }
      else { if (!words.trim()) { toast(t("av.words"), "info"); return; } setBusy("voice");
        const arab = AR.test(words), voices: Record<string, string> = {}; if (!(arab && dia !== "msa") && av.voice?.id) voices[0] = av.voice.id;
        const r = await api.req<{ url: string; dur: number }>("/v1/voice/natural", { json: { lines: [{ text: words.trim(), speaker: 0 }], lang: arab ? "ar" : av.lang, dialect: arab ? dia : undefined, voices, gender: av.gender, tags: true } });
        lsA = rel(r.url); dur = r.dur; }
      setBusy("face"); const j = await api.startJob({ kind: "lipsync", title: nameOf(av, lang) + " · " + t("av.talks"), inputs: { lsV: rel(av.face), lsA }, meta: { av328: av.id, gender: av.gender } });
      const r = await waitJob(j.id, () => setBusy("face")); if (r.status !== "done") throw Object.assign(new Error((r as unknown as { error?: string }).error || t("av.fail")), { errorAr: (r as unknown as { errorAr?: string }).errorAr });
      const url = (r as unknown as { url?: string }).url || r.resultUrl; if (!url) throw new Error(t("av.fail"));
      setBusy("place"); const id = await placeTalk(url, nameOf(av, lang), t0, dur, corner === "corner");
      if (fromAudio && id) A.run("ai avatar", (p) => { const f = C.findClip(p, id!); if (f && f.clip.type === "media") (f.clip as MediaClip).muted = true; });   // the voice-over stays the sound
      toast(t("av.done", { name: nameOf(av, lang) }), "ok"); void api.refresh();
    } catch (e) { toast(errOf(e, lang), "warn"); } finally { setBusy(""); } };
  const addPic = async () => { if (!av?.face) return; setBusy("pic");
    try { const b = await (await fetch(at(av.face))).blob(); const im = await importFiles([new File([b], nameOf(av, lang) + ".jpg", { type: b.type || "image/jpeg" })]);
      const na = im.assets[0]; if (na) { A.addAsset(editor.project.assets[na.id] || na, A.now()); } } catch (e) { toast(errOf(e, lang), "warn"); } finally { setBusy(""); } };
  const voiceCost = words.trim() ? Math.max(1, Math.ceil(words.trim().length / 900 * per900)) : 0;
  if (!api.online) return <p className="hint">{t("ai.offline")}</p>;
  if (!cast) return <p className="hint">{t("av.loading")}</p>;
  const gatos = cast.filter((x) => x.group), people = cast.filter((x) => !x.group);
  return <div className="av328" data-testid="avatars-panel">
    <p className="hint">{t("av.hint")}</p>
    {[["gatos", gatos], ["people", people]].map(([k, list]) => (list as Av[]).length > 0 && <div key={k as string}>
      <span className="ns-lbl">{t("av." + k)}</span>
      <div className="av328g">{(list as Av[]).map((a) => <button key={a.id} type="button" className="av328t" aria-pressed={sel === a.id} title={a.who} onClick={() => setSel(a.id === sel ? "" : a.id)} data-testid={"av-" + a.id}>
        {a.thumb ? <img src={at(a.thumb)} alt="" loading="lazy" /> : <span className="av328ph"><Icon name="users" size={20} /></span>}
        <span dir="auto">{nameOf(a, lang)}</span></button>)}</div></div>)}
    {av && <div className="aicard av328c" data-testid="av-card">
      <div className="row av328h">{av.face && <img src={at(av.face)} alt="" />}<div><b dir="auto">{nameOf(av, lang)}</b><p className="hint" dir="auto">{lang === "ar" ? av.country[1] : av.country[0]}</p></div>
        <Btn icon={busy === "hear" ? "pause" : "play"} ghost disabled={!!busy} label={t("vx.hear")} onClick={() => void hear()} testid="av-hear" /></div>
      <span className="ns-lbl">{t("av.say")}</span>
      <textarea className="ns-input" dir="auto" rows={3} value={words} onChange={(e) => setWords(e.target.value)} placeholder={t("av.sayPh")} data-testid="av-words" />
      {AR.test(words) && <label className="ns-field"><span>{t("vx.dialect")}</span><select className="ns-input" value={dia} onChange={(e) => { setDia(e.target.value); localStorage.setItem("nooi.dia326", e.target.value); }} data-testid="av-dialect">
        {DIAS.map((d) => <option key={d} value={d}>{t("vx.d." + d)}</option>)}</select></label>}
      <Seg label={t("av.where")} value={corner} onChange={setCorner} options={[{ v: "corner", label: t("av.corner") }, { v: "full", label: t("av.full") }]} />
      <Btn icon="sparkle" primary disabled={!!busy || !words.trim() || !av.face} onClick={() => void talk()} testid="av-talk">
        {busy && busy !== "hear" && busy !== "pic" ? t("av.st." + busy) : t("av.talk")}{!busy && cost != null ? <span className="vxc"> · <Icon name="sparkle" size={14} />{cost + voiceCost}</span> : null}</Btn>
      {voSel && <Btn icon="mic" disabled={!!busy || !av.face} onClick={() => void talk(voSel)} testid="av-talk-vo">{t("av.talkVo", { s: Math.round(voSel.dur) })}{cost != null ? <span className="vxc"> · <Icon name="sparkle" size={14} />{cost}</span> : null}</Btn>}
      {!voSel && <p className="hint">{t("av.voHint")}</p>}
      <Btn icon="image" ghost disabled={!!busy || !av.face} onClick={() => void addPic()} testid="av-pic">{t("av.pic")}</Btn>
    </div>}
  </div>;
}
