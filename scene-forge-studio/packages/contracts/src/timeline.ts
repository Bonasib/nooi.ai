// TimelineGraph: a 2D motion project — compositions made of layers, bottom layer first. Everything is worked out from the frame number.
import { z } from "zod";
import { animated, Color, Frame, Id, Num, RelPath, SCHEMA_VERSION, SpringConfig, Unit, Vec2, Vec3 } from "./common.ts";
const AN = animated(Num), AU = animated(Unit), A2 = animated(Vec2), A3 = animated(Vec3), AC = animated(Color);
const Size = z.number().int().min(16).max(8192), Fps = z.number().min(1).max(240), Len = z.number().int().min(1).max(36_000);
export const BLEND_MODES = ["normal", "multiply", "screen", "overlay", "darken", "lighten", "difference", "add"] as const;
export const PLATFORMS = { "9:16": { width: 1080, height: 1920 }, "1:1": { width: 1080, height: 1080 }, "16:9": { width: 1920, height: 1080 }, "4:5": { width: 1080, height: 1350 } } as const;
/** What each effect takes. `mask`-aware ones (outline, cutout) read the layer's own alpha. */
export const EFFECTS = {
  neonGlow: { color: AC.default("#36f1ff"), radius: AN.default(24), strength: AN.default(1.2) },
  halftone: { size: AN.default(10), angle: AN.default(30), color: AC.default("#101014"), paper: AC.default("#f6f1e6"), mix: AU.default(1) },
  paperCutout: { border: AN.default(10), color: AC.default("#ffffff"), rough: AN.default(0.5), shadow: AU.default(0.45), seed: z.number().int().min(0).max(1e6).default(7) },
  doodleOutline: { color: AC.default("#ffffff"), width: AN.default(5), wobble: AN.default(4), gap: AN.default(8), fps: z.number().min(1).max(60).default(8), seed: z.number().int().min(0).max(1e6).default(3) },
  chromaticAberration: { amount: AN.default(6), angle: AN.default(0) },
  filmGrain: { amount: AU.default(0.18), size: AN.default(1.5), seed: z.number().int().min(0).max(1e6).default(11) },
  glitch: { amount: AU.default(0.6), blocks: AN.default(14), fps: z.number().min(1).max(60).default(12), seed: z.number().int().min(0).max(1e6).default(5) },
  blur: { radius: AN.default(12) },
  dropShadow: { color: AC.default("#000000"), opacity: AU.default(0.4), distance: AN.default(14), angle: AN.default(90), blur: AN.default(18) },
  stroke: { color: AC.default("#ffffff"), width: AN.default(4) },
  grade: { exposure: AN.default(0), contrast: AN.default(1), saturation: AN.default(1), temperature: AN.default(0), tint: AN.default(0), lift: z.tuple([Num, Num, Num]).default([0, 0, 0]), gamma: z.tuple([Num, Num, Num]).default([1, 1, 1]), gain: z.tuple([Num, Num, Num]).default([1, 1, 1]) },
  lut: { asset: Id, mix: AU.default(1) },
  vignette: { amount: AU.default(0.4), softness: AU.default(0.6) },
  /** A line of light running round the layer, its colours turning with `angle`, and their glow outside it. */
  edgeLight: { colors: z.array(Color).min(2).max(5).default(["#4d7cff", "#ff3d6e", "#ffb23e", "#5cf08a"]), width: AN.default(5), radius: AN.default(40), strength: AN.default(1), angle: AN.default(0) },
} as const;
export type EffectType = keyof typeof EFFECTS;
const base = { id: Id, enabled: z.boolean().default(true) };
const fx = <K extends EffectType>(k: K) => z.strictObject({ ...base, type: z.literal(k), ...EFFECTS[k] });
export const Effect = z.discriminatedUnion("type", [fx("neonGlow"), fx("halftone"), fx("paperCutout"), fx("doodleOutline"), fx("chromaticAberration"), fx("filmGrain"), fx("glitch"), fx("blur"), fx("dropShadow"), fx("stroke"), fx("grade"), fx("lut"), fx("vignette"), fx("edgeLight")]);
export const Asset = z.discriminatedUnion("kind", [
  z.strictObject({ id: Id, kind: z.literal("image"), src: RelPath, alpha: z.enum(["straight", "premultiplied", "ignore"]).default("straight") }),
  z.strictObject({ id: Id, kind: z.literal("svg"), src: RelPath }),
  z.strictObject({ id: Id, kind: z.literal("video"), src: RelPath, fps: Fps, frames: Len, alpha: z.enum(["ignore", "straight", "premultiplied"]).default("ignore") }),
  /** Numbered pictures (Blender's transparent PNGs, an AI mask): %05d in the name, first … first+frames−1. */
  z.strictObject({ id: Id, kind: z.literal("sequence"), src: RelPath.refine((s) => /%0[1-9]d/.test(s), "a name with %05d in it"), first: z.number().int().min(0).max(1e6).default(0), frames: Len, fps: Fps, alpha: z.enum(["straight", "premultiplied", "ignore"]).default("straight") }),
  z.strictObject({ id: Id, kind: z.literal("audio"), src: RelPath }),
  z.strictObject({ id: Id, kind: z.literal("font"), src: RelPath, family: z.string().regex(/^[\p{L}\p{N} _-]{1,60}$/u), weight: z.number().int().min(100).max(900).default(400) }),
  z.strictObject({ id: Id, kind: z.literal("lut"), src: RelPath.refine((s) => /\.cube$/i.test(s), "a .cube file") }),
  /** A 3D object of your own, for a world layer. */
  z.strictObject({ id: Id, kind: z.literal("model"), src: RelPath.refine((s) => /\.glb$/i.test(s), "a .glb file") }),
]);
/** What a 3D world is furnished with (drawn by motion-engine/src/world-kit.ts). `model` = a file of yours. */
export const PROPS = ["phone", "laptop", "monitor", "panel", "desk", "table", "chair", "divider", "board", "shelf", "cup", "tumbler", "plant", "lamp", "headphones", "keyboard", "mouse", "books", "pencils", "clock", "speaker", "notes", "cove", "floor", "box", "sphere", "cylinder", "ring", "icon", "wave", "group", "model"] as const;
export const LIGHTS = ["day", "studio", "sunset", "night"] as const;
/** A thing in a world. One unit is 10 centimetres, y is up; degrees. Things stand on their y (panels, phones and plain shapes have their middle there). */
export const WorldThing = z.strictObject({
  id: Id, name: z.string().max(200).optional(), kind: z.enum(PROPS), enabled: z.boolean().optional(), /** moves with this one */ parent: Id.optional(),
  position: A3.default([0, 0, 0]), rotation: A3.default([0, 0, 0]), scale: AN.default(1), size: Vec3.optional(), radius: z.number().min(0).max(1000).optional(),
  color: Color.optional(), color2: Color.optional(), finish: z.enum(["matte", "clay", "gloss", "metal", "glass", "glow"]).optional(), seed: z.number().int().min(0).max(1e6).optional(),
  /** an outline to raise (icon): M L H V C Z */ path: z.string().max(20_000).regex(/^[MLHVCZz0-9eE.,\-\s]*$/, "an outline of M L H V C Z").optional(),
  /** what its screen plays, from the layer's frame `at` */ screen: z.strictObject({ comp: Id, at: z.number().int().min(-36_000).max(36_000).default(0), speed: z.number().min(0.01).max(100).default(1), freezeFrame: z.number().min(0).max(36_000).optional(), loop: z.boolean().default(false) }).optional(),
  /** a panel without its card: only what the composition draws floats there */ clear: z.boolean().optional(),
  /** a panel's: how much it is there */ opacity: AU.optional(), /** a laptop's lid: 0 closed … 1 open */ open: AU.optional(), asset: Id.optional(),
});
const World = z.strictObject({ light: z.enum(LIGHTS).default("day"), /** degrees the light is turned by */ turn: AN.default(0), exposure: AN.default(1), /** shadows of leaves or a window's bars falling in from outside */ shade: z.enum(["none", "leaves", "window"]).default("none"), background: Color.optional(), /** what is far fades into the background from here to twice as far (units) */ fog: z.number().min(1).max(1e4).optional(),
  camera: z.strictObject({ position: A3.default([0, 6, 24]), target: A3.default([0, 3, 0]), fov: animated(z.number().min(4).max(120)).default(30), roll: AN.default(0), /** what is sharp: so far away (default: the target) */ focus: animated(z.number().min(0.05).max(1e4)).optional(), /** how soft the rest gets */ blur: AU.default(0) }).prefault({}),
  things: z.array(WorldThing).max(400).default([]) });
