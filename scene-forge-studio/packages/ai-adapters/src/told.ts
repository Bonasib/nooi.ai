// A brief that tells what happens ("…, then …, and it ends with «…»"): its events in order, its title and its last words. Each event gets a
// line and a picture of its own, drawn from the client's words, and what stands between quotation marks is shown letter for letter.
import { saidOf, seenIn, spoken } from "@forge/motion-engine/film"; import type { TimelineGraph } from "@forge/contracts"; import type { Words } from "./plan.ts"; import { givenWords, isPaper, isSnapFilm, logoOnly, meant, type FilmPart } from "./draws.ts";
export interface Told { title: string; events: string[]; end: string }
const bare = (t: string) => t.toLowerCase().normalize("NFKD").replace(/[\u064B-\u065F\u0670\u0640]/g, "").replace(/[إأآٱ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/[^\p{L}\p{N}]+/gu, "");
const MARK = /["“«]([^"”»]{1,80})["”»]/g, tidy = (t: string) => t.replace(/\s+/g, " ").replace(/^[\s.,،؛;:–-]+|[\s.,،؛;:–-]+$/g, "").trim();
const NAMES = /(?:بعنوان|عنوانه|عنوانها|العنوان|اسمه|titled|entitled|called|title(?: is)?|named)\s*:?\s*$/iu, LAST = /(?:ينتهي|وينتهي|تنتهي|وتنتهي|يختم|ويختم|يختتم|ويختتم|الختام|بالختام|النهاية|أخيرا|أخيراً|\bends?\b|\bending\b|\bfinish(?:es)?\b|\bclos(?:es|ing)\b|\bfinally\b)[^"“«.]{0,40}$/iu;
const NEXT = /\s*[،,;؛.]?\s*(?:(?<![\p{L}])(?:و?ثم|ف?بعدها|وبعدها|و?بعد ذلك|و?في النهاية|و?أخيراً|و?أخيرا)(?![\p{L}])|\b(?:and then|then|after that|finally|next)\b,?)\s*/iu, ENDS = /[،,;؛.]?\s*(?<!\p{L})(?:و?[يت]نتهي|و?[يت]ختم|و?[يت]ختتم)(?!\p{L})[^.]*|[,;.]?\s*(?:and\s+)?(?:it\s+)?\b(?:ends?|finish(?:es)?|closes)\s+(?:with|on|by)\b[^.]*/giu;
/** What the brief puts between quotation marks. */ export const quoted = (brief: string): string[] => [...new Set([...brief.matchAll(MARK)].map((m) => tidy(m[1]!)).filter((t) => t.length > 1))];
/** What happens in the brief, in its own order; null: it doesn't tell a story. */
export function toldIn(brief: string): Told | null {
  if (isPaper(brief) || isSnapFilm(brief) || logoOnly(brief) || givenWords(brief)) return null; let title = "", end = ""; for (const m of brief.matchAll(MARK)) { const before = brief.slice(Math.max(0, m.index - 60), m.index); if (!title && NAMES.test(before)) title = tidy(m[1]!); else if (LAST.test(before)) end = tidy(m[1]!); }
  let t = brief.replace(/(\d)\s*:\s*(\d)/g, "$1∶$2"); const head = /^[^:\n]{0,120}:/.exec(t)?.[0]; if (head && NEXT.test(t.slice(head.length))) t = t.slice(head.length); if (end) t = t.replace(ENDS, " . "); const parts = t.split(new RegExp(NEXT.source, "giu")).flatMap((p) => p.split(/\n+/)).map((p) => tidy(p.replace(/∶/g, ":").replace(/\b\d+\s*(?:seconds?|secs?)\b|\d+\s*(?:ثانية|ثواني|ثوان)/giu, ""))); const events = parts.filter((p) => p.split(" ").length > 1 && bare(p) !== bare(end)).map((p) => (p.length > 200 ? p.slice(0, 200).replace(/\s\S*$/, "") : p)).slice(0, 8);
  return events.length > 1 && parts.length > 1 ? { title, events, end } : null;
}
/** A few words that stand for an event when the writer gave it none. */
const brief_ = (e: string, max = 60): string => { const t = e.replace(/^(?:و|ثم)\s+/u, ""); if (t.length <= max + 12) return t; const first = tidy(t.split(/[،,;؛]|\s(?:وسط|بينما|while|amid)\s/u)[0]!); if (first.length <= max && first.split(" ").length > 1) return first; let o = ""; for (const w of t.split(" ")) { if ((o + " " + w).trim().length > max) break; o = (o + " " + w).trim(); } return tidy(o) || t.slice(0, max); };
/** The film told as the brief tells it: one line an event, the event itself as what is seen, and the closing words at the very end. */
export function tellAll(w: Words, q: Told): Words {
  const left = w.beats.map((b) => b), near = (e: string) => { const m = new Set(meant(e)); let best = -1, top = 0; left.forEach((b, i) => { if (!b || bare(b.title) === bare(q.end)) return; const have = new Set(meant(`${b.title} ${b.shot ?? ""} ${b.note}`)), k = [...m].filter((x) => have.has(x)).length / Math.max(2, m.size); if (k > top) { top = k; best = i; } }); return top >= 0.3 ? best : -1; };
  const had = new Set([bare(q.title || w.headline), bare(q.end)]), beats = q.events.map((e) => { const i = near(e), b = i >= 0 ? left[i]! : null; if (i >= 0) left[i] = undefined as never; let title = b && !had.has(bare(b.title)) ? b.title : brief_(e); if (had.has(bare(title))) title = brief_(e, 90); had.add(bare(title)); return { shot: e, title, note: "", seconds: Math.min(4, Math.max(2.4, b?.seconds ?? 2.6)) }; }), headline = q.title && q.title.length <= 60 ? q.title : w.headline;
  return { ...w, headline, subline: bare(w.subline) === bare(headline) ? "" : w.subline, cta: q.end ? "" : w.cta, beats: [...beats, ...(q.end ? [{ shot: "", title: q.end.slice(0, 60), note: "", seconds: 2 }] : [])] };
}
/** Words between quotation marks that no line says are added: a short one alone at the end, a long one under the headline. */
export function quotesIn(w: Words, brief: string): Words { const all = () => bare([w.headline, w.subline, w.cta, ...w.beats.flatMap((b) => [b.title, b.note])].join(" ")); for (const t of quoted(brief)) { if (all().includes(bare(t))) continue; if (t.length <= 60) w = { ...w, beats: [...w.beats, { shot: "", title: t, note: "", seconds: 2 }] }; else if (t.length <= 90) w = { ...w, subline: t }; } return w; }
/** Which of a film's lines must not be dropped when time is short: those with the client's own quoted words. */
export const mustStay = (line: string, brief: string): boolean => { const l = bare(line); return quoted(brief).some((t) => l.includes(bare(t))); };
/** What of the brief a finished film doesn't show: quoted words that are nowhere to be read, events without a line or a picture. Looked up in the film itself. */
export function missing(t: TimelineGraph, brief: string): { quotes: string[]; events: string[] } {
  const all = seenIn(t), say = spoken(all), text = bare(say.map((x) => x.text).join(" ")), each = [...say.map((x) => bare(x.text)), ...all.flatMap(({ l }) => saidOf(l).map(bare))], names = all.map(({ l }) => l.name ?? "").join(" · "), words = new Set(meant(`${say.map((x) => x.text).join(" ")} ${names}`)), q = toldIn(brief);
  return { quotes: quoted(brief).filter((x) => { const b = bare(x); return b && !each.some((y) => y.includes(b)) && !text.includes(b); }), events: (q?.events ?? []).filter((e) => { if (names.includes(e.slice(0, 60))) return false; const m = [...new Set(meant(e))]; return m.length > 0 && m.filter((x) => words.has(x)).length / m.length < 0.5; }) };
}
/** The scenes that leave the told events their own pictures: one line each, and only where nothing of the event can be drawn. */
export const besideTold = (s: FilmPart[], drawn: (line: number) => boolean): FilmPart[] => s.filter((x) => x.lines.length === 1 && !drawn(x.lines[0]!));
