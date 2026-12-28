// v388: the site's data in PostgreSQL. Needs PostgreSQL's programs on this machine (its own server in a temporary folder), or TEST_PG_URL.
//  · mirror: everything goes there too, one transaction per save; the check finds no difference, and finds a planted one and mends it
//  · main: kill -9 loses nothing (the file is a minute old, PostgreSQL isn't); a second server waits and takes over
//  · going back to the file loses nothing; PostgreSQL away → the site goes on and catches up; a restored backup wins
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { spawn, execFileSync, spawnSync } from "node:child_process"; import { fileURLToPath, pathToFileURL } from "node:url"; import pg from "pg";
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), url = (f) => pathToFileURL(path.join(ROOT, f)).href;
let bad = 0; const ok = (n, c, i) => { console.log((c ? "✓ " : "✗ ") + n + (c || i === undefined ? "" : " · " + JSON.stringify(i))); if (!c) bad++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), until = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = await f().catch(() => null); if (v) return v; await sleep(100); } return null; };
const T = fs.mkdtempSync(path.join(os.tmpdir(), "nooi-v388db-")), PORT = 5488;
// ---- PostgreSQL
const root = process.getuid?.() === 0, bin = ["", ...(fs.existsSync("/usr/lib/postgresql") ? fs.readdirSync("/usr/lib/postgresql").sort().reverse().map((v) => `/usr/lib/postgresql/${v}/bin/`) : [])].find((b) => spawnSync(b + "initdb", ["--version"]).status === 0);
let URL_ = process.env.TEST_PG_URL, own = null; const PGD = T + "/pg", asPg = (cmd, args) => (root ? execFileSync("runuser", ["-u", "postgres", "--", cmd, ...args], { stdio: "ignore", cwd: "/" }) : execFileSync(cmd, args, { stdio: "ignore" }));
if (!URL_) { if (bin === undefined) { console.log("✗ no PostgreSQL here (initdb) and no TEST_PG_URL"); process.exit(1); }
  fs.mkdirSync(PGD); fs.chmodSync(T, 0o755); if (root) execFileSync("chown", ["postgres", PGD]); asPg(bin + "initdb", ["-D", PGD, "-A", "trust", "-U", "nooi", "-E", "UTF8", "--no-locale"]);
  own = { start: () => asPg(bin + "pg_ctl", ["-D", PGD, "-w", "-l", PGD + "/log", "-o", `-p ${PORT} -k /tmp -c listen_addresses=127.0.0.1`, "start"]), stop: () => asPg(bin + "pg_ctl", ["-D", PGD, "-w", "-m", "immediate", "stop"]) }; own.start();
  URL_ = `postgresql://nooi@127.0.0.1:${PORT}/postgres`; }
const q = async (sql, a) => { const c = new pg.Client({ connectionString: URL_ }); await c.connect(); try { return (await c.query(sql, a)).rows; } finally { await c.end(); } };
await q("DROP TABLE IF EXISTS site_meta, site_accounts, site_jobs, site_ledger, site_docs");
// ---- a small site: the store and the billing alone, told what to do on its standard input
const site = (dir) => { fs.mkdirSync(dir + "/data", { recursive: true }); fs.writeFileSync(dir + "/site.mjs", `import * as st from ${JSON.stringify(url("lib/store.js"))};import * as b from ${JSON.stringify(url("lib/billing.js"))};import rl from "readline";
console.log("UP"); rl.createInterface({input:process.stdin}).on("line",async(l)=>{try{const r=await (new Function("st","b","return (async()=>{"+l+"})()"))(st,b);console.log("R "+JSON.stringify(r===undefined?null:r));}catch(e){console.log("R "+JSON.stringify({err:e.message}));}});`); return dir; };
const run = async (dir, env = {}, wait = true) => { const p = spawn("node", ["site.mjs"], { cwd: dir, env: { ...process.env, SECRET_KEY: "x".repeat(40), FREE_PERIOD: "false", SITE_DB_URL: URL_, SITE_DB_MODE: "mirror", ...env } }); let buf = "", log = ""; const q2 = []; let up; const ready = new Promise((k) => (up = k));
  p.stdout.on("data", (x) => { buf += x; let i; while ((i = buf.indexOf("\n")) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (l === "UP") up(true); else if (l.startsWith("R ")) q2.shift()?.(JSON.parse(l.slice(2))); else log += l + "\n"; } }); p.stderr.on("data", (x) => (log += x)); const gone = new Promise((k) => p.once("exit", (c, s) => { up(false); k(s || c); }));
  const o = { p, log: () => log, ready, gone, do: (code) => new Promise((k) => { q2.push(k); p.stdin.write(code + "\n"); }), end: (s) => { p.kill(s); return gone; } }; if (wait) await ready; return o; };
