// (v380) Edit Room: the project (a video, the edits stacked on it, their versions), saving, and the work on the server.
// Every result is the whole video with some seconds changed, so an edit is only "show this file between a and b".
import { api } from "../api";
import type { Job } from "../api";
import { setLite } from "../net383";
import { createStore, toast, ui } from "../state";
import { say } from "./words";
import type { Word } from "./words";
import type { Piece, RoomLike } from "./toStudio";

export type Tool = "look" | "person" | "object" | "place" | "camera" | "angle" | "area" | "light" | "upscale" | "fps";
export const TOOLS: { id: Tool; icon: string }[] = [{ id: "light", icon: "lamp" }, { id: "camera", icon: "film" }, { id: "angle", icon: "angles" }, { id: "look", icon: "effects" }, { id: "person", icon: "users" }, { id: "place", icon: "home" }, { id: "area", icon: "brush" }, { id: "object", icon: "package" }, { id: "upscale", icon: "expand" }, { id: "fps", icon: "speed" }];
export const isWhole = (t: Tool) => t === "upscale" || t === "fps";
/** tools that also work at once on the device, free (room/free.ts), with the choice a new edit starts on */
export const FREE: Partial<Record<Tool, string>> = { light: "rembrandt", camera: "in", angle: "near", look: "teal" };
export const isFree = (e: Edit) => !!FREE[e.tool] && (e.o.mode ? e.o.mode === "free" : !e.o.preset && !e.o.light && !e.vers.some((v) => !v.free));
/** the settings of a finished example are only shown; those of a free edit, or of a tool just opened on an example, can be tried */
export const isLocked = (r: Room, e: Edit) => !!r.example && e.vers.some((v) => !!v.url);
export const LAMP: Lamp = { x: -0.55, y: -0.45, color: "#ffd9a0", power: 65, soft: 60 };
export const MAX_LAMPS = 3;
/** how close a free angle is, and how much it leans (also what a tap on the picture is measured with) */
export const zoomOf = (o: Opts) => o.zoom || ({ near: 1.3, face: 1.65, detail: 2.1 } as Record<string, number>)[o.free || ""] || 1;
export const tiltOf = (o: Opts) => o.tilt ?? (({ tiltL: -7, tiltR: 7 } as Record<string, number>)[o.free || ""] || 0);
export const oneShot = (t: Tool) => t === "camera" || t === "angle" || t === "light" || t === "area";
export const MIN = 2, MAX = 120, LONGEST = 600;
export interface Light { dir: string; color: string; power: number; soft: number }
/** (v382) a light of one's own: where it stands round the subject (x, y: -1 … 1 from the middle, y down; back: behind), its colour, brightness and softness */
export interface Lamp { x: number; y: number; back?: boolean; color: string; power: number; soft: number }
/** (v382) a camera place of one's own: degrees round the person (0 = in front, + = right) and its height */
export interface Cam { az: number; el: "ground" | "low" | "eye" | "high" | "top" }
export interface Tone { exposure?: number; contrast?: number; temperature?: number; saturation?: number; highlights?: number; shadows?: number }
export interface Opts { mode?: "free" | "ai"; free?: string; amount?: number; at?: [number, number]; k?: number; flip?: boolean; zoom?: number; tilt?: number; ease?: "smooth" | "steady" | "quick"; tone?: Tone; own?: boolean; lights?: Lamp[]; dim?: number; cam?: Cam; frame?: "wide" | "close"; pace?: "slow" | "fast"; reach?: "small" | "big"; preset?: string; light?: Light; box?: number[]; who?: string; note?: string; pics?: string[]; consent?: boolean; real?: boolean; soft?: boolean; scale?: "2x" | "4x"; fps?: 60 | 120 }
export interface Ver { id: string; free?: boolean; job?: string; url?: string; state: "run" | "done" | "bad"; k?: number; why?: string; under?: string; step?: "join" | "make" }
export interface Edit { id: string; tool: Tool; a: number; b: number; o: Opts; vers: Ver[]; cur?: string; off?: boolean }
export interface Src { job?: string; src?: string; url: string; lite?: string }
export interface Room { id: string; name: string; src: Src; dur: number; w: number; h: number; cuts: number[]; edits: Edit[]; example?: string; poster?: string }
export interface Example { id: string; name: [string, string]; src: string; lite?: string; poster: string | null; dur: number; w: number; h: number; cuts?: number[]; edits: { id: string; tool: Tool; a: number; b: number; url?: string; o?: Opts; pics?: string[]; note?: [string, string] }[] }
export type View = "split" | "compare" | "final";

