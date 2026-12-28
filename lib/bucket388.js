// v388: the media files in an object store too (Cloudflare R2, Amazon S3, Backblaze B2, MinIO… — anything that speaks S3), so the
// VPS's disk is no longer the only place they are and no longer fills up. Off until a bucket is saved: Admin → AI providers →
// Other services → File storage (or S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY, S3_SECRET_KEY, S3_REGION, S3_KEEP_DAYS).
//  · every file in media/ goes to the bucket within a few minutes and is checked there (its size, asked back)
//  · keepDays = N: a file not touched for N days, and surely in the bucket, leaves this disk. Empty or 0: nothing leaves (a second copy)
//  · a file that isn't here is brought back by itself when someone opens it, or when a request names it or a job it belongs to — its
//    address (/media/…) never changes
//  · an account that is deleted: its files leave the bucket too
import crypto from "crypto"; import fs from "fs"; import http from "http"; import https from "https"; import path from "path"; import { pipeline } from "stream/promises";
import { MEDIA_DIR } from "./media.js"; import { cfg } from "./settings.js"; import { user } from "./store.js";
const FILE = path.resolve("data/bucket388.json"), NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,200}$/, RE = /\/media\/([A-Za-z0-9][A-Za-z0-9._-]{0,200})/g;
export const bucketCfg = () => { const c = cfg("bucket"); if (!c.baseUrl || !c.bucket || !c.accessKey || !c.secretKey || process.env.NOOI_STAGE === "1") return null;
  return { endpoint: String(c.baseUrl).trim().replace(/\/+$/, ""), bucket: String(c.bucket).trim(), key: String(c.accessKey).trim(), secret: String(c.secretKey).trim(), region: String(c.region || "auto").trim(), keep: Math.max(0, +c.keepDays || 0) }; };
let st = null; const state = () => { if (!st) { try { st = JSON.parse(fs.readFileSync(FILE, "utf8")); } catch { st = {}; } st.f = st.f || {}; st.gone = st.gone || []; } return st; };
let tm = null; const keep = () => { if (tm) return; tm = setTimeout(() => { tm = null; try { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE + ".tmp", JSON.stringify(state())); fs.renameSync(FILE + ".tmp", FILE); } catch (e) { console.warn("file storage list:", e.message); } }, 1000); tm.unref(); };
export const BUCKET = { sent: 0, left: 0, back: 0, err: null, last: 0 };