const meta = async () => +((await q("SELECT v FROM site_meta WHERE k='saveN'"))[0] || {}).v || 0;
const synced = (s) => until(async () => (await s.do("const r=await st.pgCheck388();return r")).ok);

// 1. mirror
const A = site(T + "/a"); const seed = { users: { u1: { cid: "N-1", credits: 100, plan: "pro", ledger: [], jobs: { j1: { id: "j1", kind: "video", status: "done", cost: 5, title: "فيلم \u0000 \ud800 😀" } }, posts: {}, accounts: {} } }, settings: { a: 1 }, cidSeq: 100001 };
fs.writeFileSync(A + "/data/db.json", JSON.stringify(seed)); let s = await run(A); ok("the site starts in mirror mode", !!s, s.log());
await until(async () => (await meta()) > 0);
await s.do(`b.hold("u1",30,"Video","j2");st.user("u1").jobs.j2={id:"j2",kind:"video",status:"rendering",cost:30};st.user("u2").credits=7;st.col("gifts",{g:1});st.save();`);
ok("credits, the held row and the job arrive together", await until(async () => { const [r] = await q("SELECT a.credits, (SELECT count(*) FROM site_jobs WHERE uid='u1')::int j, (SELECT hold FROM site_ledger WHERE uid='u1') h FROM site_accounts a WHERE uid='u1'"); return +r.credits === 70 && r.j === 2 && r.h === "held"; }), s.log());
const c1 = await synced(s); ok("the check: PostgreSQL holds exactly the same (odd characters too)", c1, await s.do("return st.pgCheck388()"));
await q("UPDATE site_accounts SET data='{\"credits\":999999}', credits=999999 WHERE uid='u1'"); const c2 = await s.do("return st.pgCheck388()"); ok("a changed row is found", !c2.ok && c2.differ === 1 && /account u1/.test(c2.first[0]), c2);
ok("and mended at the next save", await until(async () => { await s.do("st.save()"); await sleep(400); return +(await q("SELECT credits FROM site_accounts WHERE uid='u1'"))[0].credits === 70; }));
await s.do(`delete st.user("u1").jobs.j1;st.dropUser("u2");st.save()`); ok("a deleted job and a deleted account go there too", await until(async () => !(await q("SELECT 1 FROM site_jobs WHERE id='j1' UNION ALL SELECT 1 FROM site_accounts WHERE uid='u2'")).length));
// PostgreSQL away
if (own) { own.stop(); await s.do(`b.credit("u1",5,"Gift");st.save()`); await sleep(1200); ok("PostgreSQL away: the site goes on and says so", (await s.do("return [b.balance('u1'),st.pgState388().up]")).join() === "75,false");
  own.start(); ok("back: it catches up by itself", await until(async () => +(await q("SELECT credits FROM site_accounts WHERE uid='u1'"))[0].credits === 75, 20000), s.log()); }
await s.end("SIGTERM");

// 2. main: kill -9 — the file is behind, PostgreSQL has it
s = await run(A, { SITE_DB_MODE: "main" }); await sleep(600); const fileBefore = fs.statSync(A + "/data/db.json").mtimeMs;
await s.do(`st.user("u1").jobs.j3={id:"j3",kind:"image",status:"done",title:"three"};st.save()`); await until(async () => (await q("SELECT 1 FROM site_jobs WHERE id='j3'")).length); await sleep(300);
ok("main mode: the file isn't written at every save", !JSON.parse(fs.readFileSync(A + "/data/db.json")).users.u1.jobs.j3 && fs.statSync(A + "/data/db.json").mtimeMs >= fileBefore);
// a second server waits for the first
const B2 = await run(A, { SITE_DB_MODE: "main" }, false); await sleep(1500); ok("a second server waits", /waiting to take over/.test(B2.log()), B2.log());
await s.do(`b.hold("u1",10,"Image","j4");st.user("u1").jobs.j4={id:"j4",status:"queued"};st.save()`); await until(async () => (await q("SELECT 1 FROM site_jobs WHERE id='j4'")).length);
const t0 = Date.now(); await s.end("SIGKILL"); ok("kill -9 the first: the second takes over", await Promise.race([B2.ready, sleep(10000)]), B2.log()); console.log("  (after " + (Date.now() - t0) + " ms)");
const got = await B2.do(`return [b.balance("u1"),Object.keys(st.user("u1").jobs),st.user("u1").ledger.length,st.user("u1").jobs.j3.title]`); ok("with everything: credits 65, all jobs, the held row", got[0] === 65 && got[1].join() === "j2,j3,j4" && got[2] === 3 && got[3] === "three", got);
// the money journal is newer than the last save there
B2.do(`b.hold("u1",1,"x","j5");process.kill(process.pid,"SIGKILL")`); await B2.gone;
s = await run(A, { SITE_DB_MODE: "main" }); ok("a hold made a moment before a crash is put back from the money journal", (await s.do(`return b.balance("u1")`)) === 64, s.log());
ok("the check is clean after all that", await synced(s), await s.do("return st.pgCheck388()"));

