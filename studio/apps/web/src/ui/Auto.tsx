// (v233) Auto: the tools that edit by themselves — one tap each, one undo step each, made on this device from the edit's own
// pictures and sound (only Auto captions asks the server to hear the words; its price shows first). Each card plays a small
// example of what it does.
import { useTranslation } from "react-i18next";
import { useEffect, useState } from "react";
import { Btn, Icon, Seg } from "@nooi/ui";
import * as C from "@nooi/editor-core";
import type { Aspect, MediaClip, Project, Track } from "@nooi/editor-core";
import { addTrack, textClip, textStyle0 } from "@nooi/editor-core";
import { api } from "../api";
import { editor, toast, ui, useProject, useUI } from "../state";
import * as A from "../actions";
import { quietRanges } from "../mate";
import { decodeSound, fileOf, monoOf, urlOf } from "../media/library";
import { mixSound } from "../engine/export";
import { tc360 } from "../time360";
import { encodeWav } from "../engine/wav";
import { ReferenceCard } from "./Reference393";
import { CheckPost, Shorts, SmartCut, followPerson, setWords243, words243 } from "./Smart";

type Say = (k: string, o?: Record<string, unknown>) => string;
/** (v388) a locked track is never edited by a tool that works by itself */
const media = (p: Project) => p.tracks.filter((t) => !t.locked).flatMap((t) => t.clips.map((c) => ({ t, c }))).filter((x) => x.c.type === "media") as { t: Track; c: MediaClip }[];
export const mainTrack = (p: Project) => C.spineOf(p) || p.tracks.filter((t) => t.kind === "video").slice(-1)[0] || null;
const cl = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const r2 = (v: number) => Math.round(v * 100) / 100;

// ---- the tools (each returns what it did, in words)
/** the pauses (quiet for over half a second) taken out of the main track's clips */
export async function autoPauses(t: Say): Promise<string> {
  if (mainTrack(editor.project)?.locked) return t("auto.r.locked"); const r = await quietRanges(0.5); if (!r.length) return t("auto.r.noPauses");
  A.run("auto: remove pauses", (p) => { for (const [x, y] of r) C.cutRange(p, x, y); }); return t("auto.r.pauses", { n: r.length, s: r.reduce((s, [x, y]) => s + y - x, 0).toFixed(1) });
}
/** the music's beats found (v294: its tempo, then one beat per period on the kicks), and the main track's clips cut on that grid:
 *  "step" — every clip lasts one grid step (a beat, a bar or an 8th), the beat montage of the trends; "fit" — every clip ends
 *  on the last grid line inside it (it only gets shorter). Never inside a word: a clip with speech runs on to the next safe line. */
