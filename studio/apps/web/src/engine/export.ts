// Export on this device: frames decoded with WebCodecs (mediabunny), drawn by the same compositor as the preview at full size,
// encoded to MP4 (H.264/AAC), WebM (VP9/Opus) or MOV; GIF and WAV/MP3 too. Nothing is uploaded and no credits are used.
import {
  ALL_FORMATS, AudioBufferSource, BlobSource, BufferTarget, CanvasSink, CanvasSource, Input, MovOutputFormat, Mp3OutputFormat, Mp4OutputFormat, Output,
  WebMOutputFormat, type Source, getFirstEncodableAudioCodec, getFirstEncodableVideoCodec, canEncodeAudio,
} from "mediabunny";
import { exportFrame, PRESETS, PLATFORMS, lufs as lufsOf, loudGain, peakDb, clipEnd, duckGain, duckOf, denoise278, duration, frameSize, gainAt, aspectOf, layersAt, srcLimit, sourceTime } from "@nooi/editor-core";
import { buildFx, hasFx } from "./audiofx";
import type { Asset, ExportSettings, MediaClip, Project } from "@nooi/editor-core";
import { Compositor, parseCube } from "./compositor";
import { drawMoment, type Frame } from "./render";
import { isCode, prepareCode } from "../motion/code";
import { preparePics } from "../motion/pics";
import { barsAt, levelAt } from "../motion/render";
import { decodeSound, fileOf } from "../media/library";
import { at } from "../site";
import { encodeGif } from "./gif";
import { encodeWav } from "./wav";
import { zipBlobs } from "../media/pack";
import { fontFor292, fontReady, motionFonts383 } from "./text";
import { MFONTS380 } from "../motion/templates380";
import { fontWords } from "../motion/render";

/** a file for the export from somewhere else than the editor's own store: its bytes or a source read in parts; `from` = the second of the
 *  original its sound begins at (a long file cut to what the edit uses) */
export interface MediaFile { blob?: Blob; source?: Source; from?: number }
export type FileFor = (a: Asset, use: "picture" | "sound") => Promise<MediaFile | null>;
/** the finished frames (RGBA, rows bottom → top; the buffer is used again once the promise is settled) and the mixed sound, for a host
 *  that encodes them itself (the render server) */
export interface FrameSink { sound: (ab: AudioBuffer) => Promise<void>; frame: (px: Uint8Array, i: number) => Promise<void> }
export interface ExportOpts extends ExportSettings { files?: FileFor; sink?: FrameSink; fine?: number; stills?: number[]; onStill?: (t: number, b: Blob) => void; range?: [number, number]; loud?: number | null; onProgress?: (k: number, note: string) => void; signal?: AbortSignal; width?: number; height?: number }
// (v293) the video's bit rate comes from the platform preset (TikTok 8 Mb/s at 1080p …), scaled by quality, size and frame
// rate — the size shown before exporting is worked out from the same numbers. Before, the encoder's own "high quality"
// gave ~30 Mb/s on 1080×1920 (a 24 s reel was 91 MB while the dialog said ~24 MB), far above what the platforms keep.
export function videoBitrate(o: { preset?: string; quality?: string; res?: string; fps?: number }): number {
  const base = PRESETS.find((x) => x.id === o.preset)?.bitrate || 8e6;
  const q = o.quality === "low" ? 0.4 : o.quality === "medium" ? 0.7 : 1, r = o.res === "4k" ? 3 : o.res === "720p" ? 0.5 : 1;
  const f = Math.max(0.5, Math.min(4, (o.fps || 30) / 30)) ** 0.6;    // 60 fps needs more, but not twice as much (v357: 120 fps ×2.3)
  return Math.round(base * q * r * f);
}
export interface ExportResult { blob: Blob; name: string; mime: string; width: number; height: number; seconds: number }

