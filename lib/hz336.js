// v336: 120 Hz in nooi Studio. A clip filmed at 24/25/30/50/60 fps becomes a 60 or 120 fps clip: the in-between frames are made on
// this server by motion-compensated interpolation (ffmpeg minterpolate — each new frame is built from the motion between the two
// real frames around it, not a copy or a blend), the work split across the processor's cores (lib/fps96.js). Free (our own
// processor, no AI engine). Only the part of the clip used on the timeline is made. Up to 2 minutes of source.
//   POST /v1/edit336/hz {url: "/media/…", from, to, fps: 60|120, title} → {task}
//   GET  /v1/edit336/hz/:task → {status: rendering|done|failed, url, dur, fps, srcFps, id, error}
import fs from "fs";
import path from "path";
import { spawn } from "child_process";
import { user, uid, save } from "./store.js";
import { MEDIA_DIR } from "./media.js";
import { noteUpload } from "./account125.js";
import { ownFile } from "./edit145.js";
import { smoothFps } from "./fps96.js";

const FF = () => process.env.FFMPEG_PATH || "ffmpeg", FP = () => process.env.FFPROBE_PATH || "ffprobe";
const MAX_SECS = 120, TASKS = new Map();
const run = (bin, args, ms = 600000) => new Promise((ok, bad) => {
  const p = spawn(bin, args); let out = "", err = ""; const t = setTimeout(() => { try { p.kill("SIGKILL"); } catch {} bad(new Error("took too long")); }, ms);
  p.stdout.on("data", (d) => (out += d)); p.stderr.on("data", (d) => (err = (err + d).slice(-3000))); p.on("error", (e) => { clearTimeout(t); bad(e); });
  p.on("close", (c) => { clearTimeout(t); c === 0 ? ok(out) : bad(new Error(path.basename(bin) + ": " + err.trim().split("\n").slice(-1)[0].slice(0, 200))); });
});
export async function probe336(file) {
  const j = JSON.parse(await run(FP(), ["-v", "error", "-print_format", "json", "-show_streams", "-show_format", file], 30000));
  const v = (j.streams || []).find((s) => s.codec_type === "video"); if (!v) return null;
  const fr = String(v.avg_frame_rate || v.r_frame_rate || "0/1").split("/"), fps = +fr[1] ? +fr[0] / +fr[1] : +fr[0] || 0;
  return { fps: Math.round(fps * 100) / 100, dur: +(j.format && j.format.duration) || +v.duration || 0, frames: +v.nb_frames || 0, audio: (j.streams || []).some((s) => s.codec_type === "audio") };
}

async function make(t, U, src, from, to, fps) {
  const s = await probe336(src).catch(() => null);
  if (!s) throw Object.assign(new Error("This clip can't be read — save it as an MP4 and add it again."), { errorAr: "تعذّرت قراءة هذا المقطع — احفظه بصيغة MP4 وأضفه مرة أخرى." });
  t.srcFps = s.fps;
  const a = Math.max(0, +from || 0), b = Math.min(s.dur || a + 1, +to > a ? +to : s.dur), len = b - a;
  if (!(len > 0.2)) throw Object.assign(new Error("This part of the clip is too short."), { errorAr: "هذا الجزء من المقطع قصير جداً." });
  if (len > MAX_SECS) throw Object.assign(new Error("120 Hz works on up to 2 minutes — trim the clip first."), { errorAr: "تحويل 120 هيرتز يعمل حتى دقيقتين — قصّ المقطع أولاً." });
  if (s.fps >= fps - 1) throw Object.assign(new Error(`This clip is already ${Math.round(s.fps)} fps.`), { errorAr: `هذا المقطع ${Math.round(s.fps)} إطاراً في الثانية أصلاً.` });
  // the part on the timeline, cut exactly (re-encoded: a stream copy would start on the keyframe before) at its own frame rate
  const cut = path.join(MEDIA_DIR, uid() + "-hzcut.mp4");
  try {
    await run(FF(), ["-y", "-v", "error", "-ss", a.toFixed(3), "-t", len.toFixed(3), "-i", src, "-vf", "scale='min(1920,iw)':-2,format=yuv420p",
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "14", ...(s.audio ? ["-c:a", "aac", "-b:a", "192k"] : ["-an"]), "-movflags", "+faststart", cut], 600000);
    t.stage = "frames";
    const url = await smoothFps(cut, fps); const name = path.basename(url.split("?")[0]);
    const r = await probe336(path.join(MEDIA_DIR, name)).catch(() => null);
    if (!r) throw new Error("no result");
    noteUpload(t.uid, name);
    const jid = uid(), title = String(t.title || "My clip").slice(0, 70) + " · " + fps + " Hz";
    const UU = user(t.uid); UU.jobs = UU.jobs || {}; UU.jobs[jid] = { id: jid, kind: "video", status: "done", progress: 1, url: "/media/" + name, title, created: Date.now(), payload: { prompt: "" }, clip140: true, dur: r.dur }; save();
    Object.assign(t, { status: "done", url: "/media/" + name, id: jid, dur: Math.round(r.dur * 1000) / 1000, fps: Math.round(r.fps), frames: r.frames });
  } finally { fs.rm(cut, { force: true }, () => {}); }
}

export function registerHz336(app, requireUser) {
  app.post("/v1/edit336/hz", requireUser, (req, res) => {
    const U = user(req.user.uid), b = req.body || {}, src = ownFile(U, b.url), fps = +b.fps === 60 ? 60 : 120;
    if (!src) return res.status(404).json({ error: "Only a clip of yours on the server can be made 120 Hz — add it again.", errorAr: "يمكن تحويل مقاطعك الموجودة على الخادم فقط — أضفه مرة أخرى." });
    const mine = [...TASKS.values()].filter((x) => x.uid === req.user.uid && x.status === "rendering").length;
    if (mine >= 3) return res.status(429).json({ error: "Three clips are being made smooth already — wait for one to finish.", errorAr: "ثلاثة مقاطع قيد التحويل الآن — انتظر حتى ينتهي أحدها." });
    const id = uid(), t = { id: null, task: id, uid: req.user.uid, status: "rendering", stage: "cut", fps, title: b.title, at: Date.now() };
    TASKS.set(id, t);
    make(t, U, src, b.from, b.to, fps).catch((e) => { t.status = "failed"; t.error = e.errorAr ? String(e.message) : "The smooth version couldn't be made — try again."; t.errorAr = e.errorAr || "تعذّر صنع النسخة الناعمة — حاول مجدداً."; if (!e.errorAr) console.error("hz336:", String(e.message || e).slice(0, 300)); });
    res.json({ task: id, status: "rendering" });
  });
  app.get("/v1/edit336/hz/:task", requireUser, (req, res) => {
    const t = TASKS.get(String(req.params.task)); if (!t || t.uid !== req.user.uid) return res.status(404).json({ error: "Not found" });
    const { uid: _u, ...pub } = t; res.json(pub);
  });
  setInterval(() => { const now = Date.now(); for (const [k, t] of TASKS) if (now - t.at > 6 * 3600e3) TASKS.delete(k); }, 600e3).unref?.();
}
