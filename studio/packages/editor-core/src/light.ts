// (v355) Studio lighting: light a clip (or, on an adjustment layer, everything under it) the way a set is lit — key, fill, rim,
// softboxes, fresnels, rings, window and blinds patterns, neon washes, practical lamps, flags — each with a gel colour or a
// colour temperature, and set-ups a gaffer would build (three-point, Rembrandt, butterfly, noir…). The picture is relit in the
// WebGL compositor on the device; this file holds the model, the set-ups and the per-frame values (animations are worked out
// here from the time, so the preview and every export draw exactly the same light).
import type { LightAnim, LightRig, LightType, StudioLight } from "./schema";
import { uid } from "./defaults";

export interface LightTypeInfo { id: LightType; en: string; ar: string; size: number; soft: number; icon: string; dEn: string; dAr: string }
/** the shader numbers the types by their place in this list — add new ones at the END */
export const LIGHT_TYPES: LightTypeInfo[] = [
  { id: "softbox", en: "Softbox", ar: "سوفت بوكس", size: 0.55, soft: 0.85, icon: "softbox", dEn: "Big, soft key light — flattering, gentle shadows", dAr: "إضاءة رئيسية كبيرة وناعمة — ظلال لطيفة" },
  { id: "fresnel", en: "Fresnel", ar: "فرينل", size: 0.42, soft: 0.25, icon: "fresnel", dEn: "Hard focused light with a crisp edge — drama, film noir", dAr: "ضوء مركّز صلب بحافة حادة — دراما ونوار" },
  { id: "spot", en: "Spotlight", ar: "سبوت لايت", size: 0.3, soft: 0.15, icon: "spot", dEn: "A narrow beam — stage, a single subject in the dark", dAr: "شعاع ضيق — مسرح أو شخص وحيد في الظلام" },
  { id: "ring", en: "Ring light", ar: "رينغ لايت", size: 0.8, soft: 0.95, icon: "ring", dEn: "Even frontal light — beauty, vlogs, makeup", dAr: "إضاءة أمامية متساوية — تجميل وفلوق ومكياج" },
  { id: "beauty", en: "Beauty dish", ar: "صحن تجميل", size: 0.45, soft: 0.5, icon: "beauty", dEn: "Crisp but soft light with a sheen on the skin", dAr: "ضوء واضح وناعم يعطي لمعة على البشرة" },
  { id: "strip", en: "Strip box", ar: "ستريب بوكس", size: 0.5, soft: 0.7, icon: "strip", dEn: "A long thin box — edges, products, bodies", dAr: "صندوق طويل ورفيع — للحواف والمنتجات" },
  { id: "rim", en: "Rim / back light", ar: "إضاءة خلفية (حافة)", size: 1.2, soft: 0.6, icon: "rim", dEn: "Outlines the subject's edges, separates it from the background", dAr: "تحدد حواف الشخص وتفصله عن الخلفية" },
  { id: "fill", en: "Fill / bounce", ar: "تعبئة / عاكس", size: 1.0, soft: 1, icon: "fill", dEn: "Lifts the shadows without adding new ones", dAr: "يرفع الظلال دون أن يصنع ظلالاً جديدة" },
  { id: "window", en: "Window light", ar: "ضوء نافذة", size: 0.75, soft: 0.6, icon: "window", dEn: "Daylight through a window, with the frame's shadow", dAr: "ضوء النهار من نافذة مع ظل إطارها" },
  { id: "blinds", en: "Blinds (gobo)", ar: "ستائر (غوبو)", size: 0.8, soft: 0.35, icon: "blinds", dEn: "Venetian-blind stripes — noir, mystery", dAr: "خطوط الستائر — نوار وغموض" },
  { id: "neon", en: "Neon / RGB wash", ar: "نيون / غسيل ملوّن", size: 0.9, soft: 0.8, icon: "neon", dEn: "A coloured wash from one side — cyberpunk, clubs, music", dAr: "لون يغمر جانباً — سايبربانك ونوادٍ وموسيقى" },
  { id: "practical", en: "Practical lamp", ar: "مصباح في المشهد", size: 0.2, soft: 0.8, icon: "practical", dEn: "A lamp in the shot: a glowing bulb and its warm pool", dAr: "مصباح ظاهر: لمبة متوهجة ودائرة ضوء دافئة" },
  { id: "under", en: "Under light", ar: "إضاءة من الأسفل", size: 0.6, soft: 0.6, icon: "under", dEn: "From below — horror, campfire, a phone screen", dAr: "من الأسفل — رعب ونار مخيم وشاشة هاتف" },
  { id: "top", en: "Top light", ar: "إضاءة علوية", size: 0.6, soft: 0.55, icon: "top", dEn: "From straight above — interrogation, mood", dAr: "من الأعلى مباشرة — تحقيق وأجواء" },
  { id: "flag", en: "Flag (negative fill)", ar: "علم (تعبئة سالبة)", size: 0.5, soft: 0.8, icon: "flag", dEn: "Takes light away — deeper shadows on one side", dAr: "يسحب الضوء — ظلال أعمق في جهة" },
];
export const LIGHT_TYPE_INDEX: Record<LightType, number> = Object.fromEntries(LIGHT_TYPES.map((x, i) => [x.id, i])) as Record<LightType, number>;
export const MAX_LIGHTS = 6;

