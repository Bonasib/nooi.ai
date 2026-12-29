// Provider connection tests + live status (Online / Degraded / Maintenance / Not connected).
import crypto from "crypto";
import { cfg, configured, S } from "./settings.js";
import { save } from "./store.js";
import { kieBase } from "../providers/kie.js";
import { bdBase248 } from "../providers/bytedance241.js";
const b64u = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const klingJwt = (ak, sk) => { const now = Math.floor(Date.now() / 1000), h = b64u({ alg: "HS256", typ: "JWT" }), p = b64u({ iss: ak, exp: now + 1800, nbf: now - 5 }); return `${h}.${p}.${crypto.createHmac("sha256", sk).update(h + "." + p).digest("base64url")}`; };
// A cheap authenticated request per provider. 2xx/4xx-not-auth = reachable & key accepted.
export const PROBES = { nvidia: (c) => [(c.baseUrl || "https://integrate.api.nvidia.com/v1").replace(/\/$/, "").replace(/\/vlm\/.*$/, "") + "/models", { headers: { Authorization: "Bearer " + c.apiKey } }], vss: (c) => [c.baseUrl.replace(/\/$/, "") + "/v1/ready", { headers: c.apiKey ? { Authorization: "Bearer " + c.apiKey } : {} }],
  pexels: (c) => ["https://api.pexels.com/v1/search?query=sea&per_page=1", { headers: { Authorization: c.apiKey } }], pixabay: (c) => ["https://pixabay.com/api/?per_page=3&key=" + encodeURIComponent(c.apiKey), {}],
  elevenlabs: (c) => [(c.baseUrl || "https://api.elevenlabs.io") + "/v1/models", { headers: { "xi-api-key": c.apiKey } }],
  camb: (c) => [(c.baseUrl || "https://client.camb.ai/apis").replace(/\/$/, "") + "/source-languages", { headers: { "x-api-key": c.apiKey } }],
  openai: (c) => [(c.baseUrl || "https://api.openai.com/v1") + "/models", { headers: { Authorization: "Bearer " + c.apiKey } }],
  gemma: (c) => [(c.baseUrl || "https://generativelanguage.googleapis.com/v1beta").replace(/\/+$/, "") + "/models/" + encodeURIComponent(String(c.model || "gemma-4-26b-a4b-it").replace(/^models\//, "")), { headers: { "x-goog-api-key": c.apiKey || cfg("google").apiKey } }],
  google: (c) => [(c.baseUrl || "https://generativelanguage.googleapis.com/v1beta") + "/models?pageSize=1", { headers: { "x-goog-api-key": c.apiKey } }],
  kling: (c) => [(c.baseUrl || "https://api.klingai.com") + "/v1/videos/text2video?pageNum=1&pageSize=1", { headers: { Authorization: "Bearer " + klingJwt(c.accessKey, c.secretKey) } }],
  seedance: (c) => [bdBase248(c.baseUrl) + "/contents/generations/tasks?page_size=1", { headers: { Authorization: "Bearer " + c.apiKey } }],   // (v248: the cleaned address the jobs use)
  minimax: (c) => [(c.baseUrl || "https://api.minimax.io") + "/v1/query/video_generation?task_id=health", { headers: { Authorization: "Bearer " + c.apiKey } }],
  // (v246: the same address the jobs use — a saved base like https://api.kie.ai/api/v1 or https://kie.ai gave a doubled path and a 404,
  // so the site never saw a top-up by itself)
  kie: (c) => [kieBase(c.baseUrl) + "/api/v1/chat/credit", { headers: { Authorization: "Bearer " + c.apiKey } }],
  stripe: (c) => ["https://api.stripe.com/v1/balance", { headers: { Authorization: "Bearer " + c.secretKey } }],
  worldlabs: (c) => [(c.baseUrl || "https://api.worldlabs.ai").replace(/\/$/, "") + "/marble/v1/operations/nooi-health-check", { headers: { "WLT-Api-Key": c.apiKey } }],
  email: (c) => [(c.provider === "sendgrid" ? "https://api.sendgrid.com/v3/scopes" : "https://api.resend.com/domains"), { headers: { Authorization: "Bearer " + c.apiKey } }]
};
// v139: the engine's balance, whatever shape it comes in — a number, a number written as text, or an object holding one
// ({credits}, {balance}, {remaining}…); null when there is none to read
export function credits139(v) {
  if (typeof v === "number" && isFinite(v)) return v;
  if (typeof v === "string" && /^\s*-?\d+(\.\d+)?\s*$/.test(v)) return +v;
  if (v && typeof v === "object") for (const k of ["credits", "credit", "balance", "remaining", "remainingCredits", "available", "amount", "total"]) { const n = credits139(v[k]); if (n != null) return n; }
  return null;
}
export async function testProvider(key) {
  if (key === "seedance") { try { (await import("../providers/bytedance241.js")).clearShut250(); } catch {} }   // (v250: the owner activated a model and tests again)
  const st = S(); if (st.maintenance?.[key]) return record(key, { state: "maintenance", note: "Marked for maintenance by an admin" });
  if (!configured(key) && !(["vss", "nvloc"].includes(key) && cfg(key).baseUrl)) return record(key, { state: "unconfigured", note: "No key saved" });
  // NVIDIA Content Localization: the standard gRPC health check on the controller
  if (key === "nvloc") { const t0 = Date.now(); try { const { nvlocPing } = await import("./localize.js"); const r = await nvlocPing(); return record(key, { state: r.ok ? "online" : "down", latency: Date.now() - t0, note: r.ok ? "OK · controller serving" : "Controller: " + String(r.error || "not serving").slice(0, 120) }); } catch (e) { return record(key, { state: "down", note: e.message.slice(0, 120), latency: Date.now() - t0 }); } }
  if (key === "bucket") { const t0 = Date.now(), r = await (await import("./bucket388.js")).testBucket388(); return record(key, { state: r.ok ? "online" : "down", latency: Date.now() - t0, note: r.ok ? "OK · a file written, read back and deleted" : r.error.slice(0, 200) }); }   // v388
  const c = cfg(key); const t0 = Date.now(); let url, opt;
  if (key === "minimax") { const { mmCheck183 } = await import("../providers/minimax183.js"); const { voices, ...r } = await mmCheck183(); return record(key, r); }   // v183: MiniMax answers 200 with its own code — read it (free)
  if (PROBES[key]) [url, opt] = PROBES[key](c); else if (c.baseUrl) { url = c.baseUrl; opt = { method: "HEAD", headers: c.apiKey ? { Authorization: "Bearer " + c.apiKey } : {} }; } else return record(key, { state: "online", note: "Key saved (no probe for this provider)" });
  try { const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 10000); const r = await fetch(url, { ...opt, signal: ctl.signal }); clearTimeout(to); const ms = Date.now() - t0;
    // Kie AI answers HTTP 200 and puts its real status in the body ({code, msg, data: credits})
    let st = r.status, extra = "", bal = null;
    // (v138: an empty balance is "out of credits", not "online"; v139: in any shape; v169: a balance that couldn't be read says why —
    // it was a bare "OK" when the address answered 404 or the body held another code)
    if (key === "kie") { if (!r.ok) extra = ` · balance not read (HTTP ${r.status})`; else { const d = await r.json().catch(() => ({})), code = +d.code || 0;
      if (code && code !== 200) { st = code === 433 ? 429 : code; extra = ` · balance not read (${String(d.msg || "code " + code).slice(0, 80)})`; }
      else { const n = credits139(d.data); if (n != null) { bal = n; extra = ` · ${n} credits left`; if (n <= 0) st = 402; } else extra = ` · balance not read (${JSON.stringify(d.data === undefined ? d : d.data).slice(0, 80)})`; } } }
    // Google answers 400 to a bad key and 404 to a model it doesn't have
    if (key === "gemma" && st === 400) st = 401;
    if (key === "gemma" && st === 404) return record(key, { state: "down", status: st, latency: ms, type: "model", note: "Google has no model by that name" });
    const type = st === 401 || st === 403 ? "auth" : st === 429 ? "rate" : st === 402 ? "quota" : st >= 500 ? "provider" : null;
    return record(key, { ...(bal != null ? { credits: bal } : {}), state: type === "auth" || type === "quota" ? "down" : type ? "degraded" : ms > 4000 ? "degraded" : "online", status: st, latency: ms, type, note: type === "auth" ? "Key rejected or expired" : type === "quota" ? "Out of credits" : type === "rate" ? "Rate limited" : type === "provider" ? "Provider error" : ms > 4000 ? "Slow response" : "OK" + extra });
  } catch (e) { return record(key, { state: "down", type: "network", note: e.name === "AbortError" ? "Timed out" : e.message.slice(0, 120), latency: Date.now() - t0 }); }
}
// (v169: a check that finds the engine answering — with credits on its balance, for the AI engine — takes away the "out of credits"
// mark of v138; before, only a finished job or the one-engine Test did, so "Test all" and the 15-minute check left it on for hours)
function record(key, r) { const st = S(); st.status = st.status || {}; st.status[key] = { ...r, checked: Date.now() };
  const a = st.alerts138; if (r.state === "online" && a && a[key] && a[key].type === "quota" && (key !== "kie" || r.credits > 0)) delete a[key];
  save(); return st.status[key]; }
export const KNOWN = ["kie", "elevenlabs", "google", "gemma", "kling", "seedance", "minimax", "qwen", "qwentext", "claude", "wan", "tts", "world", "midjourney", "email", "stripe"];
export async function testAll() { const out = {}; for (const k of KNOWN) out[k] = await testProvider(k); return out; }
export function publicStatus() { const st = S(), m = st.maintenance || {}; return Object.fromEntries(KNOWN.map((k) => { const s = st.status?.[k]; return [k, m[k] ? "maintenance" : !configured(k) ? "unconfigured" : s ? s.state : "online"]; })); }