// 3. back to the file alone (a stop first writes it whole) — and after a crash in main mode, through mirror mode
await s.do(`st.user("u1").jobs.j6={id:"j6",status:"done"};st.save()`); await until(async () => (await q("SELECT 1 FROM site_jobs WHERE id='j6'")).length); await s.end("SIGKILL");
s = await run(A, { SITE_DB_MODE: "mirror" }); ok("mirror mode after a crash in main mode: PostgreSQL's newer data is used", (await s.do(`return Object.keys(st.user("u1").jobs)`)).includes("j6")); await s.end("SIGTERM");
s = await run(A, { SITE_DB_URL: "" }); const f3 = await s.do(`return [b.balance("u1"),Object.keys(st.user("u1").jobs).length,st.pgState388().on]`); ok("without the database: the file has everything", f3.join() === "64,4,false", f3); await s.end("SIGTERM");

// 4. a restored backup wins over the database; a broken file is saved by it
s = await run(A); await s.do(`st.user("u1").credits=5000;st.save()`); await until(async () => +(await q("SELECT credits FROM site_accounts WHERE uid='u1'"))[0].credits === 5000); await s.end("SIGTERM");
fs.writeFileSync(A + "/data/db.json", JSON.stringify(seed)); fs.writeFileSync(A + "/data/db.restored", ""); s = await run(A); ok("a restored backup wins", (await s.do(`return b.balance("u1")`)) === 100 && !fs.existsSync(A + "/data/db.restored"), s.log());
ok("and the database takes it over", await until(async () => { await s.do("st.save()"); await sleep(300); return +(await q("SELECT credits FROM site_accounts WHERE uid='u1'"))[0].credits === 100; })); await s.end("SIGTERM");
for (const f of fs.readdirSync(A + "/data")) fs.writeFileSync(A + "/data/" + f, "{bro"); s = await run(A); ok("db.json and its copies broken: the site starts from the database", (await s.do(`return b.balance("u1")`)) === 100, s.log()); await s.end("SIGTERM");

// 5. size: 2,000 accounts and 20,000 jobs — how long a save holds the server
const C = site(T + "/c"); await q("TRUNCATE site_meta, site_accounts, site_jobs, site_ledger, site_docs"); s = await run(C, { SITE_DB_MODE: "main" });
await s.do(`for(let i=0;i<2000;i++){const u=st.user("n"+i);u.credits=i;u.ledger=[];for(let k=0;k<10;k++)u.jobs["n"+i+"_"+k]={id:"n"+i+"_"+k,kind:"video",status:"done",prompt:"p".repeat(300),meta:{a:1,b:"x".repeat(200)}};}st.save()`);
await until(async () => (await q("SELECT count(*)::int n FROM site_jobs"))[0].n === 20000, 60000); await s.do("st.SAVES.last.length=0"); const w0 = await s.do("return st.pgState388().rows"); for (let i = 0; i < 5; i++) { await s.do(`b.hold("n${i}",1,"x","z${i}");st.save()`); await sleep(900); }
const m = await s.do("return [Math.max(...st.SAVES.last),st.pgState388().rows]"); ok("with 20,000 jobs a save makes the server wait under 400 ms and writes only what changed", m[0] < 400 && m[1] - w0 <= 40, [m, w0]); console.log("  (the longest wait: " + m[0] + " ms)"); await s.end("SIGTERM");

if (own) own.stop(); fs.rmSync(T, { recursive: true, force: true });
console.log(bad ? `v388 database: FAILED ${bad}` : "v388 database: all passed"); process.exit(bad ? 1 : 0);
