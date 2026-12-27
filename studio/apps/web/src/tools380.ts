// (v380) The simple editor's tools, as data: what each one is called, the words and choices it offers, and which engine does it.
// `free` choices are drawn by the device at once (studio lights, camera moves on the picture, colours) and cost nothing; `ai` choices
// make the picked seconds again on the server (Edit with words, v135) and show their price first. `ex` names a moving example of the
// choice in nooi's own example clips (lib/ex365.json, /v1/examples365).
import { LIGHT_SETUPS, LOOKS } from "@nooi/editor-core";
import type { Free380 } from "@nooi/editor-core";
import { setupRig } from "@nooi/editor-core";

export type Tool380 = "light" | "camera" | "angle" | "look" | "place" | "person" | "outfit" | "view" | "brush" | "upscale" | "fps";
export interface Choice380 { id: string; en: string; ar: string; words?: [string, string]; ex?: [string, string]; free?: Free380 }
export interface ToolDef { id: Tool380; icon: string; en: string; ar: string; dEn: string; dAr: string; ex: [string, string]; new?: boolean
  modes: ("free" | "ai")[]; across?: boolean; min: number; max: number; free?: Choice380[]; ai?: Choice380[]; amount?: boolean; pics?: number; words?: boolean; need?: "words" | "choice" | "wordsOrPics" }
const w = (id: string, en: string, ar: string, words: [string, string], ex?: [string, string]): Choice380 => ({ id, en, ar, words, ex });
const f = (id: string, en: string, ar: string, free: Free380, ex?: [string, string]): Choice380 => ({ id, en, ar, free, ex });

