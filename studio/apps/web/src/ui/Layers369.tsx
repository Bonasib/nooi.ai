// (v369) Layered scene — a paper-collage shot with real depth: a background and cut-out pieces at different distances, one camera
// moving between them, pieces that drop in, and a stop-motion step. From your own pictures (free, on this device) or from one idea:
// the text AI plans the pieces, the picture engine draws each one alone on white (price first), and they are cut out here.
import { useTranslation } from "react-i18next";
import { useEffect, useState } from "react";
import { Btn, Icon, Seg, Slider } from "@nooi/ui";
import * as C from "@nooi/editor-core";
import type { Asset, Clip, Enter369, Cam369, P369, Project, Scene369, Plan369 } from "@nooi/editor-core";
import { api } from "../api";
import { editor, playerRef, toast, ui, useEditorVersion, useUI } from "../state";
import { assetFromJob, fileOf, importFiles } from "../media/library";
import { makePiece } from "../media/paper369";
import type { Cut369, Edge369 } from "../media/paper369";
import * as A from "../actions";
import { at } from "../site";
import { waitJob } from "./AIPanel";

export const STYLES369: { id: string; en: string; ar: string; w: string; edge: Edge369 }[] = [
  { id: "vintage", en: "Vintage illustration", ar: "رسم قديم", edge: "paper", w: "antique hand-coloured engraving illustration, early 1900s storybook plate, fine ink lines, muted natural colours, aged paper feel" },
  { id: "photo", en: "Magazine photo", ar: "صورة مجلة", edge: "paper", w: "black and white vintage photograph cut from an old magazine, visible halftone print dots, strong contrast" },
  { id: "water", en: "Watercolour book", ar: "كتاب ألوان مائية", edge: "torn", w: "children's storybook watercolour and ink, soft washes, warm light" },
  { id: "paper", en: "Layered paper", ar: "ورق مقصوص", edge: "none", w: "made of layered coloured cut paper, papercraft diorama, crisp edges, soft studio light" },
  { id: "real", en: "Real photo", ar: "صورة واقعية", edge: "none", w: "cinematic realistic photograph, natural light, sharp detail" },
];
const run = A.run; const now = () => playerRef.current?.clock.t ?? editor.playhead ?? 0;
const scenes = (p: Project) => (p as P369).scenes369 || {};
interface Item { file: Blob; name: string; src?: Asset; bg?: boolean; x?: number; y?: number; size?: number; z?: number; enter?: Enter369; at?: number; cut?: Cut369 }

