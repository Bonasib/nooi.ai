// Where the files live: this computer's disk, or any server that speaks S3 (Garage, SeaweedFS, MinIO, Ceph, a cloud's bucket).
// A key is made here from server-made ids: assets/<project>/<file> · outputs/<job>/<try>/<file>.
import crypto from "node:crypto"; import fs from "node:fs"; import http from "node:http"; import https from "node:https"; import path from "node:path"; import { Readable, Transform } from "node:stream"; import { pipeline } from "node:stream/promises"; import type { Config } from "../config.ts"; import { inside } from "../ids.ts";
export interface StorageProvider {
  readonly name: string;
  /** The whole file or nothing. */
  put(key: string, file: string, mime: string, signal?: AbortSignal): Promise<void>;
  /** A copy for a job's folder. Never opened for writing by anyone. */
  fetch(key: string, to: string, signal?: AbortSignal): Promise<void>;
  size(key: string): Promise<number | null>;
  read(key: string, range?: { start: number; end: number }): Promise<Readable>;
  /** A key, or everything under a folder (ending with /). */
  remove(key: string): Promise<void>;
  check(): Promise<void>;
}
const SEG = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,150}$/;
export const okKey = (key: string, folder = false) => { const s = key.split("/"); if (folder && s.at(-1) === "") s.pop(); return s.length >= 2 && s.length <= 6 && s.every((x) => SEG.test(x) && !x.includes("..")); };
const mustBe = (key: string, folder = false) => { if (!okKey(key, folder)) throw new Error("not a storage key"); return key; };

export class LocalStorage implements StorageProvider {
  readonly name = "local"; readonly root: string;
  constructor(root: string) { fs.mkdirSync(root, { recursive: true, mode: 0o700 }); this.root = fs.realpathSync(root); }
  /** The real place of a file that is there; a link that leads out is as good as no file. */
  private at(key: string) { const p = inside(this.root, mustBe(key)); if (!p || !fs.statSync(p).isFile()) throw Object.assign(new Error("no such file"), { code: "ENOENT" }); return p; }
  async put(key: string, file: string, _mime: string, signal?: AbortSignal) {
    const to = path.join(this.root, mustBe(key)), dir = path.dirname(to); fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); if (!inside(this.root, path.dirname(key))) throw new Error("the storage folder leads out of itself");
    const tmp = path.join(dir, `.${crypto.randomBytes(8).toString("hex")}.part`);
    try { await pipeline(fs.createReadStream(file), fs.createWriteStream(tmp, { flags: "wx", mode: 0o600, flush: true }), { signal }); await fs.promises.rename(tmp, to); } catch (e) { await fs.promises.rm(tmp, { force: true }); throw e; }
  }
  async fetch(key: string, to: string) { const from = this.at(key); await fs.promises.mkdir(path.dirname(to), { recursive: true }); try { await fs.promises.link(from, to); } catch { await fs.promises.copyFile(from, to, fs.constants.COPYFILE_EXCL); } }
  async size(key: string) { try { return fs.statSync(this.at(key)).size; } catch (e) { if ((e as { code?: string }).code === "ENOENT") return null; throw e; } }
  async read(key: string, range?: { start: number; end: number }) { return fs.createReadStream(this.at(key), range); }
  async remove(key: string) { mustBe(key, true); if (key.endsWith("/")) { const d = inside(this.root, key.slice(0, -1)); if (d && d !== this.root) await fs.promises.rm(d, { recursive: true, force: true }); } else await fs.promises.rm(path.join(this.root, key), { force: true }); }
  async check() { fs.accessSync(this.root, fs.constants.W_OK); }
}

