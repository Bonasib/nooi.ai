// made by scripts/studio-agent.mjs from studio/packages/editor-core — do not edit here
// studio/packages/editor-core/src/schema.ts
var KF_PROPS = ["x", "y", "scale", "rotation", "opacity", "volume"], PARAM_COLORS = ["exposure", "contrast", "saturation", "temperature", "tint", "highlights", "shadows", "vibrance"], HUE_BANDS = ["red", "orange", "yellow", "green", "aqua", "blue", "purple", "magenta"], BLEND_MODES = ["normal", "multiply", "screen", "overlay", "darken", "lighten", "add", "difference", "softLight", "hardLight", "colorDodge", "colorBurn"];

// studio/packages/editor-core/src/defaults.ts
var seq = 0, made = null;
function withIds(seed, f) {
  let was = made;
  made = { seed, n: 0 };
  try {
    return f();
  } finally {
    made = was;
  }
}
var uid = (p = "") => made ? p + made.seed + (made.n++).toString(36) : p + Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 7) + (seq++).toString(36), transform0 = () => ({ x: 0, y: 0, scale: 1, rotation: 0, flipH: !1, flipV: !1, crop: [0, 0, 0, 0] }), color0 = () => ({
  exposure: 0,
  contrast: 0,
  saturation: 0,
  temperature: 0,
  tint: 0,
  highlights: 0,
  shadows: 0,
  vibrance: 0,
  hsl: Object.fromEntries(HUE_BANDS.map((b) => [b, [0, 0, 0]]))
}), textStyle0 = (o = {}) => ({
  font: "Cairo",
  size: 0.08,
  weight: 700,
  italic: !1,
  color: "#ffffff",
  align: "center",
  lineHeight: 1.2,
  letterSpacing: 0,
  stroke: null,
  shadow: { color: "rgba(0,0,0,0.55)", blur: 0.012, x: 0, y: 4e-3 },
  box: null,
  dir: "auto",
  ...o
});
function track(kind, name) {
  return { id: uid("t"), kind, name, locked: !1, muted: !1, hidden: !1, solo: !1, clips: [] };
}
function exactDur(a) {
  return a.kind === "video" && a.frames && a.fps ? a.frames / a.fps : a.kind === "audio" && a.samples && a.rate ? a.samples / a.rate : a.duration || 0;
}
function mediaClip(asset, start, o = {}) {
  let dur = asset.kind === "image" ? 4 : Math.max(1 / 240, exactDur(asset) || 4);
  return {
    id: uid("c"),
    type: "media",
    asset: asset.id,
    name: asset.name,
    start,
    dur,
    in: 0,
    speed: 1,
    reverse: !1,
    freeze: null,
    transform: transform0(),
    opacity: 1,
    blend: "normal",
    volume: 1,
    muted: !1,
    fadeIn: 0,
    fadeOut: 0,
    color: color0(),
    effects: [],
    lut: null,
    keyframes: {},
    link: null,
    ...o
  };
}
function textClip(text, start, o = {}) {
  return {
    id: uid("x"),
    type: "text",
    text,
    start,
    dur: 3,
    name: text.slice(0, 24),
    transform: transform0(),
    opacity: 1,
    keyframes: {},
    style: textStyle0(),
    animIn: { type: "fade", dur: 0.4 },
    animOut: { type: "fade", dur: 0.3 },
    ...o
  };
}
function emptyProject(o = {}) {
  let now = Date.now();
  return {
    schema: 1,
    id: uid("p"),
    name: "Untitled project",
    createdAt: now,
    updatedAt: now,
    width: 1920,
    height: 1080,
    fps: 30,
    background: "#000000",
    assets: {},
    folders: [],
    tracks: [track("text", "T1"), track("video", "V2"), track("video", "V1"), track("audio", "A1"), track("audio", "A2")],
    transitions: [],
    markers: [],
    beats: [],
    ducking: { enabled: !1, amount: 0.7, voiceTracks: [] },
    export: { preset: "youtube", format: "mp4", res: "1080p", fps: 30, quality: "high" },
    magnetic: !0,
    ...o
  };
}

// studio/packages/editor-core/src/easing.ts
var EASINGS = {
  linear: [0, 0, 1, 1],
  easeIn: [0.42, 0, 1, 1],
  easeOut: [0, 0, 0.58, 1],
  easeInOut: [0.42, 0, 0.58, 1]
};
function bezier([x1, y1, x2, y2], x) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  let cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx, cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by, X = (t2) => ((ax * t2 + bx) * t2 + cx) * t2, dX = (t2) => (3 * ax * t2 + 2 * bx) * t2 + cx, t = x;
  for (let i = 0; i < 8; i++) {
    let e = X(t) - x;
    if (Math.abs(e) < 1e-6) break;
    let d = dX(t);
    if (Math.abs(d) < 1e-6) break;
    t -= e / d;
  }
  if (t < 0 || t > 1 || Math.abs(X(t) - x) > 1e-4) {
    let a = 0, b = 1;
    t = x;
    for (let i = 0; i < 40; i++) {
      let v = X(t);
      if (Math.abs(v - x) < 1e-6) break;
      v < x ? a = t : b = t, t = (a + b) / 2;
    }
  }
  return ((ay * t + by) * t + cy) * t;
}
function ease(e, k) {
  return !e || e === "linear" ? k : e === "hold" ? 0 : bezier(typeof e == "string" ? EASINGS[e] || EASINGS.linear : e.bezier, k);
}
function valueAt(list, t, base) {
  if (!list || !list.length) return base;
  if (t <= list[0].t) return list[0].v;
  let last = list[list.length - 1];
  if (t >= last.t) return last.v;
  for (let i = 0; i < list.length - 1; i++) {
    let a = list[i], b = list[i + 1];
    if (t >= a.t && t <= b.t) {
      let k = b.t === a.t ? 1 : (t - a.t) / (b.t - a.t);
      return a.v + (b.v - a.v) * ease(a.ease, k);
    }
  }
  return base;
}

// studio/packages/editor-core/src/catalog.ts
var TRANSITIONS = [
  ["fade", "Cross dissolve", "\u062A\u0644\u0627\u0634\u064A \u0645\u062A\u062F\u0627\u062E\u0644", "basic"],
  ["black", "Dip to black", "\u0639\u0628\u0648\u0631 \u0628\u0627\u0644\u0623\u0633\u0648\u062F", "basic"],
  ["white", "Dip to white", "\u0639\u0628\u0648\u0631 \u0628\u0627\u0644\u0623\u0628\u064A\u0636", "basic"],
  ["flash", "Flash", "\u0648\u0645\u0636\u0629", "basic"],
  ["blur", "Blur", "\u0636\u0628\u0627\u0628\u064A\u0629", "basic"],
  ["luma", "Luma fade", "\u062A\u0644\u0627\u0634\u064A \u0627\u0644\u0625\u0636\u0627\u0621\u0629", "basic"],
  ["wipeL", "Wipe left", "\u0645\u0633\u062D \u0644\u0644\u064A\u0633\u0627\u0631", "wipe"],
  ["wipeR", "Wipe right", "\u0645\u0633\u062D \u0644\u0644\u064A\u0645\u064A\u0646", "wipe"],
  ["wipeU", "Wipe up", "\u0645\u0633\u062D \u0644\u0644\u0623\u0639\u0644\u0649", "wipe"],
  ["wipeD", "Wipe down", "\u0645\u0633\u062D \u0644\u0644\u0623\u0633\u0641\u0644", "wipe"],
  ["diagTL", "Diagonal wipe", "\u0645\u0633\u062D \u0642\u0637\u0631\u064A", "wipe"],
  ["diagBR", "Diagonal wipe back", "\u0645\u0633\u062D \u0642\u0637\u0631\u064A \u0639\u0643\u0633\u064A", "wipe"],
  ["clock", "Clock wipe", "\u0645\u0633\u062D \u0627\u0644\u0633\u0627\u0639\u0629", "wipe"],
  ["radial", "Radial wipe", "\u0645\u0633\u062D \u062F\u0627\u0626\u0631\u064A", "wipe"],
  ["barnV", "Barn doors", "\u0623\u0628\u0648\u0627\u0628", "wipe"],
  ["barnH", "Barn doors flat", "\u0623\u0628\u0648\u0627\u0628 \u0623\u0641\u0642\u064A\u0629", "wipe"],
  ["blinds", "Blinds", "\u0633\u062A\u0627\u0626\u0631", "wipe"],
  ["checker", "Checkerboard", "\u0631\u0642\u0639\u0629 \u0634\u0637\u0631\u0646\u062C", "wipe"],
  ["slideL", "Slide left", "\u0627\u0646\u0632\u0644\u0627\u0642 \u0644\u0644\u064A\u0633\u0627\u0631", "move"],
  ["slideR", "Slide right", "\u0627\u0646\u0632\u0644\u0627\u0642 \u0644\u0644\u064A\u0645\u064A\u0646", "move"],
  ["slideU", "Slide up", "\u0627\u0646\u0632\u0644\u0627\u0642 \u0644\u0644\u0623\u0639\u0644\u0649", "move"],
  ["slideD", "Slide down", "\u0627\u0646\u0632\u0644\u0627\u0642 \u0644\u0644\u0623\u0633\u0641\u0644", "move"],
  ["pushL", "Push left", "\u062F\u0641\u0639 \u0644\u0644\u064A\u0633\u0627\u0631", "move"],
  ["pushR", "Push right", "\u062F\u0641\u0639 \u0644\u0644\u064A\u0645\u064A\u0646", "move"],
  ["pushU", "Push up", "\u062F\u0641\u0639 \u0644\u0644\u0623\u0639\u0644\u0649", "move"],
  ["pushD", "Push down", "\u062F\u0641\u0639 \u0644\u0644\u0623\u0633\u0641\u0644", "move"],
  ["zoomIn", "Zoom in", "\u062A\u0642\u0631\u064A\u0628", "zoom"],
  ["zoomOut", "Zoom out", "\u062A\u0628\u0639\u064A\u062F", "zoom"],
  ["spin", "Spin", "\u062F\u0648\u0631\u0627\u0646", "zoom"],
  ["circleOpen", "Circle open", "\u0641\u062A\u062D \u062F\u0627\u0626\u0631\u064A", "shape"],
  ["circleClose", "Circle close", "\u0625\u063A\u0644\u0627\u0642 \u062F\u0627\u0626\u0631\u064A", "shape"],
  ["diamond", "Diamond", "\u0645\u0639\u064A\u0651\u0646", "shape"],
  ["pixelate", "Pixelate", "\u0628\u0643\u0633\u0644\u0629", "stylized"],
  ["glitch", "Glitch", "\u062A\u0634\u0648\u064A\u0634", "stylized"]
].map(([id, en, ar, group]) => ({ id, en, ar, group })), EFFECT_AMOUNT = { mono: 1, sepia: 1, invert: 1, mirror: 1, blur: 0.4, vignette: 0.6, grain: 0.5, rain: 0.6, snow: 0.6, fog: 0.5, leak: 0.6, sparkle: 0.6, dust: 0.6, blurBox: 1, pixelBox: 1 }, effectAmount = (type) => EFFECT_AMOUNT[type] ?? 0.5, EFFECTS = [
  ["blur", "Blur", "\u062A\u0645\u0648\u064A\u0647"],
  ["sharpen", "Sharpen", "\u062D\u062F\u0629"],
  ["vignette", "Vignette", "\u062A\u0638\u0644\u064A\u0644 \u0627\u0644\u0623\u0637\u0631\u0627\u0641"],
  ["grain", "Film grain", "\u062D\u0628\u064A\u0628\u0627\u062A \u0627\u0644\u0641\u064A\u0644\u0645"],
  ["glitch", "Glitch", "\u062A\u0634\u0648\u064A\u0634 \u0631\u0642\u0645\u064A"],
  ["rgbSplit", "RGB split", "\u0627\u0646\u0641\u0635\u0627\u0644 \u0627\u0644\u0623\u0644\u0648\u0627\u0646"],
  ["pixelate", "Pixelate", "\u0628\u0643\u0633\u0644\u0629"],
  ["mono", "Black & white", "\u0623\u0628\u064A\u0636 \u0648\u0623\u0633\u0648\u062F"],
  ["sepia", "Sepia", "\u0628\u0646\u064A \u0642\u062F\u064A\u0645"],
  ["invert", "Invert", "\u0639\u0643\u0633 \u0627\u0644\u0623\u0644\u0648\u0627\u0646"],
  ["mirror", "Mirror", "\u0645\u0631\u0622\u0629"],
  ["vhs", "VHS", "\u0634\u0631\u064A\u0637 VHS"],
  ["glow", "Glow", "\u062A\u0648\u0647\u062C"],
  ["posterize", "Posterize", "\u062A\u0628\u0633\u064A\u0637 \u0627\u0644\u0623\u0644\u0648\u0627\u0646"],
  ["scanlines", "Scan lines", "\u062E\u0637\u0648\u0637 \u0627\u0644\u0645\u0633\u062D"],
  ["shake", "Camera shake", "\u0627\u0647\u062A\u0632\u0627\u0632 \u0627\u0644\u0643\u0627\u0645\u064A\u0631\u0627"],
  // weather & light (animated, drawn on the clip's picture)
  ["rain", "Rain", "\u0645\u0637\u0631"],
  ["snow", "Snow", "\u062B\u0644\u062C"],
  ["fog", "Fog", "\u0636\u0628\u0627\u0628"],
  ["leak", "Light leak", "\u062A\u0633\u0631\u0651\u0628 \u0636\u0648\u0626\u064A"],
  ["sparkle", "Sparkles", "\u0628\u0631\u064A\u0642"],
  ["dust", "Old film", "\u0641\u064A\u0644\u0645 \u0642\u062F\u064A\u0645"],
  // erase & blur one part of the picture (a box you place: x, y, w, h)
  ["blurBox", "Blur a part", "\u062A\u0645\u0648\u064A\u0647 \u062C\u0632\u0621"],
  ["pixelBox", "Pixelate a part", "\u0628\u0643\u0633\u0644\u0629 \u062C\u0632\u0621"]
].map(([id, en, ar]) => ({ id, en, ar })), EFFECT_GROUPS = {
  effects: ["blur", "sharpen", "vignette", "grain", "glitch", "rgbSplit", "pixelate", "mono", "sepia", "invert", "mirror", "vhs", "glow", "posterize", "scanlines", "shake"],
  weather: ["rain", "snow", "fog", "leak", "sparkle", "dust"],
  erase: ["blurBox", "pixelBox"]
}, BOX_EFFECTS = /* @__PURE__ */ new Set(["blurBox", "pixelBox"]);
var LOOKS = [
  { id: "none", en: "None", ar: "\u0628\u062F\u0648\u0646", set: {} },
  { id: "warm", en: "Warm", ar: "\u062F\u0627\u0641\u0626", set: { temperature: 0.35, saturation: 0.1 } },
  { id: "cool", en: "Cool", ar: "\u0628\u0627\u0631\u062F", set: { temperature: -0.35, tint: -0.05 } },
  { id: "vivid", en: "Vivid", ar: "\u0632\u0627\u0647\u064D", set: { saturation: 0.4, contrast: 0.15, vibrance: 0.3 } },
  { id: "matte", en: "Matte", ar: "\u0645\u0637\u0641\u064A", set: { contrast: -0.25, shadows: 0.2, saturation: -0.1 } },
  { id: "film", en: "Film", ar: "\u0633\u064A\u0646\u0645\u0627\u0626\u064A", set: { contrast: 0.12, temperature: 0.12, saturation: -0.12, highlights: -0.15 } },
  { id: "teal", en: "Teal & orange", ar: "\u0623\u0632\u0631\u0642 \u0648\u0628\u0631\u062A\u0642\u0627\u0644\u064A", set: { temperature: 0.18, tint: -0.12, contrast: 0.18, saturation: 0.15 } },
  { id: "noir", en: "Noir", ar: "\u0646\u0648\u0627\u0631", set: { saturation: -1, contrast: 0.35 } },
  { id: "golden", en: "Golden hour", ar: "\u0627\u0644\u0633\u0627\u0639\u0629 \u0627\u0644\u0630\u0647\u0628\u064A\u0629", set: { temperature: 0.5, exposure: 0.08, saturation: 0.15 } },
  { id: "fade", en: "Faded", ar: "\u0628\u0627\u0647\u062A", set: { contrast: -0.35, saturation: -0.3, shadows: 0.3 } }
], TEXT_ANIMS = [
  ["none", "None", "\u0628\u062F\u0648\u0646"],
  ["fade", "Fade", "\u062A\u0644\u0627\u0634\u064A"],
  ["pop", "Pop", "\u0638\u0647\u0648\u0631"],
  ["slideUp", "Slide up", "\u0627\u0646\u0632\u0644\u0627\u0642 \u0644\u0644\u0623\u0639\u0644\u0649"],
  ["slideDown", "Slide down", "\u0627\u0646\u0632\u0644\u0627\u0642 \u0644\u0644\u0623\u0633\u0641\u0644"],
  ["slideL", "Slide from the side", "\u0627\u0646\u0632\u0644\u0627\u0642 \u0645\u0646 \u0627\u0644\u062C\u0627\u0646\u0628"],
  ["zoom", "Zoom", "\u062A\u0643\u0628\u064A\u0631"],
  ["typewriter", "Typewriter", "\u0622\u0644\u0629 \u0643\u0627\u062A\u0628\u0629"],
  ["blur", "Blur in", "\u0645\u0646 \u0627\u0644\u0636\u0628\u0627\u0628"],
  ["bounce", "Bounce", "\u0627\u0631\u062A\u062F\u0627\u062F"]
].map(([id, en, ar]) => ({ id, en, ar })), TEXT_TEMPLATES = [
  { id: "title", en: "Bold title", ar: "\u0639\u0646\u0648\u0627\u0646 \u0639\u0631\u064A\u0636", style: { font: "Cairo", weight: 900, size: 0.11 }, animIn: "pop", animOut: "fade" },
  { id: "caption", en: "Caption", ar: "\u062A\u0631\u062C\u0645\u0629", style: { font: "Cairo", weight: 700, size: 0.06, box: { color: "#000000", opacity: 0.55, pad: 0.25, radius: 0.2 } }, animIn: "fade", animOut: "fade" },
  { id: "lower", en: "Lower third", ar: "\u0634\u0631\u064A\u0637 \u0633\u0641\u0644\u064A", style: { font: "Tajawal", weight: 700, size: 0.055, align: "start", box: { color: "#CFE13E", opacity: 1, pad: 0.3, radius: 0.1 }, color: "#0b0c0e" }, animIn: "slideL", animOut: "fade" },
  { id: "neon", en: "Neon", ar: "\u0646\u064A\u0648\u0646", style: { font: "Changa", weight: 800, color: "#7df9ff", shadow: { color: "#00e5ff", blur: 0.03, x: 0, y: 0 } }, animIn: "blur", animOut: "fade" },
  { id: "outline", en: "Outline", ar: "\u0625\u0637\u0627\u0631", style: { font: "Almarai", weight: 800, color: "#ffffff", stroke: { color: "#000000", width: 6e-3 } }, animIn: "zoom", animOut: "fade" },
  { id: "type", en: "Typewriter", ar: "\u0622\u0644\u0629 \u0643\u0627\u062A\u0628\u0629", style: { font: "IBM Plex Sans Arabic", weight: 600, size: 0.06 }, animIn: "typewriter", animOut: "fade" },
  { id: "pop", en: "Yellow pop", ar: "\u0623\u0635\u0641\u0631 \u0628\u0627\u0631\u0632", style: { font: "Lalezar", weight: 400, color: "#ffd400", stroke: { color: "#000000", width: 8e-3 } }, animIn: "bounce", animOut: "pop" },
  { id: "quote", en: "Quote", ar: "\u0627\u0642\u062A\u0628\u0627\u0633", style: { font: "El Messiri", weight: 700, italic: !1, size: 0.07 }, animIn: "slideUp", animOut: "fade" }
];
var F = (list, scripts) => list.split(",").map((n) => ({ name: n.trim(), scripts })), FONT_LIST = [
  ...F("Cairo,Tajawal,Almarai,Changa,El Messiri,Reem Kufi,Lalezar,Rakkas,IBM Plex Sans Arabic,Noto Kufi Arabic,Noto Naskh Arabic,Amiri,Harmattan,Lemonada,Marhey,Readex Pro,Mada,Markazi Text,Scheherazade New,Aref Ruqaa,Katibeh,Mirza,Jomhuria,Kufam,Baloo Bhaijaan 2,Alexandria,Noto Sans Arabic,Blaka,Gulzar,Vibes", ["arabic"]),
  ...F("Inter,Montserrat,Poppins,Anton,Bebas Neue,Playfair Display,Pacifico,Permanent Marker,Archivo Black,DM Serif Display,Space Grotesk,Open Sans,Lato,Raleway,Nunito,Work Sans,Merriweather,Lora,Libre Baskerville,Cinzel,Abril Fatface,Dancing Script,Great Vibes,Satisfy,Caveat,Shadows Into Light,Bangers,Luckiest Guy,Righteous,Fredoka,Press Start 2P,Orbitron,Audiowide,Monoton,Bungee,Black Ops One,Barlow Condensed,Alfa Slab One,Ultra,Yeseva One,Sacramento,Creepster,Special Elite,Lilita One,Chewy", ["latin"]),
  ...F("Roboto,Rubik,Oswald,PT Sans,PT Serif,Russo One,Comfortaa,Lobster,Amatic SC,Montserrat Alternates,Ubuntu,Exo 2,Jura,Neucha,Pangolin", ["latin", "cyrillic"]),
  ...F("Noto Sans JP,Noto Serif JP,M PLUS Rounded 1c,Zen Maru Gothic,Kosugi Maru,Dela Gothic One,Noto Sans KR,Black Han Sans,Do Hyeon,Jua,Noto Sans SC,ZCOOL KuaiLe,Ma Shan Zheng,Noto Sans TC", ["cjk"]),
  ...F("Hind,Mukta,Noto Sans Devanagari,Yatra One,Teko,Rozha One,Baloo 2,Kalam", ["devanagari", "latin"]),
  ...F("Heebo,Assistant,Frank Ruhl Libre,Secular One,Suez One,Varela Round,Karantina", ["hebrew", "latin"]),
  ...F("Kanit,Prompt,Sarabun,Mitr,Chakra Petch,Itim,Pattaya", ["thai", "latin"])
], FONTS = FONT_LIST.map((f) => ({ name: f.name, ar: f.scripts.includes("arabic") }));
var MOTIONS = [
  ["zoomIn", "Slow zoom in", "\u062A\u0642\u0631\u064A\u0628 \u0628\u0637\u064A\u0621"],
  ["zoomOut", "Slow zoom out", "\u0625\u0628\u0639\u0627\u062F \u0628\u0637\u064A\u0621"],
  ["panL", "Pan left", "\u062A\u062D\u0631\u064A\u0643 \u0644\u0644\u064A\u0633\u0627\u0631"],
  ["panR", "Pan right", "\u062A\u062D\u0631\u064A\u0643 \u0644\u0644\u064A\u0645\u064A\u0646"],
  ["panU", "Pan up", "\u062A\u062D\u0631\u064A\u0643 \u0644\u0644\u0623\u0639\u0644\u0649"],
  ["panD", "Pan down", "\u062A\u062D\u0631\u064A\u0643 \u0644\u0644\u0623\u0633\u0641\u0644"],
  ["popIn", "Pop in", "\u0638\u0647\u0648\u0631 \u0628\u0627\u0631\u0632"],
  ["dropIn", "Drop in", "\u0633\u0642\u0648\u0637 \u0644\u0644\u062F\u0627\u062E\u0644"],
  ["spinIn", "Spin in", "\u062F\u0648\u0631\u0627\u0646 \u0644\u0644\u062F\u0627\u062E\u0644"],
  ["shake", "Shake", "\u0627\u0647\u062A\u0632\u0627\u0632"],
  ["pulse", "Pulse", "\u0646\u0628\u0636"],
  ["fadeInOut", "Fade in & out", "\u0638\u0647\u0648\u0631 \u0648\u0627\u062E\u062A\u0641\u0627\u0621"],
  ["drift", "Slow rotation", "\u062F\u0648\u0631\u0627\u0646 \u0628\u0637\u064A\u0621"],
  ["handheld", "Handheld camera", "\u0643\u0627\u0645\u064A\u0631\u0627 \u0645\u062D\u0645\u0648\u0644\u0629"],
  ["none", "No motion", "\u0628\u062F\u0648\u0646 \u062D\u0631\u0643\u0629"],
  // (v331) cinematic camera moves — a drone from the sky, a fly-over, an orbit around the subject, a dolly push-in, a crash zoom, a pull-back reveal
  ["droneDown", "Drone from the sky", "\u062F\u0631\u0648\u0646 \u0645\u0646 \u0627\u0644\u0633\u0645\u0627\u0621"],
  ["droneOver", "Drone fly-over", "\u062A\u062D\u0644\u064A\u0642 \u062F\u0631\u0648\u0646"],
  ["orbit", "Orbit shot", "\u0644\u0642\u0637\u0629 \u062F\u0627\u0626\u0631\u064A\u0629"],
  ["orbitR", "Orbit \xB7 other way", "\u0644\u0642\u0637\u0629 \u062F\u0627\u0626\u0631\u064A\u0629 \u0639\u0643\u0633\u064A\u0629"],
  ["dollyIn", "Dolly push-in", "\u062F\u0641\u0639 \u0633\u064A\u0646\u0645\u0627\u0626\u064A \u0644\u0644\u0623\u0645\u0627\u0645"],
  ["crashZoom", "Crash zoom", "\u0632\u0648\u0645 \u0633\u0631\u064A\u0639"],
  ["reveal", "Pull-back reveal", "\u0643\u0634\u0641 \u0628\u0627\u0644\u0625\u0628\u0639\u0627\u062F"],
  // (v334) a title (or a picture) that crawls across the frame for the whole clip
  ["marqueeL", "Marquee to the left", "\u0634\u0631\u064A\u0637 \u0645\u062A\u062D\u0631\u0643 \u0644\u0644\u064A\u0633\u0627\u0631"],
  ["marqueeR", "Marquee to the right", "\u0634\u0631\u064A\u0637 \u0645\u062A\u062D\u0631\u0643 \u0644\u0644\u064A\u0645\u064A\u0646"]
].map(([id, en, ar]) => ({ id, en, ar }));
function motionKeyframes(id, c) {
  let d = Math.max(0.2, c.dur), s = c.transform.scale || 1, x = c.transform.x || 0, y = c.transform.y || 0, r = c.transform.rotation || 0, o = c.opacity ?? 1, e = Math.min(0.5, d / 3), k = (pts, ease2 = "easeInOut") => pts.map(([t, v]) => ({ t: Math.min(d, Math.max(0, t)), v, ease: ease2 }));
  switch (id) {
    case "zoomIn":
      return { scale: k([[0, s], [d, s * 1.25]], "linear") };
    case "zoomOut":
      return { scale: k([[0, s * 1.25], [d, s]], "linear") };
    case "panL":
      return { scale: k([[0, s * 1.2], [d, s * 1.2]]), x: k([[0, x + 0.08], [d, x - 0.08]], "linear") };
    case "panR":
      return { scale: k([[0, s * 1.2], [d, s * 1.2]]), x: k([[0, x - 0.08], [d, x + 0.08]], "linear") };
    case "panU":
      return { scale: k([[0, s * 1.2], [d, s * 1.2]]), y: k([[0, y + 0.08], [d, y - 0.08]], "linear") };
    case "panD":
      return { scale: k([[0, s * 1.2], [d, s * 1.2]]), y: k([[0, y - 0.08], [d, y + 0.08]], "linear") };
    case "popIn":
      return { scale: k([[0, s * 0.4], [e * 0.6, s * 1.08], [e, s]], "easeOut"), opacity: k([[0, 0], [e * 0.4, o]], "easeOut") };
    case "dropIn":
      return { y: k([[0, y - 0.6], [e, y]], "easeOut"), opacity: k([[0, 0], [e * 0.5, o]], "easeOut") };
    case "spinIn":
      return { rotation: k([[0, r - 180], [e * 1.4, r]], "easeOut"), scale: k([[0, s * 0.3], [e * 1.4, s]], "easeOut") };
    case "shake": {
      let pts = [];
      for (let t = 0, i = 0; t <= Math.min(d, 1.2); t += 0.06, i++) pts.push([t, x + (i % 2 ? 0.012 : -0.012) * (1 - t / 1.3)]);
      return pts.push([Math.min(d, 1.26), x]), { x: k(pts, "linear") };
    }
    case "pulse": {
      let pts = [];
      for (let t = 0, i = 0; t <= d; t += 0.5, i++) pts.push([t, i % 2 ? s * 1.06 : s]);
      return { scale: k(pts) };
    }
    // (v318) an explainer's drift: a slow turn with a gentle push, enlarged so no corner ever shows
    case "drift":
      return { scale: k([[0, s * 1.12], [d, s * 1.18]], "linear"), rotation: k([[0, r - 2.5], [d, r + 2.5]], "linear") };
    // (v318) a hand-held camera: a gentle wander that never stops (enlarged so no edge shows)
    case "handheld": {
      let xs = [], ys = [], rs = [];
      for (let t = 0, i = 0; t <= d + 1e-6; t += 0.35, i++)
        xs.push([t, x + 6e-3 * Math.sin(i * 1.7 + 0.4) + 4e-3 * Math.sin(i * 0.63)]), ys.push([t, y + 5e-3 * Math.sin(i * 1.3 + 2.1) + 3e-3 * Math.sin(i * 0.51)]), rs.push([t, r + 0.35 * Math.sin(i * 0.9 + 1)]);
      return { scale: k([[0, s * 1.06], [d, s * 1.06]]), x: k(xs), y: k(ys), rotation: k(rs) };
    }
    // (v331) cinematic moves. A picture has no depth, so an orbit is made the way a slider shot reads on screen: the frame slides one way
    // while it turns the other and breathes in — the eye takes it as the camera circling the subject. Always enlarged so no edge shows.
    case "droneDown":
      return { scale: k([[0, s * 1.6], [d, s * 1.08]]), y: k([[0, y - 0.06], [d, y]]), rotation: k([[0, r + 7], [d, r]]) };
    case "droneOver":
      return { scale: k([[0, s * 1.22], [d, s * 1.3]], "linear"), y: k([[0, y - 0.07], [d, y + 0.07]], "linear"), rotation: k([[0, r - 1.5], [d, r + 1.5]], "linear") };
    case "orbit":
    case "orbitR": {
      let g = id === "orbit" ? 1 : -1;
      return { scale: k([[0, s * 1.22], [d / 2, s * 1.3], [d, s * 1.24]]), x: k([[0, x + 0.07 * g], [d, x - 0.07 * g]]), rotation: k([[0, r - 5 * g], [d, r + 5 * g]]) };
    }
    case "dollyIn":
      return { scale: k([[0, s * 1.02], [d, s * 1.38]]) };
    case "crashZoom": {
      let z = Math.min(0.35, d / 3);
      return { scale: k([[0, s], [z, s * 1.6], [d, s * 1.66]], "easeOut") };
    }
    case "reveal":
      return { scale: k([[0, s * 1.7], [d, s * 1.02]], "easeOut") };
    case "marqueeL":
    case "marqueeR": {
      let g = id === "marqueeL" ? 1 : -1;
      return { x: k([[0, x + 1.15 * g], [d, x - 1.15 * g]], "linear") };
    }
    case "fadeInOut":
      return { opacity: k([[0, 0], [e, o], [d - e, o], [d, 0]]) };
    default:
      return {};
  }
}
var EFFECTS278 = [
  // distort (the picture bent, mirrored or repeated)
  ["fisheye", "Fisheye", "\u0639\u064A\u0646 \u0627\u0644\u0633\u0645\u0643\u0629", "distort", 0.6],
  ["bulge", "Bulge", "\u0627\u0646\u062A\u0641\u0627\u062E", "distort", 0.6],
  ["pinch", "Pinch", "\u0642\u0631\u0635", "distort", 0.6],
  ["twirl", "Twirl", "\u062F\u0648\u0627\u0645\u0629", "distort", 0.5],
  ["ripple", "Ripple", "\u062A\u0645\u0648\u0651\u062C \u062F\u0627\u0626\u0631\u064A", "distort", 0.5],
  ["wave", "Wave", "\u0645\u0648\u062C\u0629", "distort", 0.5],
  ["kaleido", "Kaleidoscope", "\u0645\u0634\u0643\u0627\u0644", "distort", 1],
  ["mirrorV", "Mirror down", "\u0645\u0631\u0622\u0629 \u0633\u0641\u0644\u064A\u0629", "distort", 1],
  ["quad", "Four copies", "\u0623\u0631\u0628\u0639 \u0646\u0633\u062E", "distort", 1],
  ["split3", "Three strips", "\u062B\u0644\u0627\u062B\u0629 \u0623\u0634\u0631\u0637\u0629", "distort", 1],
  ["zoomPulse", "Zoom pulse", "\u0646\u0628\u0636 \u0627\u0644\u062A\u0642\u0631\u064A\u0628", "distort", 0.6],
  ["heatHaze", "Heat haze", "\u0633\u0631\u0627\u0628 \u062D\u0631\u0627\u0631\u064A", "distort", 0.6],
  ["underwater", "Underwater", "\u062A\u062D\u062A \u0627\u0644\u0645\u0627\u0621", "distort", 0.6],
  ["jitter", "Jitter", "\u0627\u0631\u062A\u062C\u0627\u0641", "distort", 0.5],
  // blur & light
  ["tiltShift", "Tilt-shift", "\u0625\u0645\u0627\u0644\u0629 \u0648\u0625\u0632\u0627\u062D\u0629", "light", 0.7],
  ["zoomBlur", "Zoom blur", "\u0636\u0628\u0627\u0628\u064A\u0629 \u0627\u0644\u062A\u0642\u0631\u064A\u0628", "light", 0.5],
  ["motionBlurH", "Motion blur", "\u0636\u0628\u0627\u0628\u064A\u0629 \u0627\u0644\u062D\u0631\u0643\u0629", "light", 0.5],
  ["spinBlur", "Spin blur", "\u0636\u0628\u0627\u0628\u064A\u0629 \u0627\u0644\u062F\u0648\u0631\u0627\u0646", "light", 0.5],
  ["bloom", "Bloom", "\u0625\u0632\u0647\u0627\u0631 \u0636\u0648\u0626\u064A", "light", 0.6],
  ["halation", "Halation", "\u0647\u0627\u0644\u0629 \u062D\u0645\u0631\u0627\u0621", "light", 0.6],
  ["dreamy", "Dreamy", "\u062D\u0627\u0644\u0645", "light", 0.6],
  ["chromaLens", "Lens fringe", "\u062D\u0648\u0627\u0641 \u0627\u0644\u0639\u062F\u0633\u0629", "light", 0.5],
  ["lensFlare", "Lens flare", "\u0648\u0647\u062C \u0627\u0644\u0639\u062F\u0633\u0629", "light", 0.7],
  ["godRays", "Light rays", "\u0623\u0634\u0639\u0629 \u0627\u0644\u0636\u0648\u0621", "light", 0.6],
  ["strobe", "Strobe", "\u0648\u0645\u064A\u0636 \u0645\u062A\u0642\u0637\u0639", "light", 0.5],
  ["flicker", "Flicker", "\u0627\u0631\u062A\u0639\u0627\u0634 \u0627\u0644\u0636\u0648\u0621", "light", 0.5],
  // stylize (drawn, painted, printed)
  ["emboss", "Emboss", "\u0646\u0642\u0634 \u0628\u0627\u0631\u0632", "stylize", 1],
  ["edges", "Glowing edges", "\u062D\u0648\u0627\u0641 \u0645\u062A\u0648\u0647\u062C\u0629", "stylize", 1],
  ["sketch", "Pencil sketch", "\u0631\u0633\u0645 \u0628\u0627\u0644\u0642\u0644\u0645", "stylize", 1],
  ["cartoon", "Cartoon", "\u0643\u0631\u062A\u0648\u0646", "stylize", 1],
  ["oil", "Oil paint", "\u0631\u0633\u0645 \u0632\u064A\u062A\u064A", "stylize", 1],
  ["halftone", "Halftone", "\u0646\u0642\u0627\u0637 \u0627\u0644\u0637\u0628\u0627\u0639\u0629", "stylize", 1],
  ["crosshatch", "Crosshatch", "\u062A\u0638\u0644\u064A\u0644 \u0645\u062A\u0642\u0627\u0637\u0639", "stylize", 1],
  ["dotMatrix", "LED dots", "\u0646\u0642\u0627\u0637 \u0645\u0636\u064A\u0626\u0629", "stylize", 1],
  ["hexPixel", "Hexagons", "\u0633\u062F\u0627\u0633\u064A\u0627\u062A", "stylize", 0.6],
  ["neonEdges", "Neon edges", "\u062D\u0648\u0627\u0641 \u0646\u064A\u0648\u0646", "stylize", 1],
  ["popArt", "Pop art", "\u0641\u0646 \u0627\u0644\u0628\u0648\u0628", "stylize", 1],
  ["blockGlitch", "Data glitch", "\u062E\u0644\u0644 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A", "stylize", 0.6],
  // colour tricks
  ["duotone", "Duotone purple", "\u0644\u0648\u0646\u0627\u0646 \u0628\u0646\u0641\u0633\u062C\u064A", "colorfx", 1],
  ["duotoneB", "Duotone blue", "\u0644\u0648\u0646\u0627\u0646 \u0623\u0632\u0631\u0642", "colorfx", 1],
  ["thermal", "Thermal", "\u062D\u0631\u0627\u0631\u064A", "colorfx", 1],
  ["nightVision", "Night vision", "\u0631\u0624\u064A\u0629 \u0644\u064A\u0644\u064A\u0629", "colorfx", 1],
  ["infrared", "Infrared", "\u0623\u0634\u0639\u0629 \u062A\u062D\u062A \u0627\u0644\u062D\u0645\u0631\u0627\u0621", "colorfx", 1],
  ["xray", "X-ray", "\u0623\u0634\u0639\u0629 \u0633\u064A\u0646\u064A\u0629", "colorfx", 1],
  ["hueCycle", "Colour cycle", "\u062F\u0648\u0631\u0627\u0646 \u0627\u0644\u0623\u0644\u0648\u0627\u0646", "colorfx", 0.6],
  ["rainbow", "Rainbow", "\u0642\u0648\u0633 \u0642\u0632\u062D", "colorfx", 0.5],
  ["colorPop", "Colour pop (red)", "\u0625\u0628\u0631\u0627\u0632 \u0627\u0644\u0623\u062D\u0645\u0631", "colorfx", 1],
  ["bleach", "Bleach bypass", "\u062A\u0628\u064A\u064A\u0636 \u0633\u064A\u0646\u0645\u0627\u0626\u064A", "colorfx", 0.7],
  // retro
  ["crt", "Old TV", "\u062A\u0644\u0641\u0627\u0632 \u0642\u062F\u064A\u0645", "retro", 1],
  ["filmBurn", "Film burn", "\u0627\u062D\u062A\u0631\u0627\u0642 \u0627\u0644\u0641\u064A\u0644\u0645", "retro", 0.6],
  ["scratches", "Scratches", "\u062E\u062F\u0648\u0634", "retro", 0.6],
  ["grunge", "Grunge", "\u0645\u062A\u0651\u0633\u062E", "retro", 0.6],
  // particles & weather (drawn over the picture, moving)
  ["bokeh", "Bokeh lights", "\u0623\u0636\u0648\u0627\u0621 \u0628\u0648\u0643\u064A\u0647", "particles", 0.6],
  ["fireflies", "Fireflies", "\u064A\u0631\u0627\u0639\u0627\u062A", "particles", 0.6],
  ["confetti", "Confetti", "\u0642\u0635\u0627\u0635\u0627\u062A \u0645\u0644\u0648\u0646\u0629", "particles", 0.6],
  ["hearts", "Hearts", "\u0642\u0644\u0648\u0628", "particles", 0.6],
  ["embers", "Fire sparks", "\u0634\u0631\u0631 \u0627\u0644\u0646\u0627\u0631", "particles", 0.6],
  ["smoke", "Smoke", "\u062F\u062E\u0627\u0646", "particles", 0.5],
  ["lightning", "Lightning", "\u0628\u0631\u0642", "particles", 0.7],
  // frames
  ["letterbox", "Cinema bars", "\u0623\u0634\u0631\u0637\u0629 \u0633\u064A\u0646\u0645\u0627\u0626\u064A\u0629", "frames", 1],
  ["frameWhite", "Photo frame", "\u0625\u0637\u0627\u0631 \u0635\u0648\u0631\u0629", "frames", 1],
  ["roundFrame", "Rounded corners", "\u0632\u0648\u0627\u064A\u0627 \u0645\u0633\u062A\u062F\u064A\u0631\u0629", "frames", 1],
  // v318: newspaper / explainer paper (added at the end — the shader numbers effects by position)
  ["paper", "Paper texture", "\u0645\u0644\u0645\u0633 \u0648\u0631\u0642", "retro", 0.8],
  // a cut-out's paper border and its shadow: the picture filled with one colour (its shape kept)
  ["silWhite", "White silhouette", "\u0638\u0644 \u0623\u0628\u064A\u0636", "stylize", 1],
  ["silBlack", "Black silhouette", "\u0638\u0644 \u0623\u0633\u0648\u062F", "stylize", 1],
  // v325: remove blur (soft focus, a little camera shake, an enlarged small video) — shown beside Sharpen
  ["deblur", "Remove blur", "\u0625\u0632\u0627\u0644\u0629 \u0627\u0644\u0636\u0628\u0627\u0628\u064A\u0629", "effects", 0.6],
  // v332: a picture placed small (a card, a photo in a collage) gets rounded corners and a soft shadow under it — drawn on the
  // clip's own picture, so they follow its move, size and turn (rounded: share of the picture's shorter side; shadow: strength)
  ["roundPic", "Rounded picture", "\u0635\u0648\u0631\u0629 \u0628\u0632\u0648\u0627\u064A\u0627 \u0645\u0633\u062A\u062F\u064A\u0631\u0629", "frames", 0.25],
  ["dropShadow", "Drop shadow", "\u0638\u0644 \u062A\u062D\u062A \u0627\u0644\u0635\u0648\u0631\u0629", "frames", 0.6],
  // v334: what the owner's reference ads use and the editor lacked — a glowing colour border round a card, a soft aurora, an old film
  // gate, a gilded frame, the eye slit, looks that change every few frames, and paint that flows
  ["glowEdge", "Glow border", "\u062D\u062F\u0648\u062F \u0645\u062A\u0648\u0647\u062C\u0629", "frames", 0.7],
  ["aurora", "Aurora glow", "\u0634\u0641\u0642 \u0645\u0644\u0648\u0651\u0646", "particles", 0.6],
  ["filmGate", "Film gate", "\u0625\u0637\u0627\u0631 \u0641\u064A\u0644\u0645 \u0642\u062F\u064A\u0645", "retro", 1],
  ["goldFrame", "Gold frame", "\u0625\u0637\u0627\u0631 \u0630\u0647\u0628\u064A", "frames", 1],
  ["slit", "Eye slit", "\u0634\u0642 \u0627\u0644\u0639\u064A\u0646", "frames", 0.6],
  ["styleCycle", "Style cycle", "\u062A\u0628\u062F\u0651\u0644 \u0627\u0644\u0623\u0633\u0627\u0644\u064A\u0628", "stylize", 1],
  ["paintFlow", "Paint flow", "\u062A\u062F\u0641\u0642 \u0627\u0644\u0623\u0644\u0648\u0627\u0646", "distort", 0.6],
  // v393: a blur in any direction, the picture pushed about by moving noise, and a white flash (its settings: stack393.ts)
  ["dirBlur", "Directional blur", "\u0636\u0628\u0627\u0628\u064A\u0629 \u0628\u0627\u062A\u062C\u0627\u0647", "light", 0.5],
  ["displace", "Displacement", "\u0625\u0632\u0627\u062D\u0629 \u0645\u062A\u0645\u0648\u062C\u0629", "distort", 0.5],
  ["flashFx", "White flash", "\u0648\u0645\u0636\u0629 \u0628\u064A\u0636\u0627\u0621", "light", 0.7]
];
for (let [id, en, ar, g, amt] of EFFECTS278)
  EFFECTS.push({ id, en, ar, group: g }), EFFECT_AMOUNT[id] = amt, (EFFECT_GROUPS[g] = EFFECT_GROUPS[g] || []).push(id);
