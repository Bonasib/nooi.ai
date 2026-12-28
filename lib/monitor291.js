// v291: Admin → Monitor. One page that says whether the whole site is well, and where it isn't:
//   · the server itself      — memory, processor load, how long requests wait (event-loop delay), disk, uptime
//   · errors on the server    — a crash or a request that ended in a 5xx, grouped by kind (what · where · route · how many)
//   · errors on visitors' screens (v289), failed jobs of the last 24 h grouped by why and engine, the AI services' status
//   · the code                — what GitHub reports: each deploy (the code checks passed, live check), the nightly suite
//                               (new failures, known, flaky), the live check every 15 minutes, the off-site backup
//   · backups                 — the server's own (deploy/backup.sh writes data/backup291.json) and the off-site copy GitHub keeps
// GitHub reports with a token both sides make from the deploy secrets (MONITOR_TOKEN, written into .env by the Deploy workflow);
// nothing is stored about visitors. Owners are emailed (at most every 6 h per kind) on a new crash, a suite with new failures,
// a failed deploy or a failed backup.
//   POST   /v1/monitor/report          GitHub only (Authorization: Bearer MONITOR_TOKEN)
//   GET    /v1/admin/monitor291        owners and admins
//   DELETE /v1/admin/monitor291/errors owners and admins (clear the server-error list after a fix)
import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import { monitorEventLoopDelay } from "perf_hooks";
import { col, save, allUsers, pgState388, SAVES } from "./store.js";
import { bucketState } from "./bucket388.js";
import { requireUser } from "./auth.js";
import { isStaff } from "./admin.js";
import { sendEmail } from "./email.js";
import { disk186 } from "./disk186.js";
import { publicStatus } from "./health.js";
import { clientErrorSummary } from "./clienterr289.js";