const scaleFor = (p: Project, w: number, h: number, size: number) => { const base = Math.min(p.width / w, p.height / h); return Math.min((size * p.width) / (w * base), (1.15 * p.height) / (h * base)); };
/** pictures → pieces of a scene (a new one when `sid` is null); returns the scene's id */
export async function addPieces369(items: Item[], o: { sid?: string | null; edge: Edge369; shadow: number; dur?: number; start?: number; name?: string; cam?: Cam369; onStep?: (k: number) => void }): Promise<string | null> {
  const made: { it: Item; a: Asset; how: Cut369; raw?: Asset }[] = [];
  for (let i = 0; i < items.length; i++) { const it = items[i]; o.onStep?.(i / items.length);
    if (it.bg) { const r = it.src || (await importFiles([it.file instanceof File ? it.file : new File([it.file], it.name + ".png", { type: it.file.type || "image/png" })])).assets[0]; if (r) made.push({ it, a: r, how: "photo" }); continue; }
    const raw = it.src || (await importFiles([it.file instanceof File ? it.file : new File([it.file], it.name + ".png", { type: it.file.type || "image/png" })])).assets[0];
    try { const m = await makePiece(it.file, it.name, { edge: o.edge, shadow: o.shadow, cut: it.cut }); made.push({ it, a: m.asset, how: m.how, raw }); } catch { toast(it.name + " — ✕", "warn"); } }
  if (!made.length) return null; let sid = o.sid || null;
  run("layered scene", (p0) => { const p = p0 as P369; p.scenes369 = p.scenes369 || {};
    let sp = sid ? C.span369(p, sid) : null; if (!sid || !p.scenes369[sid] || !sp) { sid = C.uid("s"); p.scenes369[sid] = { ...C.scene369(sid, o.name || made[0].it.name), ...(o.cam ? { cam: o.cam } : {}) };
      sp = { start: o.start ?? C.mainTrackEnd(p, "video"), dur: o.dur || 5 }; }
    const have = C.sceneClips369(p, sid).filter((c) => !C.layOf(c)!.cover); let n = have.length; const total = n + made.filter((m) => !m.it.bg).length;
    for (const m of made) { p.assets[m.a.id] = m.a; if (m.raw) p.assets[m.raw.id] = m.raw; const c = C.mediaClip(m.a, sp.start); c.start = sp.start; c.dur = sp.dur; c.name = m.it.name;
      if (m.it.bg) { for (const old of C.sceneClips369(p, sid!).filter((x) => C.layOf(x)!.cover)) for (const t of p.tracks) t.clips = t.clips.filter((x) => x.id !== old.id); c.lay = { s: sid!, z: 1, enter: "none", at: 0, cover: true }; }
      else { const k = total > 1 ? n / (total - 1) : 0.5; const side = n % 2 ? 1 : -1; c.lay = { s: sid!, z: m.it.z ?? Math.max(0.06, 0.78 - 0.68 * k), enter: m.it.enter ?? (["rise", "drop", "left", "right"] as Enter369[])[n % 4], at: m.it.at ?? 0.15 + n * 0.16, src: m.raw?.id, cut: m.how };
        c.transform.x = m.it.x ?? (total > 1 ? side * (0.06 + 0.16 * k) : 0); c.transform.y = m.it.y ?? 0.08 + 0.14 * k; c.transform.scale = scaleFor(p, m.a.w!, m.a.h!, m.it.size ?? 0.5); n++; }
      (p.tracks.find((t) => t.kind === "video") || C.addTrack(p, "video")).clips.push(c); }
    C.layoutScene369(p, sid); });
  o.onStep?.(1); return sid;
}
/** the edge or the shadow of every piece made again from its own picture */
async function redress(sid: string, edge: Edge369, shadow: number, only?: string, cut?: Cut369) {
  const p = editor.project; const todo = C.sceneClips369(p, sid).filter((c) => c.type === "media" && !C.layOf(c)!.cover && C.layOf(c)!.src && (!only || c.id === only)); const res: [string, Asset, Cut369][] = [];
  for (const c of todo) { const l = C.layOf(c)!, src = p.assets[l.src!]; const f = src && (await fileOf(src)); if (!f) continue; const m = await makePiece(f, c.name || src.name, { edge, shadow, cut: cut || (l.cut as Cut369 | undefined) }); res.push([c.id, m.asset, m.how]); }
  run("paper edge", (q) => { for (const [id, a, how] of res) { const f = C.findClip(q, id); if (!f || f.clip.type !== "media") continue; const old = q.assets[f.clip.asset], base = (x: Asset) => Math.min(q.width / x.w!, q.height / x.h!); q.assets[a.id] = a; if (old?.w && !cut) f.clip.transform.scale *= (old.w * base(old)) / (a.w! * base(a)) * (a.w! / old.w); f.clip.asset = a.id; f.clip.lay = { ...f.clip.lay!, cut: how }; } });
}
/** a piece drawn alone on white (cut out here), or the background with room for the pieces */
export const pieceWords369 = (what: string, style: string, bg: boolean) => { const st = STYLES369.find((s) => s.id === style) || STYLES369[0];
  return bg ? `${what}. Style: ${st.w}. A wide empty background plate for a layered collage: scenery only, no main subject, no people, no vehicles, no lettering, calm open space in the middle.`
    : `${what}. Style: ${st.w}. One single isolated subject, complete and fully inside the picture, centred, on a plain flat pure white background, no ground, no cast shadow, no frame, no border, no lettering, nothing else.`; };
