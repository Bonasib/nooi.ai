// The panels the classic editor had that the studio adds in v222: stickers & graphics, logo, sound effects, effect groups
// (weather & light, erase & blur) and motion presets.
import { Examples380 } from "./Light380";
import { compareReel380, fashion380, laptop380, talk380, words380 } from "../layouts380";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Btn, Icon, Seg } from "@nooi/ui";
import { EFFECTS, EFFECT_GROUPS, MOTIONS, ANIMATE, animateCss, animateGroup, aspectOf } from "@nooi/editor-core";
import { api } from "../api";
import { at } from "../site";
import { assetFromJob } from "../media/library";
import { waitJob } from "./AIPanel";
import { MentionBox, withRefs } from "./Mentions";
import { editor, toast, ui, useProject, useUI } from "../state";
import * as A from "../actions";
import { STICKERS, stickerFile, stickerFor, stickerUrl } from "../media/stickers";
import { BANNERS, ICON_STICKERS, canvasFile, drawBanner, drawIconSticker, iconName, tileOf } from "../media/icons";
import type { Banner } from "../media/icons";
import { SFX, playSfx, sfxFile } from "../media/sfx";
import { LIB_GROUPS, libFile, libFind, libList, loadLib, onLibPlay, playLib, stopLib } from "../media/lib368";
import type { Snd } from "../media/lib368";

