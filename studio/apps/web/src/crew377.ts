// (v377) The nine agents inside the editor: who they are, the conversation with each of them, which of them does a step, and the
// cursor with the agent's name that shows where on the timeline it works. The steps themselves are the editor's own (mate.ts):
// each one is an ordinary edit that undo takes back, and nothing here ever spends credits.
import { editor, createStore, ui } from "./state";
import { FREE371 } from "./mate";
import type { Card } from "./mate";
import { at } from "./site";
import * as A from "./actions";

export type AgentId = "team" | "writer" | "casting" | "director" | "cine" | "voice" | "sound" | "editor" | "producer" | "proof";
export interface Agent { id: AgentId; img: string; color: string; name: [string, string]; role: [string, string]; job: [string, string]; ask: [string, string][] }
const pic = (f: string) => at("/crew/" + f + ".webp");
export const AGENTS377: Agent[] = [
  { id: "writer", img: pic("quill"), color: "#F08A55", name: ["Quill", "كويل"], role: ["Writer", "كاتب القصة"], job: ["Titles, words on the picture and captions", "العناوين والكلمات على الصورة والترجمات"], ask: [["Title “My day”", "عنوان «يومي»"], ["Typewriter “Once upon a time”", "نص يُكتب «كان يا ما كان»"], ["End with “Follow for more”", "اختم بـ «تابعنا للمزيد»"]] },
  { id: "casting", img: pic("nova"), color: "#F0761B", name: ["Nova", "نوفا"], role: ["Character designer", "مصممة الشخصيات"], job: ["People: cut out, followed, pointed at", "الأشخاص: العزل والتتبع والإشارة إليهم"], ask: [["Cut out the person on the first clip", "اعزل الشخص في المقطع الأول"], ["A hand-drawn circle around the subject", "دائرة مرسومة باليد حول الشخص"]] },
  { id: "director", img: pic("max"), color: "#2FA8EE", name: ["Max", "ماكس"], role: ["Director", "المخرج"], job: ["Camera moves, format and pace", "حركة الكاميرا والمقاس والإيقاع"], ask: [["Slow zoom in on every clip", "تقريب بطيء على كل المقاطع"], ["Make it vertical", "اجعله عمودياً"], ["Drone from the sky and orbit shots", "لقطة درون من السماء ولقطات دائرية"]] },
  { id: "cine", img: pic("lumi"), color: "#9AA3B2", name: ["Lumi", "لومي"], role: ["Cinematographer", "مدير التصوير"], job: ["Light, colour and effects", "الإضاءة والألوان والمؤثرات"], ask: [["Warm look on every clip", "مظهر دافئ على كل المقاطع"], ["Add rain", "أضف مطراً"], ["Make it cinematic", "اجعله سينمائياً"]] },
  { id: "voice", img: pic("lyra"), color: "#EE4A86", name: ["Lyra", "ليرا"], role: ["Dialogue & voice", "الحوار والصوت"], job: ["Voices: clean, clear, in their style", "الأصوات: نظيفة وواضحة وبأسلوبها"], ask: [["Clean the voice", "نظّف الصوت"], ["Radio voice", "صوت راديو"], ["Remove the pauses", "احذف الصمت"]] },
  { id: "sound", img: pic("echo"), color: "#3FB23F", name: ["Echo", "إيكو"], role: ["Sound designer", "مصمم الصوت"], job: ["Music and sound effects", "الموسيقى والمؤثرات الصوتية"], ask: [["A whoosh on every cut", "صوت ووش عند كل قطع"], ["Add rain sound", "أضف صوت مطر"], ["Make luxury music", "اصنع موسيقى فخمة"]] },
  { id: "editor", img: pic("remy"), color: "#B4B4BD", name: ["Remy", "ريمي"], role: ["Editor", "المونتير"], job: ["Cuts, order, speed and transitions", "القص والترتيب والسرعة والانتقالات"], ask: [["Cut the clips to the beat", "قص المقاطع على الإيقاع"], ["Cross dissolve between the clips", "انتقال تلاشي بين المقاطع"], ["Make each clip 2 seconds", "اجعل كل مقطع ثانيتين"]] },
  { id: "producer", img: pic("duke"), color: "#F5AE1E", name: ["Duke", "ديوك"], role: ["Producer", "المنتج"], job: ["Gathers your clips and exports", "يجمع مقاطعك ويصدّر الفيديو"], ask: [["Add all the clips to the timeline", "أضف كل المقاطع إلى الخط الزمني"], ["Export", "صدّر"]] },
  { id: "proof", img: pic("iris"), color: "#8B6BF0", name: ["Iris", "آيريس"], role: ["Quality", "الجودة"], job: ["Finds what's wrong and fixes it", "تجد ما يحتاج إلى إصلاح وتصلحه"], ask: [["Blurred background behind the black bars", "خلفية ضبابية مكان الأشرطة السوداء"], ["Remove blur", "أزل الضبابية"], ["Undo", "تراجع"]] },
];
export const TEAM377: Agent = { id: "team", img: "", color: "#C1FF72", name: ["nooi agents", "وكلاء nooi"], role: ["All nine together", "التسعة معاً"], job: ["Say what you want: each step goes to the agent whose work it is", "قل ما تريده: كل خطوة يتولاها الوكيل المختص بها"],
  ask: [["Remove the pauses", "احذف الصمت"], ["Make it vertical", "اجعله عمودياً"], ["Add rain and a warm look", "أضف مطراً ومظهراً دافئاً"], ["Slow zoom in", "تقريب بطيء"], ["Find the shot with a car", "ابحث عن لقطة فيها سيارة"]] };