export interface RS { room: Room | null; sel: string | null; tool: Tool | null; examples: Example[] | null; view: View; saved: "saved" | "saving" | "local"; up: { k: number; step: Word } | null; carry: { tool: Tool; o: Opts } | null; list: Room[]; batch: number; lamp: number }
export const rs = createStore<RS>({ room: null, sel: null, tool: null, examples: null, view: "split", saved: "saved", up: null, carry: null, list: [], batch: 1, lamp: 0 });
export const rid = (p = "r") => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export const r2 = (x: number) => Math.round(x * 100) / 100;
export const room = () => rs.get().room;
export const editOf = (id: string | null) => room()?.edits.find((e) => e.id === id) || null;
export const verOf = (e: Edit) => e.vers.find((v) => v.id === e.cur && v.state === "done") || null;
const freeVer = (): Ver => ({ id: "free", free: true, state: "done" });
/** the free choice of an edit: shown at once, as a version of its own beside the ones made with AI */
export const setFree = (id: string, o: Partial<Opts>) => setEdit(id, (e) => ({ ...e, off: false, o: { ...e.o, ...o, mode: "free" }, vers: [freeVer(), ...e.vers.filter((v) => !v.free)], cur: "free" }));
export const shown = (r: Room) => r.edits.filter((e) => !e.off && verOf(e));

// ---- changing the project (each change is saved a moment later; an example is never saved)
let saveT = 0;
export function change(f: (r: Room) => Room) { const r = room(); if (!r) return; rs.set({ room: f(r) }); if (!r.example) { rs.set({ saved: "saving" }); clearTimeout(saveT); saveT = window.setTimeout(() => void saveNow(), 900); } }
export const setEdit = (id: string, f: (e: Edit) => Edit) => change((r) => ({ ...r, edits: r.edits.map((e) => (e.id === id ? f(e) : e)) }));
export const setOpts = (id: string, o: Partial<Opts>) => setEdit(id, (e) => ({ ...e, o: { ...e.o, ...o } }));
const LS = "nooi.room380", LAST = "nooi.room380.last";
const locals = (): Room[] => { try { return JSON.parse(localStorage.getItem(LS) || "[]"); } catch { return []; } };
const keep = (l: Room[]) => { try { localStorage.setItem(LS, JSON.stringify(l.slice(0, 40))); } catch { /* full or private */ } };
export async function saveNow() {
  const r = room(); if (!r || r.example) return; keep([r, ...locals().filter((x) => x.id !== r.id)]); try { localStorage.setItem(LAST, r.id); } catch { /* */ }
  if (!api.online || !api.me.signedIn) { rs.set({ saved: "local" }); return; }
  try { await api.req("/v1/room380/projects/" + r.id, { method: "PUT", json: { doc: r } }); rs.set({ saved: "saved" }); } catch { rs.set({ saved: "local" }); }
}
export async function loadList(): Promise<Room[]> {
  const mine = locals(); let l = mine;
  if (api.online && api.me.signedIn) try { const s = (await api.req<{ projects: { doc: Room }[] }>("/v1/room380/projects")).projects.map((p) => p.doc); const ids = new Set(s.map((x) => x.id)); l = [...s, ...mine.filter((x) => !ids.has(x.id))]; } catch { /* this device's own */ }
  rs.set({ list: l }); return l;
}
export async function dropRoom(id: string) { keep(locals().filter((x) => x.id !== id)); rs.set((s) => ({ list: s.list.filter((x) => x.id !== id) })); if (api.me.signedIn) await api.req("/v1/room380/projects/" + id, { method: "DELETE" }).catch(() => null); if (localStorage.getItem(LAST) === id) localStorage.removeItem(LAST); }
export const lastId = () => { try { return localStorage.getItem(LAST); } catch { return null; } };
export function openRoom(r: Room) { if (room() && saveT) { clearTimeout(saveT); void saveNow(); } rs.set({ room: r, sel: null, tool: null, saved: "saved" }); for (const e of r.edits) for (const v of e.vers) if (v.state === "run" && v.job) void follow(r.id, e.id, v.id, v.job, v.step === "join" ? e : undefined); }

