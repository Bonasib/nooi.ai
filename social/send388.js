// v388: what every social publisher shares — requests that always end, the one request that makes the post visible sent once, plain
// errors in English and Arabic with no token in them, and the post's file (checked, read from disk, made an MP4 / JPG when needed).
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { spawn } from "node:child_process"; import { pipeline } from "node:stream/promises"; import { Readable } from "node:stream";
import { sendOnce, readFetch } from "../lib/once387.js";
import { STOP387 } from "../lib/store.js";
import { ownMedia, fetchPublic, mediaType } from "../lib/safeurl.js";

export const NAME = { instagram: ["Instagram", "إنستغرام"], facebook: ["Facebook", "فيسبوك"], tiktok: ["TikTok", "تيك توك"], youtube: ["YouTube", "يوتيوب"], x: ["X", "إكس"], linkedin: ["LinkedIn", "لينكدإن"], snapchat: ["Snapchat", "سناب شات"] };
export const err = (en, ar, extra = {}) => Object.assign(new Error(en), { errorAr: ar, ...extra });
export const isVideo = (u) => /\.(mp4|mov|webm|m4v)(\?|$)/i.test(u || "");
export const base = (env, def) => (process.env[env] || def).replace(/\/$/, "");
export const nap = (ms) => new Promise((r) => setTimeout(r, ms));
// how often / how long a platform's own processing is asked about (tests make it short)
export const every = (sec) => +process.env.SOCIAL_POLL_MS || Math.max(1, sec) * 1000;
const UP_MS = () => +process.env.SOCIAL_UPLOAD_TIMEOUT_MS || 5 * 60e3;

