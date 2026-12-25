// (v357) Real sounds from words (Audio): the studio's own music is played by simple synthesizers — fine for a beat, not for a
// piano, a violin or a crowd. Here the words go to nooi's AI sound engines (the music engine for a piece — instruments, mood,
// tempo — and the sound-effects engine for a crowd, a car, rain…), the price shown first; the file comes into the library and onto
// the timeline: music under the whole video from 0 with a fade at the end, a sound at the playhead on a free sound track.
import { useTranslation } from "react-i18next";
import { useEffect, useState } from "react";
import { Btn, Icon, Seg } from "@nooi/ui";
import * as C from "@nooi/editor-core";
import type { MediaClip } from "@nooi/editor-core";
import { api } from "../api";
import { editor, toast, useUI } from "../state";
import * as A from "../actions";
import { at } from "../site";
import { libFile, libFind, loadLib } from "../media/lib368";

type Kind = "music" | "sfx";
const IDEAS: Record<Kind, { en: string; ar: string }[]> = {
  music: [
    { en: "Cinematic solo piano with a warm violin, slow and emotional, no drums, real instruments", ar: "بيانو منفرد سينمائي مع كمان دافئ، بطيء وعاطفي، بلا طبول، آلات حقيقية" },
    { en: "Hopeful strings and piano building to a big cinematic finish, orchestral", ar: "وتريات وبيانو بأمل تتصاعد إلى نهاية سينمائية كبيرة، أوركسترا" },
    { en: "Calm acoustic piano, soft and intimate, a little room reverb", ar: "بيانو أكوستيك هادئ، ناعم وقريب، مع صدى غرفة خفيف" },
  ],
  sfx: [
    { en: "A small crowd murmuring in a busy street, people talking softly, realistic", ar: "همهمة حشد صغير في شارع مزدحم، أناس يتحدثون بهدوء، واقعي" },
    { en: "A car passing by fast on a city road, realistic engine and tyres", ar: "سيارة تمر بسرعة في طريق المدينة، صوت محرك وإطارات واقعي" },
    { en: "Footsteps on a wet street at night with light rain", ar: "خطوات على شارع مبتل ليلاً مع مطر خفيف" },
  ],
};
// the words → nooi's own sound that comes closest (English or Arabic)
const OWN357: [RegExp, string][] = [[/crowd|people|talk|chatter|murmur|street|حشد|ناس|أناس|همهم|شارع|زحام/i, "crowd"], [/applau|clap|تصفيق/i, "applause"], [/laugh|ضحك/i, "laugh"],
  [/car|engine|road|pass|سيار|محرك|طريق/i, "whoosh"], [/wind|sky|رياح|ريح|هواء/i, "wind"], [/heart|قلب/i, "heartbeat"], [/hit|impact|boom|ضرب|انفجار/i, "impact"]];
export const ownFor357 = (w: string) => (OWN357.find(([re]) => re.test(w)) || ["", ""])[1];
const LENS: Record<Kind, string[]> = { music: ["30", "60", "120"], sfx: ["3", "6", "10"] };