// ---- examples
let exTry = 0;   // (v383) in the first seconds after an update the server is still reading its films: asked again
export async function loadExamples() { try { const j = await api.req<{ examples: Example[] }>("/v1/room380/examples"); for (const x of j.examples) setLite(x.src, x.lite); rs.set({ examples: j.examples }); if (!j.examples.length && exTry++ < 6) setTimeout(() => void loadExamples().then((l) => { if (l.length && !rs.get().room && !lastId()) openRoom(roomOfExample(l[0])); }), 2500); return j.examples; } catch { rs.set({ examples: [] }); return []; } }
export function roomOfExample(x: Example): Room {
  const ar = ui.get().lang === "ar" ? 1 : 0;
  return { id: "x" + x.id, name: x.name[ar], example: x.id, src: { src: x.src, url: x.src, lite: x.lite }, poster: x.poster || undefined, dur: x.dur, w: x.w, h: x.h, cuts: x.cuts || [], edits: x.edits.map((e) => ({ id: "x" + e.id, tool: e.tool, a: e.a, b: e.b, o: { ...(e.o || {}), note: e.note?.[ar] || e.o?.note, pics: e.pics || [] }, vers: [e.url ? { id: "v1", url: e.url, state: "done" } : freeVer()], cur: e.url ? "v1" : "free" })) };
}

// ---- a video of the customer's
export function meta(url: string): Promise<{ dur: number; w: number; h: number }> {
  return new Promise((ok, no) => { const v = document.createElement("video"); v.muted = true; v.preload = "metadata"; const end = setTimeout(() => no(new Error("slow")), 20000); v.onloadedmetadata = () => { clearTimeout(end); const o = { dur: v.duration, w: v.videoWidth, h: v.videoHeight }; v.removeAttribute("src"); v.load(); (o.w && isFinite(o.dur) ? ok(o) : no(new Error("no picture"))); }; v.onerror = () => { clearTimeout(end); no(new Error("unreadable")); }; v.src = url; });
}
export async function openFile(f: File) {
  const stop = (k: Word) => { rs.set({ up: null }); toast(say(k), "warn"); };
  try {
    let bytes: string | null = URL.createObjectURL(f), m = await meta(bytes).catch(() => null); URL.revokeObjectURL(bytes); bytes = null; let url: string;
    if (m && m.dur > LONGEST + 0.5) return stop("tooLong"); if (m && m.dur < 1.5) return stop("tooShort");
    if (m) { rs.set({ up: { k: 0, step: "uploading" } }); url = await api.upload(f, f.name, (k) => rs.set({ up: { k, step: "uploading" } })); }
    else { rs.set({ up: { k: 0, step: "uploading" } }); const g = await api.ingest(f, (k, s) => rs.set({ up: { k, step: s === "up" ? "uploading" : "converting" } })); if (g.kind !== "video") return stop("cantRead"); url = g.url; }
    await openSrc({ src: path(url), url }, f.name.replace(/\.[^.]+$/, ""), m);
  } catch (e) { rs.set({ up: null }); const er = e as { message?: string; errorAr?: string }; toast((ui.get().lang === "ar" && er.errorAr) || er.message || say("cantRead"), "warn"); }
}
const path = (u: string) => { try { return new URL(u, location.href).pathname; } catch { return u; } };
export async function openSrc(src: Src, name: string, m0?: { dur: number; w: number; h: number } | null) {
  rs.set({ up: { k: 1, step: "reading" } });
  try { const m = m0 || (await meta(src.url)); if (m.dur > LONGEST + 0.5) throw new Error(say("tooLong")); if (m.dur < 1.5) throw new Error(say("tooShort"));
    const r: Room = { id: rid(), name: name.slice(0, 60) || say("title"), src, dur: r2(m.dur), w: m.w, h: m.h, cuts: [], edits: [] }; openRoom(r); change((x) => x); const c = rs.get().carry; if (c) { addEdit(c.tool, 0, c.o); rs.set({ carry: null }); }
    rs.set({ up: null }); void api.req<{ cuts: number[] }>("/v1/room380/shots", { json: srcOf(src) }).then((j) => { if (room()?.id === r.id) change((x) => ({ ...x, cuts: [...new Set([...x.cuts, ...j.cuts.filter((t) => t < r.dur - 0.3)])].sort((a, b) => a - b) })); }).catch(() => undefined);
  } catch (e) { rs.set({ up: null }); toast((e as Error).message === "unreadable" || (e as Error).message === "slow" || (e as Error).message === "no picture" ? say("cantRead") : (e as Error).message, "warn"); }
}
const srcOf = (s: Src) => (s.job ? { job: s.job } : { src: s.src });

