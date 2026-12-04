// v96: 60 and 120 fps on the Video page were charged (+2 / +4 cr) but no engine makes them — every engine makes 24–30 fps —
// so the client got the usual video. A finished video asked for at 50 fps or more now gets its in-between frames made here
// before it is shown (motion-compensated interpolation: ffmpeg minterpolate), one video at a time since it is heavy work.
// If it can't be done in time, the video comes as the engine made it and the extra for the frame rate is refunded.
// The "120 fps" button under a video (a Finish job, tool "interp") had no engine at all ("This engine isn't available") —
// it now uses the same smoothing (fpsAdapter), on a video that is on this server.
import fs from "fs";
import os from "os";
import path from "path";
import { spawn } from "child_process";
import { uid } from "./store.js";
import { MEDIA_DIR, publicUrl, localPath, download } from "./media.js";

export const FPS_EXTRA = { 60: 2, 120: 4 };
const FF = () => process.env.FFMPEG_PATH || "ffmpeg";
const run = (args, ms) => new Promise((ok, bad) => {
  const p = spawn(FF(), args); let err = ""; const t = setTimeout(() => { try { p.kill("SIGKILL"); } catch {} bad(new Error("took too long")); }, ms);
  p.stderr.on("data", (d) => (err = (err + d).slice(-2000))); p.on("error", (e) => { clearTimeout(t); bad(e); });
  p.on("close", (c) => { clearTimeout(t); c === 0 ? ok() : bad(new Error("ffmpeg: " + err.trim().split("\n").slice(-1)[0].slice(0, 200))); });
});
let line = Promise.resolve();
// v358: opts.stacked — a cut-out (picture on top, its mask below, v234): each half gets its own in-between frames (a safeguard: a
// motion block that straddles the line where the halves meet can carry the picture into the mask or the mask into the picture).
export function smoothFps(url, fps, opts = {}) { const job = line.then(() => smooth(url, fps, opts)); line = job.catch(() => {}); return job; }
const onServer = (u) => { const s = String(u || "").split("?")[0], loc = /^\/media\/[^/]+$/.test(s) ? path.join(MEDIA_DIR, path.basename(s)) : localPath(s); return loc && fs.existsSync(loc) ? loc : null; };
// v119: ffmpeg's frame maker (minterpolate) works on one processor core only — 86 s for 5 s of 720p on a 2-core server, and
// the same on 4 cores. So the video is cut into as many pieces as the server has cores, the pieces are made side by side,
// then joined with the video's own sound: about 2× faster on 2 cores, 4× on 4 (and a bigger server now helps). Each piece
// but the last reads 0.4 s past its end so its last in-between frames have a next frame, then is cut back to its exact length.
// v357: measured on a texture moving at a steady speed (phase correlation, frame to frame): minterpolate makes even steps only
// when it doubles or quadruples the source's rate — 24 → 120 in one go (×5) or 25 / 50 → 120 left one near-still frame in every
// five (19 %, 16 %, 28 % of the steps were stills: the motion still stepped). So it first goes to the source's rate × 2 or × 4
// (the largest that is not over the target: 24 → 96, 25 → 100, 50 → 100, 30 → 120, 60 → 120), then to the target: 0 % stills.
const MI = ":mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1";
export function makeChain357(fps, src) {
  const s = +src > 0 ? +src : 0; if (!s || s >= fps) return `minterpolate=fps=${fps}${MI}`;
  let m = s; while (m * 2 <= fps + 0.01) m *= 2;
  if (m === s || Math.abs(m - fps) < 0.01) return `minterpolate=fps=${fps}${MI}`;
  const r = Math.abs(s - 24000 / 1001) < 0.01 ? `${Math.round(m / s) * 24000}/1001` : String(Math.round(m * 1000) / 1000);
  return `minterpolate=fps=${r}${MI},minterpolate=fps=${fps}${MI}`;
}
const LOOK = 0.4, MAKE = (fps, src) => makeChain357(fps, src), X264 = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "18"];
export const smoothParts = (dur) => { const cores = +process.env.SMOOTH_PARTS || (os.availableParallelism ? os.availableParallelism() : os.cpus().length) || 1;
  return Math.max(1, Math.min(cores, 16, Math.floor((+dur || 0) / 1.5))); };   // (pieces of at least 1.5 s)
const rateOf = (src) => new Promise((ok) => { const p = spawn(process.env.FFPROBE_PATH || "ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=avg_frame_rate,r_frame_rate", "-of", "csv=p=0", src]); let o = "";
  p.stdout.on("data", (d) => (o += d)); p.on("error", () => ok(0)); p.on("close", () => { const v = o.trim().split(/[\n,]/).map((x) => { const [a, b] = x.split("/").map(Number); return b ? a / b : a; }).find((x) => x > 1 && x < 1000); ok(v || 0); }); });
