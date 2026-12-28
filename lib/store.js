// The site's data: in memory, kept in data/db.json — and in PostgreSQL when SITE_DB_URL is set (v388, lib/pg388.js).
import fs from "fs";
import path from "path";
const FILE = path.resolve("data/db.json");
// v387: the database is never started empty over an existing one. db.json can't be read (cut short by a full disk or a power cut) →
// it is kept aside as db.json.broken-<time> and the newest readable copy is used (.stop.tmp, .tmp, .prev — .prev is refreshed once
// an hour); none can be read → the server refuses to start instead of writing an empty file over the customers' data.
const WAL = FILE + ".wal", PREV = FILE + ".prev";
const readDb = (f) => { const d = JSON.parse(fs.readFileSync(f, "utf8")); if (!d || typeof d !== "object" || !d.users || typeof d.users !== "object") throw new Error("no users in it"); return d; };
function load387() {
  let why = null; try { return readDb(FILE); } catch (e) { why = e; }
  const copies = [FILE + ".stop.tmp", FILE + ".tmp", PREV].map((f) => { try { return { f, t: fs.statSync(f).mtimeMs }; } catch { return null; } }).filter(Boolean).sort((a, b) => b.t - a.t);
  if (why.code === "ENOENT" && !copies.length) return { users: {} };   // a new site
  if (why.code !== "ENOENT") { const kept = FILE + ".broken-" + Date.now(); try { fs.copyFileSync(FILE, kept); } catch {} console.error("✗ data/db.json can't be read (" + why.message + ") — kept as " + path.basename(kept)); }
  for (const c of copies) { try { const d = readDb(c.f); console.error("✓ using the copy " + path.basename(c.f) + " from " + new Date(c.t).toISOString()); return d; } catch {} }
  throw new Error("data/db.json can't be read and no copy of it can — not starting with an empty database. Restore a backup: bash deploy/restore.sh");
}
// v388: with a database, the newer of the two is used (a restored backup — data/db.restored, written by deploy/restore.sh — wins)
const DBX = process.env.SITE_DB_URL && process.env.NOOI_STAGE !== "1" ? await import("./pg388.js") : null, MARK = path.resolve("data/db.restored");
let db;
if (!DBX) db = load387();
else { const there = await DBX.startPg(); let here = null, why = null; try { here = load387(); } catch (e) { why = e; } const forced = fs.existsSync(MARK);
  if (there && !forced && (!here || (there.saveN || 0) > (here.saveN || 0))) { db = there; console.log("site database: using what PostgreSQL holds (save " + there.saveN + ", the file " + (here ? "has " + (here.saveN || 0) : "can't be read") + ")"); }
  else { if (!here) throw why; db = here; if (there) db.saveN = Math.max(db.saveN || 0, there.saveN || 0); if (forced) { console.log("site database: a backup was restored — PostgreSQL takes it over"); fs.unlinkSync(MARK); } } }