// ---- edits
export const shotAt = (r: Room, t: number): [number, number] => { let a = 0, b = r.dur; for (const c of r.cuts) if (c <= t + 0.001) a = c; else { b = c; break; } return [a, b]; };
export function fitRange(r: Room, a: number, b: number): [number, number] { const min = Math.min(MIN, r.dur); a = Math.max(0, Math.min(a, r.dur - min)); b = Math.min(r.dur, Math.max(b, a + min)); if (b - a > MAX) b = a + MAX; return [r2(a), r2(b)]; }
export function addEdit(tool: Tool, t: number, o: Opts = {}) {
  const r = room(); if (!r) return; let [s, e] = shotAt(r, t); if (e - s < MIN) { s = Math.max(0, Math.min(t, r.dur - MIN)); e = r.dur; } const from = isWhole(tool) ? 0 : e - t >= MIN ? Math.max(s, t) : Math.max(s, e - 4);
  const [a, b] = isWhole(tool) ? [0, r.dur] : fitRange(r, from, Math.min(e, from + 4)); const base: Opts = tool === "upscale" ? { scale: "2x" } : tool === "fps" ? { fps: 60 } : { real: r.edits.some((x) => x.o.real) };
  const f = FREE[tool] && o.mode !== "ai" && !o.preset && !o.light && !(o.note && !o.free) ? { mode: "free" as const, free: o.free || FREE[tool] } : FREE[tool] ? { mode: "ai" as const } : {};
  const n: Edit = { id: rid("e"), tool, a, b, o: { ...base, ...o, ...f }, vers: "free" in f ? [freeVer()] : [], ...("free" in f ? { cur: "free" } : {}) }; change((x) => ({ ...x, edits: [...x.edits.filter((y) => y.vers.length), n] })); rs.set({ sel: n.id, tool, lamp: 0 });
}
export function removeEdit(id: string) { const r = room(); if (!r) return; const was = r.edits, e = editOf(id); change((x) => ({ ...x, edits: x.edits.filter((y) => y.id !== id) })); rs.set({ sel: null, tool: null }); if (e?.vers.length) toast(say("removed"), "info", { label: say("undo"), run: () => { if (room()?.id === r.id) change((x) => ({ ...x, edits: was })); } }); }
/** the visible edits under this one that touch its seconds (they are laid in before it is made) */
export function under(r: Room, e: Edit): Edit[] { const i = r.edits.findIndex((x) => x.id === e.id), low = i < 0 ? r.edits : r.edits.slice(0, i); return low.filter((x) => !x.off && verOf(x) && (isWhole(e.tool) || (x.a < e.b + 0.6 && x.b > e.a - 0.6))); }
interface Lay { job?: string; src?: string; a: number; b: number; soft?: boolean; at?: number }
const layer = (e: Edit): Lay => { const v = verOf(e)!; return { ...(v.job ? { job: v.job } : { src: path(v.url!) }), a: e.a, b: e.b, ...(e.o.soft ? { soft: true } : {}) }; };
export const sig = (l: Edit[]) => l.map((x) => `${x.id}:${x.cur}${x.cur === "free" ? "," + JSON.stringify([x.o.free, x.o.amount, x.o.at, x.o.k, x.o.flip, x.o.zoom, x.o.tilt, x.o.ease, x.o.tone, x.o.lights, x.o.dim].map((v) => v ?? 0)) : ""}:${x.a}-${x.b}`).join("|");
/** the edits as the drawing code wants them (bottom first) */
export async function likeOf(r: Room, l: Edit[] = shown(r)) { const need = l.some((e) => verOf(e)?.free), f = need ? await import("./free") : null; const like: RoomLike = { name: r.name, url: r.src.src || path(r.src.url), job: r.src.job, dur: r.dur, w: r.w, h: r.h, pieces: l.map((e) => { const v = verOf(e)!; return { a: e.a, b: e.b, name: say(("t_" + e.tool) as Word), ...(v.free ? { free: f!.freeOf(e.tool, e.o) } : { url: path(v.url!), job: v.job, soft: !!e.o.soft }) }; }).filter((x: Piece) => x.url || x.free) }; return like; }
const drawn = (l: Edit[]) => l.some((e) => verOf(e)?.free);
/** the layers the server lays in. Free edits exist only here, so when there are some, these seconds are drawn on the device with every
 *  edit on them and sent as one file that begins at second a */
