// The ready looks. palette: background · words · accent · more accents. Effects are the contracts' own, so any of them can be changed after.
import { type EffectInput, MotionStylePreset } from "@forge/contracts";
const p = (id: string, en: string, ar: string, animator: MotionStylePreset["animator"], palette: string[], effects: (Omit<EffectInput, "id"> & { type: EffectInput["type"] } & Record<string, unknown>)[]): MotionStylePreset => MotionStylePreset.parse({ schemaVersion: 1, id, name: { en, ar }, animator, palette, effects: effects.map((e) => ({ id: `fx_${e.type}`, ...e })) });
export const STYLE_PRESETS: readonly MotionStylePreset[] = [
  p("neon-glow", "Neon Glow", "توهّج نيون", "blur", ["#0a0614", "#f4f0ff", "#36f1ff", "#ff3df2"], [{ type: "neonGlow", color: "#36f1ff", radius: 28, strength: 1.3 }, { type: "vignette", amount: 0.45, softness: 0.7 }]),
  p("halftone", "Halftone", "تنقيط طباعي", "pop", ["#f6f1e6", "#17130f", "#e4312b", "#1f6feb"], [{ type: "halftone", size: 9, angle: 30, color: "#17130f", paper: "#f6f1e6", mix: 0.55 }]),
  p("paper-cutout", "Paper Cutout", "قصاصات ورق", "pop", ["#e9dcc3", "#2b2118", "#d9572f", "#3f7d5b"], [{ type: "paperCutout", border: 12, color: "#fffdf6", rough: 0.6, shadow: 0.45, seed: 7 }, { type: "filmGrain", amount: 0.1, size: 2, seed: 4 }]),
  p("doodle-outline", "Doodle Outline", "خطوط مرسومة", "rise", ["#1d2a4d", "#ffffff", "#ffd23f", "#ff6b6b"], [{ type: "doodleOutline", color: "#ffd23f", width: 5, wobble: 4, gap: 9, fps: 8, seed: 3 }]),
  p("chromatic", "Chromatic Aberration", "انزياح لوني", "slam", ["#0d0d12", "#ffffff", "#ff2e63", "#08d9d6"], [{ type: "chromaticAberration", amount: 7, angle: 0 }, { type: "vignette", amount: 0.35, softness: 0.6 }]),
  p("film-grain", "Film Grain", "حبيبات فيلم", "blur", ["#1b1613", "#f3e9d8", "#d8a24a", "#7b3f2a"], [{ type: "filmGrain", amount: 0.22, size: 1.6, seed: 11 }, { type: "grade", contrast: 1.06, saturation: 0.86, temperature: 0.12 }, { type: "vignette", amount: 0.45, softness: 0.65 }]),
  p("glitch", "Glitch", "تشويش رقمي", "slam", ["#050505", "#f5f5f5", "#00ff9c", "#ff0055"], [{ type: "glitch", amount: 0.28, blocks: 14, fps: 12, seed: 5 }, { type: "chromaticAberration", amount: 4, angle: 0 }]),
  p("clean", "Clean", "نظيف", "rise", ["#ffffff", "#111318", "#2f6bff", "#dfe6f5"], []),
  p("luxury", "Luxury", "فاخر", "blur", ["#0c0b0a", "#f5ead2", "#c9a24b", "#5c4620"], [{ type: "dropShadow", color: "#000000", opacity: 0.55, distance: 10, angle: 90, blur: 26 }, { type: "vignette", amount: 0.5, softness: 0.75 }]),
  p("retro", "Retro", "ريترو", "slide", ["#2a1a4a", "#ffe8c7", "#ff7a45", "#19c2b2"], [{ type: "stroke", color: "#ff7a45", width: 5 }, { type: "grade", contrast: 1.08, saturation: 1.12, temperature: 0.1 }, { type: "filmGrain", amount: 0.14, size: 1.8, seed: 21 }]),
  p("soft-pastel", "Soft Pastel", "باستيل ناعم", "rise", ["#fdeff2", "#3b2f45", "#f58fa8", "#9ad1d4"], [{ type: "dropShadow", color: "#3b2f45", opacity: 0.18, distance: 8, angle: 90, blur: 22 }]),
  p("bold-pop", "Bold Pop", "جريء", "slam", ["#ffde21", "#111111", "#ff3b30", "#0a84ff"], [{ type: "stroke", color: "#ffffff", width: 6 }, { type: "dropShadow", color: "#111111", opacity: 1, distance: 10, angle: 45, blur: 0 }]),
];
export const presetById = (id: string): MotionStylePreset | undefined => STYLE_PRESETS.find((x) => x.id === id);
/** Effects of the whole picture (on an adjustment layer); the others belong to the words themselves. */
export const WHOLE_PICTURE: ReadonlySet<EffectInput["type"]> = new Set(["filmGrain", "vignette", "grade", "lut", "chromaticAberration"]);
