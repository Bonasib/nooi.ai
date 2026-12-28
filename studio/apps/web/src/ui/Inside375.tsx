// (v375) "What's inside" — the window behind the icon on a picked clip: the frame with everything found in it outlined, the moments each
// thing is seen, and for each thing what to do with it: replace it, change one thing about it, give a person another face, take it
// out; add something new; and the voices, music and sounds, each with its own seconds. Several changes are made in one go, the price
// first. The result becomes a version of the clip: the original is one tap away. See ../inside375.ts and lib/inside375.js.
import { useTranslation } from "react-i18next";
import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, PointerEvent as RPE } from "react";
import { Btn, Icon, Seg } from "@nooi/ui";
import * as C from "@nooi/editor-core";
import type { Asset, Clip, MediaClip } from "@nooi/editor-core";
import { api } from "../api";
import { at } from "../site";
import { createStore, editor, toast, ui, useEditorVersion, useUI } from "../state";
import { urlOf } from "../media/library";
import { look370, pick370 } from "../media/split370";
import { in375, kept375, look375, make375, no375, open375, part375, path375, resume375, toServer375, switch375 } from "../inside375";
import type { Change375, Item375, Mode375, Scan375, Sound375 } from "../inside375";
import { charPic } from "./Replace";
import { VOICES231, charsNow } from "./Mentions";
import { useCast } from "./Avatars328";
import { useClones } from "./Voice327";
import { useSyncExternalStore } from "react";

const useIn = <K,>(pick: (s: ReturnType<typeof in375.get>) => K): K => useSyncExternalStore(in375.subscribe, () => pick(in375.get()));
const clock = (s: number) => { const m = Math.floor(s / 60), x = Math.floor(s % 60); return m + ":" + String(x).padStart(2, "0"); };
const GROUP: [string, string, (k: string) => boolean][] = [["people", "users", (k) => k === "person"], ["animals", "paw", (k) => k === "animal"], ["things", "cube", (k) => k === "object" || k === "vehicle" || k === "building"], ["places", "image", (k) => k === "place"], ["texts", "text", (k) => k === "text"]];
const ICON: Record<string, string> = { person: "users", animal: "paw", vehicle: "cube", building: "home", object: "cube", place: "image", text: "text", speech: "mic", music: "audio", ambience: "wave", effect: "wave" };
const EDITS: Record<string, [string[], string[]]> = {
  person: [["a long red coat", "a black suit", "short curly hair", "add sunglasses", "a warm smile"], ["معطف أحمر طويل", "بدلة سوداء", "شعر قصير مجعّد", "أضف نظارة شمسية", "ابتسامة دافئة"]],
  animal: [["white fur", "a red collar", "much bigger", "a small hat"], ["فرو أبيض", "طوق أحمر", "أكبر بكثير", "قبعة صغيرة"]],
  vehicle: [["matte black paint", "bright red", "covered in snow", "headlights on"], ["طلاء أسود غير لامع", "أحمر زاهٍ", "مغطاة بالثلج", "الأضواء مضاءة"]],
  place: [["at sunset", "at night with lights", "in winter with snow", "after the rain"], ["وقت الغروب", "في الليل مع أضواء", "في الشتاء مع ثلج", "بعد المطر"]],
  text: [["the words “SALE”", "in Arabic", "neon letters", "gold letters"], ["كلمة «تخفيضات»", "بالعربية", "حروف نيون", "حروف ذهبية"]],
  object: [["in gold", "in bright red", "made of glass", "twice as big"], ["بلون ذهبي", "بأحمر زاهٍ", "مصنوع من الزجاج", "ضعف الحجم"]] };
const TO: Record<string, [string[], string[]]> = {
  person: [["an elegant woman in a suit", "an old man with a white beard", "a shiny humanoid robot"], ["امرأة أنيقة ببدلة", "رجل كبير بلحية بيضاء", "روبوت لامع على شكل إنسان"]],
  animal: [["a white Arabian horse", "a falcon", "a friendly lion cub"], ["حصان عربي أبيض", "صقر", "شبل أسد لطيف"]],
  vehicle: [["a red sports car", "a vintage car", "a white electric car"], ["سيارة رياضية حمراء", "سيارة كلاسيكية قديمة", "سيارة كهربائية بيضاء"]],
  place: [["a desert at sunset", "a modern city at night", "a green forest"], ["صحراء وقت الغروب", "مدينة حديثة في الليل", "غابة خضراء"]],
  text: [["a neon sign", "my logo", "nothing written, a plain surface"], ["لافتة نيون", "شعاري", "سطح بلا كتابة"]],
  object: [["a golden version of it", "a luxury perfume bottle", "a green plant in a pot"], ["نسخة ذهبية منه", "زجاجة عطر فاخرة", "نبتة خضراء في أصيص"]],
  music: [["calm piano", "warm oud and light drums", "energetic electronic beat"], ["بيانو هادئ", "عود دافئ مع إيقاع خفيف", "إيقاع إلكتروني حماسي"]],
  ambience: [["soft rain", "a quiet café", "waves on a beach"], ["مطر خفيف", "مقهى هادئ", "أمواج على الشاطئ"]],
  effect: [["a deep impact", "a door closing", "a soft bell"], ["ضربة عميقة", "باب يُغلق", "جرس ناعم"]] };