export async function autoBeat(t: Say, grid: C.Grid = "beats", each: "step" | "fit" = "step"): Promise<string> {
  const p = editor.project; const music = (p.tracks.flatMap((tk) => tk.clips.map((c) => ({ t: tk, c }))).filter((x) => x.c.type === "media") as { t: Track; c: MediaClip }[]).filter((x) => x.t.kind === "audio" && p.assets[x.c.asset]?.kind === "audio").sort((a, b) => b.c.dur - a.c.dur)[0];
  if (!music) return t("auto.r.noMusic");
  const a = p.assets[music.c.asset], f = await fileOf(a), ab = f && (await decodeSound(f)); if (!ab) return t("auto.r.noMusic");
  const tr0 = C.beatTrack(monoOf(ab), ab.sampleRate), m = music.c;
  const all = tr0.beats.map((b) => m.start + (b - m.in) / m.speed); const keep = all.map((x) => x >= m.start - 1e-3 && x <= C.clipEnd(m) + 1e-3);
  const times = C.beatGrid(all.filter((_, i) => keep[i]), grid, tr0.strength.filter((_, i) => keep[i]));
  if (times.length < 2) return t("auto.r.noBeats");
  const tr = mainTrack(p); const n = tr ? tr.clips.filter((c) => c.type === "media").length : 0; if (!n) return t("auto.r.noClips"); if (tr!.locked) return t("auto.r.locked");
  const words = words243() || []; let cuts = 0, held = 0;
  A.run("auto: cut to the beat", (q) => {
    q.beats = times.map((x) => Math.round(x * 1000) / 1000); const tk = q.tracks.find((x) => x.id === tr!.id); if (!tk) return;
    const list = [...tk.clips].sort((x, y) => x.start - y.start); let at = list[0].start;
    for (const c of list) {
      const shift = c.start - at; const ws = words.map((w) => ({ ...w, s: w.s - shift, e: w.e - shift }));
      let end: number | null;
      if (each === "step") {   // the first grid line at least 0.2 s on (one step), later only when a word is still being said there
        const next = times.filter((b) => b >= at + 0.2 - 1e-6 && b <= at + c.dur + 1e-6);
        end = next.find((b) => !C.inWord(b, ws)) ?? null; if (end != null && next[0] !== end) held++;
      } else { end = C.safeBeat(times, at + 0.45, at + c.dur, ws); const plain = C.safeBeat(times, at + 0.45, at + c.dur); if (plain != null && end !== plain) held++; }
      c.start = Math.round(at * 1000) / 1000; if (end != null) { c.dur = Math.max(0.2, Math.round((end - c.start) * 1000) / 1000); cuts++; } at = c.start + c.dur;   // to the millisecond: the cut lands on the beat
    }
  });
  return t("auto.r.beat", { n: cuts, b: times.length, bpm: tr0.tempos ? tr0.tempos.map((x) => Math.round(x.bpm)).join(" → ") : tr0.bpm }) + (held ? " " + t("auto.r.wordSafe", { n: held }) : "");
}
/** every picture filled to the frame in a new shape (the middle kept) */
export function autoReframe(t: Say, aspect: Aspect): string {
  A.format(aspect); const p = editor.project, F = p.width / p.height; let n = 0;
  A.run("auto: reframe", (q) => { for (const { c } of media(q)) { const a = q.assets[c.asset]; if (!a || a.kind === "audio" || !a.w || !a.h) continue; const k = a.w / a.h;
    c.transform = { ...c.transform, x: 0, y: 0, scale: r2(Math.max(k / F, F / k)) }; n++; } });
  return t("auto.r.reframe", { n, a: aspect });
}
async function frameOf(src: string, video: boolean, at: number): Promise<ImageData | null> {
  const cv = Object.assign(document.createElement("canvas"), { width: 48, height: 27 }), x = cv.getContext("2d", { willReadFrequently: true })!;
  try {
    if (video) { const v = document.createElement("video"); v.muted = true; v.preload = "auto"; v.crossOrigin = "anonymous";
      await new Promise<void>((ok, no) => { v.onloadeddata = () => ok(); v.onerror = () => no(); v.src = src; setTimeout(no, 8000); });
      await new Promise<void>((ok) => { v.onseeked = () => ok(); v.currentTime = Math.min(at, Math.max(0, (v.duration || 1) - 0.05)); setTimeout(ok, 3000); }); x.drawImage(v, 0, 0, 48, 27); }
    else { const im = new Image(); im.crossOrigin = "anonymous"; await new Promise<void>((ok, no) => { im.onload = () => ok(); im.onerror = () => no(); im.src = src; }); x.drawImage(im, 0, 0, 48, 27); }
    return x.getImageData(0, 0, 48, 27);
  } catch { return null; }
}
/** the colour of each clip balanced from its own middle frame: brightness, contrast, colour strength and a colour cast */
export async function autoColor(t: Say): Promise<string> {
  const p = editor.project, fix: Record<string, Partial<MediaClip["color"]>> = {};
  for (const { c } of media(p).slice(0, 40)) {
    const a = p.assets[c.asset]; if (!a || a.kind === "audio") continue; const u = await urlOf(a); if (!u) continue;
    const d = await frameOf(u, a.kind === "video", c.in + (c.dur * c.speed) / 2); if (!d) continue;
    let L = 0, L2 = 0, S = 0, R = 0, B = 0; const n = d.data.length / 4;
    for (let i = 0; i < d.data.length; i += 4) { const r = d.data[i] / 255, g = d.data[i + 1] / 255, b = d.data[i + 2] / 255, l = 0.2126 * r + 0.7152 * g + 0.0722 * b, mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      L += l; L2 += l * l; S += mx ? (mx - mn) / mx : 0; R += r; B += b; }
    L /= n; S /= n; R /= n; B /= n; const sd = Math.sqrt(Math.max(0, L2 / n - L * L));
    fix[c.id] = { exposure: r2(cl((0.48 - L) * 1.3, -0.6, 0.6)), contrast: r2(cl((0.22 - sd) * 2.2, -0.4, 0.5)), saturation: r2(cl((0.32 - S) * 1.2, -0.3, 0.45)), temperature: r2(cl((R - B) * -0.9, -0.4, 0.4)) };
  }
  const ids = Object.keys(fix); if (!ids.length) return t("auto.r.noClips");
  A.run("auto: colour", (q) => { for (const { c } of media(q)) if (fix[c.id]) c.color = { ...c.color, ...fix[c.id] }; });
  return t("auto.r.color", { n: ids.length });
}
/** the music lowered under the voices: the main track's sound and the voice tracks are the voices, the longest sound is the music */
export function autoDuck(t: Say): string {
  const p = editor.project; const tr = mainTrack(p); const aud = p.tracks.filter((x) => x.kind === "audio" && x.clips.length);
  const music = media(p).filter((x) => x.t.kind === "audio").sort((a, b) => b.c.dur - a.c.dur)[0]?.t;
  const voices = [...(tr && tr.clips.some((c) => c.type === "media" && p.assets[c.asset]?.hasAudio !== false) ? [tr.id] : []), ...aud.filter((x) => x !== music).map((x) => x.id)];
  if (!music || !voices.length) return t("auto.r.noDuck");
  A.run("auto: duck the music", (q) => { q.ducking = { ...q.ducking, enabled: true, amount: q.ducking.amount || 0.7, voiceTracks: voices }; });
  return t("auto.r.duck", { n: voices.length });
}
/** every clip's sound brought to the same loudness (its loudest moment near the top, nothing clipped) */
export function autoLoud(t: Say): string {
  const p = editor.project, vol: Record<string, number> = {};
  for (const { c } of media(p)) { const a = p.assets[c.asset]; const w = a?.waveform; if (!w?.length || !a?.duration) continue;
    const i0 = Math.floor((c.in / a.duration) * w.length), i1 = Math.max(i0 + 1, Math.ceil(((c.in + c.dur * c.speed) / a.duration) * w.length)); let pk = 0; for (let i = i0; i < Math.min(i1, w.length); i++) pk = Math.max(pk, w[i]);
    if (pk > 0.01) vol[c.id] = r2(cl(0.85 / pk, 0.3, 2)); }
  const ids = Object.keys(vol); if (!ids.length) return t("auto.r.noSound");
  A.run("auto: even loudness", (q) => { for (const { c } of media(q)) if (vol[c.id] != null) c.volume = vol[c.id]; }); return t("auto.r.loud", { n: ids.length });
}
/** a soft cross-dissolve at every cut of the main track */
export function autoTransitions(t: Say): string {
  const p = editor.project; const tr = mainTrack(p); if (!tr) return t("auto.r.noClips");
  const list = [...tr.clips].sort((a, b) => a.start - b.start); let n = 0;
  // (v294) a dissolve fits the shorter of its two clips: at most a third of it (0.5 s at most), and clips under 0.6 s keep a hard cut —
  // a 0.45 s dissolve on one-beat (0.47 s) clips left no clean frame in a beat montage
  let hard = 0;
  A.run("auto: transitions", (q) => { for (let i = 0; i < list.length - 1; i++) { if (Math.abs(C.clipEnd(list[i]) - list[i + 1].start) > 0.05 || q.transitions.some((x) => x.a === list[i].id)) continue;
    const short = Math.min(list[i].dur, list[i + 1].dur); if (short < 0.6) { hard++; continue; }
    if (C.addTransition(q, list[i].id, "fade", Math.round(Math.min(0.5, short / 3) * 100) / 100)) n++; } });
  return n || hard ? t("auto.r.trans", { n, k: hard }) : t("auto.r.noCuts");
}
/** the words said, heard on the server (the price first), placed as captions at their times */
export async function captionsPrice(dur: number) { try { const r = await api.req<{ ready: boolean; cost: number; maxMin?: number }>("/v1/captions169?dur=" + Math.ceil(dur)); return r.ready ? r.cost : null; } catch { return null; } }
export async function autoCaptions(t: Say, lang: string): Promise<string> {
  const p = editor.project, d = C.duration(p); if (!d) return t("auto.r.noClips");
  const ab = await mixSound(p, 0, d); const rate = 16000, n = Math.ceil(ab.duration * rate), off = new OfflineAudioContext(1, n, rate), s = off.createBufferSource(); s.buffer = ab; s.connect(off.destination); s.start();
  const small = await off.startRendering(); const url = await api.upload(encodeWav(small), "captions.wav");
  const r = await api.req<{ words?: C.Word[]; lines?: { s: number; e: number; text: string }[] }>("/v1/captions169", { json: { url, lang } }); if (r.words?.length) setWords243(r.words.filter((w) => w.w && w.e > w.s)); const lines = (r.lines || []).filter((l) => l.text && l.text.trim());
  if (!lines.length) return t("auto.r.noWords");
  placeCaps(t, lines); api.refresh(); return t("auto.r.captions", { n: lines.length });
}
/** caption lines {s, e, text} (timeline seconds) → one new caption track */
/** (v317) the look new captions get: plain (a box) or karaoke (the words come in one by one, lit) */
let capStyle317: "plain" | "karaoke" = "plain";
export function setCapStyle317(v: "plain" | "karaoke") { capStyle317 = v; }
export function placeCaps(t: Say, lines: { s: number; e: number; text: string }[]) {
  A.run("auto: captions", (q) => { const tr = addTrack(q, "text", 0); tr.name = t("cap.track");
    for (const l of lines) C.addClip(q, textClip(l.text.trim(), l.s, { template: "caption", dur: Math.max(0.3, l.e - l.s), style: textStyle0({ size: 0.055, box: { color: "#000000", opacity: 0.55, pad: 0.25, radius: 0.2 }, ...(capStyle317 === "karaoke" ? { color: "#FFE14D" } : {}) }), animIn: capStyle317 === "karaoke" ? { type: "wordByWord", dur: Math.max(0.2, (l.e - l.s) * 0.85) } : { type: "fade", dur: 0.12 }, animOut: { type: "fade", dur: 0.12 } }), tr.id); });
}
/** (v300) the clips whose sound is an AI voice-over with its words kept */
export function scriptClips(p: Project, only?: string) {
  const out: { c: MediaClip; a: C.Asset }[] = [];
  for (const tr of p.tracks) { if (tr.hidden) continue; for (const c of tr.clips) if (c.type === "media" && (!only || c.id === only)) { const a = p.assets[c.asset]; if (a?.script && !c.muted) out.push({ c, a }); } }
  return out;
}
/** (v300) captions from the voice-over's own words — free, no speech-to-text: timed to where the voice speaks */
export async function scriptCaptions(t: Say, only?: string): Promise<string> {
  const lines: { s: number; e: number; text: string }[] = [];
  for (const { c, a } of scriptClips(editor.project, only)) {
    const b = await fileOf(a); const ab = b ? await decodeSound(b) : null; if (!ab) continue;
    const end = c.in + c.dur * c.speed;
    for (const l of C.scriptCaptions(a.script || "", monoOf(ab), ab.sampleRate)) { if (l.e <= c.in || l.s >= end) continue;
      lines.push({ text: l.text, s: c.start + (Math.max(l.s, c.in) - c.in) / c.speed, e: c.start + (Math.min(l.e, end) - c.in) / c.speed }); } }
  if (!lines.length) return t("auto.r.noScript");
  lines.sort((x, y) => x.s - y.s); placeCaps(t, lines); return t("auto.r.captions", { n: lines.length });
}

