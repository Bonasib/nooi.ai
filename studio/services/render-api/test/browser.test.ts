/* eslint-disable @typescript-eslint/no-explicit-any */
// v390: the studio's own engine on the server. A project using what the FFmpeg graph leaves out (studio lights, effects, a film-strip
// cut, a title that pops in, moving keyframes, a motion graphic drawn by code) is made through the API by Chromium without a graphics
// card, and its frames are the ones a device export of the same project has. Needs Chromium and the built studio (public/studio/render.html).
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import type { FastifyInstance } from "fastify";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "nooi-br-")), media = path.join(root, "media"), out = path.join(root, "out"); fs.mkdirSync(media, { recursive: true });
Object.assign(process.env, { MEDIA_DIR: media, UPLOAD_DIR: path.join(root, "up"), RENDER_DIR: out, RENDER_CONCURRENCY: "2", CLAMAV_HOST: "", DATABASE_URL: "", REDIS_URL: "" });
let fake: http.Server, app: FastifyInstance, base = "", B: typeof import("../src/browser"), C: typeof import("@nooi/editor-core"), up: any, hits: string[] = [], outside: http.Server, outPort = 0;
const H = (u = "boss") => ({ authorization: "Bearer " + u, "content-type": "application/json" });
const ff = (...a: string[]) => execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...a], { maxBuffer: 1 << 28 });
const W = 320, HH = 180, FPS = 25;
/** every frame as small RGB pictures */
const frames = (f: string) => { const b = ff("-i", f, "-vf", `scale=${W}:${HH}`, "-pix_fmt", "rgb24", "-f", "rawvideo", "-"); const n = W * HH * 3; return Array.from({ length: Math.floor(b.length / n) }, (_, i) => b.subarray(i * n, (i + 1) * n)); };
const psnr = (a: Buffer, b: Buffer) => { let s = 0; for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) ** 2; return 10 * Math.log10((255 * 255) / Math.max(1e-6, s / a.length)); };
const px = (f: Buffer, x: number, y: number) => [...f.subarray((y * W + x) * 3, (y * W + x) * 3 + 3)];
const probe = (f: string) => JSON.parse(execFileSync("ffprobe", ["-v", "error", "-count_frames", "-show_entries", "format=duration:stream=codec_type,codec_name,width,height,r_frame_rate,nb_read_frames,color_space", "-of", "json", f]).toString());
const post = async (p: any, o: any = {}) => { const r = await fetch(base + "/renders", { method: "POST", headers: H(), body: JSON.stringify({ project: p, format: "mp4", width: W, height: HH, fps: FPS, ...o }) }); return { status: r.status, ...(await r.json() as any) }; };
const wait = async (id: string) => { for (;;) { const r = await (await fetch(`${base}/renders/${id}`, { headers: H() })).json() as any; if (["done", "failed", "cancelled"].includes(r.status)) return r; await new Promise((ok) => setTimeout(ok, 200)); } };
const file = (r: any) => path.join(out, path.basename(r.url));
const alive = () => B.liveProcesses().filter((p) => { try { process.kill(p, 0); return true; } catch { return false; } });