const DIAS: [string, string, string][] = [["", "As written", "كما هي مكتوبة"], ["najdi", "Najdi", "نجدي"], ["hijazi", "Hijazi", "حجازي"], ["gulf", "Gulf", "خليجي"], ["egy", "Egyptian", "مصري"], ["lev", "Levantine", "شامي"]];
// what was chosen for each clip while the studio stays open (closing the window loses nothing)
const KEEP = createStore<Record<string, { ch: Record<string, Change375>; mine: Item375[] }>>({});
const useKeep = (id: string) => useSyncExternalStore(KEEP.subscribe, () => KEEP.get()[id]);

// ---------------- the icon on a picked clip
// (v378) on a phone the tap that picks a clip puts this button under the same finger, and the end of that tap opened the window by
// itself: only a tap that also began on the button opens it
export function InsideButton({ c, zoom }: { c: Clip; zoom: number }) {
  const { t } = useTranslation(); const down = useRef(false); const run = useIn((s) => s.runs[c.id]); if (no375(c)) return null; const w = c.dur * zoom, small = w < 64;
  const label = run ? t("in.busyOn", { k: Math.round(run.k * 100) }) : t("in.open");
  return (<div className="in375a" style={small ? { left: (c.start + c.dur) * zoom + 3 } : { left: c.start * zoom, width: w }}>
    <button type="button" className={"in375b" + (run ? " run" : "") + (w > 210 ? " wide" : "")} style={run ? ({ "--k": run.k } as CSSProperties) : undefined} aria-label={label} title={label} data-testid="inside-open"
      onPointerDown={(e) => { e.stopPropagation(); down.current = true; }} onClick={(e) => { e.stopPropagation(); const own = down.current || !e.detail; down.current = false; if (own) open375(c.id); }}><Icon name="inside" size={16} />{w > 210 && <span>{run ? Math.round(run.k * 100) + "%" : t("in.short")}</span>}</button></div>);
}

// ---------------- before / after: the original under the new one, a line dragged across
function Compare({ c, a, orig, off, part }: { c: MediaClip; a: Asset; orig: Asset; off: number; part: [number, number] | null }) {
  const { t } = useTranslation(); const [u, setU] = useState<[string, string] | null>(null); const [x, setX] = useState(50); const A = useRef<HTMLVideoElement>(null), B = useRef<HTMLVideoElement>(null);
  useEffect(() => { let on = true; void Promise.all([urlOf(orig, false), urlOf(a, false)]).then(([p, q]) => on && p && q && setU([p, q])); return () => { on = false; }; }, [a.id, orig.id]);
  useEffect(() => { const n = B.current, o = A.current; if (!u || !n || !o || !part) return; const [s, e] = part; const f = () => { if (n.currentTime >= e - 0.05 || n.currentTime < s - 0.3) n.currentTime = s; const want = n.currentTime + off; if (Math.abs(o.currentTime - want) > 0.12) o.currentTime = want; if (n.paused !== o.paused) { if (n.paused) o.pause(); else void o.play().catch(() => {}); } };
    n.currentTime = s; void n.play().catch(() => {}); const i = setInterval(f, 120); return () => { clearInterval(i); n.pause(); o.pause(); }; }, [u, part?.[0], part?.[1], off]);
  if (!u) return <div className="in375s wait" />; const clip = { clipPath: `inset(0 0 0 ${x}%)` };
  return (<div className="in375s cmp" dir="ltr" style={{ aspectRatio: `${a.w || 16} / ${a.h || 9}`, "--ar": (a.w || 16) / (a.h || 9) } as CSSProperties} data-testid="in-compare">
    {a.kind === "image" ? <><img src={u[0]} alt="" /><img src={u[1]} alt="" style={clip} /></> : <><video ref={A} src={u[0]} muted playsInline preload="auto" /><video ref={B} src={u[1]} muted playsInline preload="auto" style={clip} /></>}
    <i style={{ left: x + "%" }} aria-hidden="true" /><b className="l">{t("in.before")}</b><b className="r">{t("in.after")}</b>
    <input type="range" min={0} max={100} value={x} onChange={(e) => setX(+e.target.value)} aria-label={t("in.compare")} /></div>);
}

