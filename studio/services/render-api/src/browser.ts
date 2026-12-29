// The second renderer: the studio's own engine (compositor, text, motion, 3D, the sound mix) in a Chromium without a window, drawing
// with software WebGL2 (SwiftShader — no graphics card on the server). FFmpeg only encodes what it draws. Used for projects the
// FFmpeg graph can't draw completely (editor-core needs.ts).
//   · Chromium opens one page, public/studio/render.html, from a small server of this job's own on 127.0.0.1 (a random port, a random
//     key as a cookie). It gives that page the project, the files files.ts allowed, and nothing else on this disk.
//   · The page can't reach anything else: names and addresses outside 127.0.0.1 don't resolve in this browser, and the page's policy
//     allows its own origin only. Google's fonts are fetched by this process (two hosts, https, kept on disk) and handed over.
//   · Frames come one after another as raw pixels, at most three on their way; each is answered once FFmpeg has taken it, so nothing
//     piles up in memory. Every ending (done, failed, cancelled, too long, the page died) kills the whole process group.
import { spawn, type ChildProcess } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { browserWork, encodeArgs, layMotions, usedRange, type Project, type RenderInput } from "@nooi/editor-core";
import { CFG } from "./config";

export interface BrowserState { ok: boolean; why?: string; sandbox?: boolean; version?: string; path?: string }
export class NoBrowser extends Error {}

const FLAGS = ["--headless=new", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--disable-accelerated-2d-canvas", "--disable-accelerated-video-decode", "--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1", "--no-proxy-server",
  "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-background-networking", "--disable-component-update", "--disable-sync", "--disable-default-apps", "--disable-breakpad", "--disable-crash-reporter",
  "--disable-dev-shm-usage", "--disable-renderer-backgrounding", "--disable-background-timer-throttling", "--disable-backgrounding-occluded-windows", "--disable-features=Translate,MediaRouter,OptimizationHints",
  "--metrics-recording-only", "--mute-audio", "--force-color-profile=srgb", "--hide-scrollbars", "--window-size=400,300", "--password-store=basic", "--use-mock-keychain"];
const CSP = "default-src 'none'; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:; worker-src 'self' blob:; frame-src 'self' blob:; connect-src 'self' blob: data:; img-src 'self' blob: data:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; base-uri 'none'; form-action 'none'";
const MIME: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".woff2": "font/woff2", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg", ".gif": "image/gif", ".mp4": "video/mp4", ".mov": "video/quicktime", ".webm": "video/webm", ".mp3": "audio/mpeg", ".wav": "audio/wav", ".glb": "model/gltf-binary" };

export function chromiumPath(): string | null {
  const c = CFG.chromium ? [CFG.chromium] : ["/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/google-chrome", "/opt/pw-browsers/chromium"];
  return c.find((x) => { try { return fs.statSync(x).isFile(); } catch { return false; } }) || null;
}
const live = new Set<ChildProcess>();
/** every process this renderer started, with its children */
export const liveProcesses = () => [...live].map((p) => p.pid!).filter(Boolean);
const killTree = (p: ChildProcess) => { live.delete(p); if (!p.pid) return; try { process.kill(-p.pid, "SIGKILL"); } catch { try { p.kill("SIGKILL"); } catch { /* gone */ } } };
process.on("exit", () => { for (const p of [...live]) killTree(p); });
// the browser and FFmpeg get no secrets (the database's address is in this process's environment)
const cleanEnv = (tmp: string) => ({ PATH: process.env.PATH || "", LANG: "C.UTF-8", HOME: tmp, TMPDIR: tmp, XDG_CONFIG_HOME: tmp, XDG_CACHE_HOME: tmp });
function start(cmd: string, args: string[], tmp: string, stdin: "pipe" | "ignore"): ChildProcess {
  const p = spawn(cmd, args, { stdio: [stdin, "ignore", "pipe"], detached: true, env: cleanEnv(tmp) }); live.add(p); p.on("close", () => live.delete(p)); p.on("error", () => live.delete(p)); return p;
}

