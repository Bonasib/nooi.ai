// v387: money and jobs that survive bad moments.
//  · a paid task is sent to the engine once: a lost answer (502) isn't sent again — the job goes on when the engine calls back, is
//    asked once more when no call comes, and the hold is given back when that is lost too; a certain "no" is still asked again
//  · kill -9 right after a hold and a purchase loses nothing (the money journal); holds whose job is gone are given back
//  · a broken db.json is kept aside and the newest copy is used; with no copy the server refuses to start (never an empty database)
//  · the ledger keeps held rows past its 500
import http from "node:http"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { spawn, execFileSync } from "node:child_process"; import { fileURLToPath, pathToFileURL } from "node:url";
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), PORT = 8387, B = `http://127.0.0.1:${PORT}`, url = (f) => pathToFileURL(path.join(ROOT, f)).href;
let bad = 0; const ok = (n, c, i) => { console.log((c ? "✓ " : "✗ ") + n + (c || i === undefined ? "" : " · " + JSON.stringify(i))); if (!c) bad++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const until = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = await f(); if (v) return v; await sleep(100); } return null; };
const box = () => { const D = fs.mkdtempSync(path.join(os.tmpdir(), "nooi-v387-")); for (const d of ["data", "media"]) fs.mkdirSync(D + "/" + d); for (const l of ["public", "node_modules"]) fs.symlinkSync(ROOT + "/" + l, D + "/" + l); return D; };

// ---- the engine: "lost" = makes the task and answers 502 · "refuse" = its own 500 twice, then yes · "ok"
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
let mode = "ok", posts = [], n = 0;
const eng = http.createServer((q, r) => { let b = ""; q.on("data", (c) => (b += c)); q.on("end", () => { const J = (c, o) => { r.writeHead(c, { "content-type": "application/json" }); r.end(JSON.stringify(o)); };
  if (q.url.endsWith("/out.png")) { r.writeHead(200, { "content-type": "image/png" }); return r.end(PNG); }
  if (q.url.includes("createTask") && mode === "slow") { const p = JSON.parse(b), id = "task_" + ++n + "_abcdef"; posts.push({ id, cb: p.callBackUrl }); return setTimeout(() => J(200, { code: 200, data: { taskId: id } }), 1500); }
  if (q.url.includes("createTask")) { const p = JSON.parse(b), id = "task_" + ++n + "_abcdef"; posts.push({ id, cb: p.callBackUrl, t: Date.now() });
    if (mode === "lost") { r.writeHead(502, { "content-type": "text/html" }); return r.end("<html>Bad gateway</html>"); }
    if (mode === "refuse" && posts.length < 3) return J(200, { code: 500, msg: "Internal error" });
    return J(200, { code: 200, data: { taskId: id } }); }
  if (q.url.includes("recordInfo")) return J(200, { code: 200, data: { state: "success", resultJson: JSON.stringify({ resultUrls: [`http://127.0.0.1:${eng.address().port}/out.png`] }) } });
  J(200, { code: 200, data: 100 }); }); });
await new Promise((k) => eng.listen(0, "127.0.0.1", k));

const D = box(); let srv, log = "";
const env = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(LLM_|ANTHROPIC|NVIDIA|OPENAI|KIE_|FAL_|GOOGLE|FIREBASE|NOOI_|MINIMAX)/.test(k))), PORT, SECRET_KEY: "v".repeat(40), FIREBASE_PROJECT_ID: "", KIE_API_KEY: "k", KIE_BASE_URL: `http://127.0.0.1:${eng.address().port}`,
  PUBLIC_BASE_URL: "https://nooi.test", NOOI_LAUNCH: "open", NV_AUTOCHECK: "false", FREE_PERIOD: "false", LOST_MS: "6000", LOST_EVERY_MS: "200", RECOVER_MS: "300" };