// ---------------- the frame, with everything found in it
const SHAPE = new Map<string, { a: Uint8Array; w: number; h: number }>(); const fine = () => matchMedia("(pointer: fine)").matches && (navigator.hardwareConcurrency || 0) > 3;
function Stage({ s, k, items, sel, done, words, marking, onPick, onMark }: { s: Scan375; k: number; items: Item375[]; sel: string; done: (id: string) => boolean; words: (i: Item375) => string; marking: boolean; onPick: (id: string) => void; onMark: (b: number[]) => void }) {
  const { t } = useTranslation(); const f = s.frames?.[k]; const cv = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null); const [d, setD] = useState<number[] | null>(null); const [dim, setDim] = useState<[number, number]>([s.w || 16, s.h || 9]);
  const boxOf = (i: Item375): number[] | null => { if (s.image || i.mine) return i.box && (s.image || i.at == null || i.at === f?.t) ? i.box : null; const q = i.track?.find((x) => x[0] === f?.t); return q ? q.slice(1) : i.at === f?.t ? i.box || null : null; };
  const shown = items.map((i) => ({ i, b: boxOf(i) })).filter((x) => x.b).sort((a, b) => b.b![2] * b.b![3] - a.b![2] * a.b![3]); const cur = shown.find((x) => x.i.id === sel);
  // on a computer the picked thing is outlined by its exact shape (found on this device, the same tool as Split into layers)
  useEffect(() => { const el = cv.current; if (!el) return; const x = el.getContext("2d")!; x.clearRect(0, 0, el.width, el.height); if (!cur || !f || !fine() || cur.i.kind === "place" || cur.i.mine) return; let on = true; const id = f.url + cur.i.id;
    const draw = (m: { a: Uint8Array; w: number; h: number }) => { if (!on) return; el.width = m.w; el.height = m.h; const o = x.createImageData(m.w, m.h), r = Math.max(1, Math.round(Math.max(m.w, m.h) / 420)); for (let y = 0; y < m.h; y++) for (let q = 0; q < m.w; q++) { const p = y * m.w + q, v = m.a[p] > 127; if (!v) continue; const e = q < r || y < r || q >= m.w - r || y >= m.h - r || m.a[p - r] < 128 || m.a[p + r] < 128 || m.a[p - r * m.w] < 128 || m.a[p + r * m.w] < 128; o.data.set([217, 244, 59, e ? 255 : 46], p * 4); } x.putImageData(o, 0, 0); };
    if (SHAPE.has(id)) { draw(SHAPE.get(id)!); return () => { on = false; }; }
    const tm = setTimeout(() => void (async () => { try { const bm = await createImageBitmap(await (await fetch(at(f.url))).blob()); const L = await look370(bm); if (!on) return; const [bx, by, w, h] = cur.b!; const g = await pick370({ box: [bx, by, Math.min(1, bx + w), Math.min(1, by + h)] }); let n = 0; for (const v of g.a) if (v > 127) n++; const sh = n / g.a.length; if (sh < 0.0005 || sh > Math.min(0.9, w * h * 2.2)) return; const m = { a: g.a, w: L.w, h: L.h }; SHAPE.set(id, m); draw(m); } catch { /* the box is enough */ } })(), 350);
    return () => { on = false; clearTimeout(tm); }; }, [f?.url, cur?.i.id]);
  const rel = (e: RPE) => { const r = box.current!.getBoundingClientRect(); return [Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))]; };
  const down = (e: RPE) => { if (!marking) return; e.preventDefault(); const [x0, y0] = rel(e); box.current!.setPointerCapture(e.pointerId); let b = [x0, y0, 0, 0]; const mv = (ev: PointerEvent) => { const [x, y] = rel(ev as unknown as RPE); b = [Math.min(x0, x), Math.min(y0, y), Math.abs(x - x0), Math.abs(y - y0)]; setD(b); };
    const up = () => { const el = box.current; el?.removeEventListener("pointermove", mv); el?.removeEventListener("pointerup", up); el?.removeEventListener("pointercancel", up); setD(null); if (b[2] < 0.03 || b[3] < 0.03) b = [Math.max(0, x0 - 0.1), Math.max(0, y0 - 0.1), 0.2, 0.2]; onMark(b.map((v) => Math.round(v * 1000) / 1000)); };
    box.current!.addEventListener("pointermove", mv); box.current!.addEventListener("pointerup", up); box.current!.addEventListener("pointercancel", up); };
  if (!f) return null;
  return (<div className={"in375s" + (marking ? " mark" : "") + (cur ? " has" : "")} ref={box} dir="ltr" style={{ aspectRatio: `${dim[0]} / ${dim[1]}`, "--ar": dim[0] / dim[1] } as CSSProperties} onPointerDown={down} data-testid="in-stage">
    <img src={at(f.url)} alt={s.scene || ""} draggable={false} onLoad={(e) => setDim([e.currentTarget.naturalWidth || 16, e.currentTarget.naturalHeight || 9])} /><canvas ref={cv} aria-hidden="true" />
    {shown.map(({ i, b }) => <button key={i.id} type="button" className={"bx" + (sel === i.id ? " on" : "") + (done(i.id) ? " set" : "") + (b![1] < 0.07 ? " low" : "")} aria-pressed={sel === i.id} disabled={marking} style={{ left: b![0] * 100 + "%", top: b![1] * 100 + "%", width: b![2] * 100 + "%", height: b![3] * 100 + "%" }} onClick={() => onPick(i.id)} data-testid={"in-box-" + i.id}><span dir="auto">{done(i.id) && <Icon name="check" size={14} />}{words(i)}</span></button>)}
    {d && <i className="dr" style={{ left: d[0] * 100 + "%", top: d[1] * 100 + "%", width: d[2] * 100 + "%", height: d[3] * 100 + "%" }} />}</div>);
}