/** (v393) how a sticker is on screen — made with keyframes of its clip, so the preview at any moment and the export are the same */
type StkMove = "still" | "bounce" | "pulse" | "drift"; const STK_MOVE: Record<StkMove, string | null> = { still: null, bounce: "ac:bounceIn", pulse: "pulse", drift: "drift" };
export function StickersPanel() {
  const { t } = useTranslation(); const lang = useUI((s) => s.lang); const [busy, setBusy] = useState(""); const [ban, setBan] = useState<Banner | null>(null);
  const [mv, setMv] = useState<StkMove>("bounce"); const move = (c: { id: string } | null | undefined) => { const m = STK_MOVE[mv]; if (c && m) A.applyMotion(m, c.id); };
  const add = async (id: string) => { setBusy(id); try { const f = await stickerFile(id, lang); if (f) move(await A.addMade(f, { kind: "overlay", dur: 3, scale: 0.32 })); } finally { setBusy(""); } };
  const addIcon = async (n: string, col: string) => { setBusy(n); try { const f = await canvasFile(drawIconSticker(n, col), "sticker-" + n + ".png"); move(f ? await A.addMade(f, { kind: "overlay", dur: 3, scale: 0.28 }) : null); } finally { setBusy(""); } };
  return (<div className={"stk393 mv-" + mv}>
    <button type="button" className="chip" onClick={() => ui.set((s) => ({ sub: { ...s.sub, stickers: "logo" } }))} data-testid="stk-brand"><Icon name="image" size={14} />{t("s393.s.logo")}</button>
    <Seg label={t("s393.s.how")} value={mv} onChange={(v) => setMv(v as StkMove)} options={(["still", "bounce", "pulse", "drift"] as const).map((v) => ({ v, label: t("s393.s." + v) }))} />
    <p className="hint">{t("stk.hint")}</p>
    <span className="ns-lbl">{t("stk.banners")}</span>
    <div className="bang">{BANNERS.map((b) => (
      <button key={b.id} type="button" className="ban" aria-pressed={ban?.id === b.id} onClick={() => setBan(ban?.id === b.id ? null : b)} title={lang === "ar" ? b.ar : b.en} data-testid={"ban-" + b.id}>
        <img src={tileOf("b:" + b.id + ":" + lang, () => drawBanner(b, b.l1[lang === "ar" ? 1 : 0], b.l2[lang === "ar" ? 1 : 0]))} alt="" draggable={false} /><span>{lang === "ar" ? b.ar : b.en}</span>
      </button>))}</div>
    {ban && <BannerForm key={ban.id + lang} b={ban} onDone={() => setBan(null)} />}
    <span className="ns-lbl">{t("stk.icons")}</span>
    <div className="stkg icons">{ICON_STICKERS.map(([n, col]) => (
      <button key={n} type="button" className="stk" onClick={() => void addIcon(n, col)} disabled={!!busy} title={iconName(n)} aria-label={iconName(n)} data-testid={"ico-" + n}>
        <img src={tileOf("i:" + n, () => drawIconSticker(n, col, 128))} alt="" draggable={false} />
      </button>))}</div>
    {(["formal", "badges", "shapes", "faces", "marks"] as const).map((g) => <div key={g}>
      <span className="ns-lbl">{t("stk." + g)}</span>
      <div className="stkg">{STICKERS.filter((s) => s.group === g).map((s) => (
        <button key={s.id} type="button" className="stk" onClick={() => void add(s.id)} disabled={!!busy} title={lang === "ar" ? s.ar : s.en} aria-label={lang === "ar" ? s.ar : s.en} data-testid={"stk-" + s.id}>
          <img src={stickerUrl(stickerFor(s, lang))} alt="" draggable={false} />
        </button>))}</div>
    </div>)}
  </div>);
}
// a banner's words and colour, with the picture as it will look, before it is added
function BannerForm({ b, onDone }: { b: Banner; onDone: () => void }) {
  const { t } = useTranslation(); const lang = useUI((s) => s.lang); const i = lang === "ar" ? 1 : 0;
  const [l1, setL1] = useState(b.l1[i]); const [l2, setL2] = useState(b.l2[i]); const [col, setCol] = useState(b.color); const [busy, setBusy] = useState(false);
  const url = drawBanner({ ...b, color: col }, l1, l2).toDataURL("image/png");
  const add = async () => {
    setBusy(true);
    try {
      const cv = drawBanner({ ...b, color: col }, l1, l2); const f = await canvasFile(cv, "banner-" + b.id + ".png"); if (!f) return;
      const p = editor.project, wide = cv.width / cv.height > p.width / p.height;   // (the picture's share of the frame: about 60 % of the width)
      const scale = wide ? 0.6 : Math.min(1, (0.6 * p.width) / p.height * (cv.height / cv.width));
      const c = await A.addMade(f, { kind: "overlay", dur: 4, scale, y: b.style === "quote" ? 0 : b.style === "pin" ? -0.05 : 0.3 });
      if (c) A.applyMotion(b.style === "button" || b.style === "badge" ? "ac:bounceIn" : "ac:fadeInUp", c.id); onDone();
    } finally { setBusy(false); }
  };
  return (
    <div className="banform" data-testid="banner-form">
      <img src={url} alt="" />
      <label className="ns-field"><span>{t("stk.line1")}</span><input className="ns-input" dir="auto" value={l1} maxLength={60} onChange={(e) => setL1(e.target.value)} data-testid="ban-l1" /></label>
      {(b.l2[0] || b.style !== "button") && <label className="ns-field"><span>{t("stk.line2")}</span><input className="ns-input" dir="auto" value={l2} maxLength={80} onChange={(e) => setL2(e.target.value)} data-testid="ban-l2" /></label>}
      <div className="row"><label className="ns-field row"><span>{t("text.color")}</span><input type="color" value={col} onChange={(e) => setCol(e.target.value)} /></label><span className="sp" />
        <Btn onClick={onDone}>{t("exp.cancel")}</Btn><Btn icon="plus" primary disabled={busy || !l1.trim()} onClick={() => void add()} testid="ban-add">{t("stk.addBanner")}</Btn></div>
    </div>
  );
}

/** (v393) an SVG brought in is drawn once into a picture and only the picture is kept: nothing written inside the file (scripts, links,
 *  outside pictures) can come along — a browser runs and loads none of it while drawing an image */
