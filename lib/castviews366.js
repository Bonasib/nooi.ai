// v366: several pictures of EVERY ready character. The 20 with a character sheet have ten clean pictures cut from it
// (public/cast/<id>/v-*.webp, made by scripts/castviews366.py). The others came with one portrait; the owner makes five more here
// from that portrait — the same person — on the site's picture engine (Characters → open one → "Make its other pictures", or all at
// once). A made picture is shown to everyone; one that doesn't look like them can be taken out or made again.
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { CAST273, castView273 } from "./cast273.js";
import { runEngine134 } from "./engine134.js";
import { MEDIA_DIR, publicUrl } from "./media.js";
import { col, save } from "./store.js";
import { requireUser } from "./auth.js";
import { isStaff } from "./admin.js";
const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public", "cast");
export const CUT366 = ["neutral", "threeq", "smile", "surprise", "closed", "ah", "front", "left", "back", "right"];
export const MAKE366 = {
  smile: ["4:3v", "a head-and-shoulders portrait, facing the camera with a big natural smile that shows the teeth"],
  threeq: ["4:3v", "a head-and-shoulders portrait, the head turned three-quarters to the side, a calm look past the camera"],
  surprise: ["4:3v", "a head-and-shoulders portrait, facing the camera, happily surprised: raised eyebrows, wide eyes, open mouth"],
  front: ["9:16", "a full-body picture from head to shoes, standing straight, facing the camera, arms relaxed, the whole body in the frame"],
  left: ["9:16", "a full-body picture from head to shoes, standing straight, seen exactly from the side, the whole body in the frame"] };
const rec = () => { const c = col("cast366", {}); c.made ||= {}; return c; };
const RUN = { on: false, id: "", key: "", left: 0, error: "" };
const has = (slug, f) => fs.existsSync(path.join(SRC, slug, f));
/** [[key, address], …] for one character */
export function views366(c) {
  if (c.kind === "sheet") return CUT366.filter((k) => has(c.slug, `v-${k}.webp`)).map((k) => [k, publicUrlOf(`/cast/${c.slug}/v-${k}.webp`)]);
  const m = rec().made[c.id] || {}; return Object.keys(MAKE366).filter((k) => m[k] && fs.existsSync(path.join(MEDIA_DIR, path.basename(m[k])))).map((k) => [k, m[k]]);
}
const publicUrlOf = (p) => String(process.env.PUBLIC_BASE_URL || "").replace(/\/$/, "") + p;
export const missing366 = (c) => (c.kind === "sheet" ? [] : Object.keys(MAKE366).filter((k) => !views366(c).some((v) => v[0] === k)));
export const words366 = (c, k) => `${MAKE366[k][1][0].toUpperCase() + MAKE366[k][1].slice(1)}. Exactly the same character as in the reference picture: ${c.who}, wearing ${c.outfit}. Keep the same face, age, hair and clothes. On a dark film set: a warm key light from one side, a coloured light on the edge of the hair and shoulders, soft haze and out-of-focus lights far behind, the camera close and level, no text, no other people.`;
async function makeAll(list) {
  if (RUN.on) return; Object.assign(RUN, { on: true, error: "", left: list.length }); let bad = 0;
  try { for (const [c, k] of list) { Object.assign(RUN, { id: c.id, key: k });
    try { const r = await runEngine134("image", { model: process.env.CAST366_MODEL || "mmimage", prompt: words366(c, k), aspect: MAKE366[k][0] === "9:16" ? "9:16" : "3:4", inputs: { iRef: castView273(c).face }, meta: { cast366: 1 } });
      const m = rec().made; (m[c.id] ||= {})[k] = publicUrl(path.basename(r.file)); save(); bad = 0;
    } catch (e) { RUN.error = String(e.message || e).slice(0, 200); console.warn("cast pictures:", c.slug, k, RUN.error); if (++bad >= 3) break; }
    RUN.left--; } } finally { Object.assign(RUN, { on: false, id: "", key: "" }); }
}
const staff = (req, res, next) => (isStaff(req.user) ? next() : res.status(403).json({ error: "Not allowed" }));
const state = () => ({ run: { ...RUN }, missing: CAST273.reduce((n, c) => n + missing366(c).length, 0) });
export function registerCastViews366(app) {
  app.get("/v1/cast/views", (req, res) => { res.set("Cache-Control", "no-cache"); res.json({ items: Object.fromEntries(CAST273.map((c) => [c.id, views366(c)])) }); });
  app.get("/v1/admin/cast366", requireUser, staff, (req, res) => res.json(state()));
  app.post("/v1/admin/cast366", requireUser, staff, (req, res) => {
    if (RUN.on) return res.status(409).json({ error: "The pictures are already being made.", errorAr: "الصور قيد الصنع الآن." });
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String) : null, keys = Array.isArray(req.body?.keys) ? req.body.keys.map(String) : null;
    const list = CAST273.filter((c) => c.kind !== "sheet" && (!ids || ids.includes(c.id))).flatMap((c) => (keys ? keys.filter((k) => MAKE366[k]) : missing366(c)).map((k) => [c, k]));
    if (list.length) makeAll(list); res.json({ n: list.length, ...state() }); });
  app.delete("/v1/admin/cast366", requireUser, staff, (req, res) => { const id = String(req.body?.id || ""), m = CAST273.some((c) => c.id === id) && rec().made[id]; if (m) { delete m[String(req.body?.key || "")]; save(); } res.json(state()); });
}