EFFECT_GROUPS.effects.splice(EFFECT_GROUPS.effects.indexOf("deblur"), 1);
EFFECT_GROUPS.effects.splice(EFFECT_GROUPS.effects.indexOf("sharpen") + 1, 0, "deblur");
var TRANS278 = [
  ["crossZoom", "Cross zoom", "\u062A\u0642\u0631\u064A\u0628 \u0645\u062A\u062F\u0627\u062E\u0644", "zoom"],
  ["whipL", "Whip left", "\u0633\u0648\u0637 \u0644\u0644\u064A\u0633\u0627\u0631", "move"],
  ["whipR", "Whip right", "\u0633\u0648\u0637 \u0644\u0644\u064A\u0645\u064A\u0646", "move"],
  ["whipU", "Whip up", "\u0633\u0648\u0637 \u0644\u0644\u0623\u0639\u0644\u0649", "move"],
  ["whipD", "Whip down", "\u0633\u0648\u0637 \u0644\u0644\u0623\u0633\u0641\u0644", "move"],
  ["dissolve", "Dissolve", "\u062A\u0630\u0648\u064A\u0628", "basic"],
  ["burn", "Burn", "\u0627\u062D\u062A\u0631\u0627\u0642", "light"],
  ["leakT", "Light leak", "\u062A\u0633\u0631\u0651\u0628 \u0636\u0648\u0626\u064A", "light"],
  ["heart", "Heart", "\u0642\u0644\u0628", "shape"],
  ["star", "Star", "\u0646\u062C\u0645\u0629", "shape"],
  ["irisSq", "Square iris", "\u0641\u062A\u062D\u0629 \u0645\u0631\u0628\u0639\u0629", "shape"],
  ["plus", "Cross", "\u0635\u0644\u064A\u0628", "shape"],
  ["splitV", "Doors open", "\u0641\u062A\u062D \u0627\u0644\u0623\u0628\u0648\u0627\u0628", "3d"],
  ["splitH", "Split open", "\u0627\u0646\u0641\u062A\u0627\u062D \u0623\u0641\u0642\u064A", "3d"],
  ["cubeL", "Cube left", "\u0645\u0643\u0639\u0628 \u0644\u0644\u064A\u0633\u0627\u0631", "3d"],
  ["cubeR", "Cube right", "\u0645\u0643\u0639\u0628 \u0644\u0644\u064A\u0645\u064A\u0646", "3d"],
  ["flipH", "Flip", "\u0642\u0644\u0628", "3d"],
  ["flipV", "Flip up", "\u0642\u0644\u0628 \u0644\u0644\u0623\u0639\u0644\u0649", "3d"],
  ["rotateIn", "Rotate in", "\u062F\u0648\u0631\u0627\u0646 \u0644\u0644\u062F\u0627\u062E\u0644", "3d"],
  ["zoomSpin", "Zoom spin", "\u062A\u0642\u0631\u064A\u0628 \u0648\u062F\u0648\u0631\u0627\u0646", "zoom"],
  ["bounceIn", "Bounce in", "\u062F\u062E\u0648\u0644 \u0628\u0627\u0631\u062A\u062F\u0627\u062F", "move"],
  ["swirl", "Swirl", "\u062F\u0648\u0627\u0645\u0629", "stylized"],
  ["rippleT", "Ripple", "\u062A\u0645\u0648\u0651\u062C", "stylized"],
  ["waveT", "Wave wipe", "\u0645\u0633\u062D \u0645\u0648\u062C\u064A", "wipe"],
  ["squares", "Squares", "\u0645\u0631\u0628\u0639\u0627\u062A", "pattern"],
  ["hexT", "Hexagons", "\u0633\u062F\u0627\u0633\u064A\u0627\u062A", "pattern"],
  ["dotsT", "Dots", "\u062F\u0648\u0627\u0626\u0631", "pattern"],
  ["linesT", "Lines", "\u062E\u0637\u0648\u0637", "pattern"],
  ["windL", "Wind", "\u0631\u064A\u062D", "wipe"],
  ["digital", "Digital", "\u0631\u0642\u0645\u064A", "stylized"],
  ["dreamyT", "Dreamy", "\u062D\u0627\u0644\u0645", "light"],
  ["colorFlash", "Colour flash", "\u0648\u0645\u0636\u0629 \u0645\u0644\u0648\u0646\u0629", "light"],
  ["ink", "Ink", "\u062D\u0628\u0631", "stylized"],
  ["spiral", "Spiral", "\u062D\u0644\u0632\u0648\u0646", "shape"],
  ["fan", "Fan", "\u0645\u0631\u0648\u062D\u0629", "wipe"],
  ["zigzag", "Zigzag", "\u0645\u062A\u0639\u0631\u062C", "wipe"],
  ["ellipse", "Ellipse", "\u0628\u064A\u0636\u0627\u0648\u064A", "shape"],
  ["page", "Page", "\u0635\u0641\u062D\u0629", "move"],
  ["stackUp", "Stack up", "\u062A\u0643\u062F\u064A\u0633", "move"],
  ["zoomThrough", "Zoom through", "\u0627\u062E\u062A\u0631\u0627\u0642 \u0628\u0627\u0644\u062A\u0642\u0631\u064A\u0628", "zoom"],
  ["shakeT", "Shake", "\u0627\u0647\u062A\u0632\u0627\u0632", "stylized"],
  ["lumaInv", "Luma reverse", "\u0625\u0636\u0627\u0621\u0629 \u0645\u0639\u0643\u0648\u0633\u0629", "basic"],
  ["softWipeL", "Soft wipe left", "\u0645\u0633\u062D \u0646\u0627\u0639\u0645 \u0644\u0644\u064A\u0633\u0627\u0631", "wipe"],
  ["softWipeR", "Soft wipe right", "\u0645\u0633\u062D \u0646\u0627\u0639\u0645 \u0644\u0644\u064A\u0645\u064A\u0646", "wipe"],
  ["bars", "Falling bars", "\u0623\u0634\u0631\u0637\u0629 \u0645\u062A\u0633\u0627\u0642\u0637\u0629", "pattern"],
  ["blindsV", "Vertical blinds", "\u0633\u062A\u0627\u0626\u0631 \u0639\u0645\u0648\u062F\u064A\u0629", "pattern"],
  ["crossWarp", "Cross warp", "\u0627\u0644\u062A\u0648\u0627\u0621 \u0645\u062A\u062F\u0627\u062E\u0644", "zoom"],
  // v334: the cuts the owner's reference ads use — added at the end (the shader numbers transitions by position)
  ["blurSlideU", "Blur slide up", "\u0627\u0646\u0632\u0644\u0627\u0642 \u0636\u0628\u0627\u0628\u064A \u0644\u0644\u0623\u0639\u0644\u0649", "move"],
  ["blurSlideD", "Blur slide down", "\u0627\u0646\u0632\u0644\u0627\u0642 \u0636\u0628\u0627\u0628\u064A \u0644\u0644\u0623\u0633\u0641\u0644", "move"],
  ["focusPull", "Focus pull", "\u0633\u062D\u0628 \u0627\u0644\u062A\u0631\u0643\u064A\u0632", "basic"],
  ["passBy", "Pass-by", "\u0639\u0628\u0648\u0631 \u0623\u0645\u0627\u0645 \u0627\u0644\u0643\u0627\u0645\u064A\u0631\u0627", "wipe"],
  ["flareBurst", "Light burst", "\u0627\u0646\u0641\u062C\u0627\u0631 \u0636\u0648\u0626\u064A", "light"],
  ["filmFlash", "Film flash", "\u0648\u0645\u0636\u0629 \u0641\u064A\u0644\u0645", "light"],
  ["discFlip", "Coin flip", "\u0642\u0644\u0628 \u0627\u0644\u0639\u0645\u0644\u0629", "3d"],
  ["smokeT", "Smoke", "\u062F\u062E\u0627\u0646", "stylized"],
  ["archUp", "Arch wipe", "\u0645\u0633\u062D \u0628\u0642\u0648\u0633", "shape"],
  ["filmStrip", "Film strip", "\u0634\u0631\u064A\u0637 \u0641\u064A\u0644\u0645", "move"],
  ["punchCut", "Punch-in cut", "\u0642\u0637\u0639 \u0628\u062A\u0642\u0631\u064A\u0628", "zoom"],
  ["styleFlick", "Style flicker", "\u0648\u0645\u064A\u0636 \u0627\u0644\u0623\u0633\u0627\u0644\u064A\u0628", "stylized"],
  ["glowWipe", "Colour glow wipe", "\u0645\u0633\u062D \u0628\u062A\u0648\u0647\u062C \u0645\u0644\u0648\u0651\u0646", "light"]
];
var TRANS_DUR = { blurSlideU: 0.5, blurSlideD: 0.5, focusPull: 0.8, passBy: 0.7, flareBurst: 0.8, filmFlash: 0.36, discFlip: 1.4, smokeT: 1.2, archUp: 0.9, filmStrip: 0.8, punchCut: 0.3, styleFlick: 0.6, glowWipe: 0.9 };
for (let [id, en, ar, group] of TRANS278) TRANSITIONS.push({ id, en, ar, group });
var LK = (id, en, ar, set) => LOOKS.push({ id, en, ar, set });
LK("cinematic", "Cinematic", "\u0633\u064A\u0646\u0645\u0627\u0626\u064A \u062F\u0627\u0643\u0646", { contrast: 0.22, saturation: -0.08, temperature: 0.05, highlights: -0.2, shadows: -0.1 });
LK("bleachL", "Bleach", "\u0645\u0628\u064A\u0651\u0636", { saturation: -0.55, contrast: 0.3, exposure: 0.03 });
LK("kodak", "Warm film", "\u0641\u064A\u0644\u0645 \u062F\u0627\u0641\u0626", { temperature: 0.28, tint: 0.05, contrast: 0.1, saturation: 0.08, shadows: 0.1 });
LK("fuji", "Green film", "\u0641\u064A\u0644\u0645 \u0623\u062E\u0636\u0631", { temperature: -0.08, tint: -0.15, contrast: 0.12, saturation: 0.05 });
LK("polaroid", "Instant photo", "\u0635\u0648\u0631\u0629 \u0641\u0648\u0631\u064A\u0629", { contrast: -0.15, temperature: 0.18, shadows: 0.25, saturation: -0.05, exposure: 0.05 });
LK("vintage", "Vintage", "\u0639\u062A\u064A\u0642", { temperature: 0.35, saturation: -0.35, contrast: -0.1, shadows: 0.2 });
LK("retro70", "Seventies", "\u0627\u0644\u0633\u0628\u0639\u064A\u0646\u0627\u062A", { temperature: 0.45, tint: 0.08, saturation: 0.1, contrast: -0.05 });
LK("moody", "Moody", "\u0645\u0632\u0627\u062C\u064A", { exposure: -0.12, contrast: 0.2, saturation: -0.25, temperature: -0.1 });
LK("dramatic", "Dramatic", "\u062F\u0631\u0627\u0645\u064A", { contrast: 0.4, saturation: -0.15, highlights: -0.25, shadows: -0.2 });
LK("summer", "Summer", "\u0635\u064A\u0641\u064A", { temperature: 0.25, saturation: 0.3, exposure: 0.06, vibrance: 0.3 });
LK("winter", "Winter", "\u0634\u062A\u0648\u064A", { temperature: -0.45, saturation: -0.2, exposure: 0.05 });
LK("autumn", "Autumn", "\u062E\u0631\u064A\u0641\u064A", { temperature: 0.4, tint: 0.06, saturation: 0.15, contrast: 0.08 });
LK("spring", "Spring", "\u0631\u0628\u064A\u0639\u064A", { temperature: 0.05, tint: -0.08, saturation: 0.25, vibrance: 0.3, exposure: 0.05 });
LK("pastel", "Pastel", "\u0628\u0627\u0633\u062A\u064A\u0644", { contrast: -0.3, saturation: -0.2, exposure: 0.12, shadows: 0.3 });
LK("neonL", "Neon night", "\u0644\u064A\u0644 \u0646\u064A\u0648\u0646", { tint: 0.25, temperature: -0.2, saturation: 0.45, contrast: 0.2 });
LK("cyberpunk", "Cyberpunk", "\u0633\u0627\u064A\u0628\u0631\u0628\u0627\u0646\u0643", { tint: 0.35, temperature: -0.3, contrast: 0.25, saturation: 0.3 });
LK("desert", "Desert", "\u0635\u062D\u0631\u0627\u0648\u064A", { temperature: 0.5, saturation: 0.05, contrast: 0.12, highlights: -0.1 });
LK("forest", "Forest", "\u063A\u0627\u0628\u0629", { tint: -0.2, saturation: 0.15, contrast: 0.1, temperature: -0.05 });
LK("ocean", "Ocean", "\u0645\u062D\u064A\u0637", { temperature: -0.35, tint: -0.05, saturation: 0.2, contrast: 0.08 });
LK("sunset", "Sunset", "\u063A\u0631\u0648\u0628", { temperature: 0.55, tint: 0.12, saturation: 0.2, exposure: -0.03 });
LK("bw_high", "Hard black & white", "\u0623\u0628\u064A\u0636 \u0648\u0623\u0633\u0648\u062F \u062D\u0627\u062F", { saturation: -1, contrast: 0.55 });
LK("bw_soft", "Soft black & white", "\u0623\u0628\u064A\u0636 \u0648\u0623\u0633\u0648\u062F \u0646\u0627\u0639\u0645", { saturation: -1, contrast: -0.15, shadows: 0.2 });
LK("sepiaL", "Old brown", "\u0628\u0646\u064A \u0642\u062F\u064A\u0645", { saturation: -0.75, temperature: 0.6, contrast: 0.05 });
LK("chrome", "Chrome", "\u0643\u0631\u0648\u0645", { contrast: 0.25, saturation: 0.2, highlights: 0.1, vibrance: 0.2 });
LK("soft", "Soft", "\u0646\u0627\u0639\u0645", { contrast: -0.2, exposure: 0.06, highlights: -0.15 });
LK("crisp", "Crisp", "\u0648\u0627\u0636\u062D", { contrast: 0.25, vibrance: 0.25, shadows: -0.05 });
LK("night", "Night", "\u0644\u064A\u0644\u064A", { exposure: -0.3, temperature: -0.4, saturation: -0.3, contrast: 0.15 });
LK("candle", "Candlelight", "\u0636\u0648\u0621 \u0627\u0644\u0634\u0645\u0648\u0639", { temperature: 0.7, exposure: -0.1, saturation: 0.1, contrast: 0.1 });
LK("food", "Food", "\u0637\u0639\u0627\u0645", { temperature: 0.15, saturation: 0.25, vibrance: 0.35, contrast: 0.1, exposure: 0.04 });
LK("portrait", "Portrait", "\u0628\u0648\u0631\u062A\u0631\u064A\u0647", { temperature: 0.08, saturation: -0.05, contrast: -0.05, highlights: -0.1, shadows: 0.1 });
for (let [id, en, ar] of [
  ["rotateIn", "Rotate", "\u062F\u0648\u0631\u0627\u0646"],
  ["dropIn", "Drop", "\u0633\u0642\u0648\u0637"],
  ["riseUp", "Rise", "\u0635\u0639\u0648\u062F"],
  ["swing", "Swing", "\u062A\u0623\u0631\u062C\u062D"],
  ["elastic", "Elastic", "\u0645\u0637\u0627\u0637\u064A"],
  ["shrink", "Shrink", "\u062A\u0635\u063A\u064A\u0631"],
  ["glitchIn", "Glitch", "\u062A\u0634\u0648\u064A\u0634"],
  ["wordByWord", "Word by word", "\u0643\u0644\u0645\u0629 \u0643\u0644\u0645\u0629"],
  ["flicker", "Flicker", "\u0648\u0645\u064A\u0636"],
  ["slideR", "Slide from the other side", "\u0627\u0646\u0632\u0644\u0627\u0642 \u0645\u0646 \u0627\u0644\u062C\u0647\u0629 \u0627\u0644\u0623\u062E\u0631\u0649"],
  // v334: letters close in from wide apart (blurred to sharp); each word rises and grows into its place, one after another
  ["trackIn", "Tracking in", "\u062A\u0642\u0627\u0631\u0628 \u0627\u0644\u062D\u0631\u0648\u0641"],
  ["wordRise", "Words rise", "\u0635\u0639\u0648\u062F \u0627\u0644\u0643\u0644\u0645\u0627\u062A"],
  // v359: written by hand — the line appears behind a moving pen, line after line, in the reading direction
  ["handwrite", "Written by hand", "\u0643\u062A\u0627\u0628\u0629 \u0628\u0627\u0644\u064A\u062F"]
]) TEXT_ANIMS.push({ id, en, ar });
var TT = (id, en, ar, style, animIn, animOut) => TEXT_TEMPLATES.push({ id, en, ar, style, animIn, animOut });
TT("headline", "Headline", "\u0639\u0646\u0648\u0627\u0646 \u0631\u0626\u064A\u0633\u064A", { font: "Anton", weight: 400, size: 0.13, color: "#ffffff", shadow: { color: "rgba(0,0,0,0.5)", blur: 0.012, x: 0, y: 5e-3 } }, "slideUp", "fade");
TT("breaking", "Breaking news", "\u062E\u0628\u0631 \u0639\u0627\u062C\u0644", { font: "Cairo", weight: 900, size: 0.06, color: "#ffffff", box: { color: "#d0021b", opacity: 1, pad: 0.35, radius: 0.05 } }, "slideL", "slideL");
TT("subscribe", "Subscribe", "\u0627\u0634\u062A\u0631\u0643", { font: "Cairo", weight: 800, size: 0.06, color: "#ffffff", box: { color: "#ff0033", opacity: 1, pad: 0.4, radius: 0.5 } }, "elastic", "shrink");
TT("price", "Price tag", "\u0633\u0639\u0631", { font: "Archivo Black", weight: 400, size: 0.1, color: "#0f1014", box: { color: "#D9F43B", opacity: 1, pad: 0.3, radius: 0.15 } }, "pop", "fade");
TT("sale", "Sale", "\u062A\u062E\u0641\u064A\u0636\u0627\u062A", { font: "Lilita One", weight: 400, size: 0.14, color: "#ffffff", stroke: { color: "#d0021b", width: 8e-3 }, extrude: { color: "#7a0010", depth: 0.08 } }, "bounce", "pop");
TT("cinemaT", "Movie title", "\u0639\u0646\u0648\u0627\u0646 \u0641\u064A\u0644\u0645", { font: "Cinzel", weight: 700, size: 0.09, color: "#f3efe6", letterSpacing: 0.3, shadow: { color: "rgba(0,0,0,0.6)", blur: 0.02, x: 0, y: 0 } }, "fade", "fade");
TT("credits", "Credits", "\u0634\u0627\u0631\u0629 \u0627\u0644\u062E\u062A\u0627\u0645", { font: "Montserrat", weight: 600, size: 0.04, color: "#ffffff", letterSpacing: 0.2 }, "riseUp", "fade");
TT("handwrite", "Handwriting", "\u062E\u0637 \u064A\u062F\u0648\u064A", { font: "Caveat", weight: 700, size: 0.1, color: "#ffffff" }, "handwrite", "fade");
TT("signature", "Signature", "\u062A\u0648\u0642\u064A\u0639", { font: "Great Vibes", weight: 400, size: 0.11, color: "#ffffff" }, "wordByWord", "fade");
TT("marker", "Marker", "\u0642\u0644\u0645 \u0639\u0631\u064A\u0636", { font: "Permanent Marker", weight: 400, size: 0.09, color: "#ffeb3b", shadow: { color: "#000000", blur: 0, x: 4e-3, y: 4e-3 } }, "dropIn", "fade");
TT("gameOver", "Game", "\u0644\u0639\u0628\u0629", { font: "Press Start 2P", weight: 400, size: 0.05, color: "#7CFF6B", glow: { color: "#2bff6b", blur: 0.02 } }, "glitchIn", "flicker");
TT("horrorT", "Horror", "\u0631\u0639\u0628", { font: "Creepster", weight: 400, size: 0.12, color: "#d8141c", glow: { color: "#4a0000", blur: 0.03 } }, "flicker", "fade");
TT("sciFi", "Sci-fi", "\u062E\u064A\u0627\u0644 \u0639\u0644\u0645\u064A", { font: "Orbitron", weight: 800, size: 0.08, color: "#00f0ff", glow: { color: "#00f0ff", blur: 0.02 }, letterSpacing: 0.15 }, "glitchIn", "fade");
TT("goldT", "Gold award", "\u062C\u0627\u0626\u0632\u0629 \u0630\u0647\u0628\u064A\u0629", { font: "Cinzel", weight: 900, size: 0.1, gradient: ["#fff3b0", "#c8901c"], stroke: { color: "#5a3a08", width: 2e-3 } }, "zoom", "fade");
TT("kidsT", "Kids", "\u0623\u0637\u0641\u0627\u0644", { font: "Chewy", weight: 400, size: 0.11, color: "#ffffff", stroke: { color: "#ff7a1a", width: 6e-3 } }, "elastic", "pop");
TT("arabicCal", "Arabic calligraphy", "\u062E\u0637 \u0639\u0631\u0628\u064A", { font: "Aref Ruqaa", weight: 700, size: 0.12, color: "#f6e7c8", shadow: { color: "rgba(0,0,0,0.6)", blur: 0.012, x: 0, y: 4e-3 } }, "fade", "fade");
TT("kufi", "Kufi bold", "\u0643\u0648\u0641\u064A \u0639\u0631\u064A\u0636", { font: "Reem Kufi", weight: 700, size: 0.11, color: "#D9F43B" }, "slideUp", "fade");
TT("naskh", "Naskh", "\u0646\u0633\u062E", { font: "Amiri", weight: 700, size: 0.09, color: "#ffffff" }, "fade", "fade");
TT("ramadan", "Ramadan", "\u0631\u0645\u0636\u0627\u0646", { font: "El Messiri", weight: 700, size: 0.11, gradient: ["#fff3b0", "#d4a017"], glow: { color: "#ffcf5a", blur: 0.02 } }, "zoom", "fade");
TT("eid", "Eid", "\u0639\u064A\u062F", { font: "Lalezar", weight: 400, size: 0.13, color: "#ffffff", stroke: { color: "#3a5bd9", width: 6e-3 } }, "bounce", "fade");
TT("question", "Question", "\u0633\u0624\u0627\u0644", { font: "Cairo", weight: 800, size: 0.07, color: "#0f1014", box: { color: "#ffffff", opacity: 1, pad: 0.35, radius: 0.35 } }, "pop", "fade");
TT("chat", "Chat bubble", "\u0641\u0642\u0627\u0639\u0629 \u0645\u062D\u0627\u062F\u062B\u0629", { font: "Tajawal", weight: 700, size: 0.055, color: "#ffffff", box: { color: "#1f8cff", opacity: 1, pad: 0.4, radius: 0.6 } }, "slideUp", "fade");
TT("label", "Name label", "\u0627\u0633\u0645 \u0627\u0644\u0645\u062A\u062D\u062F\u062B", { font: "Tajawal", weight: 800, size: 0.05, align: "start", color: "#ffffff", box: { color: "#111111", opacity: 0.85, pad: 0.3, radius: 0.08 } }, "slideL", "slideL");
TT("location", "Location", "\u0627\u0644\u0645\u0648\u0642\u0639", { font: "Montserrat", weight: 700, size: 0.045, color: "#ffffff", letterSpacing: 0.2, box: { color: "#000000", opacity: 0.5, pad: 0.3, radius: 0.1 } }, "fade", "fade");
TT("date", "Date", "\u0627\u0644\u062A\u0627\u0631\u064A\u062E", { font: "Space Grotesk", weight: 700, size: 0.05, color: "#ffffff", letterSpacing: 0.1 }, "typewriter", "fade");
TT("hashtag", "Hashtag", "\u0648\u0633\u0645", { font: "Poppins", weight: 800, size: 0.07, color: "#00F0FF", shadow: { color: "rgba(0,0,0,0.5)", blur: 0.01, x: 0, y: 4e-3 } }, "rotateIn", "fade");
TT("countdown", "Countdown", "\u0639\u062F \u062A\u0646\u0627\u0632\u0644\u064A", { font: "Bebas Neue", weight: 400, size: 0.2, color: "#ffffff", glow: { color: "#ff3d00", blur: 0.02 } }, "shrink", "pop");
TT("comicT", "Comic", "\u0643\u0648\u0645\u064A\u0643\u0633", { font: "Bangers", weight: 400, size: 0.12, color: "#ffd400", stroke: { color: "#000000", width: 6e-3 }, outline2: { color: "#ffffff", width: 4e-3 } }, "elastic", "pop");
TT("retroT", "Retro", "\u0643\u0644\u0627\u0633\u064A\u0643\u064A", { font: "Righteous", weight: 400, size: 0.1, color: "#ff4fa3", extrude: { color: "#5b2a8e", depth: 0.14 } }, "swing", "fade");
TT("minimal", "Minimal", "\u0628\u0633\u064A\u0637", { font: "Inter", weight: 300, size: 0.06, color: "#ffffff", letterSpacing: 0.3 }, "fade", "fade");
TT("quoteBig", "Big quote", "\u0627\u0642\u062A\u0628\u0627\u0633 \u0643\u0628\u064A\u0631", { font: "Playfair Display", weight: 700, size: 0.075, color: "#ffffff", italic: !0 }, "wordByWord", "fade");
TT("tall380", "Tall letters", "\u062D\u0631\u0648\u0641 \u0637\u0648\u064A\u0644\u0629", { font: "Anton", weight: 400, size: 0.3, color: "#7a0610", stretch: 2.1, fitW: 0.86, shadow: null }, "wordRise", "fade");
TT("wall380", "Edge to edge", "\u0645\u0646 \u0627\u0644\u062D\u0627\u0641\u0629 \u0625\u0644\u0649 \u0627\u0644\u062D\u0627\u0641\u0629", { font: "Archivo Black", weight: 400, size: 0.16, color: "#ffc4ea", letterSpacing: -0.07, fitW: 0.97, shadow: null }, "wordRise", "fade");
TT("spread380", "Words apart", "\u0643\u0644\u0645\u0627\u062A \u0645\u062A\u0628\u0627\u0639\u062F\u0629", { font: "Inter", weight: 800, size: 0.034, color: "#f4ff7a", spread: 0.8, shadow: { color: "rgba(0,0,0,0.5)", blur: 8e-3, x: 0, y: 2e-3 } }, "wordRise", "fade");
TT("paint380", "Painted film line", "\u0633\u0637\u0631 \u0641\u064A\u0644\u0645 \u0645\u0631\u0633\u0648\u0645", { font: "Playfair Display", weight: 700, size: 0.05, color: "#ffd83d", shadow: { color: "rgba(0,0,0,0.55)", blur: 6e-3, x: 0, y: 2e-3 } }, "fade", "fade");
TT("tiktok", "Short-video caption", "\u062A\u0639\u0644\u064A\u0642 \u0627\u0644\u0641\u064A\u062F\u064A\u0648 \u0627\u0644\u0642\u0635\u064A\u0631", { font: "Montserrat", weight: 900, size: 0.075, color: "#ffffff", stroke: { color: "#000000", width: 6e-3 } }, "pop", "fade");
var VOICES278 = [
  ["none", "Natural", "\u0637\u0628\u064A\u0639\u064A"],
  ["deep", "Deep", "\u0639\u0645\u064A\u0642"],
  ["chipmunk", "Chipmunk", "\u0633\u0646\u062C\u0627\u0628"],
  ["robot", "Robot", "\u0631\u0648\u0628\u0648\u062A"],
  ["telephone", "Telephone", "\u0647\u0627\u062A\u0641"],
  ["radio", "Radio", "\u0631\u0627\u062F\u064A\u0648"],
  ["echo", "Echo", "\u0635\u062F\u0649"],
  ["hall", "Big hall", "\u0642\u0627\u0639\u0629 \u0643\u0628\u064A\u0631\u0629"],
  ["underwater", "Underwater", "\u062A\u062D\u062A \u0627\u0644\u0645\u0627\u0621"],
  ["monster", "Monster", "\u0648\u062D\u0634"],
  ["alien", "Alien", "\u0641\u0636\u0627\u0626\u064A"],
  ["megaphone", "Megaphone", "\u0645\u0643\u0628\u0651\u0631 \u0635\u0648\u062A"]
].map(([id, en, ar]) => ({ id, en, ar }));