export async function svgPicture(f: File): Promise<File | null> {
  const u = URL.createObjectURL(new Blob([await f.text()], { type: "image/svg+xml" }));
  try { const im = new Image(); im.src = u; await im.decode(); const w = im.naturalWidth || 512, h = im.naturalHeight || 512, k = 1024 / Math.max(w, h), cv = document.createElement("canvas"); cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(h * k)); cv.getContext("2d")!.drawImage(im, 0, 0, cv.width, cv.height);
    const b = await new Promise<Blob | null>((ok) => cv.toBlob(ok, "image/png")); return b && new File([b], f.name.replace(/\.svg$/i, "") + ".png", { type: "image/png" });
  } catch { return null; } finally { URL.revokeObjectURL(u); }
}
export function LogoPanel() {
  const { t } = useTranslation(); const ref = useRef<HTMLInputElement>(null); const p = useProject();
  const [corner, setCorner] = useState<"tl" | "tr" | "bl" | "br">("tr");
  const add = async (f0: File) => {
    const f = f0.type === "image/svg+xml" || /\.svg$/i.test(f0.name) ? await svgPicture(f0) : f0; if (!f) { toast(t("s393.s.badSvg"), "warn"); return; }
    const end = Math.max(3, ...p.tracks.flatMap((tr) => tr.clips.map((c) => c.start + c.dur)));
    const c = await A.addMade(f, { kind: "overlay", at: 0, dur: end, scale: 0.18 });
    if (c) A.placeCorner(corner);
    toast(t("logo.added"), "ok");
  };
  return (<>
    <p className="hint">{t("logo.hint")}</p>
    <span className="ns-lbl">{t("logo.corner")}</span>
    <div className="corners" role="radiogroup" aria-label={t("logo.corner")}>
      {(["tl", "tr", "bl", "br"] as const).map((k) => <button key={k} type="button" role="radio" aria-checked={corner === k} className={"cbox " + k} onClick={() => { setCorner(k); const s = editor.selection.length === 1; if (s) A.placeCorner(k); }} aria-label={t("logo." + k)} title={t("logo." + k)} data-testid={"corner-" + k}><i /></button>)}
    </div>
    <input ref={ref} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void add(f); e.target.value = ""; }} data-testid="logo-input" />
    <Btn icon="plus" primary onClick={() => ref.current?.click()} testid="logo-add">{t("logo.add")}</Btn>
    <p className="hint">{t("logo.tip")}</p>
  </>);
}