export const agent377 = (id: AgentId) => AGENTS377.find((a) => a.id === id) || TEAM377;
export const say377 = (x: [string, string]) => (ui.get().lang === "ar" ? x[1] : x[0]);

// which agent a step belongs to, read from its own name (English and Arabic)
const WHOSE: [AgentId, RegExp][] = [
  ["proof", /black bars|fill the frame|remove blur|back in the centre|undo|أشرطة|لتملأ|الضبابية|إلى الوسط|تراجع/i],
  ["voice", /\bvoice\b|pauses|talking-head|الصمت|نظّف الصوت|بصوت|التعليق/i],
  ["sound", /sound|music|whoosh|\bbass\b|\bbeats? found|volume|mute|riser|softly under|on every cut|صوت|موسيقى|ووش|الباص|اكتم|عند كل قطع|بهدوء/i],
  ["casting", /person|subject|\bcut-?out\b|the hand|picture in picture|الشخص|اليد|العزل|اعزل|صورة داخل/i],
  ["writer", /title|text|label|card|caption|countdown|badge|tag|typ(e|ing)|words|highlight|عنوان|نص|كلمات|بطاقة|ترجم|شارة|ملصق سعر|عد تنازلي|عدّ|تظليل|اكتب/i],
  ["cine", /look|effect|light|paper|shadow|rack focus|background|مظهر|مؤثر|إضاءة|ورق|ظل|بؤرة|تركيز|خلفية/i],
  ["director", /motion|move|zoom|format|shake|punch|map|parallax|scene|drone|orbit|حركة|حركات|تقريب|المقاس|اهتزاز|خريطة|مشهد|درون/i],
  ["producer", /export|library|library's|صدّر|تصدير|المكتبة|مونتاج سريع/i],
];
export const agentOf377 = (title: string): AgentId => WHOSE.find(([, re]) => re.test(title))?.[0] || "editor";

// ---------------- the conversation (kept on this device, one per project and agent)
export interface Step377 { title: string; who: AgentId; state: "wait" | "run" | "ok" | "bad" }
export interface Shot377 { asset: string; t: number; pic: string; why?: string }
export interface Msg377 { id: number; me?: boolean; who: AgentId; text: string; steps?: Step377[]; missed?: string[]; shots?: Shot377[]; undo?: number; undone?: boolean; ai?: boolean }
interface Chat { proj: string; log: Partial<Record<AgentId, Msg377[]>>; working: AgentId | null }
const KEY = "nooi.chat377", KEEP = 40;
const read = (id: string): Partial<Record<AgentId, Msg377[]>> => { try { const j = JSON.parse(localStorage.getItem(KEY) || "{}"); return (j[id]?.log as Chat["log"]) || {}; } catch { return {}; } };
export const chat377 = createStore<Chat>({ proj: "", log: {}, working: null });
export function chatFor377(): void { const id = editor.project.id; if (chat377.get().proj !== id) chat377.set({ proj: id, log: read(id) }); }
function keep() {
  try { const s = chat377.get(), all = JSON.parse(localStorage.getItem(KEY) || "{}"); delete all[s.proj];
    // (the pictures of found shots aren't kept: they are read from the footage again when asked again)
    all[s.proj] = { log: Object.fromEntries(Object.entries(s.log).map(([k, l]) => [k, (l || []).slice(-KEEP).map((m) => ({ ...m, shots: undefined, undo: undefined }))])) };
    const ids = Object.keys(all); while (ids.length > 12) delete all[ids.shift()!]; localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* a private window: the talk lasts while it is open */ }
}
let mid = Date.now();
export function put377(who: AgentId, m: Omit<Msg377, "id">): number { chatFor377(); const id = ++mid; chat377.set((s) => ({ log: { ...s.log, [who]: [...(s.log[who] || []), { ...m, id }].slice(-KEEP) } })); keep(); return id; }
export function patch377(who: AgentId, id: number, p: Partial<Msg377>) { chat377.set((s) => ({ log: { ...s.log, [who]: (s.log[who] || []).map((m) => (m.id === id ? { ...m, ...p } : m)) } })); keep(); }
export function clear377(who: AgentId) { chat377.set((s) => ({ log: { ...s.log, [who]: [] } })); keep(); }

// ---------------- the cursor on the timeline
export interface Cursor377 { who: AgentId | "guest"; name: string; color: string; img?: string; what: string; x: number; y: number }
export const cursor377 = createStore<{ c: Cursor377 | null }>({ c: null });
let hideT = 0;
/** the cursor goes to a clip (or to the playhead) and says what is being done there */
export function pointAt377(who: AgentId | "guest", what: string, clip?: string | null, guest?: string) {
  clearTimeout(hideT);
  const lanes = document.querySelector(".tlscroll")?.getBoundingClientRect(); if (!lanes || lanes.width < 40) return;
  const r = (clip && document.querySelector(`.lane [data-clip="${CSS.escape(clip)}"]`)?.getBoundingClientRect()) || document.querySelector(".playhead")?.getBoundingClientRect();
  const x = Math.max(lanes.left + 10, Math.min(lanes.right - 40, r ? r.left + Math.min(r.width / 2, 60) : lanes.left + 40)), y = Math.max(lanes.top + 30, Math.min(lanes.bottom - 24, r && clip ? r.top + r.height / 2 : lanes.top + 40));
  const a = who === "guest" ? null : agent377(who);
  cursor377.set({ c: { who, name: a ? say377(a.name) : guest || "AI", color: a ? a.color : "#7DD3FC", img: a?.img, what, x, y } });
}
export function leave377(ms = 1500) { clearTimeout(hideT); hideT = window.setTimeout(() => cursor377.set({ c: null }), ms); }
/** the clips a change touched light up for a moment */
export function glow377(ids: string[], color: string) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  for (const id of ids.slice(0, 40)) document.querySelector<HTMLElement>(`.lane [data-clip="${CSS.escape(id)}"]`)?.animate([{ boxShadow: `0 0 0 2px ${color}` }, { boxShadow: `0 0 0 2px ${color}`, offset: 0.6 }, { boxShadow: "0 0 0 2px transparent" }], { duration: 1300, easing: "ease-out" });
}
const shape = () => new Map(editor.project.tracks.flatMap((t) => t.clips.map((c) => [c.id, t.id + JSON.stringify({ ...c, was: 0 })] as const)));
export const snap377 = shape;
/** the clips that are new or different since `before`, first on the timeline first */
export const diff377 = (before: Map<string, string>): string[] => { const now = shape(); return editor.project.tracks.flatMap((t) => t.clips).filter((c) => before.get(c.id) !== now.get(c.id)).sort((a, b) => a.start - b.start).map((c) => c.id); };

