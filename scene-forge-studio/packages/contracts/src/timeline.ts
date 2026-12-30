// TimelineGraph: a 2D motion project — compositions made of layers, bottom layer first. Everything is worked out from the frame number.
import { z } from "zod";
import { animated, Color, Ease, Formula, Frame, Id, moving, Num, RelPath, SCHEMA_VERSION, SpringConfig, Unit, Vec2, Vec3 } from "./common.ts";
import { codeProblem } from "./code.ts";
import { PAINT_PARTS } from "./parts.ts";
const AN = moving(Num), AU = moving(Unit), A2 = moving(Vec2), A3 = moving(Vec3), AC = animated(Color);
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
  /** The layer ripples like a flag: how far, how long a wave is, how quick, which way it runs. */
  wave: { amount: AN.default(16), length: AN.default(240), speed: AN.default(1), angle: AN.default(0) },
  /** Swells out of (or, under 0, sinks into) its middle. */ bulge: { amount: AN.default(0.5), size: AN.default(500) },
  twist: { angle: AN.default(90), size: AN.default(600) }, pixelate: { size: AN.default(16) },
  /** Smeared away from the middle, or along a line. */ zoomBlur: { amount: AU.default(0.2) }, directionalBlur: { distance: AN.default(60), angle: AN.default(0) },
  /** A net laid over the layer: `cols` × `rows` points, row by row, each moved by a part of the layer's width and height ([0, 0] = where it was). None = nothing moved. */ cage: { cols: z.number().int().min(2).max(6).default(3), rows: z.number().int().min(2).max(6).default(3), points: z.array(A2).max(36).default([]) },
  /** Glints: small stars of light that come and go where the layer is bright (`rate` times a second, `count` = how close together). */ sparkle: { amount: AU.default(0.8), size: AN.default(26), count: AU.default(0.4), rate: AN.default(0.8), color: AC.default("#ffffff"), seed: z.number().int().min(0).max(1e6).default(1) },
  /** Bloom: only what is bright spills its own light over what is around it, near and far. */ bloom: { from: AU.default(0.6), radius: AN.default(60), strength: AN.default(0.9), warm: AU.default(0) },
  /** Relight: a lamp over a flat picture. Its shapes are read from its own light and dark, and a ray goes from every pixel to the lamp to see what stands in the way. */ relight: { at: A2.default([0.25, 0.15]), height: AN.default(0.35), color: AC.default("#ffd9a0"), strength: AN.default(1), dark: AU.default(0.45), depth: AN.default(1), shadow: AU.default(0.7), gloss: AU.default(0.25) },
  /** Palette: the whole picture in four colours of yours, dark to light. */ palette: { mix: AU.default(1), c1: AC.default("#10131f"), c2: AC.default("#7a2f4f"), c3: AC.default("#f08a4b"), c4: AC.default("#fff1d0"), keep: AU.default(0.2) },
  /** What the layer is made of: its surface, lit from `light` degrees. */ texture: { kind: z.enum(["canvas", "paper", "concrete", "metal", "wood", "leather", "scales", "fabric", "gold", "marble"]).default("canvas"), amount: AU.default(0.6), scale: AN.default(1), light: AN.default(-60), seed: z.number().int().min(0).max(1e6).default(1) },
  /** The picture as a net of triangles: each in the colour under it, with its edges drawn. */ mesh: { size: AN.default(46), fill: AU.default(1), lines: AU.default(0.35), color: AC.default("#ffffff"), stir: AU.default(0), relief: AU.default(0.35), seed: z.number().int().min(0).max(1e6).default(1) },
  /** Seen through glass that bends it. */ glass: { kind: z.enum(["ribbed", "bubbles", "broken", "drops", "frosted", "lens"]).default("ribbed"), size: AN.default(60), strength: AU.default(0.6), angle: AN.default(0), shine: AU.default(0.5), rainbow: AU.default(0.3), seed: z.number().int().min(0).max(1e6).default(1) },
  /** Foil: the colours of a soap film running over the layer. */ foil: { mix: AU.default(0.6), scale: AN.default(1), speed: AN.default(0.25), angle: AN.default(25) },
  duotone: { color: AC.default("#10131a"), paper: AC.default("#d9f43b"), mix: AU.default(1) },
  /** The layer's own lines in light on the dark: `mix` 0 = the picture, 1 = lines only. */ neonLines: { color: AC.default("#d9f43b"), strength: AN.default(1), width: AN.default(2), mix: AU.default(1) },
  /** Painted in oil: strokes as long as `size`, laid along what is drawn; `canvas` = how much of the cloth and the relief of the paint is seen. */ paint: { size: AN.default(6), canvas: AU.default(0.35), mix: AU.default(1) },
  /** One moment in ink, as in a comic: black and paper only, with strokes flying out from the middle. */ ink: { level: AU.default(0.45), strokes: AU.default(0.5), color: AC.default("#0b0b0e"), paper: AC.default("#ffffff"), seed: z.number().int().min(0).max(1e6).default(1), mix: AU.default(1) },
  /** Everything flies out from the middle in streaks and burns white as `amount` goes 0 → 1. */ burst: { amount: AU.default(0.5), color: AC.default("#ffffff"), seed: z.number().int().min(0).max(1e6).default(3) },
  /** A band of light that crosses the layer as `at` goes 0 → 1. */ shine: { at: AU.default(0.5), color: AC.default("#ffffff"), width: AN.default(120), angle: AN.default(20), strength: AN.default(0.9) },
  /** A line of light running round the layer, its colours turning with `angle`, and their glow outside it. */
  edgeLight: { colors: z.array(Color).min(2).max(5).default(["#4d7cff", "#ff3d6e", "#ffb23e", "#5cf08a"]), width: AN.default(5), radius: AN.default(40), strength: AN.default(1), angle: AN.default(0) },
} as const;
export type EffectType = keyof typeof EFFECTS;
const base = { id: Id, enabled: z.boolean().default(true) };
const fx = <K extends EffectType>(k: K) => z.strictObject({ ...base, type: z.literal(k), ...EFFECTS[k] });
export const Effect = z.discriminatedUnion("type", [fx("neonGlow"), fx("halftone"), fx("paperCutout"), fx("doodleOutline"), fx("chromaticAberration"), fx("filmGrain"), fx("glitch"), fx("blur"), fx("dropShadow"), fx("stroke"), fx("grade"), fx("lut"), fx("vignette"), fx("edgeLight"), fx("wave"), fx("bulge"), fx("twist"), fx("pixelate"), fx("zoomBlur"), fx("directionalBlur"), fx("duotone"), fx("shine"), fx("neonLines"), fx("burst"), fx("paint"), fx("ink"), fx("cage"), fx("sparkle"), fx("foil"), fx("bloom"), fx("relight"), fx("palette"), fx("texture"), fx("mesh"), fx("glass")]);
export const Asset = z.discriminatedUnion("kind", [
  z.strictObject({ id: Id, kind: z.literal("image"), src: RelPath, alpha: z.enum(["straight", "premultiplied", "ignore"]).default("straight") }),
  z.strictObject({ id: Id, kind: z.literal("svg"), src: RelPath }),
  z.strictObject({ id: Id, kind: z.literal("video"), src: RelPath, fps: Fps, frames: Len, alpha: z.enum(["ignore", "straight", "premultiplied"]).default("ignore") }),
  /** Numbered pictures (Blender's transparent PNGs, an AI mask): %05d in the name, first … first+frames−1. */
  z.strictObject({ id: Id, kind: z.literal("sequence"), src: RelPath.refine((s) => /%0[1-9]d/.test(s), "a name with %05d in it"), first: z.number().int().min(0).max(1e6).default(0), frames: Len, fps: Fps, alpha: z.enum(["straight", "premultiplied", "ignore"]).default("straight") }),
  z.strictObject({ id: Id, kind: z.literal("audio"), src: RelPath }),
  z.strictObject({ id: Id, kind: z.literal("font"), src: RelPath, family: z.string().regex(/^[\p{L}\p{N} _-]{1,60}$/u), weight: z.number().int().min(100).max(900).default(400) }),
  z.strictObject({ id: Id, kind: z.literal("lut"), src: RelPath.refine((s) => /\.cube$/i.test(s), "a .cube file") }),
  /** A film painted again out of brush strokes (motion-engine/src/painter.ts): numbers only, no picture of it. */
  z.strictObject({ id: Id, kind: z.literal("painting"), src: RelPath.refine((s) => /\.npt$/i.test(s), "a .npt file"), width: Size, height: Size, fps: Fps, frames: Len }),
  /** A 3D object of your own, for a world layer. */
  z.strictObject({ id: Id, kind: z.literal("model"), src: RelPath.refine((s) => /\.glb$/i.test(s), "a .glb file") }),
]);
/** What a 3D world is furnished with (drawn by motion-engine/src/world-kit.ts). `model` = a file of yours. */
export const PROPS = ["phone", "laptop", "monitor", "panel", "desk", "table", "chair", "divider", "board", "shelf", "cup", "tumbler", "plant", "lamp", "headphones", "keyboard", "mouse", "books", "pencils", "clock", "speaker", "notes", "cove", "floor", "box", "sphere", "cylinder", "ring", "icon", "wave", "group", "model", "glasses", "key", "pen", "column", "letters", "line", "ribbon", "paper", "folder", "umbrella", "marker", "clip", "window", "curtain", "bench", "sconce", "figure", "tower", "crystal", "chain", "axe", "locomotive", "crater", "face", "marquee", "particles"] as const;
export const LIGHTS = ["day", "studio", "sunset", "night"] as const;
/** A thing in a world. One unit is 10 centimetres, y is up; degrees. Things stand on their y (panels, phones and plain shapes have their middle there). */
/** How a figure stands; `open` takes it from `pose` to `to` (0 → 1), and counts the steps of a walk or a run. */
export const POSES = ["stand", "walk", "run", "guard", "windup", "punch", "uppercut", "kick", "throw", "raise", "roar", "kneel", "fall", "fly", "hit", "cheer", "point", "stretch", "sit", "wave", "think"] as const;
export const WEARS = ["hat", "hood", "crown", "beard", "coat", "cape", "tie", "gloves", "armor", "scarf", "mask", "hair", "glasses"] as const;
/** Seeded specks (motion-engine/src/world-action.ts): the same frame is always the same picture, in any order. */
export const SPRAYS = ["rain", "sparks", "steam", "snow", "rubble", "dust", "splash"] as const;
export const Spray = z.strictObject({ kind: z.enum(SPRAYS).default("sparks"), /** how many are born in a second */ rate: z.number().min(0.1).max(4000).optional(), /** seconds each lives */ life: z.number().min(0.05).max(30).optional(), /** how fast it leaves, units a second */ speed: z.number().min(0).max(1000).optional(), /** degrees round its direction */ spread: z.number().min(0).max(180).optional(), /** pulled down, units a second twice (under 0: it rises) */ gravity: z.number().min(-1000).max(1000).optional(), /** how big at birth, and at the end */ sizes: z.tuple([z.number().min(0).max(100), z.number().min(0).max(100)]).optional(), /** seconds during which they are born (none: always) */ burst: z.number().min(0.01).max(60).optional(), /** opacity at birth, in the middle, at the end */ fade: z.tuple([Unit, Unit, Unit]).optional() });
/** What can be pulled out of shape: figure and face. All of it moves with keyframes. */
export const Form = z.strictObject({ /** neck this many times as long */ neck: animated(z.number().min(0.2).max(20)).optional(), /** chest, shoulders and arms this many times as thick */ bulk: animated(z.number().min(0.3).max(6)).optional(), head: animated(z.number().min(0.1).max(6)).optional(), grin: AU.optional(), jaw: AU.optional(), /** pressed flat (under 0) or pulled long, its volume kept */ squash: animated(z.number().min(-0.95).max(5)).optional(), /** more arms than two */ arms: z.number().int().min(0).max(48).optional(), /** those arms: 0 all forward, 1 like the rays of a wheel */ fan: AU.optional(), /** how long they are, body heights */ reach: animated(z.number().min(0).max(30)).optional(), /** a face pulled aside (body widths) */ pull: animated(z.number().min(-10).max(10)).optional(), /** a chain: from its path to `pathTo` */ path: AU.optional() });
export const WorldThing = z.strictObject({
  id: Id, name: z.string().max(200).optional(), kind: z.enum(PROPS), enabled: z.boolean().optional(), /** moves with this one */ parent: Id.optional(),
  position: A3.default([0, 0, 0]), rotation: A3.default([0, 0, 0]), scale: AN.default(1), size: Vec3.optional(), radius: z.number().min(0).max(1000).optional(),
  color: Color.optional(), color2: Color.optional(), finish: z.enum(["matte", "clay", "gloss", "metal", "glass", "glow"]).optional(), seed: z.number().int().min(0).max(1e6).optional(),
  /** an outline to raise (icon): M L H V C Z */ path: z.string().max(20_000).regex(/^[MLHVCZz0-9eE.,\-\s]*$/, "an outline of M L H V C Z").optional(),
  /** figure: its pose, the one it goes to, what it wears */ pose: z.enum(POSES).optional(), to: z.enum(POSES).optional(), wear: z.array(z.enum(WEARS)).max(8).optional(),
  /** what is pulled out of shape */ form: Form.optional(), /** the outline a chain goes to (form.path) */ pathTo: z.string().max(20_000).regex(/^[MLHVCZz0-9eE.,\-\s]*$/, "an outline of M L H V C Z").optional(), /** particles */ spray: Spray.optional(), /** marquee: its bulbs run (times a second) */ blink: z.number().min(0).max(20).optional(),
  /** letters: the word made solid, and its font */ text: z.string().min(1).max(60).optional(), font: z.string().max(200).optional(),
  /** what its screen plays, from the layer's frame `at` */ screen: z.strictObject({ comp: Id, at: z.number().int().min(-36_000).max(36_000).default(0), speed: z.number().min(0.01).max(100).default(1), freezeFrame: z.number().min(0).max(36_000).optional(), loop: z.boolean().default(false) }).optional(),
  /** a panel without its card: only what the composition draws floats there */ clear: z.boolean().optional(),
  /** a panel's: how much it is there */ opacity: AU.optional(), /** a laptop's lid, a folder, an umbrella, a sheet's corner, a curtain: 0 … 1; a line, a ribbon: how much of it is drawn */ open: AU.optional(), asset: Id.optional(),
});
const World = z.strictObject({ light: z.enum(LIGHTS).default("day"), /** degrees the light is turned by */ turn: AN.default(0), exposure: AN.default(1), /** shadows of leaves or a window's bars falling in from outside */ shade: z.enum(["none", "leaves", "window"]).default("none"), background: Color.optional(), /** what is far fades into the background from here to twice as far (units) */ fog: z.number().min(1).max(1e4).optional(),
  camera: z.strictObject({ position: A3.default([0, 6, 24]), target: A3.default([0, 3, 0]), fov: animated(z.number().min(4).max(120)).default(30), roll: AN.default(0), /** what is sharp: so far away (default: the target) */ focus: animated(z.number().min(0.05).max(1e4)).optional(), /** how soft the rest gets */ blur: AU.default(0) }).prefault({}),
  things: z.array(WorldThing).max(400).default([]) });
