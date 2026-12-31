// Plan → TimelineGraph, SceneGraph, CampaignSpec. Plain code: the same plan always gives the same documents, and every layer stays editable.
// A layer's `start` is where it comes in, so its keyframes and its text animation count from its own first frame.
import { type Appear, CampaignSpec, type CameraPath, type EffectInput, type LayerInput, type MotionStylePreset, PLATFORMS, problems, SAFE_AREAS, SceneGraph, type SceneNode, TimelineGraph, type TimelineInput } from "@forge/contracts";
import type { z } from "zod"; import { AdapterError } from "./errors.ts"; import { autoCues, BLOCKS, CODE_ART, transitionCues, type Cue, FILM, type Look as Colours, type MusicStyle, thingFor } from "@forge/motion-engine/film"; import { cutsFor, drawingFor } from "./cuts.ts"; import { type FilmPart, logoOnly } from "./draws.ts"; import type { Aspect, Language, Look, Plan } from "./plan.ts"; import { ARABIC, LATIN, WIDTHS } from "./widths.ts"; import { presetById, STYLE_PRESETS, WHOLE_PICTURE } from "./presets.ts";
export const FPS = 30; export const SCENE_ASSET = "scene3d";
export type BuildInput = { brief: string; plan: Plan; language: Language; aspects: Aspect[]; seconds: number; id?: string; /** the music's speed, when it is known */ bpm?: number };
export type Built = { timeline: TimelineGraph; scene?: SceneGraph; campaign: CampaignSpec; sound: Sound };
/** Sounds are named, not carried: the music is made, and the files are fetched, by the page (web-studio/src/sound.ts). */
export type Sound = { music: { style: MusicStyle; bpm: number; seed: number; /** seconds where its drums come in */ drop: number }; cues: Cue[] };
// each look's music; the tempi are those whose beat is a whole number of frames (120 → 15, 100 → 18, 90 → 20)
const NIGHT: [MusicStyle, number] = ["garage", 120], BRIGHT: [MusicStyle, number] = ["house", 120], LIGHT: [MusicStyle, number] = ["pop", 100], CALM: [MusicStyle, number] = ["glow", 90], TUNE: Record<string, [MusicStyle, number]> = { "neon-glow": NIGHT, halftone: LIGHT, "paper-cutout": LIGHT, "doodle-outline": LIGHT, chromatic: NIGHT, "film-grain": CALM, glitch: NIGHT, clean: BRIGHT, luxury: CALM, retro: LIGHT, "soft-pastel": CALM, "bold-pop": BRIGHT };

// ---- colour
const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255) as [number, number, number];
const lum = (c: string) => { const [r, g, b] = rgb(c).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as [number, number, number]; return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a: string, b: string): number => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const readable = (on: string, want: string, min = 4.5) => (contrast(on, want) >= min ? want : contrast(on, "#ffffff") >= contrast(on, "#111111") ? "#ffffff" : "#111111");
const mix = (a: string, b: string, t: number) => { const x = rgb(a), y = rgb(b); return "#" + x.map((v, i) => Math.round(255 * (v + (y[i]! - v) * t)).toString(16).padStart(2, "0")).join(""); };

