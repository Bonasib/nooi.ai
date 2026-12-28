// v380: Scenes from one take (nooi Studio) — a person films themselves once, anywhere, and each part of the recording becomes a shot of
// a film: another place, other clothes, other light, another camera — with the same performance (the movements, the hands, the eyes and
// the lips at the same moments) over the recording's own sound. It runs on Edit with words (lib/edit135.js), like Angles
// (lib/angles378.js); here the place, the clothes, the light and the camera change together, so the words say what may change and
// what never does. The page sends names from these lists, never words for the engine: the customer's own words come in the prompt.
import path from "path";
import fs from "fs";
import { ANGLES378 } from "./angles378.js";
import { MEDIA_DIR, publicUrl } from "./media.js";
import { FF, run132 } from "./long132.js";
import { uid } from "./store.js";
export const WORLDS380 = {
  launch: "a big product-launch stage: a dark hall, one huge softly glowing screen behind, the first rows of an audience lost in shadow",
  office: "a glass office high above a city, floor-to-ceiling windows with the skyline softly out of focus",
  bar: "a dim industrial lounge bar with a green velvet sofa, brick, warm bulbs and bottles glowing far behind",
  home: "a calm bright living room with linen curtains, trees outside the window and a framed picture on the wall",
  sea: "an open terrace above a turquoise sea, white stone and light wood, a bright sky",
  study: "a dark study at night: a leather armchair, bookshelves and one small brass lamp",
  lobby: "a modern headquarters lobby with a curved glass wall and a green park outside",
  meadow: "a wide green meadow under snowy mountains, wind moving through the grass",
  stage: "an empty theatre stage under a single spotlight, dust floating in the beam, the seats in the dark",
  palace: "a grand palace hall with gilded walls, tall windows and a polished wooden floor",
  desert: "a desert camp among golden dunes, a woven rug, cushions and small lanterns",
  majlis: "an elegant Saudi majlis: low sofas, carved wood, a patterned carpet and a brass coffee pot on the table",
  car: "the back seat of a classic car driving through a rainy neon city at night, lights sliding over the windows",
  studio: "a clean seamless studio, one soft colour from the floor to the wall",
  news: "a television news studio with a desk, a glowing screen wall and studio lights, no readable words on the screens",
  snow: "a wooden watchtower in a snowy pine forest at night, snow falling, one lantern burning",
  metro: "an empty underground train carriage at night with blue seats and moving lights outside",
  garden: "an evening garden party with strings of warm bulbs and guests far behind, softly out of focus",
  ship: "the bridge of a spaceship with white curved walls and a planet beyond the window",
};
export const OUTFITS380 = {
  suit: "a well-cut dark suit with an open collar", casual: "a beige overshirt over a white T-shirt", knit: "a soft knitted sweater", denim: "a blue denim shirt",
  thobe: "a crisp white Saudi thobe with a red-and-white shemagh", abaya: "an elegant embroidered black abaya", evening: "formal evening wear", coat: "a long heavy wool coat and a warm scarf", sport: "a clean modern tracksuit", resort: "a light patterned resort shirt",
};
export const LIGHTS380 = {
  golden: "low golden-hour sun from the side, long soft shadows", soft: "large soft window light, gentle contrast", low: "low-key light: most of the picture in shadow, one warm source shaping the face",
  neon: "coloured neon light, magenta on one side and cyan on the other", moon: "cool blue moonlight with a small warm lamp", studio: "polished studio light: a soft key, a clean rim light, a dark background",
};
export const LENSES380 = {   // what it was filmed on
  cine: "a cinema camera with a fast prime lens: shallow depth of field, natural skin texture, fine film grain, rich graded colour",
  film16: "16 mm film: visible grain, soft highlights, slightly faded colour", vhs: "an old home camcorder: soft picture, bleeding colour, a little noise", phone: "the front camera of a phone held in the hand, plain everyday light",
  paint: "a hand-painted 3D animated film: visible brush strokes, stylised proportions, bold shapes of colour and light", anime: "a modern hand-drawn anime film: clean lines, painted backgrounds",
};
export const MOVES380 = { push: "a slow push in toward the person", orbit: "a slow orbit around the person", hand: "a light handheld camera that breathes with the person", crane: "the camera rises slowly from low to high" };
const LISTS = { world: WORLDS380, outfit: OUTFITS380, light: LIGHTS380, lens: LENSES380, move: MOVES380, angle: ANGLES378 }, has = (o, k) => Object.prototype.hasOwnProperty.call(o, String(k));
/** the scene asked for, only with names from the lists (null: nothing asked) */
export function scene380(s) { if (!s || typeof s !== "object") return null; const out = {}; for (const [k, o] of Object.entries(LISTS)) if (s[k] && has(o, s[k])) out[k] = String(s[k]); return Object.keys(out).length || s.own ? out : null; }
const tidy = (w) => String(w || "").trim().replace(/[.\s]+$/, "");
/** the engine's words for one part of a scene. pics: the customer's pictures (@Image1…), like: the next picture is the same place from
 *  another scene of this film, prev: after them, the last frame of the part before */