export const Transform2 = z.strictObject({ anchor: A2.default([0.5, 0.5]), position: A2.default([0.5, 0.5]), scale: A2.default([1, 1]), rotation: AN.default(0), opacity: AU.default(1),
  /** Leaned in depth round its anchor: degrees about the level line (the top goes away) and about the upright one; `distance` = how far the eye is, in pixels. */
  tilt: A2.optional(), distance: z.number().min(100).max(1e5).optional() });
const common = {
  id: Id, name: z.string().max(200).optional(), enabled: z.boolean().default(true),
  /** Shown from inFrame up to (not including) outFrame, in its composition's frames. start = where its own frame 0 is. */
  inFrame: Frame.default(0), outFrame: z.number().int().min(1).max(36_000), start: z.number().int().min(-36_000).max(36_000).default(0),
  parent: Id.optional(), transform: Transform2.prefault({}), blendMode: z.enum(BLEND_MODES).default("normal"), motionBlur: z.boolean().default(true),
  /** Seen only where another layer is (alpha) or is bright (luma). The mask layer itself isn't drawn. */
  mask: z.strictObject({ layer: Id, mode: z.enum(["alpha", "luma"]).default("alpha"), inverted: z.boolean().default(false) }).optional(),
  effects: z.array(Effect).max(16).default([]),
  /** Glass: what is behind the layer is seen through its shape, blurred (whatever the layer's own opacity). */
  backdrop: z.strictObject({ blur: AN.default(30), brightness: AN.default(1), amount: AU.default(1) }).optional(),
};
/** For what has its own time (video, sequence, precomp): its frame at each of the layer's frames, or one frame held. */
const timed = { speed: z.number().min(0.01).max(100).default(1), timeRemap: animated(z.number().min(0).max(36_000)).optional(), freezeFrame: z.number().min(0).max(36_000).optional(), loop: z.boolean().default(false) };
const fit = { fit: z.enum(["none", "contain", "cover"]).default("contain"), /** a card: the picture fills this width × height (pixels), its middle kept */ box: A2.optional(), /** round corners */ radius: AN.optional() };
export const TextAnimator = z.strictObject({ by: z.enum(["word", "line", "all"]).default("word"), from: z.strictObject({ y: Num.default(0), x: Num.default(0), opacity: Unit.default(0), scale: z.number().min(0).max(20).default(1), rotation: Num.default(0), blur: z.number().min(0).max(200).default(0), /** letters start this far apart and close up (joined scripts: not used) */ tracking: z.number().min(0).max(400).optional(), color: Color.optional() }).prefault({}), stagger: z.number().min(0).max(600).default(3), duration: z.number().min(1).max(3600).default(18), at: z.number().min(0).max(36_000).default(0), spring: SpringConfig.optional(),
  /** The line stays centred on the words that have come so far. */ gather: z.boolean().optional(),
  /** How they leave, from the layer's frame `at`. */ out: z.strictObject({ at: z.number().min(0).max(36_000), stagger: z.number().min(0).max(600).default(1), duration: z.number().min(1).max(3600).default(10), to: z.strictObject({ y: Num.default(0), x: Num.default(0), opacity: Unit.default(0), scale: z.number().min(0).max(20).default(1), blur: z.number().min(0).max(200).default(0) }).prefault({}) }).optional() });
