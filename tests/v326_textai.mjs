// v326: the site's text AI keeps working when NVIDIA retires its text model (410 "end of life"): the model is swapped for one the
// key can run (from NVIDIA's own /models list), and with no NVIDIA, MiniMax's text AI answers when its key is saved.
import http from "http"; import fs from "fs"; import os from "os"; import path from "path";
const D = fs.mkdtempSync(path.join(os.tmpdir(), "nooi-v326t-")); process.chdir(D); fs.mkdirSync("data"); fs.mkdirSync("media");
const seen = []; let fail = 0; const ok = (n, c, i) => { console.log((c ? "✓ " : "✗ ") + n + (c ? "" : " · " + JSON.stringify(i))); if (!c) fail++; };
const srv = http.createServer((q, r) => { let b = ""; q.on("data", (d) => (b += d)); q.on("end", () => { const send = (c, j) => { r.writeHead(c, { "content-type": "application/json" }); r.end(JSON.stringify(j)); };
  if (q.url === "/nv/models") return send(200, { data: [{ id: "nvidia/nemotron-3-super-120b-a12b" }, { id: "nvidia/nv-embedqa-e5-v5" }, { id: "nvidia/llama-guard-4" }, { id: "nvidia/nemotron-4-super-250b" }, { id: "meta/llama-3.3-70b-instruct" }] });
  if (q.url === "/nv/chat/completions") { const j = JSON.parse(b); seen.push(["nv", j.model]);
    if (j.model === "nvidia/nemotron-3-super-120b-a12b") return send(410, { detail: "The model 'nvidia/nemotron-3-super-120b-a12b' has reached its end of life on 2026-10-03T09:00:00Z and is no longer available." });
    if (j.model === "dead/model") return send(410, { detail: "The model 'dead/model' has reached its end of life and is no longer available." });
    return send(200, { choices: [{ message: { content: '{"answer":"from ' + j.model + '"}' } }] }); }
  if (q.url === "/mm/anthropic/v1/messages") { const j = JSON.parse(b); seen.push(["mm", j.model]); return send(200, { content: [{ type: "text", text: '{"answer":"from minimax"}' }] }); }
  send(404, {}); }); }).listen(0);
await new Promise((x) => srv.on("listening", x)); const P = srv.address().port;
for (const k of Object.keys(process.env)) if (/^(LLM_|ANTHROPIC_|NVIDIA_|MINIMAX_|GEMMA_|GOOGLE_|LOCAL_LLM)/.test(k)) delete process.env[k];
process.env.SECRET_KEY = "g".repeat(40); process.env.FIREBASE_PROJECT_ID = "";
process.env.NVIDIA_API_KEY = "nvapi-test"; process.env.NVIDIA_BASE_URL = `http://127.0.0.1:${P}/nv`;
const R = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const A = await import(R + "/providers/anthropic.js");
const ask = async () => { const t = await A.llm("Return JSON", { maxTokens: 50 }); return String(t); };
let out = await ask();
ok("a retired NVIDIA text model is swapped for a live one from NVIDIA's list", /from nvidia\/nemotron-4-super-250b/.test(out), { out, seen });
ok("the swap skips embedding and guard models", !seen.some(([, m]) => /embed|guard/.test(m)), seen);
seen.length = 0; out = await ask();
ok("the swap is remembered (no second try on the retired model)", seen.length === 1 && seen[0][1] === "nvidia/nemotron-4-super-250b", seen);
const nv = await import(R + "/providers/nvidia.js");
ok("the owner can see the swap", nv.nvGone326().some((g) => g.alt === "nvidia/nemotron-4-super-250b"), nv.nvGone326());
// NVIDIA's whole list gone too, MiniMax's key saved → MiniMax answers
process.env.NVIDIA_TEXT_MODEL = "dead/model"; process.env.NVIDIA_VLM_MODEL = "dead/model"; process.env.MINIMAX_API_KEY = "mm-test"; process.env.MINIMAX_BASE_URL = `http://127.0.0.1:${P}/mm`;
srv.removeAllListeners("request"); srv.on("request", (q, r) => { let b = ""; q.on("data", (d) => (b += d)); q.on("end", () => { const send = (c, j) => { r.writeHead(c, { "content-type": "application/json" }); r.end(JSON.stringify(j)); };
  if (q.url === "/nv/models") return send(200, { data: [{ id: "dead/model" }] });
  if (q.url === "/nv/chat/completions") { seen.push(["nv", JSON.parse(b).model]); return send(410, { detail: "The model 'dead/model' has reached its end of life and is no longer available." }); }
  if (q.url === "/mm/anthropic/v1/messages") { seen.push(["mm", JSON.parse(b).model]); return send(200, { content: [{ type: "text", text: '{"answer":"from minimax"}' }] }); }
  send(404, {}); }); });
seen.length = 0; out = await ask().catch((e) => "ERR " + e.message);
ok("with NVIDIA's text AI gone, MiniMax's text AI answers", /from minimax/.test(out), { out, seen });
ok("a text AI counts as set up with only MiniMax's key", A.llmConfigured());
srv.close(); console.log(fail ? `FAIL ${fail}` : "PASS"); process.exit(fail ? 1 : 0);
