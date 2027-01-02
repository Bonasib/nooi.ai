// nooi Motion in the studio: the gallery (each tile is the template itself, drawn live — it plays when pointed at) and the picked
// graphic's props form (words, colours, numbers, choices, data, and code with Run and its errors).
import { useTranslation } from "react-i18next";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Btn, Icon, Slider } from "@nooi/ui";
import type { TextClip } from "@nooi/editor-core";
import { toast, ui, useProject, useUI } from "../state";
import { api } from "../api";
import * as A from "../actions";
import { GROUPS, TEMPLATES, defaultsOf, templateOf, type Field } from "./templates";
import { drawTemplate, propsOf, MG_ANIMS } from "./render";
import { TEXT_ANIMS } from "@nooi/editor-core";
import { codeErrors, codePicture, is3d, onCode, tryCode } from "./code";

const TW = 320, TH = 180;
// (v244) an icon for each group of graphics
const GICON: Record<string, string> = { all: "template", films: "film", design: "wand", scenes: "media", promo: "sparkle", lower: "lower", titles: "text", social: "chat", data: "chart", infographics: "checklist", "3d": "cube", product3d: "cube", drawn: "pencil", shapes: "sticker", callouts: "marker",
  timers: "history", audio: "wave", intros: "film", wipes: "transitions", badges: "sparkle", frames: "fit", backgrounds: "image", code: "settings" };