// ---------------------------------------------------------------- fonts: Google's, through this process, kept on disk
const FONT_UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";
async function font(rel: string): Promise<{ body: Buffer; type: string } | null> {
  const css = rel.startsWith("css2?"); if (!css && !/^g\/[\w./-]+(\?[\w=&%.:+-]*)?$/.test(rel) || rel.includes("..") || rel.length > 6000) return null;
  const dir = path.join(CFG.renderDir, "fonts"), f = path.join(dir, crypto.createHash("sha1").update(rel).digest("hex") + (css ? ".css" : ".font")), type = css ? "text/css" : "font/woff2";
  const kept = () => { try { const b = fs.readFileSync(f); return b.length ? b : null; } catch { return null; } };
  const old = kept(); if (old) { try { const now = new Date(); fs.utimesSync(f, now, now); } catch { /* */ } return { body: old, type }; }
  try {
    const r = await fetch(css ? "https://fonts.googleapis.com/" + rel : "https://fonts.gstatic.com/" + rel.slice(2), { headers: { "user-agent": FONT_UA }, redirect: "error", signal: AbortSignal.timeout(15_000) }); if (!r.ok) return null;
    let b = Buffer.from(await r.arrayBuffer()); if (b.length > 20e6) return null;
    if (css) b = Buffer.from(b.toString("utf8").replaceAll("https://fonts.gstatic.com/", "/gf/g/"));
    fs.mkdirSync(dir, { recursive: true }); const tmp = f + "." + crypto.randomBytes(4).toString("hex"); fs.writeFileSync(tmp, b); fs.renameSync(tmp, f); return { body: b, type };
  } catch { return null; }
}

// ---------------------------------------------------------------- one session: the job's server, its browser, its encoder
export interface BrowserJob { id: string; project: Project; media: Record<string, string>; luts: Record<string, string>; motions?: Record<string, string>; files?: Record<string, string>; out: string;
  format: RenderInput["format"]; width: number; height: number; fps: number; quality: RenderInput["quality"]; codec?: string | null; loud?: number | null; seconds: number; device?: string }
interface Hooks { onProgress?: (k: number) => void; onKill?: (kill: (why: string) => void) => void }
const even = (x: number) => Math.max(2, Math.round(x / 2) * 2);

function serveFile(req: http.IncomingMessage, res: http.ServerResponse, f: string, extra: Record<string, string> = {}) {
  let size = 0; try { const s = fs.statSync(f); if (!s.isFile()) throw 0; size = s.size; } catch { res.writeHead(404).end(); return; }
  const h: Record<string, string | number> = { "content-type": MIME[path.extname(f).toLowerCase()] || "application/octet-stream", "accept-ranges": "bytes", "cache-control": "no-store", "x-content-type-options": "nosniff", ...extra };
  const m = /^bytes=(\d+)-(\d*)$/.exec(String(req.headers.range || "")); let a = 0, b = size - 1;
  if (m) { a = +m[1]; b = m[2] ? Math.min(+m[2], size - 1) : size - 1; if (a > b) { res.writeHead(416, { "content-range": `bytes */${size}` }).end(); return; } h["content-range"] = `bytes ${a}-${b}/${size}`; }
  h["content-length"] = size ? b - a + 1 : 0; res.writeHead(m ? 206 : 200, h); if (!size) { res.end(); return; }
  const s = fs.createReadStream(f, { start: a, end: b, highWaterMark: 1 << 20 }); s.on("error", () => res.destroy()); res.on("close", () => s.destroy()); s.pipe(res);
}
const slurp = async (req: http.IncomingMessage, max: number) => { const c: Buffer[] = []; let n = 0; for await (const b of req) { n += (b as Buffer).length; if (n > max) throw new Error("too big"); c.push(b as Buffer); } return Buffer.concat(c); };

