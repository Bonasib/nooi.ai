// v388: the site's data in PostgreSQL (off until SITE_DB_URL is set; deploy/database.sh sets it up on the VPS).
// The server keeps working from memory as before; what changed is written to PostgreSQL in ONE transaction per save, so an account's
// credits, its jobs and its payments there are always from the same moment. Tables: site_accounts (credits, plan and everything of an
// account but its jobs), site_jobs, site_ledger (every credits row for good — the account itself keeps the last 500), site_docs
// (settings, invoices, gifts…), site_meta.
//   SITE_DB_MODE=mirror (default)  data/db.json is written as before and PostgreSQL holds the same
//   SITE_DB_MODE=main              PostgreSQL is written at every save, data/db.json once a minute (and at a stop, or while PostgreSQL is away)
// At a start the newer of the two is used (saveN counts the saves), so going from one mode to the other loses nothing.
// One server at a time: a session lock. In main mode a second server waits and takes over as soon as the first one is gone.
import crypto from "crypto";
import pg from "pg";
const URL_ = process.env.SITE_DB_URL || "", LOCK = 738801;
export const PG = { mode: process.env.SITE_DB_MODE === "main" ? "main" : "mirror", up: false, lock: false, saves: 0, rows: 0, ms: [], lastOk: 0, lastErr: null, check: null };
const md5 = (s) => crypto.createHash("md5").update(s).digest("hex");
const SQL = `CREATE TABLE IF NOT EXISTS site_meta(k text PRIMARY KEY, v bigint NOT NULL);
CREATE TABLE IF NOT EXISTS site_accounts(uid text PRIMARY KEY, ord bigserial, cid text, email text, credits numeric, plan text, data json NOT NULL, at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS site_jobs(uid text NOT NULL, id text NOT NULL, ord bigserial, kind text, status text, cost numeric, data json NOT NULL, at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(uid,id));
CREATE INDEX IF NOT EXISTS site_jobs_status ON site_jobs(status);
CREATE TABLE IF NOT EXISTS site_ledger(uid text NOT NULL, id text NOT NULL, t timestamptz, delta numeric, hold text, reason text, ref text, PRIMARY KEY(uid,id));
CREATE TABLE IF NOT EXISTS site_docs(key text PRIMARY KEY, ord bigserial, data json NOT NULL, at timestamptz NOT NULL DEFAULT now());`;
let c = null, seen = null, busy = null, next = null, closing = false;
const SMALL = new Set(["walN", "saveN"]);

async function open() {
  const cl = new pg.Client({ connectionString: URL_, connectionTimeoutMillis: 5000, keepAlive: true, application_name: "nooi-site" });
  cl.on("error", (e) => lost(cl, e)); cl.on("end", () => lost(cl, new Error("connection closed")));
  await cl.connect(); await cl.query("SET statement_timeout = 20000"); c = cl; PG.up = true; return cl;
}
function lost(cl, e) { if (c !== cl) return; c = null; seen = null; PG.up = PG.lock = false; if (!closing) { PG.lastErr = String(e.message || e).slice(0, 200); console.warn("site database:", PG.lastErr); } }
const drop = async (e) => { const cl = c; if (cl) { lost(cl, e); try { await cl.end(); } catch {} } };
const tryLock = async () => (PG.lock = (await c.query("SELECT pg_try_advisory_lock($1) AS ok", [LOCK])).rows[0].ok);

// ---- at a start: the lock, then what PostgreSQL holds (null: nothing there, or it can't be reached — the file is used)
export async function startPg() {
  const t0 = Date.now(); let said = false;
  for (;;) { try { if (!c) await open(); if (await tryLock()) break;
      if (PG.mode !== "main") { console.warn("site database: another server holds it — it isn't written from here until that one stops"); return null; }
      if (!said) { said = true; console.log("site database: another server is running — waiting to take over"); } await new Promise((k) => setTimeout(k, 500)); }
    catch (e) { await drop(e); if (Date.now() - t0 > (PG.mode === "main" ? 20000 : 5000)) { console.warn("✗ site database can't be reached (" + e.message + ") — going on with data/db.json"); return null; } await new Promise((k) => setTimeout(k, 1000)); } }
  try { await c.query(SQL); const meta = Object.fromEntries((await c.query("SELECT k, v FROM site_meta")).rows.map((r) => [r.k, +r.v])); if (!meta.saveN) return null;
    const db = { users: {} };
    for (const r of (await c.query("SELECT uid, data::text AS d FROM site_accounts ORDER BY ord")).rows) db.users[r.uid] = { jobs: {}, ...JSON.parse(r.d) };
    for (const r of (await c.query("SELECT uid, id, data::text AS d FROM site_jobs ORDER BY ord")).rows) if (db.users[r.uid]) db.users[r.uid].jobs[r.id] = JSON.parse(r.d);
    for (const r of (await c.query("SELECT key, data::text AS d FROM site_docs ORDER BY ord")).rows) db[r.key] = JSON.parse(r.d);
    db.saveN = meta.saveN; db.walN = meta.walN || 0; return db;
  } catch (e) { await drop(e); console.warn("✗ site database can't be read (" + e.message + ") — going on with data/db.json"); return null; }
}