// (v320) every tile in view plays by itself (a small example of the move), on phones too: one shared clock at ~15 frames a
// second for at most 16 tiles at once; the one under the pointer plays at full speed
const LIVE = new Map<HTMLCanvasElement, (t: number) => void>(); let raf320 = 0, last320 = 0;
const t320 = (now: number) => { raf320 = 0; if (!LIVE.size) return; if (now - last320 > 62) { last320 = now; let n = 0; for (const f of LIVE.values()) { if (n++ >= 16) break; f(now / 1000); } } raf320 = requestAnimationFrame(t320); };
const live320 = (cv: HTMLCanvasElement, f: ((t: number) => void) | null) => { if (f) LIVE.set(cv, f); else LIVE.delete(cv); if (LIVE.size && !raf320 && !matchMedia("(prefers-reduced-motion: reduce)").matches) raf320 = requestAnimationFrame(t320); };
function MotionTile({ id }: { id: string }) {
  const tpl = templateOf(id)!; const lang = useUI((s) => s.lang); const ref = useRef<HTMLCanvasElement>(null); const btn = useRef<HTMLButtonElement>(null);
  const [seen, setSeen] = useState(false); const [play, setPlay] = useState(false); const [vis, setVis] = useState(false);
  useEffect(() => { const el = btn.current; if (!el) return; const io = new IntersectionObserver((es) => { const on = es.some((e) => e.isIntersecting); if (on) setSeen(true); setVis(on); }, { rootMargin: "40px", threshold: 0.35 }); io.observe(el); return () => io.disconnect(); }, []);
  useEffect(() => {
    const cv = ref.current; if (!cv || !seen) return; const x = cv.getContext("2d")!; const props = defaultsOf(tpl, lang); let raf = 0, live = true;
    const still = Math.min(tpl.dur * 0.55, 1.8);
    if (is3d(id)) {   // (v372) ten frames made by the shot itself, side by side in one picture
      const im = new Image(); let k = -1; const show = (t: number) => { const i = Math.floor((t * 5) % 10); if (!live || !im.naturalWidth || i === k) return; k = i; x.clearRect(0, 0, TW, TH); x.drawImage(im, (im.naturalWidth / 10) * i, 0, im.naturalWidth / 10, im.naturalHeight, 0, 0, TW, TH); cv.dataset.drawn = "1"; };
      im.onload = () => { show(1.2); if (vis || play) live320(cv, (t) => { show(t); cv.dataset.play = "1"; }); }; im.src = new URL(`${import.meta.env.BASE_URL}p3/${id}.webp`, location.href).href; return () => { live = false; live320(cv, null); };
    }
    if (id === "code") { void codePicture(String(props.code), TW, TH, 40).then((b) => { if (!live || !b) return; x.clearRect(0, 0, TW, TH); x.drawImage(b, 0, 0); b.close(); cv.dataset.drawn = "1"; }); return () => { live = false; }; }
    const draw = (t: number) => { x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, TW, TH); if (drawTemplate(x, id, props, t, tpl.dur, TW, TH)) cv.dataset.drawn = "1"; };
    const off = (id.charCodeAt(3) % 7) * 0.37;   // tiles don't move in step
    if (play) { const t0 = performance.now(); const tick = () => { if (!live) return; draw(((performance.now() - t0) / 1000) % tpl.dur); raf = requestAnimationFrame(tick); }; tick(); }
    else if (vis) { draw(still); live320(cv, (t) => { if (live) { draw((t + off) % tpl.dur); cv.dataset.play = "1"; } }); }
    else draw(still);
    return () => { live = false; cancelAnimationFrame(raf); live320(cv, null); };
  }, [seen, play, vis, lang, id]);
  return <button ref={btn} type="button" className="ns-tile mgt" onClick={() => A.addMotion(id)} onPointerEnter={(e) => { if (e.pointerType !== "touch") setPlay(true); }} onPointerLeave={() => setPlay(false)} onFocus={() => setPlay(true)} onBlur={() => setPlay(false)}
    data-testid={"mg-" + id} title={lang === "ar" ? tpl.ar : tpl.en}>
    <span className="mgbg"><canvas ref={ref} width={TW} height={TH} aria-hidden="true" /></span><span>{lang === "ar" ? tpl.ar : tpl.en}</span></button>;
}
// (v325) ideas: a motion described in words — tapped, the agents read it and build it (the pieces of "Motion design" and more)
const IDEAS325: [string, string, string, string][] = [
  ["pm-morph", "morph", "A shape morphing through UI states, the button says “Join now”", "شكل واحد يتحول بين الواجهات، الزر يقول «انضم الآن»"],
  ["pm-kinetic", "kinetic", "Kinetic typography on the beat: “Create” “Edit” “Publish” “nooi”", "طباعة حركية على الإيقاع: «اصنع» «عدّل» «انشر» «نوي»"],
  ["pm-phone", "phone", "Phone app demo for “nooi”", "عرض تطبيق على الجوال لـ «نوي»"],
  ["pm-race", "race", "Bar chart race: “Riyadh 40 90 160” “Dubai 60 110 150” “Cairo 30 85 170” “Doha 50 70 120”", "سباق الأعمدة: «الرياض 40 90 160» «دبي 60 110 150» «القاهرة 30 85 170» «الدوحة 50 70 120»"],
  ["pm-flow", "flow", "Animated diagram: “Idea” “Script” “Shoot” “Edit” “Publish”", "مخطط متحرك: «الفكرة» «النص» «التصوير» «المونتاج» «النشر»"],
  ["pm-particles", "particles", "Particles forming the word “nooi”", "جزيئات تشكل كلمة «نوي»"],
  ["pm-photos", "photos", "Photos landing on a stack: “Summer trip”", "صور تهبط على كومة: «رحلة الصيف»"],
  ["pm-code", "code", "Code editor typing “const film = await nooi.make()” “film.export()”", "محرر كود يكتب «const film = await nooi.make()» «film.export()»"],
  ["", "reel", "A dark motion design reel: kinetic typography “Make” “it” “move”, a shape morphing through UI states, particles forming “nooi”", "عرض تصميم حركي داكن: طباعة حركية «اصنعها» «تتحرك» «الآن»، شكل واحد يتحول بين الواجهات، جزيئات تشكل كلمة «نوي»"]];