// ---- words: how big they may be, worked out from the motion engine's own fonts (widths.ts)
export const BODY = "Geist, IBM Plex Sans Arabic, sans-serif", DISPLAY = "Forge Display, Geist, IBM Plex Sans Arabic, sans-serif";   // (Forge Display = Anton + Lalezar, one weight)
const AR = new Map([...ARABIC].map((c, i) => [c, i])), LA = new Map([...LATIN].map((c, i) => [c, i])), MARK = /[\u064b-\u065f\u0670]/, ALONE = "ء،؛؟٠١٢٣٤٥٦٧٨٩", ENDS = "آأؤإاةدذرزوى" + ALONE;   // ENDS: letters the next one never joins
/** The width of a line in em. */
export function widthOf(text: string, font = BODY): number {
  const k = font === DISPLAY ? "display" : "body", s = [...text].filter((c) => !MARK.test(c)); let n = 0;
  s.forEach((c, i) => { const a = AR.get(c); if (a === undefined) { const l = LA.get(c); n += l === undefined ? (c === "…" ? 800 : 620) : WIDTHS.latin[k][l]!; return; }
    const p = s[i - 1], q = s[i + 1], before = !!p && AR.has(p) && !ENDS.includes(p) && !ALONE.includes(c), after = !!q && AR.has(q) && !ENDS.includes(c) && !ALONE.includes(q); n += WIDTHS.arabic[k][a]![before ? (after ? 2 : 3) : after ? 1 : 0]!; });
  return n / 1000;
}
export function wrap(text: string, room: number, font = BODY): string[] { const out: string[] = [], gap = widthOf(" ", font); let row = "", n = 0; for (const w of text.split(/\s+/)) { const k = widthOf(w, font); if (row && n + gap + k > room) { out.push(row); row = w; n = k; } else { n += k + (row ? gap : 0); row = row ? `${row} ${w}` : w; } } if (row) out.push(row); return out; }
/** The biggest size (px) at which the text fits a box, and how high it then is. */
export function fit(text: string, room: number, h: number, max: number, lineHeight: number, lines = 3, font = BODY): { size: number; height: number; lines: number } {
  const w = room * 0.97, longest = Math.max(...text.split(/\s+/).map((x) => widthOf(x, font)));
  for (let size = Math.round(max); ; size = Math.floor(size * 0.94)) { const rows = wrap(text, w / size, font).length, height = rows * size * lineHeight; if (size <= 14 || (rows <= lines && height <= h && longest * size <= w)) return { size, height, lines: rows }; }
}

const hash = (t: string) => { let a = 0x811c9dc5, b = 0x1000193; for (const c of t) { a = Math.imul(a ^ c.codePointAt(0)!, 0x01000193) >>> 0; b = Math.imul(b + c.codePointAt(0)!, 0x85ebca6b) >>> 0; } return a.toString(36) + b.toString(36); };
const ANIM: Record<MotionStylePreset["animator"], (rtl: boolean, px: number) => Record<string, unknown> | undefined> = {
  rise: (_, px) => ({ by: "word", from: { y: px * 0.6, opacity: 0 }, stagger: 3, duration: 18 }), pop: () => ({ by: "word", from: { scale: 0.4, opacity: 0 }, stagger: 3, duration: 20, spring: { mass: 1, stiffness: 170, damping: 13 } }),
  slam: () => ({ by: "word", from: { scale: 2.2, opacity: 0, blur: 12 }, stagger: 4, duration: 10 }), blur: () => ({ by: "word", from: { blur: 22, opacity: 0, scale: 1.04 }, stagger: 4, duration: 22 }),
  slide: (rtl, px) => ({ by: "line", from: { x: px * (rtl ? 2.4 : -2.4), opacity: 0 }, stagger: 5, duration: 18 }), none: () => undefined };

