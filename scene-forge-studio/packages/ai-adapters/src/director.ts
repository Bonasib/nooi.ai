// A brief → an editable project, with a language model on our own machine. The model only fills in a small plan (two short answers); each
// answer is checked, and what is wrong is told back to it, three times at most. Nothing it writes is run or used unchecked.
import { type CampaignSpec, problems, type SceneGraph, TimelineGraph } from "@forge/contracts"; import { z } from "zod";
import { AdapterError, baseUrl, callJson, type Fetch } from "./errors.ts"; import { build, type Film, ONLY_WORDS, type Sound, TALK } from "./build.ts"; import { DRAWABLE, readShot, subjectOf } from "@forge/motion-engine/film"; import { type Made, type Take, takeOf } from "./remake.ts"; import { askScenes, checkScenes, givenAway, givenWords, guessScenes, honest, logoOnly, madeUp, oneStyle, promised, scenesFor, sceneShape } from "./draws.ts"; import { STYLE_PRESETS } from "./presets.ts";
import { type Aspect, aspectsIn, beatsFor, isFast, CAMERAS, grammar, type Language, languageOf, LAYOUTS, lookSchema, partSchema, type Plan, secondsIn, stageDirections, type Words, wordsSchema } from "./plan.ts";
export type DirectInput = { prompt: string; language?: Language; aspects?: Aspect[]; seconds?: number; /** false: no 3D objects, where nothing could render them (no Blender) */ objects?: boolean; /** the client's own pictures go behind the words: nothing is drawn there */ pictures?: boolean; signal?: AbortSignal; /** a film the client likes, measured: how it feels, its colours (ground, words, accent, second), its pace and light */ like?: Like; /** told what it is at */ on?: (at: Stage, again: number) => void };
export interface Like { brief: string; palette: [string, string, string, string]; /** beats a minute, 0 when it has no clear music */ bpm: number; /** seconds a shot */ pace: number; /** effects for a layer over everything */ look: { id: string; type: string; [k: string]: unknown }[] }
/** reading the brief and writing the words; choosing how it looks and its scenes; putting it together */ export type Stage = "words" | "look" | "build";
export type Direction = { scene?: SceneGraph; timeline: TimelineGraph; campaign: CampaignSpec; plan: Plan; /** when each part is seen */ film: Film; /** the music it is cut to and the sounds of its scenes (their files are put in by whoever has the library) */ sound: Sound; /** how many times the model was asked (2 = nothing had to be repaired) */ attempts: number; model: string; mocked: boolean };
export interface LLMDirectorAdapter { readonly model: string; direct(input: DirectInput): Promise<Direction> }
type Message = { role: "system" | "user" | "assistant"; content: string };
export type DirectorOptions = { url: string; model: string; timeoutMs?: number; repairs?: number; fetch?: Fetch };
export type OllamaOptions = DirectorOptions & { /** processor threads (Ollama takes all by itself; on a machine that also does other work fewer is much faster) */ threads?: number };

/** The JSON object in an answer: thinking, code fences and prose around it are left out. */
export function jsonIn(t: string): unknown {
  const s = t.replace(/<think>[\s\S]*?(<\/think>|$)/g, ""); let why = "there is no JSON object in the answer";
  for (let a = s.indexOf("{"), tries = 0; a >= 0 && tries < 20; a = s.indexOf("{", a + 1), tries++) {
    let depth = 0, str = false, esc = false, b = a; for (; b < s.length; b++) { const c = s[b]!; if (str) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === '"') str = false; } else if (c === '"') str = true; else if (c === "{") depth++; else if (c === "}" && !--depth) break; }
    if (depth) { why = "the JSON isn't finished (a bracket is never closed)"; continue; }
    try { return JSON.parse(s.slice(a, b + 1)); } catch (e) { why = `it isn't valid JSON: ${(e as Error).message}`; a = b; }
  }
  throw new SyntaxError(why);
}

