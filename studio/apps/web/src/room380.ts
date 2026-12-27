// (v380) What the simple editor does (its look is ui/Room380.tsx, its edits editor-core/room380.ts): the pick on the timeline, making an
// edit (free: at once; AI: the price first, then jobs that are followed and picked up again after a reload), the video cut at its
// own scene changes when it arrives, and the ready examples.
import { ALL_FORMATS, BlobSource, CanvasSink, Input, UrlSource } from "mediabunny";
import * as C from "@nooi/editor-core";
import type { Asset, Edit380, Free380, MediaClip, Project } from "@nooi/editor-core";
import { api } from "./api";
import type { Job } from "./api";
import i18n from "./i18n";
import * as A from "./actions";
import { autosave, createStore, editor, openProject, playerRef, toast, ui } from "./state";
import { assetFromJob, fileOf, importFiles, serverPath } from "./media/library";
import { ensureOnServer } from "./ui/AIPanel";
import { at } from "./site";
import { EXAMPLES380, toolOf } from "./tools380";
import type { Example380, Tool380 } from "./tools380";

export interface Run380 { id: string; edit: string; k: number; state: "run" | "bad"; why?: string }
export interface RoomUI { tab: "edit" | "mine" | "how"; sel: string | null; cut: string | null; view: "both" | "final"; panel: string | null; zoom: number; runs: Run380[]; busy: string; ex: Record<string, Sheet380> | null }
export interface Sheet380 { src?: string; poster?: string; cols?: number; rows?: number; w?: number; h?: number; keys?: string[]; big?: Record<string, string> }
export const rs = createStore<RoomUI>({ tab: "edit", sel: null, cut: null, view: "both", panel: null, zoom: 1, runs: [], busy: "", ex: null });
const ar = () => i18n.language === "ar";
const r2 = (x: number) => Math.round(x * 100) / 100;
export const msg380 = (e: unknown) => { const x = e as { message?: string; errorAr?: string }; return (ar() && x.errorAr) || x.message || i18n.t("ai.failed"); };

// ---------------- the edits
export const run380 = <T,>(label: string, fn: (p: Project) => T): T => A.run(label, (p) => { const r = fn(p); C.sync380(p); return r; });
export const editOf = (id: string | null | undefined, p = editor.project): Edit380 | null => C.roomOf(p).edits.find((e) => e.id === id) || null;
export const cutAt = (t: number, p = editor.project): MediaClip | null => { const l = C.cuts380(p); return l.find((c) => t >= c.start - 1e-3 && t < c.start + c.dur - 1e-3) || (l.length && t >= l[l.length - 1].start ? l[l.length - 1] : l[0]) || null; };
export function pickEdit(id: string | null) { const e = editOf(id); rs.set({ sel: id, cut: null, panel: null, tab: "edit" }); editor.select([]); if (e) { const r = C.rangeOf(editor.project, e), t = playerRef.current?.clock.t ?? 0; if (r && (t < r[0] || t >= r[1])) playerRef.current?.seek(r[0] + 0.02); } }
export function pickCut(id: string | null, seek?: number) { rs.set({ sel: null, cut: id, panel: null, tab: "edit" }); editor.select(id ? [id] : []); if (seek != null) playerRef.current?.seek(seek); }
/** the seconds a new edit takes: from the playhead when there is room in the cut, never over a cut unless the tool may */
export function rangeFor(tool: Tool380, t = playerRef.current?.clock.t ?? 0): [number, number] | null {
  const d = toolOf(tool), p = editor.project, s = rs.get(), cut = (s.cut && C.cuts380(p).find((c) => c.id === s.cut)) || cutAt(t); if (!cut) return null;
  const end0 = cut.start + cut.dur; if (d.id === "upscale" || d.id === "fps") { const r = C.runOf(p, cut); return [r.t0, r.t1]; }
  const want = Math.max(d.min, 5); let a = t > cut.start && t < end0 ? t : cut.start; if (end0 - a < Math.min(want, cut.dur) * 0.5) a = cut.start; return [a, Math.min(end0, a + want)];
}
export function addTool(tool: Tool380) {
  const r = rangeFor(tool); if (!r) { toast(i18n.t("r380.needVideo"), "info"); return; } const d = toolOf(tool);
  if (r[1] - r[0] < d.min - 0.05) { toast(i18n.t("r380.tooShort", { s: d.min }), "info"); return; }
  const mode = d.modes[0], c = mode === "free" ? d.free![0] : null;
  const id = run380(ar() ? d.ar : d.en, (p) => { const e = C.addEdit380(p, tool, r[0], r[1], { mode, amount: 0.18, n: 1, real: true, ...(d.id === "upscale" || d.id === "fps" ? { pick: d.ai![0].id } : {}) }); if (!e) return null;
    if (c) { e.opt.free = c.id; putFree(p, e); } return e.id; });
  if (!id) { toast(i18n.t("r380.needVideo"), "info"); return; } pickEdit(id); playerRef.current?.seek(r[0] + 0.02); if (tool === "angle") void centre(id);
}
const freeOf = (e: Edit380): Free380 | null => { const c = toolOf(e.tool).free?.find((x) => x.id === e.opt.free); if (!c?.free) return null; const f = { ...c.free }; if (f.move) f.amount = Number(e.opt.amount) || 0.18;
  if (f.zoom) { const z = f.zoom.scale, [u, v] = (e.opt.at as [number, number]) || [0.5, 0.42], fit = (k: number) => Math.max(1 - z / 2, Math.min(z / 2, 0.5 - (k - 0.5) * z)); f.zoom = { scale: z, x: r2(fit(u) - 0.5), y: r2(fit(v) - 0.5) }; } return f; };
