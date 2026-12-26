// v124: the site's own text files (the page is 2.7 MB) leave this server compressed — brotli (the page: about 650 KB) or gzip
// (about 920 KB) — made once in the background and kept in memory (all of them: about 3.6 MB), each with an ETag, so a returning
// visitor downloads nothing (304) and a new one gets the smallest copy their browser reads. Nginx passes an answer that is
// already compressed on as it is (before, it compressed the page itself at its lightest level, about 1 MB, on every visit).
// A changed file (an update) is read again by itself; the first visitor after a change gets it plain while it is compressed.
import zlib from "zlib";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { createRequire } from "module";
// v279: the page's own script and styles are sent minified (comments and spaces out, ~11 % fewer bytes after brotli; names
// are kept, so nothing that reads a function by name changes). NOOI_MINIFY=false sends the page as it is written.
let ES = null; try { ES = process.env.NOOI_MINIFY === "false" ? null : createRequire(import.meta.url)("esbuild"); } catch { ES = null; }
export function minifyPage(raw) {
  if (!ES) return raw;
  try {
    let s = raw.toString("utf8");
    s = s.replace(/<script>([\s\S]*?)<\/script>/g, (m, c) => c.length < 5000 ? m : "<script>" + ES.transformSync(c, { minifyWhitespace: true, minifySyntax: true, legalComments: "none", target: "es2020", charset: "utf8" }).code.replace(/<\/script/gi, "<\\/script") + "</script>");
    s = s.replace(/<style([^>]*)>([\s\S]*?)<\/style>/g, (m, a, c) => { if (c.length < 2000) return m; try { return "<style" + a + ">" + ES.transformSync(c, { loader: "css", minify: true, charset: "utf8" }).code + "</style>"; } catch { return m; } });
    return Buffer.from(s, "utf8");
  } catch (e) { console.warn("v279 minify skipped:", e.message); return raw; }
}