// ---------------- doing the steps
// "do it" at once (each request can be taken back in one tap) or "ask first" (the steps wait for a tap). Remembered on this device.
const AUTO = "nooi.do377";
export const auto377 = () => { try { const v = localStorage.getItem(AUTO); if (v) return v === "1"; } catch { /* */ } return !navigator.webdriver; };   // (the older automatic checks tap "Do all" themselves)
export const setAuto377 = (on: boolean) => { try { localStorage.setItem(AUTO, on ? "1" : "0"); } catch { /* */ } };
const calm = () => navigator.webdriver && !(window as unknown as { __ag377?: boolean }).__ag377;
const wait = (ms: number) => new Promise((r) => setTimeout(r, calm() ? 0 : ms));
const lateOf = (c: Card) => Number(c.late === true ? 1 : c.late || 0);
/** runs the steps in order; `mark` hears how each one goes. Returns the clips changed and how many undo steps it took. */
export async function run377(cards: Card[], which: number[], lead: AgentId, mark: (i: number, st: Step377["state"]) => void): Promise<{ ok: boolean; undo: number }> {
  const order = [...which].sort((a, b) => lateOf(cards[a]) - lateOf(cards[b])), past0 = editor.past.length; let ok = true; const free0 = FREE371.on; FREE371.on = true;
  try {
    for (const i of order) {
      const c = cards[i], who = lead === "team" ? agentOf377(c.title) : lead, col = agent377(who).color, before = snap377();
      chat377.set({ working: who }); mark(i, "run"); pointAt377(who, c.title, editor.selection[0]); await wait(420);
      try { await c.run(); } catch (e) { console.warn("agents: a step failed", c.title, e); mark(i, "bad"); ok = false; break; }
      if (!calm()) await new Promise((r) => { requestAnimationFrame(() => r(0)); setTimeout(() => r(0), 150); }); const ids = diff377(before); if (ids.length) { pointAt377(who, c.title, ids[0]); glow377(ids, col); }
      mark(i, "ok"); await wait(380);
    }
  } finally { FREE371.on = free0; chat377.set({ working: null }); leave377(); }
  return { ok, undo: Math.max(0, editor.past.length - past0) };
}
export function undo377(n: number) { for (let i = 0; i < n; i++) A.undo(); }