export const Layer = z.discriminatedUnion("type", [
  z.strictObject({ ...common, type: z.literal("solid"), color: AC, size: A2.optional() }),
  z.strictObject({ ...common, type: z.literal("shape"), shape: z.enum(["rect", "ellipse", "path"]), size: A2.default([400, 400]), radius: AN.default(0), path: z.string().max(100_000).regex(/^[MmLlHhVvCcSsQqTtAaZz0-9eE.,+\-\s]*$/, "an SVG path").optional(), fill: AC.optional(), stroke: AC.optional(), strokeWidth: AN.default(0), trim: z.strictObject({ start: AU.default(0), end: AU.default(1) }).optional(), /** the path turns into this one (the same commands in the same order) as `amount` goes 0 → 1 */ morph: z.strictObject({ path: z.string().max(100_000), amount: AU }).optional() }),
  /** Living colour: `mesh` = soft clouds of the colours drifting; `linear` along `angle`; `radial` from the middle. */
  z.strictObject({ ...common, type: z.literal("gradient"), style: z.enum(["mesh", "linear", "radial"]).default("mesh"), colors: z.array(AC).min(2).max(6), size: A2.optional(), radius: AN.default(0), angle: AN.default(90), flow: z.number().min(0).max(10).default(1), soft: Unit.default(0.6), seed: z.number().int().min(0).max(1e6).default(1) }),
  z.strictObject({ ...common, type: z.literal("text"), text: z.string().min(1).max(5000), font: z.string().max(200).default("Geist, IBM Plex Sans Arabic, sans-serif"), weight: z.number().int().min(100).max(900).default(700), size: AN.default(96), color: AC.default("#ffffff"), align: z.enum(["start", "center", "end"]).default("center"), direction: z.enum(["auto", "rtl", "ltr"]).default("auto"), lineHeight: z.number().min(0.5).max(4).default(1.3), letterSpacing: Num.default(0), maxWidth: z.number().min(0.05).max(1).default(0.86), outline: z.strictObject({ color: Color, width: z.number().min(0).max(100) }).optional(), animator: TextAnimator.optional(),
    /** A number that counts, drawn in place of `text`; every digit keeps its place. */
    number: z.strictObject({ value: AN, decimals: z.number().int().min(0).max(4).default(0), prefix: z.string().max(12).default(""), suffix: z.string().max(12).default(""), group: z.boolean().default(true), digits: z.enum(["latn", "arab"]).default("latn") }).optional(),
    /** Typed: this part of the letters is there; `caret` = a cursor after them, `hot` = the colour of the newest letters. */
    reveal: z.strictObject({ amount: AU, caret: Color.optional(), hot: Color.optional() }).optional() }),
  z.strictObject({ ...common, type: z.literal("image"), asset: Id, ...fit }),
  z.strictObject({ ...common, type: z.literal("video"), asset: Id, ...fit, ...timed }),
  z.strictObject({ ...common, type: z.literal("sequence"), asset: Id, ...fit, ...timed }),
  z.strictObject({ ...common, type: z.literal("precomp"), comp: Id, ...fit, ...timed }),
  /** A 3D world seen by a moving camera: devices whose screens play compositions, furniture, floating cards, your own 3D files. */
  z.strictObject({ ...common, type: z.literal("world"), size: A2.optional(), radius: AN.optional(), ...World.shape }),
  /** Its effects change everything under it, as much as its opacity says, where its mask lets them. */
  z.strictObject({ ...common, type: z.literal("adjustment") }),
  /** Not seen: other layers can hang on it (parent). */
  z.strictObject({ ...common, type: z.literal("null") }),
]);
export const Composition = z.strictObject({ id: Id, width: Size, height: Size, fps: Fps, durationFrames: Len, background: Color.optional(), layers: z.array(Layer).max(500) });
export const AudioClip = z.strictObject({ id: Id, asset: Id, startFrame: z.number().int().min(0).max(36_000).default(0), fromSeconds: z.number().min(0).max(36_000).default(0), seconds: z.number().positive().max(36_000).optional(), gainDb: z.number().min(-60).max(24).default(0), /** −1 left … 1 right */ pan: z.number().min(-1).max(1).optional(), fadeIn: z.number().min(0).max(60).default(0), fadeOut: z.number().min(0).max(60).default(0) });
export const TimelineGraph = z.strictObject({
  schemaVersion: z.literal(SCHEMA_VERSION), id: Id, name: z.string().max(200).optional(), main: Id, comps: z.array(Composition).min(1).max(100), assets: z.array(Asset).max(1000).default([]), audio: z.array(AudioClip).max(200).default([]),
  /** Only in the final export: `samples` pictures over `shutterAngle`/360 of a frame are averaged. */
  motionBlur: z.strictObject({ enabled: z.boolean().default(false), shutterAngle: z.number().min(0).max(720).default(180), samples: z.number().int().min(2).max(64).default(8), /** as many pictures as the fastest thing needs, up to `samples` (none where nothing moves) */ adaptive: z.boolean().optional() }).prefault({}),
  output: z.strictObject({ colorSpace: z.enum(["srgb", "rec709"]).default("rec709"), loudness: z.number().min(-40).max(-5).default(-14) }).prefault({}),
}).superRefine((t, c) => {
  const bad = (message: string) => c.addIssue({ code: "custom", message }), comps = new Map(t.comps.map((x) => [x.id, x])), assets = new Map(t.assets.map((x) => [x.id, x]));
  if (comps.size !== t.comps.length) bad("two compositions have the same id"); if (assets.size !== t.assets.length) bad("two files have the same id"); if (!comps.has(t.main)) bad(`the main composition ${t.main} isn't there`);
  const want: Record<string, string[]> = { image: ["image", "svg"], video: ["video"], sequence: ["sequence"] };
  for (const k of t.comps) { const L = new Map(k.layers.map((l) => [l.id, l])); if (L.size !== k.layers.length) bad(`${k.id}: two layers have the same id`);
    for (const l of k.layers) { const at = `${k.id}/${l.id}`; if (l.outFrame <= l.inFrame) bad(`${at} ends before it starts`);
      if (l.parent) { let p: string | undefined = l.parent, i = 0; while (p) { if (!L.has(p)) { bad(`${at}: no layer called ${p}`); break; } if (p === l.id || i++ > 500) { bad(`${at} hangs on itself`); break; } p = L.get(p)!.parent; } }
      if (l.mask) { const m = L.get(l.mask.layer); if (!m) bad(`${at}: no mask layer called ${l.mask.layer}`); else if (m.id === l.id || m.mask) bad(`${at}: its mask can't be itself or a masked layer`); else if (m.type === "null" || m.type === "adjustment") bad(`${at}: a ${m.type} can't be a mask`); }
      if ("asset" in l) { const a = assets.get(l.asset); if (!a) bad(`${at}: no file called ${l.asset}`); else if (!want[l.type]!.includes(a.kind)) bad(`${at}: ${l.asset} is a ${a.kind}, not for a ${l.type} layer`); }
      if (l.type === "shape" && l.morph && l.path && l.morph.path.replace(/-?[\d.]+(e-?\d+)?/gi, "").replace(/[\s,]/g, "") !== l.path.replace(/-?[\d.]+(e-?\d+)?/gi, "").replace(/[\s,]/g, "")) bad(`${at}: a path turns only into one with the same commands`);
      if (l.type === "shape" && (l.shape === "path") !== !!l.path) bad(`${at}: a path shape needs its path, and only it`);
      if (l.type === "world") { const T = new Map(l.things.map((q) => [q.id, q])); if (T.size !== l.things.length) bad(`${at}: two things have the same id`);
        for (const q of l.things) { const w = `${at}/${q.id}`; if (q.parent) { let p: string | undefined = q.parent, i = 0; while (p) { if (!T.has(p)) { bad(`${w}: no thing called ${p}`); break; } if (p === q.id || i++ > 400) { bad(`${w} hangs on itself`); break; } p = T.get(p)!.parent; } } if (q.screen && !comps.has(q.screen.comp)) bad(`${w}: no composition called ${q.screen.comp}`); if (q.kind === "model" ? assets.get(q.asset ?? "")?.kind !== "model" : q.asset && !["image", "svg"].includes(assets.get(q.asset)?.kind ?? "")) bad(`${w}: ${q.asset ?? "no file"} isn't a ${q.kind === "model" ? "3D file" : "picture"}`); if (q.asset && q.screen) bad(`${w}: a picture or a composition, not both`); } }
      for (const e of l.effects) if (e.type === "lut" && assets.get(e.asset)?.kind !== "lut") bad(`${at}: ${e.asset} isn't a .cube file`);
    } }
  for (const a of t.audio) if (!["audio", "video"].includes(assets.get(a.asset)?.kind || "")) bad(`sound ${a.id}: ${a.asset} has no sound`);
  const walk = (id: string, up: string[]): void => { if (up.includes(id)) { bad(`composition ${id} is inside itself`); return; } if (up.length > 12) { bad("compositions are nested too deep"); return; } const k = comps.get(id); if (!k) { bad(`no composition called ${id}`); return; } for (const l of k.layers) { if (l.type === "precomp") walk(l.comp, [...up, id]); if (l.type === "world") for (const q of l.things) if (q.screen) walk(q.screen.comp, [...up, id]); } };
  for (const k of t.comps) walk(k.id, []);
});
export type TimelineGraph = z.infer<typeof TimelineGraph>; export type TimelineInput = z.input<typeof TimelineGraph>; export type Composition = z.infer<typeof Composition>; export type Layer = z.infer<typeof Layer>; export type LayerInput = z.input<typeof Layer>; export type Effect = z.infer<typeof Effect>; export type EffectInput = z.input<typeof Effect>; export type Asset = z.infer<typeof Asset>; export type BlendMode = (typeof BLEND_MODES)[number]; export type TextAnimator = z.infer<typeof TextAnimator>; export type Transform2 = z.infer<typeof Transform2>; export type WorldThing = z.infer<typeof WorldThing>; export type WorldThingInput = z.input<typeof WorldThing>; export type WorldLayer = Extract<Layer, { type: "world" }>;
/** The parts of the picture each platform covers with its own buttons (left, top, right, bottom — parts of the frame). */
export const SAFE_AREAS: Record<string, { name: string; insets: [number, number, number, number] }[]> = { "9:16": [{ name: "TikTok", insets: [0.06, 0.12, 0.14, 0.21] }, { name: "Reels", insets: [0.06, 0.13, 0.12, 0.2] }, { name: "Shorts", insets: [0.05, 0.1, 0.13, 0.18] }], "1:1": [{ name: "Feed", insets: [0.05, 0.05, 0.05, 0.05] }], "16:9": [{ name: "Title safe", insets: [0.05, 0.05, 0.05, 0.05] }], "4:5": [{ name: "Feed", insets: [0.05, 0.05, 0.05, 0.05] }] };
/** The files a layer uses, those of the things in a 3D world among them. */
export const filesOfLayer = (l: Layer): string[] => [...("asset" in l ? [l.asset] : []), ...(l.type === "world" ? l.things.flatMap((q) => (q.asset ? [q.asset] : [])) : []), ...l.effects.flatMap((e) => (e.type === "lut" ? [e.asset] : []))];