// v352: the page's big script is sent as parts with their content in their names (/p/<hash>.js), cut where the page's own
// version blocks start (~200 KB of source each), and its big style sheet as /p/<hash>.css. A part is kept a year by the browser,
// so after an update a returning visitor downloads only the parts that changed (usually the last one or two) instead of the
// whole script. The parts are classic scripts in the same place and order, so they share one global scope as before; the
// one difference — a function declared in a later part isn't there while an earlier part runs its top-level code — is checked
// by `node scripts/check.mjs` on the very parts sent (see loadHazards352). NOOI_SPLIT=false sends one page as before.
// v378: one file is compressed at a time. All 25 at once took every helper thread of the server for ~4 s after each start, and any request
// that looks at a file (every one passes the static folder) waited behind them
const ZQ = []; let zBusy = false; const zNext = () => { const j = ZQ.shift(); if (!j) { zBusy = false; return; } zBusy = true; j(zNext); };
const zip = (raw, done) => { ZQ.push((n) => zlib.gzip(raw, { level: 9 }, (e, o) => { if (!e) done("gz", o); n(); })); ZQ.push((n) => zlib.brotliCompress(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.length } }, (e, o) => { if (!e) done("br", o); n(); })); if (!zBusy) zNext(); };
const PARTS = new Map();   // name → { raw, gz, br, type, etag }
export const SPLIT352 = { parts: 0, bytes: 0, html: 0, off: process.env.NOOI_SPLIT === "false" };
const PDIR = () => path.join(process.cwd(), "data", "pcache");
export function cutScript352(src, target = 200000) {
  const marks = []; const re = /\n\/\* =+ (?:v\d+|LOOP \+ BOOT)/g; let m; while ((m = re.exec(src))) marks.push(m.index + 1);
  const cuts = [0]; for (const k of marks) if (k - cuts[cuts.length - 1] >= target) cuts.push(k);
  if (src.length - cuts[cuts.length - 1] < target / 4 && cuts.length > 1) cuts.pop();
  return cuts.map((c, i) => src.slice(c, cuts[i + 1] ?? src.length));
}
export function splitPage352(html) {
  if (!ES || SPLIT352.off) return null;
  try {
    let s = html.toString("utf8");
    const all = [...s.matchAll(/<script>([\s\S]*?)<\/script>/g)]; const big = all.reduce((a, b) => (b[1].length > (a ? a[1].length : 0) ? b : a), null);
    if (!big || big[1].length < 500000) return null;
    const parts = cutScript352(big[1]).map((c) => ES.transformSync(c, { minifyWhitespace: true, minifySyntax: true, legalComments: "none", target: "es2020", charset: "utf8" }).code);
    const out = [];
    const put = (code, ext) => { const name = crypto.createHash("sha1").update(code).digest("hex").slice(0, 16) + ext; out.push({ name, code, type: TYPES[ext] }); return "/p/" + name; };
    const tags = parts.map((c) => '<script src="' + put(c, ".js") + '"></script>').join("");
    s = s.slice(0, big.index) + tags + s.slice(big.index + big[0].length);
    s = s.replace(/<style([^>]*)>([\s\S]*?)<\/style>/, (m0, a, c) => { if (c.length < 20000 || a.trim()) return m0; try { return '<link rel="stylesheet" href="' + put(ES.transformSync(c, { loader: "css", minify: true, charset: "utf8" }).code, ".css") + '">'; } catch { return m0; } });
    s = minifyPage(Buffer.from(s, "utf8")).toString("utf8");
    return { html: Buffer.from(s, "utf8"), parts: out };
  } catch (e) { console.warn("v352 split skipped:", e.message); return null; }
}
function keepParts(parts) {
  let dir = null; try { dir = PDIR(); fs.mkdirSync(dir, { recursive: true }); } catch { dir = null; }
  SPLIT352.parts = parts.length; SPLIT352.bytes = 0;
  for (const p of parts) {
    SPLIT352.bytes += p.code.length; if (PARTS.has(p.name)) continue;
    const raw = Buffer.from(p.code, "utf8"), c = { raw, type: p.type, gz: null, br: null, etag: '"' + p.name + '"' }; PARTS.set(p.name, c);
    zip(raw, (k, o) => { c[k] = o; });
    if (dir) fs.writeFile(path.join(dir, p.name), raw, () => {});
  }
  if (dir) fs.readdir(dir, (e, fl) => { if (e) return; const old = Date.now() - 14 * 864e5; for (const f of fl) fs.stat(path.join(dir, f), (e2, st) => { if (!e2 && st.mtimeMs < old && !PARTS.has(f)) fs.unlink(path.join(dir, f), () => {}); }); });
}
// the page as the server sends it (tests compare with this)
// v378: making the parts takes 4–5 seconds of this server's one thread, and every restart did it again — nobody got an answer meanwhile. The
// result is kept on disk under the page's own content (data/pcache/page-<hash>.json); deploy/update.sh makes it before the restart
const pageKey = (raw) => path.join(PDIR(), "page-" + crypto.createHash("sha1").update(raw).update("|1|" + (ES ? ES.version : "") + SPLIT352.off).digest("hex").slice(0, 20) + ".json");
function fromDisk(raw) { try { const f = pageKey(raw), d = JSON.parse(fs.readFileSync(f, "utf8")), parts = d.parts.map((name) => { const code = fs.readFileSync(path.join(PDIR(), name), "utf8"); if (crypto.createHash("sha1").update(code).digest("hex").slice(0, 16) !== name.split(".")[0]) throw 0; return { name, code, type: TYPES[path.extname(name)] }; });
  const now = new Date(); fs.utimes(f, now, now, () => {}); for (const p of parts) fs.utimes(path.join(PDIR(), p.name), now, now, () => {}); return { html: Buffer.from(d.html, "utf8"), parts }; } catch { return null; } }