export const Transform2 = z.strictObject({ anchor: A2.default([0.5, 0.5]), position: A2.default([0.5, 0.5]), scale: A2.default([1, 1]), rotation: AN.default(0), opacity: AU.default(1),
  /** Leaned in depth round its anchor: degrees about the level line (the top goes away) and about the upright one; `distance` = how far the eye is, in pixels. */
  tilt: A2.optional(), distance: z.number().min(100).max(1e5).optional(),
  /** Its four corners put on these places (top left, top right, bottom right, bottom left): a picture laid into a screen or onto a wall. Position, scale and rotation say nothing then. */ pin: z.array(A2).length(4).optional(),
  /** Leaned over sideways (degrees along x and y). */ skew: A2.optional(),
  /** Squash and stretch: pulled long (over 0) or pressed flat (under 0), its area kept. */ squash: moving(z.number().min(-0.95).max(8)).optional(),
  /** Pulled long along its own movement, the more the faster it goes (0: not, 1: as cartoons do). */ stretch: moving(z.number().min(0).max(4)).optional() });
/** How a layer comes and goes (motion-engine/src/appear.ts draws them). */
export const APPEAR = ["fade", "slide", "push", "rise", "pop", "zoom", "drop", "spin", "roll", "flip", "swing", "stretch", "squash", "whip", "blur", "glitch", "wipe", "iris", "clock", "blinds", "bars", "checker", "dissolve", "draw", "halftone", "torn", "curtain", "drapes", "blind", "page", "cube", "doors", "folds", "warp", "liquid", "ink", "burn", "shatter", "portal", "ripple", "melt", "slices", "tiles", "leak", "behind", "frost", "blueprint", "smoke", "mosh", "scan", "flow"] as const;
export const Appear = z.strictObject({ kind: z.enum(APPEAR), frames: z.number().min(1).max(3600).default(18), delay: z.number().min(0).max(3600).default(0), ease: Ease.optional(), spring: SpringConfig.optional(), /** the way it travels, degrees: 0 right, 90 down, 180 left, 270 up */ angle: z.number().min(-3600).max(3600).optional(), amount: z.number().min(0).max(5).default(1), /** how soft a wipe's edge is */ soft: Unit.default(0.04), /** strips, tiles */ count: z.number().int().min(2).max(80).default(8) });
const common = {
  id: Id, name: z.string().max(200).optional(), enabled: z.boolean().default(true),
  /** Shown from inFrame up to (not including) outFrame, in its composition's frames. start = where its own frame 0 is. */
  inFrame: Frame.default(0), outFrame: z.number().int().min(1).max(36_000), start: z.number().int().min(-36_000).max(36_000).default(0),
  parent: Id.optional(), transform: Transform2.prefault({}), blendMode: z.enum(BLEND_MODES).default("normal"), motionBlur: z.boolean().default(true),
  /** Seen only where another layer is (alpha) or is bright (luma). The mask layer itself isn't drawn. */
  mask: z.strictObject({ layer: Id, mode: z.enum(["alpha", "luma"]).default("alpha"), inverted: z.boolean().default(false) }).optional(),
  effects: z.array(Effect).max(16).default([]),
  /** How it comes in at inFrame, and goes before outFrame. */ enter: Appear.optional(), exit: Appear.optional(),
  /** It is seen again where it was some frames ago, fainter each time. */ trail: z.strictObject({ count: z.number().int().min(1).max(24).default(5), gap: z.number().min(0.25).max(60).default(2), fade: Unit.default(0.6), /** each one this much of the one before it */ scale: z.number().min(0.2).max(2).default(1) }).optional(),
  /** Glass: what is behind the layer is seen through its shape, blurred (whatever the layer's own opacity). */
  backdrop: z.strictObject({ blur: AN.default(30), brightness: AN.default(1), amount: AU.default(1) }).optional(),
};
/** For what has its own time (video, sequence, precomp): its frame at each of the layer's frames, or one frame held. */
const timed = { speed: z.number().min(0.01).max(100).default(1), timeRemap: animated(z.number().min(0).max(36_000)).optional(), freezeFrame: z.number().min(0).max(36_000).optional(), loop: z.boolean().default(false) };
const fit = { fit: z.enum(["none", "contain", "cover"]).default("contain"), /** a card: the picture fills this width × height (pixels), its middle kept */ box: A2.optional(), /** round corners */ radius: AN.optional() };
export const TextAnimator = z.strictObject({ by: z.enum(["word", "line", "letter", "all"]).default("word"), /** who comes first */ order: z.enum(["start", "end", "center", "edges", "random"]).optional(), ease: Ease.optional(), from: z.strictObject({ y: Num.default(0), x: Num.default(0), opacity: Unit.default(0), scale: z.number().min(0).max(20).default(1), rotation: Num.default(0), blur: z.number().min(0).max(200).default(0), /** letters start this far apart and close up (joined scripts: not used) */ tracking: z.number().min(0).max(400).optional(), color: Color.optional() }).prefault({}), stagger: z.number().min(0).max(600).default(3), duration: z.number().min(1).max(3600).default(18), at: z.number().min(0).max(36_000).default(0), spring: SpringConfig.optional(),
  /** The line stays centred on the words that have come so far. */ gather: z.boolean().optional(),
  /** How they leave, from the layer's frame `at`. */ out: z.strictObject({ at: z.number().min(0).max(36_000), stagger: z.number().min(0).max(600).default(1), duration: z.number().min(1).max(3600).default(10), to: z.strictObject({ y: Num.default(0), x: Num.default(0), opacity: Unit.default(0), scale: z.number().min(0).max(20).default(1), blur: z.number().min(0).max(200).default(0) }).prefault({}) }).optional() });
