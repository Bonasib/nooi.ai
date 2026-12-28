// Nooi Mate: plain words (English or Arabic) → action cards the person confirms with one tap. Read here, on the device: no AI
// call, no credits. What it does not understand it says, with examples (the AI version through the site comes in Step 5).
import i18n from "i18next";
import * as C from "@nooi/editor-core";
import type { MediaClip } from "@nooi/editor-core";
import * as A from "./actions";
import { openHere375 } from "./inside375";
import { editor, playerRef, toast, ui } from "./state";
import { decodeSound, fileOf, importFiles, monoOf } from "./media/library";
import { SFX, sfxFile } from "./media/sfx";
import { libFind, libFile, loadLib } from "./media/lib368";
import type { Snd } from "./media/lib368";
void loadLib();
import { api } from "./api";
import { templateOf } from "./motion/templates";
import { placesIn318 } from "./motion/maps318";

export interface Card { title: string; detail?: string; run: () => void | Promise<void>; /** (v313) runs after the cards that change the video's length ("Do all") */ late?: boolean | number }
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
  x = x.replace(/(تصاعد\S*)\s+(?:ثم|و)\s*(ضربة)/g, "$1 إلى $2").replace(/\b(risers?)\s+(?:and )?then\s+(?:a\s+)?(sub ?drop)/gi, "$1 into a $2");   // (v318) one sound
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
  VOX318 = { track: /\btrack|tracking|follows? the (?:subject|person)|تتب[عّ]|يتب[عّ]|تعق[بّ]/i.test(text), which: null, subj: null,   // (v318)
    border: BORDER318.test(text), shadow: SHADOW318.test(text), parallax: PARA318.test(text), sounds: SOUNDS318.test(text) };
  CLAIM318.clear(); Q359 = quotesIn(text);
  // (v375) "what's in this clip", "حلل المقطع", "استبدل ما في المقطع": the window that shows everything in it
  if (INSIDE375.test(text)) return { cards: [{ title: t("mate.inside375"), run: () => openHere375() }], missed: [] };
  // (v370) "split the picture into layers", "فكك الصورة إلى طبقات": opens the tool on the picked clip (else the one under the playhead)
  if (SPLIT370.test(text)) return { cards: [{ title: t("mate.split370"), run: () => { if (!editor.selection.length) { const p = editor.project, at = playerRef.current?.clock.t ?? 0; const c = p.tracks.flatMap((x) => x.clips).find((x) => x.type === "media" && !x.adjust && p.assets[x.asset]?.kind !== "audio" && at >= x.start && at < x.start + x.dur); if (c) editor.select([c.id]); } ui.set((u) => ({ rail: "stock", panelOpen: true, sub: { ...u.sub, stock: "split" } })); } }], missed: [] };
  // (v380) scenes from one take, and the ready layouts — each one card for the whole sentence
  { const one = (title: string, run: () => unknown) => ({ cards: [{ title, run: () => run() as void }], missed: [] }), q = Q359.join(" ").trim(), bare = text.replace(/[«"“][^»"”]*[»"”]/g, " ");   // (v389: a title in quotes — "Make your film" — is not a request)
    if (SCENES380.test(bare)) return one(t("mate.scenes380"), async () => { const m = await import("./ui/Scenes380"); m.ASK380.idea = text.slice(0, 400); ui.set((u) => ({ rail: "stock", sub: { ...u.sub, stock: "scenes380" }, panelOpen: true })); window.dispatchEvent(new Event("nooi-sc380")); });
    const lay = LAY380.find(([, re]) => re.test(bare)); if (lay) return one(t("lay380." + lay[0]), async () => { const m = await import("./layouts380"); await (lay[0] === "reel" ? m.compareReel380() : lay[0] === "talk" ? m.talk380() : lay[0] === "laptop" ? m.laptop380() : lay[0] === "words" ? m.words380(q || undefined) : m.fashion380(lay[0], undefined, lay[0] === "outfit" && q ? q.replace(/\s*[·|]\s*/g, ", ") : undefined)); }); }
  // (v378) other camera angles, closer pieces at the pauses, the stock library — read from the whole sentence ("from the side and from above")
  if (!Q359.length) { const ids = ANG378.filter(([, re]) => re.test(text)).map((x) => x[0]), more = /(?:more|other|another|different|new|multiple|several) (?:camera )?angles?|multi[- ]?cam(?:era)? (?:look|from)|زوايا (?:أخرى|جديدة|مختلفة|متعددة|أكثر)|زاوية (?:أخرى|جديدة|مختلفة)/i.test(text);
    if (/(?:cut|switch|alternate|jump) (?:between|to) (?:wide and )?close[- ]?ups?|(?:two|2)[- ]camera (?:look|feel)|punch[- ]?ins? (?:at|on) (?:the )?(?:pauses|sentences)|(?:بدّ?ل|نوّ?ع|انتقل) بين (?:ال)?لقطات|كأنها? كاميرتان|لقطات قريبة عند (?:ال)?(?:وقفات|توقف)/i.test(text)) return { cards: [{ title: t("mate.close378"), run: async () => { const { closeUps378, videoClip378 } = await import("./angles378"); const c = videoClip378(); const n = c ? await closeUps378(c.id) : 0; toast(n > 0 ? t("ag378.freeDone", { n }) : t("ag378.tooShort"), n > 0 ? "ok" : "info"); } }], missed: [] };
    if (more || (ids.length > 0 && !(ids.length === 1 && ids[0] === "top" && !/angle|زاوية/i.test(text)) && /\bangles?\b|\bshots?\b|\bview\b|camera|\b(?:show|film|see) (?:it|me|him|her|them|the)|زاوية|زوايا|لقطة|لقطات|كاميرا|صوّ?ره/i.test(text) && !/drone|aerial|درون|من السماء|طائرة/i.test(text) && !ORBIT331.test(text) && !CINE331.test(text)))
      return { cards: [{ title: t("mate.angles378"), run: () => { PICK378.ids = ids.length ? ids : ["close", "profile"]; ui.set((u) => ({ rail: "stock", sub: { ...u.sub, stock: "angles378" }, panelOpen: true })); window.dispatchEvent(new Event("nooi-ang378")); } }], missed: [] };
    const sk = text.match(/(?:stock|free) (?:videos?|footage|clips?|photos?|pictures?|images?) (?:of|about|for|showing) (.{2,60})|(?:مقاطع|فيديوهات|لقطات|صور) (?:جاهزة|مجانية|من المكتبة) (?:عن|لـ?|تظهر|فيها) ?(.{2,60})/i);
    if (sk) { const w = (sk[1] || sk[2]).replace(/[.،,!؟?]+$/, "").trim(); return { cards: [{ title: t("mate.stock378", { q: w }), run: () => { void import("./ui/Stock378").then((m) => { m.ASK378.q = w; ui.set((u) => ({ rail: "stock", sub: { ...u.sub, stock: "library378" }, panelOpen: true })); }); } }], missed: [] }; } }
  // (v369) "a layered scene: a train, two pines and a moon" — one card for the whole sentence (its commas are the scene's own list);
  // it opens Layered scene with the words filled in, where the price shows before anything is made
  { const m = LAYERED369.exec(text); if (m) { const what = text.slice(m.index + m[0].length).replace(/^[\s:،,\-–—]+(?:of|with|from|showing|فيه|فيها|من|عن|يظهر فيه|لـ?)?\s*/i, "").trim() || text.slice(0, m.index).trim();
    return { cards: [{ title: t("mate.layers369"), run: () => { ui.set((u) => ({ rail: "stock", panelOpen: true, sub: { ...u.sub, stock: "layers" }, ls369: what })); } }], missed: [] }; } }
  
  { const b = text.replace(/["“«][^"”»]*["”»]/g, " "); WANT331 = { drone: DRONE331.test(b), orbit: ORBIT331.test(b), zoom: ZOOM331.test(b), trans: TRANS331.test(b) || CINE331.test(b), look: CINE331.test(b), done: false, sounds: false }; }
  THEME320 = /\bdark\b|night mode|داكن|ليلي/i.test(text) ? "dark" : /\blight (?:background|theme|mode)\b|bright background|خلفية فاتحة|فاتح/i.test(text) ? "light" : null;
  // (v319) a vertical video from wide footage fills the frame (the person kept in the picture) — unless blurred bars were asked for
  FIT319 = /\bvertical\b|portrait|9[:/]16|\breels?\b|tiktok|\bshorts?\b|\bhorizontal\b|landscape|16[:/]9|\bsquare\b|1[:/]1|4[:/]3|3[:/]2|21[:/]9|ultra ?wide|cinemascope|سينما سكوب|عمودي|طولي|ريلز|تيك ?توك|شورتس|أفقي|افقي|مربع/i.test(text) && !/blurr?(?:ed|y)? background|black bars|fill the frame|خلفية ضبابية|خلفية مموهة|الأشرطة السوداء|الاشرطة السوداء|املأ الإطار|املأ الاطار/i.test(text);
  const parts = steps285(text);
  for (const part of parts.length ? parts : [text]) { let got = understandOne(part, t);
    // (v319) "and the sound effects" alone: the pieces bring their own sounds (VOX318.sounds); with none, a whoosh on every cut
    if (!got.length && SOUNDS318.test(part) && part.replace(SOUNDS318, "").replace(/[\s,.،و]|and|with|add|أضف|اضف|مع/gi, "").length < 4) got = [{ title: t("mate.sounds319"), late: 3, run: async () => { if (!editor.project.tracks.some((x) => x.kind === "audio" && x.clips.some((c) => c.type === "media" && /^sfx-/.test(editor.project.assets[(c as MediaClip).asset]?.name || "")))) await cutSounds(); } }];
    if (!got.length) missed.push(part); for (const c of got) if (!seen.has(c.title)) { seen.add(c.title); out.push(c); } }
  // (v359) the quoted words are the band's title / the hand-written line — not another plain title as well
  if (Q359.length && out.some((c) => c.title === t("mate.band359") || c.title.startsWith(t("mate.hand359")) || c.title.startsWith(t("mate.behind359")))) { const dup = new Set(Q359.map((q) => t("mate.addTitle", { text: q.slice(0, 60) }))); for (let i = out.length - 1; i >= 0; i--) if ([...dup].some((d) => out[i].title === d || out[i].title.startsWith(d + " · "))) out.splice(i, 1); }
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
/** (v323) where the film ends: the pictures, and the full-frame scenes the agents put after them (a product promo) — the music,
 * the end sound and a subscribe button "at the end" go there, not at the end of the footage */
export function filmEnd323(p: C.Project): number {
  return Math.max(0, ...p.tracks.filter((tr) => tr.kind === "video").flatMap((tr) => tr.clips).map((c) => c.start + c.dur),
    ...p.tracks.filter((tr) => tr.kind === "text").flatMap((tr) => tr.clips).filter((c) => (c as { scene323?: boolean }).scene323).map((c) => c.start + c.dur));
}
/** (v372) music made here for the film, by its mood: as long as the film, under it from 0, its beats on the ruler */
const MOODW372: [string, RegExp][] = [["luxury", /luxur|premium|elegant|product film|فخم|فاخر|أنيق|انيق|راقي/i], ["pianoviolin", /piano|violin|بيانو|كمان/i], ["epic", /epic|heroic|ملحم/i], ["cinematic", /cinematic|سينمائ/i], ["lofi", /lo-?fi|لو ?-?فاي/i], ["tension", /tension|suspense|تشويق|توتر/i], ["happy", /happy|cheerful|مبهج|سعيد|فرح/i], ["upbeat", /upbeat|energetic|حماس/i], ["corporate", /corporate|business|شركات/i], ["calm", /calm|relax|soft music|هادئ|هادي/i]];
export const moodOf372 = (s: string) => (MOODW372.find(([, r]) => r.test(s)) || [])[0];
export async function makeMusic372(mood: string): Promise<boolean> {
  const p = editor.project, end = filmEnd323(p) || Math.max(0, ...p.tracks.filter((tr) => tr.kind !== "audio").flatMap((tr) => tr.clips).map((c) => c.start + c.dur)), secs = end || 30, m = C.MOODS.find((x) => x.id === mood) || C.MOODS[0], s = C.compose(m.id, secs, 1);
  const [{ renderScore }, { encodeWav }] = await Promise.all([import("./media/synth"), import("./engine/wav")]), r = await importFiles([new File([encodeWav(await renderScore(s.notes, s.dur))], `${ui.get().lang === "ar" ? m.ar : m.en} ${s.bpm}bpm.wav`, { type: "audio/wav" })], null, (x) => A.addAssets([x])), a = r.assets[0] && (editor.project.assets[r.assets[0].id] || r.assets[0]); if (!a) return false;
  const c = A.addAsset(a, 0); if (!c) return false; A.run("music", (q) => { const k = C.findClip(q, c.id)?.clip; if (k && k.type === "media") { if (end && k.start + k.dur > end + 0.02) { k.dur = end - k.start; k.fadeOut = Math.min(1.2, k.dur / 6); } } q.beats = s.beats.filter((b) => !end || b <= end); }); return true;
}
export function placeMusic(): boolean {
  const used = onTimeline(); const a = Object.values(editor.project.assets).filter((x) => x.kind === "audio" && !used.has(x.id)).sort((x, y) => (y.duration || 0) - (x.duration || 0))[0];
  if (!a) return false;
  const vis = filmEnd323(editor.project);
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
// (v335) arched titles: the plain texts bent on an arc (a rainbow, or a smile for "smile / upward / للأعلى")
const bare320s335 = (s: string) => s.replace(/["“«][^"”»]*["”»]/g, " ");
export const ARC335 = /\barch(?:ed)?\b|curved (?:text|title|words?)|(?:text|title|words?) on an arc|rainbow (?:text|title)|مقو[ّ]?س|منحن[يى] (?:ال)?(?:نص|عنوان)|(?:نص|عنوان|كلام|كتابة)\S* منحن|على شكل قوس|نص قوسي/i;
export function arcTexts335(s: string): number {
  let n = 0; const v = /smile|upward|ends up|ابتسامة|للأعلى|لفوق/i.test(s) ? -0.6 : 0.6; const picked = new Set(editor.selection);
  A.run("arch the text", (p) => { const all = p.tracks.flatMap((tr) => tr.clips).filter((c) => c.type === "text" && !(c as C.TextClip).motion) as C.TextClip[];
    for (const c of all.some((c) => picked.has(c.id)) ? all.filter((c) => picked.has(c.id)) : all) { c.style.arc = v; n++; } });
  return n;
}
// sound effects by their names (nooi's own, made on the device)
const SFXW313: [string, string[]][] = [
  // (v318) the explainer's desk sounds (before "glitch" / "impact", which share words)
  ["static", ["radio static", "static noise", "تشويش الراديو", "تشويش راديو", "تشويش إذاعي"]], ["crackle", ["vinyl crackle", "crackle", "خشخشة"]], ["paper", ["paper rustle", "paper sound", "page flip", "page turn", "crumple", "حفيف ورق", "حفيف الورق", "صوت ورق", "صوت الورق", "تقليب الصفحات", "تقليب الورق", "طي الورق"]],
  ["scribble", ["scribble sound", "marker sound", "pencil sound", "pen sound", "pen scratch", "صوت القلم", "خربشة", "صوت التظليل", "احتكاك القلم"]], ["projector", ["projector", "slide projector", "آلة عرض", "الة عرض", "جهاز العرض", "تكتكة"]],
  ["thud", ["thud", "soft impact", "soft thud", "ضربة مكتومة", "هبوط ناعم"]], ["subdrop", ["sub drop", "subdrop", "ضربة عميقة"]], ["roomtone", ["room tone", "roomtone", "هدوء الغرفة", "صوت الغرفة"]],
  ["crowd", ["crowd", "people talking", "people's voices", "voices of people", "murmur", "chatter", "حشد", "همهمة", "أصوات الناس", "اصوات الناس", "صوت الناس", "ضجيج الناس", "زحمة الناس"]], ["laugh", ["laugh", "laughing", "haha", "ضحك", "ضحكة", "قهقهة"]], ["applause", ["applause", "clapping", "clap", "تصفيق"]], ["impact", ["impact", "boom", "vine boom", "bass drop", "ارتطام", "بوم"]],
  ["swoosh", ["swoosh", "سووش"]], ["pop", ["pop", "فرقعة"]], ["ding", ["ding", "bell", "رنين", "جرس"]], ["click", ["click", "نقرة"]],
  ["riser", ["riser", "تصاعد"]], ["glitch", ["glitch", "تشويش"]], ["beep", ["beep", "censor", "bleep", "صفارة"]], ["shutter", ["shutter", "camera click", "camera sound", "غالق", "صوت كاميرا", "صوت الكاميرا", "صوت التصوير", "تصوير كاميرا"]],
  ["typing", ["typing", "keyboard", "كيبورد", "صوت كتابة", "صوت الكتابة", "صوت الكيبورد", "صوت الطباعة", "صوت آلة كاتبة", "صوت الآلة الكاتبة", "typewriter sound", "typewriter keys"]], ["scratch", ["record scratch", "scratch", "vinyl scratch", "خدش أسطوانة", "خدش", "سكراتش"]], ["rewind", ["rewind", "tape rewind", "ترجيع", "إرجاع الشريط", "ريوايند"]], ["coin", ["coin", "cash", "عملة"]], ["success", ["success", "win", "نجاح", "فوز"]], ["error", ["error", "fail", "خطأ", "فشل"]], ["heartbeat", ["heartbeat", "heart beat", "نبض القلب", "دقات القلب"]]];
export const sfxOf313 = (s: string) => SFXW313.find(([, w]) => w.some((x) => /^[a-z ]+$/i.test(x) ? new RegExp("\\b" + x + "\\b", "i").test(s) : s.includes(x)))?.[0] || null;
const SOUNDW313 = /\b(?:sound|sfx|sound effect)\b|صوت|مؤثر صوتي/i;
/** (v368) a real sound asked for in words: "rain sound", "the sound of a door closing", «صوت مطر»، «صوت خطوات على الثلج» */
export function libOf368(text: string): Snd | null {
  const t = text.replace(/["“«][^"”»]*["”»]/g, " "); let m = /\bsounds? of (?:an? |the |some )?([a-z' ]{3,50})/i.exec(t) || /\b((?:[a-z']+ ){1,4})(?:sounds?|sfx|noise|ambience)\b/i.exec(t) || /(?:صوت|أصوات|اصوات|مؤثر صوتي)\s+([\u0600-\u06FF ]{2,50})/.exec(t);
  if (!m) return null; const q = m[1].replace(/\b(?:at|on every|under|over|in the|for the|on the (?:first|second|third|last)|to the)\b.*$/i, "").replace(/\s(?:في النهاية|في البداية|تحت|عند|على (?:المقطع|اللقطة|كل|الفيديو)|طوال|للمقطع|للفيديو)[\s\S]*$/, "");
  return libFind(q, true)[0] || null;
}
/** "add rain sound" asks for the sound only — not the rain effect too (unless an effect is named) */
const onlySound368 = (t: string) => SOUNDW313.test(t) && !!libOf368(t) && !/(?<!sound )\beffect|تأثير|مؤثر(?! صوتي)/i.test(t);
export async function addLib368(s: Snd, where: "end" | "start" | "here" | "whole", clip?: "first" | "last" | number | null): Promise<boolean> {
  const vis = filmEnd323(editor.project), all = [...mainPics318()].sort((a, b) => a.start - b.start), c = clip == null ? null : clip === "last" ? all[all.length - 1] : clip === "first" ? all[0] : all[Math.min(clip, all.length - 1)];
  const whole = where === "whole" && vis > 0, secs = c ? (s.loop ? c.dur : s.d > c.dur ? c.dur : undefined) : whole ? Math.min(600, vis) : undefined;
  const f = await libFile(s.id, secs); if (!f) { toast(i18n.t("snd.offline"), "warn"); return false; }
  const x = await A.addMade(f, { kind: "sound", at: c ? c.start : whole || where === "start" ? 0 : where === "end" && vis > 0 ? Math.max(0, vis - s.d) : A.now() });
  if (x && s.loop) A.run("sound level", (p) => { const k = C.findClip(p, x.id)?.clip; if (k?.type === "media") k.volume = 0.5; }); return !!x;
}
/** (v316) the Social motion graphics asked for by name — a subscribe button, a follow card, a like burst… — at the end, the start
 *  or the playhead; a quoted word fills the graphic's own text. Returns where it starts. */
const SOC316: [string, RegExp, string | null][] = [["so-chat", /\bchat (?:messages?|bubbles?)\b|\btext messages?\b|\bdms?\b|رسائل دردشة|رسائل|محادثة|دردشة/i, "m"], ["so-subscribe", /\bsubscribe\b|اشتراك|اشترك/i, "label"], ["so-follow", /\bfollow (?:card|button|me)\b|بطاقة متابعة|زر (?:ال)?متابعة|تابعني/i, "name"],
  ["so-like", /\blike (?:burst|button|animation)\b|\blikes\b|زر (?:ال)?إعجاب|زر (?:ال)?اعجاب|لايك/i, null], ["so-comment", /\bcomment (?:bubble|box)\b|فقاعة تعليق|تعليق(?!\s*(?:ال)?صوتي)(?!ات)/i, "text"],
  ["so-swipe", /\bswipe up\b|اسحب للأعلى|اسحب للاعلى/i, "label"], ["so-notify", /\bnotification\b|إشعار|اشعار/i, "title"],
  ["so-live", /\blive (?:badge|sign|tag)\b|شارة (?:بث )?مباشر|بث مباشر/i, "label"], ["so-handle", /\b(?:my )?handle\b|\busername\b|اسم الحساب|حسابي|يوزر/i, "handle"],
  ["so-rating", /\bstar rating\b|\bstars? review\b|تقييم بالنجوم|نجوم التقييم/i, "label"], ["so-poll", /\bpoll\b|تصويت|استفتاء/i, "q"]];
export function social316(tpl: string, props: Record<string, unknown>, where: "end" | "start" | "here"): number | null {
  const T = templateOf(tpl); if (!T) return null; const p = editor.project;
  const vis = filmEnd323(p);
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

// ================= (v318) a Vox-style explainer: the subject found, cut out and followed; drawings that point at it
// The person is found on this device (the cut-out's person finder), followed by the tracker (v277), and every drawing that is
// "on the subject" — a label with its arrow, a circle — follows it. Nothing is sent anywhere; no graphics card on the server.
interface Subj318 { clip: string; box: [number, number, number, number]; tracked: boolean; found: boolean }
let VOX318: { track: boolean; which: Place317 | null; subj: Promise<Subj318 | null> | null; border?: boolean; shadow?: boolean; parallax?: boolean; sounds?: boolean } = { track: false, which: null, subj: null };
const mainPics318 = () => (mainTrack(editor.project)?.clips || []).filter((c) => isPic(c)).sort((a, b) => a.start - b.start) as MediaClip[];
function clipAt318(w: Place317 | null, def: "first" | "second" | "last" = "first"): MediaClip | null {
  const cs = mainPics318(); if (!cs.length) return null;
  if (typeof w === "number") return cs[Math.min(w, cs.length - 1)]; if (w === "last") return cs[cs.length - 1]; if (w === "first") return cs[0];
  return def === "last" ? cs[cs.length - 1] : def === "second" && cs.length > 1 ? cs[1] : cs[0];
}
const idxOf318 = (c: MediaClip | null) => { const cs = mainPics318(); const i = c ? cs.findIndex((x) => x.id === c.id) : -1; return i < 0 ? 0 : i; };

const BORDER318 = /paper cut-?outs?|white (?:border|outline|edge)|sticker look|قصاص|قصاصة|قصاصات|حدود بيضاء|حد أبيض|حد ابيض|إطار أبيض|اطار ابيض/i;
const SHADOW318 = /\b(?:drop )?shadows?\b|(?<![\u0600-\u06FF])(?:ال)?(?:ظل|ظلال)(?![\u0600-\u06FF])/i;
const PARA318 = /parallax|2\.5 ?d|3d depth|depth effect|بارالاكس|عمق ثلاثي|عمق مجسم|العمق الثلاثي/i;
const SOUNDS318 = /sound effects|\bsfx\b|\bwith (?:the )?sounds?\b|المؤثرات الصوتية|مؤثرات صوتية|الصوتيات|مع الأصوات|مع الصوت|johnny|جوني|\bvox\b|فوكس/i;
const HAND318 = /hand-?held|camera in (?:a|the) hand|kept moving|constant(?:ly)? (?:camera )?shake|كاميرا محمولة|كاميرا يدوية|اهتزاز (?:الكاميرا )?(?:اليدوي|الخفيف|المستمر)|اهتزاز يدوي/i;
const JOHNNY318 = /johnny ?harris|جوني ?هاريس|جوني ?هارس/i;
/** (v318) a sound at a moment, only when the sentence asks for the sounds (or a style that has them) */
async function snd318(id: string, at: number) { if (VOX318.sounds) await sfxAt313At(id, at); }

let FIT319 = false;
let THEME320: string | null = null;   // (v320) "dark" / "light" said once is for every scene of the sentence
/** (v319) an overlay (a highlight, drawn lines) goes on a shot no full-frame piece (a map, a counter, the headlines) took */
function free319(w: Place317 | null, pref: ("first" | "second" | "last")[]): MediaClip | null {
  if (w != null) return clipAt318(w); const cs = mainPics318(); const order = [...pref.map((x) => clipAt318(null, x)), ...cs].filter(Boolean) as MediaClip[];
  return order.find((c) => !CLAIM318.has(c.id)) || order[0] || null;
}
const w317for318 = (w: Place317 | null): Place317 => w ?? "here";
/** (v318) full-frame pieces (a map, a headline montage, a counter) each take a shot of their own when none was named */
const CLAIM318 = new Set<string>();
function claim318(pref: ("first" | "second" | "last")[]): MediaClip | null {
  const cs = mainPics318(); if (!cs.length) return null; const order = [...pref.map((w) => clipAt318(null, w)), ...cs].filter(Boolean) as MediaClip[];
  const c = order.find((x) => !CLAIM318.has(x.id)) || order[0]; CLAIM318.add(c.id); return c;
}
/** (v318) a quiet sound bed under the whole video (a slide projector, vinyl crackle, room tone): the sound placed end to end, softly */
export async function bed318(id: string): Promise<boolean> {
  const fx = SFX.find((x) => x.id === id); if (!fx) return false; const vis = Math.max(0, ...editor.project.tracks.filter((x) => x.kind === "video").flatMap((x) => x.clips).map((c) => c.start + c.dur)); if (vis <= 0) return false;
  for (let at = 0; at < vis - 0.05; at += fx.sec) await sfxAt313At(id, at);
  A.run("sound bed", (p) => { for (const tr of p.tracks) if (tr.kind === "audio") for (const c of tr.clips) { if (c.type !== "media" || !/^sfx-/.test(p.assets[(c as MediaClip).asset]?.name || "") || !(p.assets[(c as MediaClip).asset]?.name || "").includes(id)) continue; (c as MediaClip).volume = 0.35; if (c.start + c.dur > vis) c.dur = Math.max(0.05, vis - c.start); } });
  return true;
}
/** the subject: its clip, where the person is (or the middle of the picture), followed through the clip when tracking was asked */
export function subj318(): Promise<Subj318 | null> {
  if (VOX318.subj) return VOX318.subj;
  VOX318.subj = (async () => {
    const c = clipAt318(VOX318.which); if (!c) return null; const { subjectBox, trackClip } = await import("./media/track");
    const got = await subjectBox(editor.project, c); const box: [number, number, number, number] = got || [0.36, 0.26, 0.28, 0.48];
    let tracked = false; const a = editor.project.assets[c.asset];
    if (VOX318.track && a?.kind === "video") { try {
      // the upper body: a face and shoulders have the most texture to follow
      const tb: [number, number, number, number] = got ? [box[0] + box[2] * 0.15, box[1], box[2] * 0.7, Math.min(box[3], box[2] * 1.1)] : box;
      const path = await trackClip(editor.project, c, tb); A.run("track the subject", (p) => { const f = C.findClip(p, c.id); if (f?.clip.type === "media") (f.clip as MediaClip).track = path; }); tracked = true;
    } catch { tracked = false; } }
    return { clip: c.id, box, tracked, found: !!got };
  })();
  return VOX318.subj;
}
/** a point of the subject's box (fractions inside the box) → where it is in the frame, in % */
function subjPt318(s: Subj318, fu: number, fv: number): [number, number] {
  const p = editor.project, f = C.findClip(p, s.clip); if (!f || f.clip.type !== "media") return [50, 45];
  const c = f.clip as MediaClip, [X, Y] = C.srcToFrame(c, p.assets[c.asset], p.width, p.height, s.box[0] + s.box[2] * fu, s.box[1] + s.box[3] * fv, 0);
  return [Math.max(3, Math.min(97, (X + 0.5) * 100)), Math.max(3, Math.min(97, (Y + 0.5) * 100))];   // (frame fractions from the centre)
}
/** a motion graphic over one clip for its whole length, its props filled, following the subject when asked */
function mo318(tpl: string, props: Record<string, unknown>, clip: MediaClip, follow = false): string | null {
  const m = A.addMotion(tpl, clip.start); if (!m) return null;
  A.run("graphic", (q) => { const b = C.findClip(q, m.id)?.clip as (C.TextClip & { motion?: { props: Record<string, unknown> } }) | undefined; if (!b) return;
    b.dur = Math.max(0.5, clip.dur); if (b.motion) Object.assign(b.motion.props, props); if (follow) b.follow = { clip: clip.id }; });
  editor.select([]); return m.id;
}
/** cut the person out of the subject clip: a copy on the track above shows only the person; the picture under it is quietened
 * (less colour, a little darker and softer), so the subject stands off the background like a cut-out on paper */
export async function cutout318(t: T): Promise<boolean> {
  const c0 = clipAt318(VOX318.which); if (!c0) return false; let id = "";
  A.run("cut out the subject", (p) => { const f = C.findClip(p, c0.id); if (!f || f.clip.type !== "media") return; const m = f.clip as MediaClip;
    const copy = JSON.parse(JSON.stringify(m)) as MediaClip; copy.id = C.uid("c"); copy.muted = true; copy.effects = []; copy.track = null; for (const k of Object.keys(copy.keyframes)) if (k.startsWith("fx.")) delete (copy.keyframes as Record<string, unknown>)[k];
    const tr = C.addTrack(p, "video"); C.addClip(p, copy, tr.id); id = copy.id;
    m.color = { ...m.color, saturation: -0.75, exposure: -0.12 };
    if (!m.effects.some((e) => e.type === "blur")) m.effects.push({ id: C.uid("e"), type: "blur", enabled: true, params: { amount: 0.35 } }); });
  const copy = id ? C.findClip(editor.project, id)?.clip as MediaClip | undefined : undefined; if (!copy) return false;
  const { cutClip } = await import("./ui/Backdrop"); const ok = await cutClip(t, copy); if (!ok) return false;
  // (v318) 2.5D: the person drifts closer faster than the picture behind (parallax); a paper cut-out: a torn white border and a
  // shadow that slides as the camera moves — copies of the cut-out filled white / black, just under it
  A.run("cut-out look", (p) => {
    const fc = C.findClip(p, id), fm = C.findClip(p, c0.id); if (!fc || !fm || fc.clip.type !== "media" || fm.clip.type !== "media") return; const cut = fc.clip as MediaClip, base = fm.clip as MediaClip, d = Math.max(0.2, cut.dur), s0 = cut.transform.scale || 1;
    const kk = (a: number, b: number) => [{ t: 0, v: a, ease: "linear" as const }, { t: d, v: b, ease: "linear" as const }];
    if (VOX318.parallax) { base.keyframes.scale = kk(s0 * 1.08, s0 * 1.12) as typeof base.keyframes.scale; cut.keyframes.scale = kk(s0 * 1.08, s0 * 1.24) as typeof cut.keyframes.scale; cut.keyframes.x = kk((cut.transform.x || 0) - 0.008, (cut.transform.x || 0) + 0.012) as typeof cut.keyframes.x; }
    let at = p.tracks.findIndex((x) => x.id === fc.track.id) + 1;
    const twin = (fx: { type: string; amount: number }[], tune: (c: MediaClip) => void) => { const c = JSON.parse(JSON.stringify(cut)) as MediaClip; c.id = C.uid("c"); c.muted = true; c.effects = fx.map((e) => ({ id: C.uid("e"), type: e.type, enabled: true, params: { amount: e.amount } })); tune(c); const tr = C.addTrack(p, "video", at++); C.addClip(p, c, tr.id); };
    if (VOX318.border) twin([{ type: "silWhite", amount: 1 }], (c) => { const k = 1.035; c.transform.scale = (c.transform.scale || 1) * k; if (c.keyframes.scale) c.keyframes.scale = c.keyframes.scale.map((q) => ({ ...q, v: q.v * k })); });
    if (VOX318.border || VOX318.shadow) twin([{ type: "silBlack", amount: 1 }, { type: "blur", amount: 0.6 }], (c) => { c.opacity = 0.38;
      const dx = (q: number) => q + 0.012, dy = (q: number) => q + 0.02; const x0 = c.transform.x || 0, y0 = c.transform.y || 0;
      c.keyframes.x = (c.keyframes.x?.length ? c.keyframes.x.map((q, i, a) => ({ ...q, v: dx(q.v) + 0.01 * (i / Math.max(1, a.length - 1)) })) : kk(x0 + 0.008, x0 + 0.02)) as typeof c.keyframes.x;   // the shadow slides as the camera moves
      c.keyframes.y = (c.keyframes.y?.length ? c.keyframes.y.map((q) => ({ ...q, v: dy(q.v) })) : kk(y0 + 0.02, y0 + 0.02)) as typeof c.keyframes.y; });
  });
  await snd318("thud", copy.start + 0.05);
  return true;
}
/** (v357) the clip a "lines" request is for: the picked video, else the main-track video whose file name says what it is, else for a
 * person the first clip where the device finds one, for a car the first clip where it doesn't, else the clip under the playhead */
async function clip357(kind: "person" | "car", taken?: string, which?: "first" | "last" | number | null): Promise<MediaClip | null> {
  const p = editor.project, vids = mainPics318().filter((c) => p.assets[c.asset]?.kind === "video" && c.id !== taken), sel = A.sel1();
  // the clip the words name ("on the second clip", «في المقطع الأخير») comes first
  if (which != null) { const all = [...mainPics318()].sort((a, b) => a.start - b.start); const c = typeof which === "number" ? all[Math.min(which, all.length - 1)] : which === "last" ? all[all.length - 1] : all[0]; if (c && p.assets[c.asset]?.kind === "video" && c.id !== taken) return c; }
  if (sel?.type === "media" && p.assets[(sel as MediaClip).asset]?.kind === "video" && sel.id !== taken) return sel as MediaClip;
  const re = kind === "car" ? /car|auto|vehicle|drive|driving|road|سيار|عربي/i : /man|woman|person|people|thobe|girl|boy|رجل|امرأة|شخص|بنت|ولد/i;
  const byName = vids.find((c) => re.test(p.assets[c.asset]?.name || "")); if (byName) return byName;
  const { subjectBox } = await import("./media/track");
  for (const c of vids) { const b = await subjectBox(p, c, { fast: true }).catch(() => null); const person = !!b && b[2] * b[3] > 0.02; if ((kind === "person") === person) return c; }
  const at = vids.find((c) => editor.playhead >= c.start && editor.playhead < c.start + c.dur); return at || vids[0] || null;
}
/** a motion graphic on its own text track placed right UNDER a given track (drawn after the clips below it, before that track) */
function moUnder357(tpl: string, props: Record<string, unknown>, clip: MediaClip, aboveTrack: string | null, follow = false, xy?: [number, number]): string | null {
  const m = A.addMotion(tpl, clip.start); if (!m) return null;
  A.run("lines", (q) => { const f = C.findClip(q, m.id); if (!f) return; const b = f.clip as C.TextClip & { motion?: { props: Record<string, unknown> } };
    b.dur = Math.max(0.5, clip.dur); if (b.motion) Object.assign(b.motion.props, props); if (follow) b.follow = { clip: clip.id }; if (xy) { b.transform.x = xy[0]; b.transform.y = xy[1]; }
    if (aboveTrack) { const i = q.tracks.findIndex((x) => x.id === aboveTrack); if (i >= 0) { f.track.clips = f.track.clips.filter((x) => x.id !== b.id); if (!f.track.clips.length) q.tracks = q.tracks.filter((x) => x.id !== f.track.id);
      const j = q.tracks.findIndex((x) => x.id === aboveTrack); const tr = C.addTrack(q, "text", j + 1); tr.clips.push(b); } } });
  editor.select([]); return m.id;
}
/** (v357) lines behind the person: the person is cut out onto a track above (on this device), and speed lines from where the person
 * stands are drawn between the picture and the cut-out — the lines pass behind the person, in front of the background */
const LAST357: { person?: string } = {};
export async function linesBehind357(t: T, style: "speed" | "flow" | "orbit" = "speed", which?: "first" | "last" | number | null): Promise<string | null> {
  const c0 = await clip357("person", undefined, which); if (!c0) return null; LAST357.person = c0.id; let id = "", trId = "";
  A.run("cut out the person", (p) => { const f = C.findClip(p, c0.id); if (!f || f.clip.type !== "media") return; const copy = JSON.parse(JSON.stringify(f.clip)) as MediaClip; copy.id = C.uid("c"); copy.muted = true; copy.track = null; copy.twin = c0.id; copy.fillBg = undefined;
    const tr = C.addTrack(p, "video"); C.addClip(p, copy, tr.id); id = copy.id; trId = tr.id; });
  const copy = id ? C.findClip(editor.project, id)?.clip as MediaClip | undefined : undefined; if (!copy) return null;
  const { cutClip } = await import("./ui/Backdrop"); const ok = await cutClip(t, copy).catch(() => false);
  if (!ok) { A.run("undo cut", (p) => { const f = C.findClip(p, id); if (f) { f.track.clips = f.track.clips.filter((x) => x.id !== id); if (!f.track.clips.length) p.tracks = p.tracks.filter((x) => x.id !== f.track.id); } }); return null; }
  const { subjectBox } = await import("./media/track"); const b = await subjectBox(editor.project, c0, { fast: true }).catch(() => null) || [0.35, 0.2, 0.3, 0.6];
  const [X, Y] = C.srcToFrame(c0, editor.project.assets[c0.asset], editor.project.width, editor.project.height, b[0] + b[2] / 2, b[1] + b[3] * 0.4, 0);
  const tpl = style === "flow" ? "ln-flow" : style === "orbit" ? "ln-orbit" : "ln-speed";
  const props = style === "speed" ? { cx: Math.max(0, Math.min(1, X + 0.5)), cy: Math.max(0, Math.min(1, Y + 0.5)), hole: 0.18, glow: true } : style === "orbit" ? { cx: X + 0.5, cy: Y + 0.5 } : {};
  return moUnder357(tpl, props, c0, trId, false);
}
/** (v357) lines that move with the car: the car is followed through its clip (its middle, or the box already picked in Tracking),
 * then light trails are put on it pointing back from the way it moves, following the tracked car */
export async function linesCar357(t: T, taken?: string): Promise<string | null> {
  const c = await clip357("car", taken); if (!c) return null; const p = editor.project, a = p.assets[c.asset]; if (!a) return null;
  if (!c.track?.pts?.length) {
    const { trackClip } = await import("./media/track");
    // (v357) the car is found first (the vision AI, on the clip's first frame); without it, the middle of the picture as before
    const { objectBox357 } = await import("./media/track");
    const box: [number, number, number, number] = c.track?.box || (api.online && api.me.signedIn ? await objectBox357(editor.project, c, "car").catch(() => null) : null) || [0.32, 0.36, 0.36, 0.3];
    try { const path = await trackClip(editor.project, c, box); A.run("track the car", (q) => { const f = C.findClip(q, c.id); if (f?.clip.type === "media") (f.clip as MediaClip).track = path; }); } catch { toast(t("mate.trackFail"), "info"); return null; }
  }
  const m = C.findClip(editor.project, c.id)?.clip as MediaClip | undefined; const pts = m?.track?.pts || []; if (!m || pts.length < 2) return null;
  const W = p.width, H = p.height, at = (k: number) => C.srcToFrame(m, a, W, H, pts[k][1], pts[k][2], pts[k][0]);
  const [x0, y0] = at(0), [x1, y1] = at(Math.min(pts.length - 1, Math.max(1, Math.round(pts.length * 0.5))));
  const ang = Math.round((Math.atan2((y1 - y0) * H, (x1 - x0) * W) * 180) / Math.PI);
  return moUnder357("ln-trail", { angle: Math.abs(x1 - x0) + Math.abs(y1 - y0) < 0.01 ? 0 : ang, glow: true }, m, null, true, [x0, y0]);
}
/** (v319) a vertical video from wide footage: every clip that would leave black bars is enlarged to fill the frame, and moved so the
 * person in it (found on the device) stays in the picture — a short is never a strip between two black bars. A clip that moves
 * (a hand-held camera, a slow zoom) keeps its move, a little bigger so its edges never show. */
export async function fit319(): Promise<number> {
  const p0 = editor.project, ids = A.barClips(p0, null); if (!ids.length) return 0; const { subjectBox } = await import("./media/track");
  const cx: Record<string, number> = {};
  // (v319) where the person is, every clip at once, each given at most 8 s (a clip the device can't read stays centred)
  const t0 = performance.now();
  await Promise.all(ids.map(async (id) => { const f = C.findClip(editor.project, id); if (f?.clip.type !== "media") return; try {
    const b = await Promise.race([subjectBox(editor.project, f.clip as MediaClip, { fast: true }), new Promise<null>((r) => setTimeout(() => r(null), 8000))]);
    if (b && b[2] * b[3] > 0.02) cx[id] = b[0] + b[2] / 2; } catch { /* the middle */ } }));
  console.info("agents: fill the frame", ids.length, "clips,", Object.keys(cx).length, "people found,", Math.round(performance.now() - t0), "ms");
  A.run("fill the frame", (q) => { for (const id of ids) { const f = C.findClip(q, id); if (!f || f.clip.type !== "media") continue; const c = f.clip as MediaClip, a = q.assets[c.asset]; if (!a) continue;
    const aw = a.w || q.width, ah = a.h || q.height, cw = aw * (1 - c.transform.crop[0] - c.transform.crop[2]), ch = ah * (1 - c.transform.crop[1] - c.transform.crop[3]);
    const k = Math.min(q.width / cw, q.height / ch), rw = q.width / cw, rh = q.height / ch, moving = !!(c.keyframes.x?.length || c.keyframes.y?.length || c.keyframes.rotation?.length);
    const need = Math.max(rw, rh) / Math.min(rw, rh) * (moving ? 1.06 : 1.0);
    const ks = c.keyframes.scale, lo = ks?.length ? Math.min(...ks.map((z) => z.v)) : c.transform.scale || 1, f2 = Math.max(1, need / lo);
    if (ks?.length) for (const z of ks) z.v = Math.round(z.v * f2 * 1000) / 1000; c.transform.scale = Math.round((ks?.length ? (c.transform.scale || 1) * f2 : need) * 1000) / 1000;
    const s = ks?.length ? Math.min(...ks.map((z) => z.v)) : c.transform.scale, bw = (cw * k * s) / q.width, bh = (ch * k * s) / q.height;
    // the person in the middle, as far as the picture still covers the frame
    const room = Math.max(0, (bw - 1) / 2 - (moving ? 0.02 : 0)), want = cx[id] != null ? -(cx[id] - 0.5) * bw : 0, dx = Math.max(-room, Math.min(room, want)) - (c.transform.x || 0);
    c.transform.x = Math.round(((c.transform.x || 0) + dx) * 1000) / 1000; if (c.keyframes.x?.length) for (const z of c.keyframes.x) z.v = Math.round((z.v + dx) * 1000) / 1000;
    const roomY = Math.max(0, (bh - 1) / 2); c.transform.y = Math.max(-roomY, Math.min(roomY, c.transform.y || 0)); } });
  return ids.length;
}
/** (v320) a product-promo scene: over a clip of the video (when one is named, or "over the video"), else as its own full-frame
 * scene after everything on the timeline (scenes asked in one sentence follow each other) */
export function promo320(tpl: string, props: Record<string, unknown>, where: Place317 | "over" | null, dur?: number): number | null {
  const T = templateOf(tpl); if (!T) return null; const p = editor.project, pics = mainPics318();
  if (pics.length && where != null) { const w = where === "over" ? "video" : where; const at = motionAt317(tpl, { ...props, theme: "none" }, w as Place317); return at; }
  const at = C.duration(p), m = A.addMotion(tpl, at); if (!m) return null;
  // its own scene never shows a black frame: a scene made to sit over the video gets the soft light background
  const own = { ...props }; if (own.theme == null && T.fields.some((f) => f.k === "theme" && f.def === "none")) own.theme = "light";
  A.run("promo scene", (q) => { const b = C.findClip(q, m.id)?.clip as (C.TextClip & { motion?: { props: Record<string, unknown> } }) | undefined; if (!b) return; b.dur = Math.max(1, dur || T.dur); (b as { scene323?: boolean }).scene323 = true; if (b.motion) Object.assign(b.motion.props, own); });
  editor.select([]); return at;
}
const imgs320 = () => Object.values(editor.project.assets).filter((a) => a.kind === "image").sort((a, b) => a.createdAt - b.createdAt).map((a) => a.id);
const PR320: [string, RegExp][] = [
  ["pr-prompt", /prompt (?:box|bar)|typing (?:box|prompt)|types? (?:itself|the prompt)|ai prompt|search bar types|مربع (?:الكتابة|الأوامر|البحث|ذكاء)|يكتب نفسه|مربع يكتب|شريط (?:الكتابة|الأوامر)/i],
  ["pr-building", /building(?:\.\.\.|…)? steps|build(?:ing)? progress|loading steps|steps that tick|خطوات (?:البناء|التحميل|الإنشاء|التجهيز)|جار[يٍ] البناء/i],
  ["pr-click", /cursor (?:clicks?|presses?|taps?)|mouse click|clicks? (?:a|the) button|مؤشر (?:يضغط|ينقر)|ضغطة (?:زر|المؤشر)|نقرة المؤشر|يضغط (?:على )?(?:ال)?زر/i],
  ["pr-wordlist", /rolling (?:word )?list|word list|list that rolls|scrolling words|قائمة (?:كلمات|متدحرجة|تتدحرج)|كلمات تتدحرج|كلمات تمر/i],
  ["pr-tabs", /chapter tabs|tabs (?:at|along) the bottom|section tabs|progress tabs|تبويبات|أقسام (?:أسفل|تحت) الفيديو|شريط الفصول/i],
  ["pr-toast", /success (?:toast|message|pop-?up)|toast|تنبيه (?:نجاح|تم)|رسالة نجاح|إشعار نجاح/i],
  ["pr-cards", /floating (?:ui )?cards|cards (?:floating|in 3d)|3d (?:ui )?cards|بطاقات (?:عائمة|تطفو|ثلاثية)/i],
  ["pr-laptop", /laptop|macbook|monitor mock|computer screen|لابتوب|حاسوب|شاشة (?:كمبيوتر|حاسوب)/i],
  ["pr-compare", /raw (?:vs\.?|versus|and) edited|before (?:and|&|vs\.?) after (?:the )?edit|خام (?:و|مقابل) ?معد[ّ]?ل|قبل وبعد التعديل/i],
  ["pr-blob", /\bmascot\b|\bblob\b|cute (?:character|creature)|تميمة|فقاعة (?:لطيفة|ملونة)|شخصية لطيفة|كائن لطيف/i],
  ["pr-dashboard", /dashboard|analytics panel|stats panel|لوحة (?:بيانات|تحكم|الإحصاءات|إحصاءات)/i],
  ["pr-inline", /pictures? between (?:the )?words|images? between (?:the )?words|صور[ةه]? بين الكلمات/i],
  ["pr-listicle", /numbered list|listicle|top \d+ list|قائمة مرقمة|ليستة|عد[ّ]? (?:الأساليب|العناصر)/i],
  ["pr-orb", /glowing (?:orb|sphere|ball)|\borb\b|كرة (?:متوهجة|مضيئة|ملونة)/i],
  // (v359) the AI edit shown as it happens (a timeline under the picture, a card, Generate, a new layer); faces in sliding strips
  ["pr-aiedit", /ai edit(?:ing)? (?:in action|timeline|ui|interface)|editing timeline (?:ui|animation|under)|show(?:ing)? the (?:ai )?edit(?:ing)?|timeline (?:ui|animation) (?:under|below)|تعديل (?:بالذكاء|ذكي) (?:أثناء العمل|على الخط الزمني)|واجهة (?:ال)?مونتاج|خط زمني (?:متحرك|تحت الفيديو)/i],
  ["mk-slide", /mask slide|face strips|faces? in strips|strips? of faces|face collage|sliding faces|قناع منزلق|شرائح (?:ال)?وجوه|وجوه (?:في|ب)شرائح|كولاج (?:ال)?وجوه|وجوه منزلقة/i],
  // (v335) photos bursting toward the camera
  ["pr-burst", /(?:photos?|pictures?|images?) (?:burst|fly(?:ing)?|explod\w*|rush\w*) (?:toward|towards|at|into|to) (?:the )?(?:camera|lens|viewer)|photo burst|picture burst|صور (?:تندفع|تطير|تنفجر) (?:نحو|باتجاه|إلى|الى) (?:ال)?(?:كاميرا|عدسة|مشاهد)|انفجار (?:ال)?صور/i],
  // (v325) motion design pieces
  ["pm-morph", /shape morph(?:ing|s)? (?:through|into|between) (?:ui|the ui|states|screens)|ui morph|morphing ui|one shape (?:that )?(?:morphs|becomes|changes)|button (?:that )?morphs|شكل واحد يتحول|تحول (?:بين )?(?:الواجهات|عناصر الواجهة)|زر يتحول/i],
  ["pm-kinetic", /kinetic (?:type|typography|text)|type (?:show ?reel|animation)|bold words? (?:on|to) the beat|word per beat|طباعة حركية|كلمات (?:على|مع) الإيقاع|كلمة (?:لكل|مع كل) (?:نبضة|إيقاع)|نص حركي جريء/i],
  ["pm-phone", /phone (?:app )?demo|app (?:demo|walkthrough) on (?:a|the) phone|mobile app (?:demo|walkthrough)|iphone mock|عرض تطبيق (?:على|في) (?:ال)?(?:هاتف|جوال|موبايل)|جوال يعرض التطبيق|شرح التطبيق على الجوال/i],
  ["pm-race", /bar (?:chart )?race|racing bars|race chart|ranking (?:race|over time)|سباق (?:الأعمدة|الاعمدة|البيانات)|أعمدة تتسابق|اعمدة تتسابق|ترتيب يتغير مع الوقت/i],
  ["pm-flow", /(?:flow ?chart|diagram|workflow|process|pipeline) (?:that )?(?:builds|draws|animat)|animated (?:diagram|flow ?chart|workflow)|how it works diagram|مخطط (?:يبني|يرسم|متحرك|انسيابي)|رسم (?:تخطيطي|بياني) متحرك|كيف يعمل (?:بمخطط|في مخطط)/i],
  ["pm-particles", /particles? (?:form|forming|make|making|assemble|become|spell)|word (?:made )?(?:of|from) particles|جزيئات (?:تشك[ّ]?ل|تكو[ّ]?ن|تصنع|تتجم[ّ]?ع)|كلمة من (?:ال)?جزيئات|ذرات تشكل/i],
  ["pm-photos", /photos? (?:land|fly|flying|thrown|stack|pile)|photo stack|polaroids?|صور (?:تهبط|تطير|تتكدس|متراكمة|بولارويد)|كومة صور/i],
  ["pm-code", /code (?:that )?(?:types|typing|editor)|typing code|code editor|terminal (?:output|that prints)|programming (?:scene|animation)|كود (?:يكتب|يُكتب|يعمل)|محرر (?:ال)?كود|شاشة برمجة|طرفية/i]];
const MOOD320: [string, RegExp][] = [["surprised", /surprised|shocked|متفاجئ|مندهش/i], ["curious", /curious|thinking|فضولي|يفكر/i], ["sleepy", /sleepy|tired|نعسان|متعب/i], ["angry", /angry|mad|غاضب|زعلان/i], ["love", /love|in love|حب|محب/i], ["happy", /happy|سعيد|فرحان/i]];
/** (v320) a whole product promo from one sentence: the prompt typing, the build steps, the dashboard, the click, the success, the name */
export function promoFilm320(name: string, ask: string, lang: string): number {
  const ar = lang === "ar"; const out = [
    ["pr-prompt", { text: ask || (ar ? "اصنع موقعاً حديثاً لمشروعي" : "Build a modern website for my project"), label: ar ? "ماذا سنصنع اليوم؟" : "What are we creating today?" }, 4.5],
    ["pr-building", { title: ar ? "جارٍ البناء" : "Building" }, 4],
    ["pr-dashboard", {}, 4.5],
    ["pr-click", { label: ar ? "ابدأ الآن" : "Get started", after: ar ? "تم!" : "You're in" }, 3.5],
    ["pr-toast", { text: ar ? "تم الإطلاق بنجاح" : "Launched successfully" }, 2.5],
    ["in-logo", { brand: name || "nooi", tag: ar ? "ابدأ اليوم" : "Start today" }, 3]] as [string, Record<string, unknown>, number][];
  let n = 0; for (const [tpl, pr, d] of out) if (promo320(tpl, pr, null, d) != null) n++; return n;
}
/** (v318) a rack focus: the shot starts blurred and comes into focus while it pushes in slowly */
export function rack318(ids: string[]): number {
  let n = 0; A.run("rack focus", (p) => { for (const id of ids) { const f = C.findClip(p, id); if (f?.clip.type !== "media") continue; const c = f.clip as MediaClip, d = Math.max(0.3, c.dur), e = C.uid("e");
    c.effects.push({ id: e, type: "blur", enabled: true, params: { amount: 0 } }); (c.keyframes as Record<string, unknown>)["fx." + e] = [{ t: 0, v: 1.4, ease: "easeOut" }, { t: Math.min(1.3, d * 0.6), v: 0, ease: "easeOut" }];
    const s = c.transform.scale || 1; c.keyframes.scale = [{ t: 0, v: s * 1.0, ease: "linear" }, { t: d, v: s * 1.12, ease: "linear" }] as typeof c.keyframes.scale; n++; } });
  return n;
}
/** (v318) headlines cut on the beat, 6–8 frames each, one word held in the middle — the newspaper match cut */
export async function matchCut318(qs: string[], at: number): Promise<number> {
  const list = qs.length < 4 ? [...qs, ...qs] : qs, step = 0.24; const T0 = C.TEXT_TEMPLATES.find((x) => x.id === "title") || C.TEXT_TEMPLATES[0]; const fonts = ["Playfair Display", "Times New Roman", "Oswald", "Merriweather", "Georgia"];
  A.run("headline match cut", (p) => { const a = at, b = at + list.length * step; const tr = p.tracks.find((x) => x.kind === "text" && !x.clips.some((c) => c.start < b && c.start + c.dur > a)) || C.addTrack(p, "text");
    list.forEach((q, i) => { const c = C.textClip(q.slice(0, 80), a + i * step, { dur: step, style: C.textStyle0({ ...(T0.style as Partial<C.TextStyle>), font: fonts[i % fonts.length], weight: 800, size: 0.07, color: "#141414", box: { color: "#fbf6ea", opacity: 1, pad: 0.35, radius: 0 } }), animIn: { type: "none", dur: 0 }, animOut: { type: "none", dur: 0 } });
      c.transform.rotation = ((i * 37) % 5) - 2; C.addClip(p, c, tr.id); }); });
  for (let i = 0; i < list.length; i++) await sfxAt313At("shutter", at + i * step);
  editor.select([]); return list.length;
}
/** (v318) an animated map over a clip: a route between two places, or a zoom to one */
export async function map318(places: { en: string; ar: string }[], clip: MediaClip | null, ar: boolean, note: string): Promise<boolean> {
  const { mapReady318 } = await import("./motion/maps318"); await mapReady318();
  const nm = (x: { en: string; ar: string }) => (ar && x.ar ? x.ar : x.en);
  const at = clip ? clip.start : A.now(), tpl = places.length >= 2 ? "mp-route" : "mp-place", props: Record<string, unknown> = places.length >= 2 ? { from: nm(places[0]), to: nm(places[1]), note } : { place: places[0] ? nm(places[0]) : (ar ? "الرياض" : "Riyadh"), title: note };
  const m = A.addMotion(tpl, at); if (!m) return false;
  A.run("map", (q) => { const b = C.findClip(q, m.id)?.clip as (C.TextClip & { motion?: { props: Record<string, unknown> } }) | undefined; if (!b) return; if (clip) b.dur = Math.max(0.5, clip.dur); if (b.motion) Object.assign(b.motion.props, props); });
  editor.select([]); await snd318("paper", at); return true;
}
/** a voice for a clip's sound (radio, telephone, robot…) — on the voice-over, the music, or every sound */
const VOICE318: [string, RegExp][] = [["radio", /radio|walkie|راديو|لاسلكي|إذاعة|اذاعة/i], ["telephone", /tele?phone|phone call|phone voice|هاتف|تلفون|تليفون|مكالمة/i], ["robot", /robot|روبوت|آلي/i],
  ["megaphone", /megaphone|loudspeaker|bullhorn|مكبر صوت|مكبّر صوت|ميكروفون المظاهرات/i], ["deep", /deep voice|صوت عميق|صوت خشن/i], ["chipmunk", /chipmunk|سنجاب/i], ["underwater", /underwater voice|تحت الماء/i],
  ["monster", /monster voice|صوت وحش/i], ["alien", /alien voice|صوت فضائي/i], ["echo", /echo voice|صوت صدى/i], ["hall", /big hall voice|صوت قاعة/i]];
export function voice318(id: string, target: "music" | "voice" | "all"): number {
  const p = editor.project; let n = 0; const isVoice = (c: MediaClip) => { const a = p.assets[c.asset]; return !!a && (!!(a as { script?: string }).script || /voice|narrat|\bvo\b|تعليق|صوت|راوي/i.test(a.name)); };
  const aud = p.tracks.filter((tr) => tr.kind === "audio").flatMap((tr) => tr.clips).filter((c) => c.type === "media") as MediaClip[];
  let list = target === "music" ? aud.filter((c) => !isVoice(c) && c.dur >= 3) : target === "voice" ? aud.filter(isVoice) : aud;
  if (!list.length && target !== "music") list = mainPics318().filter((c) => p.assets[c.asset]?.hasAudio !== false && !c.muted);
  if (!list.length) list = aud;
  A.run("voice: " + id, (q) => { for (const c of list) { const f = C.findClip(q, c.id); if (f?.clip.type !== "media") continue; const m = f.clip as MediaClip; m.afx = { eq: [0, 0, 0], comp: false, ...(m.afx || {}), voice: id }; n++; } });
  return n;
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
export async function sfxAt313(id: string, where: "end" | "start" | "here", clip?: "first" | "last" | number | null): Promise<boolean> {
  const fx = SFX.find((x) => x.id === id); if (!fx) return false; const f = await sfxFile(id); if (!f) return false;
  const p = editor.project, vis = filmEnd323(p);
  let at = where === "start" ? 0 : where === "end" && vis > 0 ? Math.max(0, vis - fx.sec) : A.now();
  // (v357) "a crowd sound on the fourth clip": from that clip's start, no longer than the clip
  if (where === "here" && clip != null) { const all = [...mainPics318()].sort((a, b) => a.start - b.start); const c = typeof clip === "number" ? all[Math.min(clip, all.length - 1)] : clip === "last" ? all[all.length - 1] : all[0];
    if (c) { await A.addMade(f, { kind: "sound", dur: Math.min(fx.sec, c.dur), at: c.start }); return true; } }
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
const TR_SYN312: [string, string[]][] = [
  // (v334) the reference ads' cuts, by the words people use for them
  ["focusPull", ["focus pull", "pull focus", "rack focus transition", "سحب التركيز", "تغيير التركيز"]], ["flareBurst", ["light burst", "flare transition", "lens flare transition", "انفجار ضوئي", "انتقال وهج", "وهج ضوئي"]],
  ["filmFlash", ["film flash", "flash frame", "overexposed", "overexpose", "ومضة فيلم", "ومضة بيضاء"]], ["discFlip", ["coin flip", "coin transition", "disc flip", "قلب العملة", "عملة تدور"]],
  ["smokeT", ["smoke transition", "smoke wipe", "انتقال دخان", "انتقال بالدخان", "بالدخان"]], ["archUp", ["arch wipe", "arch transition", "مسح بقوس", "انتقال قوس", "قوس يصعد"]],
  ["filmStrip", ["film strip", "filmstrip", "شريط فيلم", "شريط الأفلام"]], ["passBy", ["pass-by", "pass by", "passing in front", "foreground wipe", "عبور أمام الكاميرا", "يمر أمام الكاميرا"]],
  ["punchCut", ["punch-in cut", "punch cut", "قطع بتقريب", "قطع مع تقريب"]], ["styleFlick", ["style flicker", "style flash", "وميض الأساليب", "تبدل الأساليب"]],
  ["blurSlideU", ["blur slide", "blurred slide", "انزلاق ضبابي"]], ["glowWipe", ["glow wipe", "colour glow wipe", "color glow wipe", "مسح بتوهج", "مسح متوهج"]],
  // (v318) connected transitions: the next shot pushes the last one out (an explainer's moves), and a plain slide
  ["pushL", ["connected", "continuous transition", "seamless transition", "match transition", "push transition", "متصلة", "متصل", "مترابطة", "انتقال دفع", "انتقالات دفع"]], ["slideL", ["slide transition", "sliding transition", "انتقال انزلاق", "انتقالات انزلاق", "انتقالات منزلقة"]],
  ["zoomIn", ["zoom transition", "zoom cut", "zoom-in transition", "انتقال تقريب", "انتقال زووم", "انتقال بالتقريب", "انتقال بالزووم"]], ["black", ["dip to black", "fade to black", "through black", "بالأسود", "للأسود", "عبر الأسود"]], ["white", ["dip to white", "fade to white", "بالأبيض", "للأبيض"]],
  ["fade", ["crossfade", "cross fade", "cross-fade", "dissolve", "fade", "mix", "تلاشي", "تلاشٍ", "ذوبان", "مزج", "تداخل", "اختفاء"]]];
function trSyn312(s: string) { const id = TR_SYN312.find(([, w]) => has(s, ...w))?.[0]; return id ? C.TRANSITIONS.find((x) => x.id === id) || null : null; }
function byName(s: string, list: { id: string; en: string; ar: string }[]): { id: string; en: string; ar: string } | null {
  let best: { id: string; en: string; ar: string } | null = null, len = 0;
  const dz = (y: string) => y.replace(/[\u064B-\u0652]/g, ""), s2 = dz(s);   // (v318) «تسرب ضوئي» finds «تسرّب ضوئي»
  for (const x of list) for (const n0 of [x.en.toLowerCase(), x.ar]) { const n = dz(n0); if (n.length >= 3 && n.length > len && s2.includes(n)) { best = x; len = n.length; } }
  return best;
}
const PROMO_RE320 = /product promo|app promo|saas (?:promo|video)|launch video|promo for my (?:app|product|website|site)|إعلان (?:تطبيق|منتج رقمي|منصة|موقع)|فيديو إطلاق|فيديو تعريفي (?:لل)?(?:تطبيق|منصة)/i;

// (v331) a cinematic edit from one sentence: "a drone shot from the sky, zoom shots and orbit shots with transitions, make it cinematic".
// Each shot gets its own camera move (the first comes down from the sky, the last pulls back to reveal, the rest take the moves asked
// for in turn), the cuts get cinematic transitions in turn, the picture gets the film bars and a film look, and — when asked — real
// sounds: the AI engine's sound effects for each move (wind high in the sky, a whoosh as the camera circles, a hit on the crash zoom),
// or nooi's own when the engine can't make them now.
const DRONE331 = /\bdrone\b|\baerial\b|bird'?s[- ]eye|from the sky|from above|fly(?:ing)?[- ]over|درون|من السماء|لقطة جوية|لقطات جوية|تحليق|من الأعلى|من فوق/i;
const ORBIT331 = /\borbit(?:ing|al)?\b|(?:circular|circling|360|arc|round) (?:shots?|camera|moves?)|camera (?:circles|circling|goes around|moves around)|لقطات? دائرية|لقطة 360|حركة دائرية|حركات دائرية|الكاميرا تدور|تدور الكاميرا|تلف الكاميرا|الكاميرا تلف/i;
const ZOOM331 = /zoom shots?|\bzooms\b|push[- ]?ins?|dolly|crash zoom|لقطات زو+م|لقطات تقريب|زو+م|دفع للأمام|تقريب سريع/i;
const CINE331 = /cinematic|movie[- ]like|film look|سينمائ|سنمائ|سينمائية|كالأفلام|مثل الأفلام/i;
const REAL331 = /real(?:istic)? (?:sounds?|audio)|sounds? (?:real|realistic)|sound design|true sounds?|أصوات? حقيقي|اصوات? حقيقي|صوت واقعي|أصوات واقعية|اصوات واقعية|مؤثرات حقيقية|تصميم صوت/i;
const TRANS331 = /transitions?|تنقلات|انتقالات|انتقال|تنقل/i;
export const MOVE331: Record<string, string> = {};
let WANT331 = { drone: false, orbit: false, zoom: false, trans: false, look: false, done: false, sounds: false };
export function cine331(want: { drone: boolean; orbit: boolean; zoom: boolean; trans: boolean; look: boolean }): number {
  const p = editor.project, main = (mainTrack(p)?.clips || []).filter((c) => isPic(c)).sort((a, b) => a.start - b.start); if (!main.length) return 0;
  const mid: string[] = []; if (want.orbit) mid.push("orbit"); if (want.zoom) mid.push("dollyIn"); if (want.drone) mid.push("droneOver"); if (want.orbit) mid.push("orbitR"); if (want.zoom) mid.push("crashZoom");
  if (!mid.length) mid.push("dollyIn", "orbit", "droneOver");
  main.forEach((c, i) => { const mv = i === 0 && (want.drone || main.length > 2) ? "droneDown" : i === main.length - 1 && main.length > 2 ? "reveal" : mid[(i - (want.drone || main.length > 2 ? 1 : 0)) % mid.length]; MOVE331[c.id] = mv; A.applyMotion(mv, c.id); });
  if (want.trans && main.length > 1) { const TR = ["crossZoom", "whipL", "leakT", "zoomIn", "whipR", "fade", "zoomSpin"]; main.slice(0, -1).forEach((c, i) => { A.run("transition", (q) => C.addTransition(q, c.id, TR[i % TR.length], 0.5)); }); }
  if (want.look) { for (const c of main) { A.run("look", (q) => { const f = C.findClip(q, c.id)?.clip as MediaClip | undefined; if (!f) return; const has = (id: string) => (f.effects || []).some((e) => e.type === id);
      if (!has("letterbox")) (f.effects = f.effects || []).push({ id: C.uid("e"), type: "letterbox", enabled: true, params: { amount: 1 } });
      if (!has("vignette")) f.effects.push({ id: C.uid("e"), type: "vignette", enabled: true, params: { amount: 0.35 } }); }); }
    const look = C.LOOKS.find((l) => l.id === "teal") || C.LOOKS[0];
    if (look) for (const c of main) A.run("look", (q) => { const f = C.findClip(q, c.id)?.clip as MediaClip | undefined; if (f) f.color = { ...C.color0(), ...look.set }; }); }
  return main.length;
}
// a sound for each shot's move: the AI engine first (its realistic sound effects), nooi's own when it can't make them now
const SND331: Record<string, [string, string, number, "start" | "cut" | "bed"]> = {
  droneDown: ["Strong wind rushing past a drone descending from high in the sky, deep air rumble, realistic", "wind", 0.55, "bed"],
  droneOver: ["Wind and distant city ambience heard from a drone flying high over a city, realistic", "wind", 0.45, "bed"],
  orbit: ["A fast cinematic whoosh as the camera circles around, realistic air movement", "whoosh", 0.8, "cut"],
  orbitR: ["A fast cinematic whoosh as the camera circles around, realistic air movement", "whoosh", 0.8, "cut"],
  dollyIn: ["A slow rising cinematic swell building tension, airy", "swell", 0.7, "cut"],
  crashZoom: ["A punchy cinematic impact with a deep boom", "impact", 0.9, "start"],
  reveal: ["A deep cinematic brass hit with a long rumbling tail", "braam", 0.85, "start"],
};
/** (v371) on while an AI agent's sentence is carried out: nothing that costs credits is made for it */
export const FREE371 = { on: false };
async function aiSfx331(prompt: string, dur: number): Promise<File | null> {
  try { const j = await api.startJob({ kind: "sfx", prompt, dur: Math.max(1, Math.min(10, Math.round(dur))), title: "Sound · " + prompt.slice(0, 40) }) as { id: string; status: string; url?: string };
    let r: { status: string; url?: string } = j; for (let i = 0; i < 60 && r.status !== "done" && r.status !== "failed"; i++) { await new Promise((x) => setTimeout(x, 2500)); r = await api.job(j.id).catch(() => r) as typeof r; }
    if (r.status !== "done" || !r.url) return null; const b = await (await fetch(r.url)).blob(); return new File([b], prompt.slice(0, 30) + ".mp3", { type: b.type || "audio/mpeg" }); } catch { return null; }
}
export async function realSounds331(): Promise<{ ai: number; own: number }> {
  const p = editor.project, main = (mainTrack(p)?.clips || []).filter((c) => isPic(c)).sort((a, b) => a.start - b.start); let ai = 0, own = 0, engineOk = !!api.me.signedIn && !FREE371.on;
  for (const c of main) { const mv = MOVE331[c.id] || "orbit", [prompt, fallback, vol, when] = SND331[mv] || SND331.orbit;
    const fx = SFX.find((x) => x.id === fallback)!, len = when === "bed" ? Math.max(1.5, c.dur) : fx.sec;
    const at = when === "cut" ? Math.max(0, c.start - (fallback === "swell" ? 0 : 0.35)) : c.start;
    let f: File | null = engineOk ? await aiSfx331(prompt, len) : null; if (f) ai++; else { engineOk = false; f = await sfxFile(fallback); own++; }
    if (!f) continue; const sc = await A.addMade(f, { kind: "sound", dur: when === "bed" ? len : undefined, at: fallback === "swell" ? Math.max(0, c.start + c.dur - fx.sec) : at });
    if (sc) A.run("sound level", (q) => { const x = C.findClip(q, sc.id)?.clip as MediaClip | undefined; if (x) { x.volume = vol; if (when === "bed") { x.fadeIn = Math.min(0.8, len / 4); x.fadeOut = Math.min(0.8, len / 4); } } }); }
  editor.select([]); return { ai, own };
}
const bareQ0 = (x: string) => x.replace(/["“«][^"”»]*["”»]/g, " ");
// (v359) the AI edit of a part of a clip, by what is asked (the panel opens filled in; the price is shown there first)
const INSIDE375 = /\bwhat(?:'?s| is| are)?\b[^.]{0,24}\b(?:in|inside)\b (?:this|the|my) (?:clip|video|picture|photo|image|sound)|\banaly[sz]e (?:this|the|my) (?:clip|video|picture|photo|image|sound)|\breplace (?:something|things|what'?s) (?:in|inside)\b|(?:ماذا|ما|وش|ايش|إيش|شو) (?:يوجد |الموجود |فيه |بداخل |داخل |في |اللي في |الذي في )+(?:هذا |هذه )?(?:ال)?(?:مقطع|فيديو|صورة|صوت|لقطة)|حلل (?:لي )?(?:هذا |هذه )?(?:ال)?(?:مقطع|فيديو|صورة|صوت|لقطة)|(?:استبدل|غي[ّ]?ر) (?:ما|الذي|اللي|شي(?:ء|ئاً|ئا)) (?:في|بداخل|داخل) (?:ال)?(?:مقطع|فيديو|صورة|لقطة)/i;
const SPLIT370 = /\b(?:split|separate|break|take apart|turn)\b[^.]{0,40}\b(?:in)?to layers\b|\blayeri[sz]e\b|(?:فك[ّ]?ك|افصل|قس[ّ]?م|حو[ّ]?ل)[^.]{0,40}(?:إلى|الى|ل) ?(?:ال)?طبقات|فصل الطبقات|كل عنصر (?:في|ب)? ?طبقة/i;
const LAYERED369 = /\b(?:layered (?:scene|shot|collage)|parallax (?:scene|collage)|multi-?plane scene)\b|(?:مشهد|لقطة) (?:بـ?|من |متعدد ال|متعددة ال)?(?:ال)?طبقات|كولاج (?:متحرك|بعمق|بطبقات)/i;
let Q359: string[] = [];   // the quotes of the whole request (a step may have lost them to the step before)
// (v378) another camera angle / closer pieces / the stock library, by their words
const ANG378: [string, RegExp][] = [
  ["profile", /side (?:view|angle|shot)|from the side|in profile|من الجانب|زاوية جانبية|لقطة جانبية/i], ["over", /over[- ]the[- ]shoulder|من (?:فوق|خلف) الكتف/i], ["top", /top[- ](?:down|view|shot)|overhead|bird'?s[- ]eye|لقطة علوية|زاوية علوية|من الأعلى/i],
  ["low", /low[- ]angle|from below|زاوية منخفضة|من الأسفل/i], ["wide", /(?:wide|establishing) (?:shot|angle)|لقطة واسعة|زاوية واسعة/i], ["hidden", /from behind (?:the|a) (?:shelf|plant|door|object)|من خلف (?:ال)?(?:رف|نبتة|باب|شيء)/i], ["window", /through (?:the|a) window|من (?:خلال )?(?:ال)?نافذة|عبر النافذة/i], ["hands", /close[- ]?up (?:of|on) (?:the |his |her )?hands?|لقطة (?:قريبة )?لليد(?:ين)?/i], ["inside", /from inside (?:the|a) (?:bag|box|fridge|car)|من داخل (?:ال)?(?:حقيبة|صندوق|ثلاجة|سيارة)/i],
];
const SCENES380 = /(?:turn|make|convert|change) (?:this|the|my|it)?.{0,30}(?:into|as) (?:a |an )?(?:[\w-]+ ){0,3}(?:film|movie|scenes?|cinematic video)\b|(?:different|new|many|several|multiple) (?:scenes|places|locations|worlds)|(?:hybrid|scenes from (?:one|a) take)|(?:حوّ?ل|اجعل|اصنع).{0,30}(?:إلى|الى|كـ?|من)\s*(?:فيلم|مشاهد (?:مختلفة|متعددة|سينمائية|كثيرة))|(?:أماكن|مواقع|مشاهد) (?:مختلفة|متعددة|كثيرة)/i;
const LAY380: ["reel" | "talk" | "laptop" | "words" | "wall" | "outfit", RegExp][] = [
  ["reel", /before[- ](?:and|&)[- ]after (?:reel|video|layout|side)|original (?:and|vs\.?|versus) (?:the )?(?:final|result|edited)|(?:ريل|فيديو|تصميم) (?:ال)?قبل و ?(?:ال)?بعد|الأصل (?:و|مع|مقابل) ?النتيجة/i],
  ["talk", /(?:talking head|me|person|speaker) (?:with|and|below|under) (?:the )?(?:b-?roll|pictures|clips)|b-?roll (?:above|over|on top)|split (?:me|the speaker) (?:with|and) (?:b-?roll|pictures)|(?:المتحدث|المتكلم|الشخص) (?:تحت|أسفل|مع) (?:ال)?(?:صور|لقطات)|(?:ضع )?(?:ال)?(?:صور|لقطات) (?:فوق|أعلى) (?:ال)?(?:متحدث|متكلم)/i],
  ["laptop", /(?:on|inside|in) (?:a|the|my) (?:laptop|macbook)|laptop (?:screen|mock-?up)|(?:على|داخل|في) (?:شاشة )?(?:ال)?لاب ?توب/i],
  ["words", /(?:video|clip|footage) (?:inside|in|through) (?:the |big )?(?:words?|text|letters|title)|(?:الفيديو|المقطع) (?:داخل|خلال|في) (?:ال)?(?:كلمات|كلمة|حروف|نص|عنوان)/i],
  ["wall", /(?:wall|grid) of (?:poses|clones|me)|clone (?:wall|grid)|multiply (?:me|her|him|the person)|جدار (?:ال)?(?:وضعيات|نسخ|صور)|(?:كرّ?ر|ضاعف) (?:ال)?شخص/i],
  ["outfit", /outfits? (?:every|on (?:each|every)|per) beat|outfit (?:change|of the day) (?:video|template|reel)|(?:إطلالة|ملابس|لبس) (?:مع )?كل (?:نبضة|إيقاع)|فيديو (?:إطلالات|أزياء)/i],
];
export const PICK378: { ids: string[] } = { ids: [] };   // read by the Angles panel when it opens
const AE359: [string, RegExp][] = [
  ["place", /change (?:the )?(?:location|place|room|background|setting) (?:to|into)|(?:move|take) (?:him|her|them|the person) to|غي[ّ]?ر (?:ال)?(?:مكان|موقع|غرفة|خلفية) (?:إلى|الى|ل)|انقل(?:ه|ها)? (?:إلى|الى)/i],
  ["outfit", /change (?:his|her|their|the)? ?(?:outfit|clothes|clothing|shirt|sweater|jacket) (?:to|into)|put (?:him|her) in (?:a|an)|غي[ّ]?ر (?:ال)?(?:ملابس|لبس|ثوب|قميص|كنزة)(?:ه|ها)? (?:إلى|الى|ل)|ألبس(?:ه|ها)/i],
  ["view", /add (?:a |an )?(?:view|window) (?:of|with)|add to the view|أضف (?:إلى )?(?:ال)?(?:منظر|مشهد|إطلالة) /i],
  ["camera", /move the camera (?:with ai|ai)|ai camera move|حرك[ّ]? الكاميرا بالذكاء/i],
  ["light", /relight (?:with ai|the scene with ai)|ai relight|أعد (?:ال)?إضاءة بالذكاء/i],
  ["look", /make (?:the )?(?:whole )?(?:video|clip|picture) look like|غي[ّ]?ر (?:مظهر|شكل) (?:الفيديو|المقطع) (?:إلى|الى|ليصبح)/i],
  ["words", /edit (?:it|the clip|the video) with (?:ai|words)|عد[ّ]?ل (?:المقطع|الفيديو) بالذكاء/i],
];
/** (v359) words written by hand: a quoted line as a new text (the pen writes it), or the texts already there written by hand */
export function handwrite359(q: string[]): number {
  let n = 0; const at = A.now();
  if (q.length) { const T = C.TEXT_TEMPLATES.find((x) => x.id === "handwrite") || C.TEXT_TEMPLATES[0];
    A.run("hand-written words", (p) => { q.slice(0, 3).forEach((w, i) => { const c = C.textClip(w, at + i * 0.4, { dur: 3.5, style: C.textStyle0({ ...(T.style as Partial<C.TextStyle>) }), animIn: { type: "handwrite", dur: Math.min(2, 0.5 + w.length * 0.06) }, animOut: { type: "fade", dur: 0.3 }, template: T.id });
      c.transform.y = -0.25 + i * 0.16; C.addClip(p, c, freeTextTrack(p, at, at + 4).id); n++; }); }); editor.select([]); return n; }
  A.run("written by hand", (p) => { for (const tr of p.tracks) for (const c of tr.clips) { if (c.type !== "text" || (c as { motion?: unknown }).motion) continue; (c as C.TextClip).animIn = { type: "handwrite", dur: Math.min(2, 0.5 + (c as C.TextClip).text.length * 0.06) }; n++; } });
  return n;
}
/** (v359) a title behind the person: the person cut out onto a track above (on this device), the title on a track between */
export async function textBehind359(t: T, words: string, which?: "first" | "last" | number | null): Promise<string | null> {
  const c0 = await clip357("person", undefined, which); if (!c0) return null; let id = "", trId = "";
  A.run("cut out the person", (p) => { const f = C.findClip(p, c0.id); if (!f || f.clip.type !== "media") return; const copy = JSON.parse(JSON.stringify(f.clip)) as MediaClip; copy.id = C.uid("c"); copy.muted = true; copy.track = null;
    const tr = C.addTrack(p, "video"); C.addClip(p, copy, tr.id); id = copy.id; trId = tr.id; });
  const copy = id ? C.findClip(editor.project, id)?.clip as MediaClip | undefined : undefined; if (!copy) return null;
  const { cutClip } = await import("./ui/Backdrop"); const ok = await cutClip(t, copy).catch(() => false);
  if (!ok) { A.run("undo cut", (p) => { const f = C.findClip(p, id); if (f) { f.track.clips = f.track.clips.filter((x) => x.id !== id); if (!f.track.clips.length) p.tracks = p.tracks.filter((x) => x.id !== f.track.id); } }); return null; }
  // the title sits across the top of the person (the head and shoulders cover part of it), where the device finds the person
  const { subjectBox } = await import("./media/track"); const bx = await subjectBox(editor.project, c0, { fast: true }).catch(() => null);
  const yT = bx ? Math.max(-0.38, Math.min(0.3, C.srcToFrame(c0, editor.project.assets[c0.asset], editor.project.width, editor.project.height, bx[0] + bx[2] / 2, bx[1] + bx[3] * 0.12, 0)[1])) : -0.05;
  let tid = "";
  A.run("title behind the person", (q) => { const j = q.tracks.findIndex((x) => x.id === trId); if (j < 0) return; const tr = C.addTrack(q, "text", j + 1);
    const c = C.textClip(words, c0.start, { dur: c0.dur, style: C.textStyle0({ font: "Anton", weight: 900, size: 0.17, color: "#ffffff", align: "center" } as Partial<C.TextStyle>), animIn: { type: "wordRise", dur: 0.8 }, animOut: { type: "fade", dur: 0.3 } });
    c.transform.y = yT; tr.clips.push(c); tid = c.id; });
  editor.select([]); return tid || null;
}
/** (v359) the talking-head band: a tall frame, the wide video whole as a band across the middle, a title above it and a line under it */
export function band359(title: string, under: string): void {
  A.format("9:16");
  A.run("band layout", (p) => { p.background = "#000000"; for (const c of (mainTrack(p)?.clips || [])) { if (c.type !== "media") continue; const m = c as MediaClip; m.transform.scale = 1; m.transform.x = 0; m.transform.y = -0.04; m.fillBg = null; delete m.keyframes.scale; delete m.keyframes.x; delete m.keyframes.y; }
    const clips = (mainTrack(p)?.clips || []), a = clips.length ? Math.min(...clips.map((c) => c.start)) : 0, b = clips.length ? Math.max(...clips.map((c) => c.start + c.dur)) : 5;
    const add = (w: string, y: number, size: number, font: string) => { const c = C.textClip(w, a, { dur: Math.max(1, b - a), style: C.textStyle0({ font, weight: 800, size, color: "#ffffff", italic: y < 0, align: "center" } as Partial<C.TextStyle>), animIn: { type: "fade", dur: 0.3 }, animOut: { type: "fade", dur: 0.2 } }); c.transform.y = y; C.addClip(p, c, freeTextTrack(p, a, b).id); };
    if (title) add(title.toUpperCase(), -0.36, 0.05, "Archivo Black"); if (under) add(under.toUpperCase(), 0.3, 0.03, "Space Grotesk"); });
  editor.select([]);
}
function understandOne(text: string, t: T): Card[] {
  const s = text.toLowerCase().trim(); const cards: Card[] = []; if (!s) return cards;
  // (v320) words inside quotes are what the client wants written or typed — never commands ("find your desk", "Open the map", "Paper")
  // (v331) camera moves, cinematic transitions and real sounds as one plan; the rest of the step is read as usual
  { const dr = DRONE331.test(bareQ0(s)), orb = ORBIT331.test(bareQ0(s)), zm = ZOOM331.test(bareQ0(s)), cn = CINE331.test(bareQ0(s)), rl = REAL331.test(bareQ0(s)), tr = TRANS331.test(bareQ0(s));
    if ((dr || orb || (zm && (cn || tr || /لقطات|shots/i.test(s)))) || (cn && !/look|لون|فلتر/i.test(s)) || rl) {
      const out: Card[] = [];
      if (dr || orb || zm || cn) out.push({ title: t("mate.cine331", { moves: [dr && t("mate.cmDrone"), zm && t("mate.cmZoom"), orb && t("mate.cmOrbit")].filter(Boolean).join(" · ") || t("mate.cmAll") }) + (tr || cn ? " · " + t("mate.cmTrans") : ""), run: () => { if (WANT331.done) return; WANT331.done = true; const w = WANT331; cine331({ drone: w.drone || dr, orbit: w.orbit || orb, zoom: w.zoom || zm, trans: w.trans || tr || cn, look: w.look || cn }); }, late: true });
      if (rl || (cn && /sound|صوت|أصوات|اصوات/i.test(s))) out.push({ title: t("mate.real331"), run: async () => { if (WANT331.sounds) return; WANT331.sounds = true; const r = await realSounds331(); toast(r.ai ? t("mate.realAi", { n: r.ai }) : t("mate.realOwn", { n: r.own }), r.ai ? "ok" : "info"); }, late: 2 });
      const rest = text.replace(new RegExp([DRONE331, ORBIT331, ZOOM331, CINE331, REAL331, TRANS331].map((r) => r.source).join("|"), "gi"), " ").replace(/\b(?:shots?|make|something|with|and)\b|لقطات|لقطة|اصنع|حاجة|شيء|مع|اجعل|الاصوات|الأصوات/gi, " ").replace(/\s+/g, " ").trim();
      return [...out, ...(rest.length > 3 ? understandOne(rest, t) : [])];
    } }
  const bareQ = s.replace(/["“«][^"”»]*["”»]/g, " "), pr320hit = PROMO_RE320.test(bareQ) || PR320.some(([, re]) => re.test(bareQ));
  const all = has(s, ...PLURAL307), wch = whichAny317(s), V = (f: () => unknown) => onPics(all, f, false, wch), VT = (f: () => unknown) => onPics(all || has(s, "every cut", "each cut", "all cuts", "all the cuts", "كل قطع", "كل القطعات", "جميع القطعات"), f, true, wch);   // (v317) "on the last / second clip"
  const flip0 = /\bflip(?:ped)?\b|mirror (?:every|each|the|all|it|this|my)\b|\bmirrored\b|اعكس\S*\s+(?:\S+\s+){0,3}?[أا]فقي|اقلب|قلب أفقي|انعكاس أفقي/i.test(s);
  const loop0 = /\bloop(?:s|ing)?\b|seamless(?! transitions?)|يتكرر|تكرار لا نهائي|حلقة متكررة|حلقة لا نهائية|فيديو حلقة|(?<![\u0600-\u06FF])لوب(?![\u0600-\u06FF])|يعيد نفسه/i.test(s);
  if (has(s, "pause", "silence", "dead air", "صمت", "الصمت", "سكوت", "توقف")) {
    const min = num(s, 0.4);
    cards.push({ title: t("mate.pauses", { s: min }), run: async () => { const r = await quietRanges(min); if (!r.length) return; A.run("remove pauses", (p) => { for (const [x, y] of r) C.cutRange(p, x, y); }); } });
  }
  const cutOut319 = /\bcut (?:out|the person|him|her|them)\b|\bcut-?out\b|(?:قص|اقطع|قصّ)\s+(?:ال)?(?:شخص|متحدث|مقدم|خلفية|الخلفية)/i.test(s);
  if ((has(s, "split", "cut here") || word(s, "قص", "اقطع", "قصّ")) && !cutOut319 && !has(s, "split screen", "شاشة مقسومة", "تقسيم الشاشة") && !/beat|الإيقاع|الايقاع|إيقاع|ايقاع/.test(s)) cards.push({ title: t("mate.split"), run: need(A.split) });
  if (has(s, "teal", "orange", "تيل", "برتقالي")) cards.push({ title: t("mate.look", { name: nm(C.LOOKS, "teal") }), run: V(() => A.applyLook("teal")) });
  if (has(s, "warm", "دافئ")) cards.push({ title: t("mate.look", { name: nm(C.LOOKS, "warm") }), run: V(() => A.applyLook("warm")) });
  if (has(s, "black and white", "b&w", "mono", "أبيض وأسود", "ابيض واسود")) cards.push({ title: t("mate.fx", { name: nm(C.EFFECTS, "mono") }), run: V(() => A.applyEffect("mono")) });
  // (v325) a hand followed on the device; the clips over it (or the picked overlay) ride on it — they move, turn and grow with the hand
  if (/\b(?:track|follow)(?:s|ing)? (?:the |my |his |her |their )?(?:hand|fingers?|palm)\b|\bhand[- ]track|\bwith (?:the |my |his |her )?hand\b|\bon (?:the |my |his |her )?(?:hand|palm|finger)\b|(?:تتبع|تتبّع|يتبع|اتبع|تابع|تتابع)\s*(?:ال)?(?:يد|كف|إصبع|اصبع)|(?:يتحرك|تتحرك|حرك[هـها]*|يمشي|تمشي)\s*مع\s*(?:ال)?(?:يد|كف)|(?:على|فوق|في)\s*(?:ال)?(?:يد|كف|راحة اليد)(?![\u0621-\u064a])/i.test(s.replace(/hand[- ]?(?:held|drawn|written|made|writing)|handheld|مرسوم[ةه]? باليد|بخط اليد/gi, ""))) {
    const point = /finger|index|إصبع|اصبع|السبابة|سبابة/i.test(s) ? "index" : /thumb|إبهام|ابهام/i.test(s) ? "thumb" : /wrist|معصم/i.test(s) ? "wrist" : "palm";
    cards.push({ title: t("mate.hand325", { point: t("pro.hp." + point) }), run: async () => {
      const p0 = editor.project, sel = A.sel1(), isVid = (x: C.Clip | null | undefined) => !!x && x.type === "media" && p0.assets[(x as MediaClip).asset]?.kind === "video";
      const vids = p0.tracks.filter((k) => k.kind === "video").flatMap((k) => k.clips).filter(isVid) as MediaClip[];
      const host = (isVid(sel) && !(sel as MediaClip).follow ? sel : null) as MediaClip | null || vids.find((x) => !x.follow) || vids[0]; if (!host) return;
      const P = await import("./ui/Pro"); await P.trackHandOf(host.id, point as "palm" | "index" | "thumb" | "wrist");
      const h = C.findClip(editor.project, host.id); if (h?.clip.type !== "media" || (h.clip as MediaClip).track?.kind !== "hand") return;
      const p1 = editor.project, ti = p1.tracks.indexOf(h.track);
      const riders = sel && sel.id !== host.id ? [sel] : p1.tracks.filter((k, i) => i < ti && k.kind !== "audio").flatMap((k) => k.clips).filter((x) => x.start < host.start + host.dur - 0.05 && x.start + x.dur > host.start + 0.05);
      for (const r of riders) P.attachTo(host.id, r.id, true);
    } });
  }
  // (v325) remove blur — never the fog effect for «الضبابية»
  const deblur325 = /\b(?:de-?blur|un-?blur|remove (?:the )?blur|reduce (?:the )?blur|fix (?:the )?blur|blurry (?:video|clip|footage)|out of focus|make it (?:sharp|clear|crisp)(?:er)?|sharpen)\b|(?:أزل|ازل|إزالة|ازالة|شيل|قلل|خفف|اصلح|أصلح|عالج)\s*(?:ال)?(?:ضباب|ضبابية|غباش|تشويش الصورة|البلر|بلر)|(?:وضّح|وضح|اجعل[هـها]* أوضح|زد الوضوح|زِد الوضوح|حدة الصورة|زيادة الحدة)/i.test(s);
  if (deblur325) cards.push({ title: t("mate.fx", { name: nm(C.EFFECTS, "deblur") }), run: V(() => A.applyEffect("deblur")) });
  for (const [k, w] of [["rain", ["rain", "مطر"]], ["snow", ["snow", "ثلج"]], ["fog", ["fog", "ضباب"]], ["leak", ["light leak", "تسرب"]], ["sparkle", ["sparkle", "بريق", "لمعان", "لمعة"]], ["grain", ["grain", "film grain", "noise effect", "حبيبات", "تحبيب", "نويز"]], ["vhs", ["vhs", "في إتش إس", "في اتش اس", "شريط فيديو قديم"]]] as [string, string[]][])
    if (has(s, ...w) && !onlySound368(text) && !(k === "fog" && (deblur325 || /خلفي[ةه] ضبابي|blurr?(ed|y)? background/.test(s)))) cards.push({ title: t("mate.fx", { name: nm(C.EFFECTS, k) }), run: V(() => A.applyEffect(k)) });
  const beatW = has(s, "every beat", "each beat", "on the beat", "on beat", "to the beat", "with the beat", "the beats", "كل إيقاع", "كل ايقاع", "الإيقاع", "الايقاع", "كل نبضة", "كل ضربة", "مع البيت", "على البيت");
  const cutBeat = beatW && (has(s, "cut", "cuts", "قطع", "القطعات", "قص") && !has(s, "shake", "punch", "اهتزاز", "نبض", "ضربة تقريب"));
  const beatMove: "shake" | "punch" | null = beatW && !cutBeat ? (has(s, "shake", "اهتزاز", "رجة", "هز") ? "shake" : has(s, "punch", "zoom", "pulse", "bounce", "bump", "تقريب", "نبض", "نبضة", "قفزة", "زووم") ? "punch" : null) : null;
  if ((has(s, "zoom in", "تقريب") || /\b(?:slow|smooth|gentle|soft|subtle|ken burns) zoom\b|\bzoom(?:ing)? on\b/i.test(s)) && !beatMove && !/zoom transition|transition[^,]*zoom|انتقال (?:بال)?تقريب|انتقال زووم/i.test(s)) cards.push({ title: t("mate.motion", { name: nm(C.MOTIONS, "zoomIn") }), run: V(() => A.applyMotion("zoomIn")) });
  if (has(s, "zoom out", "إبعاد", "ابعاد")) cards.push({ title: t("mate.motion", { name: nm(C.MOTIONS, "zoomOut") }), run: V(() => A.applyMotion("zoomOut")) });
  if (beatMove) cards.push({ title: t(beatMove === "shake" ? "mate.beatShake" : "mate.beatPunch"), run: async () => { const n = await onBeats310(beatMove); if (!n) toast(t("mate.noBeats"), "info"); } });
  if (cutBeat) cards.push({ title: t("mate.cutBeat"), run: async () => { const { autoBeat } = await import("./ui/Auto"); toast(await autoBeat(t as unknown as Parameters<typeof autoBeat>[0]), "ok"); } });
  if (has(s, "shake", "اهتزاز") && !beatMove && !HAND318.test(s)) cards.push({ title: t("mate.motion", { name: nm(C.MOTIONS, "shake") }), run: V(() => A.applyMotion("shake")) });
  const endF = /\b(?:at|in) the end\b|\bending\b|النهاية|الختام|آخر الفيديو/i.test(s), startF = /\b(?:at the start|at the beginning)\b|البداية|أول الفيديو/i.test(s);
  if (has(s, "fade in", "ظهور تدريجي")) cards.push({ title: t("mate.fadeIn"), run: onPics(all, () => A.setProp("fadeIn", 0.6), false, wch ?? (startF ? "first" : null)) });
  if (has(s, "fade out", "اختفاء تدريجي") || (endF && /\bfade\b|تلاش|اختفاء|fade to black/i.test(s) && !/cross ?fade|crossfade|transition|انتقال|متداخل/i.test(s)))
    cards.push({ title: endF ? t("mate.fadeOutEnd") : t("mate.fadeOut"), run: () => { const ids = picTargets307(all, false, wch ?? (endF ? "last" : null)); if (ids.some((id) => LOOP317.has(id))) return; onPics(all, () => A.setProp("fadeOut", 0.6), false, wch ?? (endF ? "last" : null))(); } });
  const moving = has(s, "zoom", "pan", "rotat", "turn", "spin", "تقريب", "إبعاد", "ابعاد", "تحريك", "دوران", "تدوير", "يدور");   // (v306) "a slow zoom" is a motion, not a speed ("حركة بطيئة" alone stays slow motion)
  const ramp = isRamp310(s);
  if (ramp) { const r = rampOf310(s); cards.push({ title: t("mate.ramp", { name: ui.get().lang === "ar" ? r.ar : r.en }), run: () => { if (!rampClips310(all, r)) toast(t("rmp.cant"), "warn"); } }); }
  if (!ramp && has(s, "speed", "faster", "slower", "slow motion", "slow-mo", "slowmo", "سرعة", "أسرع", "اسرع", "أبطأ", "ابطأ", "سلو موشن", "سرّع", "سرع", "تسريع") || (!moving && has(s, "بطيء", "بطيئ", "slow"))) {
    const v = has(s, "slow", "أبطأ", "ابطأ", "بطيء", "بطيئ", "سلو") && !/\d/.test(s) ? 0.5 : /ثلاث مرات|ثلاثة أضعاف|\bthree times\b|\btriple\b/i.test(s) ? 3 : /مرتين|ضعفين|الضعف|\btwice\b|\bdouble\b/i.test(s) && !/\d/.test(s) ? 2 : Math.max(0.1, Math.min(10, num(s.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))), 2)));
    cards.push({ title: t("mate.speed", { v }), run: V(() => A.speed(v)) });
  }
  if (has(s, "vertical", "9:16", "tiktok", "reels", "shorts", "عمودي", "طولي")) cards.push({ title: t("mate.format", { f: "9:16" }), late: -3, run: async () => { A.format("9:16"); if (FIT319) await fit319(); } });
  if (has(s, "horizontal", "16:9", "youtube", "أفقي") && !flip0) cards.push({ title: t("mate.format", { f: "16:9" }), late: -3, run: async () => { A.format("16:9"); if (FIT319) await fit319(); } });
  if (has(s, "square", "1:1", "مربع")) cards.push({ title: t("mate.format", { f: "1:1" }), late: -3, run: async () => { A.format("1:1"); if (FIT319) await fit319(); } });
  // (v333) the classic and cinema shapes
  for (const [f, words] of [["4:3", ["4:3", "classic tv", "old tv shape", "تلفاز كلاسيكي", "شاشة قديمة"]], ["3:2", ["3:2", "photo shape", "شكل الصورة"]], ["21:9", ["21:9", "ultra wide", "ultrawide", "cinemascope", "سينما سكوب", "شاشة سينما عريضة"]]] as [string, string[]][])
    if (has(s, ...words)) cards.push({ title: t("mate.format", { f }), late: -3, run: async () => { A.format(f); if (FIT319) await fit319(); } });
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
  if (!bdg && !soc && !pr320hit && q0.length && /\b(?:ingredients?|list|checklist|points|bullet)\b|قائمة|المكونات|مكونات|نقاط/i.test(bare)) {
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
  const keys318 = tw317 && sfxOf313(s) === "typing";   // (v318) "with a keyboard typing sound": the keys sound while the words appear
  if (tw317) { const q = q0[0], tf = SFX.find((x) => x.id === "typing"); cards.push({ title: t("mate.typeText", { text: q.slice(0, 60) }) + (keys318 && tf ? " · " + (ui.get().lang === "ar" ? tf.ar : tf.en) : ""), late: true,
    run: async () => { const dur = Math.min(3, Math.max(0.8, q.length * 0.06)); let at = 0; const id = textSpan313(q.slice(0, 160), 0, "type"); if (id) A.run("typewriter", (p) => { const c = C.findClip(p, id)?.clip as C.TextClip | undefined; if (c) { c.animIn = { type: "typewriter", dur } as C.TextClip["animIn"]; at = c.start; } });
      if (keys318 && id && tf) for (let k = 0; k < dur - 0.2; k += tf.sec) await sfxAt313At("typing", at + k); } }); }
  // picture in picture: a clip in a corner over the rest (a reaction)
  const pip = /picture[- ]in[- ]picture|\bpip\b|صورة داخل صورة|صورة في صورة|نافذة صغيرة/i.test(s);
  if (pip) cards.push({ title: t("mate.pip", { which: t(w317 == null ? "mate.nthClip" : typeof w317 === "number" ? "mate.nthClip" : w317 === "last" ? "mate.lastClip" : "mate.firstClip", { n: (typeof w317 === "number" ? w317 : 1) + 1 }) }),
    run: () => { if (!pip317(w317, { top: !BOT313.test(s), left: /\bleft\b|يسار|اليسار/i.test(s) })) toast(t("mate.noClips"), "info"); } });
  // a seamless loop; karaoke captions; stop motion; a flipped (mirrored) picture
  const loopW = /\bloop(?:s|ing)?\b|seamless(?! transitions?)|يتكرر|تكرار لا نهائي|حلقة متكررة|حلقة لا نهائية|فيديو حلقة|(?<![\u0600-\u06FF])لوب(?![\u0600-\u06FF])|يعيد نفسه/i.test(s) && !/\bloop the music\b/i.test(s);
  if (/(?:cross ?fade|crossfade|cross dissolve|تلاشي متداخل)\s*(?:at|in|into)?\s*(?:the )?end|(?:at|in) the end[^,]*cross ?fade/i.test(s)) cards.push({ title: t("mate.xfadeEnd"), late: true,
    run: () => { const c = (mainTrack(editor.project)?.clips || []).filter((x) => isPic(x)).sort((a, b) => a.start - b.start); if (c.length < 2) { toast(t("mate.noCuts"), "info"); return; } editor.select([c[c.length - 2].id]); A.applyTransition("fade"); editor.select([]); } });
  if (loopW) cards.push({ title: t("mate.loop"), run: () => { if (!loop317()) toast(t("mate.noClips"), "info"); } });
  if (/karaoke|كاريوكي|كاريوكى/i.test(s)) cards.push({ title: t("mate.karaoke"), late: true, run: async () => { const { setCapStyle317 } = await import("./ui/Auto"); setCapStyle317("karaoke"); karaoke317(); } });
  const stopM = /stop[- ]?motion|frame ?drop|choppy|low fps|ستوب موشن|إيقاف الحركة|تقطيع الإطارات|حركة متقطعة|متقطع/i.test(s);
  if (stopM) cards.push({ title: t("mate.stopMotion"), run: onPics(all || !w317, () => A.setProp("choppy", 8), false, w317) });
  const flipW = /\bflip(?:ped)?\b|mirror (?:every|each|the|all|it|this|my)\b|\bmirrored\b|اعكس\S*\s+(?:\S+\s+){0,3}?أفقي|اعكس\S*\s+(?:\S+\s+){0,3}?افقي|اقلب|قلب أفقي|انعكاس أفقي|مرآة أفقية/i.test(s);
  if (flipW) cards.push({ title: t("mate.flip"), run: onPics(all, () => A.setProp("transform.flipH", true), false, w317) });
  const qs = bdg || (soc && q0.length) || g317 || tw317 || (q0.length > 0 && (/match cut|headlines?|newspapers?|عناوين|قطع متطابق|الصحف|\bcounter\b|عداد|عدّاد|\bmaps?\b|خريط|\btrack|tracking|تتب[عّ]|تعق[بّ]|highlight|highlighter|marker|ظلل|ظلّل|تظليل|هايلايت|قلم تحديد|فسفوري|بالقلم/i.test(bare) || (/\blabel\b|\btag\b|call ?out|ملصق|تسمية/i.test(bare) && /subject|person|الشخص|المتحدث/i.test(bare)))) ? [] : q0;
  const endq = qs.length === 1 && END314.test(text) && !cd;
  if (endq) cards.push({ title: t("mate.endCard", { text: qs[0].slice(0, 60) }), run: () => { endText314(qs[0].slice(0, 120)); }, late: true });
  // (v313) "top text «A»", "bottom text «B»" — for the whole video, a meme look (white with a black outline)
  const placed = qs.map((q) => placeOf313(text, q)); const outl = OUTLINE313.test(text);
  if (endq) { /* the closing card above */ }
  else if (qs.length && placed.some(Boolean) && !cd) {
    qs.forEach((q, i) => { const pl = placed[i]; const y = pl === "top" ? -0.36 : pl === "bottom" ? 0.36 : 0;
      cards.push({ title: t(pl === "top" ? "mate.topText" : pl === "bottom" ? "mate.bottomText" : "mate.addTitle", { text: q.slice(0, 60) }), run: () => { textSpan313(q.slice(0, 120), y, "outline"); if (outl) styleTexts313(text); }, late: true }); });
  } else if (qs.length && (TEXT_KW308.test(text) || all) && !cd && !pr320hit) {
    // (v316) time stamps / dates / places on each clip are small, in the top corner — not big titles over the middle
    const tag316 = /\btime ?stamps?\b|\bclock\b|\btime of day\b|\bdates?\b|\blocations?\b|\bplace names?\b|توقيت|الوقت|وقت|الساعة|تاريخ|التاريخ|الموقع|المكان|اسم المكان/i.test(bare);
    if (qs.length > 1 || all) cards.push({ title: t(tag316 ? "mate.tagsEach" : "mate.titlesEach", { n: qs.length > 1 ? qs.length : picTargets307(true).length || 1, text: qs.join(" · ").slice(0, 60) }), run: () => { textsOnClips(qs.map((q) => q.slice(0, 120)), "title", tag316 ? { y: -0.38, size: 0.05, label: "time stamps" } : {}); }, late: true });
    else if (wch != null) cards.push({ title: t("mate.addTitle", { text: qs[0].slice(0, 60) }) + " · " + (typeof wch === "number" ? t("mate.nthClip", { n: wch + 1 }) : t(wch === "last" ? "mate.lastClip" : "mate.firstClip")), late: true, run: () => { textOnClip317(qs[0].slice(0, 120), wch); } });
    else cards.push({ title: t("mate.addTitle", { text: qs[0].slice(0, 60) }), run: () => { A.addText("title", qs[0].slice(0, 120)); } });
  } else if (!qs.length && !q0.length && !cd && !OUTLINE313.test(text)) {
    const title = /(?:\b(?:title|text)\b|عنوان\S*|(?<![\u0600-\u06FF])نص(?![\u0600-\u06FF]))\s*[:]?\s*(.+?)\s*$/i.exec(text.trim());
    if (title && title[1].length > 1) cards.push({ title: t("mate.addTitle", { text: title[1].slice(0, 60) }), run: () => { A.addText("title", title[1].slice(0, 120)); } });
  }
  if (ARC335.test(bare320s335(text).replace(/arch (?:wipe|transition)|مسح بقوس|انتقال (?:على شكل )?قوس/gi, " "))) cards.push({ title: t("mate.arc"), run: () => { if (!arcTexts335(text)) toast(t("mate.noTexts"), "info"); }, late: 2 });
  if (!qs.length && OUTLINE313.test(text) && /text|title|words|caption|font|خط|نص|عنوان|كلام|الكتابة/i.test(text)) cards.push({ title: t("mate.outline"), run: () => { if (!styleTexts313(text)) toast(t("mate.noTexts"), "info"); } });
  const lib368 = !/التعليق|تعليق صوتي|voice ?-?over|narrat/i.test(text) && !bdg && !soc && !keys318 && SOUNDW313.test(text) && !sfxOf313(s) && !has(s, "every cut", "each cut", "all cuts", "كل قطع", "كل انتقال", "whoosh", "swoosh", "ووش") ? libOf368(text) : null;
  if (lib368) { const S = lib368, lng = ui.get().lang === "ar", where = /\b(?:at the end|in the end|ending)\b|النهاية|آخر الفيديو/i.test(text) ? "end" : /\b(?:at the start|at the beginning)\b|البداية|أول الفيديو/i.test(text) ? "start" : S.loop && !/playhead|\bhere\b|المؤشر|هنا/i.test(text) ? "whole" : "here";
    cards.push({ title: t("mate.lib368", { name: lng ? S.ar : S.en, where: wch != null ? (wch === "first" || wch === 0 ? t("mate.firstClip") : wch === "last" ? t("mate.at.end") : t("mate.nthClip", { n: (wch as number) + 1 })) : where === "whole" ? t("mate.libWhole") : t("mate.at." + where) }), late: true, run: async () => { await addLib368(S, where, wch); } }); }
  const fxId = sfxOf313(s), everyCut = has(s, "every cut", "each cut", "the cuts", "all cuts", "between clips", "كل قطع", "القطعات", "كل انتقال", "بين المقاطع");
  if (has(s, "progress bar", "progress line", "شريط تقدم", "شريط التقدم", "شريط تقدّم", "شريط التقدّم")) { const top = /\btop\b|فوق|أعلى|اعلى/i.test(text);
    cards.push({ title: t(top ? "mate.progressTop" : "mate.progress"), run: () => { if (!progressBar314(top)) toast(t("mate.noClips"), "info"); }, late: true }); }
  if (fxId && !everyCut && !bdg && !soc && !keys318 && !/projector|آلة عرض|الة عرض|جهاز العرض|تكتكة|crackle|خشخشة|room tone|هدوء الغرفة|sub ?drop|ضربة عميقة/i.test(s) && (SOUNDW313.test(text) || ["laugh", "applause", "impact", "heartbeat"].includes(fxId)) && !has(s, "whoosh", "woosh", "ووش")) { const where = /\b(?:at the end|in the end|ending)\b|النهاية|الأخير|آخر الفيديو/i.test(text) ? "end" : /\b(?:at the start|at the beginning|start)\b|البداية|أول الفيديو/i.test(text) ? "start" : "here";
    const fx = SFX.find((x) => x.id === fxId)!; cards.push({ title: t("mate.sfx", { name: ui.get().lang === "ar" ? fx.ar : fx.en, where: where === "here" && wch != null ? (wch === "first" || wch === 0 ? t("mate.firstClip") : wch === "last" ? t("mate.at.end") : t("mate.nthClip", { n: (wch as number) + 1 })) : t("mate.at." + where) }), run: async () => { await sfxAt313(fxId, where, wch); }, late: where === "end" }); }
  if (has(s, "delete", "remove clip", "احذف", "حذف")) cards.push({ title: t("mate.delete"), run: need(() => A.del(false)) });
  if (has(s, "undo", "تراجع")) cards.push({ title: t("act.undo"), run: A.undo });
  const find = /(?:find|search|ابحث عن|ابحث)\s+(.+)/i.exec(bareQ.trim()) && /(?:find|search|ابحث عن|ابحث)\s+(.+)/i.exec(text.trim());
  // (v309) the black bars of clips of another shape: a blurred copy behind them, or the clip enlarged to fill the frame
  const fillW = has(s, "fill the frame", "fill frame", "املأ الإطار", "املأ الاطار", "ملء الإطار");
  if (fillW || has(s, "blurred background", "blur background", "blurry background", "black bars", "no bars", "خلفية ضبابية", "خلفية مموهة", "خلفية مغبشة", "الأشرطة السوداء", "الاشرطة السوداء", "بدون أشرطة", "أزل الأشرطة", "ازل الاشرطة")) {
    const mode = fillW ? "fill" : "blur";
    cards.push({ title: t(mode === "fill" ? "mate.barsFill" : "mate.barsBlur"), run: () => { const n = A.barsFix(mode, A.barClips(editor.project, null)); if (!n) toast(t("mate.noBars"), "info"); } });
  }
  if (find) { const q = find[1].toLowerCase(); const hits = Object.values(editor.project.assets).filter((a) => a.name.toLowerCase().includes(q));
    cards.push({ title: t("mate.found", { n: hits.length, q: find[1] }), run: () => { ui.set({ rail: "media", panelOpen: true }); if (hits[0] && hits[0].kind !== "lut") A.addAsset(hits[0], playerRef.current?.clock.t); } }); }
  // (v320) the product-promo moves (prompt that types, build steps, cursor click, word list, tabs, toast, cards, laptop, raw vs edited,
  // a mascot, a dashboard, pictures between words, a numbered list, a glowing orb) — over a named clip, else as their own scenes
  { const q320 = quotesIn(text), bare320 = text.replace(/["“«][^"”»]*["”»]/g, " "), ar = ui.get().lang === "ar" || /[\u0600-\u06FF]/.test(text), w320: Place317 | "over" | null = wch != null ? wch : /over the video|on the video|فوق الفيديو|على الفيديو/i.test(s) ? "over" : null;
    const nmT = (id: string) => { const x = templateOf(id); return x ? (ui.get().lang === "ar" ? x.ar : x.en) : id; };
    if (/product promo|app promo|saas (?:promo|video)|launch video|promo for my (?:app|product|website|site)|إعلان (?:تطبيق|منتج رقمي|منصة|موقع)|فيديو إطلاق|فيديو تعريفي (?:لل)?(?:تطبيق|منصة)/i.test(bare320)) {
      const name = q320.find((q) => q.length <= 24) || ""; const ask = q320.find((q) => q !== name) || "";
      cards.push({ title: t("mate.promo320", { name: name || "nooi" }), run: () => { if (!promoFilm320(name, ask, ar ? "ar" : "en")) toast(t("mate.noClips"), "info"); } }); }
    else for (const [tpl, re] of PR320) { if (!re.test(bare320)) continue; const props: Record<string, unknown> = {}, q0 = q320[0] || "";
      const th = /\bdark\b|night mode|داكن|ليلي|أسود الخلفية/i.test(text) ? "dark" : /\blight\b|bright|فاتح|أبيض الخلفية/i.test(text) ? "light" : THEME320; if (th) props.theme = th;
      if (tpl === "pr-prompt" && q0) props.text = q0; if (tpl === "pr-toast" && q0) props.text = q0; if (tpl === "pr-laptop" && q0) props.text = q0;
      if (tpl === "pr-click" && q0) { props.label = q0; if (q320[1]) props.after = q320[1]; }
      if ((tpl === "pr-wordlist" || tpl === "pr-tabs" || tpl === "pr-orb") && q320.length) props.items = q320.join(" | ");
      if (tpl === "pr-listicle") { if (q320.length > 1) props.items = q320.join(" | "); props.pics = imgs320().slice(0, 10); }
      if (tpl === "pr-inline" && q320.length) props.text = q320.length > 1 ? q320.join(" | ") : q0.split(/\s+/).join(" | ");
      if (tpl === "pr-building" && q320.length) { if (q320.length > 1) props.items = q320.join(" | "); else props.title = q0; }
      if (tpl === "pr-dashboard" && q320.length) props.items = q320.join(" | ");
      if (tpl === "pr-blob") { props.mood = (MOOD320.find(([, r]) => r.test(s)) || ["happy"])[0]; if (q0) props.text = q0; }
      if (tpl === "pr-cards" || tpl === "pr-laptop") props.pics = imgs320().slice(0, tpl === "pr-cards" ? 6 : 1);
      if (tpl === "pr-compare") props.pics = imgs320().slice(0, 2);
      if (tpl === "pr-burst") { props.pics = imgs320().slice(0, 12); if (q0) props.text = q0; }
      if (tpl === "pm-kinetic" && q320.length) props.words = q320.length > 1 ? q320.join(" | ") : q0.split(/\s+/).join(" | ");
      if ((tpl === "pm-particles") && q0) props.text = q0.slice(0, 24);
      if (tpl === "pm-morph" && q0) props.label = q0; if (tpl === "pm-morph" && q320[1]) props.toast = q320[1];
      if ((tpl === "pm-phone" || tpl === "pm-flow") && q320.length) { if (tpl === "pm-phone" && q320.length === 1) props.app = q0; else props.items = q320.join(" | "); }
      if (tpl === "pm-race" && q320.length) props.items = q320.join(" | ");
      if (tpl === "pm-code" && q320.length) props.code = q320.join(" | ");
      if (tpl === "pm-photos") { props.pics = imgs320().slice(0, 6); if (q0) props.caption = q0; }
      if (tpl === "pr-aiedit") { if (q0) props.title = q0; if (q320[1]) props.prompt = q320[1]; const arQ = /[\u0600-\u06FF]/.test(q320.join(" ")); if (q320.length) props.button = arQ ? "إنشاء" : "Generate"; props.pics = []; }
      if (tpl === "mk-slide") { const im = imgs320().slice(0, 8); props.pics = mainPics318().length && !im.length ? [] : im; if (q320.length) props.words = q320.join(", "); props.tint = /natural|colou?r|طبيعي|ملون/i.test(bare320) ? "natural" : /black and white|b&w|أبيض وأسود/i.test(bare320) ? "bw" : "mono"; }
      if (tpl === "pm-phone") props.pics = imgs320().slice(0, 4);
      if (tpl === "pr-inline") props.pics = imgs320().slice(0, 3);
      const whole = tpl === "pr-tabs" || tpl === "pr-aiedit" || (tpl === "mk-slide" && !imgs320().length);
      cards.push({ title: t(tpl.startsWith("pm-") ? "mate.design325" : "mate.promoScene320", { name: nmT(tpl) }) + (props.mood && props.mood !== "happy" ? " · " + ((templateOf("pr-blob")?.fields.find((f) => f.k === "mood")?.options || []).find((o) => o[0] === props.mood)?.[ui.get().lang === "ar" ? 2 : 1] || String(props.mood)) : "") + (q0 ? " «" + q0.slice(0, 30) + "»" : ""), late: true, run: () => { if (promo320(tpl, props, w320 != null ? w320 : whole && mainPics318().length ? "over" : null) == null) toast(t("mate.noClips"), "info"); } }); } }
  // (v318) a Vox-style explainer: paper, the subject cut out and followed, drawings that point at it, a slow turn, a radio voice
  { const lang = ui.get().lang, nmL = (l: { id: string; en: string; ar: string }[], id: string) => { const x = l.find((y) => y.id === id); return x ? (lang === "ar" ? x.ar : x.en) : id; };
    const place = (c: MediaClip | null) => { const i = idxOf318(c); return i === 0 ? t("mate.firstClip") : t("mate.nthClip", { n: i + 1 }); };
    const vox = /\bvox\b|فوكس|فوكز/i.test(s), paper = vox || (/\bpaper\b|newspaper|\bnewsprint\b|(?<![؀-ۿ])(?:ال)?ورق(?:ي|ية)?(?![؀-ۿ])|جريدة|صحيفة/i.test(bareQ) && !/cut paper|paper cut|ورق مقصوص/i.test(s) && !BORDER318.test(s));
    if (paper) cards.push({ title: t("mate.fx", { name: nm(C.EFFECTS, "paper") }), run: onPics(vox || all, () => A.applyEffect("paper"), false, vox ? null : wch) });
    if (vox) cards.push({ title: t("mate.trans", { name: nm(C.TRANSITIONS, "pushL") }), run: onPics(true, () => A.applyTransition("pushL"), true) });
    // (v357) lines behind the person / lines that move with the car
    const lnW = /\blines?\b|streaks?|trails?|خطوط|خط |شعاع/i.test(bareQ);
    const lnCar = lnW && /\bcar\b|vehicle|السيار|سيارة|العربية/i.test(bareQ), lnPerson = lnW && /behind (?:the )?(?:person|man|woman|subject|him|her)|خلف (?:ال)?(?:شخص|رجل|امرأة|المتحدث)|وراء (?:ال)?(?:شخص|رجل)/i.test(bareQ);
    if (lnPerson) cards.push({ title: t("mate.lines357p"), late: 2, run: async () => { const id = await linesBehind357(t, /flow|neon|نيون|منساب/i.test(bareQ) ? "flow" : /ring|orbit|حلق/i.test(bareQ) ? "orbit" : "speed", wch); if (!id) toast(t("bk.cutFail"), "warn"); } });
    // (v359) the owner's reference edits: the AI edit of one clip (opens Edit with AI, filled in — it is priced first, never charged
    // from here), words written by hand, a title behind the person, the talking-head band (a wide video as a band in a tall frame)
    { const q359 = quotesIn(text), ae = AE359.find(([, re]) => re.test(bareQ));
      if (ae) { const m = bareQ.match(ae[1]); const raw = text.replace(/["“«][^"”»]*["”»]/g, " "), m2 = raw.match(ae[1]) || m; const what = (q359[0] || (m2 ? raw.slice((m2.index || 0) + m2[0].length) : "")).replace(/^[\s:،,]+|[\s.،,]+$/g, "").trim();
        cards.push({ title: t("mate.ae359", { name: t("ae." + ae[0]) }) + (what ? " «" + what.slice(0, 40) + "»" : ""), run: () => { const c = A.sel1(); if (!c || c.type !== "media" || editor.project.assets[(c as MediaClip).asset]?.kind !== "video") { const v = mainPics318().find((x) => editor.project.assets[x.asset]?.kind === "video"); if (v) editor.select([v.id]); }
          ui.set((u) => ({ rail: "stock", sub: { ...u.sub, stock: "aiedit" }, panelOpen: true, ae359: { kind: ae[0] as never, text: what } })); } }); }
      const hand = /hand[- ]?written|handwriting|written by hand|(?:in )?script font|بخط اليد|كتابة يدوية|خط يدوي|مكتوب(?:ة)? باليد/i.test(bareQ);
      if (hand) cards.push({ title: t("mate.hand359") + (q359[0] ? " «" + q359[0].slice(0, 30) + "»" : ""), late: 2, run: () => { if (!handwrite359(q359)) toast(t("mate.noText"), "info"); } });
      const behind = /(?:text|words?|title|word)s? behind (?:the )?(?:person|man|woman|subject|him|her|speaker)|(?:نص|كلمات|كتابة|عنوان|الكلمة|الكلمات|النص|العنوان) (?:خلف|وراء) (?:ال)?(?:شخص|رجل|امرأة|المتحدث)/i.test(bareQ);
      if (behind && q359[0]) cards.push({ title: t("mate.behind359") + " «" + q359[0].slice(0, 30) + "»", late: 2, run: async () => { const id = await textBehind359(t, q359[0], wch); if (!id) toast(t("bk.cutFail"), "warn"); } });
      if (/band layout|talking[- ]head (?:band|layout)|video (?:as a band|in a band)|wide video in (?:a )?(?:tall|vertical) frame|(?:الفيديو )?(?:كشريط|في شريط) (?:في )?(?:ال)?منتصف|شريط في المنتصف/i.test(bareQ))
        cards.push({ title: t("mate.band359"), late: -1, run: () => band359(q359[0] || Q359[0] || "", q359[1] || Q359[1] || "") });
      // the quoted words are the hand-written line / the band's title — not another plain title as well
      if ((hand || cards.some((c) => c.title === t("mate.band359"))) && q359.length) { const dup = new Set(q359.map((q) => t("mate.addTitle", { text: q.slice(0, 60) }))); for (let i = cards.length - 1; i >= 0; i--) if (dup.has(cards[i].title)) cards.splice(i, 1); } }
    if (lnCar) cards.push({ title: t("mate.lines357c"), late: 2, run: async () => { const id = await linesCar357(t, lnPerson ? LAST357.person : undefined); if (!id) toast(t("mate.trackFail"), "info"); } });
    // the subject: cut out of its background, followed through its clip
    const cut = /\bcut (?:out|the person|him|her|them)\b|\bremove bg\b|\bisolate\b|remove (?:the )?background|background removal|\bcut-?out\b|اعزل|عزل|افصل|فصل الشخص|إزالة الخلفية|ازالة الخلفية|أزل الخلفية|ازل الخلفية|احذف الخلفية|قص الشخص|اقطع الشخص|قص الخلفية|اقطع الخلفية|قص المتحدث|اقطع المتحدث/i.test(s) && !/pause|silence|صمت|سكوت/i.test(s);
    const subjW = /subject|person|people|him\b|her\b|speaker|presenter|الشخص|الشخصية|المتحدث|المقدم|الإنسان|حوله|حولها/i.test(s);
    if ((cut || /\btrack|تتب[عّ]|تعق[بّ]/i.test(s)) && wch != null && VOX318.which == null) VOX318.which = wch;
    const cutX = (VOX318.border ? " · " + t("mate.paperBorder") : VOX318.shadow ? " · " + t("mate.shadow") : "") + (VOX318.parallax ? " · " + t("mate.parallax") : "");
    if (cut || BORDER318.test(s) || PARA318.test(s)) cards.push({ title: t("mate.cutout", { which: place(clipAt318(VOX318.which ?? wch)) }) + cutX, late: true, run: async () => { if (!clipAt318(VOX318.which)) { toast(t("mate.noClips"), "info"); return; } try { await cutout318(t); } catch { toast(t("bk.cutFail"), "warn"); } } });
    const q318 = quotesIn(text), bare318 = text.replace(/["“«][^"”»]*["”»]/g, " ");
    const trk = /\btrack|tracking|follows? (?:the )?(?:subject|person)|تتب[عّ]|يتب[عّ] الشخص|تعق[بّ]/i.test(bare318);
    if (trk) cards.push({ title: t("mate.track", { which: place(clipAt318(VOX318.which ?? wch)) }), run: async () => { const S = await subj318(); if (!S) { toast(t("mate.noClips"), "info"); return; } if (!S.tracked) toast(t("mate.trackFail"), "info"); } });
    // a label (with its arrow) on the subject, following it
    const hl0 = q318.length > 0 && !trk && /highlight|highlighter|marker|ظلل|ظلّل|تظليل|هايلايت|قلم تحديد|قلم فسفوري|فسفوري|بالقلم/i.test(bare318);
    const lab = trk && q318.length ? q318[0] : (q318.length && /\blabel\b|\btag\b|call ?out|ملصق|بطاقة تعريف|تسمية|وسم/i.test(bare318) && subjW ? q318[0] : null);
    if (lab) cards.push({ title: t("mate.trackLabel", { text: lab.slice(0, 40) }), late: true, run: async () => { const S = await subj318(); const c = S && C.findClip(editor.project, S.clip)?.clip as MediaClip | undefined; if (!S || !c) { toast(t("mate.noClips"), "info"); return; }
      const [tx, ty] = subjPt318(S, 0.5, 0.12); mo318("co-arrow", { label: lab.slice(0, 40), tx, ty, color: "#ffe600" }, c, S.tracked); await snd318("scribble", c.start + 0.1); } });
    // a hand-drawn circle around the subject
    if (/\bcircle\b|\bring around\b|دائرة|دايرة/i.test(s) && !/circle (?:open|transition|wipe)|انتقال/i.test(s)) cards.push({ title: t("mate.circleSubj"), late: true, run: async () => {
      const S = await subj318(); const c = S && C.findClip(editor.project, S.clip)?.clip as MediaClip | undefined; if (!S || !c) { toast(t("mate.noClips"), "info"); return; }
      const [tx, ty] = subjPt318(S, 0.5, S.found ? 0.32 : 0.5), [, y0] = subjPt318(S, 0.5, 0), [, y1] = subjPt318(S, 0.5, S.found ? 0.64 : 1), u = Math.min(editor.project.width, editor.project.height);
      const size = Math.max(0.3, Math.min(3, (Math.abs(y1 - y0) / 100 * editor.project.height * 0.6) / (u * 0.16))); mo318("co-circle", { tx, ty, size, color: "#ff3b30" }, c, S.tracked); await snd318("scribble", c.start + 0.05); } });
    // a marker highlight (a word or two, yellow pen) — never a timeline marker
    const hl = q318.length > 0 && !trk && /highlight|highlighter|marker|ظلل|ظلّل|تظليل|هايلايت|قلم تحديد|قلم فسفوري|فسفوري|بالقلم/i.test(bare318);
    const hlClip = () => free319(wch, ["second", "last", "first"]);
    if (hl) cards.push({ title: t("mate.highlight", { text: q318[0].slice(0, 40), which: place(hlClip()) }), late: 2, run: async () => { const c = hlClip(); if (!c) { toast(t("mate.noClips"), "info"); return; } mo318("ti-marker", { text: q318[0].slice(0, 60), color: /\bblue\b|أزرق|ازرق/i.test(s) ? "#7cc4ff" : "#ffe600" }, c); await snd318("scribble", c.start + 0.15); } });
    // hand-drawn lines (an underline that draws itself) and arrows
    // (v357) "lines behind the person / with the car" are the speed lines above, not drawn lines — unless drawn ones are named too
    if ((lnPerson || lnCar ? /hand[- ]?drawn lines?|drawn lines?|scribble|underline|doodle|خط تحت|تحته خط|شخبط|مرسوم/i : /hand[- ]?drawn lines?|drawn lines?|animated lines?|\blines?\b(?! transition)|scribble|underline|doodle|خطوط|خط تحت|تحته خط|شخبط/i).test(s) && !/انتقال|transition/i.test(s)) cards.push({ title: t("mate.lines", { which: place(clipAt318(wch, "second")) }), late: 2,
      run: async () => { const c = free319(wch, ["second", "last", "first"]); if (!c) { toast(t("mate.noClips"), "info"); return; } mo318("co-scribble", { tx: 50, ty: 62, w: 40, color: "#ff3b30" }, c); await snd318("scribble", c.start + 0.5); } });
    if (/\barrows?\b|سهم|أسهم|اسهم|الأسهم/i.test(s) && !lab) cards.push({ title: t("mate.arrow", { which: place(clipAt318(wch, "last")) }), late: true, run: async () => {
      const c = clipAt318(wch, "last"); if (!c) { toast(t("mate.noClips"), "info"); return; } const S = await subj318(); const on = !!S && S.clip === c.id;
      const [tx, ty] = on && S ? subjPt318(S, 0.5, 0.2) : [62, 42]; mo318("co-arrow", { label: "", tx, ty, color: "#ffe600" }, c, on && !!S && S.tracked); await snd318("scribble", c.start + 0.1); } });
    // a slow turn (rotation) — a motion, never a slow speed
    if (/\brotat|\bturn(?:s|ing)? slowly|\bslow(?:ly)? (?:turn|spin)|دوران|تدوير|يدور|تدور|دوّر|دور ببطء/i.test(s) && !/transition|انتقال/i.test(s)) cards.push({ title: t("mate.motion", { name: nmL(C.MOTIONS, "drift") }), run: V(() => A.applyMotion("drift")) });
    // a voice on the sound: radio, telephone, robot…
    const vo = /voice|sound|صوت|effect|مؤثر|filter|فلتر/i.test(s) || /\bradio\b|راديو|walkie|لاسلكي/i.test(s) ? VOICE318.find(([, re]) => re.test(s)) : undefined;
    if (vo && !(vo[0] === "telephone" && /notification|إشعار|ringtone|رنين/i.test(s))) { const tg: "music" | "voice" | "all" = /music|song|track|موسيقى|الموسيقى|أغنية|اغنية/i.test(s) ? "music" : /voice[- ]?over|narration|narrator|\bvo\b|التعليق|تعليق صوتي|الراوي|الكلام/i.test(s) ? "voice" : "all";
      cards.push({ title: t("mate.voice318", { name: nmL(C.VOICES278, vo[0]), target: t("mate.tgt." + tg) }), late: true, run: async () => { if (!voice318(vo[0], tg)) { toast(t("mate.noMusicClip"), "info"); return; } if (vo[0] === "radio" && VOX318.sounds) { const v = editor.project.tracks.filter((x) => x.kind === "audio").flatMap((x) => x.clips).find((c) => c.type === "media" && (c as MediaClip).afx?.voice === "radio"); if (v) await sfxAt313At("static", v.start); } } }); }
    // the explainer's style in one word: paper, grain, a warm grade, the camera in a hand, connected pushes
    if (JOHNNY318.test(s)) { cards.push({ title: t("mate.fx", { name: nm(C.EFFECTS, "paper") }), run: onPics(true, () => A.applyEffect("paper")) }, { title: t("mate.fx", { name: nm(C.EFFECTS, "grain") }), run: onPics(true, () => A.applyEffect("grain")) },
      { title: t("mate.look", { name: nm(C.LOOKS, "warm") }), run: onPics(true, () => A.applyLook("warm")) }, { title: t("mate.motion", { name: nmL(C.MOTIONS, "handheld") }), run: onPics(true, () => A.applyMotion("handheld")) },
      { title: t("mate.trans", { name: nm(C.TRANSITIONS, "pushL") }), run: onPics(true, () => A.applyTransition("pushL"), true) }); }
    // a hand-held camera that never stops
    if (HAND318.test(s)) cards.push({ title: t("mate.motion", { name: nmL(C.MOTIONS, "handheld") }), run: V(() => A.applyMotion("handheld")) });
    // a rack focus: blurred, then sharp, while it pushes in
    if (/rack focus|lens blur|focus pull|pull focus|out of focus|blurr?(?:ed|y)? to sharp|تمويه عدسي|ضبط البؤرة|سحب البؤرة|من ضبابي إلى واضح|ضبابي[ةه]? ثم (?:يتضح|وضوح|واضح)|تركيز تدريجي/i.test(s))
      cards.push({ title: t("mate.rack") + (all ? "" : " · " + place(clipAt318(wch))), run: () => { const ids = picTargets307(all, false, wch ?? (all ? null : "first")); if (!rack318(ids)) toast(t("mate.noClips"), "info"); } });
    // an animated map: a route between two places, or a zoom to one
    if (/\bmaps?\b|\bglobe\b|خريط[ةه]|خرائط|الخريطة/i.test(bareQ)) { const pl = placesIn318(text), ar = /[؀-ۿ]/.test(text), note = q318[0] || "";
      const mw: "first" | "second" | "last" | null = wch != null ? null : /\b(?:at the end|ending)\b|النهاية|الختام/i.test(s) ? "last" : /\b(?:at the start|opening|intro)\b|البداية|أول الفيديو/i.test(s) ? "first" : null;
      const mc = wch != null ? clipAt318(wch) : clipAt318(null, mw || "second");
      const nmP = (x: { en: string; ar: string }) => (ar && x.ar ? x.ar : x.en);
      cards.push({ title: (pl.length >= 2 ? t("mate.mapRoute", { a: nmP(pl[0]), b: nmP(pl[1]) }) : t("mate.mapPlace", { a: pl[0] ? nmP(pl[0]) : (ar ? "الرياض" : "Riyadh") })) + (mc ? " · " + place(mc) : ""), late: true,
        run: async () => { const c = wch != null ? clipAt318(wch) : claim318([mw || "second", "last", "first"]); if (c) CLAIM318.add(c.id); if (!(await map318(pl, c, ar, note))) toast(t("mate.noClips"), "info"); } }); }
    // newspaper headlines cut on the beat (6–8 frames each), the key words held in the middle
    if (q318.length >= 2 && /match cut|headlines?|newspapers?|news ?clippings?|عناوين|قطع متطابق|قصاصات الصحف|الصحف/i.test(bare318)) {
      cards.push({ title: t("mate.matchCut", { n: q318.length }), late: true, run: async () => { const c = wch != null ? clipAt318(wch) : claim318(["last", "second", "first"]); await matchCut318(q318.map((q) => q.slice(0, 80)), c ? c.start : A.now()); } }); }
    // numbers that count up; a timeline of dates
    if (/\bcounter\b|count(?:s|ing)? up|\bticker number|عداد|عدّاد|تصاعدي(?:اً)? للأرقام|الأرقام تتصاعد/i.test(s)) { const ns = (s.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/(\d),(?=\d{3})/g, "$1").match(/\d+(?:\.\d+)?/g) || []).map(Number);
      const to = ns.length ? Math.max(...ns) : 1000, from = ns.length > 1 ? Math.min(...ns) : 0, suf = q318[0] || "";
      cards.push({ title: t("mate.counter", { n: to.toLocaleString() }), late: true, run: () => { const c = wch != null ? null : claim318(["second", "last", "first"]); if (motionAt317("ch-counter", { to, from, suffix: suf ? " " + suf.slice(0, 30) : "" }, wch ?? (c ? idxOf318(c) : "here")) == null) toast(t("mate.noClips"), "info"); } }); }
    if (/\btimeline of|\btime ?line\b|خط زمني|الخط الزمني للأحداث|تسلسل زمني/i.test(s) && !/to the timeline|على الخط الزمني|الى الخط الزمني|إلى الخط الزمني/i.test(s)) { const ys = (s.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).match(/\b1[5-9]\d\d\b|\b20\d\d\b/g) || []);
      if (ys.length >= 2) cards.push({ title: t("mate.timeline", { years: ys.join(" · ") }), late: true, run: () => { const c = wch != null ? null : claim318(["second", "last", "first"]); if (motionAt317("ch-timeline", { years: ys.join(", "), labels: q318.length ? q318.join(", ") : ys.map(() => "").join(", ") }, wch ?? (c ? idxOf318(c) : "here")) == null) toast(t("mate.noClips"), "info"); } }); }
    // a riser into a sub drop on the first cut (from the intro into the story)
    if (/sub ?drop|riser into|ضربة عميقة|تصاعد\S* إلى ضربة/i.test(s)) cards.push({ title: t("mate.riserDrop"), late: true, run: async () => { const cs = mainPics318(); const at = cs.length > 1 ? cs[1].start : A.now(); await sfxAt313At("riser", Math.max(0, at - 2.15)); await sfxAt313At("subdrop", at); } });
    // a sound bed under the whole video: a slide projector, vinyl crackle, room tone
    const bed = /projector|آلة عرض|الة عرض|جهاز العرض|تكتكة/i.test(s) ? "projector" : /vinyl crackle|crackle|خشخشة/i.test(s) && !vo ? "crackle" : /room tone|roomtone|هدوء الغرفة|صوت الغرفة/i.test(s) ? "roomtone" : "";
    if (bed) { const bf = SFX.find((x) => x.id === bed)!; cards.push({ title: t("mate.bed", { name: lang === "ar" ? bf.ar : bf.en }), late: true, run: async () => { await bed318(bed); } }); }

  }
  if (!cards.length || /look|effect|transition|motion|لون|مؤثر|انتقال|حركة|فلتر|filter/.test(s)) {
    const sN = s.replace(/glow[- ]?ups?|قلو ?اب/g, " ").replace(/(?:sound|audio) ?waves?|waveform|موجة صوتية|موجات صوتية|موجة الصوت/g, " ").replace(/(?:soft|smooth|gentle) (?:fade|crossfade|cross fade|dissolve|transition)s?|تلاش[يٍ] ناعم|تلاش[يٍ] هادئ/g, "fade");
    const sF = flip0 ? sN.replace(/mirror|مرآة/g, " ") : sN;
    const lk = byName(sN, C.LOOKS); if (lk && !cards.some((c) => c.title.includes(nm(C.LOOKS, lk.id)))) cards.push({ title: t("mate.look", { name: nm(C.LOOKS, lk.id) }), run: V(() => A.applyLook(lk.id)) });
    const tr0 = trSyn312(s) || byName(s, C.TRANSITIONS), trAsk = tr0 && has(s, "transition", "انتقال", "between", "بين ");
    const fx = onlySound368(text) ? null : byName(sF, C.EFFECTS); if (fx && !(trAsk && tr0 && (tr0.en.toLowerCase() === fx.en.toLowerCase() || tr0.ar === fx.ar || fx.id === "glitch" && /glitch|تشويش/i.test(tr0.en + tr0.ar))) && !cards.some((c) => c.title.includes(nm(C.EFFECTS, fx.id)))) cards.push({ title: t("mate.fx", { name: nm(C.EFFECTS, fx.id) }), run: V(() => A.applyEffect(fx.id)) });
    const tr = trSyn312(s) || byName(s, C.TRANSITIONS); if (tr && (has(s, "transition", "انتقال", "between", "بين ") || (!cards.length && has(s, tr.en.toLowerCase(), tr.ar)))) cards.push({ title: t("mate.trans", { name: nm(C.TRANSITIONS, tr.id) }), run: VT(() => A.applyTransition(tr.id, undefined, { sound: has(s, "its sound", "with sound", "with its sound", "with a sound", "بصوته", "بصوتها", "مع صوته", "مع صوتها", "مع صوت") })) });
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
  if (has(s, "marker", "علامة") && !/highlight|marker pen|with a marker|ظلل|تظليل|بالقلم|["“«]/i.test(text)) cards.push({ title: t("mate.marker"), run: A.marker });
  if (has(s, "instant montage", "quick montage", "make a montage", "montage of", "مونتاج سريع", "اعمل مونتاج", "سوي مونتاج", "جمّع", "اجمع") || /^\s*montage\s*$/i.test(s)) cards.push({ title: t("mate.montage"), run: A.instantMontage });
  if (has(s, "split screen", "شاشة مقسومة", "تقسيم الشاشة")) { const n = num(s, 2) >= 4 ? 2 : 1, pr = editor.project, tall = pr.height > pr.width * 1.05;   // (v303) two in a tall frame: one above the other
    cards.push({ title: t("mate.grid", { n: n * 2 }), run: () => (n === 1 && tall ? A.splitScreen(1, 2) : A.splitScreen(2, n)) }); }
  if (/\blogo\b|(?<![\u0600-\u06FF])(?:ال)?شعار/i.test(s)) cards.push({ title: t("mate.logo"), run: () => ui.set({ rail: "titles", panelOpen: true }) });
  if (has(s, "caption", "subtitle", "ترجمة", "كابشن", "نص الكلام")) cards.push({ title: t("mate.caps"), run: () => ui.set({ rail: "titles", panelOpen: true }) });
  const bass = has(s, "bass", "باص", "البيس", "بيس", "الجهير");
  if (bass) { const db = has(s, "less bass", "cut the bass", "reduce the bass", "قلل الباص", "اخفض الباص", "خفف الباص") ? -6 : 6; cards.push({ title: t(db > 0 ? "mate.bass" : "mate.bassCut"), run: () => { if (!bass310(db)) toast(t("mate.noMusicClip"), "info"); } }); }
  const md372 = !bass && has(s, "music", "موسيقى", "اغنية", "أغنية") && !/library|my music|the song|من مكتبتي|مكتبة/i.test(s) ? moodOf372(s) : undefined;
  if (md372) { const m = C.MOODS.find((x) => x.id === md372)!; cards.push({ title: t("mate.musicMake372", { name: ui.get().lang === "ar" ? m.ar : m.en }), run: async () => { await makeMusic372(md372); }, late: 1.5 }); }
  else if (!bass && has(s, "music", "موسيقى", "اغنية", "أغنية")) { const au = Object.values(editor.project.assets).find((x) => x.kind === "audio" && !onTimeline().has(x.id));
    cards.push(au ? { title: t("mate.musicAdd", { name: au.name }), run: () => { placeMusic(); }, late: true } : { title: t("mate.music"), run: () => ui.set({ rail: "audio", panelOpen: true }) }); }
  { const fx314 = sfxOf313(s), ec = has(s, "every cut", "each cut", "the cuts", "all cuts", "between clips", "كل قطع", "القطعات", "كل انتقال", "بين المقاطع");
    if (fx314 && ec && !(has(s, "transition", "انتقال") && !SOUNDW313.test(text)) && !has(s, "whoosh", "woosh", "ووش")) { const fx = SFX.find((x) => x.id === fx314)!; cards.push({ title: t("mate.cutSfxNamed", { name: ui.get().lang === "ar" ? fx.ar : fx.en }), run: async () => { if (!(await cutSounds(fx314))) toast(t("mate.noCuts"), "info"); }, late: true }); }
    else if (has(s, "whoosh", "swoosh", "woosh", "ووش", "سووش", "حفيف") || (has(s, "sound", "صوت") && ec)) cards.push({ title: t("mate.cutSfx"), run: async () => { if (!(await cutSounds())) toast(t("mate.noCuts"), "info"); }, late: true }); }
  // (v359) a scene that uses the library's pictures itself (mask slide, photos bursting, the AI edit timeline…) — "my photos" and
  // "timeline" there aren't "put the photos on the timeline"
  if (!PR320.some(([, re]) => re.test(bareQ)) && (has(s, "add all", "add the clips", "add clips", "add the videos", "add my clips", "to the timeline", "all the clips", "أضف المقاطع", "اضف المقاطع", "كل المقاطع", "جميع المقاطع", "الخط الزمني", "أضف الفيديوهات", "اضف الفيديوهات", "كل الملفات")
    && has(s, "add", "put", "place", "to the timeline", "أضف", "اضف", "ضع", "حط", "ادخل", "أدخل", "الخط الزمني")
    // (v312) a slideshow of my photos: the library's pictures go on the timeline
    || has(s, "slideshow", "slide show", "photo montage", "my photos", "my pictures", "عرض صور", "عرض شرائح", "من صوري", "صوري", "سلايد شو", "سلايدشو")
    || (has(s, "add", "put", "أضف", "اضف", "ضع") && has(s, "the photos", "the pictures", "photos", "الصور"))))   // (v310) "a ramp on all the clips" isn't "add them"
    cards.push({ title: t("mate.addClips"), late: -2, run: async () => { if (!addLibraryClips()) { toast(t("mate.noClips"), "info"); return; } if (FIT319) await fit319(); } });   // (v319) first: the looks and moves asked before it need the clips
  const each = secondsIn(s);
  if (each != null && each > 0 && has(s, "each clip", "every clip", "each shot", "every shot", "كل مقطع", "كل لقطة", "كل فيديو", "المقاطع", "اللقطات", "each photo", "every photo", "each picture", "every picture", "each slide", "per photo", "كل صورة", "الصور", "كل شريحة"))
    cards.push({ title: t("mate.each", { s: each }), late: -1, run: () => eachClip(Math.min(60, each)) });
  if (has(bareQ, "export", "download", "صدّر", "صدر", "تصدير", "حمّل الفيديو", "تحميل")) cards.push({ title: t("mate.export"), run: () => ui.set({ exportOpen: true }) });
  for (const c of cards) if (ON_ALL.has(c.run as () => void)) c.title += " · " + t("mate.allClips");
  return cards;
}

// v285: what the device can't read goes to the site's text AI (the quick tier — no credits), which rewrites it as short commands
// from this list; those are then read here like typed ones, so the AI never runs anything the editor doesn't offer.
export const SAY285 = ["sale badge \"50% OFF\" on the first clip", "price tag \"$29\" on each product", "new badge", "a ding on every cut", "progress bar at the bottom", "end with \"…\"", "top text \"…\"", "bottom text \"…\"", "white text with black outline", "laugh sound at the end", "rain sound", "footsteps sound on the first clip", "door closes sound", "applause sound at the end", "freeze the last clip", "speed ramp bullet time on every clip", "shake on every beat", "zoom punch on every beat", "cut to the beat", "bass boost", "split here", "delete", "duplicate", "reverse", "freeze", "speed 2", "slow motion", "mute", "unmute", "louder", "quieter",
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