/** Opening · beats · end, in whole frames that add up to the asked length. */
export function sections(seconds: number, beats: number[]): { from: number; to: number }[] { return cut(seconds, [3, ...beats, endOf(seconds)].map((want) => ({ want, least: 0 }))); }
const endOf = (seconds: number) => Math.min(3, Math.max(1.5, seconds * 0.22));
/** Parts one after another: each as long as it likes, in proportion, but never under its least; the cuts on the music's beat. */
function cut(seconds: number, parts: { want: number; least: number }[], beat = 1): { from: number; to: number }[] {
  const total = Math.round(seconds * FPS); let lo = 0, hi = 100; for (let i = 0; i < 60; i++) { const k = (lo + hi) / 2; if (parts.reduce((a, p) => a + Math.max(p.least, p.want * k), 0) > seconds) hi = k; else lo = k; } let at = 0, acc = 0;
  return parts.map((p, i) => { acc += Math.max(p.least, p.want * lo); const to = i === parts.length - 1 ? total : Math.max(at + 1, Math.min(total - (parts.length - 1 - i), Math.round(Math.round((acc * FPS) / beat) * beat))), r = { from: at, to }; at = to; return r; });
}
const NAMES = new Set(["ring", "logo3d", "ice3d"]);   // scenes that end with the name standing
type Span = { from: number; to: number }; type Film = { /** when each line's words are seen (null: a scene has its place, or there was no room) */ lines: (Span | null)[]; end: Span | null; parts: (FilmPart & Span)[]; beat: number };
/** The film's parts in time. What there is no room for goes: beats of words first, from the last; then a scene, whose lines come back as words. */
export function film(i: Pick<BuildInput, "plan" | "seconds"> & { brief?: string }, beat: number): Film {
  const { beats, cta } = i.plan.words, all = i.plan.look.scenes ?? []; let scenes = [...all], skip = new Set<number>();
  for (;;) { const used = new Map(scenes.flatMap((s) => s.lines.map((n) => [n, s] as const))), units: { line?: number; scene?: FilmPart; end?: true; want: number; least: number }[] = []; [3, ...beats.map((b) => b.seconds)].forEach((want, n) => { const s = used.get(n); if (s) { if (s.lines[0] === n) units.push({ scene: s, want: FILM[s.scene]!.best, least: FILM[s.scene]!.least }); } else if (!skip.has(n)) units.push({ line: n, want: scenes.length && !n ? 2.4 : want, least: n ? 1.2 : 1.5 }); }); const last = !cta && logoOnly(i.brief ?? "") ? units.findIndex((u) => u.scene && NAMES.has(u.scene.scene)) : -1; if (last >= 0) units.push({ ...units.splice(last, 1)[0]!, want: Math.max(5, i.seconds * 0.6) }); /* a film that reveals a name ends on it */ if (cta) units.push({ end: true, want: endOf(i.seconds), least: 1.5 });
    if (scenes.length && units.reduce((a, u) => a + u.least, 0) > i.seconds) { const spare = units.filter((u) => u.line).at(-1); if (spare) skip.add(spare.line!); else { scenes = scenes.slice(0, -1); skip = new Set(); } continue; }
    const t = cut(i.seconds, scenes.length ? units : units.map((u) => ({ want: u.want, least: 0 })), beat); return { beat, lines: [0, ...beats.map((_, n) => n + 1)].map((n) => t[units.findIndex((u) => u.line === n)] ?? null), end: t[units.findIndex((u) => u.end)] ?? null, parts: units.flatMap((u, n) => (u.scene ? [{ ...u.scene, ...t[n]! }] : [])) }; }
}
/** The film's colours as the engine's scenes take them. */
export const colours = (pal: readonly string[]): Colours => { const bg = pal[0]!, ink = readable(bg, pal[1]!), dark = lum(bg) < 0.22, a = pal[2]!, accent = contrast(bg, a) >= 1.6 ? a : contrast(bg, pal[3] ?? a) >= 1.6 ? pal[3]! : ink, two = pal[3] ?? mix(accent, bg, 0.4); return { bg, ink, mute: readable(bg, mix(ink, bg, 0.35), 3.2), card: mix(bg, dark ? "#ffffff" : "#ffffff", dark ? 0.09 : 0.72), line: mix(bg, ink, 0.2), accent, on: readable(accent, bg), dark, glow: [bg, mix(bg, accent, dark ? 0.24 : 0.2), mix(bg, two, dark ? 0.16 : 0.22), mix(bg, accent, dark ? 0.1 : 0.08)], tones: [accent, mix(accent, bg, 0.45), two, mix(two, ink, 0.25)] }; };
/** Big numbers in thousands or millions, all of a scene in the same unit and none rounded (the engine counts to 100,000). */
export const shown = (ns: FilmPart["numbers"], ar: boolean): FilmPart["numbers"] => { const top = Math.max(0, ...ns.map((n) => Math.abs(n.value))), [k, unit] = top <= 1e5 ? [1, ""] : top < 1e6 ? [1e3, ar ? " ألف" : "K"] : top < 1e9 ? [1e6, ar ? " مليون" : "M"] : [1e9, ar ? " مليار" : "B"]; return k === 1 ? ns : ns.map((n) => ({ ...n, value: +(n.value / k).toPrecision(12), suffix: (unit + (n.suffix ? " " + n.suffix : "")).slice(0, 12) })); };

