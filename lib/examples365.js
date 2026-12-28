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
import { menuFilms387 } from "./menu387.js";
const SIZE = { fx: [240, 426, 9, 16], angle: [480, 360, 4, 3], light: [480, 360, 4, 3], lightdir: [480, 360, 4, 3], lightk: [480, 360, 4, 3] };   // (every other group is 4:3 · v382: small groups that Edit Room shows large get larger cells)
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
    await run([...items.flatMap(([, x]) => ["-i", path.join(dir, x)]), "-filter_complex", f.join(";"), "-map", "[o]", "-an", "-t", String(SEC), "-c:v", "libx264", "-preset", "medium", "-crf", cw > 400 ? "23" : "27", "-pix_fmt", "yuv420p", "-g", "48", "-movflags", "+faststart", tmp]);
    fs.renameSync(tmp, mp4);
  }
  if (!fs.existsSync(jpg)) await run(["-ss", "2", "-i", mp4, "-frames:v", "1", "-q:v", "5", jpg]);
  return { src: "/media/" + id + ".mp4", poster: "/media/" + id + ".jpg", cols, rows, w, h, keys: items.map((x) => x[0]), big: Object.fromEntries(items.map(([k, x]) => [k, "/media/" + x])) };
}
const TW = 480, TH = 360;   // v382: a tool's tile is shown up to 170 px wide on a 2× screen
// v380: the tools of Edit Room as little films: for each tool the seconds of its example, the original turning into the result under a
// line that sweeps across, all in one grid video
const TOOL380 = { light: ["lightk", "mixed"], camera: ["move", "orbit"], angle: ["angle", "low"], look: ["genre", "musical"], place: ["genre", "western"], person: ["cast", "grumpo"], object: ["type", "product"], area: ["pal", "forest"], upscale: ["lens", "macro"], fps: ["genre", "action"] };
export async function buildRoom380(dir = MEDIA_DIR) {
  const { examples380 } = await import("./room380.js"), by = new Map(); for (const x of examples380()) for (const e of x.edits) if (e.url && (!by.has(e.tool) || e.tile)) by.set(e.tool, { a: e.a, len: Math.max(0.5, e.b - e.a), src: path.join(dir, path.basename(x.src)), res: path.join(dir, path.basename(e.url)) });
  // (a tool with no AI example yet shows one of nooi's own clips of that kind, alone)
  for (const [k, [g, c]] of Object.entries(TOOL380)) { const f = EX365[g]?.[c]; if (!by.has(k) && f && NAME.test(f) && fs.existsSync(path.join(dir, f))) by.set(k, { one: path.join(dir, f) }); }
  const keys = [...by.keys()]; if (!keys.length) return null; const n = keys.length, cols = Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / cols), id = "ex380-" + crypto.createHash("sha1").update(JSON.stringify([...by, TW, TH, 3])).digest("hex").slice(0, 10), mp4 = path.join(dir, id + ".mp4"), jpg = path.join(dir, id + ".jpg");
  if (!fs.existsSync(mp4)) { const S = 4, fit = `fps=24,scale=${TW}:${TH}:force_original_aspect_ratio=increase:flags=lanczos,crop=${TW}:${TH}:(iw-ow)/2:(ih-oh)*0.12,setsar=1,tpad=stop_mode=clone:stop_duration=${S},trim=duration=${S},setpts=PTS-STARTPTS,format=yuv420p`, f = [], ins = [];
    let m = 0; keys.forEach((k, i) => { const c = by.get(k); if (c.one) { ins.push("-i", c.one); f.push(`[${m++}:v]${fit}[v${i}]`); return; } const j = m; m += 2; ins.push("-ss", String(c.a), "-t", String(c.len), "-i", c.src, "-ss", String(c.a), "-t", String(c.len), "-i", c.res); const X = `W*(1.08-1.16*(0.5-0.5*cos(2*PI*T/${S})))`; f.push(`[${j}:v]${fit}[a${i}]`, `[${j + 1}:v]${fit}[b${i}]`, `[a${i}][b${i}]blend=all_expr='if(lt(abs(X-${X}),W/160),235,if(lt(X,${X}),A,B))':c1_expr='if(lt(abs(X-${X}),W/160),128,if(lt(X,${X}),A,B))':c2_expr='if(lt(abs(X-${X}),W/160),128,if(lt(X,${X}),A,B))'[v${i}]`); });
    f.push(n > 1 ? keys.map((_, i) => `[v${i}]`).join("") + `xstack=inputs=${n}:layout=${keys.map((_, i) => `${(i % cols) * TW}_${Math.floor(i / cols) * TH}`).join("|")}:fill=black,pad=${cols * TW}:${rows * TH}[o]` : "[v0]null[o]"); const tmp = path.join(dir, id + ".tmp.mp4");
    await run([...ins, "-filter_complex", f.join(";"), "-map", "[o]", "-an", "-t", String(S), "-c:v", "libx264", "-preset", "medium", "-crf", "21", "-pix_fmt", "yuv420p", "-g", "48", "-movflags", "+faststart", tmp]); fs.renameSync(tmp, mp4); }
  if (!fs.existsSync(jpg)) await run(["-ss", "1", "-i", mp4, "-frames:v", "1", "-q:v", "5", jpg]);
  return { src: "/media/" + id + ".mp4", poster: "/media/" + id + ".jpg", cols, rows, w: 4, h: 3, keys };
}
export function registerExamples365(app) {
  app.get("/v1/examples365", (req, res) => { res.set("Cache-Control", "no-cache"); res.json(ready);   /* (v383) asked again each time (it is small): kept 5 minutes, a browser showed the old tiles after an update */ });
  // (v383) the examples first, at once: their films are there already after an update, and a page opened in those seconds had none
  setTimeout(async () => { try { const { films380 } = await import("./room380.js"); await films380(EX365); } catch (e) { console.warn("room380 examples", String(e.message).slice(0, 200)); } }, process.env.EX365_DELAY_MS ? +process.env.EX365_DELAY_MS : 50).unref();
  setTimeout(async () => { try { const s = await buildRoom380(); if (s) ready.room380 = s; } catch (e) { console.warn("room380 tiles", String(e.message).slice(0, 200)); } }, +process.env.EX365_DELAY_MS || 1500).unref();
  if (!Object.keys(EX365).length) return;
  setTimeout(() => { ready.menu = {}; void menuFilms387(EX365, MEDIA_DIR, run, ready.menu); }, +process.env.EX365_DELAY_MS || 1000).unref();   // v387: the top menu's cards
  setTimeout(async () => { for (const [k, m] of Object.entries(EX365)) { if (k === "tool" || k === "cast") { ready[k] = { big: Object.fromEntries(Object.entries(m).filter(([, f]) => NAME.test(f) && fs.existsSync(path.join(MEDIA_DIR, f))).map(([a, f]) => [a, "/media/" + f])) }; continue; } try { const s = await buildSheet(k, m); if (s) ready[k] = s; } catch (e) { console.warn("examples365", k, String(e.message).slice(0, 200)); } } }, +process.env.EX365_DELAY_MS || 4000).unref();
}
