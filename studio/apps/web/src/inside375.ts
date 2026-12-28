// (v375) "What's inside" — the part that isn't the window: which seconds of a clip are looked at, the changes sent to the server, the
// jobs followed whether the window is open or not (and picked up again after a reload), and the new version put in the clip's place.
import * as C from "@nooi/editor-core";
import type { Asset, Clip, MediaClip } from "@nooi/editor-core";
import { api } from "./api";
import type { Job } from "./api";
import i18n from "./i18n";
import * as A from "./actions";
import { autosave, createStore, editor, playerRef, toast, ui } from "./state";
import { assetFromJob, serverPath, urlOf } from "./media/library";
import { ensureOnServer, waitJob } from "./ui/AIPanel";

export type Kind375 = "person" | "animal" | "vehicle" | "building" | "object" | "place" | "text";
export interface Item375 { id: string; kind: Kind375; name: string; en?: string; where?: string; thumb?: string | null; face?: string | null; at?: number | null; box?: number[] | null; seen?: [number, number][]; track?: number[][]; ideas?: string[]; mine?: boolean; add?: boolean }
export interface Sound375 { id: string; kind: "speech" | "music" | "ambience" | "effect"; from: number; to: number; name?: string | null; text?: string | null; who?: number }
export interface Scan375 { kind: "video" | "image" | "audio"; dur: number; w?: number; h?: number; scene?: string; story?: string; moments?: { s: number; e: number; what: string }[]; people?: "real" | "drawn" | "none"; items: Item375[]; sounds: Sound375[]; frames?: { t: number | null; url: string }[]; failed?: boolean; why?: string; heard?: boolean; canHear?: boolean; hearPrice?: number; hasSound?: boolean; image: boolean; audio: boolean; src: string; url: string; job: string | null; part: [number, number] | null; engines: { best: boolean; real: boolean } }
export type Mode375 = "to" | "edit" | "face" | "remove";
export interface Change375 { mode: Mode375; to?: string; edit?: string; pic?: string; picBusy?: boolean; char?: string; av?: string; charName?: string; charLook?: string; voice?: string; dialect?: string; say?: string }
export interface Run375 { step: string; k: number; n: number }
export const in375 = createStore<{ clip: string | null; runs: Record<string, Run375>; fail: Record<string, string>; checks: Record<string, { name?: string; note: string; done: boolean }[]> }>({ clip: null, runs: {}, fail: {}, checks: {} });
export const open375 = (id: string) => { in375.set({ clip: id }); };

/** why a clip can't be opened (a key of in.no.*), or null */
export function no375(c: Clip | null | undefined): string | null {
  if (!c || c.type !== "media") return "kind"; const a = editor.project.assets[c.asset];
  if (!a || c.adjust) return "kind"; if (a.offline || a.unreadable) return "file"; if (a.alpha === "stacked") return "cut"; if (c.nested) return "nested"; if (!["video", "image", "audio"].includes(a.kind)) return "kind"; return null;
}
const r3 = (x: number) => Math.round(x * 1000) / 1000;
/** the source seconds the clip shows — never under 2.2 s of a video (the engines need two), a little around it when it is shorter */
export function part375(c: MediaClip, a: Asset): [number, number] | null {
  if (a.kind === "image") return null; const L = a.duration || c.in + c.dur * c.speed, min = Math.min(L, a.kind === "video" ? 2.2 : 0.4);
  let s = c.freeze != null ? c.freeze : c.in, e = c.freeze != null ? c.freeze : Math.min(L, c.in + c.dur * c.speed);
  if (e - s < min) { const g = (min - (e - s)) / 2; s = Math.max(0, s - g); e = Math.min(L, s + min); s = Math.max(0, e - min); }
  return [r3(s), r3(e)];
}
const SCANS = new Map<string, Scan375>();
const keyOf = (c: MediaClip, a: Asset) => a.id + "|" + (part375(c, a) || []).join("-") + "|" + i18n.language;
export const kept375 = (c: MediaClip, a: Asset) => SCANS.get(keyOf(c, a)) || null;
export async function look375(c: MediaClip, a: Asset, o: { hear?: boolean; again?: boolean; onStep?: (s: "send" | "look") => void } = {}): Promise<Scan375> {
  const k = keyOf(c, a); if (!o.hear && !o.again && SCANS.has(k)) return SCANS.get(k)!; const part = part375(c, a);
  o.onStep?.("send"); const w = await ensureOnServer(a); if (!w) throw new Error(i18n.t("rp.upload")); o.onStep?.("look");
  const s = await api.req<Scan375>("/v1/inside375", { json: { ...w, part, lang: i18n.language, hear: !!o.hear, again: !!o.again } });
  s.items = (s.items || []).map((x) => ({ ...x, name: x.name || x.en || "" })); s.sounds = s.sounds || []; SCANS.set(k, s); return s;
}
/** one thing's change as the server takes it — null while something is missing */
export function toServer375(it: Item375 | Sound375, c: Change375, sound: boolean): Record<string, unknown> | null {
  const w = (s?: string) => (s || "").trim();
  if (c.mode === "remove") return "mine" in it && it.mine && !w((it as Item375).name) ? null : { ...base(it), remove: true };
  if (sound) { const s = it as Sound375; if (s.kind === "speech") return w(c.say) || w(s.text || "") ? { id: s.id, voice: c.voice || "woman", ...(c.dialect ? { dialect: c.dialect } : {}), ...(w(c.say) ? { say: w(c.say) } : {}) } : null; return w(c.to) ? { id: s.id, to: w(c.to) } : null; }
  const x = it as Item375; if (x.mine && !x.add && !w(x.name)) return null; if (c.picBusy) return null;
  if (c.mode === "edit") return w(c.edit) ? { ...base(x), edit: w(c.edit) } : null;
  if (c.mode === "face") return c.pic ? { id: x.id, face: true, pic: c.pic, ...(c.charName ? { char: { name: c.charName, look: c.charLook || "" } } : {}) } : null;
  if (!w(c.to) && !c.pic && !c.charName) return null;
  return { ...base(x), ...(w(c.to) ? { to: w(c.to) } : {}), ...(c.pic ? { pic: c.pic } : {}), ...(c.charName ? { char: { name: c.charName, look: c.charLook || "" } } : {}) };
}
const base = (x: Item375 | Sound375): Record<string, unknown> => { const i = x as Item375; return { id: x.id, ...(i.mine ? { ...(i.add ? {} : { what: i.name.trim() }), ...(i.box ? { box: i.box } : {}), ...(i.at != null ? { at: i.at } : {}) } : {}) }; };

