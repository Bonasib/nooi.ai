// v289: errors on visitors' screens. Until now a script error in someone's browser (a phone that lacks a feature, a page drawn
// in an order nobody tested) left no trace: the server's log and Admin only saw the server. The page now reports each new error
// once (message, file:line, the first lines of the stack, the page it happened on, browser family) and this keeps them grouped:
// one row per kind of error with how many times, on which pages, first and last seen — never who it was (no account, no IP kept).
//   POST /v1/client-errors            anyone (signed in or not) · at most 20 reports per address in 10 minutes · body ≤ 4 KB
//   GET  /v1/admin/client-errors      owners and admins: the rows, newest first, and counts for the last hour / 24 h
//   DELETE /v1/admin/client-errors    owners and admins: clear the list (after a fix)
// The owners are emailed once (at most every 6 hours) when the last hour passes CLIENT_ERR_ALERT (default 40) reports.
import crypto from "crypto";
import { col, save } from "./store.js";
import { requireUser } from "./auth.js";
import { isStaff } from "./admin.js";
import { sendEmail } from "./email.js";

const KEEP = { rows: 300, days: 14 }, RATE = { n: 20, win: 10 * 60e3 }, ALERT = { gap: 6 * 3600e3 };
const store = () => col("clienterr289", { rows: {}, hours: {}, alertedAt: 0 });
const hits = new Map();   // address → [times] (memory only)
const hourKey = (t = Date.now()) => new Date(t).toISOString().slice(0, 13);
const owners = () => (process.env.ADMIN_EMAILS || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
const clip = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u0008\u000b-\u001f]/g, " ").slice(0, n);
// noise that says nothing we can act on: other sites' scripts (the browser hides their message), browser add-ons, a known
// harmless browser warning
const NOISE = /^(Script error\.?|ResizeObserver loop (limit exceeded|completed with undelivered notifications)\.?)$/i;
const ADDON = /^(chrome|moz|safari(-web)?|ms-browser)-extension:/i;
// one row per kind: numbers, ids and addresses in the message don't make a new kind; the place (file:line:column) does — the
// page is sent minified (v279), so many functions share a line and the column tells them apart (names are kept in the stack)
const norm = (m) => m.replace(/https?:\/\/\S+/g, "<url>").replace(/\b[0-9a-f]{8,}\b/gi, "<id>").replace(/\d+(\.\d+)?/g, "N");
const where = (s, st) => { const f = String(st || "").split("\n").map((l) => l.trim()).find((l) => /:\d+:\d+\)?$/.test(l)) || s || "";
  return f.replace(/^at\s+/, "").replace(/\?[^:)\s]*/, "").replace(/https?:\/\/[^/]+/, "").replace(/\)$/, "").slice(0, 160); };
const browser = (ua) => { ua = String(ua || "");
  const os = /iPhone|iPad|iPod/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Mac OS X/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : "?";
  const b = /Edg\//.test(ua) ? "Edge" : /SamsungBrowser/.test(ua) ? "Samsung" : /CriOS|Chrome\//.test(ua) ? "Chrome" : /FxiOS|Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "other";
  return b + " · " + os; };

function prune(S) {
  const old = Date.now() - KEEP.days * 864e5;
  for (const [k, r] of Object.entries(S.rows)) if (r.last < old) delete S.rows[k];
  const rows = Object.entries(S.rows); if (rows.length > KEEP.rows) rows.sort((a, b) => a[1].last - b[1].last).slice(0, rows.length - KEEP.rows).forEach(([k]) => delete S.rows[k]);
  const hOld = hourKey(Date.now() - 7 * 864e5); for (const k of Object.keys(S.hours)) if (k < hOld) delete S.hours[k];
}
function maybeAlert(S) {
  const n = S.hours[hourKey()] || 0, at = +process.env.CLIENT_ERR_ALERT || 40;
  if (n < at || Date.now() - (S.alertedAt || 0) < ALERT.gap || process.env.NOOI_STAGE === "1") return; S.alertedAt = Date.now();
  const top = Object.values(S.rows).sort((a, b) => b.last - a.last).slice(0, 3).map((r) => `• ${r.m} (${r.w || "?"}) ×${r.n}`).join("\n");
  const text = `nooi.ai: ${n} errors were reported from visitors' screens in the last hour.\n\n${top}\n\nAdmin → Security → Errors on visitors' screens has the full list.`;
  for (const to of owners()) sendEmail({ to, subject: "nooi.ai: errors on visitors' screens", text }).catch(() => {});
}
/** one report from a page (exported for tests) */
export function noteClientError(b, ua, ip) {
  const m = clip(b.m, 300).trim(), s = clip(b.s, 300), st = clip(b.st, 1500);
  if (!m || NOISE.test(m) || ADDON.test(s) || st.split("\n").some((l) => ADDON.test(l.trim().replace(/^at\s+(\S+\s+\()?/, "")))) return { ok: true, ignored: true };
  if (ip) { const now = Date.now(), h = (hits.get(ip) || []).filter((t) => now - t < RATE.win); if (h.length >= RATE.n) return { ok: false, rate: true }; h.push(now); hits.set(ip, h);
    if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < RATE.win)) hits.delete(k); }
  const S = store(), w = where(s + (b.l ? ":" + (+b.l || 0) + ":" + (+b.c || 0) : ""), st), k = crypto.createHash("sha1").update(norm(m) + "|" + w).digest("hex").slice(0, 16);
  const r = S.rows[k] || (S.rows[k] = { m, w, st, kind: b.k === "rejection" ? "rejection" : "error", n: 0, first: Date.now(), views: {}, browsers: {} });
  r.n++; r.last = Date.now(); r.m = m; r.st = st || r.st;
  const v = clip(b.v, 40) || "?"; r.views[v] = (r.views[v] || 0) + 1; const br = browser(ua); r.browsers[br] = (r.browsers[br] || 0) + 1;
  for (const o of [r.views, r.browsers]) { const e = Object.entries(o); if (e.length > 12) e.sort((a, b) => a[1] - b[1]).slice(0, e.length - 12).forEach(([x]) => delete o[x]); }
  const hk = hourKey(); S.hours[hk] = (S.hours[hk] || 0) + 1;
  prune(S); maybeAlert(S); save();
  return { ok: true };
}
export function clientErrorSummary() {
  const S = store(), now = Date.now(), hk = hourKey(), since = hourKey(now - 864e5);
  return { last1h: S.hours[hk] || 0, last24h: Object.entries(S.hours).filter(([k]) => k > since).reduce((s, [, n]) => s + n, 0),
    items: Object.entries(S.rows).map(([id, r]) => ({ id, ...r })).sort((a, b) => b.last - a.last).slice(0, 100), alertAt: +process.env.CLIENT_ERR_ALERT || 40 };
}
export function registerClientErrors289(app) {
  app.post("/v1/client-errors", (req, res) => {
    const b = req.body && typeof req.body === "object" ? req.body : {};
    if (JSON.stringify(b).length > 4096) return res.status(413).json({ error: "Too long" });
    const r = noteClientError(b, req.headers["user-agent"], req.ip || req.socket?.remoteAddress || "");
    res.status(r.rate ? 429 : 204).end();
  });
  app.get("/v1/admin/client-errors", requireUser, (req, res) => { if (!isStaff(req.user)) return res.status(403).json({ error: "Admins only" }); res.json(clientErrorSummary()); });
  app.delete("/v1/admin/client-errors", requireUser, (req, res) => { if (!isStaff(req.user)) return res.status(403).json({ error: "Admins only" });
    const S = store(); S.rows = {}; save(); res.json(clientErrorSummary()); });
}