// ---- S3: signature version 4 (from the site's lib/bucket388.js, which is tested against AWS's own examples)
const hmac = (k: crypto.BinaryLike, s: string) => crypto.createHmac("sha256", k).update(s).digest(), hex = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
const enc = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
export function signS3(o: { method: string; url: string; region: string; key: string; secret: string; now?: Date; headers?: Record<string, string | number>; payload?: string; service?: string }): Record<string, string> {
  const u = new URL(o.url), t = (o.now ?? new Date()).toISOString().replace(/[-:]|\.\d{3}/g, ""), day = t.slice(0, 8), payload = o.payload ?? "UNSIGNED-PAYLOAD", service = o.service ?? "s3";
  const h: Record<string, string> = { host: u.host, "x-amz-content-sha256": payload, "x-amz-date": t, ...Object.fromEntries(Object.entries(o.headers ?? {}).map(([k, v]) => [k.toLowerCase(), String(v).trim()])) }, names = Object.keys(h).sort();
  const q = [...u.searchParams].map(([k, v]) => enc(k) + "=" + enc(v)).sort().join("&"), scope = `${day}/${o.region}/${service}/aws4_request`;
  const canon = [o.method, u.pathname.split("/").map((p) => enc(decodeURIComponent(p))).join("/"), q, ...names.map((n) => n + ":" + h[n]), "", names.join(";"), payload].join("\n");
  const sig = crypto.createHmac("sha256", hmac(hmac(hmac(hmac("AWS4" + o.secret, day), o.region), service), "aws4_request")).update(["AWS4-HMAC-SHA256", t, scope, hex(canon)].join("\n")).digest("hex");
  return { ...h, authorization: `AWS4-HMAC-SHA256 Credential=${o.key}/${scope}, SignedHeaders=${names.join(";")}, Signature=${sig}` };
}
export class S3Storage implements StorageProvider {
  readonly name = "s3"; constructor(private c: { endpoint: string; bucket: string; key: string; secret: string; region: string; prefix: string }) {}
  private ask(method: string, key: string, o: { query?: string; headers?: Record<string, string | number>; body?: Readable; signal?: AbortSignal } = {}): Promise<http.IncomingMessage> {
    const name = [this.c.prefix, key].filter(Boolean).join("/"), url = `${this.c.endpoint}/${enc(this.c.bucket)}/${name.split("/").map(enc).join("/")}${o.query ? "?" + o.query : ""}`, headers = signS3({ method, url, region: this.c.region, key: this.c.key, secret: this.c.secret, headers: o.headers });
    return new Promise((ok, no) => { const rq = (url.startsWith("https:") ? https : http).request(url, { method, headers, signal: o.signal, timeout: 60_000 }, ok); rq.on("timeout", () => rq.destroy(new Error("the file storage doesn't answer"))); rq.on("error", no); if (o.body) pipeline(o.body, rq).catch(no); else rq.end(); });
  }
  private async text(r: http.IncomingMessage) { let s = ""; for await (const x of r) if (s.length < 4_000_000) s += x; return s; }
  private async fine(r: http.IncomingMessage) { const s = await this.text(r); if (r.statusCode! > 299) throw this.bad(r, s); return s; }
  private bad(r: http.IncomingMessage, s = "") { return Object.assign(new Error(`the file storage answered ${r.statusCode} ${/<Code>([^<]+)/.exec(s)?.[1] ?? ""}`.trim()), { code: r.statusCode === 404 ? "ENOENT" : "S3" }); }
  async put(key: string, file: string, mime: string, signal?: AbortSignal) {
    const size = (await fs.promises.stat(file)).size; await this.fine(await this.ask("PUT", mustBe(key), { headers: { "content-length": size, "content-type": mime }, body: fs.createReadStream(file), signal }));
    if ((await this.size(key)) !== size) throw new Error("the copy in the file storage isn't whole");
  }
  async fetch(key: string, to: string, signal?: AbortSignal) {
    await fs.promises.mkdir(path.dirname(to), { recursive: true }); const r = await this.ask("GET", mustBe(key), { signal }); if (r.statusCode! > 299) throw this.bad(r, await this.text(r));
    const tmp = to + ".part", want = Number(r.headers["content-length"]); let n = 0; const count = new Transform({ transform(b, _e, cb) { n += b.length; cb(null, b); } });
    try { await pipeline(r, count, fs.createWriteStream(tmp, { flags: "wx" }), { signal }); if (Number.isFinite(want) && n !== want) throw new Error("the file came in part only"); await fs.promises.rename(tmp, to); } catch (e) { await fs.promises.rm(tmp, { force: true }); throw e; }
  }
  async size(key: string) { const r = await this.ask("HEAD", mustBe(key)); r.resume(); if (r.statusCode === 404) return null; if (r.statusCode! > 299) throw this.bad(r); return Number(r.headers["content-length"]); }
  async read(key: string, range?: { start: number; end: number }) { const r = await this.ask("GET", mustBe(key), { headers: range ? { range: `bytes=${range.start}-${range.end}` } : {} }); if (r.statusCode! > 299) throw this.bad(r, await this.text(r)); return r; }
  async remove(key: string) {
    mustBe(key, true); if (!key.endsWith("/")) { const r = await this.ask("DELETE", key); if (r.statusCode !== 404) await this.fine(r); else r.resume(); return; }
    const pre = [this.c.prefix, key].filter(Boolean).join("/"), un = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
    for (let round = 0; round < 10_000; round++) {   // (what was listed is deleted, so the first page is always the next one)
      const c = this.c, url = `${c.endpoint}/${enc(c.bucket)}?list-type=2&max-keys=1000&prefix=${enc(pre)}`, headers = signS3({ method: "GET", url, region: c.region, key: c.key, secret: c.secret });
      const s = await this.fine(await new Promise<http.IncomingMessage>((ok, no) => (url.startsWith("https:") ? https : http).get(url, { headers, timeout: 60_000 }, ok).on("error", no)));
      const keys = [...s.matchAll(/<Key>([^<]+)<\/Key>/g)].map((m) => un(m[1]!)).filter((k) => k.startsWith(pre)); if (!keys.length) return;
      for (const k of keys) await this.remove(k.slice(c.prefix ? c.prefix.length + 1 : 0));
    }
  }
  async check() { await this.size("health/check"); }
}
export const makeStorage = (c: Config["storage"]): StorageProvider => (c.kind === "s3" ? new S3Storage(c) : new LocalStorage(c.dir));
