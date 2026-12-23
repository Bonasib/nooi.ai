// v365: the moving examples of nooi Studio's options. Every option has one short clip of the same woman, made on nooi with the very
// words the option adds to a prompt (lib/ex365.json: field → option → a file in /media). Playing 22 videos in one dialog would stop a
// phone, so this server packs each group into ONE silent grid video (320×240 a cell) and one still sheet, once; the page cuts each
// tile out of it. A group whose sheet isn't ready (or whose clips are gone) is left out and its tiles keep their picture.
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { spawn } from "child_process";
import { fileURLToPath } from "url";
import { MEDIA_DIR } from "./media.js";
const SIZE = { fx: [240, 426, 9, 16] };   // (every other group is 4:3)
const FILE = process.env.EX365_FILE || path.join(path.dirname(fileURLToPath(import.meta.url)), "ex365.json"), CW = 320, CH = 240, SEC = 5, NAME = /^[a-z0-9][\w-]{3,60}\.(mp4|webm)$/i;
export const EX365 = (() => { try { return JSON.parse(fs.readFileSync(FILE, "utf8")); } catch { return {}; } })();
const ready = {};
const run = (args) => new Promise((ok, no) => { const p = spawn("nice", ["-n", "15", "ffmpeg", "-y", "-loglevel", "error", ...args], { stdio: ["ignore", "ignore", "pipe"] }); let e = ""; p.stderr.on("data", (d) => (e += d)); p.on("error", no); p.on("close", (c) => (c ? no(new Error(e.slice(-300))) : ok())); });
export async function buildSheet(field, map, dir = MEDIA_DIR) {
  const items = Object.entries(map).filter(([, f]) => NAME.test(f) && fs.existsSync(path.join(dir, f))); if (!items.length) return null;
  const [cw, ch, w, h] = SIZE[field] || [CW, CH, 4, 3];
  const cols = Math.ceil(Math.sqrt(items.length)), rows = Math.ceil(items.length / cols);
  const id = "ex365-" + field.replace(/\W/g, "") + "-" + crypto.createHash("sha1").update(JSON.stringify([items, cw, ch, SEC])).digest("hex").slice(0, 10), mp4 = path.join(dir, id + ".mp4"), jpg = path.join(dir, id + ".jpg");
  if (!fs.existsSync(mp4)) {
    const f = items.map((_, i) => `[${i}:v]fps=24,scale=${cw}:${ch}:force_original_aspect_ratio=increase,crop=${cw}:${ch},setsar=1,tpad=stop_mode=clone:stop_duration=${SEC},trim=duration=${SEC},setpts=PTS-STARTPTS[v${i}]`);
    const lay = items.map((_, i) => `${(i % cols) * cw}_${Math.floor(i / cols) * ch}`).join("|"), n = items.length, W = cols * cw, H = rows * ch;
    f.push(n > 1 ? items.map((_, i) => `[v${i}]`).join("") + `xstack=inputs=${n}:layout=${lay}:fill=black,pad=${W}:${H}[o]` : `[v0]null[o]`);
    const tmp = path.join(dir, id + ".tmp.mp4");
    await run([...items.flatMap(([, x]) => ["-i", path.join(dir, x)]), "-filter_complex", f.join(";"), "-map", "[o]", "-an", "-t", String(SEC), "-c:v", "libx264", "-preset", "medium", "-crf", "27", "-pix_fmt", "yuv420p", "-g", "48", "-movflags", "+faststart", tmp]);
    fs.renameSync(tmp, mp4);
  }
  if (!fs.existsSync(jpg)) await run(["-ss", "2", "-i", mp4, "-frames:v", "1", "-q:v", "5", jpg]);
  return { src: "/media/" + id + ".mp4", poster: "/media/" + id + ".jpg", cols, rows, w, h, keys: items.map((x) => x[0]), big: Object.fromEntries(items.map(([k, x]) => [k, "/media/" + x])) };
}
export function registerExamples365(app) {
  app.get("/v1/examples365", (req, res) => { res.set("Cache-Control", "public, max-age=300"); res.json(ready); });
  if (!Object.keys(EX365).length) return;
  setTimeout(async () => { for (const [k, m] of Object.entries(EX365)) { if (k === "tool" || k === "cast") { ready[k] = { big: Object.fromEntries(Object.entries(m).filter(([, f]) => NAME.test(f) && fs.existsSync(path.join(MEDIA_DIR, f))).map(([a, f]) => [a, "/media/" + f])) }; continue; } try { const s = await buildSheet(k, m); if (s) ready[k] = s; } catch (e) { console.warn("examples365", k, String(e.message).slice(0, 200)); } } }, +process.env.EX365_DELAY_MS || 4000).unref();
}