// ---------------- the window
export function InsideDialog() {
  const id = useIn((s) => s.clip); useEditorVersion(); const pid = editor.project.id; useEffect(() => { void resume375(); }, [pid]);
  const c = id ? C.findClip(editor.project, id)?.clip : null; useEffect(() => { if (id && !c) in375.set({ clip: null }); }, [id, !c]);
  if (!id || !c || c.type !== "media") return null; const a = editor.project.assets[c.asset]; if (!a) return null;
  return <Window key={id} c={c} a={a} />;
}
function Window({ c, a }: { c: MediaClip; a: Asset }) {
  const { t } = useTranslation(); const lang = useUI((s) => s.lang), ar = lang === "ar"; const root = useRef<HTMLDivElement>(null); const close = () => in375.set({ clip: null });
  const [me, setMe] = useState(api.me); useEffect(() => { void api.init().then(() => setMe({ ...api.me })); return api.on(() => setMe({ ...api.me })); }, []);
  useEffect(() => { const b = document.activeElement as HTMLElement | null; root.current?.focus({ preventScroll: true }); const k = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); close(); } else if (e.key === "Tab") { const f = [...root.current!.querySelectorAll<HTMLElement>("button:not(:disabled),input:not(:disabled),textarea,select,a[href]")].filter((x) => x.offsetParent); if (f.length && (e.shiftKey ? document.activeElement === f[0] : document.activeElement === f[f.length - 1])) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } } else e.stopPropagation(); }; addEventListener("keydown", k, true); return () => { removeEventListener("keydown", k, true); b?.focus?.({ preventScroll: true }); }; }, []);
  const why = no375(c); const [s, setS] = useState<Scan375 | null>(() => kept375(c, a)); const [step, setStep] = useState<"" | "send" | "look">(""); const [err, setErr] = useState(""); const [hearing, setHearing] = useState(false);
  const run = useIn((x) => x.runs[c.id]), fail = useIn((x) => x.fail[c.id]), checks = useIn((x) => x.checks[a.id]); const vers = c.vers375 || []; const made = vers.length > 1 && c.asset !== vers[0].asset; const [again, setAgain] = useState(false);
  const store = c.id + "|" + a.id; const kept = useKeep(store); const ch = kept?.ch || {}, mine = kept?.mine || [];
  const setCh = (k: string, v: Change375 | null) => KEEP.set((o) => { const q = o[store] || { ch: {}, mine: [] }, n = { ...q.ch }; if (v) n[k] = v; else delete n[k]; return { [store]: { ...q, ch: n } }; });
  const setMine = (f: (l: Item375[]) => Item375[]) => KEEP.set((o) => { const q = o[store] || { ch: {}, mine: [] }; return { [store]: { ...q, mine: f(q.mine) } }; });
  const [sel, setSel] = useState(""); const [k, setK] = useState(0); const [marking, setMarking] = useState<"" | "thing" | "add">(""); const [eng, setEng] = useState<"best" | "real" | "">(""); const [n, setN] = useState<"1" | "2" | "3">("1"); const [ok, setOk] = useState(false); const [cost, setCost] = useState<number | null>(null); const [cwhy, setCwhy] = useState("");
  const say = (e: unknown) => { const x = e as { message?: string; errorAr?: string }; return (ar && x.errorAr) || x.message || t("ai.failed"); };
  const start = async (o: { again?: boolean } = {}) => { setErr(""); setStep("send"); try { const r = await look375(c, a, { ...o, onStep: setStep }); setS(r); setAgain(true); const f = r.items[0]; if (f && r.frames) setK(Math.max(0, r.frames.findIndex((x) => x.t === (f.at ?? null)))); } catch (e) { setErr(say(e)); } finally { setStep(""); } };
  const can = api.online && me.signedIn && !why; const showNew = made && !again && !run;
  useEffect(() => { const q = kept375(c, a); setS(q); setSel(""); setAgain(false); }, [a.id]);
  useEffect(() => { if (can && !s && !step && !err && !showNew && !run) void start(); }, [can, a.id, showNew, !!run]);
  const items = useMemo(() => [...(s?.items || []), ...mine], [s, mine]); const sounds = s?.sounds || []; const all: (Item375 | Sound375)[] = [...items, ...sounds]; const isS = (x: Item375 | Sound375): x is Sound375 => "from" in x && !("mine" in x);
  const ready = all.map((x) => (ch[x.id] ? toServer375(x, ch[x.id], isS(x)) : null)).filter(Boolean) as Record<string, unknown>[]; const vis = ready.some((r) => !sounds.some((q) => q.id === r.id));
  const video = a.kind === "video"; const E = eng || (s?.people === "real" && s.engines.real ? "real" : s && !s.engines.best && s.engines.real ? "real" : "best"); const rights = ready.some((r) => r.pic && !r.char && (r.face || items.find((i) => i.id === r.id)?.kind === "person")); const nv = vis ? +n : 1;
  const sig = JSON.stringify([ready, E, s?.url, rights && ok]);
  useEffect(() => { setCost(null); setCwhy(""); if (!s || !ready.length || !me.signedIn) return; let live = true; const tm = setTimeout(() => { api.req<{ total: number; ready?: boolean }>("/v1/replace136/quote", { json: { ...(s.job ? { job: s.job } : { src: s.src }), part: s.part, in375: 1, eng: E, consent: true, lang, changes: ready } }).then((q) => { if (!live) return; setCost(q.total); if (q.ready === false) setCwhy(t("rp.notReady")); }).catch((e) => live && setCwhy(say(e))); }, 350); return () => { live = false; clearTimeout(tm); }; }, [sig, me.signedIn]);
  useEffect(() => { if (fail) in375.set((q) => ({ fail: { ...q.fail, [c.id]: "" } })); }, [sig]);   // what went wrong is about the changes as they were
  const poor = !me.free && me.credits != null && cost != null && cost * nv > me.credits; const go = () => { if (!s || !ready.length) return; void make375(c, a, s, ready, { eng: E, n: nv, consent: ok, title: a.name.replace(/ ✦\d*$/, "") + " · " + t("in.changed") }); };
  const pick = (x: string) => { const same = sel === x; setSel(same ? "" : x); if (same) return; const i = items.find((q) => q.id === x); if (i && s?.frames && !s.image) { const f = s.frames[k]?.t, here = i.track?.some((q) => q[0] === f) || i.at === f; if (!here && i.at != null) setK(Math.max(0, s.frames.findIndex((q) => q.t === i.at))); } setTimeout(() => root.current?.querySelector(`[data-row="${x}"]`)?.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }), 60); };
  const mark = (b: number[]) => { const add = marking === "add", id = (add ? "a" : "x") + (1 + Math.max(0, ...mine.filter((m) => m.id[0] === (add ? "a" : "x")).map((m) => +m.id.slice(1)))); setMarking(""); setMine((l) => [...l, { id, kind: "object", name: "", box: b, at: s?.frames?.[k]?.t ?? null, mine: true, ...(add ? { add: true } : {}) }]); setCh(id, { mode: "to" }); setSel(id); setTimeout(() => root.current?.querySelector<HTMLElement>(`[data-row="${id}"] input,[data-row="${id}"] textarea`)?.focus(), 80); };
  const seenAt = items.find((i) => i.id === sel); const groups = GROUP.map(([g, ic, f]) => ({ g, ic, l: items.filter((i) => !i.mine && f(i.kind)) })).filter((x) => x.l.length); const own = items.filter((i) => i.mine);
  const row = (x: Item375 | Sound375) => <Row key={x.id} x={x} sound={isS(x)} open={sel === x.id} onOpen={() => pick(x.id)} ch={ch[x.id]} set={(v) => setCh(x.id, v)} ok={!!ready.find((r) => r.id === x.id)} src={s!.url} one={items.length === 1}
    rename={(v) => setMine((l) => l.map((m) => (m.id === x.id ? { ...m, name: v } : m)))} drop={() => { setMine((l) => l.filter((m) => m.id !== x.id)); setCh(x.id, null); setSel(""); }} layer={() => { close(); editor.select([c.id]); ui.set((u) => ({ rail: "stock", panelOpen: true, sub: { ...u.sub, stock: "split" } })); }} />;
  return (<div className="modal in375m" onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }}><div className="in375w" role="dialog" aria-modal="true" aria-label={t("in.title")} ref={root} tabIndex={-1} data-testid="inside">
    <header><span className="ic"><Icon name="inside" size={20} /></span><div><h2 className="ns-h2">{t("in.title")}</h2><p dir="auto">{s?.scene || c.name || a.name}</p></div><Btn icon="close" ghost label={t("insp.close")} onClick={close} testid="in-close" /></header>
    {vers.length > 1 && <div className="vers" role="group" aria-label={t("in.versions")}>{vers.map((v, i) => <button key={v.asset} type="button" className="chip" aria-pressed={c.asset === v.asset} onClick={() => switch375(c.id, v.asset)} data-testid={"in-ver-" + i}>{i ? t("in.version", { n: i }) : t("in.original")}</button>)}</div>}
    {why ? <div className="empty"><Icon name="inside" size={22} /><p>{t("in.no." + why)}</p></div>
      : !api.online ? <div className="empty"><p>{t("ai.offline")}</p></div>
      : !me.signedIn ? <div className="empty"><Icon name="ai" size={20} /><p>{t("in.signIn")}</p><a className="ns-btn primary" href={at("/?signin=1")}>{t("ai.signInBtn")}</a></div>
      : showNew ? <div className="new"><>{a.kind === "audio" ? <Player a={a} /> : <Compare c={c} a={a} orig={editor.project.assets[vers[0].asset]} off={vers.find((v) => v.asset === c.asset)?.off || 0} part={part375(c, a)} />}</>
          {checks && <ul className="ck">{checks.map((x, i) => <li key={i} className={x.done ? "" : "no"}><Icon name={x.done ? "check" : "close"} size={16} /><span dir="auto">{x.note || x.name}</span></li>)}</ul>}
          <div className="acts"><Btn primary icon="check" onClick={close} testid="in-keep">{t("in.keep")}</Btn><Btn icon="undo" onClick={() => switch375(c.id, vers[0].asset)} testid="in-back">{t("in.back")}</Btn><Btn icon="inside" onClick={() => void start()} testid="in-more">{t("in.more")}</Btn></div></div>
      : err ? <div className="empty"><p className="warnline" data-testid="in-err">{err}</p><Btn icon="undo" onClick={() => void start()}>{t("in.retry")}</Btn></div>
      : !s ? (run ? null : <div className="load" role="status" data-testid="in-load"><span className="scan">{a.thumb ? <img src={a.thumb} alt="" /> : <Icon name={a.kind === "audio" ? "audio" : "image"} size={24} />}<i /></span><b>{t(step === "send" ? "in.sending" : a.kind === "audio" ? "in.listening" : "in.looking")}</b><p className="hint">{t("in.free")}</p></div>)
      : <div className={"body" + (s.audio ? " snd" : "")}>
        {!s.audio && <div className="view"><Stage s={s} k={k} items={items} sel={sel} done={(i) => !!ready.find((r) => r.id === i)} words={(i) => (i.add && ch[i.id]?.to) || nameOf(i, t)} marking={!!marking} onPick={pick} onMark={mark} />
          {(s.frames?.length || 0) > 1 && <div className="strip" dir="ltr" role="group" aria-label={t("in.moments")}>{s.frames!.map((f, i) => { const on = seenAt && !seenAt.mine && seenAt.seen?.some(([x, y]) => (f.t || 0) >= x - 0.01 && (f.t || 0) <= y + 0.01); return <button key={i} type="button" aria-pressed={i === k} className={on ? "seen" : ""} onClick={() => setK(i)} aria-label={t("in.at", { t: clock(f.t || 0) })}><img src={at(f.url)} alt="" loading="lazy" /><span>{clock(f.t || 0)}</span></button>; })}</div>}
          {marking ? <p className="hint mk" role="status">{t(marking === "add" ? "in.markAdd" : "in.markThing")} <button type="button" className="linkbtn" onClick={() => setMarking("")}>{t("in.cancel")}</button></p>
            : <div className="tools"><Btn icon="plus" onClick={() => { setSel(""); setMarking("add"); }} testid="in-add">{t("in.add")}</Btn><Btn icon="target" onClick={() => { setSel(""); setMarking("thing"); }} testid="in-mark">{t("in.mark")}</Btn></div>}
          {(s.moments?.length || 0) > 0 && <details className="mom379" data-testid="in-happens"><summary><Icon name="film2" size={16} />{t("in.happens")}</summary>{s.story && <p dir="auto">{s.story}</p>}<ol>{s.moments!.map((m, i) => <li key={i}><button type="button" onClick={() => { const f = s.frames || []; if (f.length) setK(f.reduce((b, x, q) => (Math.abs((x.t || 0) - (m.s + m.e) / 2) < Math.abs((f[b].t || 0) - (m.s + m.e) / 2) ? q : b), 0)); }}><span dir="ltr">{clock(m.s)}</span><span dir="auto">{m.what}</span></button></li>)}</ol></details>}</div>}
        <div className="list">
          {s.failed && <p className="hint warnline" data-testid="in-basic">{t("in.basic")} <button type="button" className="linkbtn" onClick={() => void start({ again: true })}>{t("in.retry")}</button>{s.why && me.free ? <small dir="ltr"> {s.why}</small> : null}</p>}
          {!s.audio && !s.failed && !items.length && <p className="hint">{t("in.nothing")}</p>}
          {own.length > 0 && <section><h3 className="ns-h3"><Icon name="target" size={16} />{t("in.g.mine")}</h3>{own.map(row)}</section>}
          {groups.map(({ g, ic, l }) => <section key={g}><h3 className="ns-h3"><Icon name={ic} size={16} />{t("in.g." + g)}</h3>{l.map(row)}</section>)}
          {(sounds.length > 0 || s.hasSound) && <section><h3 className="ns-h3"><Icon name="audio" size={16} />{t("in.g.sounds")}</h3>{sounds.map(row)}
            {!sounds.length && <p className="hint">{t("in.silent")}</p>}
            {s.canHear && !s.heard && <Btn icon="captions" disabled={hearing} onClick={() => { setHearing(true); look375(c, a, { hear: true }).then(setS).catch((e) => toast(say(e), "warn")).finally(() => setHearing(false)); }} testid="in-hear">{hearing ? t("in.hearing") : t("in.hear")}{s.hearPrice ? " · " + t("ai.credits", { n: s.hearPrice }) : ""}</Btn>}</section>}
        </div></div>}
    {s && !showNew && !why && (run || ready.length > 0 || fail) && <footer>
      {run ? <Busy /> : <>
        {fail && <p className="hint warnline" role="alert" data-testid="in-fail">{fail}</p>}
        {ready.length > 0 && <><div className="picks">{ready.map((r) => { const x = all.find((q) => q.id === r.id)!; return <span key={String(r.id)} className="pk"><button type="button" onClick={() => pick(x.id)} dir="auto">{label(x, ch[x.id], t)}</button><button type="button" className="x" aria-label={t("in.keepAs", { n: nameOf(x, t) })} onClick={() => setCh(x.id, null)}><Icon name="close" size={14} /></button></span>; })}</div>
          <div className="opts">{video && vis && s.engines.best && s.engines.real && <div className="o"><Seg label={t("in.engine")} value={E} onChange={setEng} options={[{ v: "best", label: t("in.e.best") }, { v: "real", label: t("in.e.real") }]} /><small>{t("in.e." + E + "Hint")}</small></div>}
            {vis && <div className="o v"><Seg label={t("rp.versions")} value={n} onChange={setN} options={[{ v: "1", label: "1" }, { v: "2", label: "2" }, { v: "3", label: "3" }]} /><small>{t("rp.versions")}</small></div>}</div>
          {rights && <label className="ck1"><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} data-testid="in-ok" /><span>{t("in.rights")}</span></label>}
          {cwhy && <p className="hint warnline" data-testid="in-why">{cwhy}</p>}
          <Btn primary icon="sparkle" disabled={cost == null || !!cwhy || poor || (rights && !ok)} onClick={go} testid="in-go">{t(ready.length > 1 ? "in.goN" : "in.go", { n: ready.length })}{cost ? " · " + t("ai.credits", { n: cost * nv }) : cost === 0 ? " · " + t("ai.free") : ""}</Btn>{poor && <p className="hint warnline">{t("in.poor")}</p>}</>}</>}
    </footer>}
    {!s && run && <footer><Busy /></footer>}
  </div></div>);
  function Busy() { return <div className="aibusy" role="status" data-testid="in-busy"><span>{run!.step}</span><i style={{ width: Math.round(run!.k * 100) + "%" }} /><small>{t("in.closeOk")}</small></div>; }
}
type T = (k: string, o?: Record<string, unknown>) => string;
const nameOf = (x: Item375 | Sound375, t: T) => ("from" in x ? (x.text ? "«" + x.text.slice(0, 34) + (x.text.length > 34 ? "…" : "") + "»" : x.name || t("in.snd." + x.kind)) : x.name || t(x.add ? "in.newOne" : "in.newThing"));
function label(x: Item375 | Sound375, c: Change375, t: T) { const n = nameOf(x, t); if (c.mode === "remove") return t("in.l.remove", { n }); if (c.mode === "edit") return n + " · " + (c.edit || "").trim(); if (c.mode === "face") return t("in.l.face", { n }); if ("from" in x && x.kind === "speech") return n + " · " + (c.say?.trim() || t("rp.newVoice")); const to = (c.to || "").trim() || c.charName || t("rp.picture"); return "add" in x && x.add ? "+ " + to : `${n} ${/[\u0600-\u06ff]/.test(n + to) ? "←" : "→"} ${to}`; }
function Player({ a }: { a: Asset }) { const [u, setU] = useState<string | null>(null); useEffect(() => { void urlOf(a, false).then(setU); }, [a.id]); return u ? <audio controls src={u} style={{ width: "100%" }} /> : null; }