const up = async (extra = {}) => { srv = spawn("node", [ROOT + "/server.js"], { cwd: D, env: { ...env, ...extra } }); for (const s of [srv.stdout, srv.stderr]) s.on("data", (x) => (log += x)); return until(() => fetch(B + "/v1/health").then((r) => r.ok, () => false)); };
const down = (sig) => new Promise((k) => { srv.once("exit", k); srv.kill(sig); });
const api = async (p, o = {}) => (await fetch(B + p, { method: o.body ? "POST" : "GET", headers: { "content-type": "application/json", ...(o.h || {}) }, body: o.body && JSON.stringify(o.body) })).json();
// a paying customer: an API token's account is charged like anyone (the local owner isn't)
fs.writeFileSync(D + "/data/db.json", JSON.stringify({ users: { cust: { cid: "N-1", jobs: {}, posts: {}, accounts: {}, credits: 1000, ledger: [], plan: "studio", planUntil: Date.now() + 9e9 } } }));
const mk = path.join(D, "tok.mjs"); fs.writeFileSync(mk, `import {createToken} from ${JSON.stringify(url("lib/tokens.js"))};import {saveNow,save} from ${JSON.stringify(url("lib/store.js"))};const t=createToken("cust","t",{dailyCap:100000});save();saveNow();console.log("TOK "+((typeof t==="string"?t:t.token)));process.exit(0)`);
const TOK = execFileSync("node", [mk], { cwd: D, env, encoding: "utf8" }).match(/TOK (\S+)/)[1], h = { authorization: "Bearer " + TOK };
const bal = async () => (await api("/v1/billing", { h })).credits;
ok("the server starts", await up(), log.slice(-600));
const make = (prompt) => api("/v1/jobs", { h, body: { kind: "image", model: "nano", prompt } }), get = (id) => api("/v1/jobs/" + id, { h });

mode = "lost"; posts = []; const a = await make("a red fox"); ok("the job is made and held", !!a.id && a.cost > 0, a); await until(() => posts.length); await sleep(1500);
ok("a lost answer isn't sent again", posts.length === 1 && (await get(a.id)).status === "rendering", posts.length);
const cb = new URL(posts[0].cb).pathname;
await api("/v1/engine/cb/" + a.id + "/wrong", { body: { data: { taskId: posts[0].id } } }); await sleep(200); ok("a call with a wrong signature is ignored", (await get(a.id)).status === "rendering");
await api(cb, { body: { code: 200, data: { taskId: posts[0].id } } }); const a2 = await until(async () => { const j = await get(a.id); return j.status === "done" && j; });
ok("the engine's call brings the task back: done, one task paid, charged once", a2 && posts.length === 1 && (await bal()) === 1000 - a.cost, [posts.length, await bal()]);

posts = []; const c = await make("a blue fox"); const c2 = await until(async () => { const j = await get(c.id); return j.status === "failed" && j; }, 25000);
ok("no call: asked once more, then given back with a clear reason (EN + AR)", c2 && posts.length === 2 && /answer was lost/.test(c2.error) && /ضاع/.test(c2.errorAr || "") && (await bal()) === 1000 - a.cost, [posts.length, c2 && c2.error, await bal()]);
mode = "refuse"; posts = []; const d = await make("a green fox"); ok("the engine's own error (a certain no) is still asked again", await until(async () => (await get(d.id)).status === "done") && posts.length === 3, posts.length);

// ---- kill -9 while an answer is awaited: not sent again after the restart, the hold is on the disk
mode = "lost"; posts = []; const b0 = await bal(); const e = await make("a black fox"); await until(() => posts.length); await sleep(700); await down("SIGKILL"); await up({ LOST_MS: "60000" }); await sleep(900);
ok("after a crash the task isn't sent again", posts.length === 1 && (await get(e.id)).status === "rendering", [posts.length, (await get(e.id)).status]); ok("and its credits are still held", (await bal()) === b0 - e.cost, await bal());
await api(new URL(posts[0].cb).pathname, { body: { data: { taskId: posts[0].id } } }); ok("the engine's call still finishes it", await until(async () => (await get(e.id)).status === "done"));
mode = "slow"; posts = []; const g = await make("a white fox"); await until(() => posts.length); await down("SIGTERM"); const kept = Object.values(JSON.parse(fs.readFileSync(D + "/data/db.json")).users.cust.jobs).find((j) => j.id === g.id);
ok("a stop while a task is being sent waits for the engine's answer (its task is on the disk, sent once)", posts.length === 1 && kept && kept.remoteId === "m:" + posts[0].id, kept && [kept.status, kept.remoteId]);