// (v335) the sounds in groups, with a search box (40 sounds were one long list)
export const SFX_GROUPS: [string, string[]][] = [
  ["move", ["whoosh", "swoosh", "swish", "suck", "riser", "swell", "rewind", "tapeStop", "scratch"]],
  ["hits", ["impact", "braam", "subdrop", "thud", "pop", "flashPop", "glitch"]],
  ["ui", ["click", "tick", "ding", "typing", "coin", "coinSpin", "success", "error", "beep", "shutter"]],
  ["magic", ["shimmer", "chime", "smokePuff"]],
  ["paper", ["paper", "pageFlip", "scribble", "projector"]],
  ["amb", ["wind", "roomtone", "crackle", "static", "heartbeat"]],
  ["people", ["crowd", "laugh", "applause"]],
];
const normS = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[\u064B-\u065F\u0670]/g, "").replace(/[إأآ]/g, "ا").replace(/ة/g, "ه");
/** (v368) the real sounds: groups and a search; ▶ hears it, + puts it at the playhead, a bed can go under the whole video */
function LibSounds() {
  const { t } = useTranslation(); const lang = useUI((s) => s.lang); const [all, setAll] = useState<Snd[]>(libList()); const [g, setG] = useState("nature"); const [q, setQ] = useState(""); const [on, setOn] = useState(""); const [busy, setBusy] = useState("");
  useEffect(() => { void loadLib().then(setAll); onLibPlay(setOn); return () => { stopLib(); onLibPlay(() => {}); }; }, []);
  const p = useProject(), vis = Math.max(0, ...p.tracks.filter((x) => x.kind === "video").flatMap((x) => x.clips).map((c) => c.start + c.dur));
  if (!all.length) return null;
  const shown = q.trim() ? libFind(q).slice(0, 40) : all.filter((s) => s.g === g);
  const add = async (s: Snd, whole = false) => { setBusy(s.id); try { stopLib(); const f = await libFile(s.id, whole ? Math.min(600, vis) : undefined); if (!f) { toast(t("snd.offline"), "warn"); return; } await A.addMade(f, { kind: "sound", ...(whole ? { at: 0 } : {}) }); if (whole) A.setProp("volume", 0.5); } finally { setBusy(""); } };
  return (<div className="snd368" data-testid="snd368">
    <p className="hint">{t("snd.hint", { n: all.length })}</p>
    <input className="ns-input sfxq335" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("snd.search")} aria-label={t("snd.search")} data-testid="snd-search" />
    {!q.trim() && <div className="chips sndg" role="group" aria-label={t("snd.groups")}>{LIB_GROUPS.map((k) => <button key={k} type="button" className="chip" aria-pressed={g === k} onClick={() => setG(k)} data-testid={"snd-g-" + k}>{t("snd.g." + k)}</button>)}</div>}
    {!q.trim() && g === "motion" && <p className="hint">{t("snd.made")}</p>}
    {shown.length === 0 && <p className="hint">{t("snd.none")}</p>}
    <div className="sfxl">{shown.map((s) => (
      <div key={s.id} className="sfxi">
        <button type="button" className="ns-btn icon" aria-pressed={on === s.id} onClick={() => playLib(s.id)} aria-label={t(on === s.id ? "snd.stop" : "sfx.listen") + ": " + (lang === "ar" ? s.ar : s.en)} data-testid={"snd-play-" + s.id}><Icon name={on === s.id ? "pause" : "play"} size={14} /></button>
        <span className="sfxn">{lang === "ar" ? s.ar : s.en}<small dir="ltr">{s.d.toFixed(s.d < 10 ? 1 : 0)}s</small></span>
        {s.loop && vis > s.d * 0.5 ? <Btn disabled={!!busy} onClick={() => void add(s, true)} testid={"snd-all-" + s.id}>{t("snd.whole")}</Btn> : null}
        <button type="button" className="ns-btn icon" disabled={!!busy} onClick={() => void add(s)} aria-label={t("sfx.add") + ": " + (lang === "ar" ? s.ar : s.en)} title={t("sfx.add")} data-testid={"snd-add-" + s.id}><Icon name="plus" size={16} /></button>
      </div>))}</div>
  </div>);
}
export function SfxPanel() {
  const { t } = useTranslation(); const lang = useUI((s) => s.lang); const [busy, setBusy] = useState(""); const [q, setQ] = useState("");
  const add = async (id: string) => { setBusy(id); try { const f = await sfxFile(id); if (f) await A.addMade(f, { kind: "sound" }); } finally { setBusy(""); } };
  const nq = normS(q.trim()), seen = new Set(SFX_GROUPS.flatMap(([, l]) => l));
  const groups = [...SFX_GROUPS, ["more", SFX.map((s) => s.id).filter((id) => !seen.has(id))] as [string, string[]]]
    .map(([g, l]) => [g, l.map((id) => SFX.find((s) => s.id === id)!).filter((s) => s && (!nq || normS(s.en).includes(nq) || normS(s.ar).includes(nq) || s.id.toLowerCase().includes(nq)))] as const).filter(([, l]) => l.length);
  return (<>
    <LibSounds />
    <details className="sfxold"><summary>{t("snd.old")}</summary>
    <p className="hint">{t("sfx.hint")}</p>
    <input className="ns-input sfxq335" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("sfx.search")} aria-label={t("sfx.search")} data-testid="sfx-search" />
    {groups.length === 0 && <p className="hint">{t("sfx.none")}</p>}
    {groups.map(([g, l]) => <div key={g} className="sfxg335"><h4 className="sfxh335">{g === "more" ? "" : t("sfx.g." + g)}</h4><div className="sfxl">{l.map((s) => (
      <div key={s.id} className="sfxi">
        <button type="button" className="ns-btn icon" onClick={() => void playSfx(s.id)} aria-label={t("sfx.listen") + ": " + (lang === "ar" ? s.ar : s.en)} title={t("sfx.listen")}>▶</button>
        <span className="sfxn">{lang === "ar" ? s.ar : s.en}<small dir="ltr">{s.sec.toFixed(1)}s</small></span>
        <Btn icon="plus" onClick={() => void add(s.id)} disabled={!!busy} testid={"sfx-" + s.id}>{t("sfx.add")}</Btn>
      </div>))}</div></div>)}
    </details>
  </>);
}