const lengthOf = (src) => new Promise((ok) => { const p = spawn(process.env.FFPROBE_PATH || "ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", src]); let o = "";
  p.stdout.on("data", (d) => (o += d)); p.on("error", () => ok(0)); p.on("close", () => ok(+o.trim() || 0)); });
// v358, measured on the live site: every 120 fps copy came out shorter than its video (24 → 120: 0.13 s, 30 / 50 → 120: 0.06 s)
// — the frame maker has no next frame after the last one, so it stops one source frame early. A clip that uses its video's
// end lost its last moments at 120 fps. Now the last frame is held 0.5 s (tpad) before the frames are made and the result is
// cut back to the video's exact length. A copy is also at most 1920 px on its long side and 1080 on its short side (each half of a cut-out):
// making 4K frames this way takes far longer than the time allowed, and the device's 120 fps export is made at that size.
const FIT358 = "scale='trunc(iw*min(1,min(1920/max(iw,ih),1080/min(iw,ih)))/2)*2':-2";
function chain358(fps, sr, { last, keep }) { return [FIT358, last ? "tpad=stop_mode=clone:stop_duration=0.5" : "", MAKE(fps, sr), `trim=duration=${keep.toFixed(3)},setpts=PTS-STARTPTS`].filter(Boolean).join(","); }
function graph358(fps, sr, o, stacked) {
  if (!stacked) return ["-vf", `${chain358(fps, sr, o)},format=yuv420p`];
  const H = "trunc(ih/4)*2";   // each half, even (one pixel format before the split: a split's outputs share their input's format, so a grey mask branch turned the picture grey too)
  return ["-filter_complex", `[0:v]format=yuv420p,split[a][b];[a]crop=iw:${H}:0:0,${chain358(fps, sr, o)},format=yuv420p[c];[b]crop=iw:${H}:0:${H},${chain358(fps, sr, o)},format=yuv420p[m];[c][m]vstack,format=yuv420p[v]`, "-map", "[v]"];
}
async function smooth(url, fps, { stacked = false, minutes = 0 } = {}) {
  const src = onServer(url) || (await download(url, null, { tries: 2, timeoutMs: 120000 })).file;
  const name = uid() + "-" + fps + "fps.mp4", out = path.join(MEDIA_DIR, name);
  const ms = (minutes || +process.env.FPS_SMOOTH_MINUTES || 20) * 60e3, dur = await lengthOf(src), n = smoothParts(dur), sr = await rateOf(src);
  if (n < 2) {
    await run(["-y", "-v", "error", "-i", src, ...graph358(fps, sr, { last: true, keep: dur }, stacked), ...(stacked ? ["-map", "0:a:0?"] : []), ...X264, "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", out], ms).catch((e) => { try { fs.unlinkSync(out); } catch {} throw e; });
    return publicUrl(name);
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nooi-fps-")), len = dur / n, parts = [];
  try {
    await Promise.all(Array.from({ length: n }, (_, i) => { const f = path.join(dir, "p" + i + ".mp4"), last = i === n - 1; parts.push(f);
      return run(["-y", "-v", "error", "-ss", (i * len).toFixed(3), ...(last ? [] : ["-t", (len + LOOK).toFixed(3)]), "-i", src, "-an",
        ...graph358(fps, sr, { last, keep: last ? dur - i * len : len }, stacked), ...X264, f], ms); }));
    const list = path.join(dir, "list.txt"); fs.writeFileSync(list, parts.map((f) => "file '" + f + "'").join("\n"));
    await run(["-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", list, "-i", src, "-map", "0:v:0", "-map", "1:a:0?", "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", out], ms);
  } catch (e) { try { fs.unlinkSync(out); } catch {} throw e; }
  finally { fs.rmSync(dir, { recursive: true, force: true }); }
  return publicUrl(name);
}
// the "120 fps" button: a Finish job (tool "interp") on one of the client's videos on this server
export const fpsAdapter = () => ({
  name: "Smooth motion", configured: true,
  async submit(p) {
    const src = [p.inputs?.fin, p.meta?.sourceUrl].find((u) => onServer(u));
    if (!src) throw Object.assign(new Error("This video isn't on the server yet — try again in a minute."), { type: "input", noFallback: true, userMsg: "This video isn't on the server yet — try again in a minute. Nothing was charged." });
    const fps = +p.meta?.fps === 60 ? 60 : 120;
    // (v358) the editor's copy has no one waiting on the Video page: it may take longer than the Video page's 20 minutes (a 3.4 s
    // 1920 × 2160 cut-out took 17 minutes on the live server — a longer clip failed with "took too long")
    const url = await smoothFps(src, fps, { stacked: !!p.meta?.stacked358, minutes: +process.env.FPS_EDITOR_MINUTES || 90 }).catch((e) => { throw Object.assign(e, { type: "input", retryable: false, noFallback: true, userMsg: "The smooth version couldn't be made — nothing was charged." }); });
    return { done: true, url, sent: { tool: "smooth motion", fps } };
  },
  async poll() { return { status: "rendering" }; },
});