// ---- S3's signature (version 4), the body itself not signed (HTTPS protects it) so a large file is streamed
const hmac = (k, s) => crypto.createHmac("sha256", k).update(s).digest(), hex = (s) => crypto.createHash("sha256").update(s).digest("hex");
const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
export function sign388({ method, url, region, key, secret, now = new Date(), headers = {}, payload = "UNSIGNED-PAYLOAD", service = "s3" }) {
  const u = new URL(url), t = now.toISOString().replace(/[-:]|\.\d{3}/g, ""), day = t.slice(0, 8);
  const h = { host: u.host, "x-amz-content-sha256": payload, "x-amz-date": t, ...Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), String(v).trim()])) }, names = Object.keys(h).sort();
  const q = [...u.searchParams].map(([k, v]) => enc(k) + "=" + enc(v)).sort().join("&"), scope = `${day}/${region}/${service}/aws4_request`;
  const canon = [method, u.pathname.split("/").map((p) => enc(decodeURIComponent(p))).join("/"), q, ...names.map((n) => n + ":" + h[n]), "", names.join(";"), payload].join("\n");
  const sig = crypto.createHmac("sha256", hmac(hmac(hmac(hmac("AWS4" + secret, day), region), service), "aws4_request")).update(["AWS4-HMAC-SHA256", t, scope, hex(canon)].join("\n")).digest("hex");
  return { ...h, authorization: `AWS4-HMAC-SHA256 Credential=${key}/${scope}, SignedHeaders=${names.join(";")}, Signature=${sig}` };
}
function ask(c, method, name, { headers = {}, from = null, to = null, ms = 600000 } = {}) {
  const url = `${c.endpoint}/${enc(c.bucket)}/${name ? "media/" + enc(name) : ""}`, h = sign388({ method, url, region: c.region, key: c.key, secret: c.secret, headers });
  return new Promise((ok, no) => { const rq = (url.startsWith("https:") ? https : http).request(url, { method, headers: h, timeout: 30000 }, (r) => { const good = r.statusCode >= 200 && r.statusCode < 300;
      if (good && to) { pipeline(r, fs.createWriteStream(to)).then(() => ok({ status: r.statusCode, headers: r.headers }), no); return; }
      let b = ""; r.on("data", (x) => { if (b.length < 2000) b += x; }); r.on("end", () => ok({ status: r.statusCode, headers: r.headers, body: b })); r.on("error", no); });
    const all = setTimeout(() => rq.destroy(new Error("took too long")), ms); rq.on("close", () => clearTimeout(all)); rq.on("timeout", () => rq.destroy(new Error("no answer"))); rq.on("error", no);
    if (from) pipeline(fs.createReadStream(from), rq).catch(no); else rq.end(); });
}
const why = (r) => "the bucket answered " + r.status + ((String(r.body || "").match(/<Code>([^<]+)/) || [])[1] ? " " + RegExp.$1 : "");
const TYPE = { mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif", mp3: "audio/mpeg", wav: "audio/wav", glb: "model/gltf-binary" };
async function put(c, name, size, mtime) {
  const r = await ask(c, "PUT", name, { from: path.join(MEDIA_DIR, name), headers: { "content-length": size, "content-type": TYPE[name.split(".").pop().toLowerCase()] || "application/octet-stream" } }); if (r.status > 299) throw new Error(why(r));
  const h = await ask(c, "HEAD", name, { ms: 30000 }); if (h.status > 299 || +h.headers["content-length"] !== size) throw new Error("the copy in the bucket isn't whole");
  state().f[name] = [size, mtime]; BUCKET.sent++; BUCKET.last = Date.now(); keep();
}
// ---- every few minutes: what is new goes there, what is old (keepDays) leaves this disk
let sweeping = null;
export function sweep388(now = Date.now()) { return (sweeping = sweeping || (async () => { const c = bucketCfg(); if (!c) return; const s = state(); BUCKET.err = null;
  for (const n of [...s.gone]) { const r = await ask(c, "DELETE", n, { ms: 30000 }); if (r.status < 300 || r.status === 404) { s.gone = s.gone.filter((x) => x !== n); delete s.f[n]; keep(); } }
  const list = []; for (const n of await fs.promises.readdir(MEDIA_DIR)) { if (!NAME.test(n) || n.endsWith(".part388")) continue; const f = await fs.promises.stat(path.join(MEDIA_DIR, n)).catch(() => null); if (f && f.isFile()) list.push([n, f.size, Math.round(f.mtimeMs)]); }
  const todo = list.filter(([n, size, m]) => now - m > +(process.env.S3_SETTLE_MS || 60000) && !(s.f[n] && s.f[n][0] === size && s.f[n][1] === m)); let i = 0, bad = 0; BUCKET.left = todo.length;
  await Promise.all([0, 1, 2].map(async () => { while (i < todo.length && bad < 5) { const [n, size, m] = todo[i++]; try { await put(c, n, size, m); } catch (e) { bad++; BUCKET.err = String(e.message).slice(0, 200); } BUCKET.left = Math.max(0, BUCKET.left - 1); } }));
  if (bad) console.warn("file storage:", BUCKET.err, bad >= 5 ? "(tried again at the next round)" : "");
  if (c.keep > 0) for (const [n, size, m] of list) { const k = s.f[n]; if (now - m < c.keep * 864e5 || !k || k[0] !== size || k[1] !== m) continue;
    const h = await ask(c, "HEAD", n, { ms: 30000 }).catch(() => null); if (h && h.status < 300 && +h.headers["content-length"] === size) await fs.promises.unlink(path.join(MEDIA_DIR, n)).catch(() => {}); else delete s.f[n]; }
})().catch((e) => { BUCKET.err = String(e.message).slice(0, 200); console.warn("file storage:", e.message); }).finally(() => { sweeping = null; })); }
// ---- a file that only the bucket has comes back
const coming = new Map(); const here = (n) => fs.existsSync(path.join(MEDIA_DIR, n));
export function bringBack(name) { if (here(name)) return Promise.resolve(true); const c = bucketCfg(), k = state().f[name]; if (!c || !k) return Promise.resolve(false);
  if (!coming.has(name)) coming.set(name, (async () => { const f = path.join(MEDIA_DIR, name), part = f + ".part388"; try { const r = await ask(c, "GET", name, { to: part }); if (r.status > 299 || fs.statSync(part).size !== k[0]) throw new Error(r.status > 299 ? why(r) : "not whole");
      fs.renameSync(part, f); k[1] = Math.round(fs.statSync(f).mtimeMs); BUCKET.back++; keep(); return true; } catch (e) { console.warn("file storage: " + name + " didn't come back —", e.message); await fs.promises.unlink(part).catch(() => {}); return false; } finally { coming.delete(name); } })());
  return coming.get(name); }
export function forget388(name) { const s = state(); if (s.f[name] && !s.gone.includes(name)) { s.gone.push(name); keep(); } }
// before /media: a file opened by its address
export const bucketMedia = (req, res, next) => { const n = path.basename(decodeURIComponent(req.path || "").replace(/\/$/, "")) || ""; if (!NAME.test(n) || !state().f[n] || here(n)) return next(); bringBack(n).then(() => next(), next); };
// a request that names files, or jobs of the account (their results): what isn't here is brought back before it is answered
export async function bucketFor(uid, body) { if (!body || typeof body !== "object" || !Object.keys(state().f).length || !bucketCfg()) return; const want = new Set(), jobs = user(uid).jobs || {}; let n = 0;
  const add = (s) => { for (const m of String(s).matchAll(RE)) want.add(m[1]); };
  const walk = (v, d) => { if (n++ > 5000 || d > 12) return; if (typeof v === "string") { if (v.includes("/media/")) add(v); else if (v.length < 40 && Object.prototype.hasOwnProperty.call(jobs, v)) add(JSON.stringify(jobs[v])); } else if (v && typeof v === "object") for (const x of Object.values(v)) walk(x, d + 1); };
  walk(body, 0); await Promise.all([...want].filter((x) => state().f[x] && !here(x)).slice(0, 60).map(bringBack)); }
export async function testBucket388() { const c = bucketCfg(); if (!c) return { ok: false, error: "Fill in the address, the bucket, and both keys." }; const n = "nooi-test-" + crypto.randomBytes(6).toString("hex") + ".txt", f = path.join(MEDIA_DIR, n);
  try { fs.writeFileSync(f, "nooi"); const p = await ask(c, "PUT", n, { from: f, headers: { "content-length": 4, "content-type": "text/plain" }, ms: 20000 }); if (p.status > 299) return { ok: false, error: why(p) }; const g = await ask(c, "GET", n, { ms: 20000 }); const d = await ask(c, "DELETE", n, { ms: 20000 });
    return g.body !== "nooi" ? { ok: false, error: "written, but can't be read back: " + why(g) } : d.status > 299 ? { ok: false, error: "can't delete there (" + why(d) + ") — the key needs read, write and delete" } : { ok: true }; }
  catch (e) { return { ok: false, error: e.message }; } finally { try { fs.unlinkSync(f); } catch {} } }
export function bucketState() { const c = bucketCfg(); if (!c) return { on: false }; const f = Object.values(state().f); return { on: true, files: f.length, bytes: f.reduce((a, x) => a + x[0], 0), left: BUCKET.left, back: BUCKET.back, keepDays: c.keep, error: BUCKET.err, last: BUCKET.last }; }
export function startBucket388() { if (process.env.NOOI_STAGE === "1") return; const every = +(process.env.S3_SWEEP_MS || 180000); setTimeout(sweep388, Math.min(every, 20000)).unref(); setInterval(sweep388, every).unref(); }
