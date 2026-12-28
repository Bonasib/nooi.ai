// Website analysis: read the homepage + up to 5 inner pages, then ask Claude for a brand profile + content plan.
import { Parser } from "htmlparser2";
import { llmJson } from "../providers/anthropic.js";
import { fetchPublic } from "./safeurl.js";   // v195: public internet addresses only (every redirect hop checked) — never the server's own network
const UA = "Mozilla/5.0 (compatible; NooiStudio/1.0; +https://nooi.ai)";
const MAX_HTML = 3 * 1024 * 1024;   // a page is read up to 3 MB
async function get(url) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 15000);
  try { const r = await fetchPublic(url, { headers: { "User-Agent": UA, "Accept-Language": "ar,en;q=0.8" }, signal: ctl.signal }, { http: true }); if (!r.ok) return null;
    if (!/^text\/html|^application\/xhtml/i.test(r.headers.get("content-type") || "text/html")) return null;
    const txt = await r.text(); return txt.length > MAX_HTML ? txt.slice(0, MAX_HTML) : txt; } catch { return null; } finally { clearTimeout(t); }
}
// v387: read as a stream, tag by tag (htmlparser2), with no page tree in memory: a page made to be deeply nested can't slow the server
// (cheerio, used before, has open advisories for exactly that and doesn't work with the fixed packages yet)
export function extract(html, base) {
  const out = { title: "", description: "", og: "", theme: "", css: "", text: "", headings: [] }, links = new Set(), host = new URL(base).host;
  const SKIP = new Set(["script", "noscript", "svg", "iframe", "template"]), HEAD = new Set(["h1", "h2", "h3"]); const DEEP = new Error("too deep"); let depth = 0, skip = 0, style = 0, title = 0, body = 0, h = null;
  const p = new Parser({
    onopentag(n, a) {
      if (++depth > 1500) throw DEEP;   // (no real page is nested this deep; the parser itself gets slow there) — what was read so far is used
      if (SKIP.has(n)) skip++; if (skip) return;
      if (n === "style") style++; else if (n === "title") title++; else if (n === "body") body = 1; else if (HEAD.has(n)) h = "";
      if (a.style) out.css += " " + a.style;
      if (n === "meta") { const k = (a.name || a.property || "").toLowerCase(), v = a.content || ""; if (k === "description") out.description ||= v; else if (k === "og:description") out.og ||= v; else if (k === "theme-color") out.theme ||= v; }
      if (n === "a" && a.href) try { const u = new URL(a.href, base); if (u.host === host && links.size < 2000 && !/\.(jpg|png|pdf|zip)$/i.test(u.pathname)) links.add(u.origin + u.pathname); } catch {}
    },
    ontext(t) { if (skip) return; if (style) { out.css += t; return; } if (title) { out.title += t; return; } if (h != null) h += t; if (body && out.text.length < 60000) out.text += t; },
    onclosetag(n) { depth--; if (SKIP.has(n)) { if (skip) skip--; return; } if (skip) return; if (n === "style") style = Math.max(0, style - 1); else if (n === "title") title = 0; else if (HEAD.has(n) && h != null) { if (h.trim() && out.headings.length < 40) out.headings.push(h.trim()); h = null; } }
  }, { decodeEntities: true }); try { p.write(html); p.end(); } catch (e) { if (e !== DEEP) throw e; }
  const colors = {}; for (let c of out.css.match(/#[0-9a-f]{6}\b/gi) || []) { c = c.toLowerCase(); if (!["#ffffff", "#000000"].includes(c)) colors[c] = (colors[c] || 0) + 1; }
  return { title: out.title.trim(), description: out.description || out.og, headings: out.headings, text: out.text.replace(/\s+/g, " ").trim().slice(0, 6000),
    colors: [out.theme, ...Object.entries(colors).sort((a, b) => b[1] - a[1]).map((x) => x[0])].filter(Boolean).slice(0, 6), links: [...links] };
}
export async function analyzeSite({ url, notes = "", goals = [], platforms = [], language = "ar", count = 8, days = 14 }) {
  let site = null;
  if (url) {
    const home = await get(url);
    if (home) {
      site = extract(home, url);
      const pick = site.links.filter((l) => /about|service|product|tour|package|offer|contact|من-نحن|خدمات|عروض|باقات/i.test(decodeURIComponent(l))).slice(0, 5);
      for (const l of pick) { const h = await get(l); if (h) { const e = extract(h, l); site.text += "\n\n[" + l + "] " + e.headings.join(" | ") + " — " + e.text.slice(0, 2500); } }
      site.text = site.text.slice(0, 16000);
    }
  }
  const lang = language === "ar" ? "Arabic (Modern Standard Arabic, natural social tone)" : language === "en" ? "English" : "both Arabic and English (Arabic first, then English on a new line)";
  const prompt = `You are a senior social media strategist. Build a brand profile and a content plan.

WEBSITE: ${url || "(none)"}
${site ? `TITLE: ${site.title}\nDESCRIPTION: ${site.description}\nHEADINGS: ${site.headings.join(" | ")}\nCOLORS FOUND: ${site.colors.join(", ")}\nPAGE TEXT:\n${site.text}` : "(website could not be read)"}
OWNER NOTES:\n${notes || "(none)"}
GOALS: ${goals.join(", ")}
PLATFORMS: ${platforms.join(", ")}

Use only facts from the website and notes. Never invent prices, addresses or claims — use placeholders like [price].
Write exactly ${count} posts spread over ${days} days, mixing formats (reel, post, carousel, story) and rotating platforms from the list. Scroll-stopping hooks, ready-to-post captions with a clear call to action. "visual" = a concrete English prompt for an AI video/image generator. All other text in ${lang}.
Return JSON: {"profile":{"brand":"","summary":"","audience":"","tone":"","pillars":[""],"offerings":[""],"colors":["#hex"],"hashtags":["#"],"best_times":{"platform":["HH:MM"]}},"plan":[{"day":1,"platform":"","format":"reel|post|carousel|story","title":"","hook":"","caption":"","hashtags":["#"],"visual":"","cta":""}]}`;
  const out = await llmJson(prompt, { maxTokens: 12000, tier: "complex" });
  if (site && out.profile && (!out.profile.colors || !out.profile.colors.length)) out.profile.colors = site.colors;
  return out;
}