function Ideas325() {
  const { t } = useTranslation(); const lang = useUI((s) => s.lang);
  return (<div className="ideas325" data-testid="mg-ideas"><span className="ns-lbl mggl"><Icon name="sparkle" size={14} />{t("mg.ideas")}</span><p className="hint">{t("mg.ideasHint")}</p>
    <div className="idl325">{IDEAS325.map(([tpl, k, en, ar]) => <button key={k} type="button" className="idea325" onClick={() => ui.set({ mate: true, mateQ: lang === "ar" ? ar : en })} data-testid={"idea-" + k}>
      {tpl ? <IdeaPic id={tpl} /> : <i className="idreel325"><Icon name="film" size={18} /></i>}<span dir="auto">{lang === "ar" ? ar : en}</span><b>{t("mg.ideaGo")}</b></button>)}</div></div>);
}
function IdeaPic({ id }: { id: string }) {
  const ref = useRef<HTMLCanvasElement>(null); const lang = useUI((s) => s.lang); const tpl = templateOf(id);
  useEffect(() => { const cv = ref.current; if (!cv || !tpl) return; const x = cv.getContext("2d")!; const props = defaultsOf(tpl, lang); let live = true; const off = (id.length % 5) * 0.41;
    const draw = (t: number) => { x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, 160, 90); drawTemplate(x, id, props, t, tpl.dur, 160, 90); };
    draw(Math.min(tpl.dur * 0.55, 1.8)); live320(cv, (t) => { if (live) draw((t + off) % tpl.dur); }); return () => { live = false; live320(cv, null); }; }, [id, lang]);
  return <canvas ref={ref} width={160} height={90} aria-hidden="true" />;
}
export function MotionGallery() {
  const { t } = useTranslation(); const lang = useUI((s) => s.lang); const [g, setG] = useState<string>("all");
  return (<div className="mgal" data-testid="motion-gallery">
    <p className="hint">{t("mg.hint")}</p>
    <div className="chips" role="tablist">{[["all", t("mg.all"), t("mg.all")] as [string, string, string], ...GROUPS].map(([id, en, ar]) => <button key={id} type="button" role="tab" className="chip" aria-selected={g === id} aria-pressed={g === id} onClick={() => setG(id)} data-testid={"mgg-" + id}><Icon name={GICON[id] || "template"} size={14} />{lang === "ar" ? ar : en}</button>)}</div>
    {GROUPS.filter(([id]) => g === "all" || g === id).map(([id, en, ar]) => <div key={id}><span className="ns-lbl mggl"><Icon name={GICON[id] || "template"} size={14} />{lang === "ar" ? ar : en}</span>
      <div className="ns-grid fxg">{TEMPLATES.filter((x) => x.group === id).map((x) => <MotionTile key={x.id} id={x.id} />)}</div>{id === "design" && <Ideas325 />}</div>)}
  </div>);
}