export function AiSound() {
  const { t } = useTranslation(); const lang = useUI((s) => s.lang);
  const [kind, setKind] = useState<Kind>("music"); const [words, setWords] = useState(""); const [len, setLen] = useState("30");
  const [cost, setCost] = useState<number | null>(null); const [busy, setBusy] = useState(""); const [me, setMe] = useState(api.me);
  useEffect(() => { void api.init().then(() => setMe({ ...api.me })); return api.on(() => setMe({ ...api.me })); }, []);
  useEffect(() => { setLen(LENS[kind][kind === "music" ? 0 : 1]); }, [kind]);
  useEffect(() => { let on = true; if (!me.signedIn) return; void api.quote({ kind, prompt: words || "x", dur: +len }).then((r) => on && setCost(r.cost)).catch(() => on && setCost(null)); return () => { on = false; }; }, [kind, len, me.signedIn, words]);
  if (!api.online) return <p className="hint" data-testid="as357-off">{t("as357.offline")}</p>;
  if (!me.signedIn) return <p className="hint" data-testid="as357-sign">{t("as357.signIn")}</p>;
  const make = async () => {
    const prompt = words.trim(); if (!prompt) { toast(t("as357.words"), "info"); return; }
    setBusy(t("as357.making"));
    try {
      const j = await api.startJob({ kind, prompt, dur: +len, title: (kind === "music" ? "Music · " : "Sound · ") + prompt.slice(0, 40), ...(kind === "music" ? { meta: { instrumental: true } } : {}) }) as unknown as { id: string; status: string; url?: string; error?: string; errorAr?: string };
      let r = j; for (let i = 0; i < 240 && r.status !== "done" && r.status !== "failed"; i++) { await new Promise((x) => setTimeout(x, 2500)); r = (await api.job(j.id).catch(() => r)) as unknown as typeof r; }
      if (r.status !== "done" || !r.url) throw Object.assign(new Error(r.error || t("as357.fail")), { errorAr: r.errorAr });
      setBusy(t("as357.adding")); const b = await (await fetch(at(r.url))).blob();
      const f = new File([b], (kind === "music" ? "music-" : "sound-") + prompt.replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, 40) + ".mp3", { type: b.type || "audio/mpeg" });
      const vis = Math.max(0, ...editor.project.tracks.filter((tr) => tr.kind === "video").flatMap((tr) => tr.clips).map((c) => c.start + c.dur));
      const c = await A.addMade(f, kind === "music" ? { kind: "sound", at: 0 } : { kind: "sound" });
      if (c && kind === "music") A.run("music", (q) => { const x = C.findClip(q, c.id)?.clip as MediaClip | undefined; if (!x) return; if (vis > 0 && x.start + x.dur > vis + 0.05) x.dur = Math.max(0.5, vis - x.start); x.fadeIn = Math.max(x.fadeIn || 0, 0.6); x.fadeOut = Math.max(x.fadeOut || 0, Math.min(2.5, x.dur / 4)); x.volume = 0.7; });
      toast(t("as357.added"), "ok");
    } catch (e) {
      const ee = e as Error & { errorAr?: string }; toast((lang === "ar" && ee.errorAr) || ee.message || t("as357.fail"), "warn");
      // (v357) a sound the engine couldn't make: nooi's own sound that is closest to the words goes in instead (free, on the device)
      const lib = kind === "sfx" ? (await loadLib(), libFind(prompt, true)[0]) : null;   // (v368) a real recording first
      if (lib) { const f = await libFile(lib.id, lib.loop ? +len : undefined); if (f) { await A.addMade(f, { kind: "sound" }); toast(t("as357.own"), "info"); return; } }
      const own = kind === "sfx" ? ownFor357(prompt) : "";
      if (own) { const sx = await import("../media/sfx"); const f = await sx.sfxFile(own); if (f) { await A.addMade(f, { kind: "sound" }); toast(t("as357.own"), "info"); } }
    }
    finally { setBusy(""); }
  };
  return (
    <div className="as357" data-testid="as357">
      <Seg label={t("as357.kind")} value={kind} onChange={(v) => setKind(v as Kind)} options={[{ v: "music", label: t("as357.music") }, { v: "sfx", label: t("as357.sfx") }]} />
      <textarea className="ns-input" dir="auto" rows={2} value={words} onChange={(e) => setWords(e.target.value)} placeholder={t(kind === "music" ? "as357.phMusic" : "as357.phSfx")} data-testid="as357-words" />
      <div className="chips">{IDEAS[kind].map((x, i) => <button key={i} type="button" className="chip" onClick={() => setWords(lang === "ar" ? x.ar : x.en)} data-testid={"as357-idea-" + i}>{(lang === "ar" ? x.ar : x.en).split(/[,،]/)[0]}</button>)}</div>
      <Seg label={t("as357.len")} value={len} onChange={setLen} options={LENS[kind].map((v) => ({ v, label: t("as357.secs", { n: v }) }))} />
      <Btn icon="sparkle" primary disabled={!!busy} onClick={() => void make()} testid="as357-make">{busy || (t("as357.make") + (cost ? " · " + t("as357.cost", { n: cost }) : ""))}</Btn>
      <p className="hint"><Icon name="audio" size={14} /> {t(kind === "music" ? "as357.hintMusic" : "as357.hintSfx")}</p>
    </div>
  );
}