/** a free version on the edit (it replaces the free one before it, so trying ten lights leaves one version, not ten) */
export function putFree(p: Project, e: Edit380) { const f = freeOf(e); if (!f) return; const c = toolOf(e.tool).free!.find((x) => x.id === e.opt.free)!; e.vers = e.vers.filter((v) => !v.free); const v = C.version380(p, e, { free: f, id: "free-" + e.id, name: (ar() ? toolOf(e.tool).ar + " · " + c.ar : toolOf(e.tool).en + " · " + c.en) }); if (v) C.putVersion380(p, e.id, v); }
export function setFree(id: string, choice: string) { run380("edit", (p) => { const e = editOf(id, p); if (!e) return; e.opt = { ...e.opt, free: choice, mode: "free" }; putFree(p, e); }); }
export function setOpt(id: string, o: Record<string, unknown>) { run380("edit", (p) => { const e = editOf(id, p); if (!e) return; e.opt = { ...e.opt, ...o }; const v = e.vers.find((x) => x.id === e.cur); if (v && !v.free && !("mode" in o)) e.dirty = true; if (v?.free && ("amount" in o || "at" in o)) putFree(p, e); }); }
/** a slider: every move is drawn, one step in the history when it is let go */
export function liveOpt(id: string, o: Record<string, unknown>) { if (!editor.inTx) { setOpt(id, o); return; } editor.live((p) => { const e = editOf(id, p); if (!e) return; e.opt = { ...e.opt, ...o }; if (e.vers.find((x) => x.id === e.cur)?.free) putFree(p, e); C.sync380(p); }); }
export function commit380() { if (editor.inTx) { editor.commit(); autosave(); } }
/** the person is found in the picture, so "closer" goes to the face and not to the middle of the frame */
async function centre(id: string) { const e = editOf(id), c = e && C.under380(editor.project, e); if (!e || !c) return; try { const { subjectBox } = await import("./media/track"); const b = await subjectBox(editor.project, c); if (!b || !editOf(id)) return; setOpt(id, { at: [r2(b[0] + b[2] / 2), r2(b[1] + Math.min(b[3] * 0.22, 0.2))] }); editor.past.pop(); } catch { /* the middle of the frame */ } }
/** new seconds for an edit (timeline seconds), kept inside its cut (or its unbroken stretch when the tool may cross cuts) */
export function moveRange(p: Project, id: string, a: number, b: number) {
  const e = editOf(id, p); if (!e) return; const host = C.hostOf(p, e); if (!host) return; const d = toolOf(e.tool), run = C.runOf(p, host), lo = d.across ? run.t0 : host.start, hi = d.across ? run.t1 : host.start + host.dur, min = Math.min(d.min, hi - lo);
  const len = Math.min(d.max, Math.max(min, b - a)); a = Math.max(lo, Math.min(hi - len, a)); b = a + len; const at = (t: number) => Math.round((host.in + (t - host.start) * host.speed) * 1e4) / 1e4; e.s = at(a); e.e = at(b);
  const v = e.vers.find((x) => x.id === e.cur); if (v?.free) putFree(p, e); else if (v) e.dirty = e.s < v.s - 0.05 || e.e > v.e + 0.05;
}
export const setRange = (id: string, a: number, b: number) => run380("range", (p) => moveRange(p, id, a, b));
export const removeEdit = (id: string) => { run380("remove edit", (p) => C.removeEdit380(p, id)); if (rs.get().sel === id) rs.set({ sel: null }); playerRef.current?.prune(); };
export const hideEdit = (id: string) => run380("hide edit", (p) => { const e = editOf(id, p); if (e) e.hidden = !e.hidden; });
export const useVersion = (id: string, v: string) => run380("version", (p) => { const e = editOf(id, p); if (e) { e.cur = v; e.hidden = false; const x = e.vers.find((y) => y.id === v); e.dirty = !!x && !x.free && (e.s < x.s - 0.05 || e.e > x.e + 0.05); } });
/** back to the tools: an edit nothing was made with leaves no empty block behind */
export function leaveEdit() { const e = editOf(rs.get().sel); if (e && !e.vers.length && !rs.get().runs.some((r) => r.edit === e.id && r.state === "run")) removeEdit(e.id); rs.set({ sel: null, cut: null, panel: null }); editor.select([]); }
export function cutHere() { const t = playerRef.current?.clock.t ?? 0, c = cutAt(t); if (!c || t <= c.start + 0.06 || t >= c.start + c.dur - 0.06) { toast(i18n.t("toast.nothingToSplit"), "info"); return; } const b = run380("cut", (p) => C.split(p, c.id, C.snapFrame(t, p.fps))); if (b) pickCut(b.id); }
export function removeCut(id: string) { const sp = C.spineOf(editor.project); if (!sp?.clips.some((c) => c.id === id)) return; run380("delete", (p) => C.deleteClips(p, [id], true)); rs.set({ cut: null }); editor.select([]); playerRef.current?.prune(); }