/** gels a gaffer keeps in the bag (hex), and colour temperatures */
export const GELS: { id: string; en: string; ar: string; hex: string }[] = [
  { id: "white", en: "White", ar: "أبيض", hex: "#ffffff" }, { id: "tungsten", en: "Tungsten 3200K", ar: "تنغستن 3200K", hex: "#ffb46b" },
  { id: "daylight", en: "Daylight 5600K", ar: "نهار 5600K", hex: "#fff1e4" }, { id: "cto", en: "Full CTO", ar: "برتقالي CTO", hex: "#ff9a3c" },
  { id: "amber", en: "Amber", ar: "كهرماني", hex: "#ffbf00" }, { id: "gold", en: "Golden hour", ar: "الساعة الذهبية", hex: "#ffc46b" },
  { id: "candle", en: "Candle", ar: "شمعة", hex: "#ff8c2e" }, { id: "red", en: "Red", ar: "أحمر", hex: "#ff2a2a" },
  { id: "magenta", en: "Magenta", ar: "ماجنتا", hex: "#ff2bd6" }, { id: "pink", en: "Pink", ar: "وردي", hex: "#ff7eb6" },
  { id: "purple", en: "Purple", ar: "بنفسجي", hex: "#8a3dff" }, { id: "ctb", en: "Full CTB", ar: "أزرق CTB", hex: "#8fb8ff" },
  { id: "blue", en: "Blue", ar: "أزرق", hex: "#2f6bff" }, { id: "moon", en: "Moonlight", ar: "ضوء القمر", hex: "#9ec5ff" },
  { id: "cyan", en: "Cyan", ar: "سماوي", hex: "#22e3ff" }, { id: "teal", en: "Teal", ar: "تيل", hex: "#14c8b0" },
  { id: "green", en: "Green", ar: "أخضر", hex: "#3dff7a" }, { id: "lime", en: "nooi lime", ar: "ليموني نوي", hex: "#d9f43b" },
];

/** a colour temperature (1000–12000 K) as sRGB hex — the usual blackbody fit */
export function kelvinHex(k: number): string {
  const t = Math.max(1000, Math.min(12000, k)) / 100; let r: number, g: number, b: number;
  if (t <= 66) { r = 255; g = 99.4708025861 * Math.log(t) - 161.1195681661; b = t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307; }
  else { r = 329.698727446 * Math.pow(t - 60, -0.1332047592); g = 288.1221695283 * Math.pow(t - 60, -0.0755148492); b = 255; }
  const h = (v: number) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0"); return "#" + h(r) + h(g) + h(b);
}
export const hexRgb = (hex: string): [number, number, number] => { const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || "").trim()); const n = m ? parseInt(m[1], 16) : 0xffffff; return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
export const lightColor = (l: StudioLight) => (l.kelvin ? kelvinHex(l.kelvin) : l.color);