// no token ever reaches an error, whatever the platform echoes back
export function clean(s, acc) {
  let t = String(s == null ? "" : s);
  for (const v of [acc && acc.token, acc && acc.refresh]) if (v && String(v).length > 5) t = t.split(String(v)).join("•••");
  return t.replace(/((?:access|refresh)_token["'\s:=]+)[^\s"'&,}]+/gi, "$1•••").replace(/Bearer\s+[\w.\-~+/=]+/gi, "Bearer •••").replace(/https?:\/\/\S+/g, "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 300);
}
const why = (d, t) => { const e = d && (d.error && typeof d.error === "object" ? d.error : d); const m = e && (e.detail || e.message || e.error_description || e.title || e.display_message || e.debug_message || (Array.isArray(d.errors) && d.errors[0] && (d.errors[0].detail || d.errors[0].message)) || (typeof d.error === "string" ? d.error : "")); return m || t || ""; };
// the platform said no: in plain words, with its own reason
export function refused(p, status, d, t, acc) {
  const [en, ar] = NAME[p], m = clean(why(d, String(t || "").slice(0, 200)), acc).replace(/[.\s]*$/, "");
  if (status === 401) return err(`The ${en} connection has expired — connect ${en} again, then publish.`, `انتهت صلاحية الربط مع ${ar} — اربطه من جديد ثم انشر.`, { status });
  if (status === 429) return err(`${en} says too many posts were sent for now — it wasn't posted. Try again later.`, `يقول ${ar} إن عدد المنشورات كبير الآن — لم يُنشر. حاول لاحقاً.`, { status });
  return err(`${en} didn't accept it${m ? ": " + m : ""} (${status}).`, `لم يقبله ${ar}${m ? ": " + m : ""} (${status}).`, { status });
}
// a request that can be repeated without harm (a status, an upload's step): it always ends
export async function ask(p, url, init = {}, acc, ms = 60000) {
  let r, t; try { r = await readFetch(url, init, ms); t = await r.text(); }
  catch (e) { throw err(`${NAME[p][0]} didn't answer — it wasn't posted. Try again.`, `لم يردّ ${NAME[p][1]} — لم يُنشر. حاول مجدداً.`, { network: true, cause: e }); }
  let d = null; try { d = t ? JSON.parse(t) : {}; } catch {}
  if (!r.ok) throw refused(p, r.status, d, d ? "" : t, acc);
  return { d: d || {}, r, t };
}
export const upload = (p, url, init, acc) => ask(p, url, init, acc, UP_MS());
// the request that makes the post visible. mark() writes on the disk that it is being sent, BEFORE it is: after a crash or a lost
// answer nobody sends it again by itself (lib/scheduler.js). A gateway's or the platform's own 5xx may have posted it too → unsure.
export const UNSURE = (p) => [`${NAME[p][0]}'s answer was lost — it may be posted already. Look at your ${NAME[p][0]} account before publishing it again.`, `ضاع ردّ ${NAME[p][1]} — ربما نُشر بالفعل. راجع حسابك في ${NAME[p][1]} قبل نشره مرة أخرى.`];
export const lost = (p) => err(...UNSURE(p), { unsure: true });
export async function postOnce(p, url, init, acc, mark, ms = +process.env.SOCIAL_POST_TIMEOUT_MS || 120000) {
  if (STOP387.on) await new Promise(() => {});   // the server is stopping: not marked, not sent — it goes on after the restart
  mark("sending");
  let r, t; try { r = await sendOnce(url, init, { ms, job: null }); t = await r.text(); }
  catch (e) { if (e.unsure) throw lost(p); mark(null); throw err(`${NAME[p][0]} couldn't be reached — it wasn't posted. Try again.`, `تعذّر الوصول إلى ${NAME[p][1]} — لم يُنشر. حاول مجدداً.`, { network: true }); }
  if (r.status >= 500) throw lost(p);
  let d = null; try { d = t ? JSON.parse(t) : {}; } catch {}
  if (!r.ok) { mark(null); throw refused(p, r.status, d, d ? "" : t, acc); }
  return { d: d || {}, r };
}

// ---- the post's file: ours from disk, another address through the guard (public internet only) into a temporary file
export async function fileOf(p, url, { max = 1024 ** 3, images = [".jpg", ".jpeg", ".png", ".gif"], mp4 = true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nooi-post-")), done = () => fs.rmSync(dir, { recursive: true, force: true });
  try {
    let f = ownMedia(url);
    if (!f) { if (/^\/media\//.test(url)) throw err("The post's file is no longer on the server — choose it again.", "ملف المنشور لم يعد على الخادم — اختره مرة أخرى.");
      const r = await fetchPublic(url, { signal: AbortSignal.timeout(UP_MS()) }); if (!r.ok) throw err("The post's file couldn't be read.", "تعذّرت قراءة ملف المنشور.");
      if ((+r.headers.get("content-length") || 0) > max) throw tooBig(p, max);
      f = path.join(dir, "in" + (path.extname(new URL(url).pathname).toLowerCase().replace(/[^.a-z0-9]/g, "") || ".bin")); let n = 0;
      await pipeline(Readable.fromWeb(r.body), async function* (src) { for await (const c of src) { n += c.length; if (n > max) throw tooBig(p, max); yield c; } }, fs.createWriteStream(f)); }
    const ext = path.extname(f).toLowerCase(), video = isVideo(f);
    if (video && mp4 && ext !== ".mp4") f = await ff(["-i", f, "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart"], path.join(dir, "out.mp4"));
    else if (!video && !images.includes(ext)) f = await ff(["-i", f, "-frames:v", "1", "-q:v", "2"], path.join(dir, "out.jpg"));
    const size = fs.statSync(f).size; if (size > max) throw tooBig(p, max);
    return { file: f, dir, size, video, type: mediaType(f), done };
  } catch (e) { done(); throw e; }
}
const tooBig = (p, max) => err(`The file is too big for ${NAME[p][0]} (up to ${Math.round(max / 1048576)} MB).`, `الملف أكبر مما يقبله ${NAME[p][1]} (حتى ${Math.round(max / 1048576)} ميغابايت).`);
const ff = (args, out) => new Promise((ok, no) => { const c = spawn(process.env.FFMPEG_PATH || "ffmpeg", ["-y", "-v", "error", ...args, out], { stdio: "ignore", timeout: 15 * 60e3 });
  const bad = () => no(err("The post's file couldn't be made ready for publishing.", "تعذّر تجهيز ملف المنشور للنشر.")); c.on("error", bad); c.on("close", (n) => (n === 0 ? ok(out) : bad())); });
// a piece of a file, read only when it is sent
export async function* pieces(file, size, step) { const h = await fs.promises.open(file, "r"); try { for (let at = 0, i = 0; at < size; at += step, i++) { const n = Math.min(step, size - at), b = Buffer.alloc(n); let got = 0; while (got < n) { const r = await h.read(b, got, n - got, at + got); if (!r.bytesRead) throw new Error("The file changed while it was read"); got += r.bytesRead; } yield { i, at, buf: b }; } } finally { await h.close(); } }
