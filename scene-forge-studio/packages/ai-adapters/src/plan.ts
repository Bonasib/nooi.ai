// What the language model is asked for: a small plan, in two short answers. Everything on screen is built from it by build.ts.
import { z } from "zod"; import { Color, type CampaignSpec } from "@forge/contracts"; import { STYLE_PRESETS } from "./presets.ts"; import type { FilmPart } from "./draws.ts";
export type Language = CampaignSpec["language"]; export type Aspect = CampaignSpec["aspects"][number];
export const LAYOUTS = { center: "words in the middle", lower: "words in the lower part, free picture above", side: "words on one side, the objects on the other", card: "words on a rounded card", big: "huge words, one idea at a time" } as const;
export const CAMERAS = { static: "no movement", push: "slowly closer", orbit: "slowly around the objects", drift: "a slow slide sideways" } as const;
export const SHAPES = ["box", "sphere", "cylinder", "cone", "torus"] as const; export const FINISHES = ["matte", "glossy", "metal", "glass"] as const; export const PLACES = ["center", "left", "right", "top", "bottom"] as const; export const MOVES = ["none", "spin", "float", "bounce"] as const;
const keys = <T extends object>(o: T) => Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];
const ARABIC = /[\u0600-\u06ff\u0750-\u077f]/, LATIN = /[A-Za-z]{2}/;
export const languageOf = (t: string): Language => ((t.match(/[\u0600-\u06ff]/g) ?? []).length * 2 > (t.match(/[A-Za-z]/g) ?? []).length ? "ar" : "en");
/** How many beats have room between the opening and the end. */
export const beatsFor = (seconds: number, fast = false): number => Math.max(0, fast ? Math.min(10, Math.floor((seconds - 3) / 1.4)) : Math.min(6, Math.floor((seconds - 4) / 1.5)));
/** A brief that wants speed: more and shorter lines. */ export const isFast = (brief: string): boolean => /\b(fast|quick|rapid|energetic|punchy|snappy|hype|dynamic)\b|سريع|بسرعة|حماسي|حيوي|طاقة عالية|إيقاع (?:عالٍ|قوي)/iu.test(brief);
const line = (max: number, lang: Language, min = 1) => z.string().trim().min(min, "write it — it is empty").max(max, `at most ${max} characters`).refine((t) => !/[\r\n<>{}]|https?:/.test(t), "one plain line, without line breaks, markup or addresses")
  .refine((t) => !t || (lang === "ar" ? ARABIC.test(t) || !LATIN.test(t) : !ARABIC.test(t)), lang === "ar" ? "write it in Arabic" : "write it in English");