// studio/packages/editor-core/src/stack393.ts
var deg = (def = 0) => ({ k: "angle", en: "Direction", ar: "\u0627\u0644\u0627\u062A\u062C\u0627\u0647", min: -180, max: 180, def, step: 1, unit: "\xB0" }), EFFECT_PARAMS = {
  glow: [{ k: "threshold", en: "Starts at brightness", ar: "\u064A\u0628\u062F\u0623 \u0645\u0646 \u0633\u0637\u0648\u0639", min: 0, max: 0.95, def: 0.55 }],
  grain: [{ k: "seed", en: "Pattern", ar: "\u0627\u0644\u0646\u0645\u0637", min: 0, max: 99, def: 0, step: 1 }, { k: "size", en: "Grain size", ar: "\u062D\u062C\u0645 \u0627\u0644\u062D\u0628\u064A\u0628\u0627\u062A", min: 1, max: 6, def: 1, step: 0.5 }],
  vignette: [{ k: "radius", en: "Clear middle", ar: "\u0627\u0644\u0648\u0633\u0637 \u0627\u0644\u0635\u0627\u0641\u064A", min: 0.05, max: 0.6, def: 0.35 }],
  rgbSplit: [deg()],
  dirBlur: [deg(0)],
  displace: [{ k: "size", en: "Wave size", ar: "\u062D\u062C\u0645 \u0627\u0644\u0645\u0648\u062C\u0629", min: 0, max: 1, def: 0.5 }, { k: "speed", en: "Movement", ar: "\u0627\u0644\u062D\u0631\u0643\u0629", min: 0, max: 2, def: 0.4 }],
  flashFx: [{ k: "rate", en: "Flashes a second (0 = steady)", ar: "\u0648\u0645\u0636\u0627\u062A \u0641\u064A \u0627\u0644\u062B\u0627\u0646\u064A\u0629 (0 = \u062B\u0627\u0628\u062A)", min: 0, max: 3, def: 1, step: 0.5 }]
};
function transWindow(tr, cut) {
  return tr.align === "start" ? [cut, cut + tr.dur] : tr.align === "end" ? [cut - tr.dur, cut] : [cut - tr.dur / 2, cut + tr.dur / 2];
}

// studio/packages/editor-core/src/edited376.ts
var SKIP = /* @__PURE__ */ new Set(["id", "start", "dur", "in", "name", "anchor", "link", "backdrop", "twin", "split", "vers375", "orig359", "trSfx334", "track", "nested", "steadyOf", "was", "asset"]);
function plain(v) {
  if (typeof v == "number") return Math.round(v * 1e4) / 1e4;
  if (Array.isArray(v)) return v.map(plain);
  if (v && typeof v == "object") {
    let o = {};
    for (let k of Object.keys(v).sort()) {
      if (k === "id") continue;
      let x = plain(v[k]);
      !x || typeof x == "object" && !Object.keys(x).length || (o[k] = x);
    }
    return o;
  }
  return v ?? null;
}
function hash(s) {
  let a = 3735928559, b = 1103547991;
  for (let i = 0; i < s.length; i++) {
    let c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761), b = Math.imul(b ^ c, 1597334677);
  }
  return ((a ^ a >>> 15) >>> 0).toString(36) + ((b ^ b >>> 13) >>> 0).toString(36);
}
var memo = /* @__PURE__ */ new WeakMap(), look = (c) => {
  let o = {};
  for (let k of Object.keys(c)) SKIP.has(k) || (o[k] = c[k]);
  return c.type === "media" && c.track?.lock && (o.lock = c.track.lock), hash(JSON.stringify(plain(o)));
}, lookOf = (c) => {
  let h = memo.get(c);
  return h == null && memo.set(c, h = look(c)), h;
}, fileOf = (c) => c.type === "media" ? c.asset : "";
function noteEdits(before, after) {
  if (before === after) return;
  let old = /* @__PURE__ */ new Map();
  for (let t of before.tracks) for (let c of t.clips) old.set(c.id, c);
  for (let t of after.tracks) for (let c of t.clips) {
    let o = c.was ? null : old.get(c.id);
    if (!o || o === c) continue;
    let h = lookOf(o);
    (h !== look(c) || fileOf(o) !== fileOf(c)) && (c.was = { a: fileOf(o), h });
  }
}
var C0 = JSON.stringify(plain(color0()));
function touched(c) {
  let o = c, v = c.vers375?.[0];
  return c.speed !== 1 || c.reverse || c.freeze != null || c.effects.length > 0 || !!c.lut || !!c.afx || !!c.rig?.on || !!c.cmask?.on || !!c.matte || !!c.denoise || !!c.choppy || !!c.fillBg || !!c.steadyOf || !!c.track?.lock || !!c.adjust || c.blend !== "normal" || c.transform.flipH || c.transform.flipV || c.transform.crop.some((x) => x) || Object.values(c.keyframes).some((l) => l && l.length) || !!(o.orig359 && o.orig359 !== c.asset) || !!(v && v.asset !== c.asset) || JSON.stringify(plain(c.color)) !== C0;
}
function isEdited(c) {
  return c.was && (c.was.h !== look(c) || c.was.a !== fileOf(c)) ? !0 : c.type === "media" && touched(c);
}
function keepPlain(c, wasEdited) {
  wasEdited || (c.was = { a: fileOf(c), h: look(c) });
}