async function layersOf(r: Room, l: Edit[], a: number, b: number, on: (k: number) => void): Promise<Lay[]> {
  if (!drawn(l)) return l.map(layer); const { film } = await import("./free"), f = await film(await likeOf(r, l), on, [a, b]), u = await api.upload(f, "edit." + (f.type.includes("webm") ? "webm" : "mp4")); return [{ src: path(u), a, b, ...(a > 0 ? { at: a } : {}) }];
}
export function missing(e: Edit): Word | null {
  const o = e.o, n = !!o.note?.trim(), p = !!o.pics?.length; if (e.tool === "angle" || e.tool === "camera") return o.preset || o.cam || n ? null : "need_preset"; if (e.tool === "light") return o.preset || o.light || (o.own && o.lights?.length) || n ? null : "need_preset";
  if (e.tool === "area") return o.box && (n || p) ? null : "need_area"; if (isWhole(e.tool)) return null; if (!n && !p) return "need_words"; return e.tool === "person" && p && !o.consent ? "need_consent" : null;
}
const finishBody = (e: Edit, url?: string) => ({ kind: "finish", prompt: "", meta: e.tool === "fps" ? { tool: "interp", fps: e.o.fps || 60, isVideo: true, ...(url ? { sourceUrl: url } : {}) } : { tool: "upscale", opt: { scale: e.o.scale || "2x" }, isVideo: true, ...(url ? { sourceUrl: url } : {}) }, ...(url ? { inputs: { fin: url } } : {}) });
export async function price(r: Room, e: Edit): Promise<{ total: number; ready: boolean; short?: boolean }> {
  if (isWhole(e.tool)) { const q = await api.quote({ ...finishBody(e), dur: r.dur }); return { total: q.cost, ready: true }; }
  const q = await api.req<{ total: number; ready?: boolean; short?: boolean }>("/v1/edit135/quote", { json: { ...srcOf(r.src), from: e.a, to: e.b, pics: e.o.pics?.length || 0, ...(e.o.real ? { eng: "real" } : {}) } }); return { total: q.total, ready: q.ready !== false, short: q.short };
}
const setVer = (rId: string, eId: string, vId: string, p: Partial<Ver>, pick = false) => {
  const f = (r: Room): Room => ({ ...r, edits: r.edits.map((e) => (e.id === eId ? { ...e, vers: e.vers.map((v) => (v.id === vId ? { ...v, ...p } : v)), ...(pick ? { cur: vId } : {}) } : e)) });
  if (room()?.id === rId) change(f); else { const l = locals(), x = l.find((y) => y.id === rId); if (x) { const n = f(x); keep(l.map((y) => (y.id === rId ? n : y))); if (api.me.signedIn) void api.req("/v1/room380/projects/" + rId, { method: "PUT", json: { doc: n } }).catch(() => null); } }
};
const errText = (e: unknown) => { const x = e as { message?: string; error?: string; errorAr?: string }; return (ui.get().lang === "ar" && x.errorAr) || x.error || x.message || say("failed"); };
type J = Job & { url?: string; errorAr?: string };
async function wait(id: string, on: (k: number) => void): Promise<J> { for (let i = 0; i < 2400; i++) { const j = (await api.job(id).catch(() => null)) as J | null; if (j) { if (j.status === "done") return j; if (j.status === "failed" || j.status === "cancelled") throw j; on(j.progress || 0.03); } await new Promise((r) => setTimeout(r, (window as unknown as { __room380ms?: number }).__room380ms || (i < 80 ? 3000 : 6000))); } throw new Error("timeout"); }
const following = new Set<string>();
/** follow a version until it is there (also after the page was closed). next: the step after laying the edits in (upscale, smoother) */
async function follow(rId: string, eId: string, vId: string, jobId: string, next?: Edit) {
  if (following.has(jobId)) return; following.add(jobId);
  try { const j = await wait(jobId, (k) => setVer(rId, eId, vId, { k: next ? k * 0.2 : k }));
    if (next) { const n = await api.startJob({ ...finishBody(next, j.url || j.resultUrl), title: say(("t_" + next.tool) as Word), cid: rid("c") }); setVer(rId, eId, vId, { job: n.id, step: "make", k: 0.2 }); return void follow(rId, eId, vId, n.id); }
    setVer(rId, eId, vId, { state: "done", url: j.url || j.resultUrl, k: 1 }, true); const e = room()?.id === rId ? editOf(eId) : null; toast(say("done", { name: say(("t_" + (e?.tool || "area")) as Word) }), "ok"); void api.refresh();
  } catch (e) { setVer(rId, eId, vId, { state: "bad", why: errText(e) }); toast(errText(e), "warn"); void api.refresh(); } finally { following.delete(jobId); }
}
export async function make(e: Edit, n: number): Promise<boolean> {
  const r = room(); if (!r || missing(e)) return false; const low = under(r, e), s = sig(low), name = say(("t_" + e.tool) as Word);
  const start = async (job: Promise<Job>, step: Ver["step"], next?: Edit) => { const v: Ver = { id: rid("v"), state: "run", k: 0.02, under: s, step }; setEdit(e.id, (x) => ({ ...x, vers: [...x.vers, v] })); try { const j = await job; setVer(r.id, e.id, v.id, { job: j.id }); void follow(r.id, e.id, v.id, j.id, next); return true; } catch (er) { setVer(r.id, e.id, v.id, { state: "bad", why: errText(er) }); toast(errText(er), "warn"); return false; } };
  let ok = false, lay: Lay[] = [];
  if (low.length) { const a = isWhole(e.tool) ? 0 : Math.max(0, r2(e.a - 0.6)), b = isWhole(e.tool) ? r.dur : Math.min(r.dur, r2(e.b + 0.6)); try { if (drawn(low)) toast(say("drawing"), "info"); lay = await layersOf(r, low, a, b, () => undefined); } catch (er) { toast(errText(er), "warn"); return false; } }
  if (isWhole(e.tool)) { ok = low.length ? await start(api.startJob({ kind: "video", prompt: "", title: r.name, cid: rid("c"), meta: { room380x: { ...srcOf(r.src), layers: lay } } }), "join", e) : await start(api.startJob({ ...finishBody(e, r.src.url), title: `${r.name} · ${name}`, cid: rid("c") }), "make"); }
  else { const pics = e.o.pics || [];
    for (let i = 0; i < n; i++) ok = (await start(api.startJob({ kind: "video", prompt: (e.o.note || "").trim(), title: `${r.name} · ${name}`.slice(0, 80), cid: rid("c"), inputs: Object.fromEntries(pics.map((p, k) => ["vRef" + (k + 1), p])),
      meta: { edit135: { ...srcOf(r.src), from: e.a, to: e.b, room: { tool: e.tool, preset: e.o.preset, light: e.o.light, ...(e.o.own && e.tool === "light" ? { lights: e.o.lights, dim: e.o.dim ?? 60 } : {}), cam: e.o.cam, frame: e.o.frame, pace: e.o.pace, reach: e.o.reach, box: e.o.box, who: e.o.who, soft: !!e.o.soft }, under: lay, ...(e.o.real ? { eng: "real" } : {}) }, refs130: pics.map((_, k) => ({ slot: "vRef" + (k + 1), tag: "image" + (k + 1) })), ...(e.o.consent ? { consent: true } : {}), noPhysics: true } }), "make")) || ok; }
  if (ok) toast(say("sent"), "ok"); return ok;
}
/** the finished video as one file */
export async function exportRoom(on: (k: number) => void): Promise<string> {
  const r = room()!, l = shown(r); if (!l.length) throw new Error(say("noEdits")); const top = l[l.length - 1];
  if (drawn(l)) { const { film } = await import("./free"); const f = await film(await likeOf(r, l), on); return URL.createObjectURL(f) + (f.type.includes("webm") ? "#webm" : ""); }   // (made here: the free edits are drawn on this device)
  if (top.a <= 0.01 && top.b >= r.dur - 0.05) return verOf(top)!.url!;
  try { const j = await api.startJob({ kind: "video", prompt: "", title: r.name, cid: rid("c"), meta: { room380x: { ...srcOf(r.src), layers: l.map(layer) } } }); const d = await wait(j.id, on); return d.url || d.resultUrl || ""; } catch (e) { throw new Error(errText(e)); }
}