export const wordsSchema = (lang: Language, seconds: number, fast = false, /** as it is told to a model: every shot is asked for (one that is missing is no reason to ask again) */ asked = false) => { const seen_ = z.string().max(240); const n = beatsFor(seconds, fast); return z.strictObject({
  /** what is seen behind the headline */ shot: (asked ? seen_ : seen_.optional()) as z.ZodOptional<typeof seen_>, headline: line(60, lang).refine((t) => lang === "en" || ARABIC.test(t), "write it in Arabic"), subline: line(90, lang, 0), cta: line(28, lang, 0),
  beats: z.array(z.strictObject({ /** what is seen, asked for before the words so it never ends up among them */ shot: (asked ? seen_ : seen_.optional()) as z.ZodOptional<typeof seen_>, title: line(42, lang), note: line(80, lang, 0), seconds: z.number().min(1).max(10) })).max(n, `at most ${n} beats fit in ${seconds} seconds`),
}).superRefine((w, c) => { const plain = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim(), seen = new Set([plain(w.headline)]); w.beats.forEach((b, i) => { const t = plain(b.title); if (seen.has(t)) c.addIssue({ code: "custom", path: ["beats", i, "title"], message: "says the same as the headline or another beat — give it an idea of its own, or leave the beat out" }); seen.add(t); if (b.note && plain(b.note) === t) c.addIssue({ code: "custom", path: ["beats", i, "note"], message: "repeats its title — say something else, or \"\"" }); }); }); };
/** One scene written again. */
export const partSchema = (lang: Language, head: boolean) => z.object({ shot: z.string().max(240).default(""), title: line(head ? 60 : 42, lang), note: line(head ? 90 : 80, lang, 0).default(""), scene: z.unknown().optional() });
export const lookSchema = z.strictObject({
  preset: z.enum(STYLE_PRESETS.map((p) => p.id) as [string, ...string[]]), layout: z.enum(keys(LAYOUTS)), camera: z.enum(keys(CAMERAS)),
  palette: z.array(Color).min(3).max(4).nullable(),
  objects: z.array(z.strictObject({ shape: z.enum(SHAPES), color: Color, finish: z.enum(FINISHES), place: z.enum(PLACES), size: z.number().min(0.3).max(1.5), move: z.enum(MOVES) })).max(4),
});
export type Words = z.infer<ReturnType<typeof wordsSchema>>; export type Look = z.infer<typeof lookSchema> & { /** what is drawn instead of written (draws.ts) */ scenes?: FilmPart[]; /** a line's picture (0 the headline, 1 … the beats): which try it is, or none at all */ shots?: Record<string, { take?: number; off?: boolean }> }; export type Plan = { words: Words; look: Look };
/** The JSON Schema a local server turns into a grammar. Patterns are left out (a grammar of them is slow); Zod checks them. A text's longest length stays, but looser: it stops a small model that would write for ever, and a line cut there is still seen as too long. */
export function grammar(s: z.ZodType): Record<string, unknown> {
  const strip = (v: unknown): unknown => { if (Array.isArray(v)) return v.map(strip); if (!v || typeof v !== "object") return v; const o: Record<string, unknown> = {}; for (const [k, x] of Object.entries(v)) if (!["$schema", "minLength", "pattern", "format"].includes(k) || typeof x === "object") o[k] = k === "maxLength" ? Math.ceil(Number(x) * 1.6) : strip(x); return o; };
  return strip(z.toJSONSchema(s)) as Record<string, unknown>;
}
const EN_SHOT = /\bon[- ]?screen\b|\b(?:camera|zooms? (?:in|out)|cuts? to|fades? (?:in|out|to))\b|\b(?:title|logo|text|headline|bars?|lines?|circle|light|chart|background|icon|shape)s?\b.{0,24}\b(?:appears?|grows?|rises?|slides?|draws?|pulses?|glows?|peaks?|reveals?|opens?|spins?|moves?|lights? up)\b/i, AR_SHOT = /على الشاشة|الكاميرا|اللقطة|(?:خط|دائرة|ضوء|شعار|الشعار|النص|العنوان|الاسم|عمود|العمود|الخلفية|الشكل|نقطة).{0,24}(?:رسم|ظهر|ينبض|تنبض|نفتح|تحرك|تدور|يدور|يضيء|تضيء|لمع|يكبر|تكبر|رتفع|يتلاشى|تتلاشى|كتمل|ينغلق|تنغلق|يغلق)/;
/** Lines that tell a film-maker what to show instead of telling the viewer something ("the logo appears", «خط رفيع يرسم دائرة»). What the brief itself puts in quotes is meant to be read. */
export const stageDirections = (w: Words, brief: string): string[] => { const said = [...brief.matchAll(/["“«]([^"”»]+)["”»]/g)].map((m) => m[1]!.trim()), bad = (t: string) => (EN_SHOT.test(t) || AR_SHOT.test(t)) && !said.some((q) => q.includes(t) || t.includes(q)); return [["headline", w.headline], ["subline", w.subline], ...w.beats.flatMap((b, i) => [[`beats.${i}.title`, b.title], [`beats.${i}.note`, b.note]])].filter(([, t]) => bad(t!)).map(([k, t]) => `${k}: "${t}" describes the picture. Put that in "shot" and write here what the viewer is told: a promise, a benefit, a feeling`); };
const digits = (t: string) => t.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x660));
/** What the brief itself says about length and shape. */
export function secondsIn(brief: string): number | undefined { const t = digits(brief); const m = /(\d{1,3})(?:\s|-)*(?:seconds?|secs?|s\b|ثاني|ثوان)/iu.exec(t); if (m) return Number(m[1]); const n = /(\d)\s*(?:minutes?|mins?|دقيق|دقائق)/iu.exec(t); return n ? Number(n[1]) * 60 : /دقيقة (?:كاملة|واحدة)|\b(?:one|a full) minute\b/iu.test(t) ? 60 : undefined; }
export function aspectsIn(brief: string): Aspect[] {
  const out: Aspect[] = []; const add = (a: Aspect, r: RegExp) => { if (r.test(brief) && !out.includes(a)) out.push(a); };
  add("9:16", /9\s*[:x×]\s*16|vertical|reels?\b|tik\s?tok|shorts\b|stor(y|ies)\b|snap|عمودي|طولي|ريلز|تيك\s?توك|ستوري|سناب|شورتس/iu); add("1:1", /1\s*[:x×]\s*1(?!\d)|square|مربع/iu); add("4:5", /4\s*[:x×]\s*5/u); add("16:9", /16\s*[:x×]\s*9|horizontal|landscape|wide\s?screen|youtube(?!\s*shorts)|أفقي|افقي|عريض|يوتيوب(?!\s*شورتس)/iu); return out;
}
