// v387: the top menu's cards. A tool with a clip of its own (made on nooi, lib/ex365.json) shows it as a card: a still, and the film
// while it is pointed at. The clips are 1–4 MB each, so the menu gets its own copies: 480×300, 4 s, silent, ~0.1 MB. Made once, one at a time.
// Only clips that show what the tool really makes are listed; a tool without one stays a line of text — never another tool's clip.
import fs from "fs";
import path from "path";
import crypto from "crypto";
const W = 480, H = 300, SEC = 4, NAME = /^[a-z0-9][\w-]{3,60}\.(mp4|webm)$/i;
export const MENU387 = {   // view → [field, option] of ex365.json
  video: ["genre", "scifi"], editroom: ["lightk", "mixed"], motion: ["tool", "motion"], effects365: ["fx", "wings"], ugcads: ["tool", "ugcads"], greet342: ["tool", "greet342"],
  drama346: ["tool", "drama346"], slideshow: ["tool", "slideshow"], relight344: ["tool", "relight344"], avatars348: ["tool", "avatars348"], image: ["style", "illustration"],
  edit: ["genre", "musical"], finish: ["lens", "macro"], chars: ["cast", "grumpo"], story: ["type", "story"],
};
/** makes what is missing and fills `out` (view → {src, poster}) as each one is ready */
export async function menuFilms387(EX, dir, run, out) {
  for (const [view, [g, k]] of Object.entries(MENU387)) {
    const f = EX[g]?.[k], from = f && NAME.test(f) ? path.join(dir, f) : ""; if (!from || !fs.existsSync(from)) continue;
    const id = "menu387-" + crypto.createHash("sha1").update([f, W, H, SEC, 1].join()).digest("hex").slice(0, 12), mp4 = path.join(dir, id + ".mp4"), jpg = path.join(dir, id + ".jpg"), fit = `scale=${W}:${H}:force_original_aspect_ratio=increase:flags=lanczos,crop=${W}:${H}:(iw-ow)/2:(ih-oh)*0.2,setsar=1`;   /* (a little above the middle: faces) */
    try {
      if (!fs.existsSync(mp4)) { const tmp = path.join(dir, id + ".tmp.mp4"); await run(["-i", from, "-t", String(SEC), "-vf", "fps=24," + fit, "-an", "-c:v", "libx264", "-preset", "medium", "-crf", "29", "-pix_fmt", "yuv420p", "-movflags", "+faststart", tmp]); fs.renameSync(tmp, mp4); }
      if (!fs.existsSync(jpg)) { const tmp = path.join(dir, id + ".tmp.jpg"); await run(["-ss", "1", "-i", mp4, "-frames:v", "1", "-q:v", "4", tmp]); fs.renameSync(tmp, jpg); }
      out[view] = { src: "/media/" + id + ".mp4", poster: "/media/" + id + ".jpg" };
    } catch (e) { console.warn("menu387", view, String(e.message).slice(0, 200)); }
  }
}