// studio/packages/editor-core/src/timeline.ts
var MIN_DUR = 1 / 120, TEPS = 2e-6;
function snapFrame(t, fps) {
  return fps > 0 ? r6(Math.round(t * fps + 1e-9) / fps) : t;
}
var EPS = 1e-4, r6 = (n) => Math.round(n * 1e6) / 1e6, clipEnd = (c) => c.start + c.dur;
function findClip(p, id) {
  for (let t of p.tracks) {
    let i = t.clips.findIndex((c) => c.id === id);
    if (i >= 0) return { track: t, clip: t.clips[i], index: i };
  }
  return null;
}
var trackOf = (p, id) => p.tracks.find((t) => t.id === id) || null;
function sortTrack(t) {
  t.clips.sort((a, b) => a.start - b.start);
}
function duration(p) {
  let d = 0;
  for (let t of p.tracks) for (let c of t.clips) d = Math.max(d, clipEnd(c));
  return r6(d);
}
function srcLimit(p, c) {
  if (c.type !== "media" || c.freeze != null) return 1 / 0;
  let a = p.assets[c.asset];
  return !a || a.kind === "image" || !a.duration ? 1 / 0 : a.duration;
}
function sourceTime(c, local, limit = 1 / 0) {
  if (c.freeze != null) return c.freeze;
  let s = c.reverse ? c.in + (c.dur - local) * c.speed : c.in + local * c.speed;
  return Math.max(0, Math.min(limit === 1 / 0 ? s : limit - 1 / 120, s));
}
function overlaps(t, start, end3, skip = /* @__PURE__ */ new Set()) {
  return t.clips.some((c) => !skip.has(c.id) && start < clipEnd(c) - EPS && end3 > c.start + EPS);
}
function freeSpot(t, start, dur, skip = /* @__PURE__ */ new Set()) {
  if (start = Math.max(0, start), !overlaps(t, start, start + dur, skip)) return start;
  let others = t.clips.filter((c) => !skip.has(c.id)), cands = [0, ...others.map(clipEnd), ...others.map((c) => c.start - dur)].filter((x) => x >= 0 && !overlaps(t, x, x + dur, skip));
  return cands.sort((a, b) => Math.abs(a - start) - Math.abs(b - start)), cands.length ? cands[0] : others.reduce((m, c) => Math.max(m, clipEnd(c)), 0);
}
var kindFits = (k, c, p) => c.type === "text" ? k === "text" || k === "video" : p.assets[c.asset]?.kind === "audio" ? k === "audio" : k === "video" || k === "audio" && !!c.link;
function trackForClip(p, c) {
  let a = c.type === "media" ? p.assets[c.asset] : null, want = c.type === "text" ? "text" : a?.kind === "audio" ? "audio" : "video", t = (want === "video" ? [...p.tracks].reverse() : p.tracks).find((x) => x.kind === want && !x.locked && !overlaps(x, c.start, c.start + c.dur));
  return t || (t = track(want, (want === "audio" ? "A" : want === "text" ? "T" : "V") + (p.tracks.filter((x) => x.kind === want).length + 1)), want === "audio" ? p.tracks.push(t) : p.tracks.unshift(t)), t;
}
function addClip(p, c, trackId, mode = "free") {
  if (p.fps > 0 && !c.offGrid) {
    c.start = snapFrame(c.start, p.fps);
    let d = snapFrame(c.dur, p.fps);
    c.dur = d > 0 ? d : r6(1 / p.fps);
  }
  let t = trackId ? trackOf(p, trackId) : null;
  if ((!t || t.locked || !kindFits(t.kind, c, p)) && (t = trackForClip(p, c)), mode === "insert") {
    let cut = t.clips.find((x) => c.start > x.start + EPS && c.start < clipEnd(x) - EPS);
    cut && split(p, cut.id, c.start);
    for (let x of t.clips) x.start >= c.start - EPS && (x.start = r6(x.start + c.dur));
  } else c.start = freeSpot(t, c.start, c.dur);
  return c.start = p.fps > 0 ? snapFrame(c.start, p.fps) : r6(c.start), t.clips.push(c), sortTrack(t), c;
}
function trim(p, id, edge, t, ripple = !1) {
  let f = findClip(p, id);
  if (!f || f.track.locked) return !1;
  let c = f.clip, lim = srcLimit(p, c), end0 = clipEnd(c), others = f.track.clips.filter((x) => x.id !== id);
  if (edge === "end") {
    let e = Math.max(c.start + MIN_DUR, t);
    if (c.type === "media" && c.freeze == null && (c.reverse ? e = Math.min(e, end0 + c.in / c.speed) : lim !== 1 / 0 && (e = Math.min(e, c.start + (lim - c.in) / c.speed))), !ripple) {
      let nx = others.filter((x) => x.start >= end0 - EPS).sort((a, b) => a.start - b.start)[0];
      nx && (e = Math.min(e, nx.start));
    }
    let d = e - end0;
    if (c.type === "media" && c.reverse && c.freeze == null && (c.in = r6(Math.max(0, c.in - d * c.speed))), c.dur = r6(e - c.start), ripple) for (let x of others) x.start >= end0 - EPS && (x.start = r6(x.start + d));
  } else {
    let s = Math.min(t, end0 - MIN_DUR);
    if (c.type === "media" && c.freeze == null && (c.reverse ? lim !== 1 / 0 && (s = Math.max(s, c.start - (lim - (c.in + c.dur * c.speed)) / c.speed)) : s = Math.max(s, c.start - c.in / c.speed)), !ripple) {
      let pv = others.filter((x) => clipEnd(x) <= c.start + EPS).sort((a, b) => clipEnd(b) - clipEnd(a))[0];
      s = Math.max(s, pv ? clipEnd(pv) : 0);
    }
    s = Math.max(0, s);
    let d = s - c.start;
    if (c.type === "media" && c.freeze == null && (c.reverse || (c.in = r6(Math.max(0, c.in + d * c.speed)))), shiftKfs(c, -d), c.dur = r6(end0 - s), ripple)
      for (let x of others) x.start >= end0 - EPS && (x.start = r6(x.start - d));
    else c.start = r6(s);
  }
  return sortTrack(f.track), !0;
}
function split(p, id, t) {
  let f = findClip(p, id);
  if (!f || f.track.locked) return null;
  let c = f.clip;
  if (t <= c.start + 0.05 || t >= clipEnd(c) - 0.05) return null;
  let left = t - c.start, right = clipEnd(c) - t, ed = isEdited(c), b = JSON.parse(JSON.stringify(c));
  b.id = uid("c"), b.start = r6(t), b.dur = r6(right), c.type === "media" && b.type === "media" && c.freeze == null && (c.reverse ? c.in = r6(c.in + right * c.speed) : b.in = r6(c.in + left * c.speed), b.fadeIn = 0, c.fadeOut = 0), c.keyframes = cutKfs(c.keyframes, 0, left, 0), b.keyframes = cutKfs(b.keyframes, left, left + right, left), c.dur = r6(left), c.type === "media" && (keepPlain(c, ed), keepPlain(b, ed));
  for (let tr of p.transitions) tr.a === c.id && (tr.a = b.id);
  return f.track.clips.splice(f.index + 1, 0, b), b;
}
function splitAt(p, t, only) {
  let out2 = [];
  for (let tr of p.tracks)
    if (!tr.locked) {
      for (let c of [...tr.clips]) if ((!only || !only.size || only.has(c.id)) && t > c.start && t < clipEnd(c)) {
        let b = split(p, c.id, t);
        b && out2.push(b);
      }
    }
  return out2;
}
function deleteClips(p, ids, ripple = !1) {
  let n = 0, set = new Set(ids);
  for (let tr of p.tracks) {
    if (tr.locked) continue;
    let gone = tr.clips.filter((c) => set.has(c.id)).sort((a, b) => b.start - a.start);
    for (let g of gone)
      if (tr.clips.splice(tr.clips.indexOf(g), 1), n++, ripple) for (let c of tr.clips) c.start >= clipEnd(g) - EPS && (c.start = r6(c.start - g.dur));
  }
  return p.transitions = p.transitions.filter((x) => !set.has(x.a) && !set.has(x.b)), n;
}
function slip(p, id, dSrc) {
  let f = findClip(p, id);
  if (!f || f.track.locked || f.clip.type !== "media" || f.clip.freeze != null) return !1;
  let c = f.clip, lim = srcLimit(p, c), max = lim === 1 / 0 ? 1 / 0 : lim - c.dur * c.speed;
  return c.in = r6(Math.max(0, Math.min(max, c.in + dSrc))), !0;
}
function neighbours(p, id) {
  let f = findClip(p, id);
  if (!f) return null;
  sortTrack(f.track);
  let i = f.track.clips.indexOf(f.clip), prev = i > 0 && Math.abs(clipEnd(f.track.clips[i - 1]) - f.clip.start) < 0.011 ? f.track.clips[i - 1] : null, nx = f.track.clips[i + 1], next = nx && Math.abs(nx.start - clipEnd(f.clip)) < 0.011 ? nx : null;
  return { prev, next, track: f.track };
}
function setSpeed(p, id, speed) {
  let f = findClip(p, id);
  if (!f || f.track.locked || f.clip.type !== "media") return !1;
  let c = f.clip, s = Math.max(0.1, Math.min(10, speed));
  if (Math.abs(s - c.speed) < 1e-6) return !0;
  let end0 = clipEnd(c), src = c.dur * c.speed, nd = Math.max(MIN_DUR, src / s), k = nd / c.dur;
  c.speed = s, scaleKfs(c, k, 0), c.dur = r6(nd);
  let d = clipEnd(c) - end0;
  for (let x of f.track.clips) x !== c && x.start >= end0 - EPS && (x.start = r6(x.start + d));
  return !0;
}
function freezeFrame(p, id, t, len = 2) {
  let f = findClip(p, id);
  if (!f || f.track.locked || f.clip.type !== "media") return null;
  let c = f.clip;
  if (t < c.start || t > clipEnd(c)) return null;
  let src = sourceTime(c, t - c.start, srcLimit(p, c)), at = (t > c.start + 0.05 && t < clipEnd(c) - 0.05 ? split(p, id, t) : null) ? t : t >= clipEnd(c) - 0.05 ? clipEnd(c) : c.start;
  for (let x of f.track.clips) x.start >= at - EPS && (x.start = r6(x.start + len));
  let fz = { ...JSON.parse(JSON.stringify(c)), id: uid("c"), start: r6(at), dur: len, freeze: r6(src), fadeIn: 0, fadeOut: 0, keyframes: {}, muted: !0, name: (c.name || "") + " \u2744" };
  return f.track.clips.push(fz), sortTrack(f.track), fz;
}
function detachAudio(p, id) {
  let f = findClip(p, id);
  if (!f || f.clip.type !== "media") return null;
  let c = f.clip, a = p.assets[c.asset];
  if (!a || a.kind !== "video" || a.hasAudio === !1 || c.muted) return null;
  let s = { ...JSON.parse(JSON.stringify(c)), id: uid("c"), link: c.id, transform: { ...c.transform }, effects: [], keyframes: c.keyframes.volume ? { volume: c.keyframes.volume } : {}, name: (c.name || a.name) + " \u266A" }, t = p.tracks.find((x) => x.kind === "audio" && !x.locked && !overlaps(x, s.start, clipEnd(s)));
  return t || (t = track("audio", "A" + (p.tracks.filter((x) => x.kind === "audio").length + 1)), p.tracks.push(t)), t.clips.push(s), sortTrack(t), c.muted = !0, s;
}
function duplicate(p, ids) {
  let out2 = [];
  for (let id of ids) {
    let f = findClip(p, id);
    if (!f) continue;
    let c = JSON.parse(JSON.stringify(f.clip));
    c.id = uid("c"), c.start = clipEnd(f.clip), out2.push(addClip(p, c, f.track.id));
  }
  return out2;
}
function addTransition(p, aId, type, dur = 0.6) {
  let n = neighbours(p, aId);
  if (!n || !n.next) return null;
  let a = findClip(p, aId).clip, b = n.next, d = Math.max(0.1, Math.min(dur, a.dur * 0.9, b.dur * 0.9));
  p.transitions = p.transitions.filter((x) => !(x.a === aId && x.b === b.id));
  let tr = { id: uid("tr"), track: n.track.id, a: aId, b: b.id, type, dur: r6(d) };
  return p.transitions.push(tr), tr;
}
function dropTransitions(p, id) {
  p.transitions = p.transitions.filter((x) => x.a !== id && x.b !== id);
}
function validTransitions(p) {
  p.transitions = p.transitions.filter((tr) => {
    let n = neighbours(p, tr.a);
    return !!n && !!n.next && n.next.id === tr.b;
  });
}
function addMarker(p, t, name = "", color = "#CFE13E") {
  let m = { id: uid("m"), t: r6(Math.max(0, t)), name, color };
  return p.markers.push(m), p.markers.sort((a, b) => a.t - b.t), m;
}
function addTrack(p, kind, at) {
  let t = track(kind, (kind === "audio" ? "A" : kind === "text" ? "T" : "V") + (p.tracks.filter((x) => x.kind === kind).length + 1));
  return at == null ? kind === "audio" ? p.tracks.push(t) : p.tracks.splice(p.tracks.findIndex((x) => x.kind !== "text") >= 0 ? p.tracks.findIndex((x) => x.kind !== "text") : 0, 0, t) : p.tracks.splice(Math.max(0, Math.min(p.tracks.length, at)), 0, t), t;
}
var smooth393 = (k) => k * k * (3 - 2 * k);
function layersAt(p, t, kinds = ["video", "text"]) {
  let out2 = [];
  for (let i = p.tracks.length - 1; i >= 0; i--) {
    let tr = p.tracks[i];
    if (!(tr.hidden || !kinds.includes(tr.kind)))
      for (let c of tr.clips) {
        let trs = p.transitions.filter((x) => x.track === tr.id && (x.a === c.id || x.b === c.id)), shown = t >= c.start - TEPS && t < clipEnd(c) - TEPS, trans;
        for (let x of trs) {
          let b = tr.clips.find((y) => y.id === x.b);
          if (!b) continue;
          let [w0, w1] = transWindow(x, b.start);
          t >= w0 && t < w1 && (shown = !0, trans = { type: x.type, k: x.ease === "smooth" ? smooth393((t - w0) / x.dur) : (t - w0) / x.dur, role: x.a === c.id ? "a" : "b" });
        }
        shown && out2.push({ clip: c, track: tr, local: Math.max(0, t - c.start), trans });
      }
  }
  return out2;
}
function shiftKfs(c, d) {
  if (!d) return;
  let o = {};
  for (let [k, list] of Object.entries(c.keyframes)) {
    let l = list.map((x) => ({ ...x, t: r6(x.t + d) })).filter((x) => x.t >= -EPS);
    l.length && (o[k] = l);
  }
  c.keyframes = o;
}
function scaleKfs(c, k, _o) {
  if (k !== 1)
    for (let list of Object.values(c.keyframes)) for (let x of list || []) x.t = r6(x.t * k);
}
function cutKfs(kfs, a, b, shift) {
  let o = {};
  for (let [k, list] of Object.entries(kfs)) {
    if (!list?.length) continue;
    let inside = list.filter((x) => x.t > a + EPS && x.t < b - EPS), l = [{ t: a, v: valueAt(list, a, list[0].v), ease: list.find((x) => x.t <= a)?.ease || "linear" }, ...inside, { t: b, v: valueAt(list, b, list[0].v) }];
    o[k] = l.map((x) => ({ ...x, t: r6(x.t - shift) }));
  }
  return o;
}

// studio/packages/editor-core/src/anchors.ts
var EPS2 = 1e-4, r62 = (n) => Math.round(n * 1e6) / 1e6, end = (c) => c.start + c.dur;
function spineOf(p) {
  for (let i = p.tracks.length - 1; i >= 0; i--) if (p.tracks[i].kind === "video") return p.tracks[i];
  return null;
}
var linear = (c) => c.type === "media" && c.freeze == null && !c.reverse, anchorAt = (par, t) => r62(linear(par) && par.type === "media" ? par.in + (t - par.start) * par.speed : t - par.start), anchorTime = (par, at) => r62(par.start + (linear(par) && par.type === "media" ? (at - par.in) / par.speed : at)), hostAt = (spine, t) => spine.clips.find((c) => t >= c.start - EPS2 && t < end(c) - EPS2) || null, clash = (t, c) => t.clips.some((x) => x !== c && c.start < end(x) - EPS2 && end(c) > x.start + EPS2);
function follow(before, p) {
  if (p.magnetic === !1) return;
  let sp = spineOf(p);
  if (!sp) return;
  let spine = new Map(sp.clips.map((c) => [c.id, c])), was = /* @__PURE__ */ new Map();
  if (before) for (let t of before.tracks) for (let c of t.clips) was.set(c.id, c.start);
  let moved = [];
  for (let t of p.tracks) {
    if (t === sp) {
      for (let c of t.clips) c.anchor && delete c.anchor;
      continue;
    }
    for (let c of t.clips) {
      let w = was.get(c.id), self = w == null || Math.abs(w - c.start) > EPS2, par = c.anchor ? spine.get(c.anchor.clip) : void 0;
      if (!self && par && c.anchor && !t.locked) {
        let want = Math.max(0, anchorTime(par, c.anchor.at));
        if (Math.abs(want - c.start) > EPS2 && (c.start = r62(want), moved.push([c, t])), c.start >= par.start - EPS2 && c.start < end(par) - EPS2) continue;
      } else if (!self && par && c.anchor) continue;
      let h = hostAt(sp, c.start);
      h ? c.anchor = { clip: h.id, at: anchorAt(h, c.start) } : delete c.anchor;
    }
  }
  for (let [c, t] of moved) {
    if (!clash(t, c)) continue;
    let to = p.tracks.find((x) => x !== t && x !== sp && x.kind === t.kind && !x.locked && !clash(x, c));
    to || (to = track(t.kind, (t.kind === "audio" ? "A" : t.kind === "text" ? "T" : "V") + (p.tracks.filter((x) => x.kind === t.kind).length + 1)), p.tracks.splice(p.tracks.indexOf(t) + (t.kind === "audio" ? 1 : 0), 0, to)), t.clips.splice(t.clips.indexOf(c), 1), to.clips.push(c), to.clips.sort((a, b) => a.start - b.start), p.transitions = p.transitions.filter((x) => x.a !== c.id && x.b !== c.id);
  }
  for (let t of p.tracks) t.clips.sort((a, b) => a.start - b.start);
}

// studio/packages/editor-core/src/behind360.ts
var membersOf = (c) => [c.base, c.plate, c.title, c.fg, c.matte, c.mask].filter(Boolean);
var TIMING = ["start", "dur", "in", "speed", "reverse"];
function linkComps(before, p) {
  let list = p.comps360;
  if (!(!list || !list.length))
    for (let comp of [...list]) {
      let ms = membersOf(comp).map((id) => ({ id, now: findClip(p, id), was: before ? findClip(before, id) : null }));
      if (!ms[0].now) {
        list.splice(list.indexOf(comp), 1);
        continue;
      }
      for (let m of ms) if (!m.now)
        for (let k of ["plate", "matte", "mask"]) comp[k] === m.id && (comp[k] = null);
      let lead = ms.find((m) => m.now && m.was && TIMING.some((k) => m.now.clip[k] !== m.was.clip[k]));
      if (!lead) continue;
      let L = lead.now.clip;
      for (let m of ms) if (m.now && m.id !== lead.id) {
        let c = m.now.clip;
        c.start = L.start, c.dur = L.dur, c.type === "media" && L.type === "media" && (c.id === comp.fg || c.id === comp.matte || c.id === comp.plate) && (c.in = L.in, c.speed = L.speed, c.reverse = L.reverse);
      }
    }
}

// studio/packages/editor-core/src/presets.ts
var ASPECTS = ["9:16", "1:1", "4:5", "16:9", "4:3", "3:2", "21:9"], RESOLUTIONS = { "720p": 720, "1080p": 1080, "4k": 2160 };
function frameSize(aspect, res) {
  let s = RESOLUTIONS[res], [a, b] = aspect.split(":").map(Number), even = (n) => Math.round(n / 2) * 2;
  return a >= b ? { w: even(s * a / b), h: s } : { w: s, h: even(s * b / a) };
}

// studio/packages/editor-core/src/migrate.ts
var num = (v, d, lo = -1 / 0, hi = 1 / 0) => typeof v == "number" && isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d;
function migrate(raw) {
  let base = emptyProject();
  if (!raw || typeof raw != "object") return base;
  let r = raw;
  if (typeof r.schema == "number" && r.schema > 1) throw new Error("This project was made by a newer version of the editor.");
  let p = {
    ...base,
    ...r,
    schema: 1,
    width: num(r.width, 1920, 16, 8192),
    height: num(r.height, 1080, 16, 8192),
    fps: num(r.fps, 30, 1, 120),
    assets: r.assets && typeof r.assets == "object" ? r.assets : {},
    folders: Array.isArray(r.folders) ? r.folders : [],
    transitions: Array.isArray(r.transitions) ? r.transitions : [],
    markers: Array.isArray(r.markers) ? r.markers : [],
    beats: Array.isArray(r.beats) ? r.beats.filter((x) => typeof x == "number") : [],
    ducking: { ...base.ducking, ...r.ducking || {} },
    export: { ...base.export, ...r.export || {} },
    tracks: Array.isArray(r.tracks) ? r.tracks.map(fixTrack) : base.tracks,
    magnetic: r.magnetic !== !1
  };
  p.tracks.length || (p.tracks = base.tracks);
  let ids = new Set(p.tracks.flatMap((t) => t.clips.map((c) => c.id)));
  return p.transitions = p.transitions.filter((x) => ids.has(x.a) && ids.has(x.b)), p;
}
function fixTrack(t) {
  return {
    id: String(t.id),
    kind: ["video", "audio", "text"].includes(t.kind) ? t.kind : "video",
    name: String(t.name || "Track"),
    locked: !!t.locked,
    muted: !!t.muted,
    hidden: !!t.hidden,
    solo: !!t.solo,
    clips: Array.isArray(t.clips) ? t.clips.map(fixClip).filter(Boolean) : []
  };
}
function fixClip(c) {
  if (!c || typeof c != "object" || !c.id) return null;
  let common = { start: num(c.start, 0, 0), dur: num(c.dur, 1, 0.05), opacity: num(c.opacity, 1, 0, 1), keyframes: c.keyframes || {}, transform: { ...transform0(), ...c.transform || {} } };
  return c.type === "text" ? { ...c, ...common, text: String(c.text ?? ""), style: { ...textStyle0(), ...c.style || {} }, animIn: c.animIn || { type: "fade", dur: 0.4 }, animOut: c.animOut || { type: "fade", dur: 0.3 } } : c.type !== "media" || !c.asset ? null : {
    ...c,
    ...common,
    in: num(c.in, 0, 0),
    speed: num(c.speed, 1, 0.1, 10),
    reverse: !!c.reverse,
    blend: c.blend || "normal",
    volume: num(c.volume, 1, 0, 2),
    muted: !!c.muted,
    fadeIn: num(c.fadeIn, 0, 0),
    fadeOut: num(c.fadeOut, 0, 0),
    color: { ...color0(), ...c.color || {}, hsl: { ...color0().hsl, ...c.color && c.color.hsl || {} } },
    effects: Array.isArray(c.effects) ? c.effects : []
  };
}

// studio/packages/editor-core/src/commands.ts
function cutRange(p, from, to) {
  if (to <= from) return !1;
  splitAt(p, from), splitAt(p, to);
  for (let t of p.tracks)
    if (!t.locked) {
      t.clips = t.clips.filter((c) => !(c.start >= from - EPS && clipEnd(c) <= to + EPS));
      for (let c of t.clips) c.start >= to - EPS && (c.start = Math.round((c.start - (to - from)) * 1e6) / 1e6);
    }
  for (let m of p.markers) m.t >= to && (m.t -= to - from);
  return validTransitions(p), !0;
}

// studio/packages/editor-core/src/audio.ts
var ENV_RATE = 100;
function onsetEnvelope(samples, rate, bassOnly = !1) {
  let hop = Math.max(1, Math.round(rate / ENV_RATE)), win = hop * 2, n = Math.max(0, Math.floor((samples.length - win) / hop) + 1), a = Math.exp(-2 * Math.PI * 150 / rate), lp = 0, low = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i++)
    lp = (1 - a) * samples[i] + a * lp, low[i] = lp;
  let full = new Float32Array(n), bass = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    let s = 0, b = 0, i0 = k * hop;
    for (let j = i0; j < i0 + win; j++)
      s += samples[j] * samples[j], b += low[j] * low[j];
    full[k] = Math.log(1e-9 + s / win), bass[k] = Math.log(1e-9 + b / win);
  }
  let env = new Float32Array(n);
  for (let k = 1; k < n; k++) env[k] = (bassOnly ? 0 : Math.max(0, full[k] - full[k - 1])) + 1.5 * Math.max(0, bass[k] - bass[k - 1]);
  let out2 = new Float32Array(n), W = ENV_RATE / 2, acc = 0, pre = new Float32Array(n + 1);
  for (let k = 0; k < n; k++) pre[k + 1] = pre[k] + env[k];
  for (let k = 0; k < n; k++) {
    let lo = Math.max(0, k - W), hi = Math.min(n, k + W);
    acc = (pre[hi] - pre[lo]) / (hi - lo), out2[k] = Math.max(0, env[k] - acc);
  }
  let sm = new Float32Array(n);
  for (let k = 0; k < n; k++) sm[k] = (out2[Math.max(0, k - 1)] + 2 * out2[k] + out2[Math.min(n - 1, k + 1)]) / 4;
  let sd = 0;
  for (let k = 0; k < n; k++) sd += sm[k] * sm[k];
  sd = Math.sqrt(sd / Math.max(1, n)) || 1;
  for (let k = 0; k < n; k++) sm[k] /= sd;
  return sm;
}
function tempoOf(env, envRate = ENV_RATE) {
  let n = env.length;
  if (n < envRate * 2) return 120;
  let lagLo = Math.floor(60 * envRate / 200), lagHi = Math.min(n - 1, Math.ceil(60 * envRate / 60)), acN = Math.min(n - 1, lagHi * 4 + 2), ac = new Float32Array(acN + 2);
  for (let L = 1; L <= acN; L++) {
    let s = 0;
    for (let i = L; i < n; i++) s += env[i] * env[i - L];
    ac[L] = s / (n - L);
  }
  let at = (x) => {
    let i = Math.floor(x), f = x - i;
    return i + 1 < ac.length ? ac[i] * (1 - f) + ac[i + 1] * f : 0;
  }, best = 0, bestL = 60 * envRate / 120;
  for (let L = lagLo; L <= lagHi; L++) {
    let s = 0;
    for (let m = 1; m <= 4 && L * m <= acN; m++) s += at(L * m) / m;
    let bpm = 60 * envRate / L, w = Math.exp(-0.5 * Math.pow(Math.log2(bpm / 120) / 0.9, 2));
    s * w > best && (best = s * w, bestL = L);
  }
  let y0 = at(bestL - 1), y1 = at(bestL), y2 = at(bestL + 1), den = y0 - 2 * y1 + y2, Lf = den < 0 ? bestL + Math.max(-0.5, Math.min(0.5, 0.5 * (y0 - y2) / den)) : bestL;
  return Math.round(60 * envRate / Lf * 100) / 100;
}
function beatTrack(samples, rate, opts = {}) {
  let one2 = track1(samples, rate, opts);
  if (opts.bpm || !one2.bpm) return one2;
  let cuts = tempoChanges(samples, rate);
  if (!cuts.length) return one2;
  let out2 = { bpm: 0, beats: [], strength: [], tempos: [] }, long = 0;
  for (let i = 0; i <= cuts.length; i++) {
    let a = i ? cuts[i - 1].at : 0, b = i < cuts.length ? cuts[i].at : samples.length / rate, bpm = i ? cuts[i - 1].bpm : cuts[0].from, r = track1(samples.subarray(Math.round(a * rate), Math.round(b * rate)), rate, { ...opts, bpm });
    out2.tempos.push({ at: Math.round(a * 1e3) / 1e3, bpm: r.bpm }), r.beats.forEach((x, k) => {
      let v = Math.round((x + a) * 1e3) / 1e3, last = out2.beats[out2.beats.length - 1];
      last != null && v - last < 30 / Math.max(bpm, r.bpm || bpm) || (out2.beats.push(v), out2.strength.push(r.strength[k]));
    }), b - a > long && (long = b - a, out2.bpm = r.bpm);
  }
  return out2;
}
function tempoChanges(x, rate) {
  let secs = x.length / rate, W = 8, H = 2;
  if (secs < 14) return [];
  let w = [], base = tempoOf(onsetEnvelope(x, rate, !0));
  for (let t = 0; t + W <= secs + 0.5; t += H) {
    let s = x.subarray(Math.round(t * rate), Math.round((t + W) * rate)), e = onsetEnvelope(s, rate, !0), m = 0;
    for (let i = 0; i < e.length; i++) m = Math.max(m, e[i]);
    if (m < 1e-3) continue;
    let bpm = tempoOf(e), prev = w.length ? w[w.length - 1].bpm : base;
    for (let k of [0.5, 2]) Math.abs(bpm * k - prev) / prev < 0.04 && (bpm *= k);
    w.push({ t: t + W / 2, bpm });
  }
  let med = (a) => a.map((q) => q.bpm).sort((p, q) => p - q)[Math.floor(a.length / 2)], runs = [];
  for (let i = 0; i < w.length; ) {
    let j = i + 1;
    for (; j < w.length && Math.abs(w[j].bpm - med(w.slice(i, j))) / w[j].bpm < 0.04; ) j++;
    if (j - i >= 2) {
      let bpm = med(w.slice(i, j)), last = runs[runs.length - 1];
      last && Math.abs(last.bpm - bpm) / bpm < 0.04 ? last.to = w[j - 1].t : runs.push({ from: w[i].t, to: w[j - 1].t, bpm });
    }
    i = j;
  }
  if (runs.length < 2 || runs.length > 8) return [];
  let env = onsetEnvelope(x, rate, !0), out2 = [], at = (t) => {
    let k = Math.round(t * rate / Math.max(1, Math.round(rate / ENV_RATE))) - 1, m = 0;
    for (let j = Math.max(0, k - 3); j <= Math.min(env.length - 1, k + 3); j++) m = Math.max(m, env[j]);
    return Math.min(m, 3);
  };
  for (let i = 1; i < runs.length; i++) {
    let A2 = runs[i - 1], B = runs[i], a0 = Math.max(0, A2.to - W / 2), b1 = Math.min(secs, B.from + W / 2), off = Math.max(0, A2.from - W / 2), far = Math.min(secs, B.to + W / 2), la = track1(x.subarray(Math.round(off * rate), Math.round(A2.to * rate)), rate, { bpm: A2.bpm }).beats.map((v) => v + off), rb = track1(x.subarray(Math.round(B.from * rate), Math.round(far * rate)), rate, { bpm: B.bpm }).beats.map((v) => v + B.from);
    if (!la.length || !rb.length) continue;
    let line = (q, d, end3) => {
      let m = q.length < 7 ? q : end3 ? q.slice(-18, -2) : q.slice(2, 18), n = m.length, mi = (n - 1) / 2, mt = m.reduce((s, v) => s + v, 0) / n, a = 0, b = 0;
      m.forEach((v, k) => {
        a += (k - mi) * (v - mt), b += (k - mi) ** 2;
      });
      let p = b ? a / b : d, P = Math.abs(p - d) / d < 0.04 ? p : d;
      return { p: P, t: mt + mi % 1 * P };
    }, la0 = line(la, 60 / A2.bpm, !0), rb0 = line(rb, 60 / B.bpm, !1), pa = la0.p, pb = rb0.p, best = -1 / 0, cut = 0, hits = [...la, ...rb].map(at).sort((p, q) => p - q), need = (hits[Math.floor(hits.length / 2)] || 1) * 0.68, L = [], R = [];
    for (let t = la0.t; t < b1; t += pa) t >= a0 && L.push(t);
    for (let t = rb0.t; t > a0; t -= pb) t <= b1 && R.unshift(t);
    for (let c of R) {
      let s = 0, n = 0;
      for (let t of L) t < c - 0.05 && (s += at(t), n++);
      for (let t of R) t >= c && (s += at(t), n++);
      let v = s - n * need;
      v > best + 1e-6 && (best = v, cut = c);
    }
    out2.push({ at: Math.max(0, cut - 0.06), from: A2.bpm, bpm: B.bpm });
  }
  return out2.filter((c, i) => c.at > (i ? out2[i - 1].at : 0) + 3 && secs - c.at > 3);
}
function track1(samples, rate, opts = {}) {
  let ms = 0;
  for (let i = 0; i < samples.length; i += 7) ms += samples[i] * samples[i];
  if (ms /= Math.max(1, samples.length / 7), Math.sqrt(ms) < 1e-4) return { bpm: 0, beats: [], strength: [] };
  let env = onsetEnvelope(samples, rate), n = env.length;
  if (n < ENV_RATE) return { bpm: 0, beats: [], strength: [] };
  let tb = tempoOf(onsetEnvelope(samples, rate, !0)), tf = tempoOf(env), bpm = opts.bpm || (Math.abs(tb - tf) / tf < 0.04 || Math.abs(tb * 2 - tf) / tf < 0.04 || Math.abs(tb / 2 - tf) / tf < 0.04 ? tb : tf), P = 60 * ENV_RATE / bpm, tight = opts.tight ?? 100, score = new Float64Array(n), from = new Int32Array(n).fill(-1), lo = Math.round(P / 2), hi = Math.round(P * 2);
  for (let t = 0; t < n; t++) {
    let bestS = 0, bestJ = -1;
    for (let d = lo; d <= hi && d <= t; d++) {
      let j = t - d, pen = -tight * Math.pow(Math.log(d / P), 2), s = score[j] + pen;
      (bestJ < 0 || s > bestS) && (bestS = s, bestJ = j);
    }
    score[t] = env[t] + (bestJ >= 0 && bestS > 0 ? bestS : 0), from[t] = bestJ >= 0 && bestS > 0 ? bestJ : -1;
  }
  let end3 = n - 1, top = -1 / 0;
  for (let t = Math.max(0, n - Math.ceil(P)); t < n; t++) score[t] > top && (top = score[t], end3 = t);
  let idx = [];
  for (let t = end3; t >= 0 && (idx.push(t), !(from[t] < 0)); t = from[t])
    ;
  idx.reverse();
  let pos = idx.map((k) => {
    let y0 = env[Math.max(0, k - 1)], y1 = env[k], y2 = env[Math.min(n - 1, k + 1)], d = y0 - 2 * y1 + y2;
    return d < 0 ? k + Math.max(-0.5, Math.min(0.5, 0.5 * (y0 - y2) / d)) : k;
  });
  pos = pos.map((_, i) => {
    let a = Math.max(0, i - 4), b = Math.min(pos.length - 1, i + 4), sx = 0, sy = 0, sxx = 0, sxy = 0, m = 0;
    for (let j = a; j <= b; j++)
      sx += j, sy += pos[j], sxx += j * j, sxy += j * pos[j], m++;
    let den = m * sxx - sx * sx;
    if (m < 3 || !den) return pos[i];
    let k = (m * sxy - sx * sy) / den, c = (sy - k * sx) / m;
    return k * i + c;
  });
  let step = pos.length > 1 ? (pos[pos.length - 1] - pos[0]) / (pos.length - 1) : P;
  for (; pos.length && pos[0] - step >= 0; ) pos.unshift(pos[0] - step);
  for (; pos.length && pos[pos.length - 1] + step <= n - 1; ) pos.push(pos[pos.length - 1] + step);
  let hop = Math.max(1, Math.round(rate / ENV_RATE)), sec = hop / rate, beats = pos.map((k) => Math.round((k * sec + sec) * 1e3) / 1e3), strength = pos.map((x) => {
    let k = Math.round(x), m = 0;
    for (let j = Math.max(0, k - 2); j <= Math.min(n - 1, k + 2); j++) m = Math.max(m, env[j]);
    return Math.round(m * 1e3) / 1e3;
  });
  return { bpm: Math.round(60 / (step * sec) * 10) / 10, beats, strength };
}