export function newLight(type: LightType, o: Partial<StudioLight> = {}): StudioLight {
  const T = LIGHT_TYPES[LIGHT_TYPE_INDEX[type] ?? 0];
  const pos: Partial<Record<LightType, [number, number, number]>> = { under: [0.5, 0.95, 90], top: [0.5, 0.05, 270], rim: [0.5, 0.5, 150], neon: [0.5, 0.5, 0], practical: [0.82, 0.3, 0], strip: [0.5, 0.5, 0], blinds: [0.45, 0.45, 30], window: [0.35, 0.4, 20], flag: [0.85, 0.5, 0], fill: [0.7, 0.55, 0] };
  const [x, y, angle] = pos[type] || [0.32, 0.38, 20];
  return { id: uid("lt"), type, on: true, color: "#ffffff", kelvin: type === "practical" ? 2700 : null, intensity: type === "fill" ? 0.6 : type === "flag" ? 0.8 : 1, x, y, size: T.size, soft: T.soft, angle, anim: "none", speed: 1, ...o };
}
export const rig0 = (): LightRig => ({ on: true, ambient: 0.7, haze: 0, lights: [], setup: null });

// ---- set-ups (a gaffer's classic plots), with what each is for
type L = Partial<StudioLight> & { type: LightType };
export interface LightSetup { id: string; en: string; ar: string; dEn: string; dAr: string; ambient: number; haze?: number; lights: L[] }
const K = (kelvin: number) => ({ kelvin });
export const LIGHT_SETUPS: LightSetup[] = [
  { id: "threePoint", en: "Three-point (interview)", ar: "ثلاث نقاط (مقابلة)", dEn: "Key, fill and back light — clean and professional", dAr: "رئيسية وتعبئة وخلفية — نظيفة واحترافية", ambient: 0.55,
    lights: [{ type: "softbox", x: 0.3, y: 0.35, ...K(5600), intensity: 1.1 }, { type: "fill", x: 0.72, y: 0.45, ...K(5600), intensity: 0.45 }, { type: "rim", angle: 135, ...K(4300), intensity: 0.9 }] },
  { id: "rembrandt", en: "Rembrandt", ar: "رامبرانت", dEn: "Key high at 45°: a triangle of light on the far cheek", dAr: "رئيسية عالية بزاوية 45°: مثلث ضوء على الخد البعيد", ambient: 0.2,
    lights: [{ type: "softbox", x: 0.34, y: 0.28, size: 0.46, soft: 0.75, ...K(4300), intensity: 1.35 }, { type: "flag", x: 0.92, y: 0.6, size: 0.6, soft: 1, intensity: 0.8 }] },
  { id: "butterfly", en: "Butterfly (Paramount)", ar: "الفراشة (باراماونت)", dEn: "Key straight above the lens — glamour, a shadow under the nose", dAr: "رئيسية فوق العدسة مباشرة — فخامة وظل تحت الأنف", ambient: 0.26,
    lights: [{ type: "beauty", x: 0.5, y: 0.24, size: 0.4, soft: 0.8, ...K(5400), intensity: 1.35 }, { type: "fill", x: 0.5, y: 0.85, intensity: 0.4 }] },
  { id: "split", en: "Split", ar: "منقسمة", dEn: "Light from the side: half the face lit, half in shadow", dAr: "ضوء من الجانب: نصف الوجه مضاء ونصفه في الظل", ambient: 0.1,
    lights: [{ type: "neon", angle: 180, size: 0.55, ...K(4500), intensity: 1.5 }, { type: "flag", x: 0.95, y: 0.5, size: 0.75, soft: 1, intensity: 1 }] },
  { id: "loop", en: "Loop", ar: "الحلقة", dEn: "Key a little to the side — the everyday flattering portrait", dAr: "رئيسية مائلة قليلاً — بورتريه يومي جميل", ambient: 0.34,
    lights: [{ type: "softbox", x: 0.36, y: 0.3, size: 0.5, ...K(4700), intensity: 1.2 }, { type: "fill", x: 0.7, y: 0.5, intensity: 0.45 }] },
  { id: "clamshell", en: "Clamshell beauty", ar: "صدفة التجميل", dEn: "Light above and a bounce below — flawless skin", dAr: "ضوء من الأعلى وعاكس من الأسفل — بشرة مثالية", ambient: 0.6,
    lights: [{ type: "beauty", x: 0.5, y: 0.25, ...K(5600), intensity: 1.05 }, { type: "fill", x: 0.5, y: 0.8, ...K(5600), intensity: 0.55 }, { type: "rim", angle: 90, intensity: 0.5 }] },
  { id: "ringVlog", en: "Ring light vlog", ar: "فلوق بالرينغ لايت", dEn: "One ring light at the lens — bright, even, a catchlight in the eyes", dAr: "رينغ لايت عند العدسة — مشرقة ومتساوية", ambient: 0.75,
    lights: [{ type: "ring", x: 0.5, y: 0.42, ...K(5600), intensity: 1 }] },
  { id: "highKey", en: "High key", ar: "هاي كي (مشرقة)", dEn: "Bright, few shadows — ads, comedy, products", dAr: "مشرقة وقليلة الظلال — إعلانات وكوميديا ومنتجات", ambient: 0.9,
    lights: [{ type: "softbox", x: 0.3, y: 0.3, size: 0.9, ...K(6000), intensity: 0.9 }, { type: "softbox", x: 0.72, y: 0.3, size: 0.9, ...K(6000), intensity: 0.8 }, { type: "fill", x: 0.5, y: 0.8, intensity: 0.5 }] },
  { id: "lowKey", en: "Low key (noir)", ar: "لو كي (نوار)", dEn: "Mostly dark, one hard light — mystery, thriller", dAr: "مظلمة بضوء صلب واحد — غموض وتشويق", ambient: 0.05,
    lights: [{ type: "fresnel", x: 0.36, y: 0.32, size: 0.36, soft: 0.8, ...K(4300), intensity: 1.15 }, { type: "rim", angle: 20, ...K(6500), intensity: 0.35 }] },
  { id: "noirBlinds", en: "Noir blinds", ar: "نوار بالستائر", dEn: "Stripes of light through blinds, smoky air", dAr: "خطوط ضوء من الستائر وهواء مدخّن", ambient: 0.06, haze: 0.12,
    lights: [{ type: "blinds", x: 0.42, y: 0.42, size: 0.85, soft: 0.5, angle: 25, ...K(3900), intensity: 1.25 }] },
  { id: "silhouette", en: "Silhouette rim", ar: "سيلويت بالحافة", dEn: "A dark subject outlined by light from behind", dAr: "شخص داكن تحدده إضاءة من الخلف", ambient: 0.05, haze: 0.08,
    lights: [{ type: "rim", angle: 90, ...K(6500), intensity: 1.4 }, { type: "rim", angle: 200, ...K(6500), intensity: 0.8 }] },
  { id: "cyberpunk", en: "Neon cyberpunk", ar: "نيون سايبربانك", dEn: "Magenta one side, cyan the other — night city, music", dAr: "ماجنتا من جهة وسماوي من الأخرى — مدينة ليلية وموسيقى", ambient: 0.16, haze: 0.08,
    lights: [{ type: "neon", angle: 180, color: "#ff2bd6", intensity: 1.25 }, { type: "neon", angle: 0, color: "#22c8ff", intensity: 1.15 }] },
  { id: "goldenWindow", en: "Golden-hour window", ar: "نافذة الساعة الذهبية", dEn: "Warm low sun through a window — nostalgia, romance", dAr: "شمس دافئة منخفضة من نافذة — حنين ورومانسية", ambient: 0.16, haze: 0.15,
    lights: [{ type: "window", x: 0.16, y: 0.24, size: 1.1, soft: 0.9, angle: 12, ...K(2500), intensity: 1.7 }, { type: "ring", x: 0.5, y: 0.5, size: 1.5, ...K(3000), intensity: 0.3 }] },
  { id: "moonlight", en: "Moonlight night", ar: "ليلة مقمرة", dEn: "Cool blue key and soft dark — night scenes made by day", dAr: "رئيسية زرقاء باردة وظلام ناعم — ليل يُصوَّر نهاراً", ambient: 0.05,
    lights: [{ type: "softbox", x: 0.68, y: 0.22, size: 0.8, soft: 1, color: "#6f9dff", intensity: 0.72 }, { type: "ring", x: 0.5, y: 0.5, size: 1.5, color: "#3f6dff", intensity: 0.26 }] },
  { id: "horror", en: "Horror under-light", ar: "رعب من الأسفل", dEn: "Light from below, everything else dark", dAr: "ضوء من الأسفل وكل ما عداه مظلم", ambient: 0.03,
    lights: [{ type: "under", x: 0.5, y: 0.96, size: 0.6, soft: 0.8, color: "#d6ffb8", intensity: 1.2 }, { type: "neon", angle: 90, size: 1, color: "#3a5cff", intensity: 0.22 }] },
  { id: "campfire", en: "Campfire", ar: "نار المخيم", dEn: "Warm flickering light from low in front", dAr: "ضوء دافئ متراقص من الأمام والأسفل", ambient: 0.07,
    lights: [{ type: "under", x: 0.45, y: 0.98, size: 0.95, soft: 0.8, color: "#ff9a42", intensity: 1.5, anim: "flicker" }, { type: "ring", x: 0.5, y: 0.6, size: 1.2, color: "#ff8c2e", intensity: 0.3, anim: "flicker", speed: 0.7 }] },
  { id: "candlelit", en: "Candlelit dinner", ar: "عشاء على الشموع", dEn: "Small warm practicals, soft flicker", dAr: "مصابيح صغيرة دافئة ورعشة ناعمة", ambient: 0.05,
    lights: [{ type: "practical", x: 0.24, y: 0.82, size: 0.24, kelvin: 1900, intensity: 1.2, anim: "candle" }, { type: "practical", x: 0.78, y: 0.84, size: 0.24, kelvin: 1900, intensity: 1, anim: "candle", speed: 1.3 }] },
  { id: "police", en: "Police lights", ar: "أضواء الشرطة", dEn: "Red and blue taking turns from both sides", dAr: "أحمر وأزرق بالتناوب من الجانبين", ambient: 0.12,
    lights: [{ type: "neon", angle: 180, color: "#ff2a2a", intensity: 1.5, anim: "police" }, { type: "neon", angle: 0, color: "#2f6bff", intensity: 1.6, anim: "police", speed: -1 }, { type: "ring", size: 1.5, x: 0.5, y: 0.5, color: "#7f95d8", intensity: 0.25 }] },
  { id: "tvGlow", en: "TV glow at night", ar: "وهج التلفاز ليلاً", dEn: "A flickering blue screen lighting the face", dAr: "شاشة زرقاء متقلبة تضيء الوجه", ambient: 0.05,
    lights: [{ type: "softbox", x: 0.5, y: 0.55, size: 0.6, soft: 1, color: "#5f98ff", intensity: 1.15, anim: "tv" }] },
  { id: "concert", en: "Concert stage", ar: "مسرح حفلة", dEn: "Coloured spots, haze and pulsing beats", dAr: "بقع ملونة وضباب ونبض", ambient: 0.1, haze: 0.25,
    lights: [{ type: "spot", x: 0.24, y: 0.25, size: 0.42, soft: 0.9, angle: 70, color: "#ff2bd6", intensity: 1.6, anim: "pulse" }, { type: "spot", x: 0.78, y: 0.25, size: 0.42, soft: 0.9, angle: 110, color: "#22c8ff", intensity: 1.6, anim: "pulse", speed: 1.5 }, { type: "neon", angle: 270, size: 1, color: "#7a3dff", intensity: 0.45 }] },
  { id: "product", en: "Product hero", ar: "بطل المنتج", dEn: "Top softbox and two strip rims — clean product edges", dAr: "سوفت بوكس علوي وشريطان للحواف — حواف منتج نظيفة", ambient: 0.2,
    lights: [{ type: "top", x: 0.5, y: 0.12, size: 0.6, soft: 0.8, ...K(5600), intensity: 1.2 }, { type: "strip", x: 0.08, y: 0.5, angle: 0, ...K(6500), intensity: 0.9 }, { type: "strip", x: 0.92, y: 0.5, angle: 0, ...K(6500), intensity: 0.9 }] },
  { id: "storm", en: "Storm lightning", ar: "برق العاصفة", dEn: "Dark blue night with sudden flashes", dAr: "ليل أزرق داكن مع ومضات مفاجئة", ambient: 0.05,
    lights: [{ type: "softbox", x: 0.6, y: 0.1, size: 1.4, soft: 1, color: "#dce8ff", intensity: 1.5, anim: "lightning" }, { type: "ring", x: 0.5, y: 0.4, size: 1.4, color: "#7f9fdc", intensity: 0.34 }] },
];
export function setupRig(id: string): LightRig | null {
  const S = LIGHT_SETUPS.find((x) => x.id === id); if (!S) return null;
  return { on: true, ambient: S.ambient, haze: S.haze || 0, setup: id, lights: S.lights.map(({ type, ...o }) => newLight(type, o)) };
}

