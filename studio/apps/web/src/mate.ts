// Nooi Mate: plain words (English or Arabic) → action cards the person confirms with one tap. Read here, on the device: no AI
// call, no credits. What it does not understand it says, with examples (the AI version through the site comes in Step 5).
import * as C from "@nooi/editor-core";
import type { MediaClip } from "@nooi/editor-core";
import * as A from "./actions";
import { editor, playerRef, toast, ui } from "./state";
import { decodeSound, fileOf, importFiles, monoOf } from "./media/library";
import { SFX, sfxFile } from "./media/sfx";
import { templateOf } from "./motion/templates";

export interface Card { title: string; detail?: string; run: () => void | Promise<void>; /** (v313) runs after the cards that change the video's length ("Do all") */ late?: boolean }
const num = (s: string, d: number) => { const m = /(\d+(?:[.,]\d+)?)/.exec(s); return m ? +m[1].replace(",", ".") : d; };
const esc317 = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// (v317) a Latin word matches from a word start only ("grain" isn't "rain", "rewind" isn't "wind", "unmute" isn't "mute"); Arabic as before
const has = (s: string, ...w: string[]) => w.some((x) => /^[a-z0-9]/i.test(x) ? new RegExp("(?<![a-z0-9])" + esc317(x), "i").test(s) : s.includes(x));
// (v305) a short Arabic word as a whole word (with و/ف/ب/ل in front) — "قص" must not match "يرقص", "المقاطع" isn't "اقطع"
const word = (s: string, ...w: string[]) => w.some((x) => new RegExp("(?:^|[\\s،,.؛:!?«»\"])(?:[وفبل])?" + x + "(?:$|[\\s،,.؛:!?«»\"])").test(s));
const nm = (list: { id: string; en: string; ar: string }[], id: string) => { const x = list.find((y) => y.id === id); return x ? (ui.get().lang === "ar" ? x.ar : x.en) : id; };

// the quiet parts of the picked clip (or the main track's clips) longer than `min` seconds, as timeline ranges
export async function quietRanges(min: number): Promise<[number, number][]> {
  const p = editor.project; const sel = A.selected().filter((c) => c.type === "media") as MediaClip[];
  const clips = sel.length ? sel : ((p.tracks.filter((t) => t.kind === "video").slice(-1)[0]?.clips || []).filter((c) => c.type === "media") as MediaClip[]);
  const out: [number, number][] = [];
  for (const c of clips) {
    const a = p.assets[c.asset]; if (!a || a.kind === "image") continue; const b = await fileOf(a); const ab = b && (await decodeSound(b)); if (!ab) continue;
    const spans = C.loudSpans(monoOf(ab), ab.sampleRate, { minSilence: min, pad: 0.05 }); const s0 = c.in, s1 = c.in + c.dur * c.speed;
    let prev = s0; const gaps: [number, number][] = [];
    for (const [x, y] of spans) { if (y <= s0 || x >= s1) continue; if (x - prev >= min) gaps.push([prev, x]); prev = Math.max(prev, y); }
    if (s1 - prev >= min) gaps.push([prev, s1]);
    for (const [x, y] of gaps) out.push([c.start + (x - c.in) / c.speed, c.start + (y - c.in) / c.speed]);
  }
  return out.sort((a, b) => b[0] - a[0]);   // from the end, so earlier ranges keep their place
}