function composition(aspect: Aspect, i: BuildInput, preset: MotionStylePreset, look: Look, scene: { frames: number } | null, F: Film, out: { comps: z.input<typeof TimelineGraph>["comps"]; cues: Cue[] }): z.input<typeof TimelineGraph>["comps"][number] {
  const size = PLATFORMS[aspect], W = size.width, H = size.height, short = Math.min(W, H), rtl = i.language === "ar", N = (en: string, ar: string) => (rtl ? ar : en), total = Math.round(i.seconds * FPS);
  const ins = SAFE_AREAS[aspect]!.reduce((a, s) => a.map((v, k) => Math.max(v, s.insets[k]!)) as typeof a, [0, 0, 0, 0] as [number, number, number, number]), side = Math.max(ins[0], ins[2]);   // (the same on both sides, so centred words stay centred)
  const pal = (look.palette && look.palette.length >= 3 ? look.palette : preset.palette), bg = pal[0]!, text = readable(bg, pal[1]!), accent = pal[2]!, accent2 = pal[3] ?? mix(accent, bg, 0.4), tall = H > W * 1.1;
  const layers: LayerInput[] = [], own = preset.effects.filter((e) => !WHOLE_PICTURE.has(e.type)), all = preset.effects.filter((e) => WHOLE_PICTURE.has(e.type));
  // the place of the words: left, top, right, bottom in parts of the frame
  const L = side, R = 1 - side, T = ins[1], B = 1 - ins[3], half = look.layout === "side" && !tall;
  const area = half ? (rtl ? [0.52, T, R, B] : [L, T, 0.48, B]) : look.layout === "lower" || (look.layout === "side" && tall) || (scene && tall) ? [L, T + (B - T) * 0.5, R, B] : [L, T, R, B]; const [x0, y0, x1, y1] = area as [number, number, number, number];
  const align = half ? "start" as const : "center" as const, ax = half ? (rtl ? 1 : 0) : 0.5, px = half ? (rtl ? x1 : x0) : (x0 + x1) / 2, boxW = (x1 - x0) * W;

  // ---- behind the words
  layers.push({ id: "background", name: N("Background", "الخلفية"), type: "solid", color: bg, outFrame: total });
  const drift = look.camera === "static" ? 0.02 : 0.08, wash = (c: string) => (lum(bg) > 0.35 && lum(c) < lum(bg) * 0.35 ? mix(c, bg, 0.72) : c) /* a dark light on a light ground is only a dirty spot */, orb = (id: string, name: string, color: string, x: number, y: number, k: number, d: number): LayerInput => ({ id, name, type: "shape", shape: "ellipse", size: [short * k, short * k], fill: wash(color), outFrame: total, transform: { position: { keys: [{ f: 0, v: [x, y], ease: "easeInOut" }, { f: Math.max(1, total - 1), v: [x + drift * d, y - drift * 0.7], ease: "easeInOut" }] }, opacity: 0.42 }, effects: [{ id: "soft", type: "blur", radius: Math.round(short * 0.14) }] });
  layers.push(orb("orb_a", N("Soft light 1", "ضوء ناعم ١"), accent, 0.18, 0.2, 0.9, 1), orb("orb_b", N("Soft light 2", "ضوء ناعم ٢"), accent2, 0.86, 0.82, 0.8, -1));
  const art = scene || F.parts.some((p) => p.numbers.length > 1) ? null /* petals because a quarter is called spring: not under a chart */ : drawingFor(i.brief), A = art ? CODE_ART[art]! : null; if (A) { layers.splice(1, 2, { id: "drawing", name: i.language === "ar" ? A.ar : A.en, type: "code", code: A.code, colors: [bg, accent, accent2, mix(accent, text, 0.5)], outFrame: total, transform: { opacity: 0.5 } }); }
  if (scene) { const at: [number, number] = half ? [rtl ? 0.27 : 0.73, 0.5] : tall ? [0.5, T + (B - T) * 0.24] : [0.5, look.layout === "lower" ? 0.36 : 0.5]; layers.push({ id: "objects", name: N("3D objects", "أشكال ثلاثية الأبعاد"), type: "sequence", asset: SCENE_ASSET, fit: "contain", loop: scene.frames < total, outFrame: total, transform: { position: at, scale: tall ? [1, 1] : half ? [0.86, 0.86] : [0.8, 0.8], opacity: { keys: [{ f: 0, v: 0, ease: "easeOut" }, { f: 12, v: 1, ease: "linear" }] } } }); }

  // ---- the sections' words
  const fade = (n: number) => { const out = Math.max(1, Math.min(8, Math.floor(n / 4))); return { keys: [{ f: n - 1 - out, v: 1, ease: "easeIn" as const }, { f: n - 1, v: 0, ease: "linear" as const }] }; };
  const word = (id: string, name: string, s: { from: number; to: number }, t: string, f: { size: number }, y: number, o: { color?: string; weight?: number; delay?: number; effects?: boolean; last?: boolean; lh?: number; w?: number; centre?: boolean } = {}): void => {
    const anim = ANIM[preset.animator](rtl, f.size), from = s.from + (o.delay ?? 0);
    layers.push({ id, name, type: "text", text: t, font: o.weight ? BODY : DISPLAY, size: f.size, weight: o.weight ?? 400, color: o.color ?? text, align: o.centre ? "center" : align, direction: rtl ? "rtl" : "ltr", lineHeight: o.lh ?? LH, maxWidth: Math.min(1, Math.max(0.05, o.w ?? roomW / W)), inFrame: from, outFrame: s.to, start: from, ...(anim ? { animator: anim } : {}), transform: { anchor: [o.centre ? 0.5 : ax, 0.5], position: [o.centre ? 0.5 : px, y], opacity: o.last ? 1 : fade(s.to - from), /* never quite still: a slow push for as long as it is read */ ...(look.camera !== "static" && s.to - from > 45 ? { scale: { keys: [{ f: 0, v: [1, 1], ease: "linear" as const }, { f: s.to - from - 1, v: [1.06, 1.06], ease: "linear" as const }] } } : {}) }, effects: o.effects ? own.map((e) => ({ ...e }) as EffectInput) : [] });
  };
  const LH = rtl ? 1.45 : 1.15, big = look.layout === "big" ? 1.25 : 1, card = look.layout === "card", pad = card ? short * 0.05 : 0, roomW = boxW - pad * 2, roomH = (y1 - y0) * H - pad * 2;
  if (card) layers.push({ id: "card", name: N("Card", "بطاقة"), type: "shape", shape: "rect", size: [boxW, Math.min(roomH + pad * 2, short * 1.05)], radius: short * 0.045, fill: mix(bg, text, 0.1), outFrame: total, transform: { position: [(x0 + x1) / 2, (y0 + y1) / 2], scale: { spring: { stiffness: 130, damping: 15 }, from: [0.86, 0.86], to: [1, 1], at: 0 }, opacity: 0.92 } });
  const cardH = card ? Math.min(roomH, short * 1.05 - pad * 2) : roomH, cardText = card ? readable(mix(bg, text, 0.1), text) : text;
  /** Two texts under each other, together in the middle of the area. */
  const pair = (id: string, s: { from: number; to: number }, a: string, b: string, k: number, main: boolean): void => {
    const f = fit(a, roomW, cardH * (b ? 0.62 : 0.95), short * k * big, LH, main ? 3 : 2, DISPLAY), g = b ? fit(b, roomW, cardH * 0.3, Math.min(short * (tall ? 0.056 : 0.046), f.size * 0.5), LH, 3) : null, gap = g ? g.size * 0.4 : 0, h = f.height + (g ? gap + g.height : 0), top = (y0 + y1) / 2 - h / 2 / H;
    word(id, main ? N("Headline", "العنوان") : `${N("Beat", "جملة")} · ${a}`.slice(0, 80), s, a, f, top + f.height / 2 / H, { color: cardText, effects: true });
    if (g) word(`${id}_note`, N("Small words", "السطر الصغير"), s, b, g, top + (f.height + gap + g.height / 2) / H, { color: mix(cardText, bg, 0.12), weight: 500, delay: Math.min(8, Math.floor((s.to - s.from) / 5)) });
  };
  const { headline, subline, cta, beats } = i.plan.words; if (F.lines[0]) pair("headline", F.lines[0], headline, subline, 0.17, true); beats.forEach((b, n) => { const s = F.lines[n + 1]; if (s) pair(`beat_${n + 1}`, s, b.title, b.note, 0.145, false); });
  // ---- the end: the headline once more, smaller, and the button
  if (F.end) { const end = F.end, f = fit(headline, roomW, cardH * 0.5, short * 0.12, LH, 3, DISPLAY), c = fit(cta, roomW * 0.8, short * 0.12, short * 0.06, 1.3, 1), bw = Math.min(roomW, widthOf(cta) * c.size * 1.04 + c.size * 2), bh = c.size * 2.1, gap = c.size * 0.9, top = (y0 + y1) / 2 - (f.height + gap + bh) / 2 / H, by = top + (f.height + gap + bh / 2) / H;
  word("end_headline", N("Headline · end", "العنوان · النهاية"), end, headline, f, top + f.height / 2 / H, { color: cardText, effects: true, last: true });
  const bx = half ? (rtl ? x1 - bw / 2 / W : x0 + bw / 2 / W) : (x0 + x1) / 2, cf = end.from + Math.min(8, Math.floor((end.to - end.from) / 4)), pop = { spring: { stiffness: 190, damping: 12 }, from: [0.5, 0.5] as [number, number], to: [1, 1] as [number, number], at: 0 }, see = { keys: [{ f: 0, v: 0, ease: "easeOut" as const }, { f: 5, v: 1, ease: "linear" as const }] };
  layers.push({ id: "cta_button", name: N("Button", "الزر"), type: "shape", shape: "rect", size: [bw, bh], radius: bh / 2, fill: accent, inFrame: cf, outFrame: total, start: cf, transform: { position: [bx, by], scale: pop, opacity: see } });
  layers.push({ id: "cta", name: N("Call to action", "دعوة للفعل"), type: "text", text: cta, font: BODY, size: c.size, weight: 700, color: readable(accent, bg), align: "center", direction: rtl ? "rtl" : "ltr", lineHeight: 1.3, maxWidth: Math.min(1, Math.max(0.05, (bw * 1.05) / W)), inFrame: cf, outFrame: total, start: cf, transform: { position: [bx, by], scale: pop, opacity: see } }); }
  // ---- what is drawn: each scene a composition of its own, over the words' background, in on the beat and away again before words
  out.cues.push(...autoCues({ id: "w", width: W, height: H, fps: FPS, durationFrames: total, layers: layers.filter((l) => l.type === "text").map((l) => ({ ...l, enabled: true, transform: { position: l.transform?.position ?? [0.5, 0.5] } })) } as never).map((c) => ({ ...c, db: (c.db ?? 0) - 3 })));
  const turns = cutsFor(i.brief, preset.id);
  F.parts.forEach((p, n) => { const id = `${compId(aspect)}_scene_${n + 1}`, next = F.parts.some((q) => q.from === p.to), words = !next && p.to < total, to = Math.min(total, p.to + (next ? 18 : words ? 12 : 0)), B = BLOCKS[p.scene]!, S = FILM[p.scene]!, b = B.make({ id, width: W, height: H, fps: FPS, frames: to - p.from, beat: F.beat, colors: colours(pal), plain: true, wave: !!S.own, title: p.title, words: p.words, thing: thingFor([p.title, ...p.words, i.brief].join(" ")), numbers: shown(p.numbers, i.language === "ar") }), come: z.input<typeof Appear> | undefined = !p.from ? undefined : S.enter === "push" ? { kind: "push", frames: 16, angle: rtl ? 0 : 180, ease: [0.7, 0, 0.1, 1] } : { kind: turns[n % turns.length]!, frames: 20 };
    out.comps.push(...(b.comps as typeof out.comps)); layers.push({ id: `scene_${n + 1}`, name: i.language === "ar" ? B.ar : B.en, type: "precomp", comp: b.main, fit: "none", inFrame: p.from, outFrame: to, start: p.from, ...(come ? { enter: come } : {}), ...(words ? { exit: { kind: "zoom", frames: 12, amount: 0.8, ease: "easeIn" } } : {}) }); if (come) out.cues.push(...transitionCues(come.kind, come.frames ?? 18, FPS).map((c) => ({ ...c, f: c.f + p.from, db: (c.db ?? 0) - 2 }))); out.cues.push(...b.cues.filter((c) => c.f < p.to - p.from).map((c) => ({ ...c, f: c.f + p.from }))); });
  if (all.length) layers.push({ id: "look", name: rtl ? "المظهر" : `Look · ${preset.name.en}`, type: "adjustment", outFrame: total, effects: all.map((e) => ({ ...e }) as EffectInput) });
  return { id: compId(aspect), width: W, height: H, fps: FPS, durationFrames: total, background: bg, layers };
}
export const compId = (a: Aspect): string => "c_" + a.replace(":", "x");