class Cursor {            // frames of one clip, decoded in order (fast), or one by one when the clip runs backwards / is frozen
  private it: AsyncGenerator<{ canvas: HTMLCanvasElement | OffscreenCanvas; timestamp: number; duration: number }, void, unknown> | null = null;
  private cur: { canvas: HTMLCanvasElement | OffscreenCanvas; timestamp: number; duration: number } | null = null;
  private nxt: typeof this.cur = null;
  constructor(private sink: CanvasSink, private start: number, private random: boolean) {}
  async at(t: number, exact = false) {
    if (this.random) { const w = await this.sink.getCanvas(t); return w ? w.canvas : null; }
    if (!this.it) { this.it = this.sink.canvases(Math.max(0, this.start - 0.001)); this.nxt = (await this.it.next()).value || null; }
    // (v360) a frame counts from its own time, less 40 % of a frame: WebM keeps whole milliseconds, so frame 1 of a 24 fps file
    // is stored at 0.042 s and was skipped when asked for 0.041667 s (the export then showed the frame before)
    const tol = exact ? 1e-4 : Math.min(0.02, 0.4 * (this.nxt?.duration || this.cur?.duration || 1 / 30));   // (slow-motion blending measures between two frames itself)
    while (this.nxt && this.nxt.timestamp <= t + tol) { this.cur = this.nxt; const r = await this.it.next(); this.nxt = r.done ? null : r.value; }
    return (this.cur || this.nxt)?.canvas || null;
  }
  /** (v295) for slow motion: the two decoded frames around t and how far t is between them (0 = the first) */
  async pair(t: number): Promise<{ a: HTMLCanvasElement | OffscreenCanvas; b: HTMLCanvasElement | OffscreenCanvas | null; k: number } | null> {
    const a = await this.at(t, true); if (!a || this.random) return a ? { a, b: null, k: 0 } : null;
    const c = this.cur, n = this.nxt; if (!c || !n || n.timestamp <= c.timestamp) return { a, b: null, k: 0 };
    return { a: c.canvas, b: n.canvas, k: Math.max(0, Math.min(1, (t - c.timestamp) / (n.timestamp - c.timestamp))) };
  }
}
/** (v295) a clip slowed below 0.8× is drawn from two neighbouring source frames mixed by where the moment falls between them
 *  (frame blending), so 30 % slow motion moves every output frame instead of showing each source frame three times; `smooth: false`
 *  on the clip keeps the plain frames */
export const blends = (c: MediaClip) => (c.smooth ?? true) && !c.reverse && c.freeze == null && c.speed < 0.8;

