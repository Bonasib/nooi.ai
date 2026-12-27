// (v359) Edit a part with AI — the "AI video editing" the owner's reference shows: the same clip, one change at a time (a new place,
// other clothes, new light, something added to the view, the camera moving, another look), only in the seconds picked; everything
// else — the person, the movements, the lips, the sound — stays as it was. It runs on the site's Edit-with-words engine
// (lib/edit135.js: the seconds go to Seedance 2.0 as @Video1, in parts of up to 14 s, put back in place with soft dissolves and the
// video's own sound). The price comes first (POST /v1/edit135/quote); credits are taken only when it is made. The clip then plays
// the edited video (the original is kept: "Back to the original"); "Light flash" also cuts the clip where the change begins and
// puts a light burst there, as in the reference.
import { useTranslation } from "react-i18next";
import { useEffect, useMemo, useState } from "react";
import { Btn, Icon } from "@nooi/ui";
import * as C from "@nooi/editor-core";
import type { MediaClip } from "@nooi/editor-core";
import { api } from "../api";
import { editor, toast, useEditorVersion, useUI, playerRef, ui } from "../state";
import { assetFromJob } from "../media/library";
import * as A from "../actions";
import { at } from "../site";
import { ensureOnServer, waitJob } from "./AIPanel";
import { Examples380, LightBtn } from "./Light380";

export type Kind359 = "words" | "place" | "outfit" | "light" | "view" | "camera" | "look";
export const KINDS359: { id: Kind359; icon: string; en: string; ar: string; pre: [string, string]; ideas: [string[], string[]] }[] = [
  { id: "place", icon: "home", en: "Change location", ar: "تغيير المكان", pre: ["Change the place to", "غيّر المكان إلى"],
    ideas: [["a cosy Paris apartment with the Eiffel Tower in the window", "a modern glass office at night", "a sunny café terrace by the sea", "a desert camp at sunset"], ["شقة دافئة في باريس وبرج إيفل في النافذة", "مكتب زجاجي حديث في الليل", "مقهى مشمس على البحر", "مخيم في الصحراء وقت الغروب"]] },
  { id: "outfit", icon: "sticker", en: "Change the outfit", ar: "تغيير الملابس", pre: ["Change the person's clothes to", "غيّر ملابس الشخص إلى"],
    ideas: [["a cosy green knitted cardigan", "a black tailored suit", "a white Saudi thobe and shemagh", "a denim jacket over a white T-shirt"], ["سترة صوف خضراء دافئة", "بدلة سوداء مفصّلة", "ثوب سعودي أبيض وشماغ", "جاكيت جينز فوق قميص أبيض"]] },
  { id: "light", icon: "lamp", en: "Relight", ar: "إعادة الإضاءة", pre: ["Relight the scene:", "أعد إضاءة المشهد:"],
    ideas: [["warm golden-hour sun through the window", "soft studio light", "blue neon night light", "moody low-key light"], ["شمس ذهبية دافئة من النافذة", "إضاءة استوديو ناعمة", "إضاءة ليلية بنيون أزرق", "إضاءة خافتة درامية"]] },
  { id: "view", icon: "plus", en: "Add to the view", ar: "إضافة إلى المشهد", pre: ["Add to the view:", "أضف إلى المشهد:"],
    ideas: [["a big window with a city view behind the person", "a plant and warm lamps around the desk", "snow falling outside the window", "a neon sign on the wall"], ["نافذة كبيرة تطل على المدينة خلف الشخص", "نبتة ومصابيح دافئة حول المكتب", "ثلج يتساقط خارج النافذة", "لافتة نيون على الجدار"]] },
  { id: "camera", icon: "zoomIn", en: "Move the camera", ar: "تحريك الكاميرا", pre: ["The camera moves:", "تتحرك الكاميرا:"],
    ideas: [["a slow push in toward the person", "a slow orbit around the person", "a gentle drift to the right", "a slow crane up"], ["تقترب ببطء نحو الشخص", "تدور ببطء حول الشخص", "تنجرف بهدوء إلى اليمين", "ترتفع ببطء للأعلى"]] },
  { id: "look", icon: "effects", en: "Another look", ar: "مظهر آخر", pre: ["Make the whole picture look like", "اجعل الصورة كلها تبدو مثل"],
    ideas: [["a 1970s film with warm grain", "a soft anime film", "a claymation movie", "black and white film noir"], ["فيلم من السبعينات بحبيبات دافئة", "فيلم أنمي ناعم", "فيلم صلصال", "فيلم نوار بالأبيض والأسود"]] },
  { id: "words", icon: "words", en: "Edit with words", ar: "تعديل بالكلمات", pre: ["", ""], ideas: [["make the sweater bright green", "put a coffee cup on the desk", "it starts to rain outside"], ["اجعل الكنزة خضراء زاهية", "ضع كوب قهوة على المكتب", "يبدأ المطر خارج النافذة"]] },
];
/** the words sent to the engine for a kind and the person's text (exported for the agents and the tests) */
export function words359(kind: Kind359, txt: string, ar: boolean): string { const k = KINDS359.find((x) => x.id === kind)!; const s = txt.trim(); if (!s) return ""; return k.pre[ar ? 1 : 0] ? `${k.pre[ar ? 1 : 0]} ${s}` : s; }