// v387: the money journal. Saving the whole file happens up to 2 s after a change; a crash in between lost credits taken, given back
// or bought. Every change of an account's credits is first added here (one line: the account's state after it, on the disk before
// going on) and read again at start; lines the saved file already has (n ≤ walN) are skipped, and the journal is emptied once a
// saved file holds them all.
(function replay() {
  let n = 0, raw = ""; try { raw = fs.readFileSync(WAL, "utf8"); } catch { return; }
  for (const line of raw.split("\n")) { let e; try { e = JSON.parse(line); } catch { continue; }   // (a line cut short by the crash)
    if (!(e.n > (db.walN || 0))) continue;
    const u = (db.users[e.uid] = db.users[e.uid] || { jobs: {}, posts: {}, accounts: {} });
    if (e.job) { (u.jobs = u.jobs || {})[e.job.id] = e.job; db.walN = e.n; n++; continue; }   // v388
    u.credits = e.credits; u.ledger = u.ledger || [];
    if (e.row) { const i = u.ledger.findIndex((r) => r.id === e.row.id); if (i >= 0) u.ledger[i] = e.row; else u.ledger.unshift(e.row); }
    if (e.pay) { u.payments = u.payments || {}; u.payments[e.pay.ref] = e.pay.p; if (e.pay.key) (db.paid189 = db.paid189 || {})[e.pay.key] = e.pay.ref; }
    if (e.plan) Object.assign(u, e.plan);
    db.walN = e.n; n++; }
  if (n) console.log("money journal: " + n + " change(s) the last save didn't have were put back");
})();
export function journal(uid, row, pay) {
  const u = db.users[uid]; if (!u) return; db.walN = (db.walN || 0) + 1;
  const e = { n: db.walN, uid, credits: u.credits, row, ...(pay ? { pay, plan: { plan: u.plan, planUntil: u.planUntil, planRefill: u.planRefill, planYearly: u.planYearly } } : {}) };
  try { fs.mkdirSync(path.dirname(WAL), { recursive: true }); const fd = fs.openSync(WAL, "a"); try { fs.writeSync(fd, JSON.stringify(e) + "\n"); fs.fdatasyncSync(fd); } finally { fs.closeSync(fd); } } catch (x) { console.warn("money journal:", x.message); }
}
// v388: a job too — when it is made, when it is being sent, when the engine has it, when it is over. The load test's kill -9 found that
// jobs made in the last seconds were gone after the restart: their credits came back, but the pictures the engine had taken were lost.
// (Not forced onto the disk one by one: that only matters in a power cut, and the next money line does it.)
export function journalJob(job, uid = job && job.owner) {
  if (!job || !uid || !db.users[uid] || db.users[uid].jobs[job.id] !== job) return; db.walN = (db.walN || 0) + 1;
  try { fs.appendFileSync(WAL, JSON.stringify({ n: db.walN, uid, job }) + "\n"); } catch (x) { console.warn("job journal:", x.message); }
}
const walDone = (n) => { if (db.walN === n) try { fs.truncateSync(WAL, 0); } catch {} };   // (newer lines → kept until the next save)
async function put387(s, n) {
  const f = await fs.promises.open(FILE + ".tmp", "w"); try { await f.writeFile(s); await f.sync(); } finally { await f.close(); }
  try { const t = await fs.promises.stat(PREV).then((x) => x.mtimeMs, () => 0); if (Date.now() - t > 3600e3) { await fs.promises.copyFile(FILE, PREV + ".new"); await fs.promises.rename(PREV + ".new", PREV); } } catch {}
  await fs.promises.rename(FILE + ".tmp", FILE); walDone(n);
}
// v110: saving writes the whole file. The text is made at once (the server waits for that — the Admin speed card shows how
// long), the disk write runs in the background. Under constant changes it still saves at least every 2 s (before, every new
// change pushed the save back again). A stop (an update, a restart) saves what is in memory first.
let t = null, first = 0, writing = false, again = false;
export const SAVES = { n: 0, last: [], bytes: 0 };
// v388: the text is made part by part (each account, each job, each collection) and put together, so the same parts go to PostgreSQL
const text388 = (p) => { const by = new Map(); for (const [u, id, s] of p.jobs) { let l = by.get(u); if (!l) by.set(u, (l = [])); l.push(JSON.stringify(id) + ":" + s); }
  return '{"users":{' + p.acc.map(([u, s]) => JSON.stringify(u) + ':{"jobs":{' + (by.get(u) || []).join(",") + "}" + (s === "{}" ? "}" : "," + s.slice(1))).join(",") + "}" + p.docs.map(([k, s]) => "," + JSON.stringify(k) + ":" + s).join("") + ',"walN":' + p.walN + ',"saveN":' + p.saveN + "}"; };