const LIGHT_AI: Choice380[] = [
  w("golden", "Golden hour", "الساعة الذهبية", ["warm golden-hour sun low from one side, long soft shadows", "شمس ذهبية دافئة منخفضة من جانب واحد مع ظلال طويلة ناعمة"], ["light", "natural"]),
  w("studio", "Studio key", "إضاءة استوديو", ["a clean soft studio key light with a gentle fill", "إضاءة استوديو رئيسية ناعمة ونظيفة مع تعبئة خفيفة"], ["light", "studio"]),
  w("window", "Window light", "ضوء النافذة", ["soft daylight from a large window on one side", "ضوء نهار ناعم من نافذة كبيرة في جانب واحد"], ["light", "window"]),
  w("night", "Moonlit night", "ليلة مقمرة", ["night, cool blue moonlight, deep shadows", "ليل بضوء قمر أزرق بارد وظلال عميقة"], ["lightk", "cool"]),
  w("neon", "Neon split", "نيون بلونين", ["neon light, magenta from one side and cyan from the other", "ضوء نيون، أرجواني من جانب وسماوي من الجانب الآخر"], ["pal", "neon"]),
  w("fire", "Fire glow", "وهج النار", ["the flickering orange glow of a fire", "وهج برتقالي متراقص من نار مشتعلة"], ["light", "fire"]),
  w("noir", "Film noir", "نوار", ["hard low-key light with strong contrast, film noir", "إضاءة خافتة قاسية بتباين قوي على طريقة أفلام النوار"], ["light", "noir"]),
  w("side", "From the side", "من الجانب", ["one hard light from the side", "ضوء واحد قوي من الجانب"], ["lightdir", "side"]),
  w("back", "From behind", "من الخلف", ["a bright light from behind that draws a rim around the subject", "ضوء ساطع من الخلف يرسم حافة مضيئة حول الموضوع"], ["lightdir", "back"]),
  w("top", "From above", "من الأعلى", ["a single light from straight above", "ضوء واحد من الأعلى مباشرة"], ["lightdir", "top"]),
  w("silhouette", "Silhouette", "سيلويت", ["the subject almost in silhouette against a bright background", "الموضوع شبه ظل أمام خلفية ساطعة"], ["lightdir", "silhouette"]),
];
const CAM_AI: Choice380[] = [
  w("dollyIn", "Push in", "اقتراب", ["a slow push in toward the main subject", "تقترب ببطء نحو الموضوع الرئيسي"], ["move", "dollyIn"]),
  w("dollyOut", "Pull out", "ابتعاد", ["a slow pull out that shows more of the place", "تبتعد ببطء لتظهر المكان أكثر"], ["move", "dollyOut"]),
  w("orbit", "Orbit", "دوران حوله", ["a slow orbit around the main subject", "تدور ببطء حول الموضوع الرئيسي"], ["move", "orbit"]),
  w("crane", "Crane up", "رافعة للأعلى", ["a crane move rising up and looking slightly down", "ترتفع للأعلى مثل الرافعة وتنظر قليلاً للأسفل"], ["move", "crane"]),
  w("pan", "Pan", "مسح أفقي", ["a smooth pan to the right", "تلتفت بسلاسة إلى اليمين"], ["move", "pan"]),
  w("tilt", "Tilt up", "ميل للأعلى", ["a smooth tilt up", "تميل بسلاسة إلى الأعلى"], ["move", "tilt"]),
  w("tracking", "Tracking", "تتبّع", ["the camera travels beside the main subject at the same speed", "تسير بجانب الموضوع الرئيسي بنفس سرعته"], ["move", "tracking"]),
  w("truck", "Truck", "انزلاق جانبي", ["a slow sideways slide to the right", "تنزلق ببطء إلى اليمين"], ["move", "truck"]),
  w("dollyZoom", "Dolly zoom", "دولي زوم", ["a dolly zoom: the subject stays the same size while the background stretches", "دولي زوم: الموضوع بنفس الحجم والخلفية تتمدد"], ["move", "dollyZoom"]),
  w("handheld", "Handheld", "محمولة باليد", ["a gentle handheld camera with small natural movements", "كاميرا محمولة باليد بحركات طبيعية صغيرة"], ["move", "handheld"]),
  w("aerial", "Drone rise", "صعود درون", ["the camera rises like a drone and shows the place from above", "ترتفع مثل الدرون وتظهر المكان من الأعلى"], ["move", "aerial"]),
  w("static", "Hold still", "ثابتة", ["the camera is perfectly still on a tripod", "الكاميرا ثابتة تماماً على حامل"], ["move", "static"]),
];
const LOOK_AI: Choice380[] = [
  w("cinematic", "Cinematic", "سينمائي", ["a cinematic film with rich contrast", "فيلم سينمائي بتباين غني"], ["style", "cinematic"]), w("anime", "Anime", "أنمي", ["a hand-drawn anime film", "فيلم أنمي مرسوم باليد"], ["style", "anime"]),
  w("anim3d", "3D animation", "رسوم ثلاثية الأبعاد", ["a 3D animated film", "فيلم رسوم ثلاثي الأبعاد"], ["style", "anim3d"]), w("clay", "Clay", "صلصال", ["a claymation film", "فيلم صلصال"], ["style", "clay"]),
  w("comic", "Comic", "كوميكس", ["a comic book with ink lines", "قصة مصورة بخطوط حبر"], ["style", "comic"]), w("watercolor", "Watercolour", "ألوان مائية", ["a moving watercolour painting", "لوحة ألوان مائية متحركة"], ["style", "watercolor"]),
  w("oil", "Oil painting", "لوحة زيتية", ["a moving oil painting", "لوحة زيتية متحركة"], ["style", "an205oil"]), w("cyberpunk", "Cyberpunk", "سايبربانك", ["a neon cyberpunk film", "فيلم سايبربانك بالنيون"], ["style", "cyberpunk"]),
  w("vintage", "Vintage film", "فيلم قديم", ["a 1970s film with warm grain", "فيلم من السبعينات بحبيبات دافئة"], ["style", "vintage"]), w("pixel", "Pixel art", "بكسل", ["pixel art", "فن البكسل"], ["style", "an205pixel"]),
  w("felt", "Felt", "لباد", ["a stop-motion film made of felt", "فيلم من اللباد إطاراً بإطار"], ["style", "an205felt"]), w("sketch", "Pencil sketch", "رسم بالرصاص", ["a pencil sketch on paper", "رسم بالرصاص على ورق"], ["style", "an205sketch"]),
];
export const ANGLES_AI: Choice380[] = ([   // (the words are the server's: lib/angles378.js)
  ["front", "Front", "من الأمام", ["angle", "eye"]], ["left34", "¾ left", "¾ من اليسار"], ["right34", "¾ right", "¾ من اليمين"], ["profile", "From the side", "من الجانب"], ["back", "From behind", "من الخلف"],
  ["over", "Over the shoulder", "من فوق الكتف", ["angle", "ots"]], ["close", "Close-up", "قريبة", ["shot", "close"]], ["wide", "Wide", "واسعة", ["shot", "wide"]], ["low", "From below", "من الأسفل", ["angle", "low"]], ["high", "From high up", "من مكان مرتفع", ["angle", "high"]],
  ["top", "Straight down", "من الأعلى مباشرة", ["angle", "top"]], ["dutch", "Tilted", "مائلة", ["angle", "dutch"]], ["hands", "Hands and details", "اليدان والتفاصيل"], ["hidden", "From behind something", "من خلف شيء"], ["window", "Through a window", "من النافذة"],
] as [string, string, string, [string, string]?][]).map(([id, en, ar, ex]) => ({ id, en, ar, ex }));

