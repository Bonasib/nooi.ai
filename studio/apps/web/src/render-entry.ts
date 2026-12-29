// The studio's engine on the render server: this page runs in a browser without a window (services/render-api/src/browser.ts), draws
// the project with the same code as the device export and hands every frame and the mixed sound to the service that opened it.
// It talks to that service only (same origin, 127.0.0.1); media comes as /f/<asset>.
import { ALL_FORMATS, Input, UrlSource } from "mediabunny";
import type { Asset, Project } from "@nooi/editor-core";
import { exportProject, type ExportOpts, type MediaFile } from "./engine/export";
import { setFontHost } from "./engine/fonthost";
import { initPics } from "./motion/pics";
import { codeErrors } from "./motion/code";

interface Job { project: Project; format: ExportOpts["format"]; width: number; height: number; fps: number; quality: ExportOpts["quality"]; loud: number | null; probe?: boolean; device?: boolean }
setFontHost("/gf/");
const post = async (path: string, body?: BodyInit | null) => { const r = await fetch(path, { method: "POST", body: body ?? "" }); if (!r.ok) throw new Error("the render service said " + r.status + " to " + path); return r; };
const say = (e: unknown) => { const m = String((e as Error)?.message || e || "failed"); return post("/fail", m.slice(0, 500)).catch(() => undefined); };
addEventListener("error", (e) => void say(e.message)); addEventListener("unhandledrejection", (e) => void say(e.reason));

/** a file this browser can't read, made readable by the service (VP9 or WAV) — asked again until it is ready */
async function made(kind: "video" | "sound", id: string): Promise<{ url: string; from: number } | null> {
  for (;;) {
    const r = await fetch(`/need/${kind}/${encodeURIComponent(id)}`), j = (await r.json()) as { url?: string; from?: number; none?: boolean; wait?: boolean; error?: string };
    if (j.error) throw new Error(j.error); if (j.none) return null; if (j.url) return { url: j.url, from: j.from || 0 }; await new Promise((ok) => setTimeout(ok, 250));
  }
}
const blobOf = (u: string) => fetch(u).then((r) => (r.ok ? r.blob() : null));
async function files(a: Asset, use: "picture" | "sound"): Promise<MediaFile | null> {
  const u = "/f/" + encodeURIComponent(a.id);
  if (use === "sound") { const s = await made("sound", a.id); const b = s && (await blobOf(s.url)); return b ? { blob: b, from: s!.from } : null; }
  if (a.kind !== "video") { const b = await blobOf(u); return b ? { blob: b } : null; }
  const inp = new Input({ source: new UrlSource(new URL(u, location.href).href), formats: ALL_FORMATS });
  try { const vt = await inp.getPrimaryVideoTrack(); if (vt && (await vt.canDecode())) return { source: new UrlSource(new URL(u, location.href).href) }; } catch { /* another container: made below */ } finally { inp.dispose(); }
  const v = await made("video", a.id); return v ? { source: new UrlSource(new URL(v.url, location.href).href) } : null;
}

async function main() {
  const job = (await (await fetch("/job")).json()) as Job;
  const ok = !!new OffscreenCanvas(2, 2).getContext("webgl2") && typeof VideoDecoder !== "undefined";
  if (job.probe) { await post("/done", JSON.stringify({ webgl2: ok, ua: navigator.userAgent })); return; }
  if (!ok) throw new Error("no WebGL2 in the server's browser");
  // an open line to the service: if this page dies (out of memory), the line breaks and the render ends at once instead of hanging
  void fetch("/alive").then((r) => r.body?.getReader().read()).catch(() => undefined);
  const p = job.project; for (const a of Object.values(p.assets)) { a.src = "/f/" + encodeURIComponent(a.id); delete a.smooth120; delete a.proxy; }
  initPics(async (id) => (p.assets[id] ? "/f/" + encodeURIComponent(id) : null), () => undefined);
  const o: ExportOpts = { preset: "", res: "1080p", format: job.format, fps: job.fps, quality: job.quality, width: job.width, height: job.height, loud: job.loud, files, onProgress: (_k, note) => { document.title = note; } };
  if (job.device) { const r = await exportProject(p, { ...o, format: "webm" }); await post("/device", r.blob); await post("/done"); return; }   // (the export a device would make, for the tests' comparison)
  await exportProject(p, { ...o, sink: {
    frame: (px, i) => post("/frame?i=" + i, px as Uint8Array<ArrayBuffer>).then(() => undefined),
    sound: async (ab) => {
      const L = ab.getChannelData(0), R = ab.numberOfChannels > 1 ? ab.getChannelData(1) : L, N = 480_000;   // ten seconds at a time
      for (let s = 0; s < L.length; s += N) { const n = Math.min(N, L.length - s), x = new Float32Array(n * 2); for (let i = 0; i < n; i++) { x[i * 2] = L[s + i]; x[i * 2 + 1] = R[s + i]; } await post("/sound", x); }
    } } });
  if (codeErrors.size) throw new Error("A motion scene couldn't be drawn on the server: " + [...codeErrors.values()][0]);
  await post("/done");
}
main().catch(say);