const WHERE: Record<Look["objects"][number]["place"], [number, number]> = { center: [0, 0], left: [-1.5, 0], right: [1.5, 0], top: [0, 1.4], bottom: [0, -1.4] };
function sceneOf(id: string, look: Look, seconds: number, accent: string): SceneGraph | undefined {
  if (!look.objects.length) return undefined; const total = Math.round(seconds * FPS), loop = 4 * FPS, still = look.camera === "static", D = still ? Math.min(loop, total) : total, used = new Map<string, number>();
  const nodes: z.input<typeof SceneNode>[] = [], tracks: z.input<typeof SceneGraph>["tracks"] = [];
  look.objects.forEach((o, n) => { const k = used.get(o.place) ?? 0; used.set(o.place, k + 1); const [x, y] = WHERE[o.place], s = o.size, id = `${o.shape}_${n + 1}`, pos: [number, number, number] = [x + k * 0.75 * (n % 2 ? -1 : 1), y + k * 0.6, -k * 0.8], glass = o.finish === "glass";
    const params = { box: { width: s, height: s, depth: s }, sphere: { radius: s * 0.62, segments: 48 }, cylinder: { radiusTop: s * 0.5, radiusBottom: s * 0.5, height: s * 1.1, segments: 48 }, cone: { radius: s * 0.6, height: s * 1.2, segments: 48 }, torus: { radius: s * 0.6, tube: s * 0.22, segments: 64 } }[o.shape];
    nodes.push({ id, name: `${o.finish} ${o.shape}`, type: o.shape, params, transform: { position: pos, rotation: [18, o.move === "spin" ? 0 : 28, 0] }, material: { color: o.color, metallic: o.finish === "metal" ? 1 : 0, roughness: { matte: 0.85, glossy: 0.22, metal: 0.24, glass: 0.05 }[o.finish], transmission: glass ? 1 : 0 } });
    if (o.move === "spin") tracks.push({ target: id, property: "rotation", keys: [{ frame: 0, value: [18, 0, 0], ease: "linear" }, { frame: D, value: [18, 360 * Math.max(1, Math.round(D / loop)), 0], ease: "linear" }] });
    if (o.move === "float" || o.move === "bounce") { const turns = Math.max(1, Math.round(D / (o.move === "float" ? loop : 45))), up = o.move === "float" ? 0.18 : 0.45; tracks.push({ target: id, property: "position", keys: Array.from({ length: turns * 2 + 1 }, (_, j) => ({ frame: Math.round((j * D) / (turns * 2)), value: [pos[0], pos[1] + (j % 2 ? up : 0), pos[2]] as [number, number, number], ease: o.move === "float" ? "easeInOut" as const : j % 2 ? "easeIn" as const : "easeOut" as const })) }); } });
  const z0 = 7.6, camera: z.input<typeof CameraPath> = { transform: { position: [0, 0.5, z0] }, focalLength: 50, target: [0, 0, 0] }, end: Partial<Record<Look["camera"], [number, number, number][]>> = { push: [[0, 0.6, z0 + 1], [0, 0.35, z0 - 1.2]], orbit: [[-3.2, 0.9, 7], [0, 0.7, z0], [3.2, 0.9, 7]], drift: [[-0.9, 0.5, z0], [0.9, 0.5, z0]] }, path = end[look.camera];
  if (path) { camera.transform = { position: path[0]! }; tracks.push({ target: "camera", property: "position", keys: path.map((v, j) => ({ frame: Math.round((j * (D - 1)) / (path.length - 1)), value: v, ease: path.length === 2 ? "easeInOut" as const : j ? "easeOut" as const : "easeIn" as const })) }); }
  return parse(SceneGraph, { schemaVersion: 1, id: `${id}_scene`, fps: FPS, durationFrames: D, resolution: { width: 1080, height: 1080 }, transparent: true, nodes, camera, tracks,
    lights: [{ id: "key", type: "area", color: "#ffffff", power: 650, size: 3, transform: { position: [3.5, 4, 4.5], rotation: [-35, 38, 0] } }, { id: "fill", type: "area", color: mix(accent, "#ffffff", 0.55), power: 220, size: 4, transform: { position: [-4.5, 1, 4], rotation: [-8, -48, 0] } }, { id: "rim", type: "point", color: accent, power: 420, size: 0.4, transform: { position: [-1.5, 3, -3.5] } }] }, "scene");
}
/** The client's own pictures behind the words: one after another over the whole length, each slowly closer, with a shade that keeps the words readable. */
export function withPictures(t: TimelineGraph, assets: { id: string; src: string; svg?: boolean }[]): TimelineGraph {
  if (!assets.length) return t; const q = structuredClone(t) as unknown as TimelineInput; q.assets = [...(q.assets ?? []), ...assets.map((a) => ({ id: a.id, kind: a.svg ? "svg" as const : "image" as const, src: a.src }))];
  for (const c of q.comps) {
    const n = c.durationFrames, k = Math.min(assets.length, Math.max(1, Math.floor(n / FPS))), bg = c.background ?? "#000000", mixin = Math.min(22, Math.floor(n / k / 3)), turns = cutsFor(t.name ?? "", "clean"), pics: LayerInput[] = assets.slice(0, k).map((a, i) => { const from = Math.round((i * n) / k), to = Math.round(((i + 1) * n) / k), end = Math.min(n, to + (i < k - 1 ? mixin : 0)), len = end - from, up: [number, number] = [1, 1], big: [number, number] = [1.1, 1.1];
      return { id: `picture_${i + 1}`, name: `Picture ${i + 1}`, type: "image", asset: a.id, fit: "cover", inFrame: from, outFrame: end, start: from, transform: { scale: { keys: [{ f: 0, v: i % 2 ? big : up, ease: "linear" }, { f: Math.max(1, len - 1), v: i % 2 ? up : big, ease: "linear" }] }, } , ...(i && mixin > 7 ? { enter: { kind: turns[(i - 1) % turns.length]!, frames: mixin } } : i ? { enter: { kind: "fade" as const, frames: Math.max(1, mixin) } } : {}) }; });
    c.layers = c.layers!.filter((l) => l.id !== "orb_a" && l.id !== "orb_b" && l.id !== "drawing"); const at = c.layers.findIndex((l) => l.id === "background") + 1; c.layers.splice(at, 0, ...pics, { id: "shade", name: "Shade", type: "solid", color: bg, outFrame: n, transform: { opacity: 0.45 } });
  }
  return parse(TimelineGraph, q, "timeline");
}
function parse<T extends z.ZodType>(s: T, v: z.input<T>, what: string): z.output<T> { const r = s.safeParse(v); if (r.success) return r.data; throw new AdapterError("failed", `the ${what} built from the plan isn't valid`, { detail: problems(r.error as z.ZodError) }); }

