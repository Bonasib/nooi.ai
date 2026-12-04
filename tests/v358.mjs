// v358: the 120 fps copy, checked on what the live site showed.
// - The copy is as long as its video (it ended 0.06–0.13 s early: the frame maker has no frame after the last one).
// - A cut-out (picture on top, its mask below) keeps the two halves apart: no picture in the mask, no mask in the picture.
// - A 4K video becomes a copy at most 1920 × 1080; a tall 1080 × 1920 video keeps its size.
// - Made in pieces side by side (SMOOTH_PARTS) the result is the same length and has no still frames.
// - The editor finds a 120 fps job it started before the page was closed (`f357` on the job).
// Run: node tests/v358.mjs
import { spawnSync } from "child_process"; import fs from "fs"; import os from "os"; import path from "path"; import url from "url";
const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nooi-v358-")); fs.mkdirSync(path.join(dir, "media")); process.chdir(dir);
let pass = 0, fail = 0; const ok = (c, m, i) => { c ? pass++ : fail++; console.log((c ? "✓ " : "✗ ") + m + (c || i === undefined ? "" : " · " + JSON.stringify(i))); };
const ff = (a) => { const r = spawnSync("ffmpeg", ["-v", "error", "-y", ...a]); if (r.status) throw new Error(String(r.stderr)); };
const probe = (f) => { const r = spawnSync("ffprobe", ["-v", "error", "-count_packets", "-select_streams", "v:0", "-show_entries", "stream=width,height,avg_frame_rate,nb_read_packets:format=duration", "-of", "json", f]); const j = JSON.parse(String(r.stdout)); const s = j.streams[0], [a, b] = s.avg_frame_rate.split("/").map(Number);
  return { w: s.width, h: s.height, fps: a / b, n: +s.nb_read_packets, dur: +j.format.duration }; };
const gray = (f, w, h) => { const r = spawnSync("ffmpeg", ["-v", "error", "-i", f, "-vf", `scale=${w}:${h}:flags=area,format=gray`, "-f", "rawvideo", "-"], { maxBuffer: 1 << 30 }); const b = r.stdout, n = b.length / (w * h), fr = []; for (let i = 0; i < n; i++) fr.push(b.subarray(i * w * h, (i + 1) * w * h)); return fr; };
const stillPct = (fr) => { const d = []; for (let i = 1; i < fr.length; i++) { let s = 0; for (let k = 0; k < fr[i].length; k++) s += Math.abs(fr[i][k] - fr[i - 1][k]); d.push(s / fr[i].length); } const m = [...d].sort((a, b) => a - b)[d.length >> 1]; return Math.round((100 * d.filter((x) => x < m * 0.25).length) / d.length); };

// a box moving at a steady speed (so every in-between frame moves), 24 000 / 1001 fps like a camera's 24p
ff(["-f", "lavfi", "-i", "color=c=0x203040:s=480x270:r=24000/1001:d=3.2", "-f", "lavfi", "-i", "color=c=0xffcc33:s=60x60", "-filter_complex", "[0][1]overlay=x='20+t*110':y='100+t*10':shortest=1", "-c:v", "libx264", "-pix_fmt", "yuv420p", "a24.mp4"]);
// a cut-out: the person (a red box on blue) on the top half, its white mask on black below, 25 fps
ff(["-f", "lavfi", "-i", "color=c=0x2040c0:s=480x270:r=25:d=3", "-f", "lavfi", "-i", "color=c=0xe03020:s=70x90", "-f", "lavfi", "-i", "color=c=black:s=480x270:r=25:d=3", "-f", "lavfi", "-i", "color=c=white:s=70x90",
  "-filter_complex", "[0][1]overlay=x='30+t*120':y=175:shortest=1[t];[2][3]overlay=x='30+t*120':y=175:shortest=1[b];[t][b]vstack", "-c:v", "libvpx-vp9", "-b:v", "0", "-crf", "30", "-deadline", "realtime", "-cpu-used", "8", "cut.webm"]);
ff(["-f", "lavfi", "-i", "testsrc2=size=3840x2160:r=30:d=0.6", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "uhd.mp4"]);
ff(["-f", "lavfi", "-i", "testsrc2=size=1080x1920:r=30:d=0.6", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "tall.mp4"]);

