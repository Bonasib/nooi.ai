// Tiny JSON-file store. Swap for Postgres/Firestore when you scale.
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
let db = load387();
// v387: the money journal. Saving the whole file happens up to 2 s after a change; a crash in between lost credits taken, given back
// or bought. Every change of an account's credits is first added here (one line: the account's state after it, on the disk before
// going on) and read again at start; lines the saved file already has (n ≤ walN) are skipped, and the journal is emptied once a
// saved file holds them all.
(function replay() {
  let n = 0, raw = ""; try { raw = fs.readFileSync(WAL, "utf8"); } catch { return; }
  for (const line of raw.split("\n")) { let e; try { e = JSON.parse(line); } catch { continue; }   // (a line cut short by the crash)
    if (!(e.n > (db.walN || 0))) continue;
    const u = (db.users[e.uid] = db.users[e.uid] || { jobs: {}, posts: {}, accounts: {} }); u.credits = e.credits; u.ledger = u.ledger || [];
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
function flush() {
  t = null; first = 0; if (writing) { again = true; return; }
  const t0 = Date.now(), n = db.walN; let s; try { s = JSON.stringify(db); } catch (e) { console.warn("save:", e.message); return; }
  SAVES.n++; SAVES.bytes = s.length; SAVES.last.push(Date.now() - t0); if (SAVES.last.length > 50) SAVES.last.shift();
  writing = true;
  fs.promises.mkdir(path.dirname(FILE), { recursive: true }).then(() => put387(s, n))
    .catch((e) => console.warn("save:", e.message)).finally(() => { writing = false; if (again) { again = false; save(); } });
}
export function save() { const now = Date.now(); if (!first) first = now; clearTimeout(t); t = setTimeout(flush, now - first >= 2000 ? 0 : 200); }
export function saveNow() { if (!t && !again && !writing) return; clearTimeout(t); t = null;
  try { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE + ".stop.tmp", JSON.stringify(db)); fs.renameSync(FILE + ".stop.tmp", FILE); walDone(db.walN); if (writing) again = true; } catch (e) { console.warn("save:", e.message); } }
// v387: a stop (every update restarts the site) first lets the requests on their way to an engine hear their answer (at most 8 s) and
// sends no new ones, so no paid task is left "sent, answer unknown"; then what is in memory is saved
export const STOP387 = { on: false, sends: 0 };
for (const sig of ["SIGTERM", "SIGINT"]) process.once(sig, () => { STOP387.on = true; saveNow(); const t0 = Date.now(), end = () => { saveNow(); process.exit(0); };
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
