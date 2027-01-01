// Text AI over the Anthropic Messages API format.
// Works with Claude (api.anthropic.com) or any Anthropic-compatible endpoint, e.g. Qwen:
//   LLM_BASE_URL=https://token-plan.maas.qwencloudapi.com/apps/anthropic
//   LLM_API_KEY=<your key>   LLM_MODEL=<model name from your Qwen console>
import { cfg } from "../lib/settings.js";
import { nvOn, nvChat, nvCfg } from "./nvidia.js";
import { localOn, localChat, localInfo, localVision } from "./localtext.js";
import { mmText237, mmTextAny326 } from "./minimax183.js";   // v237: everything on MiniMax → the text AI too
// v415: whose text AI is asked goes with each question (pref). It used to be one variable for everybody: after MiniMax had answered, the next question went to Anthropic without a key, and two questions at once could swap their keys
const TXT = (pref) => { if (pref === "minimax") { const m = mmText237() || mmTextAny326(); if (m) return m; } if (pref === "claude") { const c = cfg("claude"); if (c.apiKey) return { base: "https://api.anthropic.com", key: c.apiKey, model: c.model, provider: "anthropic" }; } const q = cfg("qwentext"); if (q.apiKey) return { base: q.baseUrl || "https://token-plan.maas.qwencloudapi.com/apps/anthropic", key: q.apiKey, model: q.model, provider: "qwen" }; const c = cfg("claude"); if (c.apiKey) return { base: "https://api.anthropic.com", key: c.apiKey, model: c.model, provider: "anthropic" }; return null; };
const BASE = (pref) => TXT(pref)?.base || (process.env.LLM_BASE_URL || "https://api.anthropic.com").replace(/\/+$/, "").replace(/\/v1\/messages$/, "");
const KEY = (pref) => TXT(pref)?.key || process.env.LLM_API_KEY || process.env.ANTHROPIC_API_KEY || "";
const claudeOrQwen = () => !!KEY() && (!!TXT()?.model || !process.env.LLM_BASE_URL || !!process.env.LLM_MODEL || TXT()?.provider === "anthropic");
export const llmConfigured = () => !!mmText237() || localOn() || nvOn("text") || claudeOrQwen() || !!mmTextAny326();
// Claude / Qwen themselves (what llmDirect sends) — never the model name of Gemma or NVIDIA when those answer first
const directInfo = (pref) => ({
  provider: TXT(pref)?.provider || process.env.LLM_PROVIDER || (process.env.LLM_BASE_URL ? (/qwen/i.test(process.env.LLM_BASE_URL) ? "qwen" : "custom") : "anthropic"),
  model: TXT(pref)?.model || process.env.LLM_MODEL || "claude-sonnet-5",
  base: BASE(pref)
});
export const llmInfo = () => mmText237() ? { provider: "minimax", model: mmText237().model, base: mmText237().base } : localOn() ? localInfo() : nvOn("text") ? { provider: "nvidia", model: nvCfg().text, base: nvCfg().chat } : directInfo();
// Model per tier — cheap for small jobs, strongest for hard ones (story, storyboard, rare languages, site analysis)
export const modelFor = (tier, pref) => TXT(pref)?.model && !process.env.LLM_MODEL_FAST && !process.env.LLM_MODEL_STRONG ? TXT(pref).model : tier === "quick" ? (process.env.LLM_MODEL_FAST || process.env.LLM_MODEL) : tier === "complex" ? (process.env.LLM_MODEL_STRONG || process.env.LLM_MODEL) : process.env.LLM_MODEL;
// v414: somebody is waiting for a small answer (opts.firstMs): a writer that doesn't answer in that time gives way to the next one, and for three minutes the next one is asked first
const slow414 = new Map(), SLOW_MS = 180000;
const firstTry = async (who, opts, others, ask) => { if (!opts.firstMs || !others) return ask(opts.timeoutMs || 120000); const t0 = Date.now(); try { const r = await ask(Math.min(opts.firstMs, opts.timeoutMs || 120000)); slow414.delete(who); return r; } catch (e) { if (Date.now() - t0 >= opts.firstMs - 500) slow414.set(who, Date.now()); throw e; } };
const isSlow = (who, opts, others) => !!opts.firstMs && others && Date.now() - (slow414.get(who) || 0) < SLOW_MS;
export async function llm(prompt, opts = {}) {
  // v237: everything on MiniMax — its text AI answers first (pictures too: MiniMax-M3 reads them); the others take over if it fails
  if (mmText237() && !(opts.provider === "claude" || opts.provider === "qwen")) {
    try { return await llmDirect(prompt, { ...opts, provider: "minimax" }); }
    catch (e) { if (!localOn() && !nvOn("text") && !claudeOrQwen()) throw e; console.warn("MiniMax text AI failed → the next text AI:", e.message.slice(0, 160)); } }
  // your own text AI (Gemma …) first when it is set; the others take over if it fails
  const after = claudeOrQwen() || !!mmTextAny326();
  if (localOn() && !isSlow("local", opts, nvOn("text") || after) && !opts.noLocal && !(opts.provider === "claude" || opts.provider === "qwen") && !(opts.images?.length && !localVision())) {
    try { return await firstTry("local", opts, nvOn("text") || after, (timeoutMs) => localChat(prompt, { system: opts.system, maxTokens: Math.min(opts.maxTokens || 4000, 16000), timeoutMs, images: opts.images })); }
    catch (e) { if (!nvOn("text") && !after) throw e; console.warn("Local text AI failed → the next text AI:", e.message.slice(0, 160)); } }
  // NVIDIA AI runs the site's text & vision when it's switched on; Claude / Qwen take over if NVIDIA fails
  if (nvOn(opts.images?.length ? "vision" : "text") && !isSlow("nvidia", opts, after) && !(opts.provider === "claude" || opts.provider === "qwen")) {
    try { return await firstTry("nvidia", opts, after, (timeoutMs) => nvChat(prompt, { images: opts.images, system: opts.system, maxTokens: Math.min(opts.maxTokens || 4000, 16000), timeoutMs })); }
    catch (e) { if (!claudeOrQwen() && !mmTextAny326()) throw e; console.warn("NVIDIA text AI failed → the next text AI:", e.message.slice(0, 160)); } }
  // (v326) no Claude / Qwen: MiniMax's text AI when its key is saved (the owner's pay-as-you-go key), even without "everything on MiniMax"
  if (!claudeOrQwen() && mmTextAny326() && !mmText237() && !(opts.provider === "claude" || opts.provider === "qwen")) return llmDirect(prompt, { ...opts, provider: "minimax" });
  return llmDirect(prompt, opts);
}
async function llmDirect(prompt, { maxTokens = 8000, system, timeoutMs = 120000, tier, images, provider } = {}) {
  const pref = provider === "claude" || provider === "qwen" || provider === "minimax" ? provider : null;
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(BASE(pref) + "/v1/messages", {
      method: "POST", signal: ctl.signal,
      headers: { "x-api-key": KEY(pref), Authorization: "Bearer " + KEY(pref), "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: (pref === "minimax" ? TXT(pref)?.model : modelFor(tier, pref)) || directInfo(pref).model, max_tokens: maxTokens, ...(system ? { system } : {}), messages: [{ role: "user", content: images && images.length ? [...images.map((d) => { const m = /^data:(image\/[a-z+]+);base64,(.+)$/.exec(d) || []; return { type: "image", source: { type: "base64", media_type: m[1] || "image/png", data: m[2] || "" } }; }), { type: "text", text: prompt }] : prompt }] })
    });
    const txt = await r.text(); let d; try { d = JSON.parse(txt); } catch { d = { raw: txt }; }
    if (!r.ok) throw new Error(`LLM (${directInfo(pref).provider}) ${r.status}: ${d.error?.message || d.message || txt.slice(0, 200)}`);
    const out = (d.content || []).filter((c) => c.type === "text").map((c) => c.text).join("\n");
    if (!out) throw new Error("LLM returned no text");
    return out;
  } finally { clearTimeout(t); }
}
/** An answer that was cut off or has small slips (a comma too many, a line break inside words) → the object, as far as it goes. */
export function mendJson(text) { let out = "", str = false, esc = false; const st = [], good = []; for (const c of text) { if (str) { if (esc) { esc = false; out += c; continue; } if (c === "\\") { esc = true; out += c; continue; } if (c === '"') { str = false; out += c; good.push([out.length, st.slice()]); continue; } out += c === "\n" ? "\\n" : c === "\t" ? "\\t" : c === "\r" ? "" : c; continue; } if (c === '"') { str = true; out += c; continue; } if (c === "{" || c === "[") st.push(c === "{" ? "}" : "]"); if (c === "}" || c === "]") { if (st.at(-1) !== c) break; st.pop(); out = out.replace(/,\s*$/, ""); } out += c; if (c === "}" || c === "]") good.push([out.length, st.slice()]); if (!st.length) break; } const close = (t, s) => { try { const v = JSON.parse(t.replace(/[,:]\s*$/, "") + s.slice().reverse().join("")); return v && typeof v === "object" ? v : undefined; } catch { return undefined; } }; if (!st.length) return close(out, []); for (let i = good.length - 1; i >= 0 && i > good.length - 60; i--) { const v = close(out.slice(0, good[i][0]), good[i][1]); if (v !== undefined && Object.keys(v).length) return v; } return undefined; }
export async function llmJson(prompt, opts) {
  const text = await llm(prompt + "\n\nRespond with only the JSON object — no prose, no code fences.", opts);
  const s = text.indexOf("{"), e = text.lastIndexOf("}");
  if (s >= 0) { if (e > s) try { return JSON.parse(text.slice(s, e + 1)); } catch { /* put right below */ } const m = mendJson(text.slice(s)); if (m !== undefined) return m; }
  // asked once more, with what came back; then it is told in words
  if (!opts?.again411) return llmJson(prompt + "\n\nYour last answer wasn't valid JSON" + (text ? " (it began: " + text.slice(0, 120).replace(/\s+/g, " ") + ")" : "") + ". Answer again, shorter, with one complete JSON object.", { ...opts, again411: true });
  throw Object.assign(new Error("The text AI's answer couldn't be read. Try again."), { code: 502, errorAr: "تعذّرت قراءة جواب الذكاء النصي. أعد المحاولة." });
}