let fileAt = 0, late = null;
function flush() {
  t = null; first = 0; if (writing) { again = true; return; }
  const t0 = Date.now(), n = db.walN; let s, parts = null; try { db.saveN = (db.saveN || 0) + 1; if (DBX) { parts = DBX.parts388(db); s = fileDue() ? text388(parts) : null; } else s = JSON.stringify(db); } catch (e) { console.warn("save:", e.message); return; }
  SAVES.n++; if (s) SAVES.bytes = s.length; SAVES.last.push(Date.now() - t0); if (SAVES.last.length > 50) SAVES.last.shift();
  if (parts) DBX.savePg(parts).then((good) => { if (!good && !late) late = setTimeout(() => { late = null; save(); }, 5000).unref(); });
  if (!s) return;
  writing = true; fileAt = Date.now();
  fs.promises.mkdir(path.dirname(FILE), { recursive: true }).then(() => put387(s, n))
    .catch((e) => console.warn("save:", e.message)).finally(() => { writing = false; if (again) { again = false; save(); } });
}
// (main mode: the file once a minute, and always while PostgreSQL is away)
const fileDue = () => { const s = DBX.pgState(); return s.mode !== "main" || !s.up || Date.now() - fileAt > 60000; };
// is PostgreSQL the same as here? — every 10 minutes (Admin → Monitor shows it)
export const pgCheck388 = async () => (DBX ? DBX.checkPg(DBX.parts388(db)) : null);
export const pgState388 = () => (DBX ? DBX.pgState() : { on: false });
if (DBX) { save(); setInterval(() => { void pgCheck388().then((r) => { if (r && !r.ok) console.warn("site database: differs —", JSON.stringify(r)); }).catch((e) => console.warn("site database:", e.message)); }, +(process.env.SITE_DB_CHECK_MS || 600000)).unref(); }
export function save() { const now = Date.now(); if (!first) first = now; clearTimeout(t); t = setTimeout(flush, now - first >= 2000 ? 0 : 200); }
export function saveNow() { if (!t && !again && !writing) return; clearTimeout(t); t = null;
  try { fs.mkdirSync(path.dirname(FILE), { recursive: true }); db.saveN = (db.saveN || 0) + 1; fs.writeFileSync(FILE + ".stop.tmp", JSON.stringify(db)); fs.renameSync(FILE + ".stop.tmp", FILE); walDone(db.walN); if (writing) again = true; } catch (e) { console.warn("save:", e.message); } }
// v387: a stop (every update restarts the site) first lets the requests on their way to an engine hear their answer (at most 8 s) and
// sends no new ones, so no paid task is left "sent, answer unknown"; then what is in memory is saved
export const STOP387 = { on: false, sends: 0 };
for (const sig of ["SIGTERM", "SIGINT"]) process.once(sig, () => { STOP387.on = true; saveNow(); const t0 = Date.now(), end = async () => { if (DBX) save(); saveNow(); if (DBX) try { await DBX.closePg(DBX.parts388(db)); } catch {} process.exit(0); };
  if (!STOP387.sends) return end(); const w = setInterval(() => { if (STOP387.sends && Date.now() - t0 < 8000) return; clearInterval(w); setTimeout(end, 100); }, 50); });
// every account gets a permanent client ID (N-100001, N-100002…) the first time it is used
export function user(uid) { if (!db.users[uid]) db.users[uid] = { jobs: {}, posts: {}, accounts: {} }; const u = db.users[uid];
  if (!u.cid) { db.cidSeq = (db.cidSeq || 100000) + 1; u.cid = "N-" + db.cidSeq; save(); } return u; }
export function allUsers() { return Object.entries(db.users); }
// v125: is there such a customer (without making one, as user() does) · remove a customer (Delete my account)
export const hasUser = (uid) => Object.prototype.hasOwnProperty.call(db.users, uid);
export function dropUser(uid) { delete db.users[uid]; save(); }
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

// Platform-wide collections (settings, support tickets, audit log, sent emails)
export function col(key, def) { if (db[key] === undefined) db[key] = def; return db[key]; }