export function sceneWords380(s, { note = "", part = 1, parts = 1, pics = 0, like = false, prev = false } = {}) {
  const L = [`Make @Video1 again as a shot of a film, with exactly the same performance.`], anim = s.lens === "paint" || s.lens === "anime";
  if (s.world) L.push(`The place is now ${WORLDS380[s.world]}. It is a real, deep space around the person: they sit or stand in it naturally, touch what is there, and its light falls on their face, hair and clothes.`);
  else L.push("The place stays the one in @Video1.");
  L.push(s.outfit ? `The main person now wears ${OUTFITS380[s.outfit]}.` : "Everyone wears what they wear in @Video1, unless the director's note says otherwise.");
  if (s.light) L.push(`Light: ${LIGHTS380[s.light]}.`);
  L.push(s.angle ? `Camera: ${ANGLES378[s.angle]}.` : "Camera: the same position and framing as @Video1."); if (s.move) L.push(`Camera move: ${MOVES380[s.move]}, one continuous shot.`);
  if (s.lens) L.push(`Filmed like ${LENSES380[s.lens]}.`);
  if (tidy(note)) L.push(`The director's note: ${tidy(note)}.`);
  L.push(`What never changes: ${anim ? "who the people are — drawn in this style, but clearly the same face, hair, age and body" : "the people are exactly the same people (face, hair, skin, age, body), with real skin"}. Every movement, gesture, hand, gaze, expression and lip movement happens at the same moment as in @Video1, for the whole length. Nobody is added unless the note asks for it. No cut inside the shot. No text, captions, logos or watermarks.`);
  if (pics) L.push(`Use ${Array.from({ length: pics }, (_, i) => "@Image" + (i + 1)).join(", ")} for the place, the clothes or the things ${pics > 1 ? "they show" : "it shows"}: exactly as in the picture. Never take a face from ${pics > 1 ? "them" : "it"}.`);
  if (like) L.push(`@Image${pics + 1} is another shot of the same film in this same place: the same room, furniture, colours, light and clothes, seen again.`);
  if (prev) L.push(`This is part ${part} of ${parts} of one shot. @Image${pics + (like ? 2 : 1)} is the last frame of the part before: go on from it — the same place, clothes, light and framing.`);
  return L.join("\n");
}
/** a clean frame from a finished scene, for the next one in the same place */
export async function frame380(file, at) { const name = uid() + "-sc.jpg", out = path.join(MEDIA_DIR, name); await run132(FF(), ["-y", "-v", "error", "-ss", Math.max(0, at).toFixed(2), "-i", file, "-frames:v", "1", "-q:v", "2", out], 60000); if (!fs.existsSync(out)) throw new Error("no frame"); return publicUrl(name); }
