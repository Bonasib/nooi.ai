#!/usr/bin/env node
// v289: the gate every change passes before it can go live (npm run check — also run by the Deploy workflow).
// Before v289 the gate checked only the server's files with `node --check`: a typo in the page's own script
// (public/index.html, one inline <script> of ~5 MB) or in the 3D World / editor modules would pass and go live
// and the whole site would show an empty page. This checks, in under a minute and with no browser:
//   1. every server file and every browser module parses
//   2. the page's inline scripts parse, and no top-level function name is declared twice
//      (a later declaration silently replaces the earlier one — that broke the audio lab once)
//   3. a `const` is never assigned again later in the page (q162 / v193: one such line kills the rest of the script)
//   4. the shipped translations are up to date and every JSON file the browser loads is valid JSON
//   5. the server really starts (own data folder) and answers /v1/health, the page, /v1/config and /studio/
// Usage: node scripts/check.mjs            (all)
//        node scripts/check.mjs --no-boot  (skip 5)
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import url, { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const noBoot = process.argv.includes("--no-boot");
let bad = 0;
const fail = (m) => { bad++; console.log("✗ " + m); };
const ok = (m) => console.log("✓ " + m);
const ls = (d, re) => fs.existsSync(path.join(ROOT, d)) ? fs.readdirSync(path.join(ROOT, d)).filter((f) => re.test(f)).map((f) => path.join(d, f)) : [];

// 1. every file parses
const files = [
  "server.js", ...ls("lib", /\.js$/), ...ls("providers", /\.js$/), ...ls("social", /\.js$/), ...ls("scripts", /\.mjs$/),
  ...ls("public", /\.js$/), ...ls("public/world", /\.js$/), ...ls("public/editor150", /\.js$/), ...ls("public/editor152", /\.js$/),
];
let parsed = 0;
for (const f of files) {
  const r = spawnSync(process.execPath, ["--check", path.join(ROOT, f)], { encoding: "utf8" });
  if (r.status) fail(`${f} doesn't parse:\n${(r.stderr || "").split("\n").slice(0, 6).join("\n")}`); else parsed++;
}
ok(`${parsed}/${files.length} server files and browser modules parse`);

// 2. the page's inline scripts
const html = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");
const scripts = [...html.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/g)]
  .filter((m) => !/\bsrc=/.test(m[1] || "") && !/type=["'](importmap|application\/(ld\+)?json)["']/.test(m[1] || ""));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "nooi-check-"));
let main = "";
scripts.forEach((m, i) => {
  const mod = /type=["']module["']/.test(m[1] || ""), f = path.join(tmp, `page${i}.${mod ? "mjs" : "js"}`);
  fs.writeFileSync(f, m[2]);
  const r = spawnSync(process.execPath, ["--check", f], { encoding: "utf8" });
  if (r.status) fail(`public/index.html <script> #${i + 1} doesn't parse:\n${(r.stderr || "").split("\n").filter((l) => l.trim() && !l.includes(tmp)).slice(0, 6).join("\n")}`);
  if (m[2].length > main.length) main = m[2];
});
ok(`public/index.html: ${scripts.length} inline script(s), the main one ${(main.length / 1e6).toFixed(2)} MB`);
// v352: the script is sent in parts — no part may use, while it loads, a function that only a later part declares
{ const { splitPage352 } = await import(url.pathToFileURL(path.join(ROOT, "lib/static124.js")).href); const { hazards352 } = await import(url.pathToFileURL(path.join(ROOT, "scripts/hazard352.mjs")).href);
  const sp = splitPage352(fs.readFileSync(path.join(ROOT, "public/index.html")));
  if (!sp) fail("v352: the page couldn't be cut into parts (a version block marker inside a statement?)");
  else { const js = sp.parts.filter((p) => p.name.endsWith(".js")).map((p) => p.code); const hz = hazards352(js);
    hz.length ? fail("v352: a part uses at load time a function declared only in a later part — move it earlier or call it later:\n" + hz.slice(0, 8).map((h) => `  ${h.name} (part ${h.usedIn + 1} → declared in part ${h.declaredIn + 1}): …${h.near.replace(/\s+/g, " ")}…`).join("\n"))
      : ok(`v352: the page is sent as ${js.length} script parts + its style sheet (page ${(sp.html.length / 1024).toFixed(0)} KB); no part needs a later one while it loads`); } }
const names = [...main.matchAll(/(?:^|[;{}\n])\s*(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/g)].map((m) => m[1]);
const seen = new Map(); for (const n of names) seen.set(n, (seen.get(n) || 0) + 1);
const dup = [...seen].filter(([, c]) => c > 1).map(([n]) => n);
dup.length ? fail(`function names declared twice in the page (the later one silently wins): ${dup.join(", ")}`) : ok(`${names.length} page functions, none declared twice`);

// 3. mistakes that throw or misbehave at run time, found by esbuild's own checks (a real parser, not a pattern):
//    a const assigned again (q162 / v193: "Assignment to constant variable" at load stops the rest of the page's
//    script), a duplicate case, a duplicate key, a comparison with NaN / -0, typeof against a wrong string…
const { transform } = await import("esbuild");
for (const [name, code] of [["public/index.html (main script)", main], ...files.filter((f) => f.startsWith("public/") || f.startsWith("lib/") || f === "server.js").map((f) => [f, fs.readFileSync(path.join(ROOT, f), "utf8")])]) {
  const r = await transform(code, { loader: "js", format: name.endsWith(")") ? undefined : "esm", logLevel: "silent" }).catch((e) => ({ warnings: [], err: e }));
  if (r.err) { fail(`${name}: esbuild couldn't read it: ${String(r.err.message).split("\n")[0]}`); continue; }
  const w = r.warnings.filter((x) => ["assign-to-constant", "duplicate-case", "duplicate-object-key", "equals-nan", "equals-negative-zero", "impossible-typeof", "assign-to-import", "delete-super-property", "this-is-undefined-in-esm"].includes(x.id) && !(x.id === "this-is-undefined-in-esm"));
  for (const x of w) fail(`${name}:${x.location?.line || "?"} ${x.text}  →  ${(x.location?.lineText || "").trim().slice(0, 140)}`);
}
ok("no run-time mistakes found by esbuild in the page, the server and the browser modules");

// 3b. v388: lint — undefined names and other mistakes (eslint.config.mjs; skipped only where the development tools aren't installed)
{ const bin = path.join(ROOT, "node_modules/eslint/bin/eslint.js");
  if (!fs.existsSync(bin)) console.log("– lint skipped: eslint isn't installed here (npm ci installs it)");
  else { const r = spawnSync(process.execPath, [bin, ".", "--quiet"], { encoding: "utf8", cwd: ROOT, maxBuffer: 2e7 }); r.status ? fail("lint (npm run lint):\n" + (r.stdout + r.stderr).split("\n").slice(0, 30).join("\n")) : ok("lint: no mistakes in the server, the browser modules and the studio"); } }

// 4. translations and JSON the browser loads
const i18n = spawnSync(process.execPath, [path.join(ROOT, "i18n/build.mjs"), "--check"], { encoding: "utf8", cwd: ROOT });
const probs = (i18n.stdout + i18n.stderr).split("\n").filter((l) => /stale|missing|unknown|✗|error/i.test(l));
i18n.status || probs.length ? fail("shipped translations:\n" + probs.slice(0, 8).join("\n")) : ok("shipped translations up to date");
let js = 0;
for (const f of [...ls("public/i18n", /\.json$/), ...ls("public", /\.json$/), ...ls("public/editor131", /\.json$/)]) {
  try { JSON.parse(fs.readFileSync(path.join(ROOT, f), "utf8")); js++; } catch (e) { fail(`${f} isn't valid JSON: ${e.message}`); }
}
ok(`${js} JSON files valid`);

// 5. the server starts and answers
async function boot() {
  const D = fs.mkdtempSync(path.join(os.tmpdir(), "nooi-boot-"));
  for (const d of ["data", "media"]) fs.mkdirSync(path.join(D, d));
  for (const d of ["public", "node_modules", "i18n"]) if (fs.existsSync(path.join(ROOT, d))) fs.symlinkSync(path.join(ROOT, d), path.join(D, d));
  const port = 20000 + Math.floor(Math.random() * 20000), B = `http://127.0.0.1:${port}`;
  const env = { ...process.env, PORT: String(port), SECRET_KEY: "c".repeat(40), FIREBASE_PROJECT_ID: "", PUBLIC_BASE_URL: B,
    AGENTS_AUTO_LEARN: "false", NV_AUTOCHECK: "false", NOOI_LAUNCH: "open", PAY_CHECK_FIRST_MS: "999999999" };
  const srv = spawn(process.execPath, [path.join(ROOT, "server.js")], { cwd: D, env, stdio: ["ignore", "pipe", "pipe"] });
  let log = ""; srv.stdout.on("data", (b) => { log += b; }); srv.stderr.on("data", (b) => { log += b; });
  const get = async (p) => { const r = await fetch(B + p, { redirect: "manual", signal: AbortSignal.timeout(15000) }); return { s: r.status, t: await r.text(), h: r.headers }; };
  try {
    let up = false;
    for (let i = 0; i < 60 && !up; i++) { await new Promise((r) => setTimeout(r, 500)); if (srv.exitCode !== null) break; try { up = (await get("/v1/health")).s === 200; } catch {} }
    if (!up) return fail(`the server didn't start (exit ${srv.exitCode}):\n${log.split("\n").slice(-12).join("\n")}`);
    const h = await get("/v1/health"); /"ok"\s*:\s*true/.test(h.t) ? ok("server starts · /v1/health ok") : fail("/v1/health: " + h.t.slice(0, 200));
    const p = await get("/"); let tot = p.t.length; for (const m of p.t.matchAll(/<(?:script src|link rel="stylesheet" href)="(\/p\/[0-9a-f]{16}\.(?:js|css))"/g)) { const q = await get(m[1]); tot += q.s === 200 ? q.t.length : -1e9; }
    (p.s === 200 && p.t.includes("<script") && tot > 500000) ? ok(`the page is served (${(tot / 1e6).toFixed(2)} MB with its parts)`) : fail(`the page: HTTP ${p.s}, ${tot} bytes with its parts`);
    const c = await get("/v1/config"); try { JSON.parse(c.t); c.s === 200 ? ok("/v1/config answers JSON") : fail("/v1/config HTTP " + c.s); } catch { fail("/v1/config isn't JSON"); }
    const s = await get("/studio/"); s.s === 200 && /<div id="root"|<script/.test(s.t) ? ok("/studio/ served") : fail("/studio/ HTTP " + s.s);
    const sec = p.h.get("x-content-type-options"); sec === "nosniff" ? ok("security headers on") : fail("security headers missing (x-content-type-options)");
    if (/TypeError|ReferenceError|SyntaxError|Unhandled|uncaught/i.test(log)) fail("errors in the server's log at start:\n" + log.split("\n").filter((l) => /Error|Unhandled|uncaught/i.test(l)).slice(0, 6).join("\n"));
  } finally { srv.kill("SIGTERM"); await new Promise((r) => setTimeout(r, 300)); fs.rmSync(D, { recursive: true, force: true }); }
}
if (!noBoot) await boot();
fs.rmSync(tmp, { recursive: true, force: true });
console.log(bad ? `\n${bad} problem(s) — nothing should go live until they are fixed.` : "\nAll checks passed.");
process.exit(bad ? 1 : 0);