// the tiles of one effect group (effects, weather & light, erase & blur); pointing shows it on the preview, a tap adds it
export function EffectTiles({ group }: { group: string }) {
  const lang = useUI((s) => s.lang); const ids = EFFECT_GROUPS[group] || [];
  const hover = (id: string | null) => ui.set({ preview: id });
  return (
    <div className="ns-grid fxg">
      {EFFECTS.filter((x) => ids.includes(x.id)).map((x) => (
        <button key={x.id} type="button" className="ns-tile" onPointerEnter={(e) => { if (e.pointerType !== "touch") hover("fx:" + x.id); }} onPointerLeave={() => hover(null)}
          onClick={() => { hover(null); A.applyEffect(x.id); }} data-testid={"fx-" + x.id}>
          <span className={"fxsw fx-" + x.id} aria-hidden="true" /><span>{lang === "ar" ? x.ar : x.en}</span>
        </button>))}
    </div>
  );
}
// the motions' examples: each tile plays its motion before you choose it (the same curves the clip gets)
let acCss = false;
function useAnimateCss() { useEffect(() => { if (acCss) return; acCss = true; const st = document.createElement("style"); st.id = "ac-css";
  st.textContent = ANIMATE.map((a) => animateCss(a, "ac-" + a.id) + `.acx-${a.id} i{animation:ac-${a.id} ${(a.dur + 0.7).toFixed(2)}s infinite both}`).join("\n"); document.head.appendChild(st); }, []); }
export function MotionTiles() {
  const { t } = useTranslation(); const lang = useUI((s) => s.lang); useAnimateCss();
  return (<>
    <span className="ns-lbl">{t("mo.camera")}</span>
    <div className="ns-grid fxg">
      {MOTIONS.map((m) => <button key={m.id} type="button" className="ns-tile" onClick={() => A.applyMotion(m.id)} data-testid={"mo-" + m.id}><span className={"fxsw mo mo-" + m.id} aria-hidden="true" /><span>{lang === "ar" ? m.ar : m.en}</span></button>)}
    </div>
    <p className="hint">{t("mo.animations")}</p>
    {(["in", "out", "loop"] as const).map((g) => <div key={g}><span className="ns-lbl">{t("mo." + g)}</span>
    <div className="ns-grid fxg">
      {ANIMATE.filter((m) => animateGroup(m) === g).map((m) => <button key={m.id} type="button" className="ns-tile" onClick={() => A.applyMotion("ac:" + m.id)} data-testid={"ac-" + m.id} title={lang === "ar" ? m.ar : m.en}>
        <span className={"fxsw acx acx-" + m.id} aria-hidden="true"><i>Aa</i>{m.loop && <b className="loopb">∞</b>}</span><span>{lang === "ar" ? m.ar : m.en}</span></button>)}
    </div></div>)}
  </>);
}