// v285: the agents take several steps in one sentence ("split here, then add rain and a warm look") — each step read on its own
type T = (k: string, o?: Record<string, unknown>) => string;
export function steps285(text: string): string[] {
  const keep: string[] = [];   // quoted words and "black and white" stay whole
  // (v308) every quoted word stays whole, and a list of them («A»، «B» و«C») stays one step
  let x = text.replace(/["“«][^"”»]+["”»]/g, (m) => { keep.push(m); return "\u0001" + (keep.length - 1) + "\u0001"; })
    .replace(/\u0001\d+\u0001(?:\s*(?:[,،]\s*(?:و|and\s+)?|\s+and\s+|\s*و)\s*\u0001\d+\u0001)+/gi, (m) => { keep.push(m); return "\u0001" + (keep.length - 1) + "\u0001"; })
    .replace(/black and white|b&w|أبيض وأسود|ابيض واسود|\w+ and a half|\S+ و ?نصف/gi, (m) => { keep.push(m); return "\u0001" + (keep.length - 1) + "\u0001"; });
  const back = (y: string): string => { let z = y; for (let k = 0; k < 4 && /\u0001/.test(z); k++) z = z.replace(/\u0001(\d+)\u0001/g, (_m, i) => keep[+i]); return z; };
  return x.split(/\s*(?:[,;،؛\n]+|\.\s+|\band then\b|\bthen\b|\band\b|(?<=^|\s)ثم(?=\s|$)|\s+و(?=(?:أضف|اضف|اجعل|ضع|غير|غيّر|احذف|اقطع|قص|كرر|اعكس|جمد|اكتم|ارفع|اخفض|نظف|صدر|صدّر|ابحث|زد|قلل|أزل|ازل|حول|حوّل|ال|\S+(?:اً|ًا)(?:\s|$))))\s*/i).map((y) => back(y).trim()).filter((y) => y.length > 1);
}
// the clip a command acts on: the picked one, else the main-track clip under the playhead (it becomes picked)
export function pick285(): boolean {
  if (editor.selection.length) return true;
  const p = editor.project, t0 = A.now();
  for (const tr of [...p.tracks].reverse()) for (const c of tr.clips) if (t0 >= c.start && t0 < c.start + c.dur) { editor.select([c.id]); return true; }
  return false;
}
const need = (f: () => unknown) => () => { pick285(); return f() as void; };
// (v307) a picture command acts on pictures: "on the clips / every clip / المقاطع" → every clip of the main track; else the picked
// picture, else the main-track clip under the playhead — never the music or a title that happens to be picked
const PLURAL307 = ["the clips", "all clips", "all the clips", "every clip", "each clip", "every shot", "all shots", "whole video", "the video", "المقاطع", "اللقطات", "كل مقطع", "كل لقطة", "جميع المقاطع", "الفيديو كله", "كل الفيديو",
  // (v312) photos are clips too
  "all photos", "all the photos", "every photo", "each photo", "the photos", "all pictures", "all the pictures", "every picture", "each picture", "the pictures", "الصور", "كل صورة", "جميع الصور"];
const isPic = (c?: { type: string; asset?: string } | null) => !!c && c.type === "media" && (() => { const a = editor.project.assets[(c as MediaClip).asset]; return !!a && (a.kind === "video" || a.kind === "image"); })();
export function picTargets307(all: boolean, skipLast = false, which: "first" | "last" | number | null = null): string[] {
  const p = editor.project, tr = mainTrack(p), main = (tr?.clips || []).filter((c) => isPic(c)).sort((a, b) => a.start - b.start);
  if (typeof which === "number") return main[which] ? [main[which].id] : main.length ? [main[main.length - 1].id] : [];   // (v317) "the second clip"
  if (which && main.length) return [(which === "last" ? main[main.length - 1] : main[0]).id];   // (v313) "the last clip" / «المقطع الأول»
  if (all) return main.slice(0, skipLast ? Math.max(0, main.length - 1) : main.length).map((c) => c.id);
  const picked = A.selected().filter((c) => isPic(c)); if (picked.length) return picked.map((c) => c.id);
  const t0 = A.now(); for (const t of [...p.tracks].reverse()) for (const c of t.clips) if (isPic(c) && t0 >= c.start && t0 < c.start + c.dur) return [c.id];
  return main[0] ? [main[0].id] : [];
}
const ON_ALL = new WeakSet<() => void>();
const onPics = (all: boolean, f: () => unknown, skipLast = false, which: "first" | "last" | number | null = null) => { const g = () => { const ids = picTargets307(all, skipLast, which); for (const id of ids) { editor.select([id]);
  // (v313) "the last/first clip": the playhead moves into it (a freeze takes its last / first moment)
  if (which != null) { const c = C.findClip(editor.project, id)?.clip; if (c) playerRef.current?.seek(which === "last" ? c.start + Math.max(0, c.dur - 0.05) : c.start + 0.02); }
  f(); } }; if (all) ON_ALL.add(g); return g; };
export function understand(text: string, t: T): Card[] { return understandAll(text, t).cards; }
// (v305) the steps the device couldn't read are kept, so the agents ask the text AI about those — and say which stayed unread —
// instead of dropping them without a word ("add all the clips, make each 2 seconds" used to vanish from the plan)
export function understandAll(text: string, t: T): { cards: Card[]; missed: string[] } {
  const out: Card[] = [], seen = new Set<string>(), missed: string[] = [];
  const parts = steps285(text);
  for (const part of parts.length ? parts : [text]) { const got = understandOne(part, t); if (!got.length) missed.push(part); for (const c of got) if (!seen.has(c.title)) { seen.add(c.title); out.push(c); } }
  return { cards: out, missed };
}
// (v305) "2 seconds" / "ثانيتين" / "ثلاث ثوان" → seconds
const AR_N: [RegExp, number][] = [[/ثانيتين|ثانيتان/, 2], [/نصف ثانية/, 0.5], [/ثلاث|ثلاثة/, 3], [/أربع|اربع/, 4], [/خمس/, 5], [/ست |ستة|ست ثوان/, 6], [/سبع/, 7], [/ثمان/, 8], [/تسع/, 9], [/عشر/, 10], [/ثانية واحدة|ثانية$/, 1]];
export function secondsIn(s0: string): number | null {
  const s = s0.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
  // (v312) "and a half" / «ونصف» adds half a second; "half a second" / «ربع ثانية» are their own
  const half = /(?:and a half|ونصف|و نصف)/i.test(s) ? 0.5 : 0;
  if (/\bhalf a second\b|نصف ثانية/i.test(s) && !half) return 0.5;
  if (/quarter of a second|ربع ثانية/i.test(s)) return 0.25;
  const m = /(\d+(?:[.,]\d+)?)\s*(?:s\b|sec|second|ث|ثانية|ثوان|ثواني)/i.exec(s); if (m) return +m[1].replace(",", ".") + half;
  const w = /\b(one|two|three|four|five|six|seven|eight|nine|ten)\b(?:\s+and a half)?\s+seconds?/i.exec(s); if (w) return ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"].indexOf(w[1].toLowerCase()) + 1 + half;
  for (const [re, n] of AR_N) if (re.test(s)) return n + half;
  if (half && /ثانية|second/i.test(s)) return 1.5;   // «ثانية ونصف», "a second and a half"
  return null;
}
const mainTrack = (p = editor.project) => p.tracks.filter((tr) => tr.kind === "video").slice(-1)[0];
const onTimeline = (p = editor.project) => new Set(p.tracks.flatMap((tr) => tr.clips).map((c) => (c.type === "media" ? c.asset : "")));
/** (v305) the library's pictures and videos that aren't on the timeline yet, in the order they were added, at the main track's end */
export function addLibraryClips(): number {
  const used = onTimeline(); const list = Object.values(editor.project.assets).filter((a) => (a.kind === "video" || a.kind === "image") && !used.has(a.id)).sort((a, b) => a.createdAt - b.createdAt);
  if (!list.length) return 0;
  A.run("add the clips", (p) => { let at = C.mainTrackEnd(p, "video"); const tr = mainTrack(p); for (const a of list) { const c = C.addAssetClip(p, p.assets[a.id], at, tr?.id || null); at = c.start + c.dur; } });
  editor.select([]); return list.length;
}
/** (v305) every clip on the main track lasts `sec` (or less, when its video is shorter), one after another from where the first starts */
export function eachClip(sec: number) {
  A.run("each clip " + sec + " s", (p) => { const tr = mainTrack(p); if (!tr) return; const list = tr.clips.slice().sort((a, b) => a.start - b.start); let at = list[0]?.start ?? 0;
    for (const c of list) { let d = sec; if (c.type === "media") { const a = p.assets[c.asset]; if (a && a.kind !== "image" && a.duration) d = Math.min(sec, Math.max(0.2, (a.duration - c.in) / (c.speed || 1))); }
      c.start = Math.round(at * 1000) / 1000; c.dur = d; at += d; } });
}
/** (v306) a whoosh (the library's own, else nooi's) on every cut of the main track, peaking on the cut */
export async function cutSounds(id = "whoosh"): Promise<number> {
  const p0 = editor.project, tr0 = mainTrack(p0); if (!tr0) return 0;
  const cuts = tr0.clips.map((c) => c.start).filter((t) => t > 0.05).sort((a, b) => a - b); if (!cuts.length) return 0;
  // (v314) another of nooi's sounds by name on every cut ("a ding on every cut"); the whoosh may come from the library
  const fxName = SFX.find((x) => x.id === id)?.en || id;
  let a = id === "whoosh" ? Object.values(p0.assets).find((x) => x.kind === "audio" && /whoosh|swoosh|woosh|ووش|سووش|حفيف/i.test(x.name))
    : Object.values(p0.assets).find((x) => x.kind === "audio" && x.name.toLowerCase().startsWith(fxName.toLowerCase()) && (x.duration || 9) < 4);
  if (!a) { const f = await sfxFile(id); if (!f) return 0; const r = await importFiles([f]); a = r.assets[0]; if (!a) return 0; }
  const as = a;
  A.run(id === "whoosh" ? "whoosh on the cuts" : "sound on the cuts", (p) => { if (!p.assets[as.id]) p.assets[as.id] = as; const tr = C.addTrack(p, "audio"); const len = Math.min(as.duration || 0.9, 1.2), lead = id === "whoosh" || id === "swoosh" || id === "riser" ? Math.min(0.3, len / 2) : 0;   // (v314) a ding lands on the cut, a whoosh leads into it
    cuts.forEach((t, i) => { const at = Math.max(0, t - lead), next = (cuts[i + 1] ?? Infinity) - lead; const c = C.addAssetClip(p, p.assets[as.id], at, tr.id) as MediaClip; c.dur = Math.max(0.15, Math.min(len, next - at)); c.fadeOut = Math.min(0.2, c.dur / 3); }); });
  editor.select([]); return cuts.length;
}
/** (v305) the library's music under the video: from 0, ending with the pictures with a fade out (the playhead when there are none) */
export function placeMusic(): boolean {
  const used = onTimeline(); const a = Object.values(editor.project.assets).filter((x) => x.kind === "audio" && !used.has(x.id)).sort((x, y) => (y.duration || 0) - (x.duration || 0))[0];
  if (!a) return false;
  const vis = Math.max(0, ...editor.project.tracks.filter((tr) => tr.kind === "video").flatMap((tr) => tr.clips).map((c) => c.start + c.dur));
  const c = A.addAsset(a, vis > 0 ? 0 : A.now()); if (!c) return false;
  if (vis > 0) A.run("music", (q) => { const m = C.findClip(q, c.id)?.clip; if (m && m.type === "media" && m.start + m.dur > vis + 0.05) { m.dur = Math.max(0.5, vis - m.start); m.fadeOut = Math.max(m.fadeOut || 0, Math.min(2, m.dur / 4)); } });
  return true;
}
/** (v308) quoted words in a step («A»، "B") */
export const quotesIn = (s: string) => [...s.matchAll(/["“«]([^"”»]+)["”»]/g)].map((m) => m[1].trim()).filter(Boolean);
const TEXT_KW308 = /\b(?:title|titles|text|caption|write|label|labels|steps?|number|numbered)\b|عنوان|عناوين|(?<![\u0600-\u06FF])نص(?![\u0600-\u06FF])|نصاً|اكتب|كلمة|كلمات|تسمية|خطوة|خطوات|رقّم|رقم/i;
// (v314) a closing card: "end with «Follow for more»", «اختم بـ "تابعني"»
const END314 = /\b(?:end|ends|ending|finish|close|outro)\s+(?:it\s+)?(?:with|on)\b|\bat the end\b|\bend card\b|\boutro\b|اختم|اختتم|في النهاية|بالنهاية|في الختام|بطاقة النهاية|نهاية الفيديو/i;
/** (v314) the words over the last moments of the video (centred, big) */
export function endText314(text: string): string | null {
  const p0 = editor.project, clips = (mainTrack(p0)?.clips || []).filter((c) => isPic(c)); if (!clips.length) { A.addText("title", text); return null; }
  const last = clips.reduce((x, y) => (y.start + y.dur > x.start + x.dur ? y : x)), end = last.start + last.dur, a = Math.max(last.start, end - Math.min(2.5, Math.max(1, last.dur)));
  const T = C.TEXT_TEMPLATES.find((x) => x.id === "title") || C.TEXT_TEMPLATES[0]; let id: string | null = null;
  A.run("end card", (p) => { const c = C.textClip(text, a, { dur: end - a, style: C.textStyle0({ ...(T.style as Partial<C.TextStyle>), size: 0.09 }), animIn: { type: T.animIn, dur: 0.4 }, animOut: { type: "fade", dur: 0.3 }, template: T.id });
    // a text already in the middle then (a step's title) → the card sits below it, never on top of it
    const busy = p.tracks.some((tr) => tr.kind === "text" && tr.clips.some((x) => x.type === "text" && !(x as C.TextClip & { motion?: unknown }).motion && x.start < end - 0.01 && x.start + x.dur > a + 0.01 && Math.abs(x.transform.y) < 0.15));
    c.transform.y = busy ? 0.22 : 0; id = C.addClip(p, c, freeTextTrack(p, a, end).id).id; });
  editor.select([]); return id;
}
/** (v314) the video progress bar (the Timers' motion graphic) for the whole video, a mark at every cut */
export function progressBar314(top: boolean): boolean {
  const p0 = editor.project, clips = (mainTrack(p0)?.clips || []).filter((c) => isPic(c)); if (!clips.length) return false;
  const a = Math.min(...clips.map((c) => c.start)), b = Math.max(...clips.map((c) => c.start + c.dur)), len = b - a; if (len < 0.5) return false;
  const marks = clips.map((c) => c.start).filter((x) => x > a + 0.05).map((x) => Math.round(((x - a) / len) * 1000) / 10).join(", ");
  const c = A.addMotion("tm-bar", a); if (!c) return false;
  A.run("progress bar", (p) => { const m = C.findClip(p, c.id)?.clip as (C.TextClip & { motion?: { props: Record<string, unknown> } }) | undefined; if (!m) return; m.dur = len; if (m.motion) { m.motion.props.marks = marks; m.motion.props.top = top; } });
  editor.select([]); ui.set({ inspector: "clip" }); return true;
}
/** a text track free from `a` to `b` (a new one under the others when none is) */
function freeTextTrack(p: C.Project, a: number, b: number) {
  const ok = (tr: C.Track) => tr.kind === "text" && !tr.locked && !tr.clips.some((c) => c.start < b - 0.01 && c.start + c.dur > a + 0.01);
  return p.tracks.find(ok) || C.addTrack(p, "text");
}
/** (v308) one text per picture clip of the main track, in order, lasting as long as its clip — "a title on each clip: «A», «B», «C»";
 *  one text and several clips → the same text on every clip */
export function textsOnClips(texts: string[], tpl = "title", o: { y?: number; size?: number; label?: string } = {}): number {
  const p0 = editor.project, tr0 = mainTrack(p0); const clips = (tr0?.clips || []).filter((c) => isPic(c)).sort((a, b) => a.start - b.start);
  const list = texts.length === 1 && clips.length > 1 ? clips.map(() => texts[0]) : texts; if (!list.length) return 0;
  const T = C.TEXT_TEMPLATES.find((x) => x.id === tpl) || C.TEXT_TEMPLATES[0]; const now = A.now();
  const spans: [number, number][] = list.map((_x, i) => clips[i] ? [clips[i].start, clips[i].dur] : [now + i * 2, 2]);
  const ids: string[] = [];
  A.run(o.label || "titles on the clips", (p) => {
    const st = { ...(T.style as Partial<C.TextStyle>), ...(o.size ? { size: o.size } : {}) };
    const first = freeTextTrack(p, Math.min(...spans.map((x) => x[0])), Math.max(...spans.map((x) => x[0] + x[1])));
    list.forEach((txt, i) => { const [at, d] = spans[i];
      const c = C.textClip(txt, at, { dur: d, style: C.textStyle0(st), animIn: { type: T.animIn, dur: 0.35 }, animOut: { type: T.animOut, dur: 0.25 }, template: T.id });
      if (o.y) c.transform.y = o.y;
      const tr = first.clips.some((x) => x.start < at + d - 0.01 && x.start + x.dur > at + 0.01) ? freeTextTrack(p, at, at + d) : first;
      ids.push(C.addClip(p, c, tr.id).id); }); });
  editor.select([]); return ids.length;
}
/** (v308) "countdown 3 2 1" / "عد تنازلي": big numbers at the top, one per clip (n, n-1 … 1) */
export function countdown(n: number): number {
  const k = Math.max(1, Math.min(10, Math.round(n)));
  return textsOnClips(Array.from({ length: k }, (_x, i) => String(k - i)), "headline", { y: -0.3, size: 0.22, label: "countdown" });
}
// the catalogue by name — any effect, colour look, transition or motion the editor has, in English or Arabic

// (v310) a velocity edit: speed ramps by name, a shake or a punch on every beat, the bass of the music, cuts on the beat
const RAMP_W310: [string, string[]][] = [["bullet", ["bullet time", "velocity", "وقت الرصاصة", "فيلوسيتي", "فلوسيتي"]], ["hero", ["hero", "البطل"]], ["jump", ["jump ramp", "قفزة"]],
  ["flashIn", ["flash in", "دخول سريع"]], ["flashOut", ["flash out", "خروج سريع"]], ["smooth", ["smooth rise", "تسارع ناعم"]], ["slowEnd", ["slow finish", "نهاية بطيئة"]], ["montage", ["montage ramp", "منحنى مونتاج"]]];
export const isRamp310 = (s: string) => has(s, "speed ramp", "ramp", "velocity", "bullet time", "رامب", "تدرج السرعة", "تدرّج السرعة", "منحنى السرعة", "منحنى سرعة", "فيلوسيتي", "فلوسيتي", "وقت الرصاصة");
export function rampOf310(s: string): C.Ramp { const id = RAMP_W310.find(([, w]) => has(s, ...w))?.[0] || "bullet"; return C.RAMPS.find((r) => r.id === id) || C.RAMPS[0]; }
/** ramp the picture clips (videos only — a picture has no time to ramp); returns how many were ramped */
export function rampClips310(all: boolean, r: C.Ramp): number {
  const ids = picTargets307(all); let n = 0;
  A.run("speed ramp: " + r.en, (p) => { for (const id of ids) { const f = C.findClip(p, id); if (!f || f.clip.type !== "media") continue;
    if (C.speedRamp(p, id, r.curve, { smooth: C.rampParts(f.clip as MediaClip, r.curve) })) n++; } });
  return n;
}
const musicClip310 = (p = editor.project) => p.tracks.filter((tr) => tr.kind === "audio").flatMap((tr) => tr.clips)
  .filter((c) => c.type === "media" && p.assets[(c as MediaClip).asset]?.kind === "audio").sort((a, b) => b.dur - a.dur)[0] as MediaClip | undefined;
/** the beats on the ruler, else found in the music under the video (and put on the ruler) */
export async function beats310(): Promise<number[]> {
  const p = editor.project; if (p.beats && p.beats.length >= 2) return p.beats.slice();
  const m = musicClip310(); if (!m) return []; const a = p.assets[m.asset], f = await fileOf(a), ab = f && (await decodeSound(f)); if (!ab) return [];
  const tb = C.beatTrack(monoOf(ab), ab.sampleRate); const out = tb.beats.map((b) => Math.round((m.start + (b - m.in) / m.speed) * 1000) / 1000).filter((x) => x >= m.start - 1e-3 && x <= C.clipEnd(m) + 1e-3);
  if (out.length >= 2) A.run("beats", (q) => { q.beats = out; }); return out;
}
/** a shake (the picture jolts sideways) or a punch (it jumps bigger and settles) on every beat inside the main track's pictures,
 *  laid over any move the clip already has (its value is read at each beat, the keys around the beat replaced) */
export async function onBeats310(kind: "shake" | "punch"): Promise<number> {
  const bs = await beats310(); if (bs.length < 2) return 0; const tr = mainTrack(); if (!tr) return 0; let n = 0;
  A.run(kind === "shake" ? "shake on the beat" : "punch on the beat", (p) => {
    const tk = p.tracks.find((x) => x.id === tr.id); if (!tk) return;
    for (const c of tk.clips) { if (!isPic(c)) continue; const end = C.clipEnd(c); const loc = bs.filter((b) => b >= c.start + 0.03 && b <= end - 0.12).map((b) => Math.round((b - c.start) * 1000) / 1000); if (!loc.length) continue;
      const prop = kind === "shake" ? "x" : "scale", W = kind === "shake" ? 0.18 : 0.24, old = c.keyframes[prop] || [];
      const keep = old.filter((k) => !loc.some((b) => k.t >= b - 0.01 && k.t <= b + W + 0.01)); const add: C.Keyframe[] = [];
      for (const b of loc) { const v0 = C.propAt(c, prop, b), v1 = C.propAt(c, prop, Math.min(c.dur, b + W));
        if (kind === "shake") add.push({ t: b, v: v0, ease: "linear" }, { t: b + 0.04, v: v0 + 0.022, ease: "linear" }, { t: b + 0.08, v: v0 - 0.018, ease: "linear" }, { t: b + 0.12, v: v0 + 0.01, ease: "linear" }, { t: b + W, v: v1, ease: "linear" });
        else add.push({ t: b, v: v0, ease: "easeOut" }, { t: b + 0.06, v: v0 * 1.12, ease: "easeOut" }, { t: b + W, v: v1, ease: "easeInOut" });
        n++; }
      c.keyframes[prop] = [...keep, ...add].map((k) => ({ ...k, t: Math.round(Math.min(c.dur, k.t) * 1000) / 1000 })).sort((a, b) => a.t - b.t);
    }
  });
  return n;
}
/** the music's low end raised (+6 dB) — or `db` */
export function bass310(db = 6): number {
  const all = editor.project.tracks.filter((tr) => tr.kind === "audio").flatMap((tr) => tr.clips).filter((c) => c.type === "media" && editor.project.assets[(c as MediaClip).asset]?.kind === "audio");
  // (v311) the music, not the whooshes: the sounds of 3 s and more (else the longest)
  const beds = all.filter((c) => c.dur >= 3); const ids = (beds.length ? beds : all.sort((a, b) => b.dur - a.dur).slice(0, 1)).map((c) => c.id);
  if (!ids.length) return 0;
  A.run("bass boost", (p) => { for (const id of ids) { const g = C.findClip(p, id); if (!g || g.clip.type !== "media") continue; const m = g.clip as MediaClip;
    const x = m.afx ? { ...m.afx, eq: [...m.afx.eq] as [number, number, number] } : { eq: [0, 0, 0] as [number, number, number], voice: "none", comp: false }; x.eq[0] = db; m.afx = x; } });
  return ids.length;
}
// (v313) a meme / POV short: top and bottom texts for the whole video, an outline look, a sound by name at the end
export const which313 = (s: string): "first" | "last" | null => /\b(?:the )?last (?:clip|shot|photo|picture|video)\b|آخر (?:مقطع|لقطة|صورة)|(?:المقطع|اللقطة|الصورة) الأخير/i.test(s) ? "last" : /\b(?:the )?first (?:clip|shot|photo|picture|video)\b|أول (?:مقطع|لقطة|صورة)|(?:المقطع|اللقطة|الصورة) الأول/i.test(s) ? "first" : null;
/** (v317) "the second / third … clip", «المقطع الثاني» → its index (0-based) */
export const nth317 = (s: string): number | null => { const N = "(?:clip|shot|photo|picture|video)", A = "(?:المقطع|اللقطة|الصورة|الفيديو)";
  const W: [string, string, number][] = [["second|2nd", "الثاني|الثانية", 1], ["third|3rd", "الثالث|الثالثة", 2], ["fourth|4th", "الرابع|الرابعة", 3], ["fifth|5th", "الخامس|الخامسة", 4]];
  for (const [e, a, i] of W) if (new RegExp("\\b(?:" + e + ")\\s+" + N + "\\b", "i").test(s) || new RegExp(A + "\\s+(?:" + a + ")(?![\\u0600-\\u06FF])").test(s)) return i; return null; };
const whichAny317 = (s: string) => which313(s) ?? nth317(s);
const TOP313 = /\b(?:top|upper|above)\b|فوق|أعلى|اعلى/i, BOT313 = /\b(?:bottom|lower|below|under)\b|تحت|أسفل|اسفل/i;
/** where a quoted text goes: the last top/bottom word before it (since the quote before) */
export function placeOf313(text: string, q: string): "top" | "bottom" | null {
  const i = text.indexOf(q); if (i < 0) return null; const before = text.slice(0, Math.max(0, i - 1));
  const cut = Math.max(before.lastIndexOf("»"), before.lastIndexOf("”"), before.lastIndexOf('"')); const seg = before.slice(cut >= 0 ? cut + 1 : 0);
  let top = -1, bot = -1; for (const m of seg.matchAll(new RegExp(TOP313.source, "gi"))) top = m.index ?? top; for (const m of seg.matchAll(new RegExp(BOT313.source, "gi"))) bot = m.index ?? bot;
  return top < 0 && bot < 0 ? null : top > bot ? "top" : "bottom";
}
/** one text from the first picture's start to the last picture's end (the whole video), top or bottom */
export function textSpan313(text: string, y: number, tpl = "outline"): string | null {
  const p0 = editor.project, tr0 = mainTrack(p0), clips = (tr0?.clips || []).filter((c) => isPic(c)); const now = A.now();
  const a = clips.length ? Math.min(...clips.map((c) => c.start)) : now, b = clips.length ? Math.max(...clips.map((c) => c.start + c.dur)) : now + 4;
  const T = C.TEXT_TEMPLATES.find((x) => x.id === tpl) || C.TEXT_TEMPLATES[0]; let id: string | null = null;
  A.run("text for the whole video", (p) => { const c = C.textClip(text, a, { dur: Math.max(0.5, b - a), style: C.textStyle0({ ...(T.style as Partial<C.TextStyle>), size: 0.075 }), animIn: { type: "fade", dur: 0.25 }, animOut: { type: "fade", dur: 0.2 }, template: T.id });
    c.transform.y = y; id = C.addClip(p, c, freeTextTrack(p, a, b).id).id; });
  editor.select([]); return id;
}
const OUTLINE313 = /outline|stroke|black border|black edge|meme|impact|حدود|إطار أسود|اطار اسود|حواف|ميم/i;
/** the texts on the timeline (not motion graphics) get a black outline — and white letters when asked */
export function styleTexts313(s: string): number {
  let n = 0; const white = /white|أبيض|ابيض/i.test(s);
  A.run("text outline", (p) => { for (const tr of p.tracks) for (const c of tr.clips) { if (c.type !== "text") continue; const tc = c as C.TextClip & { motion?: unknown }; if (tc.motion) continue;
    const st = tc.style as C.TextStyle & { stroke?: { color: string; width: number } | null }; st.stroke = { color: "#000000", width: 0.006 }; if (white) st.color = "#ffffff"; n++; } });
  return n;
}
// sound effects by their names (nooi's own, made on the device)
const SFXW313: [string, string[]][] = [["laugh", ["laugh", "laughing", "haha", "ضحك", "ضحكة", "قهقهة"]], ["applause", ["applause", "clapping", "clap", "تصفيق"]], ["impact", ["impact", "boom", "vine boom", "bass drop", "ارتطام", "بوم"]],
  ["swoosh", ["swoosh", "سووش"]], ["pop", ["pop", "فرقعة"]], ["ding", ["ding", "bell", "رنين", "جرس"]], ["click", ["click", "نقرة"]],
  ["riser", ["riser", "تصاعد"]], ["glitch", ["glitch", "تشويش"]], ["beep", ["beep", "censor", "bleep", "صفارة"]], ["shutter", ["shutter", "camera click", "camera sound", "غالق", "صوت كاميرا", "صوت الكاميرا", "صوت التصوير", "تصوير كاميرا"]],
  ["typing", ["typing", "keyboard", "كيبورد", "صوت كتابة", "صوت الكتابة", "صوت الكيبورد", "طباعة"]], ["scratch", ["record scratch", "scratch", "vinyl scratch", "خدش أسطوانة", "خدش", "سكراتش"]], ["rewind", ["rewind", "tape rewind", "ترجيع", "إرجاع الشريط", "ريوايند"]], ["coin", ["coin", "cash", "عملة"]], ["success", ["success", "win", "نجاح", "فوز"]], ["error", ["error", "fail", "خطأ", "فشل"]], ["heartbeat", ["heartbeat", "heart beat", "نبض القلب", "دقات القلب"]]];
export const sfxOf313 = (s: string) => SFXW313.find(([, w]) => w.some((x) => /^[a-z ]+$/i.test(x) ? new RegExp("\\b" + x + "\\b", "i").test(s) : s.includes(x)))?.[0] || null;
const SOUNDW313 = /\b(?:sound|sfx|sound effect)\b|صوت|مؤثر صوتي/i;
/** (v316) the Social motion graphics asked for by name — a subscribe button, a follow card, a like burst… — at the end, the start
 *  or the playhead; a quoted word fills the graphic's own text. Returns where it starts. */
const SOC316: [string, RegExp, string | null][] = [["so-chat", /\bchat (?:messages?|bubbles?)\b|\btext messages?\b|\bdms?\b|رسائل دردشة|رسائل|محادثة|دردشة/i, "m"], ["so-subscribe", /\bsubscribe\b|اشتراك|اشترك/i, "label"], ["so-follow", /\bfollow (?:card|button|me)\b|بطاقة متابعة|زر (?:ال)?متابعة|تابعني/i, "name"],
  ["so-like", /\blike (?:burst|button|animation)\b|\blikes\b|زر (?:ال)?إعجاب|زر (?:ال)?اعجاب|لايك/i, null], ["so-comment", /\bcomment (?:bubble|box)\b|فقاعة تعليق|تعليق/i, "text"],
  ["so-swipe", /\bswipe up\b|اسحب للأعلى|اسحب للاعلى/i, "label"], ["so-notify", /\bnotification\b|إشعار|اشعار/i, "title"],
  ["so-live", /\blive (?:badge|sign|tag)\b|شارة (?:بث )?مباشر|بث مباشر/i, "label"], ["so-handle", /\b(?:my )?handle\b|\busername\b|اسم الحساب|حسابي|يوزر/i, "handle"],
  ["so-rating", /\bstar rating\b|\bstars? review\b|تقييم بالنجوم|نجوم التقييم/i, "label"], ["so-poll", /\bpoll\b|تصويت|استفتاء/i, "q"]];
export function social316(tpl: string, props: Record<string, unknown>, where: "end" | "start" | "here"): number | null {
  const T = templateOf(tpl); if (!T) return null; const p = editor.project;
  const vis = Math.max(0, ...p.tracks.filter((tr) => tr.kind === "video").flatMap((tr) => tr.clips).map((c) => c.start + c.dur));
  const d = vis > 0 ? Math.min(T.dur, vis) : T.dur, at = where === "start" ? 0 : where === "end" && vis > 0 ? Math.max(0, vis - d) : A.now();
  const m = A.addMotion(tpl, at); if (!m) return null;
  A.run("social", (q) => { const b = C.findClip(q, m.id)?.clip as (C.TextClip & { motion?: { props: Record<string, unknown> } }) | undefined; if (!b) return; b.dur = d; if (b.motion) Object.assign(b.motion.props, props); });
  editor.select([]); return at;
}
/** (v317) one text over one clip (the first, the last, the second…), lasting that clip */
export function textOnClip317(text: string, which: "first" | "last" | number): string | null {
  const clips = (mainTrack(editor.project)?.clips || []).filter((c) => isPic(c)).sort((a, b) => a.start - b.start); if (!clips.length) { A.addText("title", text); return null; }
  const c0 = typeof which === "number" ? clips[Math.min(which, clips.length - 1)] : which === "last" ? clips[clips.length - 1] : clips[0];
  const T = C.TEXT_TEMPLATES.find((x) => x.id === "title") || C.TEXT_TEMPLATES[0]; let id: string | null = null;
  A.run("text on a clip", (p) => { const c = C.textClip(text, c0.start, { dur: c0.dur, style: C.textStyle0(T.style as Partial<C.TextStyle>), animIn: { type: T.animIn, dur: 0.35 }, animOut: { type: T.animOut, dur: 0.25 }, template: T.id }); id = C.addClip(p, c, freeTextTrack(p, c0.start, c0.start + c0.dur).id).id; });
  editor.select([]); return id;
}
/** (v317) a motion graphic over one clip (its whole length), the whole video, the start, the end or the playhead; props fill it */
export type Place317 = "start" | "end" | "here" | "video" | "first" | "last" | number;
export function motionAt317(tpl: string, props: Record<string, unknown>, where: Place317, y?: number): number | null {
  const T = templateOf(tpl); if (!T) return null; const p = editor.project, clips = (mainTrack(p)?.clips || []).filter((c) => isPic(c)).sort((a, b) => a.start - b.start);
  const vis = Math.max(0, ...p.tracks.filter((tr) => tr.kind === "video").flatMap((tr) => tr.clips).map((c) => c.start + c.dur));
  let at = A.now(), d = T.dur;
  const clip = typeof where === "number" ? clips[Math.min(where, clips.length - 1)] : where === "first" ? clips[0] : where === "last" ? clips[clips.length - 1] : null;
  if (clip) { at = clip.start; d = clip.dur; } else if (where === "video") { at = clips.length ? clips[0].start : 0; d = vis > at ? vis - at : T.dur; }
  else if (where === "start") { at = 0; d = vis > 0 ? Math.min(T.dur, vis) : T.dur; } else if (where === "end" && vis > 0) { d = Math.min(T.dur, vis); at = Math.max(0, vis - d); }
  const m = A.addMotion(tpl, at); if (!m) return null;
  A.run("graphic", (q) => { const b = C.findClip(q, m.id)?.clip as (C.TextClip & { motion?: { props: Record<string, unknown> } }) | undefined; if (!b) return; b.dur = Math.max(0.5, d); if (y != null) b.transform.y = y; if (b.motion) Object.assign(b.motion.props, props); });
  editor.select([]); return at;
}
const MON317 = [["january", "jan", "يناير"], ["february", "feb", "فبراير"], ["march", "mar", "مارس"], ["april", "apr", "أبريل"], ["may", "may", "مايو"], ["june", "jun", "يونيو"], ["july", "jul", "يوليو"], ["august", "aug", "أغسطس"], ["september", "sep", "سبتمبر"], ["october", "oct", "أكتوبر"], ["november", "nov", "نوفمبر"], ["december", "dec", "ديسمبر"]];
/** (v317) "12.12.2026", "12/12/2026", "December 12, 2026", «12 ديسمبر 2026» → the date stamp's day, month and year */
export function date317(q: string, lang: string): Record<string, unknown> | null {
  const x = q.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).toLowerCase(); const mi = MON317.findIndex((m) => m.some((w) => x.includes(w)));
  const nums = (x.match(/\d+/g) || []).map(Number); let day = 0, mon = mi, year = 0;
  if (mi >= 0) { day = nums.find((n) => n >= 1 && n <= 31) ?? 1; year = nums.find((n) => n > 1900) ?? new Date().getFullYear(); }
  else if (nums.length >= 3) { if (nums[0] > 1900) { year = nums[0]; mon = nums[1] - 1; day = nums[2]; } else { day = nums[0]; mon = nums[1] - 1; year = nums[2] < 100 ? 2000 + nums[2] : nums[2]; } }
  if (mon < 0 || mon > 11 || !day) return null; const M = MON317[mon]; return { day, month: lang === "ar" ? M[2] : M[0].toUpperCase(), year };
}
/** (v317) a clip as a picture-in-picture in a corner over the rest (a reaction video): it leaves the main track for its own track above */
export function pip317(which: "first" | "last" | number | null, corner: { top: boolean; left: boolean }): boolean {
  const p0 = editor.project, clips = (mainTrack(p0)?.clips || []).filter((c) => isPic(c)).sort((a, b) => a.start - b.start); if (clips.length < 2) return false;
  const c0 = typeof which === "number" ? clips[Math.min(which, clips.length - 1)] : which === "first" ? clips[0] : clips[clips.length - 1] === clips[0] ? clips[1] : which === "last" ? clips[clips.length - 1] : clips[1];
  A.run("picture in picture", (p) => { const f = C.findClip(p, c0.id); if (!f) return; const copy = JSON.parse(JSON.stringify(f.clip)) as MediaClip; C.deleteClips(p, [c0.id], true);
    const sp = (mainTrack(p)?.clips || []).filter((c) => c.type === "media").sort((a, b) => a.start - b.start); const start = sp.length ? sp[0].start : 0;
    const tr = C.addTrack(p, "video"); copy.start = start; copy.transform = { ...copy.transform, scale: 0.36, x: corner.left ? -0.29 : 0.29, y: corner.top ? -0.3 : 0.3 }; delete (copy as { keyframes?: unknown }).keyframes; (copy as MediaClip).keyframes = {} as MediaClip["keyframes"];
    C.addClip(p, copy, tr.id); });
  editor.select([]); return true;
}
/** (v317) a seamless loop: the start of the first clip again at the end, dissolving in, so the last frame meets the first */
const LOOP317 = new Set<string>();
export function loop317(): boolean {
  const p0 = editor.project, clips = (mainTrack(p0)?.clips || []).filter((c) => isPic(c)).sort((a, b) => a.start - b.start); if (!clips.length) return false;
  const first = clips[0] as MediaClip, last = clips[clips.length - 1], tail = Math.min(0.8, Math.max(0.3, first.dur / 3)); let id = "";
  A.run("seamless loop", (p) => { const tr = mainTrack(p); if (!tr) return; const copy = JSON.parse(JSON.stringify(C.findClip(p, first.id)!.clip)) as MediaClip; copy.id = C.uid("c");
    copy.start = last.start + last.dur; copy.dur = tail; copy.keyframes = {} as MediaClip["keyframes"]; copy.fadeOut = 0; C.addClip(p, copy, tr.id); id = copy.id; });
  if (id) { LOOP317.add(id); editor.select([last.id]); A.applyTransition("fade"); editor.select([]); }
  return !!id;
}
/** (v317) karaoke captions: each caption's words come in one by one, lit */
export function karaoke317(): number {
  let n = 0; A.run("karaoke captions", (p) => { for (const tr of p.tracks) for (const c of tr.clips) { if (c.type !== "text") continue; const tc = c as C.TextClip & { template?: string; motion?: unknown };
    if (tc.motion || (tc.template !== "caption" && !/caption|subtitle|ترجم/i.test(tr.name || ""))) continue; tc.animIn = { type: "wordByWord", dur: Math.max(0.2, c.dur * 0.85) } as C.TextClip["animIn"]; (tc.style as C.TextStyle).color = "#FFE14D"; n++; } });
  return n;
}
/** (v315) a sound effect at a given second */
export async function sfxAt313At(id: string, at: number): Promise<boolean> {
  const fx = SFX.find((x) => x.id === id); if (!fx) return false; const f = await sfxFile(id); if (!f) return false;
  await A.addMade(f, { kind: "sound", dur: fx.sec, at: Math.max(0, at) }); return true;
}
/** a sound effect at the end, the start or the playhead */
export async function sfxAt313(id: string, where: "end" | "start" | "here"): Promise<boolean> {
  const fx = SFX.find((x) => x.id === id); if (!fx) return false; const f = await sfxFile(id); if (!f) return false;
  const p = editor.project, vis = Math.max(0, ...p.tracks.filter((tr) => tr.kind === "video").flatMap((tr) => tr.clips).map((c) => c.start + c.dur));
  let at = where === "start" ? 0 : where === "end" && vis > 0 ? Math.max(0, vis - fx.sec) : A.now();
  // (v317) a rewind lands where the backwards clip starts, a record scratch where the frame freezes
  if (where === "here") { const mc = (mainTrack(p)?.clips || []) as MediaClip[]; const k = id === "rewind" ? mc.find((c) => c.reverse) : id === "scratch" ? mc.find((c) => c.freeze != null) : null; if (k) at = Math.max(0, k.start - (id === "scratch" ? 0.05 : 0)); }
  await A.addMade(f, { kind: "sound", dur: fx.sec, at }); return true;
}
/** (v315) a product ad's badges — the Badges' motion graphics (sale burst, price tag, spinning "new") on the clips:
 *  the first / last clip, every clip ("each product") or the clip under the playhead; each lasts its clip. Returns the badges' starts. */
export function badges315(tpl: string, props: Record<string, unknown>, which: "first" | "last" | "all" | "here"): number[] {
  const clips = (mainTrack(editor.project)?.clips || []).filter((c) => isPic(c)).sort((a, b) => a.start - b.start); const now = A.now();
  const targets = !clips.length ? [] : which === "all" ? clips : which === "last" ? [clips[clips.length - 1]] : which === "first" ? [clips[0]] : [clips.find((c) => now >= c.start && now < c.start + c.dur) || clips[0]];
  const starts: number[] = [];
  for (const c of targets) { const m = A.addMotion(tpl, c.start); if (!m) continue; starts.push(c.start);
    A.run("badge", (p) => { const b = C.findClip(p, m.id)?.clip as (C.TextClip & { motion?: { props: Record<string, unknown> } }) | undefined; if (!b) return; b.dur = Math.max(0.6, c.dur); if (!b.motion) return; Object.assign(b.motion.props, props);
      // two badges on the same moment never sit on each other: this one moves to the lower part of the frame
      const P = b.motion.props as Record<string, number>, near = p.tracks.some((tr) => tr.clips.some((o) => o.id !== b.id && o.type === "text" && /^bd-/.test((o as C.TextClip & { motion?: { tpl: string } }).motion?.tpl || "") && o.start < b.start + b.dur - 0.01 && o.start + o.dur > b.start + 0.01
        && Math.abs(Number(((o as C.TextClip & { motion?: { props: Record<string, unknown> } }).motion?.props || {}).ty ?? 30) - Number(P.ty ?? 30)) < 25));
      if (near) P.ty = 68; }); }
  if (!clips.length) { const m = A.addMotion(tpl, now); if (m) { A.run("badge", (p) => { const b = C.findClip(p, m.id)?.clip as (C.TextClip & { motion?: { props: Record<string, unknown> } }) | undefined; if (b?.motion) Object.assign(b.motion.props, props); }); starts.push(now); } }
  editor.select([]); ui.set({ inspector: "clip" }); return starts;
}
/** (v315) "50% OFF" → {big:"50%", small:"OFF"}; «خصم 50%» → {big:"50%", small:"خصم"} */
export function saleParts315(q: string): { big: string; small: string } {
  const m = /([-−]?\s*[\d٠-٩]+(?:[.,][\d٠-٩]+)?\s*[%٪])/.exec(q); if (!m) return { big: q.slice(0, 8), small: "" };
  return { big: m[1].replace(/\s+/g, ""), small: q.replace(m[1], "").replace(/\s+/g, " ").trim().slice(0, 14) };
}
// (v312) the everyday words for the common transitions (the catalogue's names are longer: «تلاشي متداخل», "Cross dissolve")
const TR_SYN312: [string, string[]][] = [["zoomIn", ["zoom transition", "zoom cut", "zoom-in transition", "انتقال تقريب", "انتقال زووم", "انتقال بالتقريب", "انتقال بالزووم"]], ["black", ["dip to black", "fade to black", "through black", "بالأسود", "للأسود", "عبر الأسود"]], ["white", ["dip to white", "fade to white", "بالأبيض", "للأبيض"]],
  ["fade", ["crossfade", "cross fade", "cross-fade", "dissolve", "fade", "mix", "تلاشي", "تلاشٍ", "ذوبان", "مزج", "تداخل", "اختفاء"]]];
function trSyn312(s: string) { const id = TR_SYN312.find(([, w]) => has(s, ...w))?.[0]; return id ? C.TRANSITIONS.find((x) => x.id === id) || null : null; }
function byName(s: string, list: { id: string; en: string; ar: string }[]): { id: string; en: string; ar: string } | null {
  let best: { id: string; en: string; ar: string } | null = null, len = 0;
  for (const x of list) for (const n of [x.en.toLowerCase(), x.ar]) if (n.length >= 3 && n.length > len && s.includes(n)) { best = x; len = n.length; }
  return best;
}
function understandOne(text: string, t: T): Card[] {
  const s = text.toLowerCase().trim(); const cards: Card[] = []; if (!s) return cards;
  const all = has(s, ...PLURAL307), wch = whichAny317(s), V = (f: () => unknown) => onPics(all, f, false, wch), VT = (f: () => unknown) => onPics(all || has(s, "every cut", "each cut", "all cuts", "all the cuts", "كل قطع", "كل القطعات", "جميع القطعات"), f, true, wch);   // (v317) "on the last / second clip"
  const flip0 = /\bflip(?:ped)?\b|mirror (?:every|each|the|all|it|this|my)\b|\bmirrored\b|اعكس\S*\s+(?:\S+\s+){0,3}?[أا]فقي|اقلب|قلب أفقي|انعكاس أفقي/i.test(s);
  const loop0 = /\bloop(?:s|ing)?\b|seamless|يتكرر|تكرار لا نهائي|حلقة متكررة|حلقة لا نهائية|فيديو حلقة|(?<![\u0600-\u06FF])لوب(?![\u0600-\u06FF])|يعيد نفسه/i.test(s);
  if (has(s, "pause", "silence", "dead air", "صمت", "الصمت", "سكوت", "توقف")) {
    const min = num(s, 0.4);
    cards.push({ title: t("mate.pauses", { s: min }), run: async () => { const r = await quietRanges(min); if (!r.length) return; A.run("remove pauses", (p) => { for (const [x, y] of r) C.cutRange(p, x, y); }); } });
  }
  if ((has(s, "split", "cut here") || word(s, "قص", "اقطع", "قصّ")) && !has(s, "split screen", "شاشة مقسومة", "تقسيم الشاشة") && !/beat|الإيقاع|الايقاع|إيقاع|ايقاع/.test(s)) cards.push({ title: t("mate.split"), run: need(A.split) });
  if (has(s, "teal", "orange", "تيل", "برتقالي")) cards.push({ title: t("mate.look", { name: nm(C.LOOKS, "teal") }), run: V(() => A.applyLook("teal")) });
  if (has(s, "warm", "دافئ")) cards.push({ title: t("mate.look", { name: nm(C.LOOKS, "warm") }), run: V(() => A.applyLook("warm")) });
  if (has(s, "black and white", "b&w", "mono", "أبيض وأسود", "ابيض واسود")) cards.push({ title: t("mate.fx", { name: nm(C.EFFECTS, "mono") }), run: V(() => A.applyEffect("mono")) });
  for (const [k, w] of [["rain", ["rain", "مطر"]], ["snow", ["snow", "ثلج"]], ["fog", ["fog", "ضباب"]], ["leak", ["light leak", "تسرب"]], ["sparkle", ["sparkle", "بريق", "لمعان", "لمعة"]], ["grain", ["grain", "film grain", "noise effect", "حبيبات", "تحبيب", "نويز"]], ["vhs", ["vhs", "في إتش إس", "في اتش اس", "شريط فيديو قديم"]]] as [string, string[]][])
    if (has(s, ...w) && !(k === "fog" && /خلفي[ةه] ضبابي|blurr?(ed|y)? background/.test(s))) cards.push({ title: t("mate.fx", { name: nm(C.EFFECTS, k) }), run: V(() => A.applyEffect(k)) });
  const beatW = has(s, "every beat", "each beat", "on the beat", "on beat", "to the beat", "with the beat", "the beats", "كل إيقاع", "كل ايقاع", "الإيقاع", "الايقاع", "كل نبضة", "كل ضربة", "مع البيت", "على البيت");
  const cutBeat = beatW && (has(s, "cut", "cuts", "قطع", "القطعات", "قص") && !has(s, "shake", "punch", "اهتزاز", "نبض", "ضربة تقريب"));
  const beatMove: "shake" | "punch" | null = beatW && !cutBeat ? (has(s, "shake", "اهتزاز", "رجة", "هز") ? "shake" : has(s, "punch", "zoom", "pulse", "bounce", "bump", "تقريب", "نبض", "نبضة", "قفزة", "زووم") ? "punch" : null) : null;
  if ((has(s, "zoom in", "تقريب") || /\b(?:slow|smooth|gentle|soft|subtle|ken burns) zoom\b|\bzoom(?:ing)? on\b/i.test(s)) && !beatMove && !/zoom transition|transition[^,]*zoom|انتقال (?:بال)?تقريب|انتقال زووم/i.test(s)) cards.push({ title: t("mate.motion", { name: nm(C.MOTIONS, "zoomIn") }), run: V(() => A.applyMotion("zoomIn")) });
  if (has(s, "zoom out", "إبعاد", "ابعاد")) cards.push({ title: t("mate.motion", { name: nm(C.MOTIONS, "zoomOut") }), run: V(() => A.applyMotion("zoomOut")) });
  if (beatMove) cards.push({ title: t(beatMove === "shake" ? "mate.beatShake" : "mate.beatPunch"), run: async () => { const n = await onBeats310(beatMove); if (!n) toast(t("mate.noBeats"), "info"); } });
  if (cutBeat) cards.push({ title: t("mate.cutBeat"), run: async () => { const { autoBeat } = await import("./ui/Auto"); toast(await autoBeat(t as unknown as Parameters<typeof autoBeat>[0]), "ok"); } });
  if (has(s, "shake", "اهتزاز") && !beatMove) cards.push({ title: t("mate.motion", { name: nm(C.MOTIONS, "shake") }), run: V(() => A.applyMotion("shake")) });
  const endF = /\b(?:at|in) the end\b|\bending\b|النهاية|الختام|آخر الفيديو/i.test(s), startF = /\b(?:at the start|at the beginning)\b|البداية|أول الفيديو/i.test(s);
  if (has(s, "fade in", "ظهور تدريجي")) cards.push({ title: t("mate.fadeIn"), run: onPics(all, () => A.setProp("fadeIn", 0.6), false, wch ?? (startF ? "first" : null)) });
  if (has(s, "fade out", "اختفاء تدريجي") || (endF && /\bfade\b|تلاش|اختفاء|fade to black/i.test(s) && !/cross ?fade|crossfade|transition|انتقال|متداخل/i.test(s)))
    cards.push({ title: endF ? t("mate.fadeOutEnd") : t("mate.fadeOut"), run: () => { const ids = picTargets307(all, false, wch ?? (endF ? "last" : null)); if (ids.some((id) => LOOP317.has(id))) return; onPics(all, () => A.setProp("fadeOut", 0.6), false, wch ?? (endF ? "last" : null))(); } });
  const moving = has(s, "zoom", "pan", "تقريب", "إبعاد", "ابعاد", "تحريك");   // (v306) "a slow zoom" is a motion, not a speed ("حركة بطيئة" alone stays slow motion)
  const ramp = isRamp310(s);
  if (ramp) { const r = rampOf310(s); cards.push({ title: t("mate.ramp", { name: ui.get().lang === "ar" ? r.ar : r.en }), run: () => { if (!rampClips310(all, r)) toast(t("rmp.cant"), "warn"); } }); }
  if (!ramp && has(s, "speed", "faster", "slower", "slow motion", "slow-mo", "slowmo", "سرعة", "أسرع", "اسرع", "أبطأ", "ابطأ", "سلو موشن", "سرّع", "سرع", "تسريع") || (!moving && has(s, "بطيء", "بطيئ", "slow"))) {
    const v = has(s, "slow", "أبطأ", "ابطأ", "بطيء", "بطيئ", "سلو") && !/\d/.test(s) ? 0.5 : /ثلاث مرات|ثلاثة أضعاف|\bthree times\b|\btriple\b/i.test(s) ? 3 : /مرتين|ضعفين|الضعف|\btwice\b|\bdouble\b/i.test(s) && !/\d/.test(s) ? 2 : Math.max(0.1, Math.min(10, num(s.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))), 2)));
    cards.push({ title: t("mate.speed", { v }), run: V(() => A.speed(v)) });
  }
  if (has(s, "vertical", "9:16", "tiktok", "reels", "shorts", "عمودي")) cards.push({ title: t("mate.format", { f: "9:16" }), run: () => A.format("9:16") });
  if (has(s, "horizontal", "16:9", "youtube", "أفقي") && !flip0) cards.push({ title: t("mate.format", { f: "16:9" }), run: () => A.format("16:9") });
  if (has(s, "square", "1:1", "مربع")) cards.push({ title: t("mate.format", { f: "1:1" }), run: () => A.format("1:1") });
  // (v308) a countdown; quoted words → titles (one per clip when there are several, or "on each clip"); unquoted → one title
  const cd = has(s, "countdown", "count down", "عد تنازلي", "عداً تنازلياً", "عدا تنازليا", "العد التنازلي");
  if (cd) { const ns = (s.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).match(/\d+/g) || []).map(Number); const pics = picTargets307(true).length;
    const n = ns.length ? Math.max(...ns) : Math.min(10, Math.max(3, pics || 3)); cards.push({ title: t("mate.countdown", { n }), run: () => { countdown(n); } }); }
  // (v315) a product ad's badges: a sale burst «50% OFF», a price tag «$29» ("was $49"), a spinning "new" badge
  const q0 = quotesIn(text), w315 = which313(s) || (has(s, ...PLURAL307, "each product", "every product", "all products", "كل منتج", "كل المنتجات", "على كل منتج") ? "all" : null);
  let bdg: { tpl: string; props: Record<string, unknown>; title: string; which: "first" | "last" | "all" | "here" } | null = null;
  const bare = text.replace(/["“«][^"”»]*["”»]/g, " ");   // the words outside the quotes decide what the quote is for
  if (q0.length && /\bprice\b|price tag|السعر|سعر/i.test(bare)) { const old = /\b(?:was|instead of|old price)\s*["“«]?([^"”»,]+)/i.exec(text)?.[1] || /(?:بدلاً من|بدل|كان)\s*["“«]?([^"”»،,]+)/.exec(text)?.[1] || "";
    bdg = { tpl: "bd-price", props: { price: q0[0].slice(0, 14), old: old.trim().slice(0, 14) }, title: t("mate.priceTag", { text: q0[0].slice(0, 20) }), which: w315 || "all" }; }
  else if (q0.length && (/[%٪]/.test(q0[0]) || /sale|discount|\boff\b|خصم|تخفيض|تنزيلات/i.test(bare)) && (/badge|sticker|burst|شارة|ملصق/i.test(bare) || (/\bsale\b|discount|خصم|تخفيض/i.test(bare) && !TEXT_KW308.test(bare)))) {
    bdg = { tpl: "bd-sale", props: saleParts315(q0[0]), title: t("mate.saleBadge", { text: q0[0].slice(0, 20) }), which: w315 || "first" }; }
  else if (/\bnew badge\b|badge "?new|شارة جديد|شارة "?جديد/i.test(text)) bdg = { tpl: "bd-new", props: { mid: q0[0] || (ui.get().lang === "ar" ? "جديد" : "NEW") }, title: t("mate.newBadge"), which: w315 || "first" };
  if (bdg) { const B = bdg, fx = sfxOf313(s); const fxo = fx ? SFX.find((x) => x.id === fx) : null;
    cards.push({ title: B.title + (fxo ? " · " + (ui.get().lang === "ar" ? fxo.ar : fxo.en) : "") + (B.which === "all" ? " · " + t("mate.onAll") : B.which === "last" ? " · " + t("mate.lastClip") : ""), late: true,
      run: async () => { const at = badges315(B.tpl, B.props, B.which); if (fx) for (const a of at) await sfxAt313At(fx, a + 0.1); } }); }
  // (v316) a subscribe button, a follow card, a like burst… by name — the vlog's ending
  const soc = bdg ? null : SOC316.find(([, re]) => re.test(bare)) || null;
  if (soc) { const [tpl, re, key] = soc, nm316 = templateOf(tpl), fx = sfxOf313(s);
    const where: "end" | "start" | "here" = END314.test(bare) || /\bend\b|النهاية|الختام|آخر الفيديو/i.test(bare) ? "end" : /\b(?:start|beginning|intro)\b|البداية|أول الفيديو/i.test(bare) ? "start" : /subscribe|follow|اشتراك|اشترك|متابعة|تابعني/i.test(bare) ? "end" : tpl === "so-chat" ? "start" : "here";
    const props: Record<string, unknown> = key === "m" ? Object.fromEntries(q0.slice(0, 3).map((q, i) => ["m" + (i + 1), q.slice(0, 60)])) : key && q0.length ? { [key]: q0[0].slice(0, 40) } : {}; void re;
    const fxo = fx ? SFX.find((x) => x.id === fx) : null, lang = ui.get().lang;
    cards.push({ title: (nm316 ? (lang === "ar" ? nm316.ar : nm316.en) : tpl) + " " + t("mate.at." + where) + (fxo ? " · " + (lang === "ar" ? fxo.ar : fxo.en) : ""), late: where === "end",
      run: async () => { const at = social316(tpl, props, where); if (at == null) return; if (fx) await sfxAt313At(fx, at + (tpl === "so-subscribe" ? 1.6 : 0.2)); } }); }
  // (v317) the trends' graphics by name: an ingredients list, a timer, a location pin, a date stamp, a sound wave, lanterns, confetti
  const w317 = whichAny317(s), lang317 = ui.get().lang; let g317 = false;
  const gname = (id: string) => { const T = templateOf(id); return T ? (lang317 === "ar" ? T.ar : T.en) : id; };
  const gwhere = (w: Place317) => w === "video" ? t("mate.wholeVideo") : typeof w === "number" ? t("mate.nthClip", { n: w + 1 }) : w === "first" ? t("mate.firstClip") : w === "last" ? t("mate.lastClip") : t("mate.at." + w);
  const gcard = (id: string, props: Record<string, unknown>, w: Place317, extra = "", y?: number) => { g317 = true; cards.push({ title: gname(id) + (extra ? " «" + extra.slice(0, 40) + "»" : "") + " · " + gwhere(w), late: true, run: () => { if (motionAt317(id, props, w, y) == null) toast(t("mate.noClips"), "info"); } }); };
  const endW = END314.test(bare) || /\bat the end\b|النهاية|الختام/i.test(bare), startW = /\b(?:at the start|at the beginning|intro)\b|البداية|أول الفيديو/i.test(bare);
  if (!bdg && !soc && q0.length && /\b(?:ingredients?|list|checklist|points|bullet)\b|قائمة|المكونات|مكونات|نقاط/i.test(bare)) {
    const items = q0.flatMap((q) => q.split(/\s*[,،|]\s*/)).filter(Boolean).slice(0, 6).join(" | "), ing = /ingredient|مكونات|المكونات/i.test(bare);
    gcard("ig-checklist", { items, title: ing ? (lang317 === "ar" ? "المكونات" : "Ingredients") : "" }, w317 ?? (endW ? "end" : "first"), items.replace(/ \| /g, " · ")); }
  else if (!bdg && !soc && /\b(?:timer|stopwatch)\b|مؤقت|مؤقّت|ساعة إيقاف|ساعة توقيت/i.test(s) && !/countdown|count down|عد تنازلي|عداً تنازلياً|العد التنازلي/i.test(s))
    gcard(/stopwatch|إيقاف/i.test(s) ? "tm-stopwatch" : "tm-clock", {}, w317 ?? (endW ? "end" : startW ? "start" : "video"));
  else if (!bdg && !soc && q0.length === 1 && !all && /\b(?:location|place|map pin|pin|address)\b|الموقع|موقع|المكان|دبوس|العنوان على الخريطة/i.test(bare))
    gcard("co-pin", { place: q0[0].slice(0, 40) }, w317 ?? (endW ? "end" : "first"), q0[0]);
  else if (!bdg && !soc && q0.length === 1 && !all && /\bdate\b|التاريخ|تاريخ|موعد/i.test(bare) && date317(q0[0], lang317))
    gcard("tm-date", date317(q0[0], lang317)!, w317 ?? (startW ? "start" : "end"), q0[0]);
  if (/\b(?:sound ?wave|audio wave|waveform|audio visuali[sz]er|equali[sz]er)\b|موجة صوتية|موجات صوتية|موجة الصوت|معادل صوت/i.test(s)) gcard(/equali|معادل/i.test(s) ? "au-bars" : "au-wave", {}, "video", "", 0.36);
  if (/\blanterns?\b|فوانيس|فانوس|زينة رمضان|زينة العيد|زينة/i.test(s)) gcard("sh-lanterns", {}, "video");
  if (/\bconfetti\b|قصاصات|احتفال/i.test(s) && !bdg) gcard("sh-confetti", {}, w317 ?? (startW ? "start" : "end"));
  // a quote typed out letter by letter (a motivational quote over the video)
  const tw317 = q0.length === 1 && /type ?writer|typing text|typed out|letter by letter|آلة كاتبة|الة كاتبة|حرف حرف|حرفاً حرفاً|كتابة متتابعة/i.test(bare);
  if (tw317) { const q = q0[0]; cards.push({ title: t("mate.typeText", { text: q.slice(0, 60) }), late: true,
    run: () => { const id = textSpan313(q.slice(0, 160), 0, "type"); if (id) A.run("typewriter", (p) => { const c = C.findClip(p, id)?.clip as C.TextClip | undefined; if (c) c.animIn = { type: "typewriter", dur: Math.min(3, Math.max(0.8, q.length * 0.06)) } as C.TextClip["animIn"]; }); } }); }
  // picture in picture: a clip in a corner over the rest (a reaction)
  const pip = /picture[- ]in[- ]picture|\bpip\b|صورة داخل صورة|صورة في صورة|نافذة صغيرة/i.test(s);
  if (pip) cards.push({ title: t("mate.pip", { which: t(w317 == null ? "mate.nthClip" : typeof w317 === "number" ? "mate.nthClip" : w317 === "last" ? "mate.lastClip" : "mate.firstClip", { n: (typeof w317 === "number" ? w317 : 1) + 1 }) }),
    run: () => { if (!pip317(w317, { top: !BOT313.test(s), left: /\bleft\b|يسار|اليسار/i.test(s) })) toast(t("mate.noClips"), "info"); } });
  // a seamless loop; karaoke captions; stop motion; a flipped (mirrored) picture
  const loopW = /\bloop(?:s|ing)?\b|seamless|يتكرر|تكرار لا نهائي|حلقة متكررة|حلقة لا نهائية|فيديو حلقة|(?<![\u0600-\u06FF])لوب(?![\u0600-\u06FF])|يعيد نفسه/i.test(s) && !/\bloop the music\b/i.test(s);
  if (/(?:cross ?fade|crossfade|cross dissolve|تلاشي متداخل)\s*(?:at|in|into)?\s*(?:the )?end|(?:at|in) the end[^,]*cross ?fade/i.test(s)) cards.push({ title: t("mate.xfadeEnd"), late: true,
    run: () => { const c = (mainTrack(editor.project)?.clips || []).filter((x) => isPic(x)).sort((a, b) => a.start - b.start); if (c.length < 2) { toast(t("mate.noCuts"), "info"); return; } editor.select([c[c.length - 2].id]); A.applyTransition("fade"); editor.select([]); } });
  if (loopW) cards.push({ title: t("mate.loop"), run: () => { if (!loop317()) toast(t("mate.noClips"), "info"); } });
  if (/karaoke|كاريوكي|كاريوكى/i.test(s)) cards.push({ title: t("mate.karaoke"), late: true, run: async () => { const { setCapStyle317 } = await import("./ui/Auto"); setCapStyle317("karaoke"); karaoke317(); } });
  const stopM = /stop[- ]?motion|frame ?drop|choppy|low fps|ستوب موشن|إيقاف الحركة|تقطيع الإطارات|حركة متقطعة|متقطع/i.test(s);
  if (stopM) cards.push({ title: t("mate.stopMotion"), run: onPics(all || !w317, () => A.setProp("choppy", 8), false, w317) });
  const flipW = /\bflip(?:ped)?\b|mirror (?:every|each|the|all|it|this|my)\b|\bmirrored\b|اعكس\S*\s+(?:\S+\s+){0,3}?أفقي|اعكس\S*\s+(?:\S+\s+){0,3}?افقي|اقلب|قلب أفقي|انعكاس أفقي|مرآة أفقية/i.test(s);
  if (flipW) cards.push({ title: t("mate.flip"), run: onPics(all, () => A.setProp("transform.flipH", true), false, w317) });
  const qs = bdg || (soc && q0.length) || g317 || tw317 ? [] : q0;
  const endq = qs.length === 1 && END314.test(text) && !cd;
  if (endq) cards.push({ title: t("mate.endCard", { text: qs[0].slice(0, 60) }), run: () => { endText314(qs[0].slice(0, 120)); }, late: true });
  // (v313) "top text «A»", "bottom text «B»" — for the whole video, a meme look (white with a black outline)
  const placed = qs.map((q) => placeOf313(text, q)); const outl = OUTLINE313.test(text);
  if (endq) { /* the closing card above */ }
  else if (qs.length && placed.some(Boolean) && !cd) {
    qs.forEach((q, i) => { const pl = placed[i]; const y = pl === "top" ? -0.36 : pl === "bottom" ? 0.36 : 0;
      cards.push({ title: t(pl === "top" ? "mate.topText" : pl === "bottom" ? "mate.bottomText" : "mate.addTitle", { text: q.slice(0, 60) }), run: () => { textSpan313(q.slice(0, 120), y, "outline"); if (outl) styleTexts313(text); }, late: true }); });
  } else if (qs.length && (TEXT_KW308.test(text) || all) && !cd) {
    // (v316) time stamps / dates / places on each clip are small, in the top corner — not big titles over the middle
    const tag316 = /\btime ?stamps?\b|\bclock\b|\btime of day\b|\bdates?\b|\blocations?\b|\bplace names?\b|توقيت|الوقت|وقت|الساعة|تاريخ|التاريخ|الموقع|المكان|اسم المكان/i.test(bare);
    if (qs.length > 1 || all) cards.push({ title: t(tag316 ? "mate.tagsEach" : "mate.titlesEach", { n: qs.length > 1 ? qs.length : picTargets307(true).length || 1, text: qs.join(" · ").slice(0, 60) }), run: () => { textsOnClips(qs.map((q) => q.slice(0, 120)), "title", tag316 ? { y: -0.38, size: 0.05, label: "time stamps" } : {}); }, late: true });
    else if (wch != null) cards.push({ title: t("mate.addTitle", { text: qs[0].slice(0, 60) }) + " · " + (typeof wch === "number" ? t("mate.nthClip", { n: wch + 1 }) : t(wch === "last" ? "mate.lastClip" : "mate.firstClip")), late: true, run: () => { textOnClip317(qs[0].slice(0, 120), wch); } });
    else cards.push({ title: t("mate.addTitle", { text: qs[0].slice(0, 60) }), run: () => { A.addText("title", qs[0].slice(0, 120)); } });
  } else if (!qs.length && !q0.length && !cd && !OUTLINE313.test(text)) {
    const title = /(?:\b(?:title|text)\b|عنوان\S*|(?<![\u0600-\u06FF])نص(?![\u0600-\u06FF]))\s*[:]?\s*(.+?)\s*$/i.exec(text.trim());
    if (title && title[1].length > 1) cards.push({ title: t("mate.addTitle", { text: title[1].slice(0, 60) }), run: () => { A.addText("title", title[1].slice(0, 120)); } });
  }
  if (!qs.length && OUTLINE313.test(text) && /text|title|words|caption|font|خط|نص|عنوان|كلام|الكتابة/i.test(text)) cards.push({ title: t("mate.outline"), run: () => { if (!styleTexts313(text)) toast(t("mate.noTexts"), "info"); } });
  const fxId = sfxOf313(s), everyCut = has(s, "every cut", "each cut", "the cuts", "all cuts", "between clips", "كل قطع", "القطعات", "كل انتقال", "بين المقاطع");
  if (has(s, "progress bar", "progress line", "شريط تقدم", "شريط التقدم", "شريط تقدّم", "شريط التقدّم")) { const top = /\btop\b|فوق|أعلى|اعلى/i.test(text);
    cards.push({ title: t(top ? "mate.progressTop" : "mate.progress"), run: () => { if (!progressBar314(top)) toast(t("mate.noClips"), "info"); }, late: true }); }
  if (fxId && !everyCut && !bdg && !soc && (SOUNDW313.test(text) || ["laugh", "applause", "impact", "heartbeat"].includes(fxId)) && !has(s, "whoosh", "woosh", "ووش")) { const where = /\b(?:at the end|in the end|ending)\b|النهاية|الأخير|آخر الفيديو/i.test(text) ? "end" : /\b(?:at the start|at the beginning|start)\b|البداية|أول الفيديو/i.test(text) ? "start" : "here";
    const fx = SFX.find((x) => x.id === fxId)!; cards.push({ title: t("mate.sfx", { name: ui.get().lang === "ar" ? fx.ar : fx.en, where: t("mate.at." + where) }), run: async () => { await sfxAt313(fxId, where); }, late: where === "end" }); }
  if (has(s, "delete", "remove clip", "احذف", "حذف")) cards.push({ title: t("mate.delete"), run: need(() => A.del(false)) });
  if (has(s, "undo", "تراجع")) cards.push({ title: t("act.undo"), run: A.undo });
  const find = /(?:find|search|ابحث عن|ابحث)\s+(.+)/i.exec(text.trim());
  // (v309) the black bars of clips of another shape: a blurred copy behind them, or the clip enlarged to fill the frame
  const fillW = has(s, "fill the frame", "fill frame", "املأ الإطار", "املأ الاطار", "ملء الإطار");
  if (fillW || has(s, "blurred background", "blur background", "blurry background", "black bars", "no bars", "خلفية ضبابية", "خلفية مموهة", "خلفية مغبشة", "الأشرطة السوداء", "الاشرطة السوداء", "بدون أشرطة", "أزل الأشرطة", "ازل الاشرطة")) {
    const mode = fillW ? "fill" : "blur";
    cards.push({ title: t(mode === "fill" ? "mate.barsFill" : "mate.barsBlur"), run: () => { const n = A.barsFix(mode, A.barClips(editor.project, null)); if (!n) toast(t("mate.noBars"), "info"); } });
  }
  if (find) { const q = find[1].toLowerCase(); const hits = Object.values(editor.project.assets).filter((a) => a.name.toLowerCase().includes(q));
    cards.push({ title: t("mate.found", { n: hits.length, q: find[1] }), run: () => { ui.set({ rail: "media", panelOpen: true }); if (hits[0] && hits[0].kind !== "lut") A.addAsset(hits[0], playerRef.current?.clock.t); } }); }
  if (!cards.length || /look|effect|transition|motion|لون|مؤثر|انتقال|حركة|فلتر|filter/.test(s)) {
    const sN = s.replace(/glow[- ]?ups?|قلو ?اب/g, " ").replace(/(?:sound|audio) ?waves?|waveform|موجة صوتية|موجات صوتية|موجة الصوت/g, " ").replace(/(?:soft|smooth|gentle) (?:fade|crossfade|cross fade|dissolve|transition)s?|تلاش[يٍ] ناعم|تلاش[يٍ] هادئ/g, "fade");
    const sF = flip0 ? sN.replace(/mirror|مرآة/g, " ") : sN;
    const lk = byName(sN, C.LOOKS); if (lk && !cards.some((c) => c.title.includes(nm(C.LOOKS, lk.id)))) cards.push({ title: t("mate.look", { name: nm(C.LOOKS, lk.id) }), run: V(() => A.applyLook(lk.id)) });
    const tr0 = trSyn312(s) || byName(s, C.TRANSITIONS), trAsk = tr0 && has(s, "transition", "انتقال", "between", "بين ");
    const fx = byName(sF, C.EFFECTS); if (fx && !(trAsk && tr0 && (tr0.en.toLowerCase() === fx.en.toLowerCase() || tr0.ar === fx.ar || fx.id === "glitch" && /glitch|تشويش/i.test(tr0.en + tr0.ar))) && !cards.some((c) => c.title.includes(nm(C.EFFECTS, fx.id)))) cards.push({ title: t("mate.fx", { name: nm(C.EFFECTS, fx.id) }), run: V(() => A.applyEffect(fx.id)) });
    const tr = trSyn312(s) || byName(s, C.TRANSITIONS); if (tr && (has(s, "transition", "انتقال", "between", "بين ") || (!cards.length && has(s, tr.en.toLowerCase(), tr.ar)))) cards.push({ title: t("mate.trans", { name: nm(C.TRANSITIONS, tr.id) }), run: VT(() => A.applyTransition(tr.id)) });
    const mo = byName(s, C.MOTIONS); if (mo && !cards.some((c) => c.title.includes(nm(C.MOTIONS, mo.id)))) cards.push({ title: t("mate.motion", { name: nm(C.MOTIONS, mo.id) }), run: V(() => A.applyMotion(mo.id)) });
  }
  if (has(s, "duplicate", "copy clip", "كرر", "تكرار", "نسخ") && !loop0) cards.push({ title: t("mate.dup"), run: need(A.duplicate) });
  if (has(s, "reverse", "backwards", "عكس", "اعكس") && !flip0) cards.push({ title: t("mate.rev"), run: V(A.reverse) });
  if (has(s, "freeze", "تجميد", "جمد", "ثبت اللقطة", "ثبّت")) { const w = which313(s); cards.push({ title: (w ? t("mate.freezeWhich", { which: t(w === "last" ? "mate.lastClip" : "mate.firstClip") }) : t("mate.freeze")), run: onPics(false, A.freeze, false, w) }); }
  if (has(s, "unmute", "شغل الصوت", "ارجع الصوت") || (/\bsound on\b(?!\s+(?:every|each|the|all|cuts?|at)\b)/.test(s) && !sfxOf313(s))) cards.push({ title: t("mate.unmute"), run: need(() => A.setProp("muted", false)) });
  else if (has(s, "mute", "no sound", "silent", "اكتم", "كتم", "بدون صوت")) cards.push({ title: t("mate.mute"), run: need(() => A.setProp("muted", true)) });
  if (has(s, "louder", "volume up", "ارفع الصوت", "أعلى صوت")) cards.push({ title: t("mate.vol", { v: 150 }), run: need(() => A.setProp("volume", 1.5)) });
  if (has(s, "quieter", "volume down", "lower the volume", "اخفض الصوت", "خفض الصوت")) cards.push({ title: t("mate.vol", { v: 50 }), run: need(() => A.setProp("volume", 0.5)) });
  if (has(s, "clean", "noise", "denoise", "نظف", "تنظيف", "ضوضاء", "ضجيج")) cards.push({ title: t("mate.clean"), run: need(() => A.setProp("denoise", true)) });
  if (has(s, "reset position", "center it", "centre it", "وسط", "إعادة الموضع")) cards.push({ title: t("mate.reset"), run: V(A.resetTransform) });
  if (has(s, "redo", "إعادة", "اعادة")) cards.push({ title: t("act.redo"), run: A.redo });
  if (has(s, "marker", "علامة")) cards.push({ title: t("mate.marker"), run: A.marker });
  if (has(s, "instant montage", "quick montage", "make a montage", "montage of", "مونتاج سريع", "اعمل مونتاج", "سوي مونتاج", "جمّع", "اجمع") || /^\s*montage\s*$/i.test(s)) cards.push({ title: t("mate.montage"), run: A.instantMontage });
  if (has(s, "split screen", "شاشة مقسومة", "تقسيم الشاشة")) { const n = num(s, 2) >= 4 ? 2 : 1, pr = editor.project, tall = pr.height > pr.width * 1.05;   // (v303) two in a tall frame: one above the other
    cards.push({ title: t("mate.grid", { n: n * 2 }), run: () => (n === 1 && tall ? A.splitScreen(1, 2) : A.splitScreen(2, n)) }); }
  if (/\blogo\b|(?<![\u0600-\u06FF])(?:ال)?شعار/i.test(s)) cards.push({ title: t("mate.logo"), run: () => ui.set({ rail: "titles", panelOpen: true }) });
  if (has(s, "caption", "subtitle", "ترجمة", "كابشن", "نص الكلام")) cards.push({ title: t("mate.caps"), run: () => ui.set({ rail: "titles", panelOpen: true }) });
  const bass = has(s, "bass", "باص", "البيس", "بيس", "الجهير");
  if (bass) { const db = has(s, "less bass", "cut the bass", "reduce the bass", "قلل الباص", "اخفض الباص", "خفف الباص") ? -6 : 6; cards.push({ title: t(db > 0 ? "mate.bass" : "mate.bassCut"), run: () => { if (!bass310(db)) toast(t("mate.noMusicClip"), "info"); } }); }
  if (!bass && has(s, "music", "موسيقى", "اغنية", "أغنية")) { const au = Object.values(editor.project.assets).find((x) => x.kind === "audio" && !onTimeline().has(x.id));
    cards.push(au ? { title: t("mate.musicAdd", { name: au.name }), run: () => { placeMusic(); } } : { title: t("mate.music"), run: () => ui.set({ rail: "audio", panelOpen: true }) }); }
  { const fx314 = sfxOf313(s), ec = has(s, "every cut", "each cut", "the cuts", "all cuts", "between clips", "كل قطع", "القطعات", "كل انتقال", "بين المقاطع");
    if (fx314 && ec && !(has(s, "transition", "انتقال") && !SOUNDW313.test(text)) && !has(s, "whoosh", "woosh", "ووش")) { const fx = SFX.find((x) => x.id === fx314)!; cards.push({ title: t("mate.cutSfxNamed", { name: ui.get().lang === "ar" ? fx.ar : fx.en }), run: async () => { if (!(await cutSounds(fx314))) toast(t("mate.noCuts"), "info"); }, late: true }); }
    else if (has(s, "whoosh", "swoosh", "woosh", "ووش", "سووش", "حفيف") || (has(s, "sound", "صوت") && ec)) cards.push({ title: t("mate.cutSfx"), run: async () => { if (!(await cutSounds())) toast(t("mate.noCuts"), "info"); }, late: true }); }
  if (has(s, "add all", "add the clips", "add clips", "add the videos", "add my clips", "to the timeline", "all the clips", "أضف المقاطع", "اضف المقاطع", "كل المقاطع", "جميع المقاطع", "الخط الزمني", "أضف الفيديوهات", "اضف الفيديوهات", "كل الملفات")
    && has(s, "add", "put", "place", "to the timeline", "أضف", "اضف", "ضع", "حط", "ادخل", "أدخل", "الخط الزمني")
    // (v312) a slideshow of my photos: the library's pictures go on the timeline
    || has(s, "slideshow", "slide show", "photo montage", "my photos", "my pictures", "عرض صور", "عرض شرائح", "من صوري", "صوري", "سلايد شو", "سلايدشو")
    || (has(s, "add", "put", "أضف", "اضف", "ضع") && has(s, "the photos", "the pictures", "photos", "الصور")))   // (v310) "a ramp on all the clips" isn't "add them"
    cards.push({ title: t("mate.addClips"), run: () => { if (!addLibraryClips()) toast(t("mate.noClips"), "info"); } });
  const each = secondsIn(s);
  if (each != null && each > 0 && has(s, "each clip", "every clip", "each shot", "every shot", "كل مقطع", "كل لقطة", "كل فيديو", "المقاطع", "اللقطات", "each photo", "every photo", "each picture", "every picture", "each slide", "per photo", "كل صورة", "الصور", "كل شريحة"))
    cards.push({ title: t("mate.each", { s: each }), run: () => eachClip(Math.min(60, each)) });
  if (has(s, "export", "download", "صدّر", "صدر", "تصدير", "حمّل الفيديو", "تحميل")) cards.push({ title: t("mate.export"), run: () => ui.set({ exportOpen: true }) });
  for (const c of cards) if (ON_ALL.has(c.run as () => void)) c.title += " · " + t("mate.allClips");
  return cards;
}

