// (v383) A light copy of a video, for watching in Edit Room on a slow connection: the example films are 10 MB for 15 seconds, and at
// 0.75 Mbit/s the player stopped every other second. The copy is about 0.6 Mbit/s (480 px on the short side at most, H.264 + AAC, so
// every phone plays it), made once with ffmpeg and kept beside the original. It is only looked at: an export reads the original.
import fs from "fs";
import path from "path";
import { spawn } from "child_process";
const FF = () => process.env.FFMPEG_PATH || "ffmpeg";
export const lightName = (file) => path.basename(file).replace(/\.[^.]+$/, "") + "-lt383.mp4";
const RUN = new Map(); let line = Promise.resolve();   // one at a time: the server has other work
const make = (file, out) => new Promise((ok, no) => {
  const tmp = out + ".tmp.mp4", p = spawn(FF(), ["-y", "-v", "error", "-i", file, "-map", "0:v:0", "-map", "0:a:0?", "-vf", "scale='if(gt(iw,ih),-2,min(480,iw))':'if(gt(iw,ih),min(480,ih),-2)':flags=lanczos,fps=fps='min(source_fps,30)',setsar=1", "-c:v", "libx264", "-preset", "veryfast", "-crf", "27", "-maxrate", "600k", "-bufsize", "1200k", "-pix_fmt", "yuv420p", "-g", "48", "-c:a", "aac", "-b:a", "48k", "-ac", "2", "-movflags", "+faststart", tmp]);
  let err = ""; const t = setTimeout(() => p.kill("SIGKILL"), 900000); p.stderr.on("data", (d) => (err = (err + d).slice(-400))); p.on("error", (e) => { clearTimeout(t); no(e); });
  p.on("close", (c) => { clearTimeout(t); if (c === 0) { fs.renameSync(tmp, out); ok(path.basename(out)); } else { try { fs.unlinkSync(tmp); } catch { /* */ } no(new Error("light copy: " + err.trim().slice(-200))); } });
});
/** the name of the light copy when it is there */
export const hasLight = (file) => { const n = lightName(file); return fs.existsSync(path.join(path.dirname(file), n)) ? n : null; };
/** makes it (or waits for the one being made) → its name; null when the original is already light */
export function light383(file) {
  const have = hasLight(file); if (have) return Promise.resolve(have); const out = path.join(path.dirname(file), lightName(file)); let p = RUN.get(out);
  if (!p) { p = line.then(() => make(file, out)); line = p.catch(() => undefined); RUN.set(out, p); p.catch(() => undefined).finally(() => RUN.delete(out)); } return p;
}