// ---- the light at a moment: animations from the time alone (deterministic: preview = export)
const fr = (x: number) => x - Math.floor(x);
const h1 = (n: number) => fr(Math.sin(n * 127.1 + 311.7) * 43758.5453);
const noise = (x: number) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return h1(i) * (1 - u) + h1(i + 1) * u; };
export function animGain(a: LightAnim | undefined, t: number, speed = 1, seed = 0): number {
  const s = Math.abs(speed || 1), T = t * s;
  switch (a) {
    case "flicker": return 0.72 + 0.28 * (0.6 * noise(T * 9 + seed) + 0.4 * noise(T * 23 + seed * 3));
    case "candle": return 0.82 + 0.18 * (0.7 * noise(T * 5 + seed) + 0.3 * noise(T * 17 + seed));
    case "pulse": return 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.cos(T * Math.PI * 2 * 1.0 + seed), 2);
    case "police": { const ph = fr(T * 1.6 + (speed < 0 ? 0.5 : 0)); const on = ph < 0.5 ? 1 : 0; const strobe = fr(ph * 2 * 3) < 0.55 ? 1 : 0.15; return on * strobe; }
    case "strobe": return fr(T * 6) < 0.3 ? 1 : 0.05;
    case "tv": return 0.55 + 0.45 * noise(T * 3.2 + seed) * (0.7 + 0.3 * noise(T * 31 + seed));
    case "lightning": { const k = Math.floor(T * 1.3), f = fr(T * 1.3); if (h1(k + seed) > 0.62) { const a1 = Math.exp(-f * 14), a2 = f > 0.18 ? Math.exp(-(f - 0.18) * 18) * 0.8 : 0; return Math.min(1, a1 + a2) ; } return 0.02; }
    default: return 1;
  }
}