beforeAll(async () => {
  // moving pictures: a red square crossing blue (H.264 + AAC, which Chromium without codecs can't read) and a green picture in VP9
  ff("-f", "lavfi", "-i", `color=c=0x2040c0:s=${W}x${HH}:r=${FPS}:d=2`, "-f", "lavfi", "-i", `color=c=0xe02020:s=60x60:r=${FPS}:d=2`, "-f", "lavfi", "-i", "sine=frequency=440:duration=2", "-filter_complex", "[0][1]overlay=x='20+t*100':y=60[v]", "-map", "[v]", "-map", "2:a", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", path.join(media, "a.mp4"));
  ff("-f", "lavfi", "-i", `color=c=0x20a040:s=${W}x${HH}:r=${FPS}:d=2`, "-c:v", "libvpx-vp9", "-deadline", "realtime", "-cpu-used", "8", path.join(media, "b.webm"));
  fake = http.createServer((req, res) => { res.setHeader("content-type", "application/json"); res.end(JSON.stringify(req.url === "/v1/me" ? { uid: "boss", role: "owner" } : { plan: "free", staff: true })); });
  outside = http.createServer((req, res) => { hits.push(req.url || ""); res.setHeader("access-control-allow-origin", "*"); res.end("secret"); });
  await Promise.all([fake, outside].map((s) => new Promise<void>((ok) => s.listen(0, "127.0.0.1", () => ok())))); outPort = (outside.address() as any).port; process.env.NOOI_APP_URL = `http://127.0.0.1:${(fake.address() as any).port}`;
  C = await import("@nooi/editor-core"); B = await import("../src/browser"); const { MemoryStore } = await import("../src/store"), { memoryQueue } = await import("../src/queue"), { buildApp } = await import("../src/server");
  const store = new MemoryStore(); app = await buildApp({ store, queue: memoryQueue(store) }); await app.listen({ port: 0, host: "127.0.0.1" }); base = `http://127.0.0.1:${(app.server.address() as any).port}`;
  up = await B.browserState(); if (!up.ok) console.warn("the browser renderer isn't tested here:", up.why);
}, 120_000);
afterAll(async () => { await app?.close(); fake?.close(); outside?.close(); fs.rmSync(root, { recursive: true, force: true }); });

function rich() {
  const p = C.emptyProject({ width: W, height: HH, fps: FPS });
  p.assets = { a: { id: "a", kind: "video", name: "a.mp4", src: "/media/a.mp4", duration: 2, hasAudio: true, createdAt: 0 }, b: { id: "b", kind: "video", name: "b.webm", src: "/media/b.webm", duration: 2, hasAudio: false, createdAt: 0 } };
  const V = p.tracks.find((t) => t.name === "V1")!, T = p.tracks.find((t) => t.name === "T1")!, c1 = C.mediaClip(p.assets.a, 0, { id: "c1", dur: 1.6 }), c2 = C.mediaClip(p.assets.b, 1.6, { id: "c2", dur: 1.4 }); V.clips.push(c1, c2);
  C.addTransition(p, "c1", "filmStrip", 0.6); c1.effects = [{ id: "e", type: "roundPic", enabled: true, params: { amount: 0.6 } }]; c1.keyframes = { scale: [{ t: 0, v: 0.5 }, { t: 1.2, v: 1 }] }; c2.rig = C.setupRig(C.LIGHT_SETUPS[0].id);
  const x = C.textClip("nooi مرحبا", 0.3, { id: "x", dur: 2 }); x.animIn = { type: "pop", dur: 0.5 }; x.style.size = 0.2; T.clips.push(x);
  return p;
}
const run = (n: string, f: () => Promise<void>, ms = 240_000) => it(n, async (ctx) => { if (!up.ok) return ctx.skip(); await f(); expect(alive()).toEqual([]); }, ms);

describe("the studio's engine on the server", () => {
  it("health says whether it can", async () => { const h = await (await fetch(base + "/health")).json() as any; expect(h.browser).toBe(up.ok); expect(h.browserWork).toBeGreaterThan(0); });
  run("draws what the FFmpeg graph leaves out, as the device export does (H.264 in, MP4 out)", async () => {
    const p = rich(), q = await post(p); expect(q).toMatchObject({ status: "queued", renderer: "browser" }); expect(q.reasons).toEqual(expect.arrayContaining(["keyframes", "light", "transition", "textAnim", "effect:roundPic"]));
    const r = await wait(q.id); expect(r.error).toBe(null); expect(r.status).toBe("done"); const f = file(r), pr = probe(f), v = pr.streams.find((s: any) => s.codec_type === "video"), secs = C.duration(p), n = Math.round(secs * FPS);
    expect(v).toMatchObject({ codec_name: "h264", width: W, height: HH, r_frame_rate: "25/1", nb_read_frames: String(n), color_space: "bt709" }); expect(pr.streams.some((s: any) => s.codec_name === "aac")).toBe(true); expect(Math.abs(+pr.format.duration - secs)).toBeLessThan(0.1);
    // the same project as a device makes it: the export's own encoder in the page (VP9), decoded again
    const dev = path.join(root, "device.webm"); await B.renderInBrowser({ id: "dev", project: p, media: { a: path.join(media, "a.mp4"), b: path.join(media, "b.webm") }, luts: {}, out: path.join(root, "x.mp4"), format: "mp4", width: W, height: HH, fps: FPS, quality: "high", seconds: secs, device: dev });
    const A = frames(f), D = frames(dev); expect(A.length).toBe(n); expect(Math.abs(D.length - n)).toBeLessThanOrEqual(1); const ps = A.slice(0, D.length).map((x, i) => psnr(x, D[i])), avg = ps.reduce((a, b) => a + b, 0) / ps.length;
    console.log(`server vs device export: PSNR ${avg.toFixed(1)} dB on average, ${Math.min(...ps).toFixed(1)} dB at worst, ${n} frames`); expect(avg).toBeGreaterThan(33); expect(Math.min(...ps)).toBeGreaterThan(26);
    // and FFmpeg alone makes something else (the reason this exists)
    const q2 = await post(p, { renderer: "ffmpeg" }); expect(q2.renderer).toBe("ffmpeg"); const r2 = await wait(q2.id); expect(r2.status, r2.error).toBe("done"); const G = frames(file(r2)); expect(psnr(G[5], D[5])).toBeLessThan(psnr(A[5], D[5]) - 8);
    // the clip grows from half size: a corner is black first and blue later; the sound is there
    expect(Math.max(...px(A[0], 6, 90))).toBeLessThan(25); expect(px(A[28], 40, 20)[2]).toBeGreaterThan(120);
    const vol = execFileSync("sh", ["-c", `ffmpeg -t 1.2 -i ${f} -af volumedetect -f null - 2>&1 | grep mean_volume`]).toString(); expect(+/(-?[\d.]+) dB/.exec(vol)![1]).toBeGreaterThan(-35);
  });
  run("a motion graphic drawn by code, a baked one, ProRes, GIF and MP3", async () => {
    const p = rich(), T = p.tracks.find((t) => t.name === "T1")!, m = C.textClip("code", 0, { id: "m", dur: 1 }); m.animIn = m.animOut = { type: "none", dur: 0 }; m.motion = { tpl: "code", props: { code: "m.ctx.fillStyle = '#ff00ff'; m.ctx.fillRect(m.W * 0.4, m.H * 0.4, m.W * 0.2, m.H * 0.2);" } }; T.clips = [m];
    let r = await wait((await post(p, { codec: "prores422hq" })).id); expect(r.status, r.error).toBe("done"); let f = file(r); expect(probe(f).streams[0]).toMatchObject({ codec_name: "prores", width: W }); let c = px(frames(f)[10], 160, 90); expect(c[0]).toBeGreaterThan(235); expect(c[1]).toBeLessThan(25); expect(c[2]).toBeGreaterThan(235);
    // the same clip as a video the person's device drew (colour over black on top, transparency below): yellow, half see-through
    ff("-f", "lavfi", "-i", `color=c=0x808000:s=${W}x${HH}:r=25:d=1`, "-f", "lavfi", "-i", `color=c=0x808080:s=${W}x${HH}:r=25:d=1`, "-filter_complex", "vstack,format=yuv420p", "-c:v", "libvpx-vp9", "-crf", "10", "-b:v", "0", path.join(media, "m.webm")); m.motion = { tpl: "scene3d", props: {} };
    const no = await post(p); expect(no).toMatchObject({ status: 400, code: "motion3d" });
    r = await wait((await post(p, { motions: { m: "/media/m.webm" } })).id); expect(r.status, r.error).toBe("done"); c = px(frames(file(r))[10], 4, 4); expect(Math.abs(c[0] - 128)).toBeLessThan(14); expect(Math.abs(c[1] - 128)).toBeLessThan(14); expect(c[2]).toBeLessThan(20);
    T.clips = []; r = await wait((await post(p, { format: "gif", fps: 10 })).id); expect(r.status, r.error).toBe("done"); expect(probe(file(r)).streams[0]).toMatchObject({ codec_name: "gif", nb_read_frames: "30" });
    (p.tracks.find((t) => t.name === "V1")!.clips[0] as any).denoise = true; const q = await post(p, { format: "mp3" }); expect(q).toMatchObject({ renderer: "browser", reasons: ["sound"] }); r = await wait(q.id); expect(r.status, r.error).toBe("done"); expect(probe(file(r)).streams[0].codec_name).toBe("mp3");
  });
  run("a few seconds of a very long file: only that part is read, at the right moment, also backwards", async () => {
    // 320 s: grey and silent, white with a tone from 200 to 201 s, then black
    ff("-f", "lavfi", "-i", "color=c=0x808080:s=160x90:r=10:d=200", "-f", "lavfi", "-i", "color=c=white:s=160x90:r=10:d=1", "-f", "lavfi", "-i", "color=c=black:s=160x90:r=10:d=119", "-f", "lavfi", "-i", "sine=frequency=500:duration=320", "-filter_complex", "[0][1][2]concat=n=3:v=1:a=0[v];[3]volume='between(t,200,201)':eval=frame[a]", "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-c:a", "aac", path.join(media, "long.mp4"));
    const p = C.emptyProject({ width: 160, height: 90, fps: 10 }); p.assets = { l: { id: "l", kind: "video", name: "long.mp4", src: "/media/long.mp4", duration: 320, hasAudio: true, createdAt: 0 } };
    const c1 = C.mediaClip(p.assets.l, 0, { id: "c1", in: 199.5, dur: 1 }), c2 = C.mediaClip(p.assets.l, 1, { id: "c2", in: 200.5, dur: 1, reverse: true }); p.tracks.find((t) => t.name === "V1")!.clips.push(c1, c2);
    const r = await wait((await post(p, { width: 160, height: 90, fps: 10, renderer: "browser" })).id); expect(r.status, r.error).toBe("done"); const f = file(r), lum = frames(f).map((x) => Math.round(px(x, 160, 90)[0] / 64)); expect(lum).toEqual([2, 2, 2, 2, 2, 4, 4, 4, 4, 4, 0, 0, 0, 0, 0, 0, 4, 4, 4, 4]);   // (201.0 s is the first black frame)
    const a = ff("-i", f, "-ac", "1", "-ar", "8000", "-f", "s16le", "-"), rms = (t0: number, t1: number) => { let s = 0; for (let i = Math.round(t0 * 8000); i < t1 * 8000; i++) s += a.readInt16LE(i * 2) ** 2; return Math.sqrt(s / ((t1 - t0) * 8000)); };
    expect(rms(0.1, 0.4)).toBeLessThan(40); expect(rms(0.6, 0.9)).toBeGreaterThan(800); expect(rms(1.1, 1.4)).toBeLessThan(40); expect(rms(1.6, 1.9)).toBeGreaterThan(800);
  });
  run("cancelling kills Chromium and leaves nothing behind", async () => {
    const p = rich(); (p.tracks.find((t) => t.name === "V1")!.clips[1] as any).dur = 60; p.assets.b.duration = 60; const q = await post(p, { width: 1280, height: 720 }); for (let i = 0; i < 300; i++) { const r = await (await fetch(`${base}/renders/${q.id}`, { headers: H() })).json() as any; if (r.status === "running" && alive().length >= 1) break; await new Promise((ok) => setTimeout(ok, 100)); }
    await new Promise((ok) => setTimeout(ok, 1500)); const was = alive(); expect(was.length).toBeGreaterThan(0); await fetch(`${base}/renders/${q.id}`, { method: "DELETE", headers: H() }); expect((await wait(q.id)).status).toBe("cancelled");
    for (let i = 0; i < 60 && alive().length; i++) await new Promise((ok) => setTimeout(ok, 100)); const group = (pid: number | string) => execFileSync("sh", ["-c", `ps -eo pgid,stat | awk '$1==${pid} && $2 !~ /^Z/'`]).toString().trim();
    for (const pid of was) { for (let i = 0; i < 50 && group(pid); i++) await new Promise((ok) => setTimeout(ok, 100)); expect(group(pid), "the whole group").toBe(""); }   // (killed at once; a busy machine takes a moment to clear the last of them)
    for (let i = 0; i < 30 && fs.readdirSync(path.join(out, "tmp")).length; i++) await new Promise((ok) => setTimeout(ok, 100)); expect(fs.readdirSync(path.join(out, "tmp"))).toEqual([]); expect(fs.existsSync(path.join(out, q.id + ".mp4"))).toBe(false);
  });
  run("reaches nothing outside: other addresses, other ports, files that weren't allowed", async () => {
    let q = await post(((p) => { p.assets.a.src = `http://127.0.0.1:${outPort}/a.mp4`; return p; })(rich())); expect(q).toMatchObject({ status: 400, code: "media" });
    // a page of ours that tries: only this job's own files answer
    hits = [];
    const dir = path.join(root, "pub"); fs.mkdirSync(path.join(dir, "studio"), { recursive: true }); fs.writeFileSync(path.join(dir, "studio", "render.html"), `<script>(async()=>{const o=[];for(const u of ${JSON.stringify([`http://127.0.0.1:${outPort}/x`, `http://localhost:${outPort}/x`, "https://example.com/", "http://1.1.1.1/", "/f/zz", "/f/..%2f..%2fetc%2fpasswd", "/studio/..%2f..%2fpackage.json", "/etc/passwd"])}){try{const r=await fetch(u);o.push(r.status)}catch(e){o.push("blocked")}}
      let ws="blocked";try{await new Promise((ok,no)=>{const w=new WebSocket("ws://127.0.0.1:${outPort}/ws");w.onopen=ok;w.onerror=no;setTimeout(no,3000)});ws="open"}catch(e){}
      await fetch("/fail",{method:"POST",body:JSON.stringify([...o,ws,document.cookie])})})()</script>`);
    const { CFG } = await import("../src/config"), pub = CFG.publicDir; CFG.publicDir = dir; let said = ""; try { await B.renderInBrowser({ id: "net", project: rich(), media: {}, luts: {}, out: path.join(root, "n.mp4"), format: "mp4", width: W, height: HH, fps: FPS, quality: "low", seconds: 1 }); } catch (e) { said = (e as Error).message; } finally { CFG.publicDir = pub; }
    expect(JSON.parse(said)).toEqual(["blocked", "blocked", "blocked", "blocked", 404, 404, 404, 404, "blocked", ""]); expect(hits).toEqual([]);
  });
  it("without Chromium the FFmpeg graph makes it, and says so", async () => {
    const { CFG } = await import("../src/config"); const p = rich(); CFG.browser = false; try { expect((await (await fetch(base + "/health")).json() as any).browser).toBe(false); expect(await post(p, { renderer: "browser" })).toMatchObject({ status: 503, code: "nobrowser" }); const q = await post(p); expect(q.renderer).toBe("ffmpeg"); expect((await wait(q.id)).status).toBe("done"); } finally { CFG.browser = true; }
  }, 60_000);
});