function toDisk(raw, sp) { try { fs.mkdirSync(PDIR(), { recursive: true }); for (const p of sp.parts) fs.writeFileSync(path.join(PDIR(), p.name), p.code); const f = pageKey(raw); fs.writeFileSync(f + ".tmp", JSON.stringify({ html: sp.html.toString("utf8"), parts: sp.parts.map((p) => p.name) })); fs.renameSync(f + ".tmp", f); } catch { /* a full disk: made again next time */ } }
export function prepare378(file) { const raw = fs.readFileSync(file); if (!fromDisk(raw)) { const sp = splitPage352(raw); if (sp) toDisk(raw, sp); } }
export function servePage(raw) { let sp = fromDisk(raw); if (!sp && (sp = splitPage352(raw))) toDisk(raw, sp); if (sp) { keepParts(sp.parts); SPLIT352.html = sp.html.length; return sp.html; } return minifyPage(raw); }
function sendPart(req, res, name) {
  let c = PARTS.get(name);
  if (!c) { try { const raw = fs.readFileSync(path.join(PDIR(), name)); c = { raw, type: TYPES[path.extname(name)], gz: zlib.gzipSync(raw), br: null, etag: '"' + name + '"' }; PARTS.set(name, c); } catch { res.statusCode = 404; return res.end(); } }
  res.setHeader("ETag", c.etag); res.setHeader("Vary", "Accept-Encoding"); res.setHeader("Content-Type", c.type); res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  if (String(req.headers["if-none-match"] || "").includes(c.etag)) { res.statusCode = 304; return res.end(); }
  const ae = String(req.headers["accept-encoding"] || ""); let body = c.raw;
  if (c.br && /\bbr\b/.test(ae)) { body = c.br; res.setHeader("Content-Encoding", "br"); } else if (c.gz && /\bgzip\b/.test(ae)) { body = c.gz; res.setHeader("Content-Encoding", "gzip"); }
  res.setHeader("Content-Length", body.length); res.statusCode = 200; return req.method === "HEAD" ? res.end() : res.end(body);
}

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml" };
const CACHE = new Map();
export const STATIC124 = { hits: 0, br: 0, gz: 0, notModified: 0 };

function load(f, st, ext) {
  let raw = fs.readFileSync(f); if (ext === ".html" && raw.length > 500000) raw = servePage(raw);
  const c = { mtime: st.mtimeMs, size: st.size, type: TYPES[ext], raw, gz: null, br: null,
    etag: '"' + crypto.createHash("sha1").update(raw).digest("base64url").slice(0, 27) + '"' };
  CACHE.set(f, c);
  zip(raw, (k, out) => { if (out.length < raw.length) c[k] = out; });
  return c;
}
export function fastFiles(dir) {
  dir = path.resolve(dir);
  return (req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    let p; try { p = decodeURIComponent(req.path); } catch { return next(); }
    if (p.startsWith("/p/") && /^\/p\/[0-9a-f]{16}\.(js|css)$/.test(p)) return sendPart(req, res, p.slice(3));
    if (p.endsWith("/")) p += "index.html";
    if (p.split("/").some((x) => x.startsWith("."))) return next();   // (hidden files: as the static server, never served)
    const ext = path.extname(p).toLowerCase(); if (!TYPES[ext]) return next();
    const f = path.join(dir, p); if (!f.startsWith(dir + path.sep)) return next();
    let st; try { st = fs.statSync(f); } catch { return next(); }
    if (!st.isFile() || st.size < 2048 || st.size > 20e6) return next();
    let c = CACHE.get(f); if (!c || c.mtime !== st.mtimeMs || c.size !== st.size) c = load(f, st, ext);
    STATIC124.hits++;
    res.setHeader("ETag", c.etag); res.setHeader("Vary", "Accept-Encoding"); res.setHeader("Content-Type", c.type);
    res.setHeader("Cache-Control", p.startsWith("/studio/assets/") ? "public, max-age=31536000, immutable" : "no-cache");   // (asked again each visit — answered "not changed" with nothing to download; v219: the studio's built files carry their content in their names — kept a year)
    const inm = String(req.headers["if-none-match"] || ""); if (inm && inm.split(/\s*,\s*/).some((t) => t.replace(/^W\//, "") === c.etag)) { STATIC124.notModified++; res.statusCode = 304; return res.end(); }
    const ae = String(req.headers["accept-encoding"] || ""); let body = c.raw;
    if (c.br && /\bbr\b/.test(ae)) { body = c.br; res.setHeader("Content-Encoding", "br"); STATIC124.br++; }
    else if (c.gz && /\bgzip\b/.test(ae)) { body = c.gz; res.setHeader("Content-Encoding", "gzip"); STATIC124.gz++; }
    res.setHeader("Content-Length", body.length); res.statusCode = 200; return req.method === "HEAD" ? res.end() : res.end(body);
  };
}
// read and compress the page at start, so the first visitor already gets it small
export function warm(dir, files) { for (const n of files) { const f = path.join(path.resolve(dir), n); try { const st = fs.statSync(f); load(f, st, path.extname(f).toLowerCase()); } catch {} } }
