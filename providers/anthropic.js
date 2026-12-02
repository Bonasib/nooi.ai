// Text AI over the Anthropic Messages API format.
// Works with Claude (api.anthropic.com) or any Anthropic-compatible endpoint, e.g. Qwen:
//   LLM_BASE_URL=https://token-plan.maas.qwencloudapi.com/apps/anthropic
//   LLM_API_KEY=<your key>   LLM_MODEL=<model name from your Qwen console>
import { cfg } from "../lib/settings.js";
import { nvOn, nvChat, nvCfg } from "./nvidia.js";
import { localOn, localChat, localInfo, localVision } from "./localtext.js";
import { mmText237, mmTextAny326 } from "./minimax183.js";   // v237: everything on MiniMax → the text AI too
let PREF = null;
const TXT = () => { if (PREF === "minimax") { const m = mmText237() || mmTextAny326(); if (m) return m; } if (PREF === "claude") { const c = cfg("claude"); if (c.apiKey) return { base: "https://api.anthropic.com", key: c.apiKey, model: c.model, provider: "anthropic" }; } const q = cfg("qwentext"); if (q.apiKey) return { base: q.baseUrl || "https://token-plan.maas.qwencloudapi.com/apps/anthropic", key: q.apiKey, model: q.model, provider: "qwen" }; const c = cfg("claude"); if (c.apiKey) return { base: "https://api.anthropic.com", key: c.apiKey, model: c.model, provider: "anthropic" }; return null; };
const BASE = () => TXT()?.base || (process.env.LLM_BASE_URL || "https://api.anthropic.com").replace(/\/+$/, "").replace(/\/v1\/messages$/, "");
const KEY = () => TXT()?.key || process.env.LLM_API_KEY || process.env.ANTHROPIC_API_KEY || "";
const claudeOrQwen = () => !!KEY() && (!!TXT()?.model || !process.env.LLM_BASE_URL || !!process.env.LLM_MODEL || TXT()?.provider === "anthropic");
export const llmConfigured = () => !!mmText237() || localOn() || nvOn("text") || claudeOrQwen() || !!mmTextAny326();
// Claude / Qwen themselves (what llmDirect sends) — never the model name of Gemma or NVIDIA when those answer first
const directInfo = () => ({
  provider: TXT()?.provider || process.env.LLM_PROVIDER || (process.env.LLM_BASE_URL ? (/qwen/i.test(process.env.LLM_BASE_URL) ? "qwen" : "custom") : "anthropic"),
  model: TXT()?.model || process.env.LLM_MODEL || "claude-sonnet-5",
  base: BASE()
});
export const llmInfo = () => mmText237() ? { provider: "minimax", model: mmText237().model, base: mmText237().base } : localOn() ? localInfo() : nvOn("text") ? { provider: "nvidia", model: nvCfg().text, base: nvCfg().chat } : directInfo();
// Model per tier — cheap for small jobs, strongest for hard ones (story, storyboard, rare languages, site analysis)
export const modelFor = (tier) => TXT()?.model && !process.env.LLM_MODEL_FAST && !process.env.LLM_MODEL_STRONG ? TXT().model : tier === "quick" ? (process.env.LLM_MODEL_FAST || process.env.LLM_MODEL) : tier === "complex" ? (process.env.LLM_MODEL_STRONG || process.env.LLM_MODEL) : process.env.LLM_MODEL;
export async function llm(prompt, opts = {}) {
  // v237: everything on MiniMax — its text AI answers first (pictures too: MiniMax-M3 reads them); the others take over if it fails
  if (mmText237() && !(opts.provider === "claude" || opts.provider === "qwen")) {
    try { return await llmDirect(prompt, { ...opts, provider: "minimax" }); }
    catch (e) { if (!localOn() && !nvOn("text") && !claudeOrQwen()) throw e; console.warn("MiniMax text AI failed → the next text AI:", e.message.slice(0, 160)); } }
  // your own text AI (Gemma …) first when it is set; the others take over if it fails
  if (localOn() && !opts.noLocal && !(opts.provider === "claude" || opts.provider === "qwen") && !(opts.images?.length && !localVision())) {
    try { return await localChat(prompt, { system: opts.system, maxTokens: Math.min(opts.maxTokens || 4000, 16000), timeoutMs: opts.timeoutMs || 120000, images: opts.images }); }
    catch (e) { if (!nvOn("text") && !claudeOrQwen()) throw e; console.warn("Local text AI failed → the next text AI:", e.message.slice(0, 160)); } }
  // NVIDIA AI runs the site's text & vision when it's switched on; Claude / Qwen take over if NVIDIA fails
  if (nvOn(opts.images?.length ? "vision" : "text") && !(opts.provider === "claude" || opts.provider === "qwen")) {
    try { return await nvChat(prompt, { images: opts.images, system: opts.system, maxTokens: Math.min(opts.maxTokens || 4000, 16000), timeoutMs: opts.timeoutMs || 120000 }); }
    catch (e) { if (!claudeOrQwen() && !mmTextAny326()) throw e; console.warn("NVIDIA text AI failed → the next text AI:", e.message.slice(0, 160)); } }
  // (v326) no Claude / Qwen: MiniMax's text AI when its key is saved (the owner's pay-as-you-go key), even without "everything on MiniMax"
  if (!claudeOrQwen() && mmTextAny326() && !mmText237() && !(opts.provider === "claude" || opts.provider === "qwen")) return llmDirect(prompt, { ...opts, provider: "minimax" });
  return llmDirect(prompt, opts);
}
async function llmDirect(prompt, { maxTokens = 8000, system, timeoutMs = 120000, tier, images, provider } = {}) {
  PREF = provider === "claude" || provider === "qwen" || provider === "minimax" ? provider : null;
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(BASE() + "/v1/messages", {
      method: "POST", signal: ctl.signal,
      headers: { "x-api-key": KEY(), Authorization: "Bearer " + KEY(), "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: (PREF === "minimax" ? TXT().model : modelFor(tier)) || directInfo().model, max_tokens: maxTokens, ...(system ? { system } : {}), messages: [{ role: "user", content: images && images.length ? [...images.map((d) => { const m = /^data:(image\/[a-z+]+);base64,(.+)$/.exec(d) || []; return { type: "image", source: { type: "base64", media_type: m[1] || "image/png", data: m[2] || "" } }; }), { type: "text", text: prompt }] : prompt }] })
    });
    const txt = await r.text(); let d; try { d = JSON.parse(txt); } catch { d = { raw: txt }; }
    if (!r.ok) throw new Error(`LLM (${directInfo().provider}) ${r.status}: ${d.error?.message || d.message || txt.slice(0, 200)}`);
    const out = (d.content || []).filter((c) => c.type === "text").map((c) => c.text).join("\n");
    if (!out) throw new Error("LLM returned no text");
    return out;
  } finally { clearTimeout(t); }
}
export async function llmJson(prompt, opts) {
  const text = await llm(prompt + "\n\nRespond with only the JSON object — no prose, no code fences.", opts);
  const s = text.indexOf("{"), e = text.lastIndexOf("}");
  if (s < 0 || e < 0) throw new Error("LLM did not return JSON");
  return JSON.parse(text.slice(s, e + 1));
}