// studio/packages/editor-core/src/nooi.ts
var ASPECT = [[16 / 9, "16:9"], [9 / 16, "9:16"], [1, "1:1"], [4 / 5, "4:5"], [4 / 3, "4:3"], [21 / 9, "21:9"]];

// studio/packages/editor-core/src/animate.ts
var CURVES = { ease: [0.25, 0.1, 0.25, 1], in: [0.42, 0, 1, 1], out: [0, 0, 0.58, 1], io: [0.42, 0, 0.58, 1], b: [0.215, 0.61, 0.355, 1], zi: [0.55, 0.055, 0.675, 0.19], zo: [0.175, 0.885, 0.32, 1] }, A = (id, en, ar, dur, pivot, frames, curve, loop, out2) => ({ id, en, ar, dur, pivot, frames, curve, loop, out: out2 }), O = (id, en, ar, dur, frames, curve) => A(id, en, ar, dur, "c", frames, curve, !1, !0), ANIMATE = [
  A("backInUp", "Back in up", "\u0639\u0648\u062F\u0629 \u0635\u0627\u0639\u062F\u0629", 1, "c", [[0, { Y: 1.2, s: 0.7 }, 0.7], [0.8, { s: 0.7 }, 0.7], [1, {}, 1]]),
  A("backInDown", "Back in down", "\u0639\u0648\u062F\u0629 \u0646\u0627\u0632\u0644\u0629", 1, "c", [[0, { Y: -1.2, s: 0.7 }, 0.7], [0.8, { s: 0.7 }, 0.7], [1, {}, 1]]),
  A("bounceIn", "Bounce in", "\u0638\u0647\u0648\u0631 \u0628\u0642\u0641\u0632\u0629", 0.75, "c", [[0, { s: 0.3 }, 0, "b"], [0.2, { s: 1.1 }, null, "b"], [0.4, { s: 0.9 }, null, "b"], [0.6, { s: 1.03 }, 1, "b"], [0.8, { s: 0.97 }, null, "b"], [1, {}, 1]]),
  A("bounceInUp", "Bounce in up", "\u0642\u0641\u0632\u0629 \u0635\u0627\u0639\u062F\u0629", 1, "c", [[0, { Y: 1.2, sy: 5 }, 0, "b"], [0.6, { y: -0.2, sy: 0.9 }, 1, "b"], [0.75, { y: 0.1, sy: 0.95 }, null, "b"], [0.9, { y: -0.05, sy: 0.985 }, null, "b"], [1, {}, null]]),
  A("fadeInUp", "Fade in up", "\u0638\u0647\u0648\u0631 \u0635\u0627\u0639\u062F", 1, "c", [[0, { y: 1 }, 0], [1, {}, 1]]),
  A("fadeInDown", "Fade in down", "\u0638\u0647\u0648\u0631 \u0646\u0627\u0632\u0644", 1, "c", [[0, { y: -1 }, 0], [1, {}, 1]]),
  A("flipInX", "Flip in", "\u0627\u0646\u0642\u0644\u0627\u0628", 1, "c", [[0, { rx: 90 }, 0, "in"], [0.4, { rx: -20 }, null, "in"], [0.6, { rx: 10 }, 1], [0.8, { rx: -5 }, null], [1, {}, null]]),
  A("jackInTheBox", "Jack in the box", "\u0639\u0644\u0628\u0629 \u0627\u0644\u0645\u0641\u0627\u062C\u0623\u0629", 1, "b", [[0, { s: 0.1, r: 30 }, 0], [0.5, { r: -10 }, null], [0.7, { r: 3 }, null], [1, {}, 1]]),
  A("lightSpeedIn", "Light speed", "\u0633\u0631\u0639\u0629 \u0627\u0644\u0636\u0648\u0621", 1, "c", [[0, { x: 1, k: -30 }, 0], [0.6, { k: 20 }, 1], [0.8, { k: -5 }, null], [1, {}, null]], "out"),
  A("rollIn", "Roll in", "\u062A\u062F\u062D\u0631\u062C", 1, "c", [[0, { x: -1, r: -120 }, 0], [1, {}, 1]]),
  A("zoomIn", "Zoom in", "\u062A\u0643\u0628\u064A\u0631", 1, "c", [[0, { s: 0.3 }, 0], [0.5, null, 1], [1, {}, null]]),
  A("zoomInUp", "Zoom in up", "\u062A\u0643\u0628\u064A\u0631 \u0635\u0627\u0639\u062F", 1, "c", [[0, { s: 0.1, Y: 0.15 }, 0, "zi"], [0.6, { s: 0.475, y: -0.6 }, 1, "zo"], [1, {}, null]]),
  A("slideInUp", "Slide in up", "\u0627\u0646\u0632\u0644\u0627\u0642 \u0644\u0644\u0623\u0639\u0644\u0649", 1, "c", [[0, { y: 1 }, null], [1, {}, null]]),
  A("rotateIn", "Rotate in", "\u062F\u0648\u0631\u0627\u0646", 1, "c", [[0, { r: -200 }, 0], [1, {}, 1]]),
  A("pulse", "Pulse", "\u0646\u0628\u0636", 1, "c", [[0, {}, null], [0.5, { s: 1.05 }, null], [1, {}, null]], "io", !0),
  A("heartBeat", "Heart beat", "\u062F\u0642\u0627\u062A \u0642\u0644\u0628", 1.3, "c", [[0, {}, null], [0.14, { s: 1.3 }, null], [0.28, {}, null], [0.42, { s: 1.3 }, null], [0.7, {}, null], [1, {}, null]], "io", !0),
  A("rubberBand", "Rubber band", "\u0645\u0637\u0627\u0637", 1, "c", [[0, {}], [0.3, { sx: 1.25, sy: 0.75 }], [0.4, { sx: 0.75, sy: 1.25 }], [0.5, { sx: 1.15, sy: 0.85 }], [0.65, { sx: 0.95, sy: 1.05 }], [0.75, { sx: 1.05, sy: 0.95 }], [1, {}]], "ease", !0),
  A("tada", "Tada", "\u062A\u0627\u062F\u0627", 1, "c", [[0, {}], [0.1, { s: 0.9, r: -3 }], [0.2, { s: 0.9, r: -3 }], [0.3, { s: 1.1, r: 3 }], [0.4, { s: 1.1, r: -3 }], [0.5, { s: 1.1, r: 3 }], [0.6, { s: 1.1, r: -3 }], [0.7, { s: 1.1, r: 3 }], [0.8, { s: 1.1, r: -3 }], [0.9, { s: 1.1, r: 3 }], [1, {}]], "ease", !0),
  A("headShake", "Head shake", "\u0647\u0632\u0629 \u0631\u0623\u0633", 1, "c", [[0, {}], [0.065, { x: -0.04, ry: -9 }], [0.185, { x: 0.033, ry: 7 }], [0.315, { x: -0.02, ry: -5 }], [0.435, { x: 0.013, ry: 3 }], [0.5, {}], [1, {}]], "io", !0),
  A("swing", "Swing", "\u062A\u0623\u0631\u062C\u062D", 1, "t", [[0, {}], [0.2, { r: 15 }], [0.4, { r: -10 }], [0.6, { r: 5 }], [0.8, { r: -5 }], [1, {}]], "ease", !0),
  // v226: more entrances (X in the picture's width)
  A("backInLeft", "Back in left", "\u0639\u0648\u062F\u0629 \u0645\u0646 \u0627\u0644\u064A\u0633\u0627\u0631", 1, "c", [[0, { X: -1.2, s: 0.7 }, 0.7], [0.8, { s: 0.7 }, 0.7], [1, {}, 1]]),
  A("backInRight", "Back in right", "\u0639\u0648\u062F\u0629 \u0645\u0646 \u0627\u0644\u064A\u0645\u064A\u0646", 1, "c", [[0, { X: 1.2, s: 0.7 }, 0.7], [0.8, { s: 0.7 }, 0.7], [1, {}, 1]]),
  A("bounceInDown", "Bounce in down", "\u0642\u0641\u0632\u0629 \u0646\u0627\u0632\u0644\u0629", 1, "c", [[0, { Y: -1.2, sy: 3 }, 0, "b"], [0.6, { y: 0.25, sy: 0.9 }, 1, "b"], [0.75, { y: -0.1, sy: 0.95 }, null, "b"], [0.9, { y: 0.05, sy: 0.985 }, null, "b"], [1, {}, null]]),
  A("bounceInLeft", "Bounce in left", "\u0642\u0641\u0632\u0629 \u0645\u0646 \u0627\u0644\u064A\u0633\u0627\u0631", 1, "c", [[0, { X: -1.2, sx: 3 }, 0, "b"], [0.6, { x: 0.25, sx: 1 }, 1, "b"], [0.75, { x: -0.1, sx: 0.98 }, null, "b"], [0.9, { x: 0.05, sx: 0.995 }, null, "b"], [1, {}, null]]),
  A("bounceInRight", "Bounce in right", "\u0642\u0641\u0632\u0629 \u0645\u0646 \u0627\u0644\u064A\u0645\u064A\u0646", 1, "c", [[0, { X: 1.2, sx: 3 }, 0, "b"], [0.6, { x: -0.25, sx: 1 }, 1, "b"], [0.75, { x: 0.1, sx: 0.98 }, null, "b"], [0.9, { x: -0.05, sx: 0.995 }, null, "b"], [1, {}, null]]),
  A("fadeIn", "Fade in", "\u0638\u0647\u0648\u0631 \u062A\u062F\u0631\u064A\u062C\u064A", 0.8, "c", [[0, {}, 0], [1, {}, 1]]),
  A("fadeInLeft", "Fade in left", "\u0638\u0647\u0648\u0631 \u0645\u0646 \u0627\u0644\u064A\u0633\u0627\u0631", 1, "c", [[0, { x: -1 }, 0], [1, {}, 1]]),
  A("fadeInRight", "Fade in right", "\u0638\u0647\u0648\u0631 \u0645\u0646 \u0627\u0644\u064A\u0645\u064A\u0646", 1, "c", [[0, { x: 1 }, 0], [1, {}, 1]]),
  A("fadeInUpBig", "Rise from below", "\u0635\u0639\u0648\u062F \u0645\u0646 \u0627\u0644\u0623\u0633\u0641\u0644", 1, "c", [[0, { Y: 1.2 }, 0], [1, {}, 1]]),
  A("fadeInDownBig", "Drop from above", "\u0646\u0632\u0648\u0644 \u0645\u0646 \u0627\u0644\u0623\u0639\u0644\u0649", 1, "c", [[0, { Y: -1.2 }, 0], [1, {}, 1]]),
  A("flipInY", "Flip in sideways", "\u0627\u0646\u0642\u0644\u0627\u0628 \u062C\u0627\u0646\u0628\u064A", 1, "c", [[0, { ry: 90 }, 0, "in"], [0.4, { ry: -20 }, null, "in"], [0.6, { ry: 10 }, 1], [0.8, { ry: -5 }, null], [1, {}, null]]),
  A("lightSpeedInLeft", "Light speed left", "\u0633\u0631\u0639\u0629 \u0627\u0644\u0636\u0648\u0621 \u0645\u0646 \u0627\u0644\u064A\u0633\u0627\u0631", 1, "c", [[0, { x: -1, k: 30 }, 0], [0.6, { k: -20 }, 1], [0.8, { k: 5 }, null], [1, {}, null]], "out"),
  A("rotateInDownLeft", "Turn in", "\u062F\u0648\u0631\u0627\u0646 \u062E\u0641\u064A\u0641", 1, "c", [[0, { r: -45 }, 0], [1, {}, 1]]),
  A("rotateInUpRight", "Turn in up", "\u062F\u0648\u0631\u0627\u0646 \u0635\u0627\u0639\u062F", 1, "c", [[0, { r: -90 }, 0], [1, {}, 1]]),
  A("zoomInDown", "Zoom in down", "\u062A\u0643\u0628\u064A\u0631 \u0646\u0627\u0632\u0644", 1, "c", [[0, { s: 0.1, Y: -0.6 }, 0, "zi"], [0.6, { s: 0.475, y: 0.6 }, 1, "zo"], [1, {}, null]]),
  A("zoomInLeft", "Zoom in left", "\u062A\u0643\u0628\u064A\u0631 \u0645\u0646 \u0627\u0644\u064A\u0633\u0627\u0631", 1, "c", [[0, { s: 0.1, X: -0.6 }, 0, "zi"], [0.6, { s: 0.475, x: 0.1 }, 1, "zo"], [1, {}, null]]),
  A("zoomInRight", "Zoom in right", "\u062A\u0643\u0628\u064A\u0631 \u0645\u0646 \u0627\u0644\u064A\u0645\u064A\u0646", 1, "c", [[0, { s: 0.1, X: 0.6 }, 0, "zi"], [0.6, { s: 0.475, x: -0.1 }, 1, "zo"], [1, {}, null]]),
  A("slideInLeft", "Slide in left", "\u0627\u0646\u0632\u0644\u0627\u0642 \u0645\u0646 \u0627\u0644\u064A\u0633\u0627\u0631", 0.8, "c", [[0, { X: -1.2 }, null], [1, {}, null]], "out"),
  A("slideInRight", "Slide in right", "\u0627\u0646\u0632\u0644\u0627\u0642 \u0645\u0646 \u0627\u0644\u064A\u0645\u064A\u0646", 0.8, "c", [[0, { X: 1.2 }, null], [1, {}, null]], "out"),
  A("slideInDown", "Slide in down", "\u0627\u0646\u0632\u0644\u0627\u0642 \u0645\u0646 \u0627\u0644\u0623\u0639\u0644\u0649", 0.8, "c", [[0, { Y: -1.2 }, null], [1, {}, null]], "out"),
  // exits: at the clip's end
  O("backOutDown", "Back out down", "\u062E\u0631\u0648\u062C \u0646\u0627\u0632\u0644", 1, [[0, {}, 1], [0.2, { s: 0.7 }, 0.7], [1, { Y: 1.2, s: 0.7 }, 0.7]]),
  O("bounceOut", "Bounce out", "\u062E\u0631\u0648\u062C \u0628\u0642\u0641\u0632\u0629", 0.75, [[0, {}, null], [0.2, { s: 0.9 }, null], [0.5, { s: 1.1 }, 1], [0.55, { s: 1.1 }, 1], [1, { s: 0.3 }, 0]]),
  O("fadeOut", "Fade out", "\u0627\u062E\u062A\u0641\u0627\u0621 \u062A\u062F\u0631\u064A\u062C\u064A", 0.8, [[0, {}, 1], [1, {}, 0]]),
  O("fadeOutDown", "Fade out down", "\u0627\u062E\u062A\u0641\u0627\u0621 \u0646\u0627\u0632\u0644", 1, [[0, {}, 1], [1, { y: 1 }, 0]]),
  O("fadeOutUp", "Fade out up", "\u0627\u062E\u062A\u0641\u0627\u0621 \u0635\u0627\u0639\u062F", 1, [[0, {}, 1], [1, { y: -1 }, 0]]),
  O("zoomOut", "Zoom out", "\u062A\u0635\u063A\u064A\u0631", 1, [[0, {}, 1], [0.5, { s: 0.3 }, 0], [1, { s: 0.3 }, 0]]),
  O("rotateOut", "Turn out", "\u062E\u0631\u0648\u062C \u0628\u062F\u0648\u0631\u0627\u0646", 1, [[0, {}, 1], [1, { r: 200 }, 0]]),
  O("rollOut", "Roll out", "\u062A\u062F\u062D\u0631\u062C \u0644\u0644\u062E\u0627\u0631\u062C", 1, [[0, {}, 1], [1, { x: 1, r: 120 }, 0]]),
  O("slideOutLeft", "Slide out left", "\u0627\u0646\u0632\u0644\u0627\u0642 \u0644\u0644\u064A\u0633\u0627\u0631", 0.8, [[0, {}, null], [1, { X: -1.2 }, null]], "in"),
  O("slideOutRight", "Slide out right", "\u0627\u0646\u0632\u0644\u0627\u0642 \u0644\u0644\u064A\u0645\u064A\u0646", 0.8, [[0, {}, null], [1, { X: 1.2 }, null]], "in"),
  O("hinge", "Hinge", "\u0645\u0641\u0635\u0644\u0629", 2, [[0, {}, 1, "io"], [0.2, { r: 80 }, null, "io"], [0.4, { r: 60 }, null, "io"], [0.6, { r: 80 }, null, "io"], [0.8, { r: 60 }, 1], [1, { Y: 0.9, r: 60 }, 0]]),
  O("lightSpeedOutRight", "Light speed out", "\u062E\u0631\u0648\u062C \u0628\u0633\u0631\u0639\u0629 \u0627\u0644\u0636\u0648\u0621", 1, [[0, {}, 1], [1, { x: 1, k: 30 }, 0]], "in"),
  // loops & emphasis
  A("bounce", "Bounce", "\u0642\u0641\u0632", 1, "b", [[0, {}, null, "b"], [0.2, {}, null, "b"], [0.4, { y: -0.3, sy: 1.1 }, null, "zi"], [0.43, { y: -0.3, sy: 1.1 }, null, "zi"], [0.53, {}, null, "b"], [0.7, { y: -0.15, sy: 1.05 }, null, "zi"], [0.8, { sy: 0.95 }, null, "b"], [0.9, { y: -0.04, sy: 1.02 }, null], [1, {}, null]], "ease", !0),
  A("flash", "Flash", "\u0648\u0645\u064A\u0636", 1, "c", [[0, null, 1], [0.25, null, 0], [0.5, null, 1], [0.75, null, 0], [1, null, 1]], "ease", !0),
  A("shakeX", "Shake sideways", "\u0627\u0647\u062A\u0632\u0627\u0632 \u062C\u0627\u0646\u0628\u064A", 1, "c", [[0, {}], [0.1, { x: -0.1 }], [0.2, { x: 0.1 }], [0.3, { x: -0.1 }], [0.4, { x: 0.1 }], [0.5, { x: -0.1 }], [0.6, { x: 0.1 }], [0.7, { x: -0.1 }], [0.8, { x: 0.1 }], [0.9, { x: -0.1 }], [1, {}]], "ease", !0),
  A("shakeY", "Shake up & down", "\u0627\u0647\u062A\u0632\u0627\u0632 \u0639\u0645\u0648\u062F\u064A", 1, "c", [[0, {}], [0.1, { y: -0.1 }], [0.2, { y: 0.1 }], [0.3, { y: -0.1 }], [0.4, { y: 0.1 }], [0.5, { y: -0.1 }], [0.6, { y: 0.1 }], [0.7, { y: -0.1 }], [0.8, { y: 0.1 }], [0.9, { y: -0.1 }], [1, {}]], "ease", !0),
  A("wobble", "Wobble", "\u062A\u0645\u0627\u064A\u0644", 1, "c", [[0, {}], [0.15, { x: -0.25, r: -5 }], [0.3, { x: 0.2, r: 3 }], [0.45, { x: -0.15, r: -3 }], [0.6, { x: 0.1, r: 2 }], [0.75, { x: -0.05, r: -1 }], [1, {}]], "ease", !0),
  A("float", "Float", "\u0637\u0641\u0648", 2, "c", [[0, {}], [0.5, { y: -0.12 }], [1, {}]], "io", !0),
  A("spin", "Spin", "\u062F\u0648\u0631\u0627\u0646 \u0645\u0633\u062A\u0645\u0631", 2, "c", [[0, {}], [1, { r: 360 }]], "ease", !0),
  A("breathe", "Breathe", "\u062A\u0646\u0641\u0633", 2.4, "c", [[0, {}], [0.5, { s: 1.08 }], [1, {}]], "io", !0)
];
var ID = { x: 0, y: 0, X: 0, Y: 0, s: 1, sx: 1, sy: 1, r: 0, k: 0, rx: 0, ry: 0 }, rad = Math.PI / 180, r5 = (n) => Math.round(n * 1e5) / 1e5;
function animateFrames(a) {
  let ts = a.frames.filter((f) => f[1]).map((f) => ({ at: f[0], t: { ...ID, ...f[1] }, ez: f[3] || a.curve || "ease" }));
  (!ts.length || ts[0].at > 0) && ts.unshift({ at: 0, t: { ...ID }, ez: a.curve || "ease" }), ts[ts.length - 1].at < 1 && ts.push({ at: 1, t: { ...ID }, ez: a.curve || "ease" });
  let os = a.frames.filter((f) => f[2] != null).map((f) => ({ at: f[0], o: f[2], ez: f[3] || a.curve || "ease" }));
  return (!os.length || os[0].at > 0) && os.unshift({ at: 0, o: os.length ? os[0].o : 1, ez: a.curve || "ease" }), os[os.length - 1].at < 1 && os.push({ at: 1, o: os[os.length - 1].o, ez: a.curve || "ease" }), { ts, os };
}
function animateKeyframes(id, c, box = { w: 0.3, h: 0.3 }) {
  let a = ANIMATE.find((x) => x.id === id);
  if (!a) return {};
  let { ts, os } = animateFrames(a), d = Math.max(0.2, c.dur), x0 = c.transform.x || 0, y0 = c.transform.y || 0, s0 = c.transform.scale || 1, r0 = c.transform.rotation || 0, o0 = c.opacity ?? 1, len = Math.min(a.dur, a.loop ? a.dur : d), gap = a.loop ? 0.5 : 0, cycles = a.loop ? Math.max(1, Math.min(40, Math.floor((d + gap) / (a.dur + gap)))) : 1, start = a.out ? Math.max(0, d - len) : 0, out2 = { x: [], y: [], scale: [], rotation: [], opacity: [] }, push = (list, t, v, ez) => {
    let tt = r5(Math.min(d, t));
    list.length && Math.abs(list[list.length - 1].t - tt) < 1e-4 && list.pop(), list.push({ t: tt, v: r5(v), ease: { bezier: CURVES[ez] || CURVES.ease } });
  };
  for (let k = 0; k < cycles; k++) {
    let t0 = start + k * (a.dur + gap), sc = len / a.dur;
    for (let f of ts) {
      let T = f.t, at = t0 + f.at * a.dur * sc, squeeze = Math.sqrt(Math.abs(T.sx * Math.cos(T.ry * rad)) * Math.abs(T.sy * Math.cos(T.rx * rad)));
      push(out2.x, at, x0 + T.x * box.w + T.X, f.ez), push(out2.y, at, y0 + T.y * box.h + T.Y, f.ez), push(out2.scale, at, Math.max(1e-3, s0 * T.s * squeeze), f.ez), push(out2.rotation, at, r0 + T.r, f.ez);
    }
    for (let f of os) push(out2.opacity, t0 + f.at * a.dur * sc, o0 * f.o, f.ez);
  }
  let res = {};
  for (let [k, list] of Object.entries(out2)) (list.some((x) => Math.abs(x.v - list[0].v) > 1e-6) || Math.abs(list[0].v - (k === "x" ? x0 : k === "y" ? y0 : k === "scale" ? s0 : k === "rotation" ? r0 : o0)) > 1e-6) && (res[k] = list);
  return res;
}