/** the uniforms the compositor sends (up to MAX_LIGHTS): A = x, y (GL: from the bottom), size, soft · B = r, g, b, gain · C = type, angle (rad), 0, 0 */
export interface RigDraw { n: number; amb: number; haze: number; A: Float32Array; B: Float32Array; C: Float32Array }
export function rigAt(r: LightRig | null | undefined, t: number): RigDraw | null {
  if (!r || !r.on) return null; const ls = r.lights.filter((l) => l.on).slice(0, MAX_LIGHTS); if (!ls.length && Math.abs(r.ambient - 1) < 1e-3) return null;
  const A = new Float32Array(MAX_LIGHTS * 4), B = new Float32Array(MAX_LIGHTS * 4), C = new Float32Array(MAX_LIGHTS * 4);
  ls.forEach((l, i) => {
    const [cr, cg, cb] = hexRgb(lightColor(l)), g = Math.max(0, l.intensity) * animGain(l.anim, t, l.speed ?? 1, i * 7.3);
    A.set([l.x, 1 - l.y, Math.max(0.02, l.size), Math.max(0, Math.min(1, l.soft))], i * 4); B.set([cr, cg, cb, g], i * 4);
    C.set([LIGHT_TYPE_INDEX[l.type] ?? 0, (l.angle * Math.PI) / 180, 0, 0], i * 4);
  });
  return { n: ls.length, amb: Math.max(0, Math.min(1.5, r.ambient)), haze: Math.max(0, Math.min(1, r.haze || 0)), A, B, C };
}
/** a rig is "used" when it changes the picture */
export const rigUsed = (r?: LightRig | null) => !!r && r.on && (r.lights.some((l) => l.on) || Math.abs(r.ambient - 1) > 1e-3);
