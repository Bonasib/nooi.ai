// Provider error classes → one user-facing message each, plus retry policy.
export function providerError(name, status, body) {
  const text = String(body || "").slice(0, 300);
  const e = new Error(`${name} ${status}: ${text}`);
  e.status = status; e.provider = name;
  e.type = status === 401 || status === 403 ? "auth" : status === 429 ? "rate" : status >= 500 ? "provider" : status === 402 ? "quota" : "input";
  e.retryable = e.type === "rate" || e.type === "provider";
  return e;
}
// (v185: an engine that says its balance is used up with a 500 — not a passing fault to ask again, and not worth another model)
const NO_CREDIT185 = /credits? insufficient|insufficient (credits?|balance|funds)|balance isn.t enough|top up to continue/i;
export function classify(e) {
  if (e && e.type) { if (e.type !== "quota" && NO_CREDIT185.test(String(e.message || ""))) { e.type = "quota"; e.retryable = false; } return e; }
  const m = String(e && e.message || e).match(/\b(\d{3})\b/); const st = m ? +m[1] : 0;
  const out = new Error(String(e && e.message || e)); out.status = st;
  out.type = /timeout|ECONN|ENOTFOUND|fetch failed|network/i.test(out.message) ? "network" : NO_CREDIT185.test(out.message) ? "quota" : st === 401 || st === 403 ? "auth" : st === 429 ? "rate" : st >= 500 ? "provider" : st === 402 ? "quota" : "input";
  out.retryable = ["network", "rate", "provider"].includes(out.type); if (e && e.noFallback) { out.noFallback = true; out.retryable = false; }
  for (const k of ["userMsg", "userMsgAr", "notOpen250", "mmShut357", "unsure"]) if (e && e[k]) out[k] = e[k];   // (v252: the maker's own words for the customer were lost here — "couldn't process this request")
  return out;
}
export const USER_MSG = {
  auth: "The AI provider rejected our key — support has been notified. Your credits were refunded.",
  rate: "High demand right now — we retried automatically. Please try again in a minute.",
  provider: "The AI provider is temporarily unavailable. Your credits were refunded.",
  network: "We couldn't reach the AI provider. Your credits were refunded.",
  quota: "The AI engine can't take new work right now — the site's team has been told. Your credits were refunded; please try again a little later.",
  input: "The provider couldn't process this request. Try rephrasing or a different model."
};
// v393: what a customer reads. An error that still carries the engine's own words (a status code, JSON, an address, "Error: …") becomes the
// sentence of its class; the owner's team reads the engine's words in the job's detail
const RAW393 = /(^|[\s(])[\w.$]*(Error|Exception)\b\s*:|\b[45]\d\d\b\s*[:{(]|[{}<>]|https?:\/\/|\w@[\w./-]+\s*:|\bapi[ _-]?key\b|\binsufficient (credits?|balance|quota)\b|\bcredits? insufficient\b/i;
export function plainError(text, type) {
  const s = String(text || ""); if (!RAW393.test(s)) return text || null;
  return USER_MSG[type] || USER_MSG[classify(new Error(s)).type] || USER_MSG.provider;
}
export async function withRetry(fn, { tries = 3, base = 1000 } = {}) {
  let last; for (let i = 0; i < tries; i++) { try { return await fn(i); } catch (e) { last = classify(e); if (last.unsure || !last.retryable || i === tries - 1) throw last; await new Promise((r) => setTimeout(r, base * Math.pow(3, i))); } } throw last;
}