/** (v295) the target loudness for a platform preset (TikTok, Reels, Shorts… −14 LUFS), null when the export shouldn't change it */
export const loudFor = (preset?: string) => PLATFORMS.find((x) => x.id === preset)?.lufs ?? -14;
/** (v295) the mix brought to `target` LUFS, its peak kept under −1 dB — measured on the whole mix, one gain for all of it */
export function evenLoud(ab: AudioBuffer, target: number): { lufs: number; gain: number } {
  const ch = Array.from({ length: ab.numberOfChannels }, (_, i) => ab.getChannelData(i)); const L = lufsOf(ch, ab.sampleRate), g = loudGain(L, peakDb(ch), target, -1);
  if (Math.abs(g - 1) > 0.01) for (const c of ch) for (let i = 0; i < c.length; i++) c[i] *= g;
  return { lufs: L, gain: g };
}
const soundUsed = (p: Project) => p.tracks.some((t) => !t.muted && t.clips.some((c) => c.type === "media" && !c.muted && p.assets[c.asset]?.hasAudio !== false && p.assets[c.asset]?.kind !== "image"));
export async function exportProject(p: Project, o: ExportOpts): Promise<ExportResult> {
  const report = o.onProgress || (() => undefined);
  const [t0, t1] = o.range || [0, duration(p)]; const secs = Math.max(0.1, t1 - t0);
  const { w, h } = o.width && o.height ? { w: o.width, h: o.height } : exportFrame(p, o);   // (v355) a cinema frame when chosen
  const fps = o.format === "gif" ? Math.min(15, o.fps) : o.fps;
  const name = (p.name || "nooi").replace(/[^\p{L}\p{N} _-]+/gu, "").trim().slice(0, 60) || "nooi";
  if (o.format === "wav" || o.format === "mp3") {
    report(0, "sound"); const ab = await mixSound(p, t0, t1, o.signal, o.files); if (o.loud != null) evenLoud(ab, o.loud);
    if (o.sink) { await o.sink.sound(ab); return { blob: new Blob(), name, mime: "", width: 0, height: 0, seconds: secs }; }
    if (o.format === "wav") return { blob: encodeWav(ab), name: name + ".wav", mime: "audio/wav", width: 0, height: 0, seconds: secs };
    const { registerMp3Encoder } = await import("@mediabunny/mp3-encoder"); if (!(await canEncodeAudio("mp3"))) registerMp3Encoder();
    const out = new Output({ format: new Mp3OutputFormat(), target: new BufferTarget() }); const src = new AudioBufferSource({ codec: "mp3", bitrate: 192e3 });
    out.addAudioTrack(src); await out.start(); await src.add(ab); await out.finalize();
    return { blob: new Blob([(out.target as BufferTarget).buffer!], { type: "audio/mpeg" }), name: name + ".mp3", mime: "audio/mpeg", width: 0, height: 0, seconds: secs };
  }
  // ---- frames
  const canvas = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(w, h) : Object.assign(document.createElement("canvas"), { width: w, height: h });
  const comp = new Compositor(canvas); comp.resize(w, h); comp.fps = fps; comp.blurN = 10; comp.special = !!o.sink;
  const mixes = new Map<string, OffscreenCanvas>(); const inputs = new Map<string, Input>(), sinks = new Map<string, CanvasSink>(), cursors = new Map<string, Cursor>(), imgs = new Map<string, ImageBitmap>(), luts = new Map<string, { tex: WebGLTexture; size: number }>();
  const need = new Set<string>(); for (const t of p.tracks) for (const c of t.clips) if (c.type === "media") need.add(c.asset);
  report(0, "media"); await preparePics(p);
  // (v292) every title's font before the first frame (a font still downloading drew the first seconds in the device's font)
  if (p.tracks.some((t) => t.clips.some((c) => c.type === "text" && (c as { motion?: unknown }).motion))) await motionFonts383();
  { const fs: Promise<unknown>[] = []; for (const t of p.tracks) for (const c of t.clips) if (c.type === "text") for (const f of new Set([c.style.font, fontFor292(c.style.font, c.text, c.style.weight), ...(c.style.accentFont ? [fontFor292(c.style.accentFont, c.text, 400)] : [])])) fs.push(fontReady(f, c.text));
    for (const t of p.tracks) for (const c of t.clips) if (c.type === "text" && c.motion) for (const f of MFONTS380[c.motion.tpl] || []) fs.push(fontReady(f, fontWords(c.motion.props)));
    await Promise.all(fs); }
  // (v318) an animated map's shapes before the first frame
  if (p.tracks.some((t) => t.clips.some((c) => c.type === "text" && String((c as { motion?: { tpl?: string } }).motion?.tpl || "").startsWith("mp-")))) await (await import("../motion/maps318")).mapReady318();   // (v247: the pictures in motion scenes, before the first frame)
  for (const id of need) {
    // (v357) a 100+ fps export reads a video's 120 fps copy (its real in-between frames, made on nooi's server) when it has one
    const a = p.assets[id]; if (!a) continue; const mf = o.files && a.kind !== "audio" ? await o.files(a, "picture") : null; const b = o.files ? mf?.blob || null : (fps >= 100 && a.kind === "video" && a.smooth120 ? await fetch(at(a.smooth120)).then((r) => (r.ok ? r.blob() : null)).catch(() => null) : null) || await fileOf(a); if (!b && !mf?.source) continue;
    if (a.kind === "image" && b) { try { imgs.set(id, await createImageBitmap(b)); } catch { /* unreadable */ } }
    if (a.kind === "video") { const inp = new Input({ source: mf?.source || new BlobSource(b!), formats: ALL_FORMATS }); inputs.set(id, inp); const vt = await inp.getPrimaryVideoTrack(); if (vt) sinks.set(id, new CanvasSink(vt, { poolSize: 3 })); }
    if (a.kind === "lut" && b) { try { const { size, data } = parseCube(await b.text()); luts.set(id, { tex: comp.makeLut(data, size), size }); } catch { /* bad lut */ } }
  }
  for (const t of p.tracks) for (const c of t.clips) if (c.type === "media" && c.lut && !luts.has(c.lut.asset)) { const a = p.assets[c.lut.asset]; const b = a && (o.files ? (await o.files(a, "picture"))?.blob : await fileOf(a)); if (b) { try { const { size, data } = parseCube(await b.text()); luts.set(c.lut.asset, { tex: comp.makeLut(data, size), size }); } catch { /* */ } } }
  const frames = Math.max(1, Math.round(secs * fps));
  const hasCode = p.tracks.some((tr) => !tr.hidden && tr.clips.some((c) => c.type === "text" && isCode(c.motion?.tpl)));
  const frameAt = async (t: number) => {
    const ready = new Map<string, Frame>();
    for (const L of layersAt(p, t)) {
      const c = L.clip; if (c.type !== "media") continue; const a = p.assets[c.asset]; if (!a) continue;
      if (a.kind === "image") { const im = imgs.get(a.id); if (im) ready.set(c.id, { src: im, w: im.width, h: im.height, key: "i:" + a.id, dynamic: false }); continue; }
      const sink = sinks.get(a.id); if (!sink) continue;
      let cur = cursors.get(c.id); if (!cur) { cur = new Cursor(sink, (c as MediaClip).in, (c as MediaClip).reverse || (c as MediaClip).freeze != null || (c as MediaClip).speed > 4); cursors.set(c.id, cur); }
      const ch = (c as MediaClip).choppy, st = sourceTime(c as MediaClip, ch && ch > 0 ? Math.floor(L.local * ch + 1e-6) / ch : L.local, srcLimit(p, c));
      if (blends(c as MediaClip)) {
        const pr = await cur.pair(st);
        if (pr && pr.b && pr.k > 0.02 && pr.k < 0.98) {
          let mix = mixes.get(c.id); if (!mix || mix.width !== pr.a.width || mix.height !== pr.a.height) { mix = new OffscreenCanvas(pr.a.width, pr.a.height); mixes.set(c.id, mix); }
          const x = mix.getContext("2d")!; x.globalAlpha = 1; x.drawImage(pr.a as CanvasImageSource, 0, 0); x.globalAlpha = pr.k; x.drawImage(pr.b as CanvasImageSource, 0, 0, mix.width, mix.height); x.globalAlpha = 1;
          ready.set(c.id, { src: mix as unknown as TexImageSource, w: mix.width, h: mix.height, key: "v:" + c.id, dynamic: true }); continue;
        }
        if (pr) { ready.set(c.id, { src: pr.a as unknown as TexImageSource, w: pr.a.width, h: pr.a.height, key: "v:" + c.id, dynamic: true }); continue; }
      }
      const cv = await cur.at(st);
      if (cv) ready.set(c.id, { src: cv as unknown as TexImageSource, w: cv.width, h: cv.height, key: "v:" + c.id, dynamic: true });
    }
    if (hasCode) await prepareCode(p, t, comp.W, comp.H, (at) => [levelAt(p, at) ?? 0, barsAt(p, at, 64)], o.fine);
    drawMoment(comp, p, t, (c) => ready.get(c.id) || null, (id) => luts.get(id) || null);
  };
  try {
    if (o.sink) {   // the sound first (its memory is free again before the pictures), then the frames: at most three on their way
      report(0, "sound"); if (o.format !== "gif" && soundUsed(p)) { const ab = await mixSound(p, t0, t1, o.signal, o.files); if (o.loud != null) evenLoud(ab, o.loud); await o.sink.sound(ab); }
      const bufs = [0, 1, 2].map(() => new Uint8Array(comp.W * comp.H * 4)), busy: (Promise<void> | null)[] = [null, null, null];
      for (let i = 0; i < frames; i++) {
        if (o.signal?.aborted) throw new DOMException("Cancelled", "AbortError");
        await frameAt(t0 + i / fps); if (comp.lost || comp.gl.isContextLost()) throw new Error("the drawing context was lost (not enough memory)");
        const k = i % 3; await busy[k]; const sent = o.sink.frame(comp.readPixels(bufs[k]), i); sent.catch(() => undefined); busy[k] = sent; report((i + 1) / frames, "frames");
      }
      await Promise.all(busy); return { blob: new Blob(), name, mime: "", width: w, height: h, seconds: secs };
    }
    if (o.stills) {   // (v371) single frames, exactly as the export draws them
      for (const t of [...o.stills].sort((a, b) => a - b)) { await frameAt(t); o.onStill?.(t, canvas instanceof OffscreenCanvas ? await canvas.convertToBlob({ type: "image/jpeg", quality: 0.82 }) : await new Promise<Blob>((r, j) => (canvas as HTMLCanvasElement).toBlob((b) => (b ? r(b) : j(new Error("frame"))), "image/jpeg", 0.82))); }
      return { blob: new Blob(), name, mime: "image/jpeg", width: w, height: h, seconds: 0 };
    }
    if (o.format === "gif") {
      const gw = Math.min(w, 480), gh = Math.round((gw * h) / w / 2) * 2; const shots: Uint8Array[] = [];
      for (let i = 0; i < frames; i++) {
        if (o.signal?.aborted) throw new DOMException("Cancelled", "AbortError");
        const t = t0 + i / fps; await frameAt(t);
        const bmp = await createImageBitmap(canvas as unknown as ImageBitmapSource, { resizeWidth: gw, resizeHeight: gh });
        const cv = new OffscreenCanvas(gw, gh); const x = cv.getContext("2d")!; x.drawImage(bmp, 0, 0); shots.push(new Uint8Array(x.getImageData(0, 0, gw, gh).data.buffer)); bmp.close();
        report((i + 1) / frames, "frames");
      }
      return { blob: encodeGif(shots, gw, gh, Math.round(100 / fps)), name: name + ".gif", mime: "image/gif", width: gw, height: gh, seconds: secs };
    }
    // (v355) an image sequence: every frame a lossless PNG named by its frame number, the sound beside them as a 48 kHz WAV, in one .zip
    if (o.codec === "png") {
      const items: { name: string; data: Blob; deflate: boolean }[] = []; let bytes = 0; const pad = String(frames).length < 6 ? 6 : String(frames).length;
      const mixing = mixSound(p, t0, t1, o.signal, o.files); mixing.catch(() => undefined);
      for (let i = 0; i < frames; i++) {
        if (o.signal?.aborted) throw new DOMException("Cancelled", "AbortError");
        await frameAt(t0 + i / fps);
        const png = canvas instanceof OffscreenCanvas ? await canvas.convertToBlob({ type: "image/png" }) : await new Promise<Blob>((r, j) => (canvas as HTMLCanvasElement).toBlob((b) => (b ? r(b) : j(new Error("frame"))), "image/png"));
        bytes += png.size; if (bytes > 3.8e9) throw Object.assign(new Error("The picture sequence is over 3.8 GB — export a shorter range or a smaller frame."), { code: "TOO_BIG" });
        items.push({ name: `${name}/${name}_${String(i).padStart(pad, "0")}.png`, data: png, deflate: false }); report(((i + 1) / frames) * 0.9, "frames");
      }
      report(0.92, "sound"); try { const ab = await mixing; if (o.loud != null) evenLoud(ab, o.loud); items.push({ name: `${name}/${name}.wav`, data: encodeWav(ab), deflate: false }); } catch { /* a silent edit */ }
      items.push({ name: `${name}/README.txt`, data: new Blob([`${name}\n${w}x${h} · ${fps} fps · ${frames} frames · PNG (sRGB, 8-bit) + WAV 48 kHz\nImport as an image sequence at ${fps} fps (Resolve, Premiere, After Effects, Nuke, Final Cut).\nMade with nooi Studio.\n`]), deflate: true });
      const zip = await zipBlobs(items); report(1, "done");
      return { blob: zip, name: name + "_png_sequence.zip", mime: "application/zip", width: w, height: h, seconds: secs };
    }
    const format = o.format === "webm" ? new WebMOutputFormat() : o.format === "mov" ? new MovOutputFormat() : new Mp4OutputFormat({ fastStart: "in-memory" });
    // (v355) H.265 when asked (where this device can make it)
    const wantHevc = o.codec === "hevc" || o.codec === "hevc10";
    if (wantHevc && !(await getFirstEncodableVideoCodec(["hevc"], { width: w, height: h }))) throw Object.assign(new Error("This device can't make H.265 — choose H.264, or make it on the nooi server / desktop app."), { code: "NO_ENCODER" });
    const vcodec = await getFirstEncodableVideoCodec(wantHevc ? ["hevc"] : format.getSupportedVideoCodecs(), { width: w, height: h });
    if (!vcodec) throw Object.assign(new Error("This browser can't encode video here — use the server export."), { code: "NO_ENCODER" });
    const out = new Output({ format, target: new BufferTarget() });
    // (v278) the software codecs (VP9/VP8/AV1) in "realtime" mode: several times faster on a device with no video encoder, nearly the same picture
    const soft = vcodec === "vp9" || vcodec === "vp8" || vcodec === "av1";
    const vsrc = new CanvasSource(canvas as HTMLCanvasElement, { codec: vcodec, bitrate: videoBitrate(o), keyFrameInterval: 2, ...(soft ? { latencyMode: "realtime" as const } : {}) });
    out.addVideoTrack(vsrc, { frameRate: fps });
    let asrc: AudioBufferSource | null = null; const hasSound = soundUsed(p);
    if (hasSound) { const acodec = await getFirstEncodableAudioCodec(format.getSupportedAudioCodecs()); if (acodec) { asrc = new AudioBufferSource({ codec: acodec, bitrate: o.quality === "low" ? 128e3 : 192e3 }); out.addAudioTrack(asrc); } }
    await out.start();
    // (v296) the sound is mixed while the frames are made (an OfflineAudioContext renders off the main thread), and each frame is
    // drawn while the one before is still being encoded (the canvas is copied into a VideoFrame when it is handed over) — the live
    // export of a 17 s 1080×1920 reel took 2.09× its length, everything one step after the other
    const mixing = asrc ? mixSound(p, t0, t1, o.signal, o.files) : null; mixing?.catch(() => undefined);
    let pend: Promise<void> | null = null;
    for (let i = 0; i < frames; i++) {
      if (o.signal?.aborted) { if (pend) await pend.catch(() => undefined); await out.cancel(); throw new DOMException("Cancelled", "AbortError"); }
      await frameAt(t0 + i / fps); const added = vsrc.add(i / fps, 1 / fps); if (pend) await pend; pend = added;
      report(((i + 1) / frames) * (asrc ? 0.9 : 1), "frames");
    }
    if (pend) await pend;
    if (asrc && mixing) { report(0.92, "sound"); const ab = await mixing; if (o.loud != null) evenLoud(ab, o.loud); await asrc.add(ab); }
    await out.finalize(); report(1, "done");
    const mime = o.format === "webm" ? "video/webm" : o.format === "mov" ? "video/quicktime" : "video/mp4";
    return { blob: new Blob([(out.target as BufferTarget).buffer!], { type: mime }), name: name + "." + (o.format === "mov" ? "mov" : o.format === "webm" ? "webm" : "mp4"), mime, width: w, height: h, seconds: secs };
  } finally {
    for (const i of inputs.values()) try { i.dispose(); } catch { /* */ }
    for (const b of imgs.values()) b.close(); comp.dispose();
  }
}