for (const f of ["a24.mp4", "cut.webm", "uhd.mp4", "tall.mp4"]) fs.copyFileSync(f, path.join("media", f));
const M = (f) => "/media/" + f;
for (const parts of ["1", "3"]) {
  process.env.SMOOTH_PARTS = parts;
  const { smoothFps } = await import(path.join(ROOT, "lib/fps96.js") + "?p" + parts);
  const at = (u) => path.join(dir, "media", path.basename(u));
  const src = probe("a24.mp4"), o = probe(at(await smoothFps(M("a24.mp4"), 120)));
  ok(Math.abs(o.dur - src.dur) <= 1 / 120 + 0.002, `[${parts}] 24 → 120 is as long as its video (${o.dur.toFixed(3)} / ${src.dur.toFixed(3)})`, o);
  ok(Math.abs(o.fps - 120) < 0.05 && Math.abs(o.n - Math.round(src.dur * 120)) <= 1, `[${parts}] 120 fps, ${o.n} frames`, o);
  ok(stillPct(gray(at(await smoothFps(M("a24.mp4"), 120)), 96, 54).slice(0, -10)) === 0, `[${parts}] no still frames (but the last source frame, held as long as it lasts)`);
  const cu = at(await smoothFps(M("cut.webm"), 120, { stacked: true })), c = probe(cu), cs = probe("cut.webm");
  ok(c.w === 480 && c.h === 540 && Math.abs(c.dur - cs.dur) <= 0.012, `[${parts}] the cut-out keeps its stacked size and length (${c.w}×${c.h}, ${c.dur.toFixed(3)} s)`, c);
  // the rows next to the line where the halves meet: the picture's bottom stays blue/red (never the mask's white), the mask's top stays black
  const fr = gray(cu, 480, 540); let bleedTop = 0, bleedMask = 0;
  for (const f of fr) { for (let x = 0; x < 480; x++) { for (const y of [262, 266, 269]) bleedTop = Math.max(bleedTop, f[y * 480 + x]); for (const y of [270, 273, 278]) bleedMask = Math.max(bleedMask, f[y * 480 + x]); } }
  ok(bleedTop < 200 && bleedMask < 40, `[${parts}] the halves stay apart (picture rows ≤ ${bleedTop}, mask rows ≤ ${bleedMask})`);
  // the mask keeps up with the picture: where the red box is, the mask is white, in every in-between frame
  const rgb = spawnSync("ffmpeg", ["-v", "error", "-i", cu, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], { maxBuffer: 1 << 30 }).stdout, F = 480 * 540 * 3; let miss = 0, tot = 0;
  for (let i = 4; i < rgb.length / F - 4; i += 7) { const b = rgb.subarray(i * F, (i + 1) * F); for (let y = 190; y < 250; y += 6) for (let x = 0; x < 480; x += 4) { const k = (y * 480 + x) * 3; if (b[k] > 170 && b[k + 2] < 90) { tot++; if (b[((y + 270) * 480 + x) * 3] < 128) miss++; } } }
  ok(tot > 200 && miss / tot < 0.05, `[${parts}] the mask follows the person (${miss} of ${tot} picture points without mask)`);
}
const { smoothFps } = await import(path.join(ROOT, "lib/fps96.js") + "?size"); const at = (u) => path.join(dir, "media", path.basename(u));
const u4 = probe(at(await smoothFps(M("uhd.mp4"), 120))); ok(u4.w === 1920 && u4.h === 1080, `a 4K video → a 1920 × 1080 copy`, u4);
const ut = probe(at(await smoothFps(M("tall.mp4"), 120))); ok(ut.w === 1080 && ut.h === 1920, `a tall 1080 × 1920 video keeps its size`, ut);

// the editor finds the job again: publicJob carries `f357` (the asset it is for)
const { publicJob } = await import(path.join(ROOT, "lib/jobs.js"));
const pj = publicJob({ id: "j", status: "rendering", kind: "finish", created: 1, payload: { meta: { tool: "interp", fps: 120, f357: "a7nomj6jiab20", stacked358: true } } });
ok(pj.f357 === "a7nomj6jiab20", "a 120 fps job says which video it is for", pj.f357);
const src = fs.readFileSync(path.join(ROOT, "studio/apps/web/src/ui/Fps357.tsx"), "utf8");
ok(/stacked358/.test(src) && /f357 === a\.id|\.f357 ===/.test(src), "the editor sends a cut-out as stacked and picks up its own jobs again");
// the watchdog (v156) gives a copy made here the long-work time: it waits its turn in one line
const { sweep156 } = await import(path.join(ROOT, "lib/jobs.js")); const jsrc = fs.readFileSync(path.join(ROOT, "lib/jobs.js"), "utf8");
ok(typeof sweep156 === "function" && /long = !!\(job\.children[^;]*fps96\|slow163/.test(jsrc), "a 120 fps copy counts as long work for the watchdog");
ok(/minutes: \+process\.env\.FPS_EDITOR_MINUTES \|\| 90/.test(fs.readFileSync(path.join(ROOT, "lib/fps96.js"), "utf8")), "the editor's copy may take up to 90 minutes");
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
