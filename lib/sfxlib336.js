// v336: nooi's library of real sounds (cars, people, footsteps, hits, shots & aircraft, phones, bells, nature, spills, clocks,
// machines, clicks, breaks & tears, cameras, beeps, writing, zippers, home, ads & news). Each sound in lib/sfxcat336.js is made ONCE
// by the AI engine's sound-effects model and kept on this server; every customer then uses it free.
//  · GET  /v1/sfxlib                    the catalogue with the address of every sound already made
//  · POST /v1/sfxlib/:id/make           a signed-in customer asks for a sound not made yet (free for them; 40 an hour each)
//  · POST /v1/admin/sfxlib/make         staff: make every missing sound {ids?, force?}
// The jobs run under the site's own account (uid "local" = the owner), so nobody's credits are used.
import { col, save, user } from "./store.js";
import { requireUser } from "./auth.js";
import { isStaff } from "./admin.js";
import { createJob } from "./jobs.js";
import { SFXCAT336, SFXLIST336 } from "./sfxcat336.js";

const SYS = { uid: "local", email: "" };
const recs = () => col("sfxlib336", {});
const byId = new Map(SFXLIST336.map((x) => [x.id, x]));
const ASKED = new Map();   // uid → [times]

function view(lang) {
  const r = recs(); let ready = 0;
  const cats = SFXCAT336.map((g) => ({ cat: g.cat, en: g.en, ar: g.ar, items: g.items.map((x) => { const q = r[x.id] || {}; if (q.url) ready++;
    return { id: x.id, en: x.en, ar: x.ar, secs: x.secs, url: q.url || null, status: q.url ? "done" : q.status || "none" }; }) }));
  return { cats, ready, total: SFXLIST336.length, lang };
}

export async function makeSound336(id, force = false) {
  const x = byId.get(id); if (!x) throw Object.assign(new Error("No such sound"), { code: 404 });
  const r = recs(), q = r[id];
  if (!force && q && (q.url || (q.status === "rendering" && Date.now() - (q.at || 0) < 15 * 60e3))) return q;
  try {
    const job = await createJob(SYS, { kind: "sfx", prompt: x.prompt + ". Realistic, high quality sound effect, no music, no speech unless described.", count: 1, title: "Sound library · " + x.en, meta: { sfxlib336: id, secs336: x.secs } });
    r[id] = { status: "rendering", jobId: job.id, uid: SYS.uid, at: Date.now(), url: null, error: null };
  } catch (e) { r[id] = { status: "failed", at: Date.now(), error: String(e.message || e).slice(0, 200) }; }
  save(); return r[id];
}

// finished jobs → the sound's address
setInterval(() => { let ch = false;
  for (const [id, q] of Object.entries(recs())) { if (q.status !== "rendering") continue;
    const j = (user(q.uid || "local").jobs || {})[q.jobId];
    if (!j) { if (Date.now() - (q.at || 0) > 60e3) { q.status = "failed"; q.error = "The job was lost"; ch = true; } continue; }
    if (j.status === "done" && (j.url || j.resultUrl)) { const u = String(j.url || j.resultUrl), base = (process.env.PUBLIC_BASE_URL || "").replace(/\/$/, ""), m = /^\/media\/[A-Za-z0-9][A-Za-z0-9._-]*$/.exec(base && u.startsWith(base) ? u.slice(base.length) : u);
      if (m) { q.status = "done"; q.url = m[0]; q.error = null; ch = true; } }
    else if (j.status === "failed") { q.status = "failed"; q.error = String(j.errorDetail || j.error || "failed").slice(0, 200); ch = true; } }
  if (ch) save(); }, 4000).unref?.();

export function registerSfxLib336(app) {
  app.get("/v1/sfxlib", (req, res) => res.json(view(req.query.lang === "ar" ? "ar" : "en")));
  app.post("/v1/sfxlib/:id/make", requireUser, async (req, res) => {
    const id = String(req.params.id || ""); if (!byId.has(id)) return res.status(404).json({ error: "No such sound", errorAr: "لا يوجد صوت بهذا الاسم" });
    const q0 = recs()[id]; if (q0 && q0.url) return res.json(q0);
    if (!isStaff(req.user)) { const now = Date.now(), l = (ASKED.get(req.user.uid) || []).filter((t) => now - t < 3600e3);
      if (l.length >= 40) return res.status(429).json({ error: "Too many new sounds asked for — try again in a while.", errorAr: "طلبت أصواتاً جديدة كثيرة — حاول بعد قليل." });
      l.push(now); ASKED.set(req.user.uid, l); }
    try { res.json(await makeSound336(id, false)); } catch (e) { res.status(e.code || 500).json({ error: e.message }); }
  });
  app.post("/v1/admin/sfxlib/make", requireUser, async (req, res) => {
    if (!isStaff(req.user)) return res.status(403).json({ error: "Staff only" });
    const ids = Array.isArray(req.body?.ids) && req.body.ids.length ? req.body.ids.filter((x) => byId.has(x)) : SFXLIST336.map((x) => x.id);
    const force = !!req.body?.force, out = {};
    for (const id of ids) { const q = recs()[id]; if (!force && q && (q.url || q.status === "rendering")) { out[id] = q.status; continue; } out[id] = (await makeSound336(id, force)).status; }
    res.json({ started: Object.values(out).filter((s) => s === "rendering").length, out });
  });
}