const store = () => col("monitor291", { errs: {}, hours: {}, gh: { deploy: [], suite: [], live: [], backup: [] }, alerted: {} });
const hourKey = (t = Date.now()) => new Date(t).toISOString().slice(0, 13);
const clip = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u0008\u000b-\u001f]/g, " ").slice(0, n);
const owners = () => (process.env.ADMIN_EMAILS || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
const ROOT = path.resolve(process.cwd());
const loop = (() => { try { const h = monitorEventLoopDelay({ resolution: 20 }); h.enable(); return h; } catch { return null; } })();
const T0 = Date.now();

// ---- alerts: at most once every 6 hours per kind, never from the preview copy
function alert(kind, subject, text) {
  const S = store(); if (process.env.NOOI_STAGE === "1" || Date.now() - (S.alerted[kind] || 0) < 6 * 3600e3) return; S.alerted[kind] = Date.now(); save();
  for (const to of owners()) sendEmail({ to, subject: "nooi.ai: " + subject, text: text + "\n\nAdmin → Monitor has the details." }).catch(() => {});
}

// ---- errors on the server
const norm = (m) => m.replace(/https?:\/\/\S+/g, "<url>").replace(/\b[0-9a-f]{8,}\b/gi, "<id>").replace(/\d+(\.\d+)?/g, "N");
// the first stack line in our own code (not node_modules / node internals), as path:line
const whereOf = (st) => { const ls = String(st || "").split("\n").map((l) => l.trim()).filter((l) => l.startsWith("at "));
  const own = ls.find((l) => l.includes(ROOT) && !l.includes("node_modules")) || ls[0] || "";
  const m = own.match(/\(?((?:file:\/\/)?[^()\s]+):(\d+):\d+\)?$/); if (!m) return "";
  return path.relative(ROOT, m[1].replace(/^file:\/\//, "")).replace(/^(\.\.\/)+/, "") + ":" + m[2]; };
const routeOf = (req) => { if (req.route && req.route.path) return (req.baseUrl || "") + req.route.path;
  return String(req.path || req.url || "").split("?")[0].replace(/\/[0-9a-f]{8,}(?=\/|$)/gi, "/:id").replace(/\/[a-z0-9]{12,}(?=\/|$)/gi, "/:id").slice(0, 120); };
/** kind: crash | rejection | 5xx (exported for tests) */
export function noteServerError(kind, err, extra = {}) {
  try {
    const S = store(), msg = clip(err && (err.message || err.error) || err, 300).trim() || "(no message)", st = clip(err && err.stack, 2000);
    const where = extra.where || whereOf(st), k = crypto.createHash("sha1").update(kind + "|" + (extra.route || "") + "|" + (extra.status || "") + "|" + norm(msg) + "|" + where).digest("hex").slice(0, 16);
    const fresh = !S.errs[k];
    const r = S.errs[k] || (S.errs[k] = { kind, m: msg, where, route: extra.route || "", status: extra.status || 0, method: extra.method || "", st, n: 0, first: Date.now() });
    r.n++; r.last = Date.now(); r.m = msg; if (st) r.st = st;
    const hk = hourKey(), h = S.hours[hk] || (S.hours[hk] = {}); const hkind = kind === "5xx" && (extra.status || 500) !== 500 ? "5xxOther" : kind; h[hkind] = (h[hkind] || 0) + 1;
    const old = Date.now() - 14 * 864e5; for (const [id, x] of Object.entries(S.errs)) if (x.last < old) delete S.errs[id];
    const rows = Object.entries(S.errs); if (rows.length > 200) rows.sort((a, b) => a[1].last - b[1].last).slice(0, rows.length - 200).forEach(([id]) => delete S.errs[id]);
    const hOld = hourKey(Date.now() - 7 * 864e5); for (const x of Object.keys(S.hours)) if (x < hOld) delete S.hours[x];
    save();
    if (fresh && (kind === "crash" || kind === "rejection")) alert("crash", "a new error on the server", `A new kind of error stopped some work on the server:\n\n${msg}\n${where}`);
    else if (kind === "5xx" && (h["5xx"] || 0) >= 30) alert("5xx", "server errors", `${h["5xx"]} requests ended in a server error (500) in the last hour. Latest: ${extra.route} — ${msg}`);
  } catch {}
}
// every answer that ends in 5xx is noted, with the route and the error the route gave (res.json({error}))
export function monitorMiddleware291(req, res, next) {
  const j = res.json.bind(res);
  res.json = (b) => { if (res.statusCode >= 500 && b && typeof b === "object" && (b.error || b.message)) res.locals.err291 = String(b.error || b.message); return j(b); };
  res.on("finish", () => { if (res.statusCode >= 500 && !res.locals.noted291) noteServerError("5xx", { message: res.locals.err291 || "HTTP " + res.statusCode }, { route: routeOf(req), status: res.statusCode, method: req.method, where: "" }); });
  next();
}
// the last handler: an error a route threw (or passed to next) is noted and answered as JSON, never Express's HTML page with a stack
export function errorHandler291(err, req, res, _next) {
  const status = err && err.status >= 400 && err.status < 600 ? err.status : err && err.type === "entity.too.large" ? 413 : 500;
  if (status >= 500) { noteServerError("5xx", err, { route: routeOf(req), status, method: req.method }); res.locals.noted291 = true; }
  if (res.headersSent) return;
  res.status(status).json({ error: status < 500 ? clip(err.message, 200) : "Something went wrong on the server — it has been recorded.", errorAr: status < 500 ? undefined : "حدث خطأ في الخادم — وتم تسجيله." });
}

// ---- jobs of the last 24 h
let jobsCache = { at: 0, v: null };
export function jobSummary291() {
  if (jobsCache.v && Date.now() - jobsCache.at < 30e3) return jobsCache.v;
  const since = Date.now() - 864e5, groups = {}; let made = 0, done = 0, failed = 0, stuck = 0;
  for (const [, u] of allUsers()) for (const j of Object.values(u.jobs || {})) {
    const t = +j.created || 0; if (t < since) continue; made++;
    if (j.status === "complete" || j.status === "done") done++;
    else if (j.status === "failed") { failed++; const model = String(j.payload?.model || j.kind || "?"), why = j.errorType || "other", k = why + "|" + model;
      const g = groups[k] || (groups[k] = { why, model, kind: j.kind, n: 0, last: 0, error: "", via: "" }); g.n++; if (t > g.last) { g.last = t; g.error = clip(j.error, 200); g.via = clip(j.prov, 80); } }
    else if (["queued", "rendering"].includes(j.status) && Date.now() - t > 3600e3) stuck++;
  }
  jobsCache = { at: Date.now(), v: { made, done, failed, stuck, groups: Object.values(groups).sort((a, b) => b.n - a.n).slice(0, 30) } };
  return jobsCache.v;
}

// ---- the server itself
function serverState() {
  const cpus = os.cpus().length || 1, [l1, l5] = os.loadavg(), mem = process.memoryUsage();
  return { cpus, load1: Math.round(l1 * 100) / 100, load5: Math.round(l5 * 100) / 100, memFreePct: Math.round(os.freemem() / os.totalmem() * 100), memTotalGb: Math.round(os.totalmem() / 1e8) / 10,
    rssMb: Math.round(mem.rss / 1e6), uptimeH: Math.round((Date.now() - T0) / 36e5 * 10) / 10, node: process.version, disk: disk186(),
    loopMs: loop ? Math.round(loop.percentile(99) / 1e6) : null, version: (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).version; } catch { return null; } })() };
}
// deploy/backup.sh writes data/backup291.json after each local backup
function localBackup() { try { return JSON.parse(fs.readFileSync(path.join(ROOT, "data", "backup291.json"), "utf8")); } catch { return null; } }

// ---- what GitHub reports
const KINDS = { deploy: 30, suite: 120, live: 96, backup: 30 };
export function noteReport291(b) {
  const kind = String(b.kind || ""); if (!KINDS[kind]) return { ok: false, error: "Unknown kind" };
  const S = store(), L = S.gh[kind] || (S.gh[kind] = []);
  const str = (v, n) => clip(v, n), arr = (v, n, f) => (Array.isArray(v) ? v.slice(0, n).map(f) : []);
  const r = { at: Date.now(), ok: !!b.ok, run: str(b.run, 200), sha: str(b.sha, 40).replace(/[^0-9a-f]/gi, ""), note: str(b.note, 300) };
  if (kind === "deploy") Object.assign(r, { checks: str(b.checks, 10), live: str(b.live, 10), ref: str(b.ref, 80) });
  if (kind === "live") Object.assign(r, { probs: arr(b.probs, 10, (x) => str(x, 200)), ms: +b.ms || 0 });
  if (kind === "backup") Object.assign(r, { bytes: +b.bytes || 0, mediaBytes: +b.mediaBytes || 0, media: !!b.media, keyId: str(b.keyId, 16), keep: +b.keep || 0 });
  if (kind === "suite") Object.assign(r, { runId: str(b.runId, 20), part: +b.part || 0, parts: +b.parts || 0, pass: +b.pass || 0, total: +b.total || 0,
    failed: arr(b.failed, 40, (x) => ({ s: +x.s || 0, name: str(x.name, 120), last: str(x.last, 240) })), known: arr(b.known, 60, (x) => +x || 0), flaky: arr(b.flaky, 60, (x) => +x || 0), healed: arr(b.healed, 60, (x) => +x || 0) });
  L.unshift(r); L.splice(KINDS[kind]); save();
  if (kind === "deploy" && !r.ok) alert("deploy", "a deploy failed", `The update ${r.sha.slice(0, 7)} didn't go live (${r.note || "see the run"}). The site keeps running the version before it.\n${r.run}`);
  if (kind === "suite" && r.failed.length) alert("suite", "new failures in the nightly checks", `Part ${r.part}: ${r.failed.map((f) => f.s + " " + f.name).join(", ")}\n${r.run}`);
  if (kind === "backup" && !r.ok) alert("backup", "the off-site backup failed", `${r.note || "see the run"}\n${r.run}`);
  return { ok: true };
}
// the nightly suite comes in 10 parts: put the parts of each run together, newest run first
function suiteRuns() {
  const runs = {}; for (const r of store().gh.suite || []) { const id = r.runId || r.run; const x = runs[id] || (runs[id] = { runId: id, run: r.run, sha: r.sha, at: r.at, parts: {} }); if (!x.parts[r.part]) x.parts[r.part] = r; x.at = Math.max(x.at, r.at); }
  return Object.values(runs).sort((a, b) => b.at - a.at).slice(0, 7).map((x) => { const P = Object.values(x.parts);
    return { runId: x.runId, run: x.run, sha: x.sha, at: x.at, partsIn: P.length, parts: Math.max(0, ...P.map((p) => p.parts)), pass: P.reduce((s, p) => s + p.pass, 0), total: P.reduce((s, p) => s + p.total, 0),
      failed: P.flatMap((p) => p.failed).sort((a, b) => a.s - b.s), known: P.flatMap((p) => p.known).sort((a, b) => a - b), flaky: P.flatMap((p) => p.flaky).sort((a, b) => a - b), healed: P.flatMap((p) => p.healed).sort((a, b) => a - b) }; });
}

// ---- the lights: one line per area, ok · warn · bad, with what to do
function lights(v) {
  const L = [], add = (key, state, en, ar) => L.push({ key, state, en, ar }), H = 3600e3, D = 864e5, ago = (t) => Date.now() - (t || 0);
  const e = v.serverErrors, d = v.server.disk;
  add("server", e.last1h.crash + e.last1h.rejection > 0 ? "bad" : e.last1h["5xx"] >= 10 ? "warn" : "ok",
    e.last1h.crash + e.last1h.rejection > 0 ? `${e.last1h.crash + e.last1h.rejection} crash(es) in the last hour — see "Errors on the server".` : e.last1h["5xx"] ? `${e.last1h["5xx"]} server error(s) in the last hour.` : "No server errors in the last hour.",
    e.last1h.crash + e.last1h.rejection > 0 ? `${e.last1h.crash + e.last1h.rejection} انهيار في آخر ساعة — انظر «أخطاء الخادم».` : e.last1h["5xx"] ? `${e.last1h["5xx"]} خطأ خادم في آخر ساعة.` : "لا أخطاء في الخادم في آخر ساعة.");
  add("disk", !d ? "warn" : d.pct >= 90 ? "bad" : d.pct >= 85 ? "warn" : "ok", d ? `Disk ${d.pct}% full · ${d.freeGb} GB free.` : "Disk size unknown.", d ? `القرص ممتلئ ${d.pct}% · ${d.freeGb} غ.ب متاحة.` : "حجم القرص غير معروف.");
  const s = v.server, busy = s.load5 / s.cpus;
  add("load", s.memFreePct < 6 || busy >= 2 || (s.loopMs || 0) >= 500 ? "bad" : s.memFreePct < 12 || busy >= 1.2 || (s.loopMs || 0) >= 200 ? "warn" : "ok",
    `Processor ${Math.round(busy * 100)}% busy · memory ${s.memFreePct}% free · requests wait up to ${s.loopMs ?? "?"} ms.`, `المعالج مشغول ${Math.round(busy * 100)}% · الذاكرة متاحة ${s.memFreePct}% · تنتظر الطلبات حتى ${s.loopMs ?? "?"} ملّي ثانية.`);
  const down = Object.entries(v.engines).filter(([, st]) => ["down", "degraded"].includes(st)).map(([k]) => k);
  add("engines", down.length ? "warn" : "ok", down.length ? `AI services not answering: ${down.join(", ")}.` : "Every connected AI service answers.", down.length ? `خدمات ذكاء لا تستجيب: ${down.join("، ")}.` : "كل خدمات الذكاء المتصلة تستجيب.");
  const c = v.visitors; add("visitors", c.last1h >= c.alertAt ? "bad" : c.last1h >= 5 ? "warn" : "ok", `${c.last1h} error(s) on visitors' screens in the last hour · ${c.last24h} in 24 h.`, `${c.last1h} خطأ على شاشات الزوّار في آخر ساعة · ${c.last24h} في 24 ساعة.`);
  const j = v.jobs, rate = j.made ? j.failed / j.made : 0;
  add("jobs", j.failed >= 5 && rate > 0.3 ? "bad" : j.stuck || (j.failed >= 3 && rate > 0.15) ? "warn" : "ok", `${j.made} made in 24 h · ${j.failed} failed (${Math.round(rate * 100)}%)${j.stuck ? ` · ${j.stuck} waiting over an hour` : ""}.`, `${j.made} عملاً في 24 ساعة · فشل ${j.failed} (${Math.round(rate * 100)}%)${j.stuck ? ` · ${j.stuck} ينتظر أكثر من ساعة` : ""}.`);
  const g = v.github, dep = g.deploy[0], live = g.live[0], su = g.suite[0];
  if (!dep && !live && !su) add("code", "warn", "GitHub hasn't reported yet — it starts after the next update goes live.", "لم يُبلغ GitHub بعد — يبدأ بعد نشر التحديث القادم.");
  else add("code", (dep && !dep.ok) || (live && !live.ok && ago(live.at) < 2 * H) ? "bad" : (su && su.failed.length) || !live || ago(live.at) > 2 * H ? "warn" : "ok",
    [dep ? (dep.ok ? `Last update ${dep.sha.slice(0, 7)} went live` : `Last update ${dep.sha.slice(0, 7)} FAILED`) : "", su ? (su.failed.length ? `nightly checks: ${su.failed.length} new failure(s)` : `nightly checks ${su.pass}/${su.total} (known ${su.known.length})`) : "", live ? (live.ok ? "live check ok" : "live check failing") : "no live check"].filter(Boolean).join(" · ") + ".",
    [dep ? (dep.ok ? `آخر تحديث ${dep.sha.slice(0, 7)} نُشر` : `آخر تحديث ${dep.sha.slice(0, 7)} فشل`) : "", su ? (su.failed.length ? `الفحص الليلي: ${su.failed.length} فشل جديد` : `الفحص الليلي ${su.pass}/${su.total} (معروف ${su.known.length})`) : "", live ? (live.ok ? "فحص الموقع سليم" : "فحص الموقع يفشل") : "لا فحص للموقع"].filter(Boolean).join(" · ") + ".");
  const lb = v.backups.local, ob = g.backup[0];
  add("backup", (!lb || ago(Date.parse(lb.at)) > 36 * H) || (ob && !ob.ok) ? "bad" : !ob || ago(ob.at) > 36 * H ? "warn" : "ok",
    `On the server: ${lb ? "last " + lb.at.slice(0, 16).replace("T", " ") : "none recorded yet"} · off-site (GitHub, encrypted): ${ob ? (ob.ok ? "last " + new Date(ob.at).toISOString().slice(0, 16).replace("T", " ") : "FAILED") : "not yet"}.`,
    `على الخادم: ${lb ? "آخر نسخة " + lb.at.slice(0, 16).replace("T", " ") : "لم تُسجَّل بعد"} · خارج الخادم (GitHub، مشفّرة): ${ob ? (ob.ok ? "آخر نسخة " + new Date(ob.at).toISOString().slice(0, 16).replace("T", " ") : "فشلت") : "ليس بعد"}.`);
  // v388: where the data and the files are kept
  const b = v.data, db = b.db, fs3 = b.files, dbBad = db.on && (!db.up || (db.check && !db.check.ok)), t = (x) => (x ? new Date(x).toISOString().slice(11, 16) : "—");
  add("data", dbBad && ago(db.lastOk) > 10 * 60e3 ? "bad" : dbBad || (fs3.on && fs3.error) || b.saveMs > 1000 ? "warn" : "ok",
    [!db.on ? "Data in the file db.json" : `Database ${db.mode === "main" ? "(PostgreSQL first)" : "(the file first, PostgreSQL the same)"}: ${!db.up ? "not reachable — the file is used" : db.check ? (db.check.ok ? `the same at ${t(db.check.at)} UTC, ${db.check.accounts} accounts, ${db.check.jobs} jobs` : `${db.check.differ} difference(s) found, written again`) : "connected"}`, fs3.on ? `files: ${fs3.files} in the storage${fs3.left ? `, ${fs3.left} on their way` : ""}${fs3.error ? " · " + fs3.error : ""}` : "files on this server only"].join(" · ") + ".",
    [!db.on ? "البيانات في الملف db.json" : `قاعدة البيانات ${db.mode === "main" ? "(PostgreSQL أولاً)" : "(الملف أولاً وPostgreSQL مطابقة)"}: ${!db.up ? "لا يمكن الوصول إليها — يُستخدم الملف" : db.check ? (db.check.ok ? `متطابقة عند ${t(db.check.at)} UTC، ${db.check.accounts} حساباً، ${db.check.jobs} عملاً` : `وُجد ${db.check.differ} اختلاف وأُعيدت كتابته`) : "متصلة"}`, fs3.on ? `الملفات: ${fs3.files} في التخزين${fs3.left ? `، ${fs3.left} في الطريق` : ""}${fs3.error ? " · " + fs3.error : ""}` : "الملفات على هذا الخادم فقط"].join(" · ") + ".");
  return L;
}

export function monitorSummary291() {
  const S = store(), now = Date.now(), hk = hourKey(), since = hourKey(now - D24), sum = (fn) => Object.entries(S.hours).filter(fn).reduce((a, [, h]) => { for (const k in h) a[k] = (a[k] || 0) + h[k]; return a; }, {});
  const zero = { crash: 0, rejection: 0, "5xx": 0, "5xxOther": 0 };
  const v = {
    at: now, server: serverState(), engines: (() => { try { return publicStatus(); } catch { return {}; } })(),
    serverErrors: { last1h: { ...zero, ...(S.hours[hk] || {}) }, last24h: { ...zero, ...sum(([k]) => k > since) }, items: Object.entries(S.errs).map(([id, r]) => ({ id, ...r })).sort((a, b) => b.last - a.last).slice(0, 60) },
    visitors: (() => { const c = clientErrorSummary(); return { last1h: c.last1h, last24h: c.last24h, alertAt: c.alertAt, top: c.items.slice(0, 5).map((r) => ({ m: r.m, w: r.w, n: r.n, last: r.last })) }; })(),
    jobs: jobSummary291(),
    github: { connected: !!token(), deploy: (S.gh.deploy || []).slice(0, 8), live: (S.gh.live || []).slice(0, 12), suite: suiteRuns(), backup: (S.gh.backup || []).slice(0, 8),
      liveDay: (() => { const day = (S.gh.live || []).filter((r) => now - r.at < D24); return { n: day.length, ok: day.filter((r) => r.ok).length }; })() },
    backups: { local: localBackup() },
    data: { db: pgState388(), files: bucketState(), saveMs: SAVES.last.length ? Math.max(...SAVES.last) : 0 },   // v388
    repo: process.env.MONITOR_REPO || "Bonasib/nooi.ai",
  };
  v.lights = lights(v); return v;
}
const D24 = 864e5;
const token = () => { const t = String(process.env.MONITOR_TOKEN || "").trim(); return t.length >= 32 ? t : ""; };
const same = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y); };

export function registerMonitor291(app) {
  app.post("/v1/monitor/report", (req, res) => {
    const t = token(), got = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
    if (!t) return res.status(503).json({ error: "MONITOR_TOKEN is not set on this server yet (the next deploy writes it)." });
    if (!got || !same(got, t)) return res.status(401).json({ error: "Wrong token" });
    const b = req.body && typeof req.body === "object" ? req.body : {};
    if (JSON.stringify(b).length > 64e3) return res.status(413).json({ error: "Too long" });
    const r = noteReport291(b); res.status(r.ok ? 200 : 400).json(r);
  });
  app.get("/v1/admin/monitor291", requireUser, (req, res) => { if (!isStaff(req.user)) return res.status(403).json({ error: "Admins only" }); res.json(monitorSummary291()); });
  app.delete("/v1/admin/monitor291/errors", requireUser, (req, res) => { if (!isStaff(req.user)) return res.status(403).json({ error: "Admins only" });
    const S = store(); S.errs = {}; save(); res.json(monitorSummary291()); });
}