export const TOOLS380: ToolDef[] = [
  { id: "light", icon: "lamp", en: "Relight", ar: "إضاءة جديدة", dEn: "Change the light and the mood of the shot", dAr: "غيّر ضوء اللقطة وجوّها", ex: ["lightdir", "side"], modes: ["free", "ai"], min: 0.5, max: 120, words: true,
    free: LIGHT_SETUPS.map((s) => f(s.id, s.en, s.ar, { rig: setupRig(s.id) })), ai: LIGHT_AI },
  { id: "camera", icon: "zoomIn", en: "Move the camera", ar: "تحريك الكاميرا", dEn: "Give a still shot a camera move", dAr: "أضف حركة كاميرا إلى لقطة ثابتة", ex: ["move", "orbit"], modes: ["free", "ai"], min: 0.5, max: 120, amount: true, words: true,
    free: [f("in", "Push in", "اقتراب", { move: "in" }, ["move", "dollyIn"]), f("out", "Pull out", "ابتعاد", { move: "out" }, ["move", "dollyOut"]), f("left", "To the left", "إلى اليسار", { move: "right" }), f("right", "To the right", "إلى اليمين", { move: "left" }), f("up", "Up", "إلى الأعلى", { move: "down" }), f("down", "Down", "إلى الأسفل", { move: "up" })], ai: CAM_AI },
  { id: "angle", icon: "angles", en: "Another angle", ar: "زاوية أخرى", dEn: "The same moment from a second camera", dAr: "اللحظة نفسها من كاميرا ثانية", ex: ["angle", "low"], modes: ["free", "ai"], min: 0.5, max: 60, words: true,
    free: [f("near", "Closer", "أقرب", { zoom: { scale: 1.3, x: 0, y: 0 } }), f("face", "Close-up", "لقطة قريبة", { zoom: { scale: 1.65, x: 0, y: 0 } }), f("detail", "Very close", "قريبة جداً", { zoom: { scale: 2.1, x: 0, y: 0 } })], ai: ANGLES_AI, need: "choice" },
  { id: "look", icon: "effects", en: "New look", ar: "مظهر جديد", dEn: "Colours for the shot, or a whole new style", dAr: "ألوان للقطة أو أسلوب جديد بالكامل", ex: ["style", "anime"], modes: ["free", "ai"], min: 0.5, max: 120, words: true,
    free: LOOKS.filter((l) => l.id !== "none").map((l) => f(l.id, l.en, l.ar, { color: l.set })), ai: LOOK_AI },
  { id: "place", icon: "home", en: "Change location", ar: "تغيير المكان", dEn: "The same people somewhere else", dAr: "الأشخاص أنفسهم في مكان آخر", ex: ["genre", "western"], modes: ["ai"], min: 2, max: 120, across: true, pics: 1, words: true, need: "wordsOrPics",
    ai: [w("paris", "Paris flat", "شقة في باريس", ["a cosy Paris apartment with the Eiffel Tower in the window", "شقة دافئة في باريس وبرج إيفل في النافذة"]), w("desert", "Desert camp", "مخيم صحراوي", ["a desert camp at sunset", "مخيم في الصحراء وقت الغروب"], ["genre", "western"]), w("office", "Glass office", "مكتب زجاجي", ["a modern glass office at night with city lights outside", "مكتب زجاجي حديث في الليل وأضواء المدينة في الخارج"]), w("sea", "Sea café", "مقهى على البحر", ["a sunny café terrace by the sea", "مقهى مشمس على البحر"]), w("snow", "Snowy street", "شارع ثلجي", ["a quiet street with snow falling", "شارع هادئ والثلج يتساقط"], ["atmo", "snow"]), w("space", "Space station", "محطة فضائية", ["the inside of a space station with Earth in the window", "داخل محطة فضائية والأرض في النافذة"], ["genre", "scifi"])] },
  { id: "person", icon: "users", en: "Swap a person", ar: "تبديل شخص", dEn: "Someone else, or a product, in the shot", dAr: "شخص آخر أو منتج مختلف في اللقطة", ex: ["cast", "neckolas"], modes: ["ai"], min: 2, max: 60, across: true, pics: 4, words: true, need: "wordsOrPics" },
  { id: "outfit", icon: "sticker", en: "Change the outfit", ar: "تغيير الملابس", dEn: "New clothes, same person", dAr: "ملابس جديدة والشخص نفسه", ex: ["era", "d1970"], modes: ["ai"], min: 2, max: 60, pics: 1, words: true, need: "wordsOrPics",
    ai: [w("suit", "Black suit", "بدلة سوداء", ["a black tailored suit", "بدلة سوداء مفصّلة"]), w("thobe", "White thobe", "ثوب أبيض", ["a white Saudi thobe and shemagh", "ثوب سعودي أبيض وشماغ"]), w("abaya", "Abaya", "عباية", ["an elegant black abaya with a light scarf", "عباية سوداء أنيقة مع طرحة خفيفة"]), w("denim", "Denim jacket", "جاكيت جينز", ["a denim jacket over a white T-shirt", "جاكيت جينز فوق قميص أبيض"]), w("knit", "Green knit", "كنزة خضراء", ["a cosy green knitted cardigan", "سترة صوف خضراء دافئة"]), w("seventies", "1970s", "السبعينات", ["1970s clothes in earth colours", "ملابس من السبعينات بألوان ترابية"], ["era", "d1970"])] },
  { id: "view", icon: "plus", en: "Add to the scene", ar: "إضافة إلى المشهد", dEn: "Something new in the picture", dAr: "شيء جديد في الصورة", ex: ["atmo", "embers"], modes: ["ai"], min: 2, max: 60, pics: 2, words: true, need: "wordsOrPics",
    ai: [w("rain", "Rain", "مطر", ["rain falling, wet reflections on the ground", "مطر يتساقط وانعكاسات على الأرض المبللة"], ["atmo", "rain"]), w("snow", "Snow", "ثلج", ["soft snow falling", "ثلج ناعم يتساقط"], ["atmo", "snow"]), w("fog", "Fog", "ضباب", ["thin fog in the background", "ضباب خفيف في الخلفية"], ["atmo", "fog"]), w("embers", "Embers", "جمر متطاير", ["glowing embers floating in the air", "جمر متوهج يطير في الهواء"], ["atmo", "embers"]), w("plants", "Plants and lamps", "نباتات ومصابيح", ["plants and warm lamps around the subject", "نباتات ومصابيح دافئة حول الموضوع"]), w("neonsign", "Neon sign", "لافتة نيون", ["a neon sign on the wall behind", "لافتة نيون على الجدار في الخلف"])] },
  { id: "brush", icon: "brush", en: "Brush", ar: "الفرشاة", dEn: "Paint over one thing and say what it becomes", dAr: "ظلّل شيئاً واحداً واكتب ماذا يصبح", ex: ["fx", "paint"], modes: ["ai"], min: 2, max: 60, pics: 1, words: true, need: "words",
    ai: [w("remove", "Remove it", "أزِله", ["remove it and show what is behind it", "أزِله وأظهر ما خلفه"]), w("red", "Make it red", "اجعله أحمر", ["make it bright red", "اجعله أحمر زاهياً"]), w("gold", "Make it gold", "اجعله ذهبياً", ["make it solid polished gold", "اجعله من الذهب المصقول"]), w("cat", "Turn it into a cat", "حوّله إلى قطة", ["turn it into a sleeping cat", "حوّله إلى قطة نائمة"]), w("flowers", "Turn it into flowers", "حوّله إلى زهور", ["turn it into a bunch of fresh flowers", "حوّله إلى باقة زهور طازجة"])] },
  { id: "upscale", icon: "sparkle", en: "Upscale", ar: "رفع الدقة", dEn: "A sharper, larger picture", dAr: "صورة أوضح وأكبر", ex: ["lens", "macro"], modes: ["ai"], min: 0.5, max: 600, across: true, ai: [{ id: "2x", en: "2× larger", ar: "أكبر مرتين" }, { id: "4x", en: "4× larger", ar: "أكبر 4 مرات" }], need: "choice" },
  { id: "fps", icon: "speed", en: "Smoother motion", ar: "حركة أنعم", dEn: "More frames every second", dAr: "إطارات أكثر في كل ثانية", ex: ["move", "tracking"], modes: ["ai"], min: 0.5, max: 600, across: true, ai: [{ id: "60", en: "60 fps", ar: "60 إطاراً" }, { id: "120", en: "120 fps", ar: "120 إطاراً" }], need: "choice" },
];
export const toolOf = (id: string) => TOOLS380.find((x) => x.id === id) || TOOLS380[0];