async function session(j: BrowserJob | null, sandbox: boolean, hooks: Hooks = {}): Promise<{ webgl2: boolean; ua: string } | null> {
  const exe = chromiumPath(); if (!exe) throw new NoBrowser("Chromium isn't installed");
  if (!fs.existsSync(path.join(CFG.publicDir, "studio", "render.html"))) throw new NoBrowser("the studio's render page isn't in " + CFG.publicDir);
  const key = crypto.randomBytes(24).toString("hex"), tmp = path.join(CFG.renderDir, "tmp", (j?.id || "probe") + "-" + key.slice(0, 8)); fs.mkdirSync(tmp, { recursive: true });
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "nr-"));   // (Chromium keeps a socket there: a path over ~100 letters stops it from starting)
  const procs = new Set<ChildProcess>(); const run = (cmd: string, args: string[], stdin: "pipe" | "ignore", at = tmp) => { const p = start(cmd, args, at, stdin); procs.add(p); p.on("close", () => procs.delete(p)); return p; };
  let opened = false, over = false, last = Date.now(), probe: { webgl2: boolean; ua: string } | null = null; const W = even(j?.width || 2), H = even(j?.height || 2);
  let settle!: (e: Error | null) => void; const ended = new Promise<Error | null>((ok) => { settle = (e) => { if (!over) { over = true; ok(e); } }; }); const fail = (m: string | Error) => settle(typeof m === "string" ? new Error(m) : m);
  hooks.onKill?.((why) => fail(why));

  // ---- the encoder (starts with the first frame: the sound is complete by then)
  const soundF = path.join(tmp, "sound.f32"); let enc: ChildProcess | null = null, encErr = "", encDone: Promise<number | null> | null = null, next = 0; const turns = new Map<number, () => void>();
  const frames = j ? Math.max(1, Math.round(j.seconds * (j.format === "gif" ? Math.min(15, j.fps) : j.fps))) : 0;
  const encoder = () => {
    if (enc) return enc; const p = run(CFG.ffmpeg, encodeArgs({ W, H, fps: j!.format === "gif" ? Math.min(15, j!.fps) : j!.fps, seconds: j!.seconds, sound: fs.existsSync(soundF) ? soundF : null, out: j!.out, format: j!.format, quality: j!.quality, codec: j!.codec }), j!.format === "mp3" || j!.format === "wav" ? "ignore" : "pipe");
    p.stderr!.on("data", (b: Buffer) => { encErr = (encErr + b.toString()).slice(-2000); }); p.stdin?.on("error", () => undefined);
    encDone = new Promise((ok) => { p.on("close", (c) => { ok(c); if (c !== 0) fail(encErr.trim().split("\n").slice(-3).join(" ") || "ffmpeg " + c); }); p.on("error", (e) => { ok(-1); fail(e); }); }); enc = p; return p;
  };
  // ---- files this browser can't read (H.264 or AAC without the codecs, HEVC, ProRes…), made readable once
  const made = new Map<string, { state: "wait" | "ok" | "none" | "bad"; from: number; file: string; err?: string }>();
  const need = (kind: string, id: string): Record<string, unknown> => {
    const src = j!.media[id], a = j!.project.assets[id]; if (!src || !a) return { none: true };
    const k = kind + ":" + id, e = made.get(k); if (e) return e.state === "wait" ? { wait: true } : e.state === "ok" ? { url: "/m/" + path.basename(e.file), from: e.from } : e.state === "none" ? { none: true } : { error: `${a.name}: ${e.err}` };
    const [u0, u1] = usedRange(j!.project, id), dur = a.duration || 0, ext = path.extname(src).toLowerCase(); let size = 0; try { size = fs.statSync(src).size; } catch { return { error: a.name + ": the file is gone" }; }
    if (kind === "sound" && [".webm", ".ogg", ".opus", ".mp3", ".wav", ".flac"].includes(ext) && size < 60e6 && dur < 600) return { url: "/f/" + encodeURIComponent(id), from: 0 };
    const cut = dur > (kind === "sound" ? 300 : 60) && u1 - u0 + 4 < dur * 0.7, from = cut ? Math.max(0, u0 - 2) : 0, range = cut ? ["-t", String(u1 + 2 - from)] : [];
    const file = path.join(tmp, crypto.createHash("sha1").update(k).digest("hex").slice(0, 16) + (kind === "sound" ? ".wav" : ".webm")), m = { state: "wait" as "wait" | "ok" | "none" | "bad", from, file, err: "" }; made.set(k, m);
    const p = run(CFG.ffmpeg, ["-y", "-nostdin", "-loglevel", "error", ...(from ? ["-ss", String(from)] : []), "-i", src, ...range, ...(kind === "sound" ? ["-map", "0:a:0", "-ac", "2", "-ar", "48000", "-c:a", "pcm_s16le"]
      : ["-map", "0:v:0", "-an", "-fps_mode", "passthrough", ...(from ? ["-output_ts_offset", String(from)] : []), "-c:v", "libvpx-vp9", "-pix_fmt", "yuv420p", "-deadline", "realtime", "-cpu-used", "8", "-row-mt", "1", "-tile-columns", "2", "-crf", "14", "-b:v", "0", "-g", "30"]), file], "ignore");
    let err = ""; p.stderr!.on("data", (b) => { err = (err + b).slice(-600); }); p.on("error", (x) => { m.state = "bad"; m.err = x.message; });
    p.on("close", (c) => { if (c === 0 && fs.existsSync(file)) m.state = "ok"; else if (kind === "sound" && /matches no streams/.test(err)) m.state = "none"; else { m.state = "bad"; m.err = "couldn't be read (" + (err.trim().split("\n").pop() || "ffmpeg " + c).slice(0, 160) + ")"; } });
    return { wait: true };
  };

  const srv = http.createServer((req, res) => { void handle(req, res).catch(() => { if (!res.headersSent) res.writeHead(500); res.end(); }); }); srv.requestTimeout = 0; srv.timeout = 0;
  const sameKey = (s: string) => s.length === key.length && crypto.timingSafeEqual(Buffer.from(s), Buffer.from(key));
  async function handle(req: http.IncomingMessage, res: http.ServerResponse) {
    const url = new URL(req.url || "/", "http://x"), p = decodeURIComponent(url.pathname), port = (srv.address() as { port: number }).port;
    if (req.headers.host !== "127.0.0.1:" + port) { res.writeHead(403).end(); return; }
    // the key opens the page once; from then on it is a cookie scripts can't read
    if (p.startsWith("/open/")) { if (opened || !sameKey(p.slice(6))) { res.writeHead(403).end(); return; } opened = true; res.writeHead(302, { location: "/studio/render.html", "set-cookie": `k=${key}; HttpOnly; SameSite=Strict; Path=/` }).end(); return; }
    if (!sameKey(/(?:^|;\s*)k=([0-9a-f]+)/.exec(String(req.headers.cookie || ""))?.[1] || "")) { res.writeHead(403).end(); return; }
    last = Date.now();
    if (req.method === "GET") {
      if (p.startsWith("/studio/") || p.startsWith("/fonts/")) { const f = path.resolve(CFG.publicDir, "." + p), root = path.join(CFG.publicDir, p.startsWith("/studio/") ? "studio" : "fonts"); if (!f.startsWith(root + path.sep)) { res.writeHead(404).end(); return; } serveFile(req, res, f, f.endsWith(".html") ? { "content-security-policy": CSP } : {}); return; }
      if (p.startsWith("/gf/")) { const f = await font(url.pathname.slice(4) + url.search); if (!f) { res.writeHead(400).end(); return; } res.writeHead(200, { "content-type": f.type }).end(f.body); return; }
      if (p === "/job") { res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(j ? { project: j.project, format: j.format, width: W, height: H, fps: j.fps, quality: j.quality || "high", loud: j.loud ?? null, device: !!j.device } : { probe: true })); return; }
      if (!j) { res.writeHead(404).end(); return; }
      if (p === "/alive") { res.writeHead(200); res.write(" "); res.on("close", () => { if (!over) setTimeout(() => fail("the server's browser stopped (it may have run out of memory)"), 300); }); return; }
      if (p.startsWith("/f/")) { const f = j.media[p.slice(3)] || j.luts[p.slice(3)]; if (!f) { res.writeHead(404).end(); return; } serveFile(req, res, f); return; }
      if (p.startsWith("/m/")) { const e = [...made.values()].find((x) => x.state === "ok" && path.basename(x.file) === p.slice(3)); if (!e) { res.writeHead(404).end(); return; } serveFile(req, res, e.file); return; }
      const nd = /^\/need\/(video|sound)\/(.+)$/.exec(p); if (nd) { res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(need(nd[1], nd[2]))); return; }
      const extra = j.files?.[p]; if (extra) { serveFile(req, res, extra); return; }   // (a 3D model of a motion scene, by its own address)
      res.writeHead(404).end(); return;
    }
    if (req.method !== "POST") { res.writeHead(405).end(); return; }
    if (p === "/fail") { const m = (await slurp(req, 4096)).toString("utf8"); res.writeHead(200).end(); fail(m || "failed"); return; }
    if (p === "/done") { const b = (await slurp(req, 4096)).toString("utf8"); res.writeHead(200).end(); if (!j) probe = JSON.parse(b); else if (!j.device && enc == null && (j.format === "mp3" || j.format === "wav")) { encoder(); await encDone; } else if (enc) { enc.stdin?.end(); await encDone; } settle(null); return; }
    if (!j) { res.writeHead(404).end(); return; }
    if (p === "/sound") { const b = await slurp(req, 8e6); fs.appendFileSync(soundF, b); res.writeHead(200).end(); return; }
    if (p === "/device" && j.device) { await new Promise<void>((ok, no) => { const w = fs.createWriteStream(j.device!); req.pipe(w).on("finish", () => ok()).on("error", no); }); res.writeHead(200).end(); return; }
    if (p === "/frame") {
      const i = Number(url.searchParams.get("i")); if (!(i >= next && i < next + 8) || Number(req.headers["content-length"]) !== W * H * 4) { res.writeHead(400).end(); fail("a frame came out of order"); return; }
      if (i !== next) await new Promise<void>((ok) => turns.set(i, ok));
      const e = encoder(); for await (const b of req) { if (over) break; if (!e.stdin!.write(b)) await Promise.race([new Promise((ok) => e.stdin!.once("drain", ok)), encDone]); }
      next = i + 1; last = Date.now(); turns.get(next)?.(); turns.delete(next); res.writeHead(200).end(); hooks.onProgress?.(Math.min(0.99, next / frames)); return;
    }
    res.writeHead(404).end();
  }

  await new Promise<void>((ok, no) => { srv.once("error", no); srv.listen(0, "127.0.0.1", ok); });
  const port = (srv.address() as { port: number }).port, b = run(exe, [...FLAGS, ...(sandbox ? [] : ["--no-sandbox"]), "--user-data-dir=" + path.join(home, "p"), `http://127.0.0.1:${port}/open/${key}`], "ignore", home);
  let bErr = ""; b.stderr!.on("data", (x) => { bErr = (bErr + x).slice(-3000); });
  b.on("error", (e) => fail(new NoBrowser(e.message))); b.on("close", (c) => { if (!over) fail(opened ? new Error("the server's browser stopped") : new NoBrowser("Chromium didn't start (" + c + "): " + bErr.trim().split("\n").slice(-2).join(" ").slice(0, 300))); });
  const boot = setTimeout(() => { if (!opened) fail(new NoBrowser("Chromium didn't open the page in 40 s")); }, 40_000);
  const watch = setInterval(() => { if (Date.now() - last > (j ? CFG.browserStallMs : 40_000)) fail("The render stopped moving forward — try a shorter video, or export on your device."); }, 1000);
  try { const e = await ended; if (e) throw e; return probe; } finally {
    over = true; clearTimeout(boot); clearInterval(watch); for (const p of [...procs]) killTree(p); srv.closeAllConnections(); srv.close();
    for (let i = 0; i < 5; i++) { try { for (const d of [tmp, home]) fs.rmSync(d, { recursive: true, force: true }); break; } catch { await new Promise((ok) => setTimeout(ok, 200)); } }
  }
}