// studio/packages/editor-core/src/motion.ts
var cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), bez = (x1, y1, x2, y2) => (x) => {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  let cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx, cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by, t = x;
  for (let i = 0; i < 8; i++) {
    let e = ((ax * t + bx) * t + cx) * t - x, d = (3 * ax * t + 2 * bx) * t + cx;
    if (Math.abs(e) < 1e-6 || Math.abs(d) < 1e-6) break;
    t -= e / d;
  }
  return t = cl(t), ((ay * t + by) * t + cy) * t;
}, out = (f) => (t) => 1 - f(1 - t), inOut = (f) => (t) => t < 0.5 ? f(t * 2) / 2 : 1 - f((1 - t) * 2) / 2, bounceOut = (t) => t < 0.36363636363636365 ? 7.5625 * t * t : t < 0.7272727272727273 ? 7.5625 * (t -= 0.5454545454545454) * t + 0.75 : t < 0.9090909090909091 ? 7.5625 * (t -= 0.8181818181818182) * t + 0.9375 : 7.5625 * (t -= 0.9545454545454546) * t + 0.984375, Easing = {
  linear: ((t) => t),
  quad: ((t) => t * t),
  cubic: ((t) => t * t * t),
  quart: ((t) => t ** 4),
  sin: ((t) => 1 - Math.cos(t * Math.PI / 2)),
  circle: ((t) => 1 - Math.sqrt(1 - t * t)),
  exp: ((t) => t === 0 ? 0 : 2 ** (10 * t - 10)),
  back: (s = 1.70158) => (t) => t * t * ((s + 1) * t - s),
  elastic: (b = 1) => (t) => 1 - Math.pow(Math.cos(t * Math.PI / 2), 3) * Math.cos(t * b * Math.PI),
  bounce: ((t) => 1 - bounceOut(1 - t)),
  bezier: bez,
  in: (f) => f,
  out,
  inOut,
  // the ones used most
  easeIn: bez(0.42, 0, 1, 1),
  easeOut: bez(0, 0, 0.58, 1),
  easeInOut: bez(0.42, 0, 0.58, 1),
  smooth: bez(0.25, 0.1, 0.25, 1),
  snappy: bez(0.2, 0.9, 0.3, 1)
};

