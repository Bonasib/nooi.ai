// v96: every choice on a create page reaches the engine.
// The field audit (each option changed one at a time, the engine's request compared) found that the Video page's Style,
// Camera move, Video type, Motion strength, "What to avoid" and voice-over line + voice, and the Images page's Style, were
// sent with each job but never told to any engine: only the words, length, shape and engine were (the Story page already
// writes its choices into each chapter's words). They now become plain
// English words after the prompt, for every engine (after the prompt is put into English; a voice-over line stays as
// written, in quotes, so it is spoken as typed). A voice-over also turns the video's sound on — a line can't be heard in a
// silent video. Jobs that write their own full prompt (sketch, Motion Control, Extend shot, storyboard parts) are left as
// they are; a long video split into parts gets the words in every part.
import { jobHooks } from "./jobs.js";
import { scriptLang, LANG_NAME } from "./speech160.js";

export const STYLE = {
  // Video page
  realistic: "Photorealistic live-action footage: real materials, natural light, real camera optics",
  cinematic: "Cinematic film look: anamorphic framing, rich contrast, filmic colour grade, shallow depth of field",
  anime: "Japanese anime style: cel shading, clean line art, expressive faces",
  anim3d: "3D animated feature-film style: stylised CG characters, soft global illumination",
  anim2d: "2D hand-drawn animation style: flat colours, clean outlines",
  clay: "Claymation stop-motion style: handmade clay figures with fingerprints, slightly stepped motion",
  comic: "Comic-book style: bold ink outlines, halftone shading, vivid flat colours",
  watercolor: "A hand-painted watercolor picture that gently moves: loose wet washes, pigment blooms, visible pencil lines, rough white paper showing at the edges, not a photo",
  vintage: "Old faded 16 mm home film: heavy grain, dust and scratches, light leaks, washed-out warm colours, dark rounded frame corners, slight gate weave",
  cyberpunk: "Cyberpunk style: neon-lit night, rain-slick streets, magenta and cyan glow",
  // Images page
  photo: "Photorealistic photograph: real materials, natural light, sharp detail",
  still: "Cinematic film still: anamorphic framing, filmic colour grade, shallow depth of field",
  render3d: "High-end 3D render: physically based materials, studio lighting",
  illustration: "Digital illustration: clean shapes, painterly shading",
  productshot: "Professional product photography: seamless studio background, softbox lighting, crisp reflections",
  concept: "Concept art: painterly, atmospheric, cinematic composition",
  portrait: "Portrait photograph: 85 mm lens, shallow depth of field, soft flattering light",
  // v205: the animation styles of the prompt box (Video and Images too) — plain descriptions of a look, no studio or character names
  an205paint: "Hand-painted storybook animation: soft painted backgrounds, gentle hand-drawn characters, warm natural light, calm nostalgic mood",
  an205chibi: "Chibi animation style: cute super-deformed characters with big heads, small bodies and huge sparkling eyes, soft pastel colours",
  an205felt: "Stop-motion with small needle-felted wool puppets: fuzzy wool fibres everywhere, bead eyes, yarn hair, felt sets on a miniature table, slightly stepped motion",
  an205paper: "Paper cut-out animation: layered coloured paper shapes with soft drop shadows and visible paper texture",
  an205pixel: "Pixel-art animation: crisp low-resolution pixels, a limited colour palette, retro 16-bit video-game look, every pixel a visible square block, no smooth lines",
  an205lowpoly: "Low-poly 3D world made only of big flat triangles: faceted heads and hair with hard polygon edges, flat-shaded colours, clean soft lighting, not a photo",
  an205toy: "Collectible vinyl toy style: glossy plastic figures with rounded simple shapes, studio product lighting",
  an205retro: "1930s rubber-hose cartoon style: bouncy black-and-white characters with pie-cut eyes, film grain and flicker",
  an205cel: "Cel-shaded 3D game style: bold outlines, two-tone flat shading, saturated colours",
  an205sketch: "Animated pencil sketch: graphite lines on paper, hand-drawn line wobble, loose cross-hatched shading",
  an205neon: "Neon line-art animation: glowing outlines on a dark background, vivid electric colours",
  an205oil: "A thick oil painting on canvas that moves: big swirling palette-knife brush strokes everywhere, faces and sky made of visible strokes of paint, not a photo",
};
export const CAMERA = {
  static: "Locked-off static camera, no camera movement",
  pan: "The camera pans slowly sideways across the scene",
  tilt: "The camera tilts slowly up the scene",
  dollyIn: "Slow dolly-in: the camera moves steadily toward the subject",
  dollyOut: "Slow dolly-out: the camera pulls back from the subject",
  zoomIn: "Smooth zoom in toward the subject",
  crashZoom: "A sudden fast crash zoom onto the subject",
  dollyZoom: "Dolly zoom (vertigo effect): the camera moves in while zooming out, the background stretches",
  orbit: "The camera orbits 360° around the subject",
  crane: "Crane shot: the camera rises upward, revealing the scene",
  aerial: "Aerial drone shot from high above",
  fpv: "FPV drone shot: fast, fluid, flying through the scene",
  bullet: "Bullet time: the action freezes while the camera sweeps around it",
  tracking: "Tracking shot: the camera follows the subject as it moves",
  handheld: "Handheld camera with a natural slight shake",
  truck: "The camera trucks sideways, gliding left or right alongside the subject",
  whip: "A fast whip pan with motion blur between moments",
  float: "A slow floating dreamlike camera drifting gently around the subject",
  lowpush: "A low-angle push-in looking up at the subject, heroic and powerful",
  spin: "A sweeping 360-degree orbit around the subject with the horizon turning behind",
  ramp: "Speed ramp: real-time action that slows into slow motion at the key moment, then speeds back up",
  shake: "A subtle micro camera shake, tense and alive",
};
export const TYPE = {
  ugc: "an authentic UGC social video filmed on a phone", ad: "a polished commercial", trailer: "a film trailer", music: "a music video",
  story: "a short film", explainer: "an explainer video", doc: "a documentary", reel: "a social media reel", product: "a product showcase",
  avatar: "a talking presenter video", realestate: "a real-estate walkthrough tour", food: "a food and recipe video",
};
// the Video page's voices (VOICE_PRESETS in the page)
const DIALECT = { msa: "Modern Standard Arabic", najdi: "Saudi Najdi Arabic", hijazi: "Saudi Hijazi Arabic", gulf: "Gulf Arabic", egy: "Egyptian Arabic", lev: "Levantine Arabic", enUS: "American English", enUK: "British English" };
const AGE = { child: "child's", teen: "teenage", young: "young adult", adult: "adult", mid: "middle-aged", senior: "older" };
const VOICES = { v1: ["najdi", "male", "mid", "deep"], v2: ["najdi", "female", "young", "warm"], v3: ["msa", "male", "adult", "narrator"], v4: ["hijazi", "female", "teen", "energetic"],
  v5: ["gulf", "male", "senior", "calm"], v6: ["egy", "female", "adult", "energetic"], v7: ["msa", "male", "child", "energetic"], v8: ["enUS", "female", "young", "warm"],
  v9: ["enUK", "male", "senior", "narrator"], v10: ["lev", "female", "young", "energetic"] };