// ---- the panel
const TOOLS = ["smart", "shorts", "pauses", "beat", "captions", "reframe", "check", "color", "loud", "duck", "trans"] as const;
/** (v388) what a tool changed, clip by clip: read before it is kept */
export interface Change388 { id: string; name: string; at: number; what: string[] }
export function changes388(a: Project, b: Project): Change388[] {
  const all = (p: Project) => new Map(p.tracks.flatMap((t) => t.clips.map((c) => [c.id, c] as const))), A0 = all(a), B0 = all(b), out: Change388[] = [], name = (p: Project, c: C.Clip) => (c.type === "text" ? c.text.split("\n")[0].slice(0, 40) : p.assets[(c as MediaClip).asset]?.name || c.type), same = (x: unknown, y: unknown) => JSON.stringify(x) === JSON.stringify(y);
  for (const [id, c] of B0) { const o = A0.get(id); if (!o) { out.push({ id, name: name(b, c), at: c.start, what: ["added"] }); continue; } const w: string[] = [], m = c as MediaClip, n = o as MediaClip; if (Math.abs(c.dur - o.dur) > 1e-3 || (c.type === "media" && Math.abs((m.in || 0) - (n.in || 0)) > 1e-3)) w.push("trimmed"); if (Math.abs(c.start - o.start) > 1e-3) w.push("moved"); if (!same(m.transform, n.transform) || !same(m.keyframes, n.keyframes)) w.push("framed"); if (!same(m.color, n.color)) w.push("coloured"); if (m.volume !== n.volume) w.push("loudness"); if (w.length) out.push({ id, name: name(b, c), at: c.start, what: w }); }
  for (const [id, o] of A0) if (!B0.has(id)) out.push({ id, name: name(a, o), at: o.start, what: ["removed"] });
  const tr = JSON.stringify((b as unknown as { transitions?: unknown }).transitions ?? null) !== JSON.stringify((a as unknown as { transitions?: unknown }).transitions ?? null); if (tr) out.push({ id: "tr", name: "", at: 0, what: ["cuts"] });
  return out.sort((x, y) => x.at - y.at);
}
type Tool = (typeof TOOLS)[number];
const ICON: Record<Tool, string> = { smart: "words", shorts: "shorts", check: "checklist", pauses: "cut", beat: "beat", captions: "captions", reframe: "crop", color: "color", loud: "volume", duck: "audio", trans: "transitions" };
export function AutoPanel() {
  const { t } = useTranslation(); const p = useProject(); const lang = useUI((s) => s.lang); const [busy, setBusy] = useState<string>(""); const [done, setDone] = useState<Record<string, string>>({}); const [seen, setSeen] = useState<{ k: string; before: Project; after: Project; list: Change388[] } | null>(null);
  const [aspect, setAspect] = useState<Aspect>("9:16"); const [follow, setFollow] = useState<"middle" | "follow">("follow"); const [grid, setGrid] = useState<C.Grid>("beats"); const [each, setEach] = useState<"step" | "fit">("step"); const [prog, setProg] = useState(0); const [capCost, setCapCost] = useState<number | null | undefined>(undefined); const d = C.duration(p); const scripted = scriptClips(p).length > 0;
  useEffect(() => { let live = true; if (!api.online || !api.me.signedIn || !d) { setCapCost(null); return; } void captionsPrice(d).then((c) => live && setCapCost(c)); return () => { live = false; }; }, [Math.ceil(d), api.online, api.me.signedIn]);   // (v378) also when the site answers after the panel opened: it kept saying "Sign in" to someone signed in
  const run = async (k: Tool | "all") => {
    setBusy(k); setProg(0); setSeen(null); const before = editor.project;
    try {
      const say: Say = (key, o) => t(key, o);
      const one = async (x: Tool) => x === "pauses" ? autoPauses(say) : x === "beat" ? autoBeat(say, grid, each) : x === "captions" ? (capCost == null && scripted ? scriptCaptions(say) : autoCaptions(say, lang)) : x === "reframe" ? (follow === "follow" ? followPerson(say, aspect, setProg) : autoReframe(say, aspect)) : x === "color" ? autoColor(say) : x === "loud" ? autoLoud(say) : x === "duck" ? autoDuck(say) : autoTransitions(say);
      if (k === "all") { const out: Record<string, string> = {}; for (const x of ["pauses", "loud", "color", "duck", "trans"] as Tool[]) out[x] = await one(x); setDone((s) => ({ ...s, ...out })); toast(t("auto.allDone"), "ok"); }
      else { const m = await one(k); setDone((s) => ({ ...s, [k]: m })); toast(m, "ok"); }
      if (editor.project !== before) setSeen({ k, before, after: editor.project, list: changes388(before, editor.project) });
    } catch (e) { const er = e as { message?: string; errorAr?: string }; toast((lang === "ar" && er.errorAr) || er.message || t("ai.failed"), "warn"); }
    finally { setBusy(""); }
  };
  // thrown away: every step the tool made is taken back; edited since → it stays, Undo is still there
  const reject = () => { if (!seen || editor.project !== seen.after) return; for (let i = 0; i < 20 && editor.project !== seen.before && editor.canUndo; i++) A.undo(); setSeen(null); setDone({}); toast(t("auto.rev.back"), "ok"); };
  const review = (k: string) => seen && seen.k === k && seen.after === p && !!seen.list.length && <div className="rev388" data-testid="auto-review"><b>{t("auto.rev.title", { n: seen.list.length })}</b><ul>{seen.list.slice(0, 40).map((c) => <li key={c.id + c.what[0]}><time dir="ltr">{tc360(c.at, p.fps)}</time><span dir="auto">{c.name}</span><em>{c.what.map((w) => t("auto.rev." + w)).join(" · ")}</em></li>)}</ul><div className="row"><Btn primary icon="check" onClick={() => setSeen(null)} testid="auto-keep">{t("auto.rev.keep")}</Btn><Btn icon="undo" onClick={reject} testid="auto-reject">{t("auto.rev.reject")}</Btn></div></div>;
  const empty = !media(p).length;
  return (<div className="autop" data-testid="auto-panel">
    <p className="hint">{t("auto.hint")}</p>
    {empty && <p className="hint warnline">{t("auto.empty")}</p>}
    <div className="autoall"><Btn icon="wand" primary disabled={!!busy || empty} onClick={() => void run("all")} testid="auto-all">{busy === "all" ? t("auto.working") : t("auto.all")}</Btn><small>{t("auto.allSays")}</small></div>{review("all")}
    <div className="autogrid">{TOOLS.map((k) => <div key={k} className="autoc" data-testid={"auto-" + k}>
      <div className={"autodemo ad-" + k} aria-hidden="true"><i /><i /><i /><i /><i /><b /></div>
      <div className="autot"><Icon name={ICON[k]} size={16} /><b>{t("auto." + k)}</b></div>
      <p className="hint">{t("auto." + k + "D")}</p>
      {k === "reframe" && <><Seg label={t("auto.shape")} value={aspect} onChange={(v) => setAspect(v as Aspect)} options={(["9:16", "1:1", "4:5", "16:9", "4:3", "21:9"] as Aspect[]).map((v) => ({ v, label: v }))} />
        <Seg label={t("fp.how")} value={follow} onChange={(v) => setFollow(v as "middle" | "follow")} options={[{ v: "follow", label: t("fp.follow") }, { v: "middle", label: t("fp.middle") }]} /></>}
      {k === "beat" && <><Seg label={t("auto.grid")} value={grid} onChange={(v) => setGrid(v as C.Grid)} options={(["beats", "bars", "8ths"] as C.Grid[]).map((v) => ({ v, label: t("auto.g." + v) }))} />
        <Seg label={t("auto.each")} value={each} onChange={(v) => setEach(v as "step" | "fit")} options={[{ v: "step", label: t("auto.e.step") }, { v: "fit", label: t("auto.e.fit") }]} /></>}
      {k === "smart" ? <SmartCut price={capCost} /> : k === "shorts" ? <Shorts price={capCost} /> : k === "check" ? <CheckPost /> : <Btn icon={ICON[k]} disabled={!!busy || empty || (k === "captions" && !scripted && (capCost === null || !api.online))} onClick={() => void run(k)} testid={"auto-go-" + k}>
        {busy === k ? t("auto.working") + (prog ? " " + Math.round(prog * 100) + "%" : "") : k === "captions" ? (capCost == null ? (scripted ? t("auto.capScript") : !api.online ? t("auto.capOff") : api.me.signedIn ? t("auto.capNoStt") : t("auto.capSign")) : capCost ? t("auto.goPrice", { n: capCost }) : t("auto.goFree")) : t("auto.go")}</Btn>}
      {review(k)}{done[k] && <p className="hint okline" data-testid={"auto-done-" + k}>{done[k]} · <button type="button" className="linkbtn" onClick={() => A.undo()}>{t("auto.undo")}</button></p>}
    </div>)}<ReferenceCard /></div>
  </div>);
}
export const openAuto = () => ui.set({ rail: "auto" as never, panelOpen: true });
