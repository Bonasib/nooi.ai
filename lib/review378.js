// v378: send an edit to the client. The editor exports the video, the owner gets a link (/review/<token>), and whoever has the link
// watches it, writes notes on the exact moment (no account needed) and approves it. The notes come back into nooi Studio, where a tap
// goes to the moment and the agents can carry them out — the owner always starts that; a note is never run by itself.
//   POST /v1/review378 { project, title, url }        the owner's own file → { token }
//   GET  /v1/review378?project=                       the owner's links with their notes
//   PATCH /v1/review378/:token { note, done } · DELETE /v1/review378/:token
//   public: GET /v1/r378/:token · POST /v1/r378/:token { name, text, t, x, y } or { name, approve:true } · page /review/:token
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { col, save, user } from "./store.js";
import { MEDIA_DIR } from "./media.js";
import { moderate } from "./moderation.js";

const all = () => col("review378", {}), okT = (t) => /^[A-Za-z0-9_-]{20,40}$/.test(String(t || ""));
const bad = (en, ar, code = 400) => Object.assign(new Error(en), { code, errorAr: ar }), txt = (x, m) => String(x == null ? "" : x).replace(/[\u0000-\u0008\u000b-\u001f\u202a-\u202e\u2066-\u2069]/g, "").trim().slice(0, m);
const MAXL = 100, MAXN = 300, hits = new Map();
const slow = (ip, n = 30) => { const now = Date.now(), h = (hits.get(ip) || []).filter((t) => now - t < 600e3); if (h.length >= n) return true; h.push(now); hits.set(ip, h); if (hits.size > 5000) hits.delete(hits.keys().next().value); return false; };
const mine = (uid, t) => { const r = okT(t) && all()[t]; if (!r || r.owner !== uid) throw bad("That link isn't yours.", "هذا الرابط ليس لك.", 404); return r; };
const row = (t, r) => ({ token: t, project: r.project, title: r.title, url: r.url, at: r.at, seen: r.seen || 0, approved: r.approved || null, notes: r.notes });
export function dropReviews378(uid) { const A = all(); for (const [t, r] of Object.entries(A)) if (r.owner === uid) delete A[t]; }

export function registerReview378(app, requireUser) {
  const wrap = (fn) => (req, res) => { try { res.set("Cache-Control", "no-store"); res.json(fn(req, res)); } catch (e) { res.status(e.code >= 400 && e.code < 600 ? e.code : 500).json({ error: e.code ? e.message : "Something went wrong", ...(e.errorAr ? { errorAr: e.errorAr } : {}) }); } };
  const app378 = (req) => { if (req.user.viaToken) throw bad("Review links are made in the app.", "تُنشأ روابط المراجعة من التطبيق.", 403); };
  app.post("/v1/review378", requireUser, wrap((req) => { app378(req); const b = req.body || {}, U = user(req.user.uid), pub = (process.env.PUBLIC_BASE_URL || "").replace(/\/$/, ""), url = String(b.url || "").replace(pub, "").split("?")[0], name = path.basename(url);
    const own = (U.uploads || []).includes(name) || Object.values(U.jobs || {}).some((j) => String(j.url || "").split("?")[0].endsWith("/media/" + name));
    if (!/^\/media\/[A-Za-z0-9._-]+\.(mp4|webm|mov)$/i.test(url) || !own || !fs.existsSync(path.join(MEDIA_DIR, name))) throw bad("Export the video first.", "صدّر الفيديو أولاً.");
    const A = all(), list = Object.entries(A).filter(([, r]) => r.owner === req.user.uid); if (list.length >= MAXL) throw bad("You have 100 review links — delete an old one first.", "لديك 100 رابط مراجعة — احذف رابطاً قديماً أولاً.", 409);
    const t = crypto.randomBytes(18).toString("base64url"); A[t] = { owner: req.user.uid, project: txt(b.project, 40), title: txt(b.title, 80) || "Video", url, at: Date.now(), notes: [] }; save(); return row(t, A[t]); }));
  app.get("/v1/review378", requireUser, wrap((req) => ({ links: Object.entries(all()).filter(([, r]) => r.owner === req.user.uid && (!req.query.project || r.project === req.query.project)).map(([t, r]) => row(t, r)).sort((a, b) => b.at - a.at) })));
  app.patch("/v1/review378/:t", requireUser, wrap((req) => { app378(req); const r = mine(req.user.uid, req.params.t), n = r.notes.find((x) => x.id === (req.body || {}).note); if (!n) throw bad("That note is gone.", "هذه الملاحظة لم تعد موجودة.", 404); n.done = !!req.body.done; save(); return row(req.params.t, r); }));
  app.delete("/v1/review378/:t", requireUser, wrap((req) => { app378(req); mine(req.user.uid, req.params.t); delete all()[req.params.t]; save(); return { ok: true }; }));

  const pub = (req) => { const r = okT(req.params.t) && all()[req.params.t]; if (!r) throw bad("This link was removed.", "أُزيل هذا الرابط.", 404); return r; };
  const show = (r) => ({ title: r.title, url: r.url, at: r.at, approved: r.approved || null, notes: r.notes.map(({ id, name, text, t, x, y, at, done }) => ({ id, name, text, t, x, y, at, done })) });
  app.get("/v1/r378/:t", wrap((req) => { const r = pub(req); r.seen = (r.seen || 0) + 1; save(); return show(r); }));
  app.post("/v1/r378/:t", wrap((req) => { const r = pub(req), b = req.body || {}, name = txt(b.name, 40) || "Client";
    if (slow(req.ip)) throw bad("Too many notes at once — wait a few minutes.", "ملاحظات كثيرة دفعة واحدة — انتظر بضع دقائق.", 429);
    if (b.approve) { r.approved = { name, at: Date.now() }; save(); return show(r); }
    const text = txt(b.text, 600); if (!text) throw bad("Write the note first.", "اكتب الملاحظة أولاً."); if (moderate(text) || moderate(name)) throw bad("This note can't be sent.", "لا يمكن إرسال هذه الملاحظة.", 422);
    if (r.notes.length >= MAXN) throw bad("This video has 300 notes already.", "لهذا الفيديو 300 ملاحظة بالفعل.", 409);
    const k = (v) => (v == null || !Number.isFinite(+v) ? null : Math.min(1, Math.max(0, +v))); r.notes.push({ id: crypto.randomBytes(5).toString("hex"), name, text, t: Math.max(0, Math.min(36000, +b.t || 0)), x: k(b.x), y: k(b.y), at: Date.now(), done: false }); r.approved = null; save(); return show(r); }));
  app.get("/review/:t", (req, res) => { res.set({ "Cache-Control": "no-cache", "X-Robots-Tag": "noindex", "Referrer-Policy": "no-referrer" }); res.sendFile(path.resolve("public/review.html")); });
}
