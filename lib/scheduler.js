import cron from "node-cron";
import fs from "node:fs"; import path from "node:path";
import { allUsers, save, saveNow } from "./store.js";
import { publishPost } from "../social/publish.js";
const STAGE = () => process.env.NOOI_STAGE === "1";   // the preview copy (deploy/stage.sh) never posts to real social accounts
// v388: the publishing journal. The database is saved up to 2 s after a change; a crash in between lost "this post is being sent", and
// after the restart the same post went out again. Now a line is on the disk before a post is sent to a platform (no line — a full
// disk — no sending), and read at start: what may have been sent isn't sent again.
const LOG = path.resolve("data/posts388.log");
function line(o) { fs.mkdirSync(path.dirname(LOG), { recursive: true }); const fd = fs.openSync(LOG, "a"); try { fs.writeSync(fd, JSON.stringify(o) + "\n"); fs.fdatasyncSync(fd); } finally { fs.closeSync(fd); } }
const RUNNING = new Set();
export async function runPost(u, post, { again = true } = {}) {
  if (STAGE()) { post.status = "failed"; post.error = "Preview copy — posts are published from the live site only"; save(); return; }
  if (RUNNING.has(post)) return;   // (a double tap)
  RUNNING.add(post); post.status = "publishing"; post.started388 = Date.now(); post.sent388 = post.sent388 || {}; save();
  const note = (p, e) => { line({ post: post.id, p, e }); if (e) post.sent388[p] = e; else delete post.sent388[p]; save(); };
  try {
    const { results, errors, errorsAr } = await publishPost({ ...post }, u.accounts, { sent: post.sent388, note, again });   // (a copy: an edit meanwhile doesn't change what is being sent)
    post.results = results; post.error = errors.join(" · "); if (errorsAr.length) post.errorAr = errorsAr.join(" · "); else delete post.errorAr;
    post.status = errors.length && !Object.keys(results).length ? "failed" : "published";
    post.publishedAt = Date.now();
  } catch (e) { console.warn("post", post.id, e.message); post.status = "failed"; post.error = "It couldn't be published — try again."; post.errorAr = "تعذّر النشر — حاول مجدداً."; }
  finally { RUNNING.delete(post); save(); }
}
cron.schedule("* * * * *", async () => {
  if (STAGE()) return;
  const now = Date.now();
  for (const [, u] of allUsers()) for (const post of Object.values(u.posts || {}))
    if (post.status === "scheduled" && post.at && Date.parse(post.at) <= now) runPost(u, post).catch((e) => { post.status = "failed"; post.error = e.message; save(); });
});
// after a restart: the journal's lines, then the posts that were being published — what wasn't sent yet goes on, what may have been
// sent is said to be looked at first. (A post from before v388 has no lines: it can't be known, so it isn't sent again.)
function readLog() {   // at once, before the scheduler's first look
  let raw = ""; try { raw = fs.readFileSync(LOG, "utf8"); } catch { return; }
  const all = new Map(); for (const [, u] of allUsers()) for (const post of Object.values(u.posts || {})) all.set(post.id, post);
  for (const l of raw.split("\n")) { let o; try { o = JSON.parse(l); } catch { continue; } const post = all.get(o.post); if (!post) continue;
    const sent = (post.sent388 = post.sent388 || {}), newer = !o.e || !(sent[o.p]?.t >= o.e.t); if (!o.e) delete sent[o.p]; else if (newer) sent[o.p] = o.e;
    if (o.e && newer && post.status === "scheduled") { post.status = "publishing"; post.started388 = o.e.t; } }   // (the saved file is older than this line)
  save(); saveNow(); try { fs.truncateSync(LOG, 0); } catch {}
}
export function recoverPosts() {
  let n = 0;
  for (const [, u] of allUsers()) for (const post of Object.values(u.posts || {})) {
    if (post.status !== "publishing" || RUNNING.has(post)) continue; n++;
    if (!post.started388 && !post.sent388) { post.status = "failed"; post.error = "The server restarted while this was being published — look at your accounts before publishing it again."; post.errorAr = "أُعيد تشغيل الخادم أثناء نشر هذا — راجع حساباتك قبل نشره مرة أخرى."; save(); continue; }
    runPost(u, post, { again: false }).catch(() => {});
  }
  if (n) console.log("restart: " + n + " post(s) that were being published were picked up");
  return n;
}
if (!STAGE()) { readLog(); setTimeout(() => { try { recoverPosts(); } catch (e) { console.warn("posts:", e.message); } }, +process.env.POSTS_RECOVER_MS || 3000).unref(); }
