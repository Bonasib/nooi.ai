// v287: the 3D World's scene studio on the server — two small things, the rest runs on the visitor's device:
//  · your library of AI-made 3D models (every model the AI makes for one of your worlds is kept, so the same thing in another
//    world is used again for free; a .glb you import is kept too) — on your account, removed with it;
//  · the words for "Make it real with AI": the camera move recorded in the World goes to Seedance 2.0 as its reference video
//    (@Video1) through Edit with words (lib/edit135.js: parts of up to 14 s, put back in place) — but the whole picture is made
//    real, not one change: the same layout, sizes, places and camera move, real materials, light and detail.
import fs from "fs";
import path from "path";
import { user, save } from "./store.js";
import { MEDIA_DIR } from "./media.js";
import { castWords134 } from "./extend134.js";

const MAX = 200;
const txt = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u001f<>{}]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
// only a .glb / .gltf that is on this server (a model the AI made, or one you uploaded)
function ownGlb(u) {
  const loc = String(u || "").replace((process.env.PUBLIC_BASE_URL || "").replace(/\/$/, ""), "");
  if (!/^\/media\/[A-Za-z0-9][A-Za-z0-9._-]{0,200}\.(glb|gltf)$/i.test(loc)) return null;
  return fs.existsSync(path.join(MEDIA_DIR, path.basename(loc))) ? loc : null;
}
export function registerWorld287(app, requireUser) {
  app.get("/v1/world/library", requireUser, (req, res) => { const L = user(req.user.uid).lib287 || []; res.json({ items: L.map((m) => ({ key: m.key, name: m.name, url: m.url, at: m.at })) }); });
  app.post("/v1/world/library", requireUser, (req, res) => {
    const b = req.body || {}, key = txt(b.key, 90).toLowerCase(), name = txt(b.name, 40) || "3D model", url = ownGlb(b.url);
    if (!key) return res.status(400).json({ error: "Missing key", errorAr: "المفتاح مفقود" });
    if (!url) return res.status(400).json({ error: "Only a .glb on this site can be kept", errorAr: "يمكن حفظ ملف ‎.glb موجود في الموقع فقط" });
    const U = user(req.user.uid), L = (U.lib287 = (U.lib287 || []).filter((m) => m.key !== key));
    L.unshift({ key, name, url, at: Date.now() }); U.lib287 = L.slice(0, MAX); save();
    res.json({ ok: true, items: U.lib287.length });
  });
  app.delete("/v1/world/library/:key", requireUser, (req, res) => { const U = user(req.user.uid), k = String(req.params.key || "").toLowerCase(); U.lib287 = (U.lib287 || []).filter((m) => m.key !== k); save(); res.json({ ok: true }); });
}

const said = (w) => String(w || "").trim().replace(/[.\s]+$/, "");
// the words for one part of the real film (the same shape as editWords135: @Image… after the customer's pictures, the part before)
export function renderWords287({ desc, part = 1, parts = 1, pics = 0, prev = false, chars }) {
  const cast = castWords134(chars), lines = [
    `Make @Video1 real: @Video1 is a rough 3D preview of a scene — ${said(desc)}.`,
    "Turn it into a real, photorealistic film. Keep exactly what @Video1 shows: every thing in the same place, at the same size and with the same shape and colour; the same camera position, framing and camera movement at the same moments; the same light direction and time of day.",
    "Replace the simple 3D shapes, flat colours and game-like look with real materials and textures, natural light and shadows, atmosphere, depth of field and fine detail. Whatever is meant to move (water, leaves, people, animals) moves naturally; nothing new is added and nothing is left out.",
    "The same length and the same moments as @Video1 from its first frame to its last — no cut, no new scene. No text, captions, subtitles or watermarks."
  ];
  if (pics) lines.push(`${Array.from({ length: pics }, (_, i) => "@Image" + (i + 1)).join(", ")} show${pics > 1 ? "" : "s"} how things really look — match ${pics > 1 ? "them" : "it"} exactly.`);
  if (cast.length) lines.push(`Characters: ${cast.join("; ")} — exactly as they look.`);
  if (prev) lines.push(`This is part ${part} of ${parts} of one film. @Image${pics + 1} is the last frame of the part before, made real: it looks exactly the same here — the same colours, materials and light.`);
  return lines.join("\n");
}