// ---------------- one thing and what to do with it
let AU: HTMLAudioElement | null = null;
function Hear({ src, from, to }: { src: string; from: number; to: number }) {
  const { t } = useTranslation(); const [on, setOn] = useState(false); useEffect(() => () => { AU?.pause(); }, []);
  const go = (e: React.MouseEvent) => { e.stopPropagation(); if (on) { AU?.pause(); return; } AU?.pause(); const el = (AU = new Audio(at(src) + "#t=" + from)); el.onpause = el.onerror = () => setOn(false); el.onloadedmetadata = () => { el.currentTime = from; }; el.ontimeupdate = () => { if (el.currentTime >= to + 0.05) el.pause(); }; setOn(true); void el.play().catch(() => setOn(false)); };
  return <button type="button" className="hr" onClick={go} aria-label={t(on ? "in.stop" : "in.play")} aria-pressed={on}><Icon name={on ? "pause" : "play"} size={16} /></button>;
}
function Row({ x, sound, open, onOpen, ch, set, ok, src, rename, drop, layer }: { x: Item375 | Sound375; sound: boolean; open: boolean; onOpen: () => void; ch?: Change375; set: (c: Change375 | null) => void; ok: boolean; src: string; one: boolean; rename: (v: string) => void; drop: () => void; layer: () => void }) {
  const { t } = useTranslation(); const lang = useUI((s) => s.lang), li = lang === "ar" ? 1 : 0; const it = x as Item375, sn = x as Sound375; const c: Change375 = ch || { mode: "to" }; const up = (p: Partial<Change375>) => set({ ...c, ...p }); const latest = useRef(c); latest.current = c;
  const cast = useCast(), chars = charsNow(), [clones] = useClones(); const person = !sound && it.kind === "person", speech = sound && sn.kind === "speech";
  const send = async (f?: File) => { if (!f) return; up({ picBusy: true, char: undefined, av: undefined, charName: undefined, charLook: undefined }); try { const u = path375(await api.upload(f, f.name || "picture.jpg")); set({ ...latest.current, pic: u, picBusy: false }); } catch { set({ ...latest.current, picBusy: false }); toast(t("rp.upload"), "warn"); } };
  const pickChar = async (cid: string) => { const q = chars.find((y) => y.id === cid); if (!q) return; if (c.char === cid) return up({ char: undefined, pic: undefined, charName: undefined, charLook: undefined }); up({ char: cid, av: undefined, charName: q.name, charLook: q.look || "", picBusy: true, pic: undefined }); const u = await charPic(q); set({ ...latest.current, pic: u, picBusy: false }); };
  const pickAv = (aid: string) => { const q = cast?.find((y) => y.id === aid); if (!q?.face) return; if (c.av === aid) return up({ av: undefined, pic: undefined, charName: undefined, charLook: undefined }); up({ av: aid, char: undefined, charName: q.name[0], charLook: q.who + ", wearing " + q.outfit, pic: path375(q.face) }); };
  const modes: [Mode375, string, string][] = sound ? [["to", speech ? "mic" : "transitions", speech ? "in.m.voice" : "in.m.to"], ["remove", "trash", "in.m.remove"]] : it.add ? [] : [["to", "transitions", "in.m.to"], ["edit", "brush", "in.m.edit"], ...(person && !it.mine ? [["face", "faceid", "in.m.face"] as [Mode375, string, string]] : []), ["remove", "trash", "in.m.remove"]];
  const kind = sound ? sn.kind : it.kind; const ideas = c.mode === "edit" ? (EDITS[kind] || EDITS.object)[li] : !sound && it.ideas?.length ? it.ideas : (TO[kind] || TO.object)[li]; const secs = sound ? `${clock(sn.from)}–${clock(sn.to)}` : it.seen?.length ? it.seen.map(([p, q]) => `${clock(p)}–${clock(q)}`).slice(0, 2).join("، ") : ""; const arab = /[\u0600-\u06ff]/.test(c.say?.trim() || sn.text || "");
  const quote = (v: string) => (c.mode === "edit" ? up({ edit: v }) : up({ to: v }));
  return (<div className={"rw" + (open ? " open" : "") + (ok ? " set" : "")} data-row={x.id}>
    <div className="hd"><button type="button" className="tp" aria-expanded={open} onClick={onOpen} data-testid={"in-" + x.id}>{!sound && it.thumb ? <img src={at(person && it.face ? it.face : it.thumb)} alt="" loading="lazy" /> : <span className="ph"><Icon name={ICON[kind] || "image"} size={18} /></span>}
      <span className="nm"><b dir="auto">{sound && sn.text ? sn.text : nameOf(x, t)}</b><small>{ok && ch ? <em dir="auto">{ch.mode === "remove" ? t("in.m.remove") : ch.mode === "face" ? t("in.m.face") : ch.mode === "edit" ? ch.edit : speech ? ch.say?.trim() || t("rp.newVoice") : (ch.to || "").trim() || ch.charName || t("rp.picture")}</em> : <>{t("in.k." + kind)}{secs && <span dir="ltr">{secs}</span>}</>}</small></span><Icon name={ok ? "check" : "chevron"} size={16} /></button>{sound && <Hear src={src} from={sn.from} to={sn.to} />}</div>
    {open && <div className="ed">
      {it.mine && !it.add && <label className="ns-field"><span>{t("in.whatIs")}</span><input className="ns-input" dir="auto" value={it.name} maxLength={80} onChange={(e) => rename(e.target.value)} placeholder={t("in.whatIsPh")} data-testid="in-name" /></label>}
      {modes.length > 0 && <div className="md" role="radiogroup" aria-label={t("in.do")}>{modes.map(([m, ic, l]) => <button key={m} type="button" role="radio" aria-checked={(ch ? c.mode : "") === m || (!ch && m === "to")} onClick={() => set(m === "remove" ? { mode: m } : { ...(c.mode === "remove" ? {} : c), mode: m, ...(speech && m === "to" ? { voice: c.voice || "woman" } : {}), ...(m === "face" && !c.pic ? { charName: undefined } : {}) })} data-testid={`in-m-${m}`}><Icon name={ic} size={18} /><span>{t(l)}</span></button>)}</div>}
      {c.mode === "remove" && ch ? <p className="hint">{t(sound ? "in.rmSound" : "in.rmThing")}</p>
        : speech ? <><label className="ns-field"><span>{t("rp.newVoice")}</span><select className="ns-input" value={ch ? c.voice || "woman" : ""} onChange={(e) => (e.target.value ? up({ voice: e.target.value }) : set(null))} data-testid="in-voice"><option value="">{t("in.sameVoice")}</option>{clones?.clones?.length ? <optgroup label={t("in.myVoices")}>{clones.clones.map((q) => <option key={q.id} value={q.id}>{q.name}</option>)}</optgroup> : null}<optgroup label={t("in.voices")}>{VOICES231.map(([k, en, arN]) => <option key={k} value={k}>{li ? arN : en}</option>)}</optgroup></select></label>
          {ch && arab && <label className="ns-field"><span>{t("in.dialect")}</span><select className="ns-input" value={c.dialect || ""} onChange={(e) => up({ dialect: e.target.value || undefined })}>{DIAS.map(([k, en, arN]) => <option key={k} value={k}>{li ? arN : en}</option>)}</select></label>}
          <label className="ns-field"><span>{t("rp.say")}</span><textarea className="ns-input" rows={2} dir="auto" value={c.say || ""} onChange={(e) => up({ say: e.target.value, voice: c.voice || "woman" })} placeholder={sn.text || t("rp.sayPh")} data-testid="in-say" /></label></>
        : <>{c.mode !== "face" && <><textarea className="ns-input" rows={2} dir="auto" value={(c.mode === "edit" ? c.edit : c.to) || ""} onChange={(e) => quote(e.target.value)} placeholder={t(it.add ? "in.addPh" : c.mode === "edit" ? "in.editPh" : "in.toPh")} aria-label={t(it.add ? "in.add" : c.mode === "edit" ? "in.m.edit" : "in.m.to")} data-testid="in-to" />
            <div className="idea">{ideas.map((v) => <button key={v} type="button" className="chip" dir="auto" onClick={() => quote(v)}>{v}</button>)}</div></>}
          {!sound && c.mode !== "edit" && <div className="pics"><label className={"ns-btn" + (c.picBusy ? " off" : "")}><Icon name="upload" size={16} />{c.picBusy ? t("rp.picUp") : c.pic && !c.char && !c.av ? t("rp.picChange") : t(person ? "in.photo" : "rp.picAdd")}<input type="file" accept="image/*" hidden onChange={(e) => { void send(e.target.files?.[0]); e.target.value = ""; }} data-testid="in-pic" /></label>
            {c.pic && <span className="got"><img src={at(c.pic)} alt="" /><button type="button" aria-label={t("in.noPic")} onClick={() => up({ pic: undefined, char: undefined, av: undefined, charName: undefined, charLook: undefined })}><Icon name="close" size={14} /></button></span>}</div>}
          {person && c.mode !== "edit" && (chars.length > 0 || (c.mode !== "face" && (cast?.length || 0) > 0)) && <><span className="ns-lbl">{t("in.whoElse")}</span><div className="who">{chars.map((q) => <button key={q.id} type="button" aria-pressed={c.char === q.id} onClick={() => void pickChar(q.id)} title={q.name}>{q.photo ? <img src={q.photo} alt="" /> : <span className="ph"><Icon name="users" size={16} /></span>}<small dir="auto">{q.name}</small></button>)}
            {(c.mode === "face" ? [] : cast || []).map((q) => <button key={q.id} type="button" aria-pressed={c.av === q.id} onClick={() => pickAv(q.id)} title={q.who}>{q.thumb ? <img src={at(q.thumb)} alt="" loading="lazy" /> : <span className="ph"><Icon name="users" size={16} /></span>}<small dir="auto">{q.name[li]}</small></button>)}</div></>}
          {c.mode === "face" && <p className="hint">{t("in.faceHint")}</p>}</>}
      <div className="ft">{it.mine ? <button type="button" className="linkbtn" onClick={drop}>{t("in.drop")}</button> : ch ? <button type="button" className="linkbtn" onClick={() => set(null)}>{t("in.leave")}</button> : <span />}{!sound && !it.mine && it.kind !== "place" && <button type="button" className="linkbtn" onClick={layer} data-testid="in-layer">{t("in.layer")}</button>}</div>
    </div>}</div>);
}