/** (v371) the video at some moments, as JPEG pictures of w × h */
export async function stills(p: Project, times: number[], w: number, h: number, fine?: number): Promise<{ t: number; blob: Blob }[]> {
  const out: { t: number; blob: Blob }[] = []; await exportProject(p, { ...p.export, format: "webm", codec: null, size: null, fps: p.fps, width: w, height: h, fine, stills: times, onStill: (t, blob) => out.push({ t, blob }) }); return out;
}

// the whole sound of the edit, mixed offline (the same volume, fades, keyframes, mute/solo and ducking as the preview)
export async function mixSound(p: Project, t0: number, t1: number, signal?: AbortSignal, files?: FileFor): Promise<AudioBuffer> {
  const rate = 48000, len = Math.max(1, Math.ceil((t1 - t0) * rate - 1e-3));   // (v360) 38.666667 s × 48 kHz is 1,856,000 samples, not 1,856,001
  const ctx = new OfflineAudioContext(2, len, rate); const cache = new Map<string, AudioBuffer | null>(), froms = new Map<string, number>();
  const solo = p.tracks.some((t) => t.solo);
  const voices: [number, number][] = [];
  if (p.ducking.enabled) for (const t of p.tracks) if (p.ducking.voiceTracks.includes(t.id)) for (const c of t.clips) if (c.type === "media") voices.push([c.start, clipEnd(c)]);
  for (const tr of p.tracks) {
    if (tr.muted || (solo && !tr.solo)) continue;
    for (const c of tr.clips) {
      if (signal?.aborted) throw new DOMException("Cancelled", "AbortError");
      if (c.type !== "media" || c.muted || c.freeze != null) continue; const a = p.assets[c.asset]; if (!a || a.kind === "image" || a.hasAudio === false) continue;
      const s0 = Math.max(c.start, t0), s1 = Math.min(clipEnd(c), t1); if (s1 <= s0) continue;
      if (!cache.has(a.id)) { const mf = files ? await files(a as Asset, "sound") : null, b = files ? mf?.blob : await fileOf(a as Asset); froms.set(a.id, mf?.from || 0); cache.set(a.id, b ? await decodeSound(b) : null); }
      let buf = cache.get(a.id); if (!buf) continue;
      // (v278) the clean-up: a spectral gate on the clip's own sound (the quiet hiss under the voice is taken out)
      if (c.denoise) { const k = a.id + "|dn"; if (!cache.has(k)) { const r = ctx.createBuffer(buf.numberOfChannels, buf.length, buf.sampleRate); for (let ch = 0; ch < buf.numberOfChannels; ch++) r.copyToChannel(denoise278(buf.getChannelData(ch)) as Float32Array<ArrayBuffer>, ch); cache.set(k, r); } buf = cache.get(k)!; }
      if (c.reverse) { const r = ctx.createBuffer(buf.numberOfChannels, buf.length, buf.sampleRate); for (let ch = 0; ch < buf.numberOfChannels; ch++) { const d = buf.getChannelData(ch), o2 = r.getChannelData(ch); for (let i = 0; i < d.length; i++) o2[i] = d[d.length - 1 - i]; } buf = r; }
      const src = ctx.createBufferSource(); src.buffer = buf; src.playbackRate.value = c.speed;
      const g = ctx.createGain();
      if (hasFx(c.afx, c.denoise)) { const fx = buildFx(ctx, c.afx, !!c.denoise); src.connect(fx.input); fx.output.connect(g).connect(ctx.destination); } else src.connect(g).connect(ctx.destination);
      const local0 = s0 - c.start, at0 = sourceTime(c, local0) - (froms.get(a.id) || 0), srcAt = c.reverse ? buf.duration - at0 : at0;
      const step = 1 / 50; g.gain.setValueAtTime(0, 0);
      for (let t = s0; t <= s1 + step; t += step) {
        let v = gainAt(c, Math.min(c.dur, t - c.start)); if (voices.length) { const amt = duckOf(p, tr); if (amt > 0) v *= duckGain(voices, t, amt); }
        g.gain.linearRampToValueAtTime(Math.max(0, v), Math.max(0, t - t0));
      }
      src.start(s0 - t0, Math.max(0, srcAt), (s1 - s0) * c.speed);
    }
  }
  return ctx.startRendering();
}
