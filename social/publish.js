// Publishing to each platform. Media must be reachable at a public https URL (PUBLIC_BASE_URL/media/...).
// v388: X, LinkedIn and Snapchat (publish388.js); the request that makes a post visible is sent once on every platform (send388.js
// postOnce) — a crash or a lost answer leaves "it may be posted already, look first", never the same post twice.
import fs from "fs";
import crypto from "crypto";
import { freshToken } from "./oauth.js";
import { PUBLISHERS388 } from "./publish388.js";
import { ask, postOnce, err, refused, clean, fileOf, isVideo, base, nap, every, lost, NAME, UNSURE } from "./send388.js";
const V = () => process.env.META_GRAPH_VERSION || "v21.0";
const G = (p) => `${base("META_GRAPH_BASE", "https://graph.facebook.com")}/${V()}/${p}`;
const text = (post) => [post.caption, post.hashtags].filter(Boolean).join("\n\n");

async function instagram(post, acc, mark) {
  const token = acc.token, ig = acc.igUserId, url = post.mediaUrl;
  if (!url) throw err("Instagram needs a video or image", "يحتاج إنستغرام إلى فيديو أو صورة");
  const body = new URLSearchParams({ caption: text(post), access_token: token });
  if (isVideo(url)) { body.set("media_type", post.format === "story" ? "STORIES" : "REELS"); body.set("video_url", url); } else { if (post.format === "story") body.set("media_type", "STORIES"); body.set("image_url", url); }
  const c = (await ask("instagram", G(`${ig}/media`), { method: "POST", body }, acc)).d;
  if (!c.id) throw refused("instagram", 200, c, "", acc);
  // (it was published anyway when Instagram was still not ready after 5 minutes)
  for (let i = 0, st = ""; st !== "FINISHED"; i++) { st = (await ask("instagram", G(`${c.id}?fields=status_code&access_token=${encodeURIComponent(token)}`), {}, acc)).d.status_code;
    if (st === "ERROR" || st === "EXPIRED") throw err("Instagram couldn't process this file — it wasn't posted.", "تعذّرت معالجة الملف في إنستغرام — لم يُنشر.");
    if (st !== "FINISHED") { if (i >= 60) throw err("Instagram is still processing the file after 5 minutes — it wasn't posted. Try again.", "ما زال إنستغرام يعالج الملف بعد 5 دقائق — لم يُنشر. حاول مجدداً."); await nap(every(5)); } }
  const p = (await postOnce("instagram", G(`${ig}/media_publish`), { method: "POST", body: new URLSearchParams({ creation_id: c.id, access_token: token }) }, acc, mark)).d;
  if (!p.id) throw lost("instagram");
  return p.id;
}
async function facebook(post, acc, mark) {
  const url = post.mediaUrl, token = acc.token;
  const ep = !url ? `${acc.pageId}/feed` : isVideo(url) ? `${acc.pageId}/videos` : `${acc.pageId}/photos`;
  const body = new URLSearchParams({ access_token: token });
  if (!url) body.set("message", text(post)); else if (isVideo(url)) { body.set("file_url", url); body.set("description", text(post)); } else { body.set("url", url); body.set("caption", text(post)); }
  const r = (await postOnce("facebook", G(ep), { method: "POST", body }, acc, mark)).d;
  if (!r.id && !r.post_id) throw lost("facebook");
  return r.post_id || r.id;
}
async function tiktok(post, acc, mark) {
  // PULL_FROM_URL requires your media domain to be verified in the TikTok developer portal.
  if (!isVideo(post.mediaUrl)) throw err("TikTok needs a video", "يحتاج تيك توك إلى فيديو");
  const token = await freshToken("tiktok", acc);
  const r = (await postOnce("tiktok", base("TIKTOK_API_BASE", "https://open.tiktokapis.com") + "/v2/post/publish/video/init/", { method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json; charset=UTF-8" },
    body: JSON.stringify({ post_info: { title: text(post).slice(0, 2200), privacy_level: process.env.TIKTOK_PRIVACY || "SELF_ONLY", disable_comment: false }, source_info: { source: "PULL_FROM_URL", video_url: post.mediaUrl } }) }, acc, mark)).d;
  if (r.error && r.error.code !== "ok") { mark(null); throw refused("tiktok", 200, r, "", acc); }
  return r.data && r.data.publish_id;
}
async function youtube(post, acc, mark) {
  if (!isVideo(post.mediaUrl)) throw err("YouTube needs a video", "يحتاج يوتيوب إلى فيديو");
  const token = await freshToken("youtube", acc), f = await fileOf("youtube", post.mediaUrl, { max: 5 * 1024 ** 3, mp4: false });
  try {
    const meta = { snippet: { title: (post.title || post.caption || "nooi.ai").slice(0, 100), description: text(post).slice(0, 5000), tags: (post.hashtags || "").split(/\s+/).map((h) => h.replace(/^#/, "")).filter(Boolean).slice(0, 15) }, status: { privacyStatus: process.env.YOUTUBE_PRIVACY || "private", selfDeclaredMadeForKids: false } };
    const { r } = await ask("youtube", base("YOUTUBE_API_BASE", "https://www.googleapis.com") + "/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", { method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Length": String(f.size), "X-Upload-Content-Type": "video/*" }, body: JSON.stringify(meta) }, acc);
    const loc = r.headers.get("location"); if (!loc) throw refused("youtube", r.status, null, "no upload address", acc);
    const d = (await postOnce("youtube", loc, { method: "PUT", headers: { "Content-Type": "video/*" }, body: fs.openAsBlob ? await fs.openAsBlob(f.file) : fs.readFileSync(f.file) }, acc, mark, 30 * 60e3)).d;
    if (!d.id) throw lost("youtube");
    return d.id;
  } finally { f.done(); }
}

export const PUBLISHERS = { instagram, facebook, tiktok, youtube, ...PUBLISHERS388 };
// what a post says — a post already made on a platform isn't made there again unless it was changed
export const postKey = (p) => crypto.createHash("sha1").update(JSON.stringify([p.title || "", p.caption || "", p.hashtags || "", p.mediaUrl || "", p.format || ""])).digest("hex").slice(0, 20);
// sent: { platform: { k, s: "sending" | "done" | "unsure", id, t } } — kept with the post; note(platform, entry | null) writes it on the
// disk. again: false = picked up by the server itself (a restart), so what may have been sent is never sent again
export async function publishPost(post, accounts, { sent = {}, note = () => {}, again = true } = {}) {
  const results = {}, errors = [], errorsAr = [], k = postKey(post);
  for (const p of [...new Set(post.platforms || [])]) {
    const [en, ar] = NAME[p] || [String(p), String(p)], bad = (e, a) => { errors.push(`${en}: ${e}`); errorsAr.push(`${ar}: ${a || e}`); }, was = sent[p] && sent[p].k === k ? sent[p] : null;
    if (was && was.s === "done") { results[p] = was.id; continue; }
    if (was && !again) { note(p, { ...was, s: "unsure" }); bad(...UNSURE(p)); continue; }
    if (!Object.hasOwn(PUBLISHERS, p)) { bad("this platform isn't supported", "هذه المنصة غير مدعومة"); continue; }
    const acc = accounts && accounts[p]; if (!acc) { bad("account not connected", "الحساب غير مربوط"); continue; }
    const mark = (s) => note(p, s ? { k, s, t: Date.now() } : null); mark.key = `nooi-${post.id}-${k}`;
    try { const id = await PUBLISHERS[p](post, acc, mark); results[p] = id || "posted"; note(p, { k, s: "done", id: results[p], t: Date.now() }); }
    catch (e) { if (e.unsure) note(p, { k, s: "unsure", t: Date.now() }); if (!e.errorAr) console.warn("publish", p, clean(e.stack || e.message, acc));
      bad(e.errorAr ? clean(e.message, acc) : "it couldn't be posted — try again", e.errorAr ? clean(e.errorAr, acc) : "تعذّر النشر — حاول مجدداً"); }
  }
  return { results, errors, errorsAr };
}
