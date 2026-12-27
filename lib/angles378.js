// v378: Angles (nooi Studio) — one take on a tripod becomes a scene shot from several cameras. The same seconds of the video are made
// again from another camera position (the person, the words, the lips and the movements at the same moments), so the new shot can be
// cut in at its own place on the timeline over the video's own sound. It runs on Edit with words (lib/edit135.js) with these words
// instead of "change only this one thing": there the camera must stay, here only the camera moves.
export const ANGLES378 = {
  close: "a close-up of the main person's face and shoulders, eye level, shallow depth of field, the background softly out of focus",
  profile: "a side view: the main person seen in profile from their side, at eye level",
  over: "an over-the-shoulder view from behind the main person, their shoulder and hair large in the foreground, looking the way they look",
  top: "a high top-down view from above, looking straight down at the main person and what is around them",
  low: "a low angle from near the floor looking up at the main person",
  wide: "a wide view from further back that shows the whole room or place around the main person",
  hidden: "a view from behind something in the foreground (a plant, a shelf, a door frame), soft and out of focus at the edge of the picture, the main person sharp beyond it",
  window: "a view from outside through a window, the main person seen through the glass with soft reflections on it",
  hands: "a detail shot of the main person's hands and what they are holding or touching",
  // (v380) the simple editor's angles
  front: "a straight-on front view of the main subject at eye level",
  left34: "a three-quarter view from the main subject's front left, at eye level",
  right34: "a three-quarter view from the main subject's front right, at eye level",
  back: "a view from directly behind the main subject, seeing their back and what they are facing",
  high: "a high angle from well above eye level, looking down at the main subject",
  dutch: "an eye-level view with the camera tilted to one side, so the horizon is slanted",
  inside: "a view from inside the object the main person is using, looking out at them through its opening",
};
export const angle378 = (id) => (Object.prototype.hasOwnProperty.call(ANGLES378, String(id)) ? String(id) : null);
const tidy = (w) => String(w || "").trim().replace(/[.\s]+$/, "");
export function angleWords378({ id, note = "", part = 1, parts = 1, pics = 0, prev = false }) {
  const l = [
    `Film the same moment as @Video1 with a second camera: ${ANGLES378[id]}${tidy(note) ? ` — ${tidy(note)}` : ""}.`,
    "Only the camera position, framing and lens are different. The people are exactly the same people (face, hair, body, clothes), doing the same movements, gestures and lip movements at the same moments as in @Video1; the same place, objects, light, colours and time of day. What the first camera did not see is a natural continuation of the same place.",
    "One continuous shot for the whole length, starting and ending at the same moments as @Video1. No cut, no return to the first camera, nobody added. The same look and visual style (a photo stays a photo, an animation stays an animation). No new text, captions or watermarks.",
  ];
  if (prev) l.push(`This is part ${part} of ${parts} of the same shot. @Image${pics + 1} is the last frame of the part before: continue from the same camera position, framing and light.`);
  return l.join("\n");
}
// "Move the camera" in Edit with AI: the same rule — before, its own words told the engine to keep the camera where it was
export function cameraWords378({ change, part = 1, parts = 1, pics = 0, prev = false }) {
  const l = [`Edit @Video1 — only the camera moves: ${tidy(change)}.`,
    "Everything in front of the camera stays exactly as it is in @Video1: every person (face, hair, body, clothes) with the same movements, expressions and lip movements at the same moments; the place, the objects, the light and the colours. One continuous shot of the same length, no cut. The same visual style. No new text, captions or watermarks."];
  if (prev) l.push(`This is part ${part} of ${parts}. @Image${pics + 1} is the last frame of the part before: the camera goes on from there.`);
  return l.join("\n");
}