// ---------------------------------------------------------------- can this machine do it? (asked once, again ten minutes after a no)
let state: { s: BrowserState; at: number } | null = null, asking: Promise<BrowserState> | null = null;
export function browserState(): Promise<BrowserState> {
  if (!CFG.browser) return Promise.resolve({ ok: false, why: "off (RENDER_BROWSER=0)" });
  if (state && (state.s.ok || Date.now() - state.at < 600_000)) return Promise.resolve(state.s);
  asking ??= (async () => {
    let s: BrowserState = { ok: false };
    // Chromium's own sandbox when this machine allows it; a container without user namespaces doesn't (docs/STUDIO.md)
    for (const sandbox of CFG.browserSandbox === "off" ? [false] : CFG.browserSandbox === "require" ? [true] : [true, false]) {
      try { const r = await session(null, sandbox); s = r?.webgl2 ? { ok: true, sandbox, version: /Chrome\/([\d.]+)/.exec(r.ua)?.[1], path: chromiumPath()! } : { ok: false, why: "no WebGL2 in software" }; if (s.ok) break; } catch (e) { s = { ok: false, why: (e as Error).message.slice(0, 300) }; }
    }
    state = { s, at: Date.now() }; return s;
  })().finally(() => { asking = null; });
  return asking;
}
/** what is known now, without waiting (null = still being asked) */
export const browserKnown = (): BrowserState | null => { void browserState(); return CFG.browser ? state?.s || null : { ok: false, why: "off (RENDER_BROWSER=0)" }; };