export function build(i: BuildInput): Built {
  const { look, words } = i.plan, preset = presetById(look.preset) ?? STYLE_PRESETS[0]!, id = i.id ?? "p_" + hash(JSON.stringify([i.brief, i.plan, i.seconds, i.aspects])), pal = look.palette && look.palette.length >= 3 ? look.palette : preset.palette;
  if (!i.aspects.length || new Set(i.aspects).size !== i.aspects.length) throw new AdapterError("config", "each shape once, at least one");
  const scene = sceneOf(id, look, i.seconds, pal[2]!);
  const [style, own] = TUNE[preset.id] ?? BRIGHT, bpm = i.bpm && i.bpm >= 60 && i.bpm <= 200 ? Math.round(i.bpm) : own, F = film(i, 1800 / bpm), made = i.aspects.map(() => ({ comps: [] as TimelineInput["comps"], cues: [] as Cue[] })), seed = 1 + (parseInt(hash(i.brief).slice(0, 6), 36) % 97);
  const t: TimelineInput = { schemaVersion: 1, id, name: words.headline.slice(0, 200), main: compId(i.aspects[0]!), motionBlur: { enabled: true, shutterAngle: 180, samples: 8 },
    comps: i.aspects.flatMap((a, n) => [composition(a, i, preset, look, scene ? { frames: scene.durationFrames } : null, F, made[n]!), ...made[n]!.comps]),
    assets: scene ? [{ id: SCENE_ASSET, kind: "sequence", src: `${SCENE_ASSET}/frames/frame_%06d.png`, first: 0, frames: scene.durationFrames, fps: FPS, alpha: "straight" }] : [] };
  const campaign = parse(CampaignSpec, { schemaVersion: 1, id: `${id}_campaign`, brief: i.brief, language: i.language, headline: words.headline, subline: words.subline, cta: words.cta, palette: pal.slice(0, 6), stylePreset: preset.id, seconds: i.seconds, aspects: i.aspects }, "campaign");
  return { timeline: parse(TimelineGraph, t, "timeline"), ...(scene ? { scene } : {}), campaign, sound: { music: { style, bpm, seed, drop: ((F.parts[0]?.from ?? F.lines.find((x) => x && x.from)?.from) || 0) / FPS }, cues: made[0]!.cues.sort((x, y) => x.f - y.f) } };
}