// ---------------- Stock & AI Gen: a prompt → a new video or picture from nooi (price first; credits taken only when it is made)
export function AiGenPanel() {
  const { t } = useTranslation(); const p = useProject();
  const [kind, setKind] = useState<"video" | "image">("video"); const [words, setWords] = useState(""); const [dur, setDur] = useState<"5" | "10">("5");
  const [cost, setCost] = useState<number | null>(null); const [busy, setBusy] = useState(false); const [me, setMe] = useState(api.me);
  const aspect = aspectOf(p.width, p.height);
  const body = () => ({ kind, prompt: words.trim(), model: "auto", aspect, ...(kind === "video" ? { dur: +dur } : {}), title: words.trim().slice(0, 60) });
  useEffect(() => { void api.init().then(() => setMe({ ...api.me })); return api.on(() => setMe({ ...api.me })); }, []);
  useEffect(() => { if (!api.online || words.trim().length < 3) { setCost(null); return; } const k = setTimeout(() => { api.quote(body()).then((q) => setCost(q.cost)).catch(() => setCost(null)); }, 400); return () => clearTimeout(k); }, [kind, words, dur, aspect]);
  const go = async () => {
    setBusy(true);
    try {
      // (v231) the #pictures and @characters named in the words go with it as reference pictures
      const R = await withRefs(words.trim(), editor.project, ui.get().lang), b = body();
      const j = await api.startJob(kind === "video" ? { ...b, prompt: R.prompt, inputs: R.inputs, meta: R.meta } : { ...b, prompt: R.prompt, model: R.first ? "nano" : b.model, ...(R.first ? { inputs: { iRef: R.first } } : {}) }); toast(t("gen.started"), "ok");
      const r = await waitJob(j.id); if (r.status !== "done") throw new Error(r.error || t("ai.failed"));
      const a = assetFromJob({ ...r, resultUrl: (r as unknown as { url?: string }).url || r.resultUrl }); if (a) { A.addAssets([a]); toast(t("gen.done"), "ok"); }
      api.refresh();
    } catch (e) { toast(String((e as Error).message || e), "warn"); } finally { setBusy(false); }
  };
  if (!api.online) return <p className="hint">{t("ai.offline")}</p>;
  if (!me.signedIn) return <div className="empty"><Icon name="ai" size={20} /><p>{t("ai.signIn")}</p><a className="ns-btn primary" href={at("/?signin=1")}>{t("ai.signInBtn")}</a></div>;
  return (<>
    <p className="hint">{t("gen.hint")}</p>
    <Seg label={t("gen.kind")} value={kind} onChange={(v) => setKind(v)} options={[{ v: "video", label: t("gen.video") }, { v: "image", label: t("gen.image") }]} />
    <MentionBox value={words} onChange={setWords} placeholder={t("gen.placeholder")} p={p} />
    <div className="row">{kind === "video" && <Seg label={t("gen.length")} value={dur} onChange={(v) => setDur(v)} options={[{ v: "5", label: "5s" }, { v: "10", label: "10s" }]} />}<span className="hint" dir="ltr">{aspect}</span></div>
    <Btn icon="sparkle" primary className="aibtn" onClick={go} disabled={busy || words.trim().length < 3} testid="gen-go">{busy ? t("gen.making") : t("gen.make") + (cost == null ? "" : " · " + (cost === 0 ? t("ai.free") : t("ai.credits", { n: cost })))}</Btn>
    {me.free ? <p className="hint">{t("top.free")}</p> : me.credits != null && <p className="hint">{t("ai.balance", { n: me.credits })}</p>}
  </>);
}

