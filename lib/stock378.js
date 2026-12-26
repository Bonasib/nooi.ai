// v378: the stock library in nooi Studio — free pictures and videos to search and put on the timeline.
//   Pexels and Pixabay (videos and pictures; the owner's free key: Admin → AI providers, or PEXELS_API_KEY / PIXABAY_API_KEY) and
//   Openverse (pictures only, no key; public domain and CC0 only, so nobody has to be credited).
//   GET  /v1/stock378?q&kind=video|image&page&shape   → { items, sources, more }
//   POST /v1/stock378/use { source, id, kind }        → { url, … }   the file is kept here (Pixabay doesn't allow linking to its files)
// The page only ever sends a source and an id: the address of the file is asked from the source again, never taken from the page.
import fs from "fs";
import path from "path";
import { cfg } from "./settings.js";
import { MEDIA_DIR, publicUrl, download, saveBuffer } from "./media.js";
import { readPublic, devMode } from "./safeurl.js";
import { noteUpload } from "./account125.js";
import { user, save } from "./store.js";
import { toEnglish } from "./v88.js";

const HOSTS = { pexels: /(^|\.)pexels\.com$/, pixabay: /(^|\.)pixabay\.com$/, openverse: null };
const base = (k, d) => (process.env[k] || d).replace(/\/$/, "");
const PX = () => base("PEXELS_API", "https://api.pexels.com"), PB = () => base("PIXABAY_API", "https://pixabay.com"), OV = () => base("OPENVERSE_API", "https://api.openverse.org");
const key = (s) => String((cfg(s) || {}).apiKey || "").trim();
export const sources378 = () => ({ pexels: !!key("pexels"), pixabay: !!key("pixabay"), openverse: process.env.OPENVERSE !== "false" });
const bad = (en, ar, code = 400) => Object.assign(new Error(en), { code, errorAr: ar });
async function j(url, headers = {}) {
  const r = await fetch(url, { headers: { Accept: "application/json", "User-Agent": "nooi.ai/1.0", ...headers }, signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw Object.assign(new Error("stock source " + r.status), { status: r.status }); return r.json();
}
const n = (x) => Math.max(0, Math.round(+x || 0)), str = (x, m = 120) => String(x || "").replace(/\s+/g, " ").trim().slice(0, m);
const https = (u) => (/^https?:\/\//.test(String(u || "")) ? String(u) : null);
// a video in the size an edit needs: the biggest file whose shorter side is at most 1080
const pickV = (files) => { const f = files.filter((x) => x.w && x.h && x.url).sort((a, b) => Math.min(b.w, b.h) - Math.min(a.w, a.h)); return f.find((x) => Math.min(x.w, x.h) <= 1080) || f[f.length - 1] || null; };
const S = {
  pexels: {
    vid: (v) => { const f = pickV((v.video_files || []).filter((x) => /mp4/.test(x.file_type || "mp4")).map((x) => ({ w: n(x.width), h: n(x.height), url: https(x.link) }))); const small = [...(v.video_files || [])].filter((x) => /mp4/.test(x.file_type || "mp4") && x.width).sort((a, b) => a.width - b.width)[0];
      return f && { source: "pexels", id: String(v.id), kind: "video", thumb: https(v.image), preview: small ? https(small.link) : null, w: n(v.width), h: n(v.height), dur: +v.duration || 0, by: str(v.user && v.user.name, 60), page: https(v.url), title: str(String(v.url || "").split("/").filter(Boolean).pop()?.replace(/-?\d+$/, "").replace(/-/g, " ")), file: f.url }; },
    img: (p) => ({ source: "pexels", id: String(p.id), kind: "image", thumb: https(p.src && p.src.medium), w: n(p.width), h: n(p.height), by: str(p.photographer, 60), page: https(p.url), title: str(p.alt), file: https(p.src && (p.src.large2x || p.src.original)) }),
    async search(q, kind, page, shape) { const o = shape === "tall" ? "&orientation=portrait" : shape === "wide" ? "&orientation=landscape" : "", u = `${PX()}/${kind === "video" ? "videos" : "v1"}/search?query=${encodeURIComponent(q)}&per_page=24&page=${page}${o}`, d = await j(u, { Authorization: key("pexels") });
      return (d.videos || []).map(this.vid).concat((d.photos || []).map(this.img)).filter(Boolean); },
    async one(id, kind) { const d = await j(kind === "video" ? `${PX()}/videos/videos/${id}` : `${PX()}/v1/photos/${id}`, { Authorization: key("pexels") }); return kind === "video" ? this.vid(d) : this.img(d); } },
  pixabay: {
    vid: (v) => { const z = Object.values(v.videos || {}).map((x) => ({ w: n(x.width), h: n(x.height), url: https(x.url), thumb: https(x.thumbnail) })), f = pickV(z), t = z.filter((x) => x.url).sort((a, b) => a.w - b.w)[0];
      return f && { source: "pixabay", id: String(v.id), kind: "video", thumb: (t && t.thumb) || f.thumb, preview: t ? t.url : null, w: f.w, h: f.h, dur: +v.duration || 0, by: str(v.user, 60), page: https(v.pageURL), title: str(v.tags), file: f.url }; },
    img: (p) => ({ source: "pixabay", id: String(p.id), kind: "image", thumb: https(p.webformatURL), w: n(p.imageWidth), h: n(p.imageHeight), by: str(p.user, 60), page: https(p.pageURL), title: str(p.tags), file: https(p.largeImageURL || p.webformatURL) }),
    url: (kind, more) => `${PB()}/api/${kind === "video" ? "videos/" : ""}?key=${encodeURIComponent(key("pixabay"))}&safesearch=true${more}`,
    async search(q, kind, page, shape) { const d = await j(this.url(kind, `&q=${encodeURIComponent(q.slice(0, 100))}&per_page=24&page=${page}${kind === "image" && shape === "tall" ? "&orientation=vertical" : kind === "image" && shape === "wide" ? "&orientation=horizontal" : ""}`));
      return (d.hits || []).map(kind === "video" ? this.vid : this.img).filter(Boolean); },
    async one(id, kind) { const d = await j(this.url(kind, `&id=${id}`)), h = (d.hits || [])[0]; return h ? (kind === "video" ? this.vid(h) : this.img(h)) : null; } },
  openverse: {
    img: (p) => (["cc0", "pdm"].includes(String(p.license || "").toLowerCase()) ? { source: "openverse", id: String(p.id), kind: "image", thumb: https(p.thumbnail || p.url), w: n(p.width), h: n(p.height), by: str(p.creator, 60), page: https(p.foreign_landing_url), title: str(p.title), file: https(p.url) } : null),
    async search(q, kind, page, shape) { if (kind !== "image") return []; const d = await j(`${OV()}/v1/images/?q=${encodeURIComponent(q)}&license=cc0,pdm&mature=false&page_size=20&page=${page}${shape === "tall" ? "&aspect_ratio=tall" : shape === "wide" ? "&aspect_ratio=wide" : ""}`); return (d.results || []).map(this.img).filter(Boolean); },
    async one(id) { return this.img(await j(`${OV()}/v1/images/${id}/`)); } },
};
const CACHE = new Map(), DAY = 24 * 3600e3;   // (Pixabay asks for searches to be kept 24 hours)
async function search(q, kind, page, shape) {
  const on = sources378(), k = JSON.stringify([q, kind, page, shape, on]), hit = CACHE.get(k); if (hit && Date.now() - hit.at < DAY) return hit.v;
  const list = Object.keys(S).filter((s) => on[s] && !(s === "openverse" && kind === "video")), res = await Promise.allSettled(list.map((s) => S[s].search(q, kind, page, shape))), items = [], bySrc = {};
  res.forEach((r, i) => { if (r.status === "fulfilled") bySrc[list[i]] = r.value; else console.warn("stock378", list[i], String(r.reason && r.reason.message).slice(0, 120)); });
  const rows = Object.values(bySrc); for (let i = 0; i < Math.max(0, ...rows.map((r) => r.length)); i++) for (const r of rows) if (r[i] && r[i].thumb && r[i].file) { const { file, ...show } = r[i]; items.push(show); }   // one from each in turn
  if (list.length && !rows.length) throw bad("The stock library isn't answering right now — try again in a minute.", "مكتبة اللقطات لا تستجيب الآن — حاول بعد دقيقة.", 503);
  const v = { items, more: rows.some((r) => r.length >= 20) }; if (CACHE.size > 400) CACHE.delete(CACHE.keys().next().value); if (res.every((r) => r.status === "fulfilled")) CACHE.set(k, { at: Date.now(), v }); return v;
}
// a picture is read through the site's guarded reader (public addresses only, at every redirect) and must be one by its own bytes;
// a video comes from the source's own file servers
const isPic = (b) => (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 ? ".jpg" : b.toString("latin1", 1, 4) === "PNG" ? ".png" : b.toString("latin1", 8, 12) === "WEBP" ? ".webp" : null);
async function bring(source, kind, u) {
  if (kind === "image") { const { buf } = await readPublic(u, { http: devMode() }), e = isPic(buf); if (!e) throw bad("That file can't be used.", "لا يمكن استخدام هذا الملف."); return saveBuffer(buf, e); }
  if (!devMode() && !(/^https:/.test(u) && HOSTS[source] && HOSTS[source].test(new URL(u).hostname))) throw bad("That file can't be used.", "لا يمكن استخدام هذا الملف.");
  return download(u, ".mp4", { tries: 2, timeoutMs: 120000 });
}

export function registerStock378(app, requireUser) {
  const wrap = (fn) => async (req, res) => { try { res.json(await fn(req)); } catch (e) { const c = e.code >= 400 && e.code < 600 ? e.code : 503; if (c === 503 && !e.errorAr) console.warn("stock378", String(e.message).slice(0, 160)); res.status(c).json(e.errorAr ? { error: e.message, errorAr: e.errorAr } : { error: "The stock library isn't answering right now — try again in a minute.", errorAr: "مكتبة اللقطات لا تستجيب الآن — حاول بعد دقيقة." }); } };
  app.get("/v1/stock378", requireUser, wrap(async (req) => {
    const kind = req.query.kind === "image" ? "image" : "video", q = str(req.query.q, 100), page = Math.max(1, Math.min(20, Math.round(+req.query.page || 1))), shape = ["tall", "wide"].includes(req.query.shape) ? req.query.shape : "", on = sources378();
    const can = { video: on.pexels || on.pixabay, image: on.pexels || on.pixabay || on.openverse };
    if (!q || !can[kind]) return { items: [], sources: on, can, more: false };
    const en = /[^\u0000-\u024f]/.test(q) ? await toEnglish(q).catch(() => q) : q;   // (the sources search in English)
    return { ...(await search(String(en || q).replace(/["#]/g, "").slice(0, 100), kind, page, shape)), sources: on, can };
  }));
  app.post("/v1/stock378/use", requireUser, wrap(async (req) => {
    const b = req.body || {}, s = String(b.source || ""), id = String(b.id || ""), kind = b.kind === "image" ? "image" : "video";
    if (!Object.prototype.hasOwnProperty.call(S, s) || !sources378()[s] || !/^[a-z0-9-]{1,40}$/i.test(id) || (s === "openverse" && kind === "video")) throw bad("That isn't in the stock library.", "هذا العنصر ليس في مكتبة اللقطات.");
    const it = await S[s].one(id, kind); if (!it || !it.file) throw bad("That isn't available any more — pick another.", "لم يعد هذا متاحاً — اختر غيره.", 404);
    const U = user(req.user.uid), k = `${s}:${kind}:${id}`; U.stock378 = U.stock378 || {};
    const had = U.stock378[k]; if (had && fs.existsSync(path.join(MEDIA_DIR, path.basename(had)))) return { ...it, file: undefined, url: publicUrl(path.basename(had)) };
    const d = await bring(s, kind, it.file), ks = Object.keys(U.stock378); if (ks.length >= 500) delete U.stock378[ks[0]];
    U.stock378[k] = d.name; noteUpload(req.user.uid, d.name); save();
    return { ...it, file: undefined, url: publicUrl(d.name) };
  }));
}