const SvgPath = z.string().max(100_000).regex(/^[MmLlHhVvCcSsQqTtAaZz0-9eE.,+\-\s]*$/, "an SVG path");
/** Lines and shapes made of numbers (motion-engine/src/draw.ts). They fill the layer's size. */
export const SHAPES = ["polygon", "star", "line", "arrow", "arc", "wave", "spiral", "blob", "burst", "gear", "heart", "drop", "cross", "formula"] as const;
const Drawing = {
  /** polygon, star, burst, gear: how many corners; wave: how many waves; spiral: how many turns; blob: how many bumps */ sides: AN.optional(), /** star, gear, burst: the inner corners (0–1); wave, blob: how high (0–1); arc: degrees of it; arrow: the size of its head (0–1); cross: how thick (0–1) */ inner: AN.optional(), /** turns a wave, a spiral or a blob on without moving it */ phase: AN.optional(),
  /** A line drawn by two formulas of `u` (0 → 1) and `a` (0 → a whole turn); both give −1…1 across the size. */ formula: z.strictObject({ x: Formula, y: Formula, from: Num.default(0), to: Num.default(1), points: z.number().int().min(2).max(2000).default(240), closed: z.boolean().default(false), /** the line's thickness along it (1 = strokeWidth) */ width: Formula.optional() }).optional(),
  /** colours across the shape, or along the line */ paint: z.strictObject({ colors: z.array(Color).min(2).max(6), angle: AN.default(0), on: z.enum(["fill", "stroke", "both"]).default("both"), along: z.boolean().default(false), /** moves the colours on */ shift: AN.default(0) }).optional(),
  /** dashes: how long, how far apart, moved on by */ dash: z.strictObject({ on: z.number().min(0).max(5000).default(24), off: z.number().min(0).max(5000).default(16), offset: AN.default(0) }).optional(), cap: z.enum(["round", "butt", "square"]).optional(), join: z.enum(["round", "miter", "bevel"]).optional(),
  /** how thick it is from its start to its end (1 = strokeWidth): what a pen pressed */ widths: z.array(z.number().min(0).max(8)).min(2).max(600).optional(),
  /** the ends thinner (0 = a point) */ taper: z.strictObject({ start: AU.default(0), end: AU.default(0), /** how much of the line each takes */ length: Unit.default(0.35) }).optional(), /** arrow heads on any line */ heads: z.enum(["start", "end", "both"]).optional(), headSize: AN.optional(),
  /** drawn by hand: how far off, drawn anew so many times a second */ hand: z.strictObject({ amount: AN.default(4), size: z.number().min(4).max(2000).default(60), fps: z.number().min(0).max(60).default(6), seed: z.number().int().min(0).max(1e6).default(1) }).optional(), /** a string that was plucked: how far it swings (pixels), in how many parts, how often a second, and how soon it dies out (0 = never) */ pluck: z.strictObject({ amount: AN.default(24), waves: z.number().int().min(1).max(24).default(3), speed: AN.default(6), fade: z.number().min(0).max(20).default(0) }).optional(),
  /** corners rounded by this much */ smooth: AN.optional(),
  /** again and again, each moved, turned and sized from the one before; `each` = formulas of i and n instead */ repeat: z.strictObject({ count: moving(z.number().min(1).max(200)).default(6), offset: A2.default([0, 0]), rotation: AN.default(0), scale: AN.default(1), fade: AU.default(1), /** round the middle, so far out (pixels) */ around: AN.optional(), /** each begins its own keyframes this many frames later */ stagger: z.number().min(0).max(600).default(0), each: z.strictObject({ x: Formula.optional(), y: Formula.optional(), rotation: Formula.optional(), scale: Formula.optional(), opacity: Formula.optional() }).optional() }).optional(),
};
export const Layer = z.discriminatedUnion("type", [
  z.strictObject({ ...common, type: z.literal("solid"), color: AC, size: A2.optional() }),
  z.strictObject({ ...common, type: z.literal("shape"), shape: z.enum(["rect", "ellipse", "path", ...SHAPES]), size: A2.default([400, 400]), radius: AN.default(0), path: SvgPath.optional(), ...Drawing, fill: AC.optional(), stroke: AC.optional(), strokeWidth: AN.default(0), trim: z.strictObject({ start: AU.default(0), end: AU.default(1), /** moves the drawn part along the line (1 = once round) */ offset: AN.optional() }).optional(), /** the path turns into this one as `amount` goes 0 → 1 */ morph: z.strictObject({ path: SvgPath, amount: AU }).optional() }),
  /** Living colour: `mesh` = soft clouds of the colours drifting; `linear` along `angle`; `radial` from the middle. */
  /** Drawn by a program of its own (GLSL, code.ts): vec4 draw(vec2 p, float t). */
  z.strictObject({ ...common, type: z.literal("code"), code: z.string().min(20).superRefine((c, x) => { const no = codeProblem(c); if (no) x.addIssue({ code: "custom", message: "the drawing's code: " + no }); }), colors: z.array(AC).length(4).default(["#0b0d08", "#c1ff72", "#6a5cf5", "#ffffff"]), values: z.array(AU).length(3).default([0.5, 0.5, 0.5]), size: A2.optional(), radius: AN.default(0), pace: z.number().min(0).max(10).default(1) }),
  z.strictObject({ ...common, type: z.literal("gradient"), style: z.enum(["mesh", "linear", "radial", "field"]).default("mesh"), colors: z.array(AC).min(2).max(6),
    /** `field`: colours at the crossings of a net of so many columns, row by row; what lies between flows from one to the next */ field: z.strictObject({ columns: z.number().int().min(2).max(9), points: z.array(AC).min(4).max(63) }).refine((x) => x.points.length % x.columns === 0 && x.points.length / x.columns >= 2, "whole rows, two or more").optional(), size: A2.optional(), radius: AN.default(0), angle: AN.default(90), flow: z.number().min(0).max(10).default(1), soft: Unit.default(0.6), seed: z.number().int().min(0).max(1e6).default(1) }),
  z.strictObject({ ...common, type: z.literal("text"), text: z.string().min(1).max(5000), font: z.string().max(200).default("Geist, IBM Plex Sans Arabic, sans-serif"), weight: z.number().int().min(100).max(900).default(700), size: AN.default(96), color: AC.default("#ffffff"), /** more than one colour, across the words */ colors: z.array(Color).min(2).max(6).optional(), colorAngle: AN.optional(), /** every letter (word, line) moving by a formula: `i` which one, `n` how many */ each: z.strictObject({ by: z.enum(["letter", "word", "line"]).default("letter"), x: Formula.optional(), y: Formula.optional(), rotation: Formula.optional(), scale: Formula.optional(), opacity: Formula.optional() }).optional(),
    /** a marker behind the lines, drawn as `amount` goes 0 → 1 */ highlight: z.strictObject({ color: Color.default("#d9f43b"), amount: AU.default(1), pad: z.number().min(0).max(200).default(12), radius: z.number().min(0).max(400).default(8) }).optional(),
    /** the words run along this line; `offset`: how far along it they are moved (1 = its whole length) */ path: z.strictObject({ d: SvgPath, offset: AN.default(0) }).optional(), /** spread: the words of a line stand apart so that it fills the width */ align: z.enum(["start", "center", "end", "spread"]).default("center"), direction: z.enum(["auto", "rtl", "ltr"]).default("auto"), lineHeight: z.number().min(0.5).max(4).default(1.3), letterSpacing: Num.default(0), maxWidth: z.number().min(0.05).max(1).default(0.86), outline: z.strictObject({ color: Color, width: z.number().min(0).max(100) }).optional(), animator: TextAnimator.optional(),
    /** A number that counts, drawn in place of `text`; every digit keeps its place. */
    number: z.strictObject({ value: AN, decimals: z.number().int().min(0).max(4).default(0), prefix: z.string().max(12).default(""), suffix: z.string().max(12).default(""), group: z.boolean().default(true), digits: z.enum(["latn", "arab"]).default("latn") }).optional(),
    /** Typed: this part of the letters is there; `caret` = a cursor after them, `hot` = the colour of the newest letters. */
    reveal: z.strictObject({ amount: AU, caret: Color.optional(), hot: Color.optional() }).optional() }),
  z.strictObject({ ...common, type: z.literal("image"), asset: Id, ...fit }),
  /** A rebuilt film: every stroke is drawn anew at any size. `drawn` = how much of the painting is there, big strokes first; `brush` = how fat the strokes are; `boil` = how much they stir; `relief` = thick paint that catches the light from `light` degrees. */
  z.strictObject({ ...common, type: z.literal("painting"), asset: Id, ...fit, startFrame: z.number().int().min(0).default(0), pace: z.number().min(0).max(8).default(1), loop: z.boolean().default(false), drawn: AU.default(1), brush: AN.default(1), /** only these layers of the scene, as the analysis found them; without it all of them */ parts: z.array(z.enum(PAINT_PARTS)).min(1).max(PAINT_PARTS.length).optional(), boil: AU.default(0), relief: AU.default(0), light: AN.default(-60) }),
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
  const want: Record<string, string[]> = { image: ["image", "svg"], video: ["video"], sequence: ["sequence"], painting: ["painting"] };
  for (const k of t.comps) { const L = new Map(k.layers.map((l) => [l.id, l])); if (L.size !== k.layers.length) bad(`${k.id}: two layers have the same id`);
    for (const l of k.layers) { const at = `${k.id}/${l.id}`; if (l.outFrame <= l.inFrame) bad(`${at} ends before it starts`);
      if (l.parent) { let p: string | undefined = l.parent, i = 0; while (p) { if (!L.has(p)) { bad(`${at}: no layer called ${p}`); break; } if (p === l.id || i++ > 500) { bad(`${at} hangs on itself`); break; } p = L.get(p)!.parent; } }
      if (l.mask) { const m = L.get(l.mask.layer); if (!m) bad(`${at}: no mask layer called ${l.mask.layer}`); else if (m.id === l.id || m.mask) bad(`${at}: its mask can't be itself or a masked layer`); else if (m.type === "null" || m.type === "adjustment") bad(`${at}: a ${m.type} can't be a mask`); }
      if ("asset" in l) { const a = assets.get(l.asset); if (!a) bad(`${at}: no file called ${l.asset}`); else if (!want[l.type]!.includes(a.kind)) bad(`${at}: ${l.asset} is a ${a.kind}, not for a ${l.type} layer`); }
      if (l.type === "shape" && (l.shape === "formula") !== !!l.formula) bad(`${at}: a formula shape needs its two formulas, and only it`);
      if (l.type === "shape" && (l.shape === "path") !== !!l.path) bad(`${at}: a path shape needs its path, and only it`);
      if (l.type === "world") { const T = new Map(l.things.map((q) => [q.id, q])); if (T.size !== l.things.length) bad(`${at}: two things have the same id`);
        for (const q of l.things) { const w = `${at}/${q.id}`; if (q.parent) { let p: string | undefined = q.parent, i = 0; while (p) { if (!T.has(p)) { bad(`${w}: no thing called ${p}`); break; } if (p === q.id || i++ > 400) { bad(`${w} hangs on itself`); break; } p = T.get(p)!.parent; } } if (q.screen && !comps.has(q.screen.comp)) bad(`${w}: no composition called ${q.screen.comp}`); if (q.kind === "model" ? assets.get(q.asset ?? "")?.kind !== "model" : q.asset && !["image", "svg"].includes(assets.get(q.asset)?.kind ?? "")) bad(`${w}: ${q.asset ?? "no file"} isn't a ${q.kind === "model" ? "3D file" : "picture"}`); if (q.asset && q.screen) bad(`${w}: a picture or a composition, not both`); } }
      for (const e of l.effects) if (e.type === "lut" && assets.get(e.asset)?.kind !== "lut") bad(`${at}: ${e.asset} isn't a .cube file`);
    } }
  for (const a of t.audio) if (!["audio", "video"].includes(assets.get(a.asset)?.kind || "")) bad(`sound ${a.id}: ${a.asset} has no sound`);
  const walk = (id: string, up: string[]): void => { if (up.includes(id)) { bad(`composition ${id} is inside itself`); return; } if (up.length > 12) { bad("compositions are nested too deep"); return; } const k = comps.get(id); if (!k) { bad(`no composition called ${id}`); return; } for (const l of k.layers) { if (l.type === "precomp") walk(l.comp, [...up, id]); if (l.type === "world") for (const q of l.things) if (q.screen) walk(q.screen.comp, [...up, id]); } };
  for (const k of t.comps) walk(k.id, []);
});
export type TimelineGraph = z.infer<typeof TimelineGraph>; export type TimelineInput = z.input<typeof TimelineGraph>; export type Composition = z.infer<typeof Composition>; export type Layer = z.infer<typeof Layer>; export type LayerInput = z.input<typeof Layer>; export type Effect = z.infer<typeof Effect>; export type EffectInput = z.input<typeof Effect>; export type Asset = z.infer<typeof Asset>; export type BlendMode = (typeof BLEND_MODES)[number]; export type Appear = z.infer<typeof Appear>; export type AppearInput = z.input<typeof Appear>; export type TextAnimator = z.infer<typeof TextAnimator>; export type Transform2 = z.infer<typeof Transform2>; export type WorldThing = z.infer<typeof WorldThing>; export type WorldThingInput = z.input<typeof WorldThing>; export type WorldLayer = Extract<Layer, { type: "world" }>;
/** The parts of the picture each platform covers with its own buttons (left, top, right, bottom — parts of the frame). */
export const SAFE_AREAS: Record<string, { name: string; insets: [number, number, number, number] }[]> = { "9:16": [{ name: "TikTok", insets: [0.06, 0.12, 0.14, 0.21] }, { name: "Reels", insets: [0.06, 0.13, 0.12, 0.2] }, { name: "Shorts", insets: [0.05, 0.1, 0.13, 0.18] }], "1:1": [{ name: "Feed", insets: [0.05, 0.05, 0.05, 0.05] }], "16:9": [{ name: "Title safe", insets: [0.05, 0.05, 0.05, 0.05] }], "4:5": [{ name: "Feed", insets: [0.05, 0.05, 0.05, 0.05] }] };
/** The files a layer uses, those of the things in a 3D world among them. */
export const filesOfLayer = (l: Layer): string[] => [...("asset" in l ? [l.asset] : []), ...(l.type === "world" ? l.things.flatMap((q) => (q.asset ? [q.asset] : [])) : []), ...l.effects.flatMap((e) => (e.type === "lut" ? [e.asset] : []))];