// studio/packages/editor-core/src/cutting.ts
var norm = (s) => s.toLowerCase().replace(/[ً-ٰٟـ]/g, "").replace(/[أإآ]/g, "\u0627").replace(/ة/g, "\u0647").replace(/ى/g, "\u064A").replace(/[^\p{L}\p{N}']+/gu, "").replace(/(.)\1{2,}/gu, "$1$1"), FILLERS = {
  hard: [
    "um",
    "umm",
    "uh",
    "uhh",
    "er",
    "erm",
    "ah",
    "ahh",
    "hmm",
    "mm",
    "mhm",
    "eh",
    "\u0627\u0645\u0645",
    "\u0627\u0645",
    "\u0627\u0647",
    "\u0627\u0627",
    "\u0627\u0627\u0647",
    "\u0647\u0645",
    "\u0647\u0645\u0645",
    "\u0627\u064A\u0647",
    "\u0627\u064A",
    "\u064A\u0639\u0646\u064A\u064A",
    "\u0645\u0645\u0645",
    "\u0645\u0645",
    "\u0627\u0648\u0647"
  ],
  soft: [
    "like",
    "basically",
    "actually",
    "literally",
    "so",
    "right",
    "okay",
    "ok",
    "well",
    "anyway",
    "\u064A\u0639\u0646\u064A",
    "\u0637\u064A\u0628",
    "\u0628\u0635\u0631\u0627\u062D\u0647",
    "\u0627\u0635\u0644\u0627",
    "\u0627\u0648\u0643\u064A",
    "\u062E\u0644\u0627\u0635",
    "\u0627\u0644\u0645\u0647\u0645",
    "\u0641\u0627\u0647\u0645",
    "\u0634\u0648\u0641",
    "\u062A\u0639\u0631\u0641",
    "\u0648\u0627\u0644\u0644\u0647"
  ],
  pairs: [["you", "know"], ["i", "mean"], ["kind", "of"], ["sort", "of"], ["\u0641\u0627\u0647\u0645", "\u0639\u0644\u064A"], ["\u0632\u064A", "\u0645\u0627"], ["\u0643\u064A\u0641", "\u0627\u0642\u0648\u0644"]]
}, HARD = new Set(FILLERS.hard.map(norm)), SOFT = new Set(FILLERS.soft.map(norm));

// studio/packages/editor-core/src/ramps.ts
var RAMPS = [
  { id: "hero", en: "Hero moment", ar: "\u0644\u062D\u0638\u0629 \u0627\u0644\u0628\u0637\u0644", curve: [1, 1, 1, 0.6, 0.3, 0.25, 0.3, 0.6, 1, 1] },
  { id: "bullet", en: "Bullet time", ar: "\u0648\u0642\u062A \u0627\u0644\u0631\u0635\u0627\u0635\u0629", curve: [3, 3, 2, 0.25, 0.2, 0.2, 0.25, 2, 3, 3] },
  { id: "montage", en: "Montage", ar: "\u0645\u0648\u0646\u062A\u0627\u062C", curve: [1, 3, 3, 1, 0.5, 1, 3, 3, 1, 0.5] },
  { id: "jump", en: "Jump cut", ar: "\u0642\u0641\u0632\u0629", curve: [1, 1, 1, 1, 6, 6, 1, 1, 1, 1] },
  { id: "flashIn", en: "Flash in", ar: "\u062F\u062E\u0648\u0644 \u0633\u0631\u064A\u0639", curve: [5, 4, 3, 2, 1.4, 1, 1, 1, 1, 1] },
  { id: "flashOut", en: "Flash out", ar: "\u062E\u0631\u0648\u062C \u0633\u0631\u064A\u0639", curve: [1, 1, 1, 1, 1, 1.4, 2, 3, 4, 5] },
  { id: "smooth", en: "Smooth rise", ar: "\u062A\u0633\u0627\u0631\u0639 \u0646\u0627\u0639\u0645", curve: [0.5, 0.7, 1, 1.4, 2, 2, 1.4, 1, 0.7, 0.5] },
  { id: "slowEnd", en: "Slow finish", ar: "\u0646\u0647\u0627\u064A\u0629 \u0628\u0637\u064A\u0626\u0629", curve: [1, 1, 1, 1, 1, 0.8, 0.6, 0.45, 0.35, 0.3] }
], r63 = (v) => Math.round(v * 1e6) / 1e6;
function smoothCurve(curve, n) {
  let m = curve.length;
  if (m < 2 || n <= m) return curve.slice();
  let L = curve.map((k) => Math.log(Math.max(0.1, k))), at = (i) => L[Math.max(0, Math.min(m - 1, i))];
  return Array.from({ length: n }, (_, i) => {
    let x = Math.max(0, Math.min(m - 1, (i + 0.5) / n * m - 0.5)), a = Math.min(m - 2, Math.floor(x)), f = x - a, p0 = at(a - 1), p1 = at(a), p2 = at(a + 1), p3 = at(a + 2), f2 = f * f, f3 = f2 * f, v = 0.5 * (2 * p1 + (-p0 + p2) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f2 + (-p0 + 3 * p1 - 3 * p2 + p3) * f3);
    return r63(Math.exp(Math.max(Math.min(p1, p2), Math.min(Math.max(p1, p2), v))));
  });
}
function speedRamp(p, id, curve0, o = {}) {
  let f0 = findClip(p, id), curve = o.smooth && f0 && f0.clip.type === "media" ? smoothCurve(curve0, o.smooth) : curve0, f = findClip(p, id);
  if (!f || f.track.locked || f.clip.type !== "media") return null;
  let c = f.clip;
  if (c.reverse || c.freeze != null || p.assets[c.asset]?.kind === "image" || curve.length < 2) return null;
  let L = c.dur * c.speed, n = curve.length, end0 = clipEnd(c), parts = [], base = JSON.parse(JSON.stringify(c)), at = c.start;
  for (let i = 0; i < n; i++) {
    let sp = Math.max(0.1, Math.min(10, base.speed * curve[i])), part = i ? { ...JSON.parse(JSON.stringify(base)), id: uid("c") } : c;
    part.in = r63(base.in + L * i / n), part.speed = r63(sp), part.start = r63(at), part.dur = r63(L / n / sp), part.keyframes = i ? {} : part.keyframes, i && (part.fadeIn = 0), i < n - 1 && (part.fadeOut = 0), at += part.dur, parts.push(part);
  }
  parts[0].fadeOut = 0, parts[n - 1].fadeOut = base.fadeOut;
  let delta = at - end0, trEnd = Math.max(end0, ...f.track.clips.filter((x) => x !== c).map((x) => clipEnd(x))), onSpine = spineOf(p) === f.track;
  for (let tr of p.tracks)
    if (tr !== f.track)
      for (let o2 of tr.clips) {
        let was = o2.anchor && o2.anchor.clip === c.id ? o2.anchor.at : null, whole = was != null ? Math.abs(was - base.in) < 0.02 && Math.abs(o2.dur - base.dur) < 0.02 : Math.abs(o2.start - base.start) < 0.02 && Math.abs(clipEnd(o2) - end0) < 0.02;
        if (was != null) {
          let pt = parts.find((x) => was >= x.in - 1e-6 && was < x.in + x.dur * x.speed - 1e-6) || parts[n - 1];
          o2.anchor = { clip: pt.id, at: was };
        }
        if (whole) {
          o2.dur = r63(at - c.start);
          continue;
        }
        if (onSpine && Math.abs(clipEnd(o2) - trEnd) < 0.05 && o2.start < base.start + 1e-6 && delta > 0) {
          let max = 1 / 0;
          if (o2.type === "media") {
            let a = p.assets[o2.asset];
            a && a.kind !== "image" && a.duration && (max = (a.duration - o2.in) / Math.max(0.01, o2.speed));
          }
          o2.dur = r63(Math.max(o2.dur, Math.min(max, o2.dur + delta)));
        }
      }
  for (let o2 of f.track.clips) o2 !== c && o2.start >= end0 - EPS && (o2.start = r63(o2.start + delta));
  f.track.clips.splice(f.index + 1, 0, ...parts.slice(1));
  for (let tr of p.transitions) tr.a === c.id && (tr.a = parts[n - 1].id);
  return validTransitions(p), parts.map((x) => x.id);
}

// studio/packages/editor-core/src/shorts.ts
var HOOK = [
  "how",
  "why",
  "what",
  "secret",
  "mistake",
  "never",
  "always",
  "best",
  "worst",
  "top",
  "stop",
  "you",
  "imagine",
  "truth",
  "nobody",
  "here's",
  "this",
  "\u0643\u064A\u0641",
  "\u0644\u0645\u0627\u0630\u0627",
  "\u0644\u064A\u0634",
  "\u0645\u0627\u0630\u0627",
  "\u0633\u0631",
  "\u0623\u0633\u0631\u0627\u0631",
  "\u062E\u0637\u0623",
  "\u0623\u062E\u0637\u0627\u0621",
  "\u0623\u0628\u062F\u0627",
  "\u062F\u0627\u0626\u0645\u0627",
  "\u0623\u0641\u0636\u0644",
  "\u0623\u0633\u0648\u0623",
  "\u062A\u0648\u0642\u0641",
  "\u062A\u062E\u064A\u0644",
  "\u0627\u0644\u062D\u0642\u064A\u0642\u0629",
  "\u0644\u0627 \u0623\u062D\u062F",
  "\u0647\u0644",
  "\u0627\u0646\u062A\u0628\u0647"
].map(norm), FILL = new Set(FILLERS.hard.map(norm));

// studio/packages/editor-core/src/light.ts
var LIGHT_TYPES = [
  { id: "softbox", en: "Softbox", ar: "\u0633\u0648\u0641\u062A \u0628\u0648\u0643\u0633", size: 0.55, soft: 0.85, icon: "softbox", dEn: "Big, soft key light \u2014 flattering, gentle shadows", dAr: "\u0625\u0636\u0627\u0621\u0629 \u0631\u0626\u064A\u0633\u064A\u0629 \u0643\u0628\u064A\u0631\u0629 \u0648\u0646\u0627\u0639\u0645\u0629 \u2014 \u0638\u0644\u0627\u0644 \u0644\u0637\u064A\u0641\u0629" },
  { id: "fresnel", en: "Fresnel", ar: "\u0641\u0631\u064A\u0646\u0644", size: 0.42, soft: 0.25, icon: "fresnel", dEn: "Hard focused light with a crisp edge \u2014 drama, film noir", dAr: "\u0636\u0648\u0621 \u0645\u0631\u0643\u0651\u0632 \u0635\u0644\u0628 \u0628\u062D\u0627\u0641\u0629 \u062D\u0627\u062F\u0629 \u2014 \u062F\u0631\u0627\u0645\u0627 \u0648\u0646\u0648\u0627\u0631" },
  { id: "spot", en: "Spotlight", ar: "\u0633\u0628\u0648\u062A \u0644\u0627\u064A\u062A", size: 0.3, soft: 0.15, icon: "spot", dEn: "A narrow beam \u2014 stage, a single subject in the dark", dAr: "\u0634\u0639\u0627\u0639 \u0636\u064A\u0642 \u2014 \u0645\u0633\u0631\u062D \u0623\u0648 \u0634\u062E\u0635 \u0648\u062D\u064A\u062F \u0641\u064A \u0627\u0644\u0638\u0644\u0627\u0645" },
  { id: "ring", en: "Ring light", ar: "\u0631\u064A\u0646\u063A \u0644\u0627\u064A\u062A", size: 0.8, soft: 0.95, icon: "ring", dEn: "Even frontal light \u2014 beauty, vlogs, makeup", dAr: "\u0625\u0636\u0627\u0621\u0629 \u0623\u0645\u0627\u0645\u064A\u0629 \u0645\u062A\u0633\u0627\u0648\u064A\u0629 \u2014 \u062A\u062C\u0645\u064A\u0644 \u0648\u0641\u0644\u0648\u0642 \u0648\u0645\u0643\u064A\u0627\u062C" },
  { id: "beauty", en: "Beauty dish", ar: "\u0635\u062D\u0646 \u062A\u062C\u0645\u064A\u0644", size: 0.45, soft: 0.5, icon: "beauty", dEn: "Crisp but soft light with a sheen on the skin", dAr: "\u0636\u0648\u0621 \u0648\u0627\u0636\u062D \u0648\u0646\u0627\u0639\u0645 \u064A\u0639\u0637\u064A \u0644\u0645\u0639\u0629 \u0639\u0644\u0649 \u0627\u0644\u0628\u0634\u0631\u0629" },
  { id: "strip", en: "Strip box", ar: "\u0633\u062A\u0631\u064A\u0628 \u0628\u0648\u0643\u0633", size: 0.5, soft: 0.7, icon: "strip", dEn: "A long thin box \u2014 edges, products, bodies", dAr: "\u0635\u0646\u062F\u0648\u0642 \u0637\u0648\u064A\u0644 \u0648\u0631\u0641\u064A\u0639 \u2014 \u0644\u0644\u062D\u0648\u0627\u0641 \u0648\u0627\u0644\u0645\u0646\u062A\u062C\u0627\u062A" },
  { id: "rim", en: "Rim / back light", ar: "\u0625\u0636\u0627\u0621\u0629 \u062E\u0644\u0641\u064A\u0629 (\u062D\u0627\u0641\u0629)", size: 1.2, soft: 0.6, icon: "rim", dEn: "Outlines the subject's edges, separates it from the background", dAr: "\u062A\u062D\u062F\u062F \u062D\u0648\u0627\u0641 \u0627\u0644\u0634\u062E\u0635 \u0648\u062A\u0641\u0635\u0644\u0647 \u0639\u0646 \u0627\u0644\u062E\u0644\u0641\u064A\u0629" },
  { id: "fill", en: "Fill / bounce", ar: "\u062A\u0639\u0628\u0626\u0629 / \u0639\u0627\u0643\u0633", size: 1, soft: 1, icon: "fill", dEn: "Lifts the shadows without adding new ones", dAr: "\u064A\u0631\u0641\u0639 \u0627\u0644\u0638\u0644\u0627\u0644 \u062F\u0648\u0646 \u0623\u0646 \u064A\u0635\u0646\u0639 \u0638\u0644\u0627\u0644\u0627\u064B \u062C\u062F\u064A\u062F\u0629" },
  { id: "window", en: "Window light", ar: "\u0636\u0648\u0621 \u0646\u0627\u0641\u0630\u0629", size: 0.75, soft: 0.6, icon: "window", dEn: "Daylight through a window, with the frame's shadow", dAr: "\u0636\u0648\u0621 \u0627\u0644\u0646\u0647\u0627\u0631 \u0645\u0646 \u0646\u0627\u0641\u0630\u0629 \u0645\u0639 \u0638\u0644 \u0625\u0637\u0627\u0631\u0647\u0627" },
  { id: "blinds", en: "Blinds (gobo)", ar: "\u0633\u062A\u0627\u0626\u0631 (\u063A\u0648\u0628\u0648)", size: 0.8, soft: 0.35, icon: "blinds", dEn: "Venetian-blind stripes \u2014 noir, mystery", dAr: "\u062E\u0637\u0648\u0637 \u0627\u0644\u0633\u062A\u0627\u0626\u0631 \u2014 \u0646\u0648\u0627\u0631 \u0648\u063A\u0645\u0648\u0636" },
  { id: "neon", en: "Neon / RGB wash", ar: "\u0646\u064A\u0648\u0646 / \u063A\u0633\u064A\u0644 \u0645\u0644\u0648\u0651\u0646", size: 0.9, soft: 0.8, icon: "neon", dEn: "A coloured wash from one side \u2014 cyberpunk, clubs, music", dAr: "\u0644\u0648\u0646 \u064A\u063A\u0645\u0631 \u062C\u0627\u0646\u0628\u0627\u064B \u2014 \u0633\u0627\u064A\u0628\u0631\u0628\u0627\u0646\u0643 \u0648\u0646\u0648\u0627\u062F\u064D \u0648\u0645\u0648\u0633\u064A\u0642\u0649" },
  { id: "practical", en: "Practical lamp", ar: "\u0645\u0635\u0628\u0627\u062D \u0641\u064A \u0627\u0644\u0645\u0634\u0647\u062F", size: 0.2, soft: 0.8, icon: "practical", dEn: "A lamp in the shot: a glowing bulb and its warm pool", dAr: "\u0645\u0635\u0628\u0627\u062D \u0638\u0627\u0647\u0631: \u0644\u0645\u0628\u0629 \u0645\u062A\u0648\u0647\u062C\u0629 \u0648\u062F\u0627\u0626\u0631\u0629 \u0636\u0648\u0621 \u062F\u0627\u0641\u0626\u0629" },
  { id: "under", en: "Under light", ar: "\u0625\u0636\u0627\u0621\u0629 \u0645\u0646 \u0627\u0644\u0623\u0633\u0641\u0644", size: 0.6, soft: 0.6, icon: "under", dEn: "From below \u2014 horror, campfire, a phone screen", dAr: "\u0645\u0646 \u0627\u0644\u0623\u0633\u0641\u0644 \u2014 \u0631\u0639\u0628 \u0648\u0646\u0627\u0631 \u0645\u062E\u064A\u0645 \u0648\u0634\u0627\u0634\u0629 \u0647\u0627\u062A\u0641" },
  { id: "top", en: "Top light", ar: "\u0625\u0636\u0627\u0621\u0629 \u0639\u0644\u0648\u064A\u0629", size: 0.6, soft: 0.55, icon: "top", dEn: "From straight above \u2014 interrogation, mood", dAr: "\u0645\u0646 \u0627\u0644\u0623\u0639\u0644\u0649 \u0645\u0628\u0627\u0634\u0631\u0629 \u2014 \u062A\u062D\u0642\u064A\u0642 \u0648\u0623\u062C\u0648\u0627\u0621" },
  { id: "flag", en: "Flag (negative fill)", ar: "\u0639\u0644\u0645 (\u062A\u0639\u0628\u0626\u0629 \u0633\u0627\u0644\u0628\u0629)", size: 0.5, soft: 0.8, icon: "flag", dEn: "Takes light away \u2014 deeper shadows on one side", dAr: "\u064A\u0633\u062D\u0628 \u0627\u0644\u0636\u0648\u0621 \u2014 \u0638\u0644\u0627\u0644 \u0623\u0639\u0645\u0642 \u0641\u064A \u062C\u0647\u0629" }
], LIGHT_TYPE_INDEX = Object.fromEntries(LIGHT_TYPES.map((x, i) => [x.id, i]));
var K = (kelvin) => ({ kelvin }), LIGHT_SETUPS = [
  {
    id: "threePoint",
    en: "Three-point (interview)",
    ar: "\u062B\u0644\u0627\u062B \u0646\u0642\u0627\u0637 (\u0645\u0642\u0627\u0628\u0644\u0629)",
    dEn: "Key, fill and back light \u2014 clean and professional",
    dAr: "\u0631\u0626\u064A\u0633\u064A\u0629 \u0648\u062A\u0639\u0628\u0626\u0629 \u0648\u062E\u0644\u0641\u064A\u0629 \u2014 \u0646\u0638\u064A\u0641\u0629 \u0648\u0627\u062D\u062A\u0631\u0627\u0641\u064A\u0629",
    ambient: 0.55,
    lights: [{ type: "softbox", x: 0.3, y: 0.35, ...K(5600), intensity: 1.1 }, { type: "fill", x: 0.72, y: 0.45, ...K(5600), intensity: 0.45 }, { type: "rim", angle: 135, ...K(4300), intensity: 0.9 }]
  },
  {
    id: "rembrandt",
    en: "Rembrandt",
    ar: "\u0631\u0627\u0645\u0628\u0631\u0627\u0646\u062A",
    dEn: "Key high at 45\xB0: a triangle of light on the far cheek",
    dAr: "\u0631\u0626\u064A\u0633\u064A\u0629 \u0639\u0627\u0644\u064A\u0629 \u0628\u0632\u0627\u0648\u064A\u0629 45\xB0: \u0645\u062B\u0644\u062B \u0636\u0648\u0621 \u0639\u0644\u0649 \u0627\u0644\u062E\u062F \u0627\u0644\u0628\u0639\u064A\u062F",
    ambient: 0.2,
    lights: [{ type: "softbox", x: 0.34, y: 0.28, size: 0.46, soft: 0.75, ...K(4300), intensity: 1.35 }, { type: "flag", x: 0.92, y: 0.6, size: 0.6, soft: 1, intensity: 0.8 }]
  },
  {
    id: "butterfly",
    en: "Butterfly (Paramount)",
    ar: "\u0627\u0644\u0641\u0631\u0627\u0634\u0629 (\u0628\u0627\u0631\u0627\u0645\u0627\u0648\u0646\u062A)",
    dEn: "Key straight above the lens \u2014 glamour, a shadow under the nose",
    dAr: "\u0631\u0626\u064A\u0633\u064A\u0629 \u0641\u0648\u0642 \u0627\u0644\u0639\u062F\u0633\u0629 \u0645\u0628\u0627\u0634\u0631\u0629 \u2014 \u0641\u062E\u0627\u0645\u0629 \u0648\u0638\u0644 \u062A\u062D\u062A \u0627\u0644\u0623\u0646\u0641",
    ambient: 0.26,
    lights: [{ type: "beauty", x: 0.5, y: 0.24, size: 0.4, soft: 0.8, ...K(5400), intensity: 1.35 }, { type: "fill", x: 0.5, y: 0.85, intensity: 0.4 }]
  },
  {
    id: "split",
    en: "Split",
    ar: "\u0645\u0646\u0642\u0633\u0645\u0629",
    dEn: "Light from the side: half the face lit, half in shadow",
    dAr: "\u0636\u0648\u0621 \u0645\u0646 \u0627\u0644\u062C\u0627\u0646\u0628: \u0646\u0635\u0641 \u0627\u0644\u0648\u062C\u0647 \u0645\u0636\u0627\u0621 \u0648\u0646\u0635\u0641\u0647 \u0641\u064A \u0627\u0644\u0638\u0644",
    ambient: 0.1,
    lights: [{ type: "neon", angle: 180, size: 0.55, ...K(4500), intensity: 1.5 }, { type: "flag", x: 0.95, y: 0.5, size: 0.75, soft: 1, intensity: 1 }]
  },
  {
    id: "loop",
    en: "Loop",
    ar: "\u0627\u0644\u062D\u0644\u0642\u0629",
    dEn: "Key a little to the side \u2014 the everyday flattering portrait",
    dAr: "\u0631\u0626\u064A\u0633\u064A\u0629 \u0645\u0627\u0626\u0644\u0629 \u0642\u0644\u064A\u0644\u0627\u064B \u2014 \u0628\u0648\u0631\u062A\u0631\u064A\u0647 \u064A\u0648\u0645\u064A \u062C\u0645\u064A\u0644",
    ambient: 0.34,
    lights: [{ type: "softbox", x: 0.36, y: 0.3, size: 0.5, ...K(4700), intensity: 1.2 }, { type: "fill", x: 0.7, y: 0.5, intensity: 0.45 }]
  },
  {
    id: "clamshell",
    en: "Clamshell beauty",
    ar: "\u0635\u062F\u0641\u0629 \u0627\u0644\u062A\u062C\u0645\u064A\u0644",
    dEn: "Light above and a bounce below \u2014 flawless skin",
    dAr: "\u0636\u0648\u0621 \u0645\u0646 \u0627\u0644\u0623\u0639\u0644\u0649 \u0648\u0639\u0627\u0643\u0633 \u0645\u0646 \u0627\u0644\u0623\u0633\u0641\u0644 \u2014 \u0628\u0634\u0631\u0629 \u0645\u062B\u0627\u0644\u064A\u0629",
    ambient: 0.6,
    lights: [{ type: "beauty", x: 0.5, y: 0.25, ...K(5600), intensity: 1.05 }, { type: "fill", x: 0.5, y: 0.8, ...K(5600), intensity: 0.55 }, { type: "rim", angle: 90, intensity: 0.5 }]
  },
  {
    id: "ringVlog",
    en: "Ring light vlog",
    ar: "\u0641\u0644\u0648\u0642 \u0628\u0627\u0644\u0631\u064A\u0646\u063A \u0644\u0627\u064A\u062A",
    dEn: "One ring light at the lens \u2014 bright, even, a catchlight in the eyes",
    dAr: "\u0631\u064A\u0646\u063A \u0644\u0627\u064A\u062A \u0639\u0646\u062F \u0627\u0644\u0639\u062F\u0633\u0629 \u2014 \u0645\u0634\u0631\u0642\u0629 \u0648\u0645\u062A\u0633\u0627\u0648\u064A\u0629",
    ambient: 0.75,
    lights: [{ type: "ring", x: 0.5, y: 0.42, ...K(5600), intensity: 1 }]
  },
  {
    id: "highKey",
    en: "High key",
    ar: "\u0647\u0627\u064A \u0643\u064A (\u0645\u0634\u0631\u0642\u0629)",
    dEn: "Bright, few shadows \u2014 ads, comedy, products",
    dAr: "\u0645\u0634\u0631\u0642\u0629 \u0648\u0642\u0644\u064A\u0644\u0629 \u0627\u0644\u0638\u0644\u0627\u0644 \u2014 \u0625\u0639\u0644\u0627\u0646\u0627\u062A \u0648\u0643\u0648\u0645\u064A\u062F\u064A\u0627 \u0648\u0645\u0646\u062A\u062C\u0627\u062A",
    ambient: 0.9,
    lights: [{ type: "softbox", x: 0.3, y: 0.3, size: 0.9, ...K(6e3), intensity: 0.9 }, { type: "softbox", x: 0.72, y: 0.3, size: 0.9, ...K(6e3), intensity: 0.8 }, { type: "fill", x: 0.5, y: 0.8, intensity: 0.5 }]
  },
  {
    id: "lowKey",
    en: "Low key (noir)",
    ar: "\u0644\u0648 \u0643\u064A (\u0646\u0648\u0627\u0631)",
    dEn: "Mostly dark, one hard light \u2014 mystery, thriller",
    dAr: "\u0645\u0638\u0644\u0645\u0629 \u0628\u0636\u0648\u0621 \u0635\u0644\u0628 \u0648\u0627\u062D\u062F \u2014 \u063A\u0645\u0648\u0636 \u0648\u062A\u0634\u0648\u064A\u0642",
    ambient: 0.05,
    lights: [{ type: "fresnel", x: 0.36, y: 0.32, size: 0.36, soft: 0.8, ...K(4300), intensity: 1.15 }, { type: "rim", angle: 20, ...K(6500), intensity: 0.35 }]
  },
  {
    id: "noirBlinds",
    en: "Noir blinds",
    ar: "\u0646\u0648\u0627\u0631 \u0628\u0627\u0644\u0633\u062A\u0627\u0626\u0631",
    dEn: "Stripes of light through blinds, smoky air",
    dAr: "\u062E\u0637\u0648\u0637 \u0636\u0648\u0621 \u0645\u0646 \u0627\u0644\u0633\u062A\u0627\u0626\u0631 \u0648\u0647\u0648\u0627\u0621 \u0645\u062F\u062E\u0651\u0646",
    ambient: 0.06,
    haze: 0.12,
    lights: [{ type: "blinds", x: 0.42, y: 0.42, size: 0.85, soft: 0.5, angle: 25, ...K(3900), intensity: 1.25 }]
  },
  {
    id: "silhouette",
    en: "Silhouette rim",
    ar: "\u0633\u064A\u0644\u0648\u064A\u062A \u0628\u0627\u0644\u062D\u0627\u0641\u0629",
    dEn: "A dark subject outlined by light from behind",
    dAr: "\u0634\u062E\u0635 \u062F\u0627\u0643\u0646 \u062A\u062D\u062F\u062F\u0647 \u0625\u0636\u0627\u0621\u0629 \u0645\u0646 \u0627\u0644\u062E\u0644\u0641",
    ambient: 0.05,
    haze: 0.08,
    lights: [{ type: "rim", angle: 90, ...K(6500), intensity: 1.4 }, { type: "rim", angle: 200, ...K(6500), intensity: 0.8 }]
  },
  {
    id: "cyberpunk",
    en: "Neon cyberpunk",
    ar: "\u0646\u064A\u0648\u0646 \u0633\u0627\u064A\u0628\u0631\u0628\u0627\u0646\u0643",
    dEn: "Magenta one side, cyan the other \u2014 night city, music",
    dAr: "\u0645\u0627\u062C\u0646\u062A\u0627 \u0645\u0646 \u062C\u0647\u0629 \u0648\u0633\u0645\u0627\u0648\u064A \u0645\u0646 \u0627\u0644\u0623\u062E\u0631\u0649 \u2014 \u0645\u062F\u064A\u0646\u0629 \u0644\u064A\u0644\u064A\u0629 \u0648\u0645\u0648\u0633\u064A\u0642\u0649",
    ambient: 0.16,
    haze: 0.08,
    lights: [{ type: "neon", angle: 180, color: "#ff2bd6", intensity: 1.25 }, { type: "neon", angle: 0, color: "#22c8ff", intensity: 1.15 }]
  },
  {
    id: "goldenWindow",
    en: "Golden-hour window",
    ar: "\u0646\u0627\u0641\u0630\u0629 \u0627\u0644\u0633\u0627\u0639\u0629 \u0627\u0644\u0630\u0647\u0628\u064A\u0629",
    dEn: "Warm low sun through a window \u2014 nostalgia, romance",
    dAr: "\u0634\u0645\u0633 \u062F\u0627\u0641\u0626\u0629 \u0645\u0646\u062E\u0641\u0636\u0629 \u0645\u0646 \u0646\u0627\u0641\u0630\u0629 \u2014 \u062D\u0646\u064A\u0646 \u0648\u0631\u0648\u0645\u0627\u0646\u0633\u064A\u0629",
    ambient: 0.16,
    haze: 0.15,
    lights: [{ type: "window", x: 0.16, y: 0.24, size: 1.1, soft: 0.9, angle: 12, ...K(2500), intensity: 1.7 }, { type: "ring", x: 0.5, y: 0.5, size: 1.5, ...K(3e3), intensity: 0.3 }]
  },
  {
    id: "moonlight",
    en: "Moonlight night",
    ar: "\u0644\u064A\u0644\u0629 \u0645\u0642\u0645\u0631\u0629",
    dEn: "Cool blue key and soft dark \u2014 night scenes made by day",
    dAr: "\u0631\u0626\u064A\u0633\u064A\u0629 \u0632\u0631\u0642\u0627\u0621 \u0628\u0627\u0631\u062F\u0629 \u0648\u0638\u0644\u0627\u0645 \u0646\u0627\u0639\u0645 \u2014 \u0644\u064A\u0644 \u064A\u064F\u0635\u0648\u064E\u0651\u0631 \u0646\u0647\u0627\u0631\u0627\u064B",
    ambient: 0.05,
    lights: [{ type: "softbox", x: 0.68, y: 0.22, size: 0.8, soft: 1, color: "#6f9dff", intensity: 0.72 }, { type: "ring", x: 0.5, y: 0.5, size: 1.5, color: "#3f6dff", intensity: 0.26 }]
  },
  {
    id: "horror",
    en: "Horror under-light",
    ar: "\u0631\u0639\u0628 \u0645\u0646 \u0627\u0644\u0623\u0633\u0641\u0644",
    dEn: "Light from below, everything else dark",
    dAr: "\u0636\u0648\u0621 \u0645\u0646 \u0627\u0644\u0623\u0633\u0641\u0644 \u0648\u0643\u0644 \u0645\u0627 \u0639\u062F\u0627\u0647 \u0645\u0638\u0644\u0645",
    ambient: 0.03,
    lights: [{ type: "under", x: 0.5, y: 0.96, size: 0.6, soft: 0.8, color: "#d6ffb8", intensity: 1.2 }, { type: "neon", angle: 90, size: 1, color: "#3a5cff", intensity: 0.22 }]
  },
  {
    id: "campfire",
    en: "Campfire",
    ar: "\u0646\u0627\u0631 \u0627\u0644\u0645\u062E\u064A\u0645",
    dEn: "Warm flickering light from low in front",
    dAr: "\u0636\u0648\u0621 \u062F\u0627\u0641\u0626 \u0645\u062A\u0631\u0627\u0642\u0635 \u0645\u0646 \u0627\u0644\u0623\u0645\u0627\u0645 \u0648\u0627\u0644\u0623\u0633\u0641\u0644",
    ambient: 0.07,
    lights: [{ type: "under", x: 0.45, y: 0.98, size: 0.95, soft: 0.8, color: "#ff9a42", intensity: 1.5, anim: "flicker" }, { type: "ring", x: 0.5, y: 0.6, size: 1.2, color: "#ff8c2e", intensity: 0.3, anim: "flicker", speed: 0.7 }]
  },
  {
    id: "candlelit",
    en: "Candlelit dinner",
    ar: "\u0639\u0634\u0627\u0621 \u0639\u0644\u0649 \u0627\u0644\u0634\u0645\u0648\u0639",
    dEn: "Small warm practicals, soft flicker",
    dAr: "\u0645\u0635\u0627\u0628\u064A\u062D \u0635\u063A\u064A\u0631\u0629 \u062F\u0627\u0641\u0626\u0629 \u0648\u0631\u0639\u0634\u0629 \u0646\u0627\u0639\u0645\u0629",
    ambient: 0.05,
    lights: [{ type: "practical", x: 0.24, y: 0.82, size: 0.24, kelvin: 1900, intensity: 1.2, anim: "candle" }, { type: "practical", x: 0.78, y: 0.84, size: 0.24, kelvin: 1900, intensity: 1, anim: "candle", speed: 1.3 }]
  },
  {
    id: "police",
    en: "Police lights",
    ar: "\u0623\u0636\u0648\u0627\u0621 \u0627\u0644\u0634\u0631\u0637\u0629",
    dEn: "Red and blue taking turns from both sides",
    dAr: "\u0623\u062D\u0645\u0631 \u0648\u0623\u0632\u0631\u0642 \u0628\u0627\u0644\u062A\u0646\u0627\u0648\u0628 \u0645\u0646 \u0627\u0644\u062C\u0627\u0646\u0628\u064A\u0646",
    ambient: 0.12,
    lights: [{ type: "neon", angle: 180, color: "#ff2a2a", intensity: 1.5, anim: "police" }, { type: "neon", angle: 0, color: "#2f6bff", intensity: 1.6, anim: "police", speed: -1 }, { type: "ring", size: 1.5, x: 0.5, y: 0.5, color: "#7f95d8", intensity: 0.25 }]
  },
  {
    id: "tvGlow",
    en: "TV glow at night",
    ar: "\u0648\u0647\u062C \u0627\u0644\u062A\u0644\u0641\u0627\u0632 \u0644\u064A\u0644\u0627\u064B",
    dEn: "A flickering blue screen lighting the face",
    dAr: "\u0634\u0627\u0634\u0629 \u0632\u0631\u0642\u0627\u0621 \u0645\u062A\u0642\u0644\u0628\u0629 \u062A\u0636\u064A\u0621 \u0627\u0644\u0648\u062C\u0647",
    ambient: 0.05,
    lights: [{ type: "softbox", x: 0.5, y: 0.55, size: 0.6, soft: 1, color: "#5f98ff", intensity: 1.15, anim: "tv" }]
  },
  {
    id: "concert",
    en: "Concert stage",
    ar: "\u0645\u0633\u0631\u062D \u062D\u0641\u0644\u0629",
    dEn: "Coloured spots, haze and pulsing beats",
    dAr: "\u0628\u0642\u0639 \u0645\u0644\u0648\u0646\u0629 \u0648\u0636\u0628\u0627\u0628 \u0648\u0646\u0628\u0636",
    ambient: 0.1,
    haze: 0.25,
    lights: [{ type: "spot", x: 0.24, y: 0.25, size: 0.42, soft: 0.9, angle: 70, color: "#ff2bd6", intensity: 1.6, anim: "pulse" }, { type: "spot", x: 0.78, y: 0.25, size: 0.42, soft: 0.9, angle: 110, color: "#22c8ff", intensity: 1.6, anim: "pulse", speed: 1.5 }, { type: "neon", angle: 270, size: 1, color: "#7a3dff", intensity: 0.45 }]
  },
  {
    id: "product",
    en: "Product hero",
    ar: "\u0628\u0637\u0644 \u0627\u0644\u0645\u0646\u062A\u062C",
    dEn: "Top softbox and two strip rims \u2014 clean product edges",
    dAr: "\u0633\u0648\u0641\u062A \u0628\u0648\u0643\u0633 \u0639\u0644\u0648\u064A \u0648\u0634\u0631\u064A\u0637\u0627\u0646 \u0644\u0644\u062D\u0648\u0627\u0641 \u2014 \u062D\u0648\u0627\u0641 \u0645\u0646\u062A\u062C \u0646\u0638\u064A\u0641\u0629",
    ambient: 0.2,
    lights: [{ type: "top", x: 0.5, y: 0.12, size: 0.6, soft: 0.8, ...K(5600), intensity: 1.2 }, { type: "strip", x: 0.08, y: 0.5, angle: 0, ...K(6500), intensity: 0.9 }, { type: "strip", x: 0.92, y: 0.5, angle: 0, ...K(6500), intensity: 0.9 }]
  },
  {
    id: "storm",
    en: "Storm lightning",
    ar: "\u0628\u0631\u0642 \u0627\u0644\u0639\u0627\u0635\u0641\u0629",
    dEn: "Dark blue night with sudden flashes",
    dAr: "\u0644\u064A\u0644 \u0623\u0632\u0631\u0642 \u062F\u0627\u0643\u0646 \u0645\u0639 \u0648\u0645\u0636\u0627\u062A \u0645\u0641\u0627\u062C\u0626\u0629",
    ambient: 0.05,
    lights: [{ type: "softbox", x: 0.6, y: 0.1, size: 1.4, soft: 1, color: "#dce8ff", intensity: 1.5, anim: "lightning" }, { type: "ring", x: 0.5, y: 0.4, size: 1.4, color: "#7f9fdc", intensity: 0.34 }]
  }
];

// studio/packages/editor-core/src/layouts380.ts
var r4 = (x) => Math.round(x * 1e4) / 1e4, cl2 = (v, a, b) => Math.max(a, Math.min(b, v));
function fitBox(p, c, a, b, focus = [0.5, 0.5], zoom = 1) {
  let w = a.w || 1920, h = a.h || 1080, want = b.w * p.width / (b.h * p.height), cw = 1, ch = 1;
  w / h > want ? cw = h * want / w : ch = w / want / h, cw /= zoom, ch /= zoom;
  let l = cl2(focus[0] - cw / 2, 0, 1 - cw), t = cl2(focus[1] - ch / 2, 0, 1 - ch), k = Math.min(p.width / (w * cw), p.height / (h * ch));
  c.transform = { ...c.transform, crop: [r4(l), r4(t), r4(1 - cw - l), r4(1 - ch - t)], scale: r4(b.w * p.width / (w * cw * k)), x: r4(b.x - 0.5), y: r4(b.y - 0.5), rotation: 0 }, c.fillBg = null, c.placed = !0;
  for (let f of ["x", "y", "scale", "rotation"]) delete c.keyframes[f];
}
var visual = (p, c) => c.type === "media" && !c.adjust && ["video", "image"].includes(p.assets[c.asset]?.kind || ""), spineClips = (p) => {
  let s = spineOf(p);
  return s ? s.clips.filter((c) => visual(p, c)).sort((a, b) => a.start - b.start) : [];
}, end2 = (L) => L.reduce((m, c) => Math.max(m, clipEnd(c)), 0);
function motionClip(tpl, props, start, dur, name) {
  return textClip(name, start, { dur, name, motion: { tpl, props }, animIn: { type: "none", dur: 0 }, animOut: { type: "none", dur: 0 } });
}
function talkBroll(p, talk, pics, cuts, focus = [0.5, 0.35]) {
  let f = findClip(p, talk);
  if (!f || f.clip.type !== "media" || !pics.length) return 0;
  let c0 = f.clip, a = p.assets[c0.asset], s0 = c0.start, e0 = clipEnd(c0), len = e0 - s0;
  if (len < 3) return 0;
  let tall = p.height > p.width, n = Math.max(2, Math.min(pics.length * 2 + 1, Math.round(len / 2.8))), at = [s0];
  for (let i = 1; i < n; i++) {
    let want = s0 + len * i / n, b = want, d = 0.9;
    for (let x of cuts) Math.abs(x - want) < d && x > at[i - 1] + 1.2 && x < e0 - 1 && (d = Math.abs(x - want), b = x);
    at.push(Math.max(at[i - 1] + 0.8, b));
  }
  let ids = [talk];
  for (let x of at.slice(1)) {
    let s = split(p, ids[ids.length - 1], x);
    s && ids.push(s.id);
  }
  let ti = p.tracks.indexOf(f.track), tb = addTrack(p, "video", ti);
  tb.name = "Pictures";
  let k = 0;
  return ids.forEach((id, i) => {
    let g = findClip(p, id);
    if (!g) return;
    let c = g.clip, show = i % 2 === 1, whole = show && k % 3 === 2, half = tall ? { x: 0.5, y: 0.75, w: 1, h: 0.5 } : { x: 0.25, y: 0.5, w: 0.5, h: 1 }, other = tall ? { x: 0.5, y: 0.25, w: 1, h: 0.5 } : { x: 0.75, y: 0.5, w: 0.5, h: 1 }, full = { x: 0.5, y: 0.5, w: 1, h: 1 };
    if (fitBox(p, c, a, show && !whole ? half : full, focus, !show && i > 0 && i % 4 === 0 ? 1.18 : 1), !show) return;
    let pa = p.assets[pics[k % pics.length]];
    if (k++, !pa) return;
    let m = mediaClip(pa, c.start);
    m.dur = c.dur, m.muted = !0, pa.kind === "video" && pa.duration && pa.duration < m.dur && (m.speed = Math.max(0.25, pa.duration / m.dur)), fitBox(p, m, pa, whole ? full : other), tb.clips.push(m);
  }), k;
}
var SCREEN380 = (tall) => tall ? [[0.035, 0.285], [0.9, 0.325], [0.985, 0.6], [0.135, 0.655]] : [[0.215, 0.09], [0.76, 0.12], [0.8, 0.66], [0.25, 0.73]];
function onLaptop(p, name = "Laptop") {
  let sp = spineOf(p), L = spineClips(p);
  if (!sp || !L.length) return 0;
  let tall = p.height > p.width, q = SCREEN380(tall), aspect = 1.6;
  for (let c of L) {
    let a = p.assets[c.asset], w = a.w || 1920, h = a.h || 1080, cw = 1, ch = 1;
    w / h > aspect ? cw = h * aspect / w : ch = w / aspect / h, c.transform = { ...c.transform, crop: [r4((1 - cw) / 2), r4((1 - ch) / 2), r4((1 - cw) / 2), r4((1 - ch) / 2)], scale: 1, x: 0, y: 0, rotation: 0 }, c.fillBg = null, c.placed = !0;
    for (let f of ["x", "y", "scale", "rotation"]) delete c.keyframes[f];
    c.pin360 = { q };
  }
  let t = addTrack(p, "text", p.tracks.indexOf(sp) + 1);
  return t.name = name, t.clips.push(motionClip("dv-laptop", {}, 0, end2(L), name)), p.background = "#050506", L.length;
}
function videoInWords(p, id, words, color = "#3a0206") {
  let f = findClip(p, id);
  if (!f || f.clip.type !== "media") return !1;
  let c = f.clip, tr = f.track, ti = p.tracks.indexOf(tr), back = addTrack(p, "text", ti + 1);
  back.name = "Colour", back.clips.push(motionClip("bg-solid", { color }, c.start, c.dur, "Colour"));
  let w = textClip(words, c.start, { dur: c.dur, name: words.slice(0, 24), style: textStyle0({ font: "Anton", weight: 400, size: 0.3, color: "#ffffff", shadow: null, stretch: /[\u0590-\u08ff]/.test(words) ? 1.12 : p.height > p.width ? 1.6 : 2.1, fitW: 0.9, lineHeight: 1 }), animIn: { type: "none", dur: 0 }, animOut: { type: "none", dur: 0 } });
  w.keyframes = { scale: [{ t: 0, v: 0.94, ease: "linear" }, { t: c.dur, v: 1.12, ease: "linear" }] };
  let tw = addTrack(p, "text", ti);
  return tw.name = "Words", tw.clips.push(w), c.matte = { mode: "alpha", invert: !1 }, !0;
}

// studio/packages/editor-core/src/agent371.ts
var fail = (m) => {
  throw new Error(m);
}, num2 = (v, lo, hi, what) => {
  let n = typeof v == "string" && v.trim() ? +v : v;
  return (typeof n != "number" || !isFinite(n)) && fail(`${what} must be a number`), Math.min(hi, Math.max(lo, n));
}, opt = (v, lo, hi, what, d) => v == null ? d : num2(v, lo, hi, what), str = (v, max = 400) => String(v ?? "").slice(0, max), r3 = (n) => Math.round(n * 1e3) / 1e3, pick = (list, id, what) => list.find((x) => x.id === id) || list.find((x) => x.id.toLowerCase() === String(id).toLowerCase()) || fail(`There's no ${what} "${str(id, 40)}" \u2014 nooi_studio_catalog lists them`), mainTrack371 = (p) => {
  for (let i = p.tracks.length - 1; i >= 0; i--) if (p.tracks[i].kind === "video") return p.tracks[i];
  return null;
};
function refClip371(p, ref) {
  let s = String(ref ?? "").trim();
  s || fail("Say which clip (its id, its name, or its number on the main track)");
  let f = findClip(p, s);
  if (f) return f;
  if (/^\d+$/.test(s)) {
    let m = mainTrack371(p), c = m && [...m.clips].sort((a, b) => a.start - b.start)[+s - 1];
    if (c) return findClip(p, c.id);
  }
  let all = p.tracks.flatMap((t) => t.clips), n = s.replace(/^@/, "").toLowerCase(), hit = all.filter((c) => (c.name || "").toLowerCase() === n);
  return hit.length > 1 && fail(`${hit.length} clips are named "${s}" \u2014 use one's id: ${hit.map((c) => c.id).join(", ")}`), hit[0] ? findClip(p, hit[0].id) : fail(`There's no clip "${s}". On the timeline: ${all.slice(0, 40).map((c) => `${c.id} (${(c.name || "").slice(0, 20)})`).join(", ") || "nothing yet"}`);
}
var refTrack = (p, ref) => p.tracks.find((t) => t.id === ref) || p.tracks.find((t) => t.name.toLowerCase() === String(ref).toLowerCase()) || fail(`There's no track "${str(ref, 30)}" \u2014 there are ${p.tracks.map((t) => t.name).join(", ")}`), open = (t) => (t.locked && fail(`Track ${t.name} is locked by the user`), t);
function spot(p, kind, start, dur, e, skip = /* @__PURE__ */ new Set(), graphic = !1) {
  let free = (t) => t.kind === kind && !t.locked && !overlaps(t, start, start + dur, skip), main = mainTrack371(p), by = e.above ?? e.below;
  if (by != null && kind !== "audio") {
    let i = p.tracks.indexOf(refClip371(p, by).track), j = e.above != null ? i - 1 : i + 1, n = p.tracks[j];
    return n && free(n) && n !== main ? n : addTrack(p, kind, e.above != null ? i : i + 1);
  }
  if (e.track != null && !["main", "over"].includes(String(e.track))) {
    let t = open(refTrack(p, e.track));
    return t.kind !== kind && fail(`Track ${t.name} holds ${t.kind} clips, this is a ${kind} clip`), overlaps(t, start, start + dur, skip) && fail(`Track ${t.name} already has a clip between ${r3(start)} and ${r3(start + dur)} s`), t;
  }
  if (kind === "audio") return p.tracks.find(free) || addTrack(p, "audio");
  if (kind === "text") {
    let hits = (g) => p.tracks.flatMap((t, i) => t.kind === "text" && t.clips.some((c) => !skip.has(c.id) && c.start < start + dur - 1e-6 && c.start + c.dur > start + 1e-6 && !!c.motion === g) ? [i] : []), gs = hits(!0), ts = hits(!1), top = Math.min(...gs, ...graphic ? [] : ts, p.tracks.length), under = graphic ? Math.max(-1, ...ts) : -1, ok = p.tracks.filter((t, i) => i < top && i > under && free(t));
    if (ok.length) return ok[ok.length - 1];
    let first = p.tracks.findIndex((t) => t.kind === "text");
    return addTrack(p, "text", under >= 0 ? under + 1 : gs.length || ts.length ? top : Math.max(0, first));
  }
  return [...p.tracks].reverse().find((t) => t !== main && free(t)) || addTrack(p, "video");
}
var put = (p, t, c) => {
  let at = c.start;
  return addClip(p, c, t.id), Math.abs(c.start - at) > 0.05 && fail(`There's no room at ${r3(at)} s on ${t.name}`), c;
};
function place(c, e) {
  let pl = e.place || {};
  for (let k of ["x", "y"]) pl[k] != null && (c.transform[k] = num2(pl[k], -3, 3, k));
  pl.scale != null && (c.transform.scale = num2(pl.scale, 0.01, 20, "scale")), pl.rotation != null && (c.transform.rotation = num2(pl.rotation, -3600, 3600, "rotation")), e.opacity != null && (c.opacity = num2(e.opacity, 0, 1, "opacity")), e.as && (c.name = str(e.as, 60));
}
var easeOf = (v) => {
  if (v == null) return;
  if (Array.isArray(v) && v.length === 4 && v.every((x) => typeof x == "number" && isFinite(x))) return { bezier: v };
  let s = String(v);
  if (["linear", "easeIn", "easeOut", "easeInOut", "hold"].includes(s)) return s;
  let b = EASINGS[s];
  return b ? { bezier: b } : fail(`Unknown easing "${s.slice(0, 20)}" \u2014 linear, easeIn, easeOut, easeInOut, hold or a [x1, y1, x2, y2] curve`);
}, KF_RANGE = { x: [-3, 3], y: [-3, 3], scale: [0, 20], rotation: [-3600, 3600], opacity: [0, 1], volume: [0, 2], "style.letterSpacing": [-0.5, 2] };
function keys(c, points) {
  (!points || typeof points != "object") && fail('points: {scale: [[0, 1], [2, 1.3, "easeOut"]], x: [\u2026]}');
  for (let [k, list] of Object.entries(points)) {
    if (!KF_PROPS.includes(k) && !PARAM_COLORS.some((x) => "color." + x === k) && k !== "style.letterSpacing" && !/^fx\.\w+$/.test(k) && fail(`Can't animate "${k.slice(0, 30)}" \u2014 ${KF_PROPS.join(", ")}, color.<value>, fx.<effect id>, style.letterSpacing`), !Array.isArray(list) || !list.length) {
      delete c.keyframes[k];
      continue;
    }
    let [lo, hi] = KF_RANGE[k] || (k.startsWith("fx.") ? [0, 2] : [-1, 1]), out2 = list.slice(0, 400).map((q) => {
      Array.isArray(q) || fail(`${k}: each point is [second in the clip, value, easing]`);
      let [t, v, ez] = q, kf = { t: r3(num2(t, 0, c.dur, `${k} time`)), v: num2(v, lo, hi, `${k} value`) }, z = easeOf(ez);
      return z && (kf.ease = z), kf;
    });
    c.keyframes[k] = out2.sort((a, b) => a.t - b.t).filter((q, i, l) => !i || q.t > l[i - 1].t);
  }
}
var COL = /^#[0-9a-f]{3,8}$|^rgba?\([\d\s.,%]+\)$/i, colour = (v, what) => COL.test(String(v)) ? String(v) : fail(`${what} must be a colour like #FFCC00`);
function styleOf(o) {
  if (!o || typeof o != "object") return {};
  let s = o, out2 = {};
  for (let [k, v] of Object.entries(s)) switch (k) {
    case "stretch":
      out2.stretch = num2(v, 0.3, 4, "stretch");
      break;
    case "fitWidth":
      out2.fitW = v ? num2(v, 0.2, 1, "fitWidth") : 0;
      break;
    case "font":
      out2.font = str(v, 60).replace(/["'\\;{}]/g, "");
      break;
    case "size":
      out2.size = num2(v, 0.01, 1, "size");
      break;
    case "weight":
      out2.weight = num2(v, 100, 900, "weight");
      break;
    case "italic":
      out2.italic = !!v;
      break;
    case "color":
      out2.color = colour(v, "color");
      break;
    case "accent":
      out2.accent = v == null ? null : colour(v, "accent");
      break;
    case "accentFont":
      out2.accentFont = v == null ? null : str(v, 60).replace(/["'\\;{}]/g, "");
      break;
    case "align":
      out2.align = ["start", "center", "end"].includes(String(v)) ? v : fail("align: start, center or end");
      break;
    case "anchor":
      out2.anchor = v === "start" || v === "end" ? v : null;
      break;
    case "dir":
      out2.dir = ["auto", "rtl", "ltr"].includes(String(v)) ? v : "auto";
      break;
    case "lineHeight":
      out2.lineHeight = num2(v, 0.6, 3, "lineHeight");
      break;
    case "letterSpacing":
      out2.letterSpacing = num2(v, -0.5, 2, "letterSpacing");
      break;
    case "arc":
      out2.arc = num2(v, -1, 1, "arc");
      break;
    case "gradient":
      out2.gradient = Array.isArray(v) ? [colour(v[0], "gradient"), colour(v[1], "gradient")] : null;
      break;
    case "stroke":
    case "outline2":
      out2[k] = v ? { color: colour(v.color ?? "#000000", k), width: opt(v.width, 0, 0.1, k + " width", 6e-3) } : null;
      break;
    case "glow":
      out2.glow = v ? { color: colour(v.color ?? "#ffffff", "glow"), blur: opt(v.blur, 0, 0.3, "glow blur", 0.03) } : null;
      break;
    case "extrude":
      out2.extrude = v ? { color: colour(v.color ?? "#000000", "extrude"), depth: opt(v.depth, 0, 1, "depth", 0.12) } : null;
      break;
    case "shadow": {
      let q = v;
      out2.shadow = q ? { color: colour(q.color ?? "rgba(0,0,0,0.55)", "shadow"), blur: opt(q.blur, 0, 0.2, "shadow blur", 0.012), x: opt(q.x, -0.2, 0.2, "shadow x", 0), y: opt(q.y, -0.2, 0.2, "shadow y", 4e-3) } : null;
      break;
    }
    case "box": {
      let q = v;
      out2.box = q ? { color: colour(q.color ?? "#000000", "box"), opacity: opt(q.opacity, 0, 1, "box opacity", 0.6), pad: opt(q.pad, 0, 2, "box pad", 0.25), radius: opt(q.radius, 0, 1, "box radius", 0.2) } : null;
      break;
    }
    default:
      fail(`Unknown text style "${k.slice(0, 30)}"`);
  }
  return out2;
}
var animOf = (v, d) => {
  if (v == null) return d;
  let o = typeof v == "string" ? { type: v } : v;
  return { type: pick(TEXT_ANIMS, o.type ?? "none", "text animation").id, dur: opt(o.seconds ?? o.dur, 0, 5, "animation seconds", d.dur || 0.4) };
};
function change(p, c, e) {
  if (place(c, e), e.keyframes && keys(c, e.keyframes), c.type === "text") {
    if (e.text != null) {
      let own = c.name === c.text.slice(0, 24);
      c.text = str(e.text, 2e3), !c.motion && !e.as && own && (c.name = c.text.slice(0, 24));
    }
    if (e.template != null) {
      let t = pick(TEXT_TEMPLATES, e.template, "text template");
      c.template = t.id, c.style = textStyle0(t.style), c.animIn = { type: t.animIn, dur: 0.4 }, c.animOut = { type: t.animOut, dur: 0.3 };
    }
    e.style && Object.assign(c.style, styleOf(e.style)), e.anim_in != null && (c.animIn = animOf(e.anim_in, c.animIn)), e.anim_out != null && (c.animOut = animOf(e.anim_out, c.animOut)), (e.props || e.code != null || e.fonts || e.models) && (c.motion || fail(`${c.id} is a title \u2014 props and code are for motion graphics`), c.motion = { ...c.motion, props: { ...c.motion.props, ...e.props || {}, ...e.code != null ? { code: str(e.code, 6e4) } : {}, ...Array.isArray(e.fonts) ? { fonts: e.fonts.slice(0, 8).map((f) => str(f, 60)) } : {}, ...e.models ? { models: e.models } : {} } });
    return;
  }
  let sound = p.assets[c.asset]?.kind === "audio";
  if (e.volume != null && (c.volume = num2(e.volume, 0, 2, "volume")), e.muted != null && (c.muted = !!e.muted), e.fade_in != null && (c.fadeIn = num2(e.fade_in, 0, c.dur, "fade_in")), e.fade_out != null && (c.fadeOut = num2(e.fade_out, 0, c.dur, "fade_out")), !sound) {
    if (e.blend != null && (c.blend = BLEND_MODES.includes(String(e.blend)) ? e.blend : fail("blend: " + BLEND_MODES.join(", "))), e.crop != null && ((!Array.isArray(e.crop) || e.crop.length !== 4) && fail("crop: [left, top, right, bottom], each 0 to 0.95"), c.transform.crop = e.crop.map((v) => num2(v, 0, 0.95, "crop"))), e.flip_h != null && (c.transform.flipH = !!e.flip_h), e.flip_v != null && (c.transform.flipV = !!e.flip_v), e.choppy != null && (c.choppy = num2(e.choppy, 0, 30, "choppy") || void 0), e.motion_blur != null && (c.mblur = num2(e.motion_blur, 0, 1, "motion_blur")), e.color) for (let [k, v] of Object.entries(e.color))
      PARAM_COLORS.includes(k) || fail(`Unknown colour value "${k.slice(0, 20)}" \u2014 ${PARAM_COLORS.join(", ")}`), c.color[k] = num2(v, -1, 1, k);
    e.fit != null && fit(p, c, String(e.fit));
  }
}
function fit(p, c, how) {
  if (["fit", "fill", "blur"].includes(how) || fail("fit: fit, fill or blur"), c.fillBg = how === "blur" ? "blur" : null, how === "blur") return;
  let a = p.assets[c.asset], [l, t, r, b] = c.transform.crop, rw = p.width / ((a?.w || p.width) * (1 - l - r)), rh = p.height / ((a?.h || p.height) * (1 - t - b));
  c.transform.scale = how === "fill" ? Math.ceil(Math.max(rw, rh) / Math.min(rw, rh) * 1e3) / 1e3 : 1;
}
var SHAPED = /* @__PURE__ */ new Set(["media", "text", "graphic", "motion_code", "scene_3d"]), CODED = { motion_code: "code", scene_3d: "scene3d" };
function one(p, e) {
  let at = e.at == null ? null : num2(e.at, 0, 36e3, "at");
  switch (SHAPED.has(e.do) && at == null && e.do !== "media" && fail(`${e.do}: say when it starts (at, in seconds)`), e.do) {
    case "project": {
      if (e.name && (p.name = str(e.name, 80)), e.background != null && (p.background = colour(e.background, "background")), e.fps != null && (p.fps = num2(e.fps, 10, 120, "fps")), e.aspect != null) {
        ASPECTS.includes(String(e.aspect)) || fail("aspect: " + ASPECTS.join(", "));
        let s = frameSize(e.aspect, "1080p");
        p.width = s.w, p.height = s.h;
      }
      return {};
    }
    case "media": {
      let a = e.asset;
      (!a || !a.id || !a.src) && fail("media: which file?"), p.assets[a.id] || (p.assets[a.id] = structuredClone(a));
      let A2 = p.assets[a.id], still = A2.kind === "image", snd = A2.kind === "audio", c = mediaClip(A2, 0), full = still ? 1 / 0 : A2.duration || c.dur, sp = opt(e.speed, 0.1, 10, "speed", 1);
      c.in = still ? 0 : opt(e.trim_start, 0, Math.max(0, full - 0.05), "trim_start", 0), c.speed = sp;
      let room = (full - c.in) / sp, want = opt(e.length, 0.01, 36e3, "length", still ? 4 : room), loop = !!e.loop && !still && want > room + 0.05;
      c.dur = still || loop ? want : Math.min(want, room);
      let main = mainTrack371(p), over = snd || e.track === "over" || e.above != null || e.below != null || e.track != null && e.track !== "main";
      if (c.start = at ?? (snd || over ? 0 : main ? main.clips.reduce((m, x) => Math.max(m, clipEnd(x)), 0) : 0), change(p, c, e), loop) {
        let t = spot(p, snd ? "audio" : "video", c.start, want, e), ids = [], s = c.start, end3 = c.start + want;
        for (; end3 - s > 0.02 && ids.length < 400; ) {
          let d = structuredClone(c);
          d.id = ids.length ? uid("c") : c.id, d.start = s, d.dur = Math.min(room, end3 - s), d.fadeIn = ids.length ? 0 : c.fadeIn, d.fadeOut = end3 - (s + d.dur) > 0.02 ? 0 : c.fadeOut, put(p, t, d), ids.push(d.id), s = d.start + d.dur;
        }
        return { ids };
      }
      return over ? { ids: [put(p, spot(p, snd ? "audio" : "video", c.start, c.dur, e), c).id] } : ((!main || main.locked) && fail("The main video track is locked by the user"), addClip(p, c, main.id, overlaps(main, c.start, c.start + c.dur) ? "insert" : "free"), { ids: [c.id], ...want > room + 0.05 && !still ? { note: `the file is ${r3(full)} s long \u2014 the clip is ${r3(c.dur)} s` } : {} });
    }
    case "text": {
      str(e.text).trim() || fail("text: which words?");
      let t = pick(TEXT_TEMPLATES, e.template ?? "title", "text template"), c = textClip(str(e.text, 2e3), at, { dur: opt(e.length, 0.05, 36e3, "length", 3), style: textStyle0({ ...t.style, ...styleOf(e.style) }), template: t.id, animIn: { type: t.animIn, dur: 0.4 }, animOut: { type: t.animOut, dur: 0.3 } });
      return change(p, c, { ...e, template: null, style: null }), { ids: [put(p, spot(p, "text", c.start, c.dur, e), c).id] };
    }
    case "graphic":
    case "motion_code":
    case "scene_3d": {
      let code = CODED[e.do];
      code && !str(e.code).trim() && fail(e.do === "scene_3d" ? "scene_3d: write the code that builds the scene and returns how each moment is shot" : "motion_code: write the code that draws one frame");
      let c = textClip(str(e.as || e.name || (code ? code === "code" ? "Motion code" : "3D scene" : e.graphic), 60), at, { dur: opt(e.length, 0.05, 600, "length", 5), animIn: { type: "none", dur: 0 }, animOut: { type: "none", dur: 0 }, motion: { tpl: code || str(e.graphic, 60), props: { ...e.props || {}, ...code ? { code: str(e.code, 6e4), ...Array.isArray(e.fonts) ? { fonts: e.fonts.slice(0, 8).map((f) => str(f, 60)) } : {}, ...e.models ? { models: e.models } : {} } : {} } } });
      for (let a of e.assets || []) p.assets[a.id] || (p.assets[a.id] = structuredClone(a));
      return place(c, e), e.anim_in != null && (c.animIn = animOf(e.anim_in, c.animIn)), e.anim_out != null && (c.animOut = animOf(e.anim_out, c.animOut)), e.keyframes && keys(c, e.keyframes), { ids: [put(p, spot(p, "text", c.start, c.dur, e, void 0, !0), c).id] };
    }
    case "change":
      return { ids: (Array.isArray(e.clips) ? e.clips : [e.clip]).map((r) => {
        let f = refClip371(p, r);
        open(f.track);
        for (let a of e.assets || []) p.assets[a.id] || (p.assets[a.id] = structuredClone(a));
        return change(p, f.clip, e), f.clip.id;
      }) };
    case "move": {
      let f = refClip371(p, e.clip), c = f.clip;
      open(f.track);
      let s = at ?? c.start, main = mainTrack371(p), skip = /* @__PURE__ */ new Set([c.id]);
      if (e.position != null) {
        f.track !== main && fail("position is for clips on the main track \u2014 use at");
        let L = main.clips.filter((x) => x !== c).sort((a, b) => a.start - b.start), t0 = Math.min(...main.clips.map((x) => x.start));
        L.splice(Math.round(num2(e.position, 1, L.length + 1, "position")) - 1, 0, c);
        let t = t0;
        for (let x of L)
          x.start = t, t += x.dur;
        return main.clips = L, validTransitions(p), { ids: [c.id] };
      }
      let kind = f.track.kind, stay = e.track == null && e.above == null && e.below == null, to = f.track;
      return stay || (e.track === "main" ? (kind !== "video" && fail("Only videos and pictures go on the main track"), to = main) : to = spot(p, c.type === "text" ? "text" : kind, s, c.dur, e, skip, !!c.motion)), overlaps(to, s, s + c.dur, skip) && (to === main && fail(`The main track already has a clip between ${r3(s)} and ${r3(s + c.dur)} s \u2014 use position to change the order`), to = spot(p, kind, s, c.dur, {}, skip, !!c.motion)), to !== f.track && (f.track.clips = f.track.clips.filter((x) => x !== c), to.clips.push(c)), (to !== f.track || Math.abs(s - c.start) > EPS) && dropTransitions(p, c.id), c.start = snapFrame(s, p.fps), sortTrack(to), { ids: [c.id] };
    }
    case "trim": {
      let f = refClip371(p, e.clip), c = f.clip;
      open(f.track);
      let rip = e.close_gap !== !1 && f.track === mainTrack371(p);
      return e.trim_start != null && (c.type !== "media" && fail("trim_start is for videos and sounds"), slip(p, c.id, num2(e.trim_start, 0, 36e3, "trim_start") - c.in)), e.length != null && trim(p, c.id, "end", c.start + num2(e.length, 0.01, 36e3, "length"), rip), e.start != null && trim(p, c.id, "start", num2(e.start, 0, 36e3, "start"), rip), e.end != null && trim(p, c.id, "end", num2(e.end, 0, 36e3, "end"), rip), { ids: [c.id], note: `${r3(c.start)}\u2013${r3(clipEnd(c))} s` };
    }
    case "split": {
      at == null && fail("split: at which second?");
      let only = e.clip != null ? /* @__PURE__ */ new Set([refClip371(p, e.clip).clip.id]) : void 0, out2 = splitAt(p, at, only);
      return out2.length || fail(`Nothing to split at ${at} s`), { ids: out2.map((c) => c.id) };
    }
    case "remove": {
      let ids = (Array.isArray(e.clips) ? e.clips : [e.clip]).map((r) => {
        let f = refClip371(p, r);
        return open(f.track), f.clip.id;
      }), m = mainTrack371(p);
      return deleteClips(p, ids, e.close_gap == null ? ids.every((id) => m?.clips.some((c) => c.id === id)) : !!e.close_gap), { ids: [], note: `${ids.length} removed` };
    }
    case "remove_time": {
      let a = num2(e.from, 0, 36e3, "from"), b = num2(e.to, 0, 36e3, "to");
      return cutRange(p, a, b) || fail("remove_time: from must be before to"), { note: `${r3(b - a)} s taken out` };
    }
    case "speed": {
      let f = refClip371(p, e.clip);
      if (open(f.track), f.clip.type !== "media" && fail("speed is for videos and sounds"), e.ramp != null) {
        let r = pick(RAMPS, e.ramp, "speed ramp"), out2 = speedRamp(p, f.clip.id, r.curve, { smooth: 1 });
        return out2 || fail("This clip can't be ramped (reversed, frozen or too short)"), { ids: out2 };
      }
      return setSpeed(p, f.clip.id, num2(e.speed, 0.1, 10, "speed")), { ids: [f.clip.id], note: `now ${r3(f.clip.dur)} s` };
    }
    case "reverse": {
      let f = refClip371(p, e.clip);
      return open(f.track), f.clip.type !== "media" && fail("reverse is for videos"), f.clip.reverse = e.on == null ? !f.clip.reverse : !!e.on, { ids: [f.clip.id] };
    }
    case "freeze": {
      let f = refClip371(p, e.clip), c = freezeFrame(p, f.clip.id, at ?? clipEnd(f.clip) - 1 / p.fps, opt(e.length, 0.05, 60, "length", 2));
      return c || fail("That moment can't be frozen (outside the clip, or not a video)"), { ids: [c.id] };
    }
    case "duplicate": {
      let f = refClip371(p, e.clip), out2 = duplicate(p, [f.clip.id])[0];
      return out2 || fail("Couldn't copy it"), e.as && (out2.name = str(e.as, 60)), at != null && one(p, { do: "move", clip: out2.id, at, track: e.track, above: e.above, below: e.below }), { ids: [out2.id] };
    }
    case "detach_sound": {
      let c = detachAudio(p, refClip371(p, e.clip).clip.id);
      return c || fail("This clip has no sound of its own"), { ids: [c.id] };
    }
    case "keyframes": {
      let f = refClip371(p, e.clip);
      return open(f.track), keys(f.clip, e.points), { ids: [f.clip.id] };
    }
    case "motion": {
      let f = refClip371(p, e.clip), c = f.clip;
      open(f.track);
      let id = str(e.motion, 60);
      id.startsWith("ac:") || pick(MOTIONS, id, "motion");
      for (let k of ["x", "y", "scale", "rotation", "opacity"]) delete c.keyframes[k];
      return Object.assign(c.keyframes, id.startsWith("ac:") ? animateKeyframes(id.slice(3), c, { w: Math.min(1, c.transform.scale), h: Math.min(1, c.transform.scale) }) : motionKeyframes(id, c)), { ids: [c.id] };
    }
    case "effect": {
      let f = refClip371(p, e.clip), c = f.clip;
      open(f.track), c.type !== "media" && fail("Effects go on videos and pictures");
      let m = c, d = pick(EFFECTS, e.effect, "effect");
      if (m.effects = m.effects.filter((x) => x.type !== d.id), e.remove) return { ids: [c.id] };
      let params = BOX_EFFECTS.has(d.id) ? { amount: 1, x: 0.35, y: 0.35, w: 0.3, h: 0.3 } : { amount: effectAmount(d.id) };
      e.amount != null && (params.amount = num2(e.amount, 0, 2, "amount"));
      for (let [k, v] of Object.entries(e.params || {})) /^\w{1,20}$/.test(k) && ["number", "string", "boolean"].includes(typeof v) && (params[k] = typeof v == "string" ? v.slice(0, 40) : v);
      return m.effects.push({ id: uid("e"), type: d.id, enabled: !0, params }), { ids: [c.id] };
    }
    case "look": {
      let l = pick(LOOKS, e.look, "look");
      return { ids: (e.clip == null && e.clips == null ? (mainTrack371(p)?.clips || []).map((c) => c.id) : Array.isArray(e.clips) ? e.clips : [e.clip]).map((r) => {
        let f = refClip371(p, r);
        return open(f.track), f.clip.type !== "media" && fail("Looks go on videos and pictures"), f.clip.color = { ...color0(), ...l.set }, f.clip.id;
      }) };
    }
    case "transition": {
      let f = refClip371(p, e.clip);
      if (open(f.track), p.transitions = p.transitions.filter((x) => x.a !== f.clip.id), e.remove) return { ids: [f.clip.id] };
      let t = pick(TRANSITIONS, e.transition, "transition"), tr = addTransition(p, f.clip.id, t.id, opt(e.seconds, 0.05, 5, "seconds", TRANS_DUR[t.id] ?? 0.6));
      return tr || fail("A transition needs another clip starting where this one ends, on the same track"), { ids: [tr.id] };
    }
    case "marker":
      return { ids: [addMarker(p, at ?? 0, str(e.name, 60)).id] };
    case "beats":
      return Array.isArray(e.times) || fail("beats: times is a list of seconds"), p.beats = e.times.slice(0, 5e3).map((t) => r3(num2(t, 0, 36e3, "a beat"))).sort((a, b) => a - b), { note: `${p.beats.length} beats on the ruler` };
    case "track": {
      let t = refTrack(p, e.track);
      return e.muted != null && (t.muted = !!e.muted), e.hidden != null && (t.hidden = !!e.hidden), e.name && (t.name = str(e.name, 20)), e.duck != null && (t.duck = num2(e.duck, 0, 1, "duck")), {};
    }
    case "ducking": {
      let v = (Array.isArray(e.voice_tracks) ? e.voice_tracks : e.voice_tracks != null ? [e.voice_tracks] : []).map((r) => refTrack(p, r).id);
      return p.ducking = { enabled: e.on !== !1, amount: opt(e.amount, 0, 1, "amount", p.ducking.amount || 0.7), voiceTracks: v.length ? v : p.ducking.voiceTracks }, {};
    }
    case "layout": {
      let f = e.clip != null ? refClip371(p, e.clip) : null, c = f?.clip || (mainTrack371(p)?.clips || []).find((x) => x.type === "media" && p.assets[x.asset]?.kind !== "audio");
      (!c || c.type !== "media") && fail("layout: put a video on the main track first"), f && open(f.track);
      let k = String(e.layout || ""), had = new Set(p.tracks.flatMap((t) => t.clips.map((x) => x.id)));
      if (k === "laptop") onLaptop(p);
      else if (k === "words") videoInWords(p, c.id, str(e.text, 40) || "NOOI", e.color ? colour(e.color, "color") : void 0);
      else if (k === "speaker") {
        let pics = (Array.isArray(e.media) ? e.media : []).map(String).filter((i) => p.assets[i] && i !== c.asset);
        pics.length || fail("layout speaker: media is a list of the pictures or videos to show (ids from nooi_studio_read)"), talkBroll(p, c.id, pics, Array.isArray(e.cuts) ? e.cuts.map(Number).filter(Number.isFinite) : []) || fail("layout speaker: the clip is too short");
      } else fail("layout: laptop, words or speaker");
      return { ids: p.tracks.flatMap((t) => t.clips.map((x) => x.id)).filter((i) => !had.has(i)) };
    }
    case "captions": {
      (!Array.isArray(e.lines) || !e.lines.length) && fail("captions: lines is a list of {text, start, end}");
      let t = pick(TEXT_TEMPLATES, e.template ?? "caption", "text template"), look2 = styleOf(e.style), y = opt(e.y, -0.5, 0.5, "y", 0.3), tr = p.tracks.find((x) => x.name === "Captions" && x.kind === "text");
      if (tr && !tr.locked) {
        let gone = new Set(tr.clips.map((c) => c.id));
        tr.clips = [], p.transitions = p.transitions.filter((x) => !gone.has(x.a) && !gone.has(x.b));
      } else
        tr = addTrack(p, "text", 0), tr.name = "Captions";
      let ids = [];
      for (let l of e.lines.slice(0, 2e3)) {
        let s = num2(l.start, 0, 36e3, "a line's start"), n = num2(l.end, 0, 36e3, "a line's end");
        if (n <= s || !str(l.text).trim()) continue;
        let c = textClip(str(l.text, 300), s, { dur: n - s, style: textStyle0({ ...t.style, ...look2 }), template: t.id, animIn: { type: "none", dur: 0 }, animOut: { type: "none", dur: 0 } });
        c.transform.y = y, put(p, tr, c), ids.push(c.id);
      }
      return { ids };
    }
  }
  return fail(`Unknown edit "${str(e.do, 40)}" \u2014 nooi_studio_guide lists them`);
}
var EDITS371 = ["project", "media", "text", "graphic", "motion_code", "scene_3d", "captions", "change", "move", "trim", "split", "remove", "remove_time", "speed", "reverse", "freeze", "duplicate", "detach_sound", "keyframes", "motion", "effect", "look", "transition", "marker", "beats", "track", "ducking"];
function applyEdits371(p, edits, seed, strict = !0) {
  return withIds(seed, () => edits.map((e, i) => {
    try {
      let r = one(p, e);
      return { edit: i + 1, do: e.do, ...r };
    } catch (x) {
      let m = String(x.message || x);
      if (strict) throw Object.assign(new Error(`Edit ${i + 1} (${String(e.do).slice(0, 30)}): ${m}`), { edit: i + 1 });
      return { edit: i + 1, do: e.do, error: m };
    }
  }));
}
function applyOp371(p0, op, strict = !0) {
  let p = structuredClone(p0);
  if (seen371(p0, op.seed)) return { project: p0, done: [] };
  let done = applyEdits371(p, op.edits, op.seed, strict);
  follow(p0, p), linkComps(p0, p), noteEdits(p0, p), validTransitions(p);
  for (let t of p.tracks) sortTrack(t);
  return p.updatedAt = Date.now(), { project: p, done };
}
var seen371 = (p, seed) => p.tracks.some((t) => t.clips.some((c) => c.id.slice(1, 1 + seed.length) === seed)) || p.transitions.some((x) => x.id.includes(seed)) || p.markers.some((m) => m.id.includes(seed));
function describe371(p, o = {}) {
  let main = mainTrack371(p), box = (c) => ({ ...c.transform.x || c.transform.y ? { x: r3(c.transform.x), y: r3(c.transform.y) } : {}, ...c.transform.scale !== 1 ? { scale: r3(c.transform.scale) } : {}, ...c.transform.rotation ? { rotation: r3(c.transform.rotation) } : {}, ...c.opacity !== 1 ? { opacity: c.opacity } : {} }), cut = (v) => typeof v == "string" && v.length > 160 && !o.full ? v.slice(0, 160) + "\u2026" : v, one2 = (c) => ({
    id: c.id,
    name: c.name || "",
    start: r3(c.start),
    end: r3(clipEnd(c)),
    ...c.type === "media" ? { file: p.assets[c.asset]?.name || c.asset, kind: p.assets[c.asset]?.kind, ...c.in ? { trim_start: r3(c.in) } : {}, ...c.speed !== 1 ? { speed: c.speed } : {}, ...c.reverse ? { reversed: !0 } : {}, ...c.muted ? { muted: !0 } : c.volume !== 1 ? { volume: c.volume } : {}, ...c.effects.length ? { effects: c.effects.map((x) => x.type + " " + (x.params.amount ?? "")) } : {}, ...c.blend !== "normal" ? { blend: c.blend } : {}, ...c.fillBg ? { fit: "blur" } : {} } : c.motion ? { [c.motion.tpl === "code" ? "motion_code" : c.motion.tpl === "scene3d" ? "scene_3d" : "graphic"]: c.motion.tpl === "code" || c.motion.tpl === "scene3d" ? cut(c.motion.props.code) : c.motion.tpl, ...c.motion.tpl === "code" || c.motion.tpl === "scene3d" ? {} : { props: Object.fromEntries(Object.entries(c.motion.props).map(([k, v]) => [k, cut(v)])) } } : { text: c.text, template: c.template, font: c.style.font, size: c.style.size, color: c.style.color, in: c.animIn.type, out: c.animOut.type },
    ...box(c),
    ...Object.keys(c.keyframes).length ? { keyframes: Object.fromEntries(Object.entries(c.keyframes).map(([k, l]) => [k, (l || []).slice(0, o.full ? 400 : 12).map((q) => [q.t, r3(q.v)])])) } : {}
  });
  return {
    name: p.name,
    size: `${p.width}x${p.height}`,
    fps: p.fps,
    seconds: r3(duration(p)),
    background: p.background,
    tracks: p.tracks.map((t) => ({ track: t.name, kind: t.kind, ...t === main ? { main: !0 } : {}, ...t.muted ? { muted: !0 } : {}, ...t.hidden ? { hidden: !0 } : {}, ...t.locked ? { locked: !0 } : {}, clips: t.clips.map(one2) })).filter((t) => t.clips.length || t.main),
    note: "Tracks are listed from the top: a clip on an upper track is drawn over the ones under it.",
    transitions: p.transitions.map((x) => ({ after: x.a, transition: x.type, seconds: x.dur })),
    markers: p.markers.map((m) => ({ time: r3(m.t), name: m.name })),
    ...p.beats.length ? { beats: p.beats.length, first_beats: p.beats.slice(0, 8).map(r3) } : {},
    ...p.ducking.enabled ? { ducking: !0 } : {}
  };
}
export {
  ASPECTS,
  BLEND_MODES,
  EDITS371,
  EFFECTS,
  FONT_LIST,
  LOOKS,
  MOTIONS,
  PARAM_COLORS,
  RAMPS,
  TEXT_ANIMS,
  TEXT_TEMPLATES,
  TRANSITIONS,
  applyEdits371,
  applyOp371,
  beatTrack,
  clipEnd,
  describe371,
  duration,
  emptyProject,
  frameSize,
  layersAt,
  mainTrack371,
  migrate,
  refClip371,
  sourceTime,
  srcLimit
};