// ---------------- with AI
type JobR = Job & { url?: string; errorAr?: string; r380?: { p: string; e: string; s: number; en: number; to?: string } };
export interface Pic380 { url: string; thumb: string; kind?: string }
/** what to ask the engine for, in words, from the edit's choices */
export function words380(e: Edit380, isAr = ar()): string {
  const d = toolOf(e.tool), k = isAr ? 1 : 0, c = d.ai?.find((x) => x.id === e.opt.pick), own = String(e.opt.words || "").trim(), said = own || c?.words?.[k] || "", pics = (e.opt.pics as Pic380[]) || [], tag = (i: number) => "#p" + (i + 1);
  const L = (en: string, a: string) => (isAr ? a : en);
  switch (e.tool as Tool380) {
    case "light": return said && L("Relight the scene: ", "أعد إضاءة المشهد: ") + said; case "camera": return said; case "angle": return own;
    case "look": return said && L("Make the whole picture look like ", "اجعل الصورة كلها تبدو مثل ") + said;
    case "place": return pics.length ? L(`Change the place to the one in ${tag(0)}`, `غيّر المكان إلى المكان الذي في ${tag(0)}`) + (own ? ": " + own : "") : said && L("Change the place to ", "غيّر المكان إلى ") + said;
    case "outfit": return pics.length ? L(`Change the person's clothes to the ones in ${tag(0)}`, `غيّر ملابس الشخص إلى الملابس التي في ${tag(0)}`) + (own ? ": " + own : "") : said && L("Change the person's clothes to ", "غيّر ملابس الشخص إلى ") + said;
    case "view": return said || pics.length ? L("Add to the view: ", "أضف إلى المشهد: ") + [said, ...pics.map((_, i) => L("what is in ", "ما في ") + tag(i))].filter(Boolean).join(isAr ? "، " : ", ") : "";
    case "person": { const l = pics.map((x, i) => x.kind === "product" ? L(`the object being shown or held becomes the product in ${tag(i)}`, `الشيء المعروض أو المحمول يصبح المنتج الذي في ${tag(i)}`) : x.kind === "outfit" ? L(`the clothes become the ones in ${tag(i)}`, `الملابس تصبح التي في ${tag(i)}`) : L(`the main person becomes the person in ${tag(i)}, with exactly that face and hair`, `الشخص الرئيسي يصبح الشخص الذي في ${tag(i)} بالوجه والشعر نفسيهما تماماً`));
      return [...l, own && (pics.length ? own : L("Replace the main person with ", "استبدل الشخص الرئيسي بـ ") + own)].filter(Boolean).join(isAr ? "؛ " : "; "); }
    case "brush": return said && (pics.length ? said + L(` — like ${tag(0)}`, ` — مثل ${tag(0)}`) : said);
    default: return "";
  }
}
/** what is still missing before it can be made (a key of r380.miss.*) */
export function missing380(e: Edit380): string | null {
  const d = toolOf(e.tool); if (e.tool === "brush" && !e.opt.area) return "area"; if (e.tool === "angle" || e.tool === "upscale" || e.tool === "fps") return e.opt.pick ? null : "choice";
  if (!words380(e)) return d.need === "wordsOrPics" ? "wordsOrPics" : d.ai?.length && d.need !== "words" ? "choice" : "words"; if (((e.opt.pics as Pic380[]) || []).some((x) => x.kind === "person" || (!x.kind && e.tool === "person")) && !e.opt.consent) return "consent"; return null;
}
function body380(e: Edit380, src: MediaClip, where: { job?: string; src?: string }, url: string | null): Record<string, unknown> {
  const p = editor.project, d = toolOf(e.tool), title = `${p.assets[src.asset]?.name || "Video"} · ${ar() ? d.ar : d.en}`, r380 = { p: p.id, e: e.id, s: e.s, en: e.e };
  if (e.tool === "upscale") return { kind: "finish", title, prompt: "", inputs: { fin: url }, meta: { tool: "upscale", opt: { scale: e.opt.pick }, sourceUrl: url, isVideo: true, r380 } };
  if (e.tool === "fps") return { kind: "finish", title, prompt: "", inputs: { fin: url }, meta: { tool: "interp", fps: Number(e.opt.pick), sourceUrl: url, isVideo: true, r380 } };
  const pics = (e.opt.pics as Pic380[]) || [];
  return { kind: "video", prompt: words380(e), title, ...(pics.length ? { inputs: Object.fromEntries(pics.map((x, i) => ["vRef" + (i + 1), x.url])) } : {}),
    meta: { edit135: { ...where, from: e.s, to: e.e, ...(e.opt.real !== false ? { eng: "real" } : {}), ...(e.tool === "angle" ? { angle: e.opt.pick } : {}), ...(e.tool === "brush" && e.opt.area ? { area: e.opt.area } : {}) }, ...(e.tool === "camera" ? { ae359: "camera" } : {}), ...(pics.length ? { refs130: pics.map((_, i) => ({ slot: "vRef" + (i + 1), tag: "p" + (i + 1) })) } : {}), r380 } };
}
async function source380(e: Edit380) { const c = C.under380(editor.project, e), a = c && editor.project.assets[c.asset]; if (!c || !a) throw new Error(i18n.t("r380.needVideo")); const w = await ensureOnServer(a); if (!w) throw new Error(i18n.t("rp.upload")); return { c, a, w, url: w.src || serverPath(editor.project.assets[a.id]?.src || a.src) }; }
export async function price380(e: Edit380): Promise<{ total: number; ready: boolean; short: boolean }> {
  const n = Math.max(1, Math.min(4, Number(e.opt.n) || 1)), { c, w, url } = await source380(e);
  if (e.tool === "upscale" || e.tool === "fps") { const q = await api.quote(body380(e, c, w, url)); return { total: q.cost, ready: true, short: false }; }
  const q = await api.req<{ total: number; ready?: boolean; short?: boolean }>("/v1/edit135/quote", { json: { ...w, from: e.s, to: e.e, ...(e.opt.real !== false ? { eng: "real" } : {}) } }); return { total: q.total * n, ready: q.ready !== false, short: !!q.short };
}
const setRun = (id: string, o: Partial<Run380>) => rs.set((s) => ({ runs: s.runs.map((r) => (r.id === id ? { ...r, ...o } : r)) }));
export const clearRun = (id: string) => rs.set((s) => ({ runs: s.runs.filter((r) => r.id !== id) }));
/** a finished job becomes a version of its edit (once: the version carries the job's id) */
export function place380(j: JobR): boolean {
  const g = j.r380, e = g && editor.project.id === g.p ? editOf(g.e) : null, url = j.url || j.resultUrl; if (!g || !e || !url || e.vers.some((v) => v.id === j.id)) return false;
  const d = toolOf(e.tool), o = editor.project.assets[e.asset], na = assetFromJob({ ...j, kind: "video", resultUrl: url, title: `${o?.name || "Video"} · ${ar() ? d.ar : d.en}` }); if (!na) return false;
  const asset: Asset = { ...na, duration: o?.duration || na.duration, w: o?.w || na.w, h: o?.h || na.h, fps: e.tool === "fps" ? Number(e.opt.pick) || 60 : o?.fps, hasAudio: o?.hasAudio ?? true };
  const done = run380(ar() ? d.ar : d.en, (p) => { const x = editOf(e.id, p)!; const whole = e.tool === "upscale" || e.tool === "fps", v = C.version380(p, x, { asset, id: j.id, name: ar() ? d.ar : d.en, ...(whole ? {} : { s: g.s, en: g.en }) }); if (!v) return false; C.putVersion380(p, e.id, v); x.dirty = x.s < v.s - 0.05 || x.e > v.e + 0.05;
    if (e.tool === "fps" && p.fps < 50) { p.fps = 60; p.export = { ...p.export, fps: 60 }; } return true; });
  if (done) toast(i18n.t("r380.ready", { name: ar() ? d.ar : d.en }), "ok"); return !!done;
}
async function follow(id: string, edit: string) {
  if (rs.get().runs.some((r) => r.id === id)) return; rs.set((s) => ({ runs: [...s.runs, { id, edit, k: 0.03, state: "run" }] }));
  for (let i = 0; i < 2400; i++) { const j = (await api.job(id).catch(() => null)) as JobR | null;
    if (j) { if (j.status === "done") { place380(j); clearRun(id); api.refresh(); return; }
      if (j.status === "failed" || j.status === "cancelled") { setRun(id, { state: "bad", why: msg380({ message: j.error, errorAr: j.errorAr }) }); api.refresh(); return; } const k = j.progress || 0; setRun(id, { k: Math.max(0.05, k > 1 ? k / 100 : k) }); }
    await new Promise((r) => setTimeout(r, i < 60 ? 3000 : 6000)); }
}
export async function make380(id: string): Promise<void> {
  const e = editOf(id); if (!e) return; const n = e.tool === "upscale" || e.tool === "fps" ? 1 : Math.max(1, Math.min(4, Number(e.opt.n) || 1)); rs.set({ busy: id });
  try { const { c, w, url } = await source380(e); for (let i = 0; i < n; i++) { const j = await api.startJob({ ...body380(e, c, w, url), ...(n > 1 ? { cid: `${e.id}-${Date.now()}-${i}` } : {}) }); void follow(j.id, id); } } finally { rs.set({ busy: "" }); }
}
let looked = "";
/** what was being made before the page was closed: finished ones are put in place, the others followed again */
export async function resume380() { const p = editor.project; if (looked === p.id || !api.online || !api.me.signedIn || !C.roomOf(p).edits.length) return; looked = p.id;
  for (const j of (await api.jobs()) as JobR[]) { const g = j.r380, e = g?.p === p.id ? editOf(g.e) : null; if (!e || e.vers.some((v) => v.id === j.id)) continue; if (j.status === "done") { if (!editor.project.assets["j_" + j.id]) place380(j); } else if (j.status === "queued" || j.status === "rendering") void follow(j.id, e.id); } }
