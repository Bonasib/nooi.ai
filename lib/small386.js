// v386: a small copy of a picture for a small tile. The Images page, the Library and the picture pickers showed the finished
// pictures themselves (125–440 KB each) in tiles 60–370 px wide: 24 tiles were 5.7 MB, half a minute on a slow connection.
//  · GET /v1/small/<file in /media>?w=240|640 → WebP of that width at most, made once and kept beside the original
//    (<file>.s386-<w>.webp). A video's name gives its poster frame, small. Never larger than the original; when a copy can't be
//    made the original is sent (a redirect), so a tile is never empty.
import fs from "fs";
import path from "path";
import { spawn } from "child_process";
import { MEDIA_DIR } from "./media.js";
import { makePoster } from "./v88.js";
const PIC = /\.(jpe?g|png|webp)$/i, VID = /\.(mp4|webm|mov|m4v)$/i, NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,200}$/;
const RUN = new Map(); let busy = 0; const wait = [];
const slot = () => new Promise((ok) => { if (busy < 2) { busy++; ok(); } else wait.push(ok); });
const free = () => { const n = wait.shift(); if (n) n(); else busy--; };
const ff = (args) => new Promise((ok, no) => { const p = spawn(process.env.FFMPEG_PATH || "ffmpeg", ["-y", "-v", "error", ...args]); let e = ""; const t = setTimeout(() => p.kill("SIGKILL"), 20000);
  p.stderr.on("data", (d) => (e = (e + d).slice(-300))); p.on("error", (x) => { clearTimeout(t); no(x); }); p.on("close", (c) => { clearTimeout(t); c === 0 ? ok() : no(new Error(e || "ffmpeg " + c)); }); });
export async function small386(name, w) {
  const src = path.join(MEDIA_DIR, name), out = src + ".s386-" + w + ".webp"; if (fs.existsSync(out)) return out;
  const k = name + w; if (!RUN.has(k)) RUN.set(k, (async () => { await slot(); const tmp = out + ".tmp.webp"; try { let from = src;
    if (VID.test(name)) { from = src + ".poster.jpg"; if (!fs.existsSync(from)) await makePoster(src, from); }
    await ff(["-i", from, "-vf", `scale='min(${w},iw)':-2:flags=lanczos`, "-frames:v", "1", "-c:v", "libwebp", "-quality", "80", tmp]);
    if (!fs.statSync(tmp).size) throw new Error("empty"); fs.renameSync(tmp, out); return out; }
    finally { try { fs.unlinkSync(tmp); } catch { /* */ } free(); } })().finally(() => RUN.delete(k))); return RUN.get(k); }
export function registerSmall386(app) {
  app.get("/v1/small/:name", async (req, res) => {
    const name = String(req.params.name || ""); if (!NAME.test(name) || !(PIC.test(name) || VID.test(name))) return res.status(404).end();
    if (!fs.existsSync(path.join(MEDIA_DIR, name))) return res.status(404).end();
    try { const f = await small386(name, +req.query.w <= 240 ? 240 : 640);
      res.set("Cache-Control", "public, max-age=31536000, immutable"); res.type("webp"); fs.createReadStream(f).on("error", () => res.end()).pipe(res); }
    catch (e) { console.warn("small copy", name, String(e.message).slice(0, 120)); if (PIC.test(name)) res.redirect(302, "/media/" + name); else res.status(404).end(); }
  });
}