// ---- the versions of a clip. off = where a version's second 0 sits in the original's own seconds
type Ver = NonNullable<MediaClip["vers375"]>[number];
const offOf = (c: MediaClip) => c.vers375?.find((v) => v.asset === c.asset)?.off ?? 0;
export function switch375(clipId: string, asset: string) {
  A.run("another version", (p) => { const f = C.findClip(p, clipId); if (!f || f.clip.type !== "media") return; put(p.assets[asset], f.clip, asset); });
  redraw();
}
function put(a: Asset | undefined, m: MediaClip, asset: string) {
  const d = offOf(m) - (m.vers375?.find((v) => v.asset === asset)?.off ?? 0); m.asset = asset;
  if (a && a.kind !== "image") { m.in = Math.max(0, r3(m.in + d)); if (m.freeze != null) m.freeze = Math.max(0, m.freeze + d);
    if (a.duration && m.freeze == null) { if (m.in > a.duration - 0.05) m.in = 0; m.dur = Math.min(m.dur, (a.duration - m.in) / m.speed); } }
}
const redraw = () => { const pl = playerRef.current; if (pl) pl.seek(pl.clock.t); };
async function sized(a: Asset, from: Asset): Promise<Asset> {
  const o = { ...a, w: from.w || a.w, h: from.h || a.h }; if (a.kind !== "image") return o;
  try { const u = await urlOf(a, false); if (!u) return o; const im = new Image(); im.src = u; await im.decode(); if (im.naturalWidth) { o.w = im.naturalWidth; o.h = im.naturalHeight; } } catch { /* the original's shape */ } return o;
}
/** the finished version in the clip's place (every clip that still shows what it was made from) */
async function land(jobId: string, r: Job & { url?: string; replace136?: { list?: { id: string; name: string; what: string; to?: string }[]; checks?: { id: string; note: string; done: boolean }[] } }, w: { clip: string; asset: string; in: number }, first: boolean): Promise<boolean> {
  const from = editor.project.assets[w.asset]; const raw = assetFromJob({ ...r, resultUrl: r.url || r.resultUrl } as never); if (!raw || !from) return false;
  const a = await sized({ ...raw, duration: r.dur || raw.duration, hasAudio: from.kind === "audio" ? true : from.hasAudio, name: from.name.replace(/ ✦\d*$/, "") + " ✦" }, from); let ok = false;
  A.run("changed what's inside", (p) => { const f = C.findClip(p, w.clip); if (!f || f.clip.type !== "media") return; const m = f.clip;
    if (m.vers375?.some((v) => v.asset === a.id)) { ok = true; return; }
    p.assets[a.id] = a; const list: Ver[] = m.vers375?.length ? [...m.vers375] : [{ asset: m.asset, off: 0, name: p.assets[m.asset]?.name }]; const src = list.find((v) => v.asset === w.asset); if (!src) return;
    m.vers375 = [...list, { asset: a.id, off: r3(src.off + (from.kind === "image" ? 0 : w.in)), name: a.name }]; if (first) put(a, m, a.id); ok = true; });
  if (ok) { mark(jobId); const ck = r.replace136?.checks, li = r.replace136?.list || []; if (ck?.length) in375.set((s) => ({ checks: { ...s.checks, [a.id]: ck.map((x) => ({ note: x.note, done: x.done, name: li.find((q) => q.id === x.id)?.name })) } })); redraw(); autosave(); }
  return ok;
}
// ---- the jobs. The ones whose result was put in place are remembered, so an undo isn't undone by a reload
const LS = "nooi.in375"; const done = (): string[] => { try { return JSON.parse(localStorage.getItem(LS) || "[]"); } catch { return []; } }; const mark = (id: string) => { try { localStorage.setItem(LS, JSON.stringify([id, ...done().filter((x) => x !== id)].slice(0, 200))); } catch { /* private window */ } };
const FOLLOW = new Set<string>();
const setRun = (clip: string, r: Run375 | null) => in375.set((s) => { const o = { ...s.runs }; if (r) o[clip] = r; else delete o[clip]; return { runs: o }; });
const msg = (e: unknown) => { const x = e as { message?: string; errorAr?: string }; return (i18n.language === "ar" && x.errorAr) || x.message || i18n.t("ai.failed"); };
export async function make375(c: MediaClip, a: Asset, s: Scan375, changes: Record<string, unknown>[], o: { eng: "best" | "real"; n: number; consent: boolean; title: string }) {
  const id = c.id, part = s.part; in375.set((x) => ({ fail: { ...x.fail, [id]: "" } })); setRun(id, { step: i18n.t("in.starting"), k: 0.04, n: o.n });
  const body = { ...(s.job ? { job: s.job } : { src: s.src }), part, in375: 1, eng: o.eng, consent: o.consent, lang: i18n.language, changes }, w = { clip: id, asset: a.id, in: part ? part[0] : 0 };
  try {
    const jobs = await Promise.all(Array.from({ length: o.n }, (_, i) => api.startJob({ kind: a.kind === "image" ? "image" : a.kind === "audio" ? "voice" : "video", title: o.title, ...(a.kind === "audio" ? {} : { aspect: C.aspectOf(a.w || 16, a.h || 9) }), meta: { replace136: body, in375: { ...w, project: editor.project.id }, ...(o.n > 1 ? { version328: i + 1 } : {}) } })));
    void api.refresh(); await follow(jobs.map((j) => j.id), w);
  } catch (e) { setRun(id, null); in375.set((x) => ({ fail: { ...x.fail, [id]: msg(e) } })); if (in375.get().clip !== id) toast(msg(e), "warn"); }
}
async function follow(ids: string[], w: { clip: string; asset: string; in: number }) {
  ids = ids.filter((x) => !FOLLOW.has(x)); if (!ids.length) return; ids.forEach((x) => FOLLOW.add(x)); const prog = ids.map(() => 0.06); let placed = 0, err = "";
  await Promise.all(ids.map(async (id, i) => {
    try { const r = await waitJob(id, (x) => { prog[i] = Math.max(prog[i], Math.min(0.97, +(x.progress || 0))); const st = (x as unknown as { stage?: string }).stage || ""; setRun(w.clip, { n: ids.length, k: Math.min(...prog), step: i18n.t(i18n.exists("in.s." + st) ? "in.s." + st : "in.making") }); });
      if (r.status !== "done") throw Object.assign(new Error(r.error || i18n.t("ai.failed")), { errorAr: (r as unknown as { errorAr?: string }).errorAr });
      if (await land(id, r as never, w, !placed)) placed++;
    } catch (e) { err = msg(e); mark(id); } finally { FOLLOW.delete(id); prog[i] = 1; } }));
  setRun(w.clip, null); if (placed && in375.get().clip !== w.clip) toast(i18n.t(placed > 1 ? "in.doneN" : "in.done", { n: placed }), "ok", { label: i18n.t("in.see"), run: () => { editor.select([w.clip]); open375(w.clip); } });
  if (err && !placed) { in375.set((x) => ({ fail: { ...x.fail, [w.clip]: err } })); if (in375.get().clip !== w.clip) toast(err, "warn"); } void api.refresh();
}
/** after a reload (or another device): the changes still being made are followed, the ones finished meanwhile are put in place */
export async function resume375() {
  await api.init(); if (!api.online || !api.me.signedIn) return; const seen = new Set(done()), P = editor.project;
  type J = Job & { in375?: { clip: string; project: string; in: number; asset: string }; created?: number | string };
  const js = ((await api.jobs()) as J[]).filter((j) => j.in375 && j.in375.project === P.id && !seen.has(j.id) && !FOLLOW.has(j.id) && Date.now() - +new Date(j.created || 0) < 864e5 && !P.assets["j_" + j.id] && P.assets[j.in375.asset] && C.findClip(P, j.in375.clip));
  const by = new Map<string, J[]>(); for (const j of js) if (j.status !== "failed") by.set(j.in375!.clip, [...(by.get(j.in375!.clip) || []), j]);
  for (const l of by.values()) void follow(l.map((j) => j.id), l[0].in375!);
}
/** the agents' words ("what is in this clip") open it on the picked clip, else the one under the playhead */
export function openHere375() {
  const p = editor.project, at = playerRef.current?.clock.t ?? 0; let c: Clip | undefined = A.sel1() || undefined; if (no375(c)) c = p.tracks.flatMap((x) => x.clips).find((x) => at >= x.start && at < x.start + x.dur && !no375(x));
  if (!c) { toast(i18n.t("in.no.pick"), "info"); return; } editor.select([c.id]); ui.set({ mate: false }); open375(c.id);
}
export const path375 = (u: string) => serverPath(u) || u;