// ---------------------------------------------------------------- one at a time by default: a 1080p render uses every core and ~1.5 GB
let busy = 0; const line: (() => void)[] = [];
export async function renderInBrowser(job: BrowserJob, hooks: Hooks = {}): Promise<void> {
  const ms = Object.entries(job.motions || {}), j: BrowserJob = ms.length ? { ...job, project: layMotions(job.project, ms.map(([k]) => k)), media: { ...job.media, ...Object.fromEntries(ms.map(([k, f]) => ["_m_" + k, f])) } } : job;
  let kill: ((why: string) => void) | null = null, dead = "", wake: (() => void) | null = null; hooks.onKill?.((why) => { dead = why; kill?.(why); wake?.(); });
  while (busy >= CFG.browsers && !dead) await new Promise<void>((ok) => { wake = ok; line.push(ok); });
  if (dead) { const i = line.indexOf(wake!); if (i >= 0) line.splice(i, 1); else line.shift()?.(); throw new Error(dead); }   // (its place in the line goes with it)
  busy++;
  try {
    const st = await browserState(); if (!st.ok) throw new NoBrowser(st.why || "no browser"); if (dead) throw new Error(dead);
    const limit = setTimeout(() => kill?.("The render took too long."), Math.max(300, browserWork(j.seconds, j.width, j.height, j.fps) * CFG.browserSlow) * 1000);
    try { await session(j, !!st.sandbox, { onProgress: hooks.onProgress, onKill: (k) => { kill = k; } }); } finally { clearTimeout(limit); }
  } finally { busy--; line.shift()?.(); }
}
