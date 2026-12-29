// One render, with progress, a time limit and cancel: the project compiled to an FFmpeg command (fast), or drawn by the studio's own
// engine in a browser (browser.ts) when it uses what the FFmpeg graph can't draw. The API chose which when the request came.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { compile, duration, migrate } from "@nooi/editor-core";
import type { Project, RenderInput } from "@nooi/editor-core";
import { NoBrowser, renderInBrowser } from "./browser";
import { CFG } from "./config";
import type { Store } from "./store";

export interface RenderJobData { id: string; owner: string; project: unknown; media: Record<string, string>; texts: Record<string, string>; luts: Record<string, string>; motions?: Record<string, string>; format: RenderInput["format"]; width: number; height: number; fps: number; quality: RenderInput["quality"]; fpsX?: number; codec?: string | null;
  renderer?: "browser" | "ffmpeg"; strict?: boolean /* asked for by name: no falling back */; files?: Record<string, string>; loud?: number | null }
const running = new Map<string, () => void>();
export const cancelRender = (id: string) => { running.get(id)?.(); };
const EXT: Record<string, string> = { mp4: ".mp4", webm: ".webm", mov: ".mov", gif: ".gif", mp3: ".mp3", wav: ".wav" };

export async function runRender(store: Store, d: RenderJobData): Promise<void> {
  const r = await store.getRender(d.id); if (!r || !["queued", "running"].includes(r.status)) return;   // (cancelled, or given up while its worker was gone)
  fs.mkdirSync(CFG.renderDir, { recursive: true });
  const out = path.join(CFG.renderDir, d.id + EXT[d.format]);
  await store.updateRender(d.id, { status: "running", startedAt: new Date(), beatAt: new Date(), progress: 0.01 });
  const beat = setInterval(() => { void store.updateRender(d.id, { beatAt: new Date() }); }, CFG.beatMs);   // v387: still alive
  let kill: ((why: string) => void) | null = null, dead = ""; const stop = (why: string) => { dead ||= why; kill?.(why); }; running.set(d.id, () => stop("cancelled"));
  // a cancel from another process (the API) is seen within two seconds
  const poll = setInterval(() => { void store.getRender(d.id).then((x) => { if (x && x.status !== "running") stop("cancelled"); }); }, 2000);
  let last = 0; const hooks: Hooks = { onKill: (k) => { kill = k; if (dead) k(dead); }, onProgress: (k) => { k = Math.min(0.99, k); if (k - last > 0.02) { last = k; void store.updateRender(d.id, { progress: Math.round(k * 100) / 100 }); } } };
  try {
    const project = migrate(d.project), seconds = Math.max(0.1, duration(project));
    if (seconds > CFG.maxSeconds) throw new Error(`Longer than ${CFG.maxSeconds} s — split it into parts.`);
    let how = d.renderer || "ffmpeg";
    if (how === "browser") try {
      await renderInBrowser({ id: d.id, project, media: d.media, luts: d.luts, motions: d.motions, files: d.files, out, format: d.format, width: d.width, height: d.height, fps: d.fpsX || d.fps, quality: d.quality, codec: d.codec, loud: d.loud, seconds }, hooks);
    } catch (e) {
      // the browser can't start here: FFmpeg makes what it can, as before v390 — unless something would be missing altogether
      if (!(e instanceof NoBrowser) || d.strict || dead) throw e; const left = project.tracks.some((t) => !t.hidden && t.clips.some((c) => c.type === "text" && c.motion && !d.motions?.[c.id]));
      if (left) throw new Error("The server can't draw this video's motion graphics right now — export it on your device."); console.error("render", d.id, "without the browser:", e.message); how = "ffmpeg";
    }
    if (how === "ffmpeg") await renderFfmpeg(d, project, out, seconds, hooks);
    const url = CFG.publicRenders + path.basename(out);
    await store.updateRender(d.id, { status: "done", progress: 1, outputPath: out, url, finishedAt: new Date() });
    await store.log(d.owner, "render", { seconds, meta: { format: d.format, w: d.width, h: d.height, by: how } });
    fs.rmSync(path.join(CFG.renderDir, "texts", d.id), { recursive: true, force: true });
  } catch (e) {
    fs.rmSync(path.join(CFG.renderDir, "texts", d.id), { recursive: true, force: true });
    const msg = String((e as Error).message || e).slice(0, 500); try { fs.unlinkSync(out); } catch { /* */ }
    await store.updateRender(d.id, { status: msg === "cancelled" ? "cancelled" : "failed", error: msg === "cancelled" ? null : msg, finishedAt: new Date() });
  } finally { clearInterval(beat); clearInterval(poll); running.delete(d.id); }
}
type Hooks = { onProgress: (k: number) => void; onKill: (kill: (why: string) => void) => void };
function renderFfmpeg(d: RenderJobData, project: Project, out: string, seconds: number, hooks: Hooks): Promise<void> {
  const c = compile({ project, media: d.media, texts: d.texts, luts: d.luts, motions: d.motions || {}, out, format: d.format, width: d.width, height: d.height, fps: d.fpsX || d.fps, quality: d.quality, codec: d.codec || null });
  return new Promise<void>((res, rej) => {
    const p = spawn(CFG.ffmpeg, ["-progress", "pipe:1", "-nostats", ...c.args], { stdio: ["ignore", "pipe", "pipe"] }); let err = "";
    hooks.onKill((why) => { p.kill("SIGKILL"); rej(new Error(why)); });
    const limit = setTimeout(() => { p.kill("SIGKILL"); rej(new Error("The render took too long.")); }, Math.max(120, seconds * 40) * 1000);
    p.stdout.on("data", (b: Buffer) => { const m = /out_time_us=(\d+)/g; let x; while ((x = m.exec(b.toString()))) hooks.onProgress(+x[1] / 1e6 / seconds); });
    p.stderr.on("data", (b: Buffer) => { err = (err + b.toString()).slice(-2000); });
    p.on("error", (e) => { clearTimeout(limit); rej(e); });
    p.on("close", (code) => { clearTimeout(limit); code === 0 ? res() : rej(new Error(err.trim().split("\n").slice(-3).join(" ") || "ffmpeg " + code)); });
  });
}
// a small copy for smooth preview of a big file (540p H.264, fast)
export function makeProxy(src: string, out: string): Promise<void> {
  return new Promise((res, rej) => {
    const p = spawn(CFG.ffmpeg, ["-y", "-loglevel", "error", "-i", src, "-vf", "scale=-2:540", "-c:v", "libx264", "-preset", "veryfast", "-crf", "28", "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", out], { stdio: ["ignore", "ignore", "pipe"] });
    let err = ""; p.stderr.on("data", (b) => { err += b; }); p.on("close", (c) => (c === 0 ? res() : rej(new Error(err.slice(-400))))); p.on("error", rej);
  });
}
