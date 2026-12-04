// v357: the same file is kept once, and 120 fps is made with even steps.
// - An upload whose bytes match one this account already uploaded answers the earlier address (renamed copies too); other bytes,
//   or another account, get their own copy.
// - "120 fps" (a Finish job, tool interp) works only on the client's own video on this server, and makes a real 120 fps file.
// - The in-between frames go through the source's rate × 2 or × 4 first (minterpolate leaves a near-still frame in every five
//   when it multiplies a 24 / 25 / 50 fps source to 120 in one go).
// Run: node tests/v357.mjs
import { spawn, spawnSync } from "child_process"; import fs from "fs"; import os from "os"; import path from "path"; import url from "url";
const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), ".."), PORT = 8457, B = `http://localhost:${PORT}`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nooi-v357-")); fs.mkdirSync(path.join(dir, "data")); fs.mkdirSync(path.join(dir, "media"));
const vid = (f, rate) => spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", `testsrc2=size=320x180:rate=${rate}:duration=2`, "-c:v", "libx264", "-pix_fmt", "yuv420p", f]);
vid(path.join(dir, "a24.mp4"), 24); vid(path.join(dir, "b30.mp4"), 30);
fs.writeFileSync(path.join(dir, "data/db.json"), JSON.stringify({ users: { dev_alice: { plan: "studio", credits: 1000, ledger: [], jobs: {}, posts: {}, accounts: {} } } }));   // (120 fps is on the Pro / Studio plans)
const srv = spawn("node", [path.join(ROOT, "server.js")], { cwd: dir, env: { ...process.env, PORT: String(PORT), SECRET_KEY: "a".repeat(40), FIREBASE_PROJECT_ID: "", PUBLIC_BASE_URL: B, FREE_PERIOD: "true", AGENTS_AUTO_LEARN: "false" }, stdio: "ignore" });
let pass = 0, fail = 0; const ok = (c, m, i) => { c ? pass++ : fail++; console.log((c ? "✓ " : "✗ ") + m + (c || i === undefined ? "" : " · " + JSON.stringify(i))); };
const up = async (who, file, name) => { const fd = new FormData(); fd.append("file", new Blob([fs.readFileSync(file)], { type: "video/mp4" }), name); const r = await fetch(B + "/v1/uploads", { method: "POST", body: fd, headers: { "X-Dev-User": who } }); return r.json(); };
const req = async (who, p, json) => { const r = await fetch(B + p, { method: json ? "POST" : "GET", headers: { "content-type": "application/json", "X-Dev-User": who }, body: json ? JSON.stringify(json) : undefined }); let d = null; try { d = await r.json(); } catch { /* */ } return { s: r.status, d }; };
try {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(B + "/v1/health")).ok) break; } catch { /* */ } await new Promise((r) => setTimeout(r, 250)); }
  const a1 = await up("alice", path.join(dir, "a24.mp4"), "trip.mp4"), a2 = await up("alice", path.join(dir, "a24.mp4"), "trip.mp4"), a3 = await up("alice", path.join(dir, "a24.mp4"), "renamed copy.mp4");
  ok(a1.url && a2.url === a1.url && a2.same === true, "the same file uploaded twice → the first address, no second copy", { a1, a2 });
  ok(a3.url === a1.url, "a renamed copy of the same bytes → the same address", a3);
  const n = fs.readdirSync(path.join(dir, "media")).filter((f) => f.endsWith(".mp4")).length;
  ok(n === 1, "one file on the disk", n);
  const a4 = await up("alice", path.join(dir, "b30.mp4"), "trip.mp4"); ok(a4.url && a4.url !== a1.url, "other bytes under the same name → their own file", a4);
  const b1 = await up("bob", path.join(dir, "a24.mp4"), "trip.mp4"); ok(b1.url && b1.url !== a1.url, "another account keeps its own copy", b1);
  const src = "/media/" + a1.url.split("/").pop();
  const bad = await req("bob", "/v1/jobs", { kind: "finish", prompt: "", meta: { tool: "interp", fps: 120, sourceUrl: src } });
  ok(bad.s === 404, "120 fps on someone else's file is refused", bad);
  const j = await req("alice", "/v1/jobs", { kind: "finish", prompt: "", title: "120 fps", meta: { tool: "interp", fps: 120, sourceUrl: src } });
  let r = j.d; for (let i = 0; i < 120 && r && r.status !== "done" && r.status !== "failed"; i++) { await new Promise((x) => setTimeout(x, 500)); r = (await req("alice", "/v1/jobs/" + j.d.id)).d; }
  ok(r && r.status === "done" && r.url, "the 120 fps job is made", r);
  if (r?.url) { const f = path.join(dir, "media", r.url.split("/").pop()); const pr = spawnSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=r_frame_rate:format=duration", "-of", "csv=p=0", f]).stdout.toString().trim();
    ok(/^120\/1/.test(pr), "the file is 120 fps", pr); }
  const { makeChain357 } = await import(path.join(ROOT, "lib/fps96.js"));
  const ch = (s) => makeChain357(120, s).replace(/:mi_mode[^,]*/g, "");
  ok(ch(24) === "minterpolate=fps=96,minterpolate=fps=120", "24 → 96 → 120", ch(24));
  ok(ch(25) === "minterpolate=fps=100,minterpolate=fps=120" && ch(50) === "minterpolate=fps=100,minterpolate=fps=120", "25 / 50 → 100 → 120", [ch(25), ch(50)]);
  ok(ch(30) === "minterpolate=fps=120" && ch(60) === "minterpolate=fps=120", "30 / 60 → 120 in one step", [ch(30), ch(60)]);
  ok(ch(23.976) === "minterpolate=fps=96000/1001,minterpolate=fps=120", "23.976 → 95.9 → 120", ch(23.976));
} finally { srv.kill(); }
console.log(`${pass} passed, ${fail} failed`); console.log(fail ? "FAIL" : "PASS"); process.exit(fail ? 1 : 0);