export async function addPic(f: File): Promise<Pic380> { const im = await createImageBitmap(f), k = Math.min(1, 1600 / Math.max(im.width, im.height)), cv = Object.assign(document.createElement("canvas"), { width: Math.round(im.width * k), height: Math.round(im.height * k) }); cv.getContext("2d")!.drawImage(im, 0, 0, cv.width, cv.height);
  const s = Object.assign(document.createElement("canvas"), { width: 96, height: 96 }), z = Math.max(96 / im.width, 96 / im.height); s.getContext("2d")!.drawImage(im, (96 - im.width * z) / 2, (96 - im.height * z) / 2, im.width * z, im.height * z);
  const b = await new Promise<Blob>((ok, no) => cv.toBlob((x) => (x ? ok(x) : no(new Error("picture"))), "image/jpeg", 0.9)); const u = await api.upload(b, "ref.jpg"); return { url: serverPath(u) || u, thumb: s.toDataURL("image/jpeg", 0.75) }; }

// ---------------- the video arrives: its own project, its own shape, cut where the scene changes
const sinkOf = async (a: Asset, w: number, h: number) => { const b = a.src.startsWith("local:") ? await fileOf(a) : null, src = b ? new BlobSource(b) : a.src.startsWith("local:") ? null : new UrlSource(at(a.src)); if (!src) return null; const inp = new Input({ source: src, formats: ALL_FORMATS }), vt = await inp.getPrimaryVideoTrack(); if (!vt || !(await vt.canDecode())) return null; return new CanvasSink(vt, { width: w, height: h, fit: "fill", poolSize: 2 }); };
/** how different two small frames are: the mean change of the picture and of its spread of colours (0 … 1) */
export function differ(a: Uint8ClampedArray, b: Uint8ClampedArray): number { let s = 0; const h = new Int32Array(48); for (let i = 0; i < a.length; i += 4) for (let c = 0; c < 3; c++) { s += Math.abs(a[i + c] - b[i + c]); h[c * 16 + (a[i + c] >> 4)]++; h[c * 16 + (b[i + c] >> 4)]--; } let d = 0; for (const x of h) d += Math.abs(x); const n = (a.length / 4) * 3; return 0.5 * (s / n / 255) + 0.5 * (d / (2 * n)); }
/** the times where one shot ends and the next begins */
export async function scenes380(a: Asset, onStep?: (k: number) => void): Promise<number[]> {
  const D = a.duration || 0, W = 48, H = 27, sink = D > 2 ? await sinkOf(a, W, H) : null; if (!sink) return []; const px = (c: HTMLCanvasElement | OffscreenCanvas) => (c.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D).getImageData(0, 0, W, H).data;
  const dt = Math.max(0.2, D / 1200), ts: number[] = []; for (let t = 0; t < D - 0.02; t += dt) ts.push(t); const v: number[] = []; let prev: Uint8ClampedArray | null = null, i = 0;
  for await (const w of sink.canvasesAtTimestamps(ts)) { const now: Uint8ClampedArray | null = w ? new Uint8ClampedArray(px(w.canvas)) : prev; v.push(prev && now ? differ(prev, now) : 0); prev = now; if (++i % 20 === 0) onStep?.(i / ts.length); }
  const out: number[] = [];
  for (let k = 1; k < v.length; k++) { const near = [v[k - 2], v[k - 1], v[k + 1], v[k + 2]].filter((x) => x != null).sort((x, y) => x - y), mid = near[Math.floor(near.length / 2)] || 0; if (v[k] < 0.16 || v[k] < mid * 2.6 + 0.04) continue;
    let p: Uint8ClampedArray | null = null, best = 0, when = ts[k]; for await (const w of sink.canvases(Math.max(0, ts[k - 1] - 0.05), ts[k] + 0.05)) { const now = new Uint8ClampedArray(px(w.canvas)); if (p) { const x = differ(p, now); if (x > best) { best = x; when = w.timestamp; } } p = now; }
    if (when - (out[out.length - 1] || 0) > 0.7 && D - when > 0.5) out.push(Math.round(when * 1000) / 1000); }
  return out.slice(0, 120);
}
export async function upload380(files: File[]): Promise<void> {
  if (!files.length) return; const v = files.filter((f) => /^video\//.test(f.type) || /\.(mp4|mov|webm|m4v|mkv)$/i.test(f.name)); if (!v.length) { toast(i18n.t("r380.onlyVideo"), "info"); return; } rs.set({ busy: "upload", sel: null, cut: null, panel: null, tab: "edit" });
  try {
    if (C.roomOf(editor.project).demo) await openProject(C.emptyProject({ name: v[0].name.replace(/\.\w+$/, "").slice(0, 80) })); const first = !C.cuts380(editor.project).length, r = await importFiles(v), list = r.assets.filter((a) => a.kind === "video" && a.duration); if (!list.length) { toast(i18n.t("r380.unread"), "warn"); return; }
    const made = run380("import", (p) => { const a0 = list[0]; if (first && a0.w && a0.h) { const k = Math.min(1, 1080 / Math.min(a0.w, a0.h)); p.width = Math.round((a0.w * k) / 2) * 2; p.height = Math.round((a0.h * k) / 2) * 2; if (["Untitled project", i18n.t("proj.untitled")].includes(p.name)) p.name = a0.name; } const sp = C.spineOf(p); return list.map((a) => { p.assets[a.id] = p.assets[a.id] || a; return C.addAssetClip(p, p.assets[a.id], C.mainTrackEnd(p, "video"), sp?.id).id; }); });
    editor.select([]); playerRef.current?.resize(); playerRef.current?.seek(0); rs.set({ busy: "cutting" }); let n = 0;
    for (const id of made) { const c = C.findClip(editor.project, id)?.clip as MediaClip | undefined, a = c && editor.project.assets[c.asset]; if (!c || !a) continue; const cuts = await scenes380(a).catch(() => []); if (!cuts.length || !C.findClip(editor.project, id)) continue;
      n += run380("auto cut", (p) => { let cur = id, k = 0; for (const s of cuts) { const f = C.findClip(p, cur)!.clip, b = C.split(p, cur, C.snapFrame(f.start + (s - (f as MediaClip).in), p.fps)); if (b) { cur = b.id; k++; } } return k; }); }
    toast(n ? i18n.t("r380.cutInto", { count: n + made.length }) : i18n.t("r380.oneShot"), "ok", n ? { label: i18n.t("act.undo"), run: () => A.undo() } : undefined);
  } catch (e) { toast(msg380(e), "warn"); } finally { rs.set({ busy: "" }); }
}

// ---------------- the ready examples
export async function loadEx380() { if (rs.get().ex) return; try { const r = await fetch(at("/v1/examples365")); if (!r.ok) return; rs.set({ ex: (await r.json()) as Record<string, Sheet380> }); } catch { /* no server: no examples */ } }
export const exUrl = (x?: [string, string]) => (x && rs.get().ex?.[x[0]]?.big?.[x[1]]) || null;
export const exReady = () => EXAMPLES380.filter((x) => x.shots.every((s) => exUrl(s)));
const meta = (u: string) => new Promise<{ d: number; w: number; h: number }>((ok, no) => { const v = document.createElement("video"); v.preload = "metadata"; v.muted = true; const to = setTimeout(() => no(new Error("slow")), 20000); v.onloadedmetadata = () => { clearTimeout(to); ok({ d: v.duration, w: v.videoWidth, h: v.videoHeight }); v.removeAttribute("src"); }; v.onerror = () => { clearTimeout(to); no(new Error("example")); }; v.src = u; });
// (the pictures made for an example's clips are kept while the page is open, so coming back to it is instant)
const seen380 = new Map<string, Partial<Asset>>(); editor.subscribe(() => { if (!isDemo()) return; for (const a of Object.values(editor.project.assets)) if (a.strip && !seen380.has(a.src)) seen380.set(a.src, { thumb: a.thumb, strip: a.strip, waveform: a.waveform, hasAudio: a.hasAudio }); });
export async function openExample(x: Example380): Promise<boolean> {
  if (rs.get().busy) return false; rs.set({ busy: "ex:" + x.id, sel: null, cut: null, panel: null });
  try {
    const ms = await Promise.all(x.shots.map((s) => meta(at(exUrl(s)!)))), q = C.emptyProject({ name: ar() ? x.ar : x.en }), stamp = Date.now().toString(36); q.id = "demo" + x.id + stamp; const k = 1080 / Math.min(ms[0].w, ms[0].h) || 1; q.width = Math.round((ms[0].w * k) / 2) * 2; q.height = Math.round((ms[0].h * k) / 2) * 2; const sp = C.spineOf(q)!, clips: C.Clip[] = [];
    x.shots.forEach((s, i) => { const id = `ex_${s[0]}_${s[1]}_${stamp}`.replace(/\W/g, "_"); q.assets[id] = { ...(seen380.get(exUrl(s)!) || {}), id, kind: "video", name: `${s[0]} ${s[1]}`, src: exUrl(s)!, duration: ms[i].d, w: ms[i].w, h: ms[i].h, createdAt: Date.now() }; clips.push(C.addAssetClip(q, q.assets[id], C.mainTrackEnd(q, "video"), sp.id)); });
    C.room(q).demo = x.id; for (const [tool, choice, i, a, b] of x.edits) { const c = clips[i], e = C.addEdit380(q, tool, c.start + a * c.dur, c.start + b * c.dur, { mode: "free", free: choice, amount: 0.18, n: 1, real: true }); if (e) putFree(q, e); C.sync380(q); }
    await openProject(q); editor.select([]); playerRef.current?.seek(0); return true;
  } catch { toast(i18n.t("r380.exFail"), "warn"); return false; } finally { rs.set({ busy: "" }); }
}
export const isDemo = (p = editor.project) => !!C.roomOf(p).demo;
export const goPro = () => { rs.set({ sel: null, cut: null, panel: null }); ui.set({ level: "pro" }); };