// (v247) a scene's picture slots: tap your pictures (in order, up to the slots it has); tap again to take one out
function PicsField({ f, v, label, lang }: { f: Field; v: unknown; label: string; lang: "en" | "ar" }) {
  const p = useProject(); const pics = Object.values(p.assets).filter((a) => a.kind === "image"); const cur = Array.isArray(v) ? (v as string[]) : []; const max = f.max || 12;
  const toggle = (id: string) => { const n = cur.includes(id) ? cur.filter((x) => x !== id) : cur.length < max ? [...cur, id] : cur; A.setMotionProp(f.k, n); };
  return <div className="ns-field mgpics" data-testid="mgp-pics"><span>{label}</span>
    {pics.length ? <div className="mgpg">{pics.map((a) => { const i = cur.indexOf(a.id); return <button key={a.id} type="button" className="mgpt" aria-pressed={i >= 0} onClick={() => toggle(a.id)} data-testid={"mgp-pic-" + a.id} title={a.name}>
      {a.thumb ? <img src={a.thumb} alt="" /> : <i />}{i >= 0 && <b>{i + 1}</b>}</button>; })}</div>
      : <small className="hint">{lang === "ar" ? "أضف صوراً في «الوسائط» أولاً — حتى ذلك الحين تُرسم أماكن الصور." : "Add pictures in Media first — until then the slots are drawn as placeholders."}</small>}</div>;
}
// (v372) a 3D file for a product shot: one from this device (kept on the account), or a 3D object made on nooi
function GlbField({ f, v, label, lang }: { f: Field; v: unknown; label: string; lang: "en" | "ar" }) {
  const cur = String(v || ""), [busy, setBusy] = useState(false), [mine, setMine] = useState<{ id: string; url: string; title: string }[]>([]), ar = lang === "ar", path = (u: string) => u.replace(/^https?:\/\/[^/]+(?=\/media\/)/, "");
  useEffect(() => { let on = true; if (api.me.signedIn) void api.jobs().then((l) => { if (on) setMine((l as unknown as { id: string; kind?: string; url?: string; title?: string }[]).filter((j) => j.kind === "3d" && j.url && /\.glb/i.test(j.url)).slice(0, 20).map((j) => ({ id: j.id, url: path(j.url!), title: j.title || j.id }))); }); return () => { on = false; }; }, []);
  const put = async (file?: File) => { if (!file) return; if (!/\.glb$/i.test(file.name)) { toast(ar ? "اختر ملفاً بامتداد glb." : "Choose a .glb file.", "warn"); return; } if (!api.online || !api.me.signedIn) { toast(ar ? "سجّل الدخول لإضافة ملف ثلاثي الأبعاد." : "Sign in to add a 3D file.", "warn"); return; } setBusy(true); try { A.setMotionProp(f.k, path(await api.upload(file, file.name))); } catch (e) { toast(String((e as Error).message || e), "warn"); } setBusy(false); };
  return <div className="ns-field" data-testid="mgp-glb"><span>{label}</span><div className="row">
    <label className="ns-btn"><Icon name="upload" />{busy ? (ar ? "يُرفع…" : "Uploading…") : cur ? (ar ? "ملف آخر" : "Another file") : (ar ? "اختر ملفاً" : "Choose a file")}<input type="file" accept=".glb,model/gltf-binary" hidden onChange={(e) => { void put(e.target.files?.[0]); e.target.value = ""; }} data-testid="mgp-glb-file" /></label>
    {cur && <Btn icon="close" onClick={() => A.setMotionProp(f.k, "")} testid="mgp-glb-off">{ar ? "ساعة نوي" : "nooi's watch"}</Btn>}</div>
    {mine.length > 0 && <select className="ns-input" value={mine.some((m) => m.url === cur) ? cur : ""} onChange={(e) => A.setMotionProp(f.k, e.target.value)} data-testid="mgp-glb-mine"><option value="">{ar ? "من مجسّماتك على نوي" : "From your 3D objects on nooi"}</option>{mine.map((m) => <option key={m.id} value={m.url}>{m.title.slice(0, 50)}</option>)}</select>}
    <small className="hint">{ar ? "بدون ملف تظهر ساعة نوي." : "Without a file, nooi's watch is shown."}</small></div>;
}
// ---- the picked graphic's props
function FieldRow({ f, v, lang }: { f: Field; v: unknown; lang: "en" | "ar" }) {
  const label = lang === "ar" ? f.ar : f.en, tid = "mgp-" + f.k;
  if (f.type === "glb") return <GlbField f={f} v={v} label={label} lang={lang} />;
  if (f.type === "pics") return <PicsField f={f} v={v} label={label} lang={lang} />;
  if (f.type === "number") return <Slider label={label} value={Number(v) || 0} min={f.min ?? 0} max={f.max ?? 100} step={f.step} onChange={(x) => A.live.set("motion.props." + f.k, x)} onCommit={A.live.end} testid={tid} />;
  if (f.type === "color") return <label className="ns-field mgcol"><span>{label}</span><input type="color" value={/^#[0-9a-f]{6}$/i.test(String(v)) ? String(v) : "#ffffff"} onChange={(e) => A.setMotionProp(f.k, e.target.value)} data-testid={tid} /></label>;
  if (f.type === "bool") return <Btn pressed={!!v} onClick={() => A.setMotionProp(f.k, !v)} testid={tid}>{label}</Btn>;
  if (f.type === "select") return <label className="ns-field"><span>{label}</span><select className="ns-input" value={String(v)} onChange={(e) => A.setMotionProp(f.k, e.target.value)} data-testid={tid}>{(f.options || []).map(([k, en, ar]) => <option key={k} value={k}>{lang === "ar" ? ar : en}</option>)}</select></label>;
  return <label className="ns-field"><span>{label}</span><input className="ns-input" dir="auto" value={String(v ?? "")} onChange={(e) => A.live.set("motion.props." + f.k, e.target.value)} onBlur={A.live.end} data-testid={tid} />
    {f.type === "list" && <small className="hint">{lang === "ar" ? "افصل بينها بفواصل" : "separate with commas"}</small>}</label>;
}
function ShotError({ c }: { c: TextClip }) { const e = useSyncExternalStore(onCode, () => codeErrors.get(c.id) || ""); return e ? <p className="err" role="alert" dir="auto" data-testid="mg-err">{e}</p> : null; }
function CodeField({ c, v }: { c: TextClip; v: string }) {
  const { t } = useTranslation(); const [draft, setDraft] = useState(v); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => setDraft(v), [c.id, v]);
  const live = useSyncExternalStore(onCode, () => codeErrors.get(c.id) || "");
  const run = async () => { setBusy(true); const e = await tryCode(draft, {}, c.motion!.tpl); setBusy(false); setErr(e); if (!e) A.setMotionProp("code", draft); };
  return (<div className="mgcode">
    <span className="ns-lbl">{t("mg.code")}</span>
    <textarea className="ns-in code" spellCheck={false} dir="ltr" rows={14} value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); void run(); } e.stopPropagation(); }} data-testid="mg-src" />
    <div className="row"><Btn icon="play" primary onClick={() => void run()} disabled={busy} testid="mg-run">{t("mg.run")}</Btn><span className="hint">{t("mg.sealed")}</span></div>
    {(err || live) && <p className="err" role="alert" dir="ltr" data-testid="mg-err">{err || live}</p>}
  </div>);
}
// (v231) its Enter and Exit: each choice plays its example; the length is a slider (one undo step)
function InOut({ c, side }: { c: TextClip; side: "animIn" | "animOut" }) {
  const { t } = useTranslation(); const lang = useUI((s) => s.lang); const cur = c[side];
  return (<div className="mginout" data-testid={"mg-" + side}>
    <span className="ns-lbl">{t(side === "animIn" ? "mg.enter" : "mg.exit")}</span>
    <div className="mgio">{MG_ANIMS.map((id) => { const a = TEXT_ANIMS.find((x) => x.id === id)!; return <button key={id} type="button" className={"ns-tile mgio-t"} aria-pressed={cur.type === id}
      onClick={() => A.run("motion " + side, (p) => { for (const tr of p.tracks) for (const k of tr.clips) if (k.id === c.id && k.type === "text") k[side] = { type: id as typeof cur.type, dur: id === "none" ? 0 : cur.dur > 0 ? cur.dur : 0.5 }; })}
      data-testid={"mg-" + side + "-" + id}><span className={"mgio-x io-" + id + (side === "animOut" ? " out" : "")} aria-hidden="true"><i>Aa</i></span><span>{lang === "ar" ? a.ar : a.en}</span></button>; })}</div>
    {cur.type !== "none" && <Slider label={t("mg.length")} value={cur.dur} min={0.1} max={2.5} step={0.05} fmt={(v) => v.toFixed(2) + "s"} onChange={(v) => A.live.set(side + ".dur", v)} onCommit={A.live.end} testid={"mg-" + side + "-dur"} />}
  </div>);
}
export function MotionProps({ c }: { c: TextClip }) {
  const { t } = useTranslation(); const lang = useUI((s) => s.lang); const tpl = c.motion && templateOf(c.motion.tpl); if (!tpl) return <p className="hint">{t("mg.missing")}</p>;
  const props = propsOf(c);
  return (<div className="mgprops" data-testid="mg-props">
    <p className="hint">{lang === "ar" ? tpl.ar : tpl.en} · {t("mg.frames")}</p>
    {tpl.fields.map((f) => f.type === "code" ? <CodeField key={f.k} c={c} v={String(props.code || "")} /> : <FieldRow key={f.k} f={f} v={props[f.k]} lang={lang} />)}
    {is3d(tpl.id) && !tpl.fields.some((f) => f.type === "code") && <ShotError c={c} />}
    <InOut c={c} side="animIn" />
    <InOut c={c} side="animOut" />
    <p className="hint">{t("mg.keys")}</p>
    <Btn icon="undo" onClick={() => A.setProp("motion.props", defaultsOf(tpl, lang), "motion graphic")} testid="mg-reset">{t("mg.reset")}</Btn>
  </div>);
}