// ---- the journal alone, with no whole-file save at all
const D2 = box(), run = (code, cwd = D2) => { const f = path.join(cwd, "x" + Math.random().toString(36).slice(2) + ".mjs"); fs.writeFileSync(f, code.replace(/@(\w+)/g, (_, m) => JSON.stringify(url(`lib/${m}.js`)))); try { return { out: execFileSync("node", [f], { cwd, env: { ...env, PAYMENT_TEST: "1" }, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }), code: 0 }; } catch (x) { return { out: String(x.stdout) + String(x.stderr), code: x.status || x.signal }; } };
fs.writeFileSync(D2 + "/data/db.json", JSON.stringify({ users: { u: { jobs: { live: { id: "live", status: "rendering" }, made: { id: "made", status: "done" } }, posts: {}, accounts: {}, credits: 500, ledger: [] } } }));
run(`import * as b from @billing;b.hold("u",100,"gone","gone");b.hold("u",50,"live","live");b.hold("u",30,"made","made");b.credit("u",200,"Purchase","");process.kill(process.pid,"SIGKILL")`);
ok("db.json itself was not saved (the crash came first)", JSON.parse(fs.readFileSync(D2 + "/data/db.json")).users.u.credits === 500);
fs.appendFileSync(D2 + "/data/db.json.wal", '{"n":99,"uid":"u","cred');   // a line cut short
const r1 = run(`import * as b from @billing;import {user} from @store;const c=b.balance("u");const n=b.reconcileHolds387(Date.now()+1);const L=user("u").ledger;console.log(JSON.stringify([c,L.length,n,b.balance("u"),L.map(r=>r.hold||"-").sort()]));process.kill(process.pid,"SIGTERM")`);
const v1 = JSON.parse((r1.out.match(/^\[.*\]$/m) || ["null"])[0]);
ok("every change is back after the crash: 500 − 180 + 200", v1 && v1[0] === 520 && v1[1] === 4, r1.out); ok("the hold of a job that's gone is given back, a finished one charged, a live one kept", v1 && v1[2] === 2 && v1[3] === 620 && String(v1[4]) === "-,charged,held,released", v1);
ok("saved whole → the journal is empty, nothing counted twice", fs.statSync(D2 + "/data/db.json.wal").size === 0 && /\b620\b/.test(run(`import * as b from @billing;console.log(b.balance("u"));process.exit(0)`).out));
const r2 = run(`import * as b from @billing;import {user} from @store;user("u").credits=9999;b.hold("u",7,"old","old");for(let i=0;i<600;i++)b.credit("u",1,"x");console.log(b.release("u","old"),user("u").ledger.length);process.exit(0)`);
ok("a hold older than 500 rows can still be given back", /true 50[12]/.test(r2.out), r2.out);

// ---- a broken database
const f = D2 + "/data/db.json", good = fs.readFileSync(f); fs.writeFileSync(f + ".prev", good); fs.writeFileSync(f, good.subarray(0, 40));
const r3 = run(`import {allUsers} from @store;console.log("users",allUsers().length);process.exit(0)`);
ok("a broken db.json → the last copy, the broken one kept aside", /users 1/.test(r3.out) && fs.readdirSync(D2 + "/data").some((x) => x.includes(".broken-")), r3.out);
fs.writeFileSync(f, "{"); for (const x of [".prev", ".tmp", ".stop.tmp"]) fs.rmSync(f + x, { force: true });
const r4 = run(`import @store;console.log("STARTED")`); ok("no copy → it refuses to start, the file isn't written over", !/STARTED/.test(r4.out) && r4.code !== 0 && fs.readFileSync(f, "utf8") === "{", r4.out.slice(0, 300));
const D3 = box(); ok("a new site still starts", /users 0/.test(run(`import {allUsers} from @store;console.log("users",allUsers().length);process.exit(0)`, D3).out));
// ---- a website read for the content plan: the right parts, and a page nested 200,000 deep doesn't hold the server
const r5 = run(`import {extract} from @site;const H='<html><head><title>مطعم &amp; Co</title><meta property="og:description" content="Best"><meta name="theme-color" content="#112233"><style>a{color:#AABBCC}b{color:#aabbcc;background:#ffffff}</style></head><body><script>var x="<h1>no</h1>"</script><h1>Fresh <b>fish</b></h1><p style="color:#445566">Open daily</p><svg><title>icon</title></svg><a href="/menu?x=1">Menu</a><a href="https://else.com/">x</a><a href="/a.pdf">p</a></body></html>';
const t=Date.now(),deep=extract("<div>".repeat(200000)+"end","https://a.com/");console.log(JSON.stringify([extract(H,"https://a.com/"),deep.text.length>=0,Date.now()-t]));process.exit(0)`, D3);
const s5 = JSON.parse((r5.out.match(/^\[\{.*$/m) || ["null"])[0]);
ok("a website is read right: title, description, headings, text, colours, its own links", s5 && s5[0].title === "مطعم & Co" && s5[0].description === "Best" && String(s5[0].headings) === "Fresh fish" && s5[0].text === "Fresh fishOpen dailyMenuxp" && String(s5[0].colors) === "#112233,#aabbcc,#445566" && String(s5[0].links) === "https://a.com/menu", s5 || r5.out);
ok("a page nested 200,000 deep is read in under 1 s", s5 && s5[2] < 1000, s5 && s5[2]);
eng.close(); for (const x of [D, D2, D3]) fs.rmSync(x, { recursive: true, force: true });
console.log(bad ? `v387: ${bad} failed` : "v387: PASS"); process.exit(bad ? 1 : 0);