// ---------------- Templates: split-screen collages (2–9 panels) and an instant montage
export const LAYOUTS: { id: string; cols: number; rows: number; en: string; ar: string }[] = [
  { id: "2h", cols: 2, rows: 1, en: "2 side by side", ar: "اثنان جنباً إلى جنب" }, { id: "2v", cols: 1, rows: 2, en: "2 stacked", ar: "اثنان فوق بعض" },
  { id: "3h", cols: 3, rows: 1, en: "3 columns", ar: "3 أعمدة" }, { id: "4", cols: 2, rows: 2, en: "4 grid", ar: "شبكة 4" },
  { id: "6", cols: 3, rows: 2, en: "6 grid", ar: "شبكة 6" }, { id: "9", cols: 3, rows: 3, en: "9 grid", ar: "شبكة 9" },
];
export function TemplatesPanel() {
  const { t } = useTranslation(); const lang = useUI((s) => s.lang);
  const [busy, setBusy] = useState<{ id: string; k: number } | null>(null); const go = async (id: string, f: (k: (x: number) => void) => unknown) => { setBusy({ id, k: 0 }); try { await f((k) => setBusy({ id, k })); } catch (e) { console.warn("layout", e); toast(t("lay380.failed"), "warn"); } setBusy(null); };
  // (v380) whole layouts, drawn small: before and after, a person with pictures, a laptop, the video in letters, poses, outfits
  const LAY: [string, string, (k: (x: number) => void) => unknown][] = [["reel", "M7 2h10v20H7zM7 12h10M10 7h4M10 17h4", () => compareReel380()], ["talk", "M7 2h10v20H7zM7 11h10M12 14a1.6 1.6 0 1 1 0 3.2a1.6 1.6 0 0 1 0-3.2M9 21q3-4 6 0M9.5 8l2-3l1.5 2l1-1l1 2", () => talk380()], ["laptop", "M5 5l13 1l1 9l-13 1zM6 16l13-1l3 4l-14 2z", () => laptop380()],
    ["words", "M4 6h6M7 6v12M13 18V6h4a3 3 0 0 1 0 6h-4M3 3h18v18H3z", () => words380()], ["wall", "M7 4a1.5 1.5 0 1 1 0 3a1.5 1.5 0 0 1 0-3M5 11q2-3 4 0M17 4a1.5 1.5 0 1 1 0 3a1.5 1.5 0 0 1 0-3M15 11q2-3 4 0M7 14a1.5 1.5 0 1 1 0 3a1.5 1.5 0 0 1 0-3M5 21q2-3 4 0M17 14a1.5 1.5 0 1 1 0 3a1.5 1.5 0 0 1 0-3M15 21q2-3 4 0", (k) => fashion380("wall", k)], ["outfit", "M9 3l3 2l3-2l4 3l-2 3l-1.500-1v7h-7V8L7 9L5 6zM4 21a8 4 0 0 1 16 0M12 21v-3", (k) => fashion380("outfit", k)]];
  return (<>
    <Examples380 title />
    <span className="ns-lbl">{t("lay380.title")}</span>
    <div className="lay380">{LAY.map(([id, d, f]) => <button key={id} type="button" disabled={!!busy} onClick={() => void go(id, f)} data-testid={"lay-" + id}><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg><span><b>{t("lay380." + id)}</b><small>{busy?.id === id ? `${t("auto.working")} ${Math.round(busy.k * 100)}%` : t("lay380." + id + "D")}</small></span></button>)}</div>
    <span className="ns-lbl">{t("tpl.split")}</span>
    <p className="hint">{t("tpl.splitHint")}</p>
    <div className="ns-grid lay">{LAYOUTS.map((l) => (
      <button key={l.id} type="button" className="ns-tile" onClick={() => A.splitScreen(l.cols, l.rows)} data-testid={"tpl-" + l.id}>
        <span className="laysw" style={{ gridTemplateColumns: `repeat(${l.cols}, 1fr)`, gridTemplateRows: `repeat(${l.rows}, 1fr)` }} aria-hidden="true">{Array.from({ length: l.cols * l.rows }, (_, i) => <i key={i}>{i + 1}</i>)}</span>
        <span>{lang === "ar" ? l.ar : l.en}</span>
      </button>))}</div>
    <span className="ns-lbl">{t("tpl.instant")}</span>
    <p className="hint">{t("tpl.instantHint")}</p>
    <Btn icon="sparkle" primary onClick={A.instantMontage} testid="tpl-instant">{t("tpl.instantGo")}</Btn>
  </>);
}
