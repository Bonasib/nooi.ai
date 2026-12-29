// v387: the top menu's cards. A tool with a clip of its own (made on nooi, lib/ex365.json) shows it as a card: a still, and the film
// while it is pointed at. The clips are 1–4 MB each, so the menu gets its own copies: 360×270, 4 s, silent, < 0.1 MB. Made once, one at a time.
// v389: the owner: "make the videos smaller, and the faces must be clear". Each clip has its own crop, 4:3 like most of them: [middle x, middle y,
// width] in shares of its picture, the second it starts at and the second of its still — a face whole, large and with its eyes open.
// Only clips that show what the tool really makes are listed; a tool without one stays a line of text — never another tool's clip.
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";
import { FILMS390, film390, over390 } from "./menu390.js";
const PUB390 = path.join(path.dirname(fileURLToPath(import.meta.url)), "../public/menu390");
const W = 360, H = 270, SEC = 4, NAME = /^[a-z0-9][\w-]{3,60}\.(mp4|webm)$/i;
export const MENU387 = {   // view → [field, option] of ex365.json, [x, y, width], start, still
  video: ["genre", "scifi", [.5, .42, .75], 0, .3], editroom: ["lightk", "mixed", [.47, .46, .85], 0, .3], motion: ["tool", "motion", [.5, .5, .62], 0, .3], effects365: ["fx", "wings", [.5, .45, 1], 0, 2.6],
  ugcads: ["tool", "ugcads", [.5, .4, 1], 0, .3], greet342: ["tool", "greet342", [.5, .38, 1], 0, 2.6], drama346: ["tool", "drama346", [.5, .4, 1], 0, .3], slideshow: ["tool", "slideshow", [.5, .5, .75], 0, 1],
  relight344: ["tool", "relight344", [.5, .42, .75], 0, .3], avatars348: ["tool", "avatars348", [.47, .26, .85], 0, .3], image: ["style", "illustration", [.5, .38, .7], 2, .6],   // (its first two seconds have no head in the picture)
  edit: ["genre", "musical", [.52, .38, .7], 0, 1.2], finish: ["light", "studio", [.5, .45, .85], 0, .3], chars: ["cast", "grumpo", [.48, .36, .8], 0, 1], story: ["type", "story", [.48, .4, .8], 0, 1.2],
};
/** the crop as an ffmpeg filter: W:H of the picture, never outside it */
export const crop387 = ([x, y, w]) => { const cw = `min(iw*${w},ih*${W}/${H})`, ch = `${cw}*${H}/${W}`; return `crop=w='${cw}':h='${ch}':x='max(0,min(iw-ow,iw*${x}-ow/2))':y='max(0,min(ih-oh,ih*${y}-oh/2))',scale=${W}:${H}:flags=lanczos,setsar=1`; };
/** makes what is missing and fills `out` (view → {src, poster}) as each one is ready */
export async function menuFilms387(EX, dir, run, out) {
  for (const v of ["world", "coloring"]) if (fs.existsSync(`${PUB390}/${v}.mp4`)) out[v] = { src: `/menu390/${v}.mp4`, poster: `/menu390/${v}.jpg` };   // … and two tools filmed at work (scripts/menu390/world.py)
  for (const [view, [g, k, box, from0, still]] of Object.entries(MENU387)) {
    const f = EX[g]?.[k], from = f && NAME.test(f) ? path.join(dir, f) : ""; if (!from || !fs.existsSync(from)) continue;
    const id = "menu387-" + crypto.createHash("sha1").update([f, W, H, SEC, box, from0, still].join()).digest("hex").slice(0, 12), mp4 = path.join(dir, id + ".mp4"), jpg = path.join(dir, id + ".jpg"), fit = crop387(box);
    try {
      if (!fs.existsSync(mp4)) { const tmp = path.join(dir, id + ".tmp.mp4"); await run(["-ss", String(from0), "-i", from, "-t", String(SEC), "-vf", "fps=24," + fit, "-an", "-c:v", "libx264", "-preset", "medium", "-crf", "27", "-pix_fmt", "yuv420p", "-movflags", "+faststart", tmp]); fs.renameSync(tmp, mp4); }
      if (!fs.existsSync(jpg)) { const tmp = path.join(dir, id + ".tmp.jpg"); await run(["-ss", String(still), "-i", mp4, "-frames:v", "1", "-q:v", "4", tmp]); fs.renameSync(tmp, jpg); }
      out[view] = { src: "/media/" + id + ".mp4", poster: "/media/" + id + ".jpg" };
    } catch (e) { console.warn("menu387", view, String(e.message).slice(0, 200)); }
  }
  // (v390) tools that work on several clips, or on words: their films are put together from nooi's clips under a drawing of how they work …
  for (const [view, F] of Object.entries(FILMS390)) {
    const files = F.clips.map(([g, k]) => EX[g]?.[k]).map((f) => (f && NAME.test(f) ? path.join(dir, f) : "")), top = over390(view); if (!files.every((f) => f && fs.existsSync(f)) || !fs.existsSync(top)) continue;
    const id = "menu387-" + crypto.createHash("sha1").update([files.map((f) => path.basename(f)), JSON.stringify(F)].join()).update(fs.readFileSync(top)).digest("hex").slice(0, 12), mp4 = path.join(dir, id + ".mp4"), jpg = path.join(dir, id + ".jpg");
    try {
      if (!fs.existsSync(mp4)) { const tmp = path.join(dir, id + ".tmp.mp4"); await run(film390(view, files, tmp, SEC)); fs.renameSync(tmp, mp4); }
      if (!fs.existsSync(jpg)) { const tmp = path.join(dir, id + ".tmp.jpg"); await run(["-ss", String(F.still), "-i", mp4, "-frames:v", "1", "-q:v", "4", tmp]); fs.renameSync(tmp, jpg); }
      out[view] = { src: "/media/" + id + ".mp4", poster: "/media/" + id + ".jpg" };
    } catch (e) { console.warn("menu390", view, String(e.message).slice(0, 200)); }
  }
}