function usePicked() { useEditorVersion(); const c = A.sel1(); const a = c?.type === "media" ? editor.project.assets[(c as MediaClip).asset] : null; return a && a.kind === "video" ? { clip: c as MediaClip, asset: a } : null; }
const r1 = (x: number) => Math.round(x * 10) / 10;
type Orig = MediaClip & { orig359?: string };

export function AiEditPanel() {
  const { t } = useTranslation(); const lang = useUI((s) => s.lang); const ar = lang === "ar"; const picked = usePicked();
  const [me, setMe] = useState(api.me); useEffect(() => { void api.init().then(() => setMe({ ...api.me })); return api.on(() => setMe({ ...api.me })); }, []);
  const [kind, setKind] = useState<Kind359>(() => (ui.get().ae359?.kind as Kind359) || "place"); const [txt, setTxt] = useState(() => ui.get().ae359?.text || "");
  useEffect(() => ui.subscribe(() => { const f = ui.get().ae359; if (f) { setKind((f.kind as Kind359) || "place"); setTxt(f.text || ""); ui.set({ ae359: null }); } }), []);
  useEffect(() => { if (ui.get().ae359) ui.set({ ae359: null }); }, []); const [part, setPart] = useState<"all" | "range">("all");
  const [rng, setRng] = useState<[number, number]>([0, 4]); const [show, setShow] = useState<"smooth" | "flash">("flash");
  const [q, setQ] = useState<{ total: number; secs: number; ready?: boolean } | null>(null); const [why, setWhy] = useState(""); const [busy, setBusy] = useState<{ k: number; step: string } | null>(null); const [fail, setFail] = useState("");
  const [real, setReal] = useState(false); const c = picked?.clip; const span = c ? c.dur * c.speed : 0;
  useEffect(() => { if (c) setRng([0, r1(Math.min(span, Math.max(4, Math.min(8, span))))]); }, [c?.id]);
  // source seconds the change covers (what the server cuts from the clip's own file)
  const src = useMemo(() => { if (!c) return null; const a = part === "all" ? 0 : Math.min(rng[0], rng[1]), b = part === "all" ? span : Math.max(rng[0], rng[1]); return { from: r1(c.in + a), to: r1(c.in + b) }; }, [c?.id, c?.in, span, part, rng[0], rng[1]]);
  const where = picked?.asset.job ? { job: picked.asset.job } : null;
  useEffect(() => { setQ(null); setWhy(""); if (!picked || !src || !api.online || !me.signedIn) return; let live = true;
    const tm = setTimeout(async () => { try { const w = where || (await ensureOnServer(picked.asset)); if (!w || !live) return;
      const r = await api.req<{ total: number; secs: number; ready?: boolean; short?: boolean }>("/v1/edit135/quote", { json: { ...w, ...src, ...(real ? { eng: "real" } : {}) } }); if (!live) return; setQ(r);
      if (r.short) setWhy(t("ae.short")); else if (r.ready === false) setWhy(t("ae.notReady")); } catch (e) { const er = e as { message?: string; errorAr?: string }; if (live) setWhy((ar && er.errorAr) || er.message || ""); } }, 400);
    return () => { live = false; clearTimeout(tm); }; }, [picked?.clip.id, picked?.asset.id, src?.from, src?.to, me.signedIn, real]);
  if (!api.online) return <p className="hint">{t("ai.offline")}</p>;
  if (!me.signedIn) return <div className="empty"><Icon name="ai" size={20} /><p>{t("ai.signIn")}</p><a className="ns-btn primary" href={at("/?signin=1")}>{t("ai.signInBtn")}</a></div>;
  if (!picked || !c) return <><div className="empty" data-testid="ae-empty"><Icon name="wand" size={20} /><p>{t("ae.pick")}</p></div><Examples380 title /></>;
  const k = KINDS359.find((x) => x.id === kind)!; const w = words359(kind, txt, ar); const orig = (c as Orig).orig359;
  const go = async () => {
    if (!w || !src) return; const clipId = c.id, a0 = picked.asset;
    try { setFail(""); setBusy({ k: 0.03, step: t("ae.sending") }); const where2 = where || (await ensureOnServer(a0)); if (!where2) throw new Error(t("ai.failed"));
      const j = await api.startJob({ kind: "video", prompt: w, title: `${a0.name} · ${ar ? k.ar : k.en}`, meta: { edit135: { ...where2, ...src, ...(real ? { eng: "real" } : {}) }, ae359: kind } });
      const r = await waitJob(j.id, (x) => setBusy({ k: 0.05 + 0.9 * (x.progress || 0.05), step: t("ae.making") }));
      if (r.status !== "done") throw Object.assign(new Error(r.error || t("ai.failed")), { errorAr: (r as unknown as { errorAr?: string }).errorAr });
      const na = assetFromJob({ ...(r as unknown as { id: string; kind: string; dur?: number }), resultUrl: (r as unknown as { url?: string }).url || r.resultUrl, title: `${a0.name} · ${ar ? k.ar : k.en}` }); if (!na) throw new Error(t("ai.failed"));
      A.run("AI edit", (p) => { p.assets[na.id] = { ...na, duration: na.duration || a0.duration };
        const f = C.findClip(p, clipId); if (!f || f.clip.type !== "media") return; const m = f.clip as Orig; m.orig359 = m.orig359 || m.asset; m.asset = na.id;
        // "Light flash": cut where the change begins and put a light burst on the cut
        if (show === "flash" && src.from > c.in + 0.4) { const tl = m.start + (src.from - m.in) / m.speed; const b = C.split(p, m.id, tl); if (b) C.addTransition(p, m.id, "flareBurst", 0.5); } });
      setBusy(null); toast(t("ae.done"), "ok"); api.refresh(); playerRef.current?.seek(c.start + Math.max(0, (src.from - c.in) / c.speed - 0.5));
    } catch (e) { setBusy(null); const er = e as { message?: string; errorAr?: string }; const msg = (ar && er.errorAr) || er.message || t("ai.failed"); toast(msg, "warn"); setFail(msg); }
  };
  const back = () => A.run("back to the original", (p) => { const f = C.findClip(p, c.id); if (!f || f.clip.type !== "media") return; const m = f.clip as Orig; if (m.orig359) { m.asset = m.orig359; delete m.orig359; } });
  return (<div className="ae359" data-testid="ae359">
    <p className="hint">{t("ae.what")}</p>
    <LightBtn />
    <div className="ae359k" role="radiogroup" aria-label={t("ae.kind")}>{KINDS359.map((x) => <button key={x.id} type="button" role="radio" aria-checked={x.id === kind} className={x.id === kind ? "on" : ""} onClick={() => { setKind(x.id); setTxt(""); }} data-testid={"ae-k-" + x.id}><Icon name={x.icon} size={16} /><span>{ar ? x.ar : x.en}</span></button>)}</div>
    <label className="ns-field"><span>{k.pre[ar ? 1 : 0] || t("ae.change")}</span><textarea dir="auto" rows={2} value={txt} onChange={(e) => setTxt(e.target.value)} placeholder={k.ideas[ar ? 1 : 0][0]} data-testid="ae-words" /></label>
    <div className="ae359i">{k.ideas[ar ? 1 : 0].map((s) => <button key={s} type="button" className="chip" onClick={() => setTxt(s)} dir="auto">{s}</button>)}</div>
    <span className="ns-lbl">{t("ae.where")}</span>
    <div className="seg" role="radiogroup"><button type="button" role="radio" aria-checked={part === "all"} className={part === "all" ? "on" : ""} onClick={() => setPart("all")} data-testid="ae-all">{t("ae.all", { s: r1(span) })}</button>
      <button type="button" role="radio" aria-checked={part === "range"} className={part === "range" ? "on" : ""} onClick={() => setPart("range")} data-testid="ae-range">{t("ae.part")}</button></div>
    {part === "range" && <div className="ae359r">{[0, 1].map((i) => <label key={i} className="ns-field"><span>{t(i ? "ae.to" : "ae.from")}</span>
      <input type="number" min={0} max={r1(span)} step={0.1} value={rng[i]} onChange={(e) => { const v = Math.max(0, Math.min(span, +e.target.value || 0)); setRng(i ? [rng[0], v] : [v, rng[1]]); }} data-testid={i ? "ae-to" : "ae-from"} />
      <button type="button" className="chip" onClick={() => { const pt = (playerRef.current?.clock.t ?? editor.playhead ?? 0) - c.start; const v = r1(Math.max(0, Math.min(span, pt * c.speed))); setRng(i ? [rng[0], v] : [v, rng[1]]); }}>{t("ae.here")}</button></label>)}<p className="hint">{t("ae.min")}</p></div>}
    <span className="ns-lbl">{t("ae.show")}</span>
    <div className="seg" role="radiogroup"><button type="button" role="radio" aria-checked={show === "flash"} className={show === "flash" ? "on" : ""} onClick={() => setShow("flash")} data-testid="ae-flash">{t("ae.flash")}</button>
      <button type="button" role="radio" aria-checked={show === "smooth"} className={show === "smooth" ? "on" : ""} onClick={() => setShow("smooth")} data-testid="ae-smooth">{t("ae.smooth")}</button></div>
    <span className="ns-lbl">{t("ag378.who")}</span>
    <div className="seg" role="radiogroup"><button type="button" role="radio" aria-checked={!real} className={!real ? "on" : ""} onClick={() => setReal(false)} data-testid="ae-made">{t("ag378.made")}</button><button type="button" role="radio" aria-checked={real} className={real ? "on" : ""} onClick={() => setReal(true)} data-testid="ae-real">{t("ag378.real")}</button></div>
    <p className="hint">{t(real ? "ag378.realD" : "ag378.madeD")}</p>
    {why && <p className="hint warnline" data-testid="ae-why">{why}</p>}
    {fail && !busy && <p className="hint warnline" data-testid="ae-fail">{fail}</p>}
    {busy ? <div className="ae359b" data-testid="ae-busy"><div className="bar"><i style={{ width: Math.round(busy.k * 100) + "%" }} /></div><small>{busy.step}</small></div>
      : <Btn primary icon="ai" disabled={!w || !q || q.ready === false} onClick={go} testid="ae-go">{q ? (q.total ? t("ae.goCost", { n: q.total }) : t("ae.goFree")) : t("ae.go")}</Btn>}
    {orig && <Btn icon="undo" onClick={back} testid="ae-back">{t("ae.back")}</Btn>}
    <p className="hint">{t("ae.keeps")}</p>
    <Examples380 title />
  </div>);
}