/** the ready examples: nooi's own clips with edits already on them, all made with the free choices. shots: [group, key] in ex365.json;
 *  edits: [tool, choice, shot number, from, to (shares of that shot)] */
export interface Example380 { id: string; en: string; ar: string; shots: [string, string][]; edits: [Tool380, string, number, number, number][] }
export const EXAMPLES380: Example380[] = [
  { id: "oldtown", en: "Old town at dusk", ar: "البلدة القديمة وقت الغروب", shots: [["shot", "wide"], ["shot", "medium"], ["shot", "close"]], edits: [["camera", "in", 0, 0, 1], ["light", "moonlight", 1, 0.1, 1], ["camera", "right", 1, 0.3, 1], ["look", "golden", 2, 0, 0.9]] },
  { id: "chef", en: "In the kitchen", ar: "في المطبخ", shots: [["type", "food"], ["type", "story"], ["type", "avatar"]], edits: [["look", "warm", 0, 0, 1], ["angle", "near", 0, 0.45, 1], ["light", "candlelit", 1, 0.1, 1], ["camera", "in", 2, 0, 1]] },
  { id: "launch", en: "Product launch", ar: "إطلاق منتج", shots: [["type", "product"], ["type", "ad"], ["type", "reel"]], edits: [["light", "product", 0, 0, 1], ["camera", "in", 0, 0.2, 1], ["look", "vivid", 1, 0, 1], ["light", "ringVlog", 2, 0.1, 0.9]] },
  { id: "west", en: "The long road", ar: "الطريق الطويل", shots: [["shot", "xwide"], ["genre", "western"], ["genre", "documentary"]], edits: [["camera", "out", 0, 0, 1], ["look", "teal", 1, 0, 1], ["light", "goldenWindow", 2, 0.1, 1], ["camera", "left", 2, 0.4, 1]] },
  { id: "night", en: "Night signal", ar: "إشارة ليلية", shots: [["genre", "scifi"], ["genre", "thriller"], ["genre", "musical"]], edits: [["light", "cyberpunk", 0, 0, 1], ["camera", "in", 0, 0.35, 1], ["light", "storm", 1, 0.1, 1], ["light", "concert", 2, 0, 1]] },
  { id: "portrait", en: "One face, four lights", ar: "وجه واحد وأربعة أضواء", shots: [["lightdir", "front"], ["lightdir", "side"]], edits: [["light", "rembrandt", 0, 0, 0.45], ["light", "cyberpunk", 0, 0.5, 1], ["light", "campfire", 1, 0, 0.5], ["look", "noir", 1, 0.55, 1]] },
];