const planWords = (idea: string, n: number, w: number, h: number) => `You plan one layered paper-collage shot for a motion designer. Idea: """${idea.slice(0, 600)}"""
The frame is ${w}x${h} (${w > h ? "wide" : w < h ? "tall" : "square"}). Reply with JSON only:
{"background":"<English: the far scenery only, without the main subjects>","camera":"push|fly|pull|panR|panL|crane|orbit","pieces":[{"what":"<English: ONE object or being, described on its own, seen from the side or front>","name":"<1-3 words in the idea's language>","x":-0.5..0.5,"y":-0.5..0.5,"size":0.15..1.3,"depth":0..0.9,"enter":"drop|rise|left|right|pop|swing|unfold"}]}
Exactly ${n} pieces, from far (depth 0.9) to near (depth 0.05). x, y = the piece's centre from the frame's centre (y down); size = its width as a share of the frame's width. The hero sits in the middle at depth about 0.4. One or two near pieces frame the shot at its left and right edges and may be partly outside. Things on the ground stand low, things in the sky high. Nothing covers the hero. Never put text or lettering in a piece. Keep to the idea; add only what belongs to it.`;

export function LayersPanel() {
  const { t } = useTranslation(); const lang = useUI((s) => s.lang), ar = lang === "ar"; useEditorVersion(); const p = editor.project;
  const [me, setMe] = useState(api.me); useEffect(() => { void api.init().then(() => setMe({ ...api.me })); return api.on(() => setMe({ ...api.me })); }, []);
  const [sid, setSid] = useState<string | null>(null); const [edge, setEdge] = useState<Edge369>("paper"); const [shadow, setShadow] = useState(0.7);
  const [idea, setIdea] = useState(""); const [style, setStyle] = useState("vintage"); const [n, setN] = useState(5); const [best, setBest] = useState<"best" | "fast">("best"); const [cost, setCost] = useState<number | null>(null);
  const [busy, setBusy] = useState<{ k: number; step: string } | null>(null); const [fail, setFail] = useState("");
  useEffect(() => { const take = () => { const w = ui.get().ls369; if (w != null) { setIdea(w); ui.set({ ls369: null }); } }; take(); return ui.subscribe(take); }, []);
  const selId = editor.selection[0]; const picked = selId ? C.findClip(p, selId)?.clip : null; const all = scenes(p);
  const cur = (picked && C.layOf(picked) && all[C.layOf(picked)!.s]) || (sid && all[sid] && C.span369(p, sid) ? all[sid] : null) || C.sceneAt369(p, now()); const id = cur?.id || null;
  const model = best === "best" ? "nanopro" : "nano"; const aspect = C.aspectOf(p.width, p.height);
  useEffect(() => { setCost(null); if (!api.online || !me.signedIn) return; let live = true; const tm = setTimeout(() => { void api.quote({ kind: "image", model, aspect: "1:1" }).then((r) => live && setCost(r.cost * (n + 1))).catch(() => {}); }, 250); return () => { live = false; clearTimeout(tm); }; }, [model, n, me.signedIn]);
  const setCam = (patch: Partial<Scene369>) => id && run("camera", (q) => { const s = scenes(q)[id]; if (!s) return; Object.assign(s, patch); });
  const live = (patch: Partial<Scene369>) => id && editor.live((q) => { const s = scenes(q)[id]; if (!s) return; Object.assign(s, patch); });
  const begin = () => editor.begin("camera"), done = () => editor.commit();
  const add = async (files: FileList | null, bg: boolean, fresh = false) => { const list = Array.from(files || []).filter((f) => f.type.startsWith("image/")); if (!list.length) return; setFail("");
    setBusy({ k: 0.02, step: t("ls.cutting") }); try { const s = await addPieces369(list.slice(0, bg ? 1 : 12).map((f) => ({ file: f, name: f.name.replace(/\.\w+$/, "").slice(0, 40), bg })), { sid: fresh ? null : id, edge, shadow, onStep: (k) => setBusy({ k, step: t("ls.cutting") }) }); setSid(s); } finally { setBusy(null); } };
  const make = async () => { const words = idea.trim(); if (!words) return; setFail("");
    try { setBusy({ k: 0.02, step: t("ls.planning") }); let plan: Plan369 | null = null;
      try { plan = C.cleanPlan369(await api.req("/v1/llm/json", { json: { prompt: planWords(words, n, p.width, p.height), tier: "quick", task: "layered scene" } }), n); } catch { /* no text AI: the words' own list */ }
      plan = plan || C.wordsPlan369(words); if (!plan || !plan.pieces.length) throw new Error(t("ls.noPlan"));
      const jobs = await Promise.all([{ what: plan.bg, bg: true }, ...plan.pieces.map((x) => ({ what: x.what, bg: false }))].map((x) => api.startJob({ kind: "image", model, prompt: pieceWords369(x.what, style, x.bg), aspect: x.bg ? aspect : "1:1", title: words.slice(0, 40) + " · " + x.what.slice(0, 40), meta: { lay369: true, noStyle: true } }).catch((e: unknown) => ({ id: "", error: String((e as Error)?.message || e) }))));
      const okN = jobs.filter((j) => j.id).length; if (!okN) throw new Error((jobs[0] as { error?: string }).error || t("ai.failed")); let ready = 0;
      const outs = await Promise.all(jobs.map(async (j) => { if (!j.id) return null; const r = await waitJob(j.id).catch(() => null); ready++; setBusy({ k: 0.08 + 0.7 * (ready / okN), step: t("ls.drawing", { n: ready, of: okN }) }); return r && r.status === "done" ? r : null; }));
      const items: Item[] = []; for (let i = 0; i < outs.length; i++) { const r = outs[i]; if (!r) continue; const pc = i ? plan.pieces[i - 1] : null; const a = assetFromJob({ ...(r as unknown as { id: string; kind: string }), kind: "image", resultUrl: (r as unknown as { url?: string }).url || r.resultUrl, title: pc ? pc.name : words.slice(0, 40) }); const f = a && (await fileOf(a)); if (!a || !f) continue;
        items.push({ file: f, src: a, name: a.name, bg: !pc, ...(pc ? { x: pc.x, y: pc.y, size: pc.size, z: pc.z, enter: pc.enter, at: 0.1 + (i - 1) * 0.18 } : {}) }); }
      if (!items.length) throw new Error(t("ai.failed")); const st = STYLES369.find((x) => x.id === style)!; setEdge(st.edge);
      const s = await addPieces369(items, { edge: st.edge, shadow, name: words.slice(0, 40), cam: plan.cam, onStep: (k) => setBusy({ k: 0.8 + 0.2 * k, step: t("ls.cutting") }) }); setSid(s); const miss = outs.filter((x) => !x).length;
      if (miss) setFail(t("ls.missing", { n: miss })); api.refresh(); const sp = s && C.span369(editor.project, s); if (sp) playerRef.current?.seek(sp.start + Math.min(1.8, sp.dur * 0.5));
    } catch (e) { const er = e as { message?: string; errorAr?: string }; setFail((ar && er.errorAr) || er.message || t("ai.failed")); } finally { setBusy(null); } };
  const list = id ? C.sceneClips369(p, id).sort((a, b) => C.layOf(a)!.z - C.layOf(b)!.z) : [];
  const setLay = (cid: string, f: (c: Clip) => void, label = "piece") => run(label, (q) => { const x = C.findClip(q, cid); if (x) { f(x.clip); if (id) C.layoutScene369(q, id); } });
  const addWords = () => { if (!id) return; const sp = C.span369(p, id); if (!sp) return; const txt = t("ls.titleWord"); run("title in the scene", (q) => { const st = C.TEXT_TEMPLATES.find((x) => x.id === "headline") || C.TEXT_TEMPLATES[0]; const c = C.textClip(txt, sp.start, { style: C.textStyle0({ ...(st.style as object), color: "#c8102e", size: 0.17 } as Partial<C.TextStyle>), animIn: { type: "none", dur: 0 }, animOut: { type: "none", dur: 0 } });
    c.dur = sp.dur; c.transform.y = -0.24; c.lay = { s: id, z: 0.7, enter: "drop", at: 0.5 }; const tr = q.tracks.find((x) => x.kind === "text") || C.addTrack(q, "text", 0); tr.clips.push(c); C.layoutScene369(q, id); editor.selection = [c.id]; }); };
  return (<div className="ls369" data-testid="ls369">
    <p className="hint">{t("ls.what")}</p>
    <label className="ns-field"><span>{t("ls.idea")}</span><textarea dir="auto" rows={3} value={idea} onChange={(e) => setIdea(e.target.value)} placeholder={t("ls.ideaPh")} data-testid="ls-idea" /></label>
    <div className="ls369st" role="radiogroup" aria-label={t("ls.style")}>{STYLES369.map((s) => <button key={s.id} type="button" role="radio" aria-checked={style === s.id} className="chip" aria-pressed={style === s.id} onClick={() => setStyle(s.id)} data-testid={"ls-st-" + s.id}>{ar ? s.ar : s.en}</button>)}</div>
    <div className="ls369row"><Seg value={String(n)} label={t("ls.pieces")} options={["3", "5", "7"].map((v) => ({ v, label: t("ls.nPieces", { n: v }) }))} onChange={(v) => setN(+v)} />
      <Seg value={best} label={t("ls.quality")} options={[{ v: "best", label: t("ls.best") }, { v: "fast", label: t("ls.fast") }]} onChange={setBest} /></div>
    {!api.online ? <p className="hint">{t("ai.offline")}</p> : !me.signedIn ? <a className="ns-btn primary" href={at("/?signin=1")}>{t("ai.signInBtn")}</a>
      : <Btn primary icon="ai" disabled={!idea.trim() || !!busy} onClick={() => void make()} testid="ls-make">{t("ls.make")}{cost != null ? " · " + cost + " ✦" : ""}</Btn>}
    <div className="ls369own"><span className="ns-lbl">{t("ls.own")}</span><div className="ls369row">
      <label className="ns-btn"><Icon name="image" /> {t("ls.addBg")}<input type="file" accept="image/*" hidden onChange={(e) => { void add(e.target.files, true); e.target.value = ""; }} data-testid="ls-bg" /></label>
      <label className="ns-btn"><Icon name="plus" /> {t("ls.addPieces")}<input type="file" accept="image/*" multiple hidden onChange={(e) => { void add(e.target.files, false); e.target.value = ""; }} data-testid="ls-pieces" /></label>
      {id && <label className="ns-btn ghost">{t("ls.newScene")}<input type="file" accept="image/*" hidden onChange={(e) => { void add(e.target.files, true, true); e.target.value = ""; }} data-testid="ls-new" /></label>}</div></div>
    {busy && <div className="aibusy" role="status" data-testid="ls-busy"><span>{busy.step}</span><i style={{ width: Math.round(busy.k * 100) + "%" }} /></div>}
    {fail && <p className="hint warn" role="alert" data-testid="ls-fail">{fail}</p>}
    {cur && id && <>
      <h3 className="ns-lbl ls369h">{t("ls.camera")}</h3>
      <div className="ls369cam" role="radiogroup" aria-label={t("ls.camera")}>{C.CAMS369.map((c) => <button key={c} type="button" role="radio" aria-checked={cur.cam === c} onClick={() => { setCam({ cam: c }); const sp = C.span369(p, id); if (sp && playerRef.current) { playerRef.current.seek(sp.start); void playerRef.current.play(); } }} data-testid={"ls-cam-" + c}><i className={"lc369 " + c} aria-hidden="true"><b /><b /><b /></i><span>{t("ls.cam." + c)}</span></button>)}</div>
      <Slider label={t("ls.strength")} value={cur.strength} min={0} max={1} fmt={(v) => Math.round(v * 100) + "%"} onStart={begin} onChange={(v) => live({ strength: v })} onCommit={done} testid="ls-strength" />
      <span className="ns-lbl">{t("ls.motion")}</span><Seg value={String(cur.step)} label={t("ls.motion")} options={[{ v: "0", label: t("ls.smooth") }, { v: "12", label: t("ls.on2") }, { v: "8", label: t("ls.on3") }]} onChange={(v) => setCam({ step: +v })} />
      <Slider label={t("ls.wobble")} value={cur.wobble} min={0} max={1} fmt={(v) => Math.round(v * 100) + "%"} onStart={begin} onChange={(v) => live({ wobble: v })} onCommit={done} />
      <Slider label={t("ls.dof")} value={cur.dof} min={0} max={1} fmt={(v) => Math.round(v * 100) + "%"} onStart={begin} onChange={(v) => live({ dof: v })} onCommit={done} />
      <Slider label={t("ls.shake")} value={cur.shake} min={0} max={1} fmt={(v) => Math.round(v * 100) + "%"} onStart={begin} onChange={(v) => live({ shake: v })} onCommit={done} />
      <span className="ns-lbl">{t("ls.edge")}</span><Seg value={edge} label={t("ls.edge")} options={(["paper", "torn", "none"] as Edge369[]).map((v) => ({ v, label: t("ls.e." + v) }))} onChange={(v) => { setEdge(v); void redress(id, v, shadow); }} />
      <h3 className="ns-lbl ls369h">{t("ls.layers")}</h3><p className="hint">{t("ls.layersHint")}</p>
      <ul className="ls369l">{list.map((c) => { const l = C.layOf(c)!; const a = c.type === "media" ? p.assets[c.asset] : null; return <li key={c.id} className={selId === c.id ? "on" : ""} data-testid="ls-layer">
        <button type="button" className="ls369t" onClick={() => editor.select([c.id])} aria-label={c.name || (c.type === "text" ? c.text : "")}>{a?.thumb ? <img src={a.thumb} alt="" /> : <Icon name="text" />}</button>
        <div><b dir="auto">{l.cover ? t("ls.bg") : c.type === "text" ? c.text : c.name}</b>
          <label><small>{t("ls.near")}</small><input className="ns-range" type="range" min={0} max={1} step={0.01} value={l.z} disabled={l.cover} aria-label={t("ls.depth")} onPointerDown={() => editor.begin("depth")} onChange={(e) => editor.live((q) => { const x = C.findClip(q, c.id); if (x?.clip.lay) x.clip.lay = { ...x.clip.lay, z: +e.target.value }; })} onPointerUp={() => { editor.commit(); run("depth", (q) => C.layoutScene369(q, id)); }} data-testid="ls-z" /><small>{t("ls.far")}</small></label>
          {!l.cover && <select className="ns-input" value={l.enter} aria-label={t("ls.enter")} onChange={(e) => setLay(c.id, (x) => { x.lay = { ...x.lay!, enter: e.target.value as Enter369 }; }, "entrance")}>{C.ENTERS369.map((v) => <option key={v} value={v}>{t("ls.in." + v)}</option>)}</select>}</div>
        <Btn ghost icon="trash" label={t("ls.remove")} onClick={() => run("remove piece", (q) => { for (const tr of q.tracks) tr.clips = tr.clips.filter((x) => x.id !== c.id); C.pruneScenes369(q); })} /></li>; })}</ul>
      <Btn icon="text" onClick={addWords} testid="ls-title">{t("ls.addTitle")}</Btn></>}
  </div>);
}