export function voiceWords(id) {
  const v = VOICES[id]; if (!v) return "";
  const [d, g, a, t] = v; return `a ${t === "narrator" ? "narrator's" : t} ${AGE[a]} ${g} voice in ${DIALECT[d]}`;
}
export function motionWords(m) {
  const n = +m; if (!Number.isFinite(n) || (n > 40 && n < 61)) return "";   // the middle of the slider = the engine's own
  return n <= 20 ? "Very little motion: calm, almost still" : n <= 40 ? "Gentle, slow motion" : n <= 80 ? "Lively, energetic motion" : "Fast, intense, dynamic motion";
}
const clean = (s, n) => String(s || "").replace(/\s+/g, " ").trim().slice(0, n);
// the words each choice adds (exported for tests)
export function intentLines(kind, meta = {}, framed = false) {
  const out = [], st = framed ? null : STYLE[meta.style];   // (v113: a first / end frame sets the look — no style line then)
  if (kind === "video") {
    if (TYPE[meta.type]) out.push(`Made as ${TYPE[meta.type]}.`);
    if (st) out.push(st + ".");
    if (CAMERA[meta.camera]) out.push(CAMERA[meta.camera] + ".");
    if (CAMERA[meta.camera] && meta.camera !== "static" && meta.camI284 != null && isFinite(+meta.camI284)) { const v = +meta.camI284; if (v <= 35) out.push("Keep the camera move gentle and subtle."); else if (v >= 75) out.push("Make the camera move bold and pronounced."); }   // (v284: the move's intensity)
    const mw = motionWords(meta.motion); if (mw) out.push(mw + ".");
    if (meta.drama346) out.push("One episode of a vertical short drama: a strong hook in the first two seconds, emotional close-ups and expressive faces, cinematic drama lighting, tight pacing with clear story beats, the same people and look as the rest of the series; it ends on a tense cliffhanger moment.");   // v346
    else if (meta.greet342) out.push("A warm, heartfelt greeting film: the person is the hero of every moment, soft festive light, gentle joyful motion; the last seconds hold a calm frame with clean, empty space in the middle (the message is added there afterwards).");   // v342
    else if (meta.title157) out.push("A cinematic advert (a promo film): premium hero lighting, rich contrast, shallow depth of field, a slow, confident camera move; what the picture shows is the hero of every moment; the last seconds hold a calm hero frame with clean, empty space in the middle (the title is added there afterwards).");   // v157
    const vo = clean(meta.vo, 600).replace(/"/g, "”");
    if (vo) { const vw = voiceWords(meta.voice), vl = vw ? "" : LANG_NAME[scriptLang(vo)] || ""; out.push(`Voice-over${vl ? " in " + vl + ", never English" : ""}${vw ? ", spoken by " + vw : ""}: "${vo}"`); }   // (v160: a line in Arabic letters is said in Arabic)
  } else if (kind === "image" && st) out.push(st + ".");
  const neg = clean(meta.neg, 300); if (neg) out.push(`Avoid: ${neg.replace(/[.\s]*$/, "")}.`);
  return out;
}
// v155: only what the customer picked. The pages send their defaults with every job (the Video page "a short film", the
// cinematic look and a slow dolly-in; the Images page "photo"), also from Home where nobody saw them, and those words changed
// what was asked: a close-up of a cat came back as an anamorphic short film moving in. A page that says which of Type, Style
// and Camera were picked (meta.chosen155) gets only those; a job without it (an older page, an agent) keeps them as before.
export const picked155 = (m = {}) => (Array.isArray(m.chosen155) ? { ...m, ...Object.fromEntries(["type", "style", "camera"].filter((k) => !m.chosen155.includes(k)).map((k) => [k, undefined])) } : m);
const OWN_PROMPT = (m) => m.sketch || m.sk91 || m.sk94e || m.motion83 || m.extend94 || m.extend132 || m.edCmd || Array.isArray(m.shots) || m.words96;
// v136: the pictures set the look. The pages send a Style even when nobody picked one (the Video page "cinematic", the Images page
// "photo" — "Photorealistic photograph…"), and those words were added to every request — also to one with a reference picture of a
// cartoon, a 3D animation or a painting, so the engine made it photographic: "it doesn't keep the style of the picture". Now a
// picture given (a first / end frame, # pictures, an image's reference) sets the look: no Style words unless the customer picked a
// Style themselves (meta.styleChosen136), and the engine is told to keep the picture's visual style. Words that already name a
// style ("anime", "a watercolour", "كرتون") aren't overruled by a Style nobody picked either.
const REF_KEYS136 = { video: ["startImage", "vStart", "vEnd", "vRef1", "vRef2", "vRef3", "vRef4", "vRef5", "vRef6"], image: ["iRef", "iRef2", "iRef3", "iRef4", "chRef", "eRef"] };
export const pics136 = (b) => (REF_KEYS136[b && b.kind] || []).some((k) => (b.inputs || {})[k]);
export const NAMES_STYLE136 = /\b(anime|manga|cartoons?|animated|animation|pixar|disney|ghibli|3d (render|animation|animated|style|cartoon)|cgi|claymation|clay|stop[- ]motion|watercolou?rs?|oil painting|painting|painterly|pencil|sketch|comic|pixel[- ]art|low[- ]poly|illustration|illustrated|vector art|flat design|photo-?realistic|photorealism|photograph(ic)?|realistic|live[- ]action|cinematic|film still|noir|cyberpunk|vintage)\b|أنمي|كرتون|كارتون|رسوم متحركة|ثلاثي الأبعاد|ثري دي|صلصال|ألوان مائية|زيتية|كوميك|بكسل|واقعي|سينمائي|فوتوغرافي/i;
export const STYLE_MATCH136 = (kind, n = 1) => `Keep exactly the visual style of the reference ${n > 1 ? "pictures" : "picture"}: the same kind of image — a photo stays a photo, a cartoon or 2D animation stays a cartoon, a 3D animation stays 3D, a painting or drawing stays one — with the same rendering, line work, colours, light and level of detail${kind === "video" ? ", from the first frame to the last" : ""}.`;
jobHooks.before.push(async (u, body) => {
  if (!body || !["video", "image"].includes(body.kind) || !body.meta || OWN_PROMPT(body.meta)) return;
  const p = String(body.prompt || "").trim(); if (!p) return;   // an empty request is refused further on, nothing added
  const c155 = Array.isArray(body.meta.chosen155) ? body.meta.chosen155 : null;
  const fr = frames113(body), chosen = !!body.meta.styleChosen136 || !!(c155 && c155.includes("style")), pics = pics136(body);
  const noStyle = (body.kind === "video" && (fr.first || fr.end)) || (!chosen && (pics || NAMES_STYLE136.test(p)));
  const lines = intentLines(body.kind, picked155(body.meta), noStyle);
  // (a video's first / end frame says it in its own words — frameWords; the # pictures and an image's references here)
  const refs = body.kind === "video" ? REF_KEYS136.video.slice(3).filter((k) => (body.inputs || {})[k]).length : REF_KEYS136.image.filter((k) => (body.inputs || {})[k]).length;
  if (pics && !chosen && refs && !NAMES_STYLE136.test(p)) lines.push(STYLE_MATCH136(body.kind, refs));   // (words that name a style — "as an anime" — win)
  if (!lines.length) return;
  body.prompt = p.replace(/[.\s]*$/, ".") + "\n" + lines.join("\n");
  body.meta = { ...body.meta, words96: true, ...(clean(body.meta.vo, 600) ? { audio: true } : {}) };
});

// v113: a video made from a first frame (and/or to an end frame) says so first in its words. The engine got the picture as its
// first frame, but nothing in the words tied the video to it, and a style line ("2D hand-drawn animation…") pulled it away
// from the picture: the owner's video didn't follow the house in the first frame. Now the words say the video starts (ends) on
// that picture with its place, subject, composition, colours, light and look; the picture sets the look, so the page's Style
// is left out while a frame is set. Jobs that write their own words (sketch, Motion Control, Extend shot, storyboard parts)
// and the later parts of a long video (they start from the part before) are left as they are.
export const frames113 = (b) => { const i = b.inputs || {}; return { first: !!(i.startImage || i.vStart), end: !!i.vEnd }; };
const KEEP = "the same place, subject, people, composition, colours, light and visual style";
const KIND136 = " — the same kind of image: a photo stays a photo, a cartoon stays a cartoon, a 3D animation stays 3D";   // (v136)
export function frameWords(first, end, dur) {
  if (first && end) return `The video starts exactly on the first-frame picture and ends exactly on the end-frame picture${dur ? ` ${dur} seconds later` : ""}, with ${KEEP} as those pictures${KIND136}; everything moves smoothly and naturally from the first to the last.`;
  if (first) return `The video starts exactly on the first-frame picture and continues from it, with ${KEEP} as that picture${KIND136}; everything in it moves on naturally from there.`;
  if (end) return `The video ends exactly on the end-frame picture, with ${KEEP} as that picture${KIND136}; everything moves naturally toward it.`;
  return "";
}
const OWN113 = (m) => m.sketch || m.sk91 || m.sk94e || m.motion83 || m.extend94 || m.extend132 || m.edCmd || Array.isArray(m.shots);
jobHooks.before.push(async (u, body) => {
  if (!body || body.kind !== "video" || OWN113(body.meta || {}) || body.chainFrom || body.chainAfter || +body.meta?.part > 1 || body.meta?.frames113) return;
  const fr = frames113(body), w = frameWords(fr.first, fr.end, Math.round(+body.dur || 0)); if (!w) return;
  body.prompt = w + (String(body.prompt || "").trim() ? "\n" + String(body.prompt).trim() : "");
  body.meta = { ...(body.meta || {}), frames113: true };
});