// v285: what the device can't read goes to the site's text AI (the quick tier — no credits), which rewrites it as short commands
// from this list; those are then read here like typed ones, so the AI never runs anything the editor doesn't offer.
export const SAY285 = ["sale badge \"50% OFF\" on the first clip", "price tag \"$29\" on each product", "new badge", "a ding on every cut", "progress bar at the bottom", "end with \"…\"", "top text \"…\"", "bottom text \"…\"", "white text with black outline", "laugh sound at the end", "applause sound at the end", "freeze the last clip", "speed ramp bullet time on every clip", "shake on every beat", "zoom punch on every beat", "cut to the beat", "bass boost", "split here", "delete", "duplicate", "reverse", "freeze", "speed 2", "slow motion", "mute", "unmute", "louder", "quieter",
  "clean the voice", "fade in", "fade out", "zoom in", "zoom out", "shake", "reset position", "vertical", "horizontal", "square", "title \"…\"",
  "remove pauses", "add marker", "montage", "split screen 2", "split screen 4", "captions", "music", "logo", "export", "undo", "redo"];
export async function askAI285(text: string, t: T, req: (path: string, o: { json: unknown }) => Promise<unknown>): Promise<Card[]> {
  const names = (l: { en: string }[]) => l.map((x) => x.en).join(", ");
  const prompt = `You run a video editor for a client. Rewrite the client's request as a JSON object {"steps": [..]} of short English commands, in order, each one of:
${SAY285.join(" · ")}
or "look <name>" with a colour look from: ${names(C.LOOKS)}
or "effect <name>" with an effect from: ${names(C.EFFECTS)}
or "transition <name>" from: ${names(C.TRANSITIONS)}
or "motion <name>" from: ${names(C.MOTIONS)}
Use only these. Keep any title words exactly as the client wrote them (any language). At most 8 steps. If nothing fits, {"steps": []}.
Client: ${text.slice(0, 600)}`;
  const r = (await req("/v1/llm/json", { json: { prompt, tier: "quick", task: "editor agents" } })) as { steps?: unknown };
  const list = Array.isArray(r?.steps) ? (r.steps as unknown[]).filter((x): x is string => typeof x === "string").slice(0, 8) : [];
  const out: Card[] = [], seen = new Set<string>();
  for (const st of list) for (const c of understandOne(st, t)) if (!seen.has(c.title)) { seen.add(c.title); out.push(c); }
  return out;
}