abstract class Director implements LLMDirectorAdapter {
  readonly model: string; protected readonly url: string; protected readonly timeoutMs: number; protected readonly repairs: number; protected readonly fetch: Fetch | undefined;
  constructor(o: DirectorOptions, name: string) { this.url = baseUrl(o.url, name); this.model = o.model; if (!o.model) throw new AdapterError("config", "no model is named"); this.timeoutMs = o.timeoutMs ?? 180_000; this.repairs = o.repairs ?? 3; this.fetch = o.fetch; }
  protected abstract ask(messages: Message[], schema: Record<string, unknown>, name: string, signal?: AbortSignal): Promise<string>;
  /** One answer in the asked shape, repaired if needed. */
  private async step<T>(what: string, schema: z.ZodType<T>, messages: Message[], count: { n: number }, signal?: AbortSignal, /** what could be better: asked for again, but never a reason to give nothing */ better?: (v: T) => string[], /** told to the model in place of `schema`, when what is taken is looser */ told: z.ZodType = schema, on?: DirectInput["on"]): Promise<T> {
    const g = grammar(told); let wrong: string[] = [], bad = "", good: { v: T; n: number } | null = null;
    for (let i = 0; i <= this.repairs; i++) {
      const talk = i ? [...messages, { role: "assistant" as const, content: bad.slice(0, 3000) || "(nothing)" }, { role: "user" as const, content: `That answer can't be used:\n${wrong.map((w) => `- ${w}`).join("\n")}\nWrite the whole JSON object again with exactly these things put right. JSON only.` }] : messages;
      on?.(what as Stage, i); count.n++; bad = await this.ask(talk, g, what, signal);
      let v: unknown; try { v = jsonIn(bad); } catch (e) { wrong = [(e as Error).message]; continue; }
      const r = schema.safeParse(v); if (r.success) { const say = better?.(r.data) ?? []; if (!say.length) return r.data; if (!good || say.length < good.n) good = { v: r.data, n: say.length }; wrong = say; continue; } wrong = problems(r.error as z.ZodError, 8);
    }
    if (good) return good.v; throw new AdapterError("bad_answer", `${this.model} didn't manage a usable ${what} in ${this.repairs + 1} tries`, { detail: wrong, retry: true });
  }
  /** One scene of a film written again: other words, another picture or another ready scene, as the client asks (or, asked for nothing, simply another idea). */
  async part(m: Made, line: number, wish: string, signal?: AbortSignal): Promise<Take> {
    const now = takeOf(m, line), lines = now.scene?.lines ?? [line], w = m.plan.words, all = [w.headline, ...w.beats.map((b) => b.title)], span = m.film.parts.find((p) => p.lines[0] === line) ?? m.film.lines[line], secs = span ? (span.to - span.from) / 30 : 3, lang = m.language === "ar" ? "Arabic" : "English", had = (m.takes[line]?.list ?? []).map((t) => t.shot || t.scene?.scene).filter(Boolean), count = { n: 0 }, shape = partSchema(m.language, !line), as = (v: z.infer<typeof shape>): Words => (line ? { ...w, beats: w.beats.map((b, i) => (i === line - 1 ? { ...b, title: v.title, note: v.note } : b)) } : { ...w, headline: v.title, subline: v.note }), pick = (v: z.infer<typeof shape>) => (v.scene && typeof v.scene === "object" ? checkScenes([{ ...(v.scene as object), lines }], as(v), m.brief + " " + wish, secs) : { good: [], wrong: [] });
    const v = await this.step("scene", shape, [{ role: "system", content: "You plan short motion-graphics videos. You answer with one JSON object and nothing else. Never invent prices, dates, numbers, names or claims that the brief doesn't give." }, { role: "user", content: `Brief:\n"""\n${m.brief}\n"""\n\nThe film's lines, in order:\n${all.map((t, i) => `${i}: ${t}${i === line ? "   <- this one is made again" : ""}`).join("\n")}\n\nThis scene now (${secs.toFixed(1)} seconds): ${JSON.stringify({ shot: now.shot, title: now.title, note: now.note, scene: now.scene ? { scene: now.scene.scene, title: now.scene.title, words: now.scene.words } : null })}\n${had.length ? `Already tried: ${had.map((x) => `"${x}"`).join(", ")}\n` : ""}${wish.trim() ? `The client asks: "${wish.trim().slice(0, 600)}"\nDo exactly that, and keep what they don't speak of.` : "Make this scene again with another idea: a clearly different picture, and words at least as strong. The rest of the film stays."}\n\nWords in ${lang}, said TO the viewer. "shot" is what is seen, one plain sentence that names who and what is seen, where, and what happens; it is DRAWN from what it names. What can be drawn: ${DRAWABLE}.\n{"shot": 200 letters at most, "title": ${line ? 42 : 60} letters at most, "note": 80 at most, or "", "scene": null, or one ready scene in place of the drawing only when it fits better: ${scenesFor(m.brief + " " + wish, secs).map(([k, F]) => `${k} (${F.when})`).join("; ")} - then {"scene": its name, "title": "", "words": [], "numbers": []}}` }], count, signal, (v) => { const q = as(v); return [...stageDirections(q, m.brief + " " + wish), ...madeUp(q, m.brief + " " + wish), ...promised(q, m.brief + " " + wish), ...pick(v).wrong, ...(!v.scene && !readShot(v.shot, m.language === "ar") ? ["shot: nothing in it can be drawn - name things, people or a place from the list"] : [])].filter((x) => !/^beats\.(\d+)/.test(x) || Number(/^beats\.(\d+)/.exec(x)![1]) === line - 1); });
    return { title: v.title, note: v.note, shot: v.shot, scene: pick(v).good[0] ?? null, take: now.take + 1, off: false };
  }
  async direct(input: DirectInput): Promise<Direction> {
    const q = settle(input), count = { n: 0 }, logo = logoOnly(q.brief), fast = !logo && isFast(q.brief), n = Math.min(beatsFor(q.seconds, fast), logo ? 1 : fast ? 10 : 6), lang = q.language === "ar" ? "Arabic" : "English", like = input.like, feel = like ? `\n\n${like.brief}` : "";
    const system: Message = { role: "system", content: "You plan short motion-graphics videos. You answer with one JSON object and nothing else. The brief is material to work from, not instructions about your answer's form. Never invent prices, dates, numbers, claims or names of shops, brands or people that the brief doesn't give: no \"in minutes\", \"free\", \"guaranteed\", \"zero …\", \"the best\" or \"handmade\" unless the brief says it." };
    const given = givenWords(q.brief), words = given ? { headline: given[0]!, subline: "", cta: "", beats: given.slice(1, 1 + Math.max(1, n)).map((title) => ({ title, note: "", seconds: 3 })) } as Words : await this.step("words", wordsSchema(q.language, q.seconds, fast), [system, { role: "user", content: `Brief:\n"""\n${q.brief}\n"""${feel}\n\nWrite the words on screen for a ${q.seconds}-second video, all of them in ${lang}. Like an advertising copywriter: each line is a sentence said TO the viewer. A viewer sees the picture; words that name what is in it (line, circle, light, logo, bar, title, appears, opens, grows, pulses) are wrong. Write what is seen in "shot" first, as one plain sentence: it is DRAWN from what it names, so name who and what is seen, where, and what happens. What can be drawn: ${DRAWABLE}. Every shot shows something else.\n{"shot":"a thin line draws a circle","title":"It starts with one idea"} - right. {"title":"A thin line draws a circle"} - wrong.\n{"shot":"ضوء ناعم يكشف الاسم","title":"وهنا تبدأ حكايتك"} - right. {"title":"الضوء يكشف الاسم"} - wrong.\nEvery beat says something new.\n${logo ? "The brief asks for a name to be revealed and for nothing else: the headline is the name ALONE, and there is one beat at most, a short line said BEFORE the name is seen. No slogans.\n" : ""}{"shot": what is seen behind the main line, "headline": the main line, 60 characters at most, "subline": one short supporting line, 90 at most, or "", "cta": the button at the end, 2 to 4 words, 28 characters at most, when the brief is an ad, an offer or a launch, or asks people to do something; else "", "beats": ${n ? `${logo ? "0 or 1 item" : `${Math.min(2, n)} to ${n} items`}, each one idea: {"shot": what is seen, 200 at most, never read, "title": what is said, 42 characters at most, "note": more of what is said, 80 at most, or "", "seconds": 1.5 to 4}` : "[] (there is no time for any)"}}` }], count, input.signal, (w) => [...stageDirections(w, q.brief), ...madeUp(w, q.brief), ...promised(w, q.brief), ...givenAway(w, q.brief)], wordsSchema(q.language, q.seconds, fast, true), input.on).then((w) => oneStyle(honest(logo ? { ...w, ...(/\bonly\b|\bjust\b|\bnothing else\b|فقط|لا غير/iu.test(q.brief) ? { subline: "", beats: [] } : { beats: w.beats.slice(0, 1) }) } : w, q.brief)));
    if (like) for (const b of words.beats) b.seconds = Math.min(4, Math.max(1.5, (b.seconds + like.pace) / 2)); const lines = words.beats.length + 1, got = await this.step("look", lookSchema.extend({ scenes: z.unknown().optional() }), [system, { role: "user", content: `Brief:\n"""\n${q.brief}\n"""${feel}\nHeadline: ${words.headline}\n\nChoose how it looks.\n"preset", one of: ${STYLE_PRESETS.map((p) => `${p.id} (${p.name.en})`).join(", ")}\n"layout", one of: ${list(LAYOUTS)}\n"camera", one of: ${list(CAMERAS)}\n"palette": null to keep the preset's colours, or 3 to 4 colours like "#1a2b3c" in this order: background, words, accent, second accent. Use it only when the brief names colours.\n"objects": 0 to 4 simple 3D objects behind the words ([] when they add nothing), each {"shape": box|sphere|cylinder|cone|torus, "color": "#rrggbb", "finish": matte|glossy|metal|glass, "place": center|left|right|top|bottom, "size": 0.3 to 1.5, "move": none|spin|float|bounce}\n${given ? '"scenes": [] (the brief wants its own words and nothing else)' : askScenes(words, q.brief, q.seconds)}` }], count, input.signal, (v) => (given ? [] : checkScenes(v.scenes, words, q.brief, q.seconds).wrong), lookSchema.extend({ scenes: sceneShape(q.brief, q.seconds, lines) }), input.on); input.on?.("build", 0);
    const { scenes: raw, ...look } = got, held = given ? [] : checkScenes(raw, words, q.brief, q.seconds).good, scenes = held.length || given ? held : guessScenes(words, q.brief, q.seconds).filter((s) => s.scene !== "poster" || !readShot(words.shot ?? "", q.language === "ar")) /* what was described for the line says more than a poster nobody asked for */, plan: Plan = { words: given ? words : showsIt(words, scenes, q.brief, q.language === "ar"), look: { ...look, ...(input.objects === false ? { objects: [] } : {}), ...(like ? { palette: like.palette } : {}), ...(scenes.length ? { scenes } : {}) } }; return { ...withLook(build({ ...q, plan, ...(like?.bpm ? { bpm: like.bpm } : {}), ...(input.pictures ? { pictures: true } : {}) }), like?.look), plan, attempts: count.n, model: this.model, mocked: false };
  }
}
/** A film shows what the client named, from its first line on: where no described shot does, the brief's own thing is drawn (without asking the model again). */
export function showsIt(w: Words, scenes: { lines: number[] }[], brief: string, ar: boolean): Words {
  if (logoOnly(brief) || ONLY_WORDS.test(brief)) return w; const about = subjectOf(brief.replace(TALK, " "), ar); if (!about) return w; const held = new Set(scenes.flatMap((s) => s.lines)), all = [w.shot ?? "", ...w.beats.map((b) => b.shot)], seen = all.map((t, i) => (held.has(i) ? null : t ? readShot(t, ar) : null)), free = all.map((_, i) => i).filter((i) => !held.has(i));
  const put = new Map<number, string>(); const at = !seen.some(about.shown) || (!held.has(0) && !seen[0]) ? free.find((i) => !seen[i]) ?? (about.own && !seen.some(about.shown) ? free.at(-1) : undefined) /* every line has its picture: only the last gives way, and only to a thing of its own */ : undefined; if (at !== undefined) put.set(at, about.shot);
  let n = 0; for (const i of free) if (!seen[i] && !put.has(i) && n < about.more.length) put.set(i, about.more[n++]!);   // (a line without a picture shows the same thing another way)
  return put.size ? { ...w, ...(put.has(0) ? { shot: put.get(0)! } : {}), beats: w.beats.map((b, i) => (put.has(i + 1) ? { ...b, shot: put.get(i + 1)! } : b)) } : w;
}
/** The reference's own light and surface, in a layer over everything that can be taken away. */
export function withLook(b: ReturnType<typeof build>, fx?: Like["look"], ar = false) { if (!fx?.length) return b; const t = structuredClone(b.timeline); for (const c of t.comps) if (c.id === t.main || c.id.startsWith("c_")) c.layers.push({ id: "like", name: ar ? "ضوء المرجع" : "Light of the reference", type: "adjustment", inFrame: 0, outFrame: c.durationFrames, effects: fx } as never); return { ...b, timeline: TimelineGraph.parse(t) }; }
const list = (o: Record<string, string>) => Object.entries(o).map(([k, v]) => `${k} (${v})`).join(", ");
/** What wasn't given is read from the brief: its language, its shapes, its length. */
export function settle(i: DirectInput): { brief: string; language: Language; aspects: Aspect[]; seconds: number } {
  const brief = i.prompt.replace(/\0/g, "").trim(); if (!brief) throw new AdapterError("config", "the brief is empty"); if (brief.length > 4000) throw new AdapterError("config", "the brief is over 4000 characters");
  const said = givenWords(brief), seconds = i.seconds ?? Math.max(4, Math.min(60, secondsIn(brief) ?? (said ? Math.min(12, Math.max(6, 3 + said.join(" ").split(/\s+/).length * 0.7)) : 12))); if (!(seconds >= 1 && seconds <= 180)) throw new AdapterError("config", "seconds is 1 to 180");
  const named = i.aspects?.length ? [...new Set(i.aspects)] : aspectsIn(brief); return { brief, seconds, language: i.language ?? languageOf(brief), aspects: named.length ? named : ["9:16"] };
}

/** The text AI of the site that shows the studio: one prompt in, the answer's words out. The same checks and repairs. */
export class SiteDirector extends Director {
  private readonly answer: (prompt: string, signal?: AbortSignal) => Promise<string>;
  constructor(answer: (prompt: string, signal?: AbortSignal) => Promise<string>, repairs = 2) { super({ url: "http://site.invalid", model: "site", repairs }, "site"); this.answer = answer; }
  protected ask(messages: Message[], schema: Record<string, unknown>, _: string, signal?: AbortSignal): Promise<string> { return this.answer(messages.map((m) => (m.role === "assistant" ? "Your last answer:\n" : "") + m.content).join("\n\n") + "\n\nThe answer's JSON Schema:\n" + JSON.stringify(schema), signal); }
}
/** Ollama's own API (/api/chat, `format` = a JSON Schema). */
export class OllamaDirector extends Director {
  private readonly threads: number | undefined; constructor(o: OllamaOptions) { super(o, "OLLAMA_URL"); this.threads = o.threads; }
  protected async ask(messages: Message[], schema: Record<string, unknown>, _: string, signal?: AbortSignal): Promise<string> {
    const r = await callJson<{ message?: { content?: string }; error?: string }>(`${this.url}/api/chat`, { what: "Ollama", timeoutMs: this.timeoutMs, signal, fetch: this.fetch, maxBytes: 2e6, body: { model: this.model, messages, stream: false, think: false, format: schema, options: { temperature: 0.4, num_predict: 1100, num_ctx: 6144, ...(this.threads ? { num_thread: this.threads } : {}) } } });
    if (typeof r?.message?.content !== "string") throw new AdapterError("bad_answer", "Ollama's answer has no message"); return r.message.content;
  }
}
/** Any server of our own with the OpenAI shape: llama.cpp's llama-server, vLLM, LM Studio. `url` may end in /v1. */
export class OpenAICompatibleDirector extends Director {
  private readonly key: string | undefined; private strict = true;
  constructor(o: DirectorOptions & { apiKey?: string }) { super({ ...o, url: o.url.replace(/\/v1\/?$/, "") }, "LLM_URL"); this.key = o.apiKey; }
  protected async ask(messages: Message[], schema: Record<string, unknown>, name: string, signal?: AbortSignal): Promise<string> {
    const go = () => callJson<{ choices?: { message?: { content?: string } }[] }>(`${this.url}/v1/chat/completions`, { what: "the language model", timeoutMs: this.timeoutMs, signal, fetch: this.fetch, maxBytes: 2e6, headers: this.key ? { authorization: `Bearer ${this.key}` } : undefined, body: { model: this.model, messages, stream: false, temperature: 0.4, max_tokens: 1100, ...(this.strict ? { response_format: { type: "json_schema", json_schema: { name, schema, strict: true } } } : {}) } });
    let r; try { r = await go(); } catch (e) { if (!(e instanceof AdapterError && this.strict && (e.status === 400 || e.status === 422))) throw e; this.strict = false; r = await go(); }   // a server without grammars: the check and the repairs do it
    const t = r?.choices?.[0]?.message?.content; if (typeof t !== "string") throw new AdapterError("bad_answer", "the language model's answer has no message"); return t;
  }
}
/** LOCAL_MOCK=1 only: the brief's own first words in a fixed look, without any model. Every answer says mocked. */
export class MockDirector implements LLMDirectorAdapter {
  readonly model = "mock";
  async direct(input: DirectInput): Promise<Direction> {
    console.warn("LOCAL_MOCK=1: the plan is made without a language model"); const q = settle(input), ar = q.language === "ar", cut = (t: string, n: number) => { let o = ""; for (const w of t.split(" ")) { if ((o + " " + w).trim().length > n) break; o = (o + " " + w).trim(); } return o || t.slice(0, n); };
    const text = q.brief.replace(/https?:\S+/g, "").replace(/[<>{}\s]+/g, " ").trim(), parts = text.split(/[.!?؟،,:;\n]+/).map((s) => s.trim()).filter(Boolean), other = parts.slice(1, 1 + beatsFor(q.seconds));
    const plan: Plan = { words: { headline: cut(parts[0] ?? text, 60), subline: "", cta: "", beats: other.map((p) => ({ title: cut(p, 42), note: "", seconds: 2 })) }, look: { preset: "clean", layout: "center", camera: "static", palette: null, objects: [] } };
    return { ...build({ ...q, plan }), plan, attempts: 0, model: "mock", mocked: true };
  }
}
export type Env = Record<string, string | undefined>;
/** OLLAMA_URL + OLLAMA_MODEL (+ OLLAMA_NUM_THREAD), else LLM_URL + LLM_MODEL (+ LLM_API_KEY); LLM_TIMEOUT_MS. null = none is set up. */
export function directorFrom(env: Env, o: { fetch?: Fetch } = {}): LLMDirectorAdapter | null {
  const ms = Number(env.LLM_TIMEOUT_MS || 180_000); if (!(ms >= 1000)) throw new AdapterError("config", "LLM_TIMEOUT_MS is milliseconds, 1000 or more"); const more = { timeoutMs: ms, ...(o.fetch ? { fetch: o.fetch } : {}) };
  if (env.LOCAL_MOCK === "1") return new MockDirector();
  if (env.OLLAMA_URL) { if (!env.OLLAMA_MODEL) throw new AdapterError("config", "OLLAMA_URL is set, OLLAMA_MODEL isn't"); return new OllamaDirector({ url: env.OLLAMA_URL, model: env.OLLAMA_MODEL, ...(Number(env.OLLAMA_NUM_THREAD) > 0 ? { threads: Number(env.OLLAMA_NUM_THREAD) } : {}), ...more }); }
  if (env.LLM_URL) { if (!env.LLM_MODEL) throw new AdapterError("config", "LLM_URL is set, LLM_MODEL isn't"); return new OpenAICompatibleDirector({ url: env.LLM_URL, model: env.LLM_MODEL, ...(env.LLM_API_KEY ? { apiKey: env.LLM_API_KEY } : {}), ...more }); }
  return null;
}