// ---- the text of every part once: used for data/db.json and for PostgreSQL alike
export function parts388(db) {
  const acc = [], jobs = [], docs = [];
  for (const [uid, u] of Object.entries(db.users)) { const { jobs: js, ...rest } = u; acc.push([uid, JSON.stringify(rest), u]);
    for (const [id, j] of Object.entries(js || {})) { const s = JSON.stringify(j); if (s !== undefined) jobs.push([uid, id, s, j]); } }
  for (const [k, v] of Object.entries(db)) if (k !== "users" && !SMALL.has(k)) { const s = JSON.stringify(v); if (s !== undefined) docs.push([k, s]); }
  return { acc, jobs, docs, saveN: db.saveN || 0, walN: db.walN || 0 };
}
const K = (uid, id) => uid + "\u0001" + id;
async function readSeen() {
  const s = { a: new Map(), j: new Map(), d: new Map(), l: new Map() };
  for (const r of (await c.query("SELECT uid, md5(data::text) AS h FROM site_accounts")).rows) s.a.set(r.uid, r.h);
  for (const r of (await c.query("SELECT uid, id, md5(data::text) AS h FROM site_jobs")).rows) s.j.set(K(r.uid, r.id), r.h);
  for (const r of (await c.query("SELECT key, md5(data::text) AS h FROM site_docs")).rows) s.d.set(r.key, r.h);
  return s;
}
const str = (v) => (v === undefined || v === null ? null : String(v).replace(/\u0000/g, "").slice(0, 300)), num = (v) => (Number.isFinite(+v) && v !== null && v !== "" ? +v : null);
async function write(p) {
  if (!seen) seen = await readSeen();
  const a = [], j = [], d = [], l = [], ha = new Map(), hj = new Map(), hd = new Map(), hl = new Map(seen.l);
  for (const [uid, s, u] of p.acc) { const h = md5(s); ha.set(uid, h); if (seen.a.get(uid) === h) continue; a.push([uid, str(u.cid), str((u.profile || {}).email), num(u.credits), str(u.plan), s]);
    for (const r of u.ledger || []) { if (!r || !r.id) continue; const k = K(uid, r.id), v = r.delta + "|" + (r.hold || ""); if (hl.get(k) === v) continue; hl.set(k, v); l.push([uid, String(r.id), Number.isFinite(+r.t) ? new Date(+r.t) : null, num(r.delta), str(r.hold), str(r.reason), str(r.ref)]); } }
  for (const [uid, id, s, x] of p.jobs) { const h = md5(s), k = K(uid, id); hj.set(k, h); if (seen.j.get(k) !== h) j.push([uid, id, str(x.kind), str(x.status), num(x.cost), s]); }
  for (const [k, s] of p.docs) { const h = md5(s); hd.set(k, h); if (seen.d.get(k) !== h) d.push([k, s]); }
  const goneA = [...seen.a.keys()].filter((k) => !ha.has(k)), goneJ = [...seen.j.keys()].filter((k) => !hj.has(k)).map((k) => k.split("\u0001")), goneD = [...seen.d.keys()].filter((k) => !hd.has(k));
  const cols = (rows, n) => Array.from({ length: n }, (_, i) => rows.map((r) => r[i]));
  const chunk = async (rows, n, sql) => { for (let i = 0; i < rows.length; i += 500) await c.query(sql, cols(rows.slice(i, i + 500), n)); };
  await c.query("BEGIN");
  try {
    await chunk(a, 6, `INSERT INTO site_accounts(uid,cid,email,credits,plan,data) SELECT * FROM unnest($1::text[],$2::text[],$3::text[],$4::numeric[],$5::text[],$6::json[])
      ON CONFLICT(uid) DO UPDATE SET cid=excluded.cid,email=excluded.email,credits=excluded.credits,plan=excluded.plan,data=excluded.data,at=now()`);
    await chunk(j, 6, `INSERT INTO site_jobs(uid,id,kind,status,cost,data) SELECT * FROM unnest($1::text[],$2::text[],$3::text[],$4::text[],$5::numeric[],$6::json[])
      ON CONFLICT(uid,id) DO UPDATE SET kind=excluded.kind,status=excluded.status,cost=excluded.cost,data=excluded.data,at=now()`);
    await chunk(l, 7, `INSERT INTO site_ledger(uid,id,t,delta,hold,reason,ref) SELECT * FROM unnest($1::text[],$2::text[],$3::timestamptz[],$4::numeric[],$5::text[],$6::text[],$7::text[])
      ON CONFLICT(uid,id) DO UPDATE SET delta=excluded.delta,hold=excluded.hold`);
    await chunk(d, 2, `INSERT INTO site_docs(key,data) SELECT * FROM unnest($1::text[],$2::json[]) ON CONFLICT(key) DO UPDATE SET data=excluded.data,at=now()`);
    if (goneA.length) { await c.query("DELETE FROM site_accounts WHERE uid = ANY($1)", [goneA]); await c.query("DELETE FROM site_ledger WHERE uid = ANY($1)", [goneA]); }
    await chunk(goneJ, 2, "DELETE FROM site_jobs USING unnest($1::text[],$2::text[]) AS g(u,i) WHERE uid=g.u AND id=g.i");
    if (goneD.length) await c.query("DELETE FROM site_docs WHERE key = ANY($1)", [goneD]);
    await c.query("INSERT INTO site_meta(k,v) VALUES('saveN',$1),('walN',$2) ON CONFLICT(k) DO UPDATE SET v=excluded.v", [p.saveN, p.walN]);
    await c.query("COMMIT");
  } catch (e) { try { await c?.query("ROLLBACK"); } catch {} throw e; }
  seen = { a: ha, j: hj, d: hd, l: hl }; PG.rows += a.length + j.length + l.length + d.length;
}
// one save after another; while one is being written only the newest next one is kept. → true once THIS state (or a newer one) is there
export function savePg(p) { next = p; busy = busy || run().finally(() => { busy = null; }); return busy; }
async function run() {
  let good = false;
  while (next) { const p = next; next = null; const t0 = Date.now();
    try { if (!c) await open(); if (!PG.lock && !(await tryLock())) { if (PG.mode === "main" && PG.saves) { console.error("✗ site database: another server took over — stopping this one"); process.exit(1); } return false; }
      if (!seen) await c.query(SQL); await write(p); good = true; PG.saves++; PG.lastOk = Date.now(); PG.lastErr = null; PG.ms.push(Date.now() - t0); if (PG.ms.length > 50) PG.ms.shift(); }
    catch (e) { PG.lastErr = String(e.message).slice(0, 200); console.warn("site database: save failed —", e.message); await drop(e); good = false; if (!next) break; } }
  return good;
}
// ---- is what PostgreSQL holds the same as here, part by part (the texts' fingerprints)? Taken between two saves.
export async function checkPg(p) {
  while (busy) await busy; if (!c || !PG.lock) return (PG.check = { at: Date.now(), ok: false, why: PG.lastErr || "not connected" });
  const hold = (async () => { await write(p); const s = await readSeen(), bad = [];
    const cmp = (name, mine, theirs) => { for (const [k, h] of mine) if (theirs.get(k) !== h) bad.push(name + " " + k.replace("\u0001", "/")); for (const k of theirs.keys()) if (!mine.has(k)) bad.push("extra " + name + " " + k.replace("\u0001", "/")); };
    cmp("account", new Map(p.acc.map(([k, x]) => [k, md5(x)])), s.a); cmp("job", new Map(p.jobs.map(([u, i, x]) => [K(u, i), md5(x)])), s.j); cmp("doc", new Map(p.docs.map(([k, x]) => [k, md5(x)])), s.d);
    if (bad.length) seen = null;   // (written again in full at the next save)
    return (PG.check = { at: Date.now(), ok: !bad.length, accounts: p.acc.length, jobs: p.jobs.length, docs: p.docs.length, differ: bad.length, first: bad.slice(0, 5) }); })();
  busy = hold.catch((e) => { PG.lastErr = e.message; return false; }).finally(() => { busy = null; }); return hold;
}
export async function closePg(p, ms = 4000) { await Promise.race([p ? savePg(p) : busy, new Promise((k) => setTimeout(k, ms))]); closing = true; const cl = c; c = null; try { await cl?.end(); } catch {} }
export const pgState = () => ({ on: true, mode: PG.mode, up: PG.up && PG.lock, saves: PG.saves, rows: PG.rows, saveMs: PG.ms.length ? Math.max(...PG.ms) : 0, lastOk: PG.lastOk, error: PG.lastErr, check: PG.check });
