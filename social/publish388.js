// v388: publishing to X, LinkedIn and Snapchat through their own official APIs (written from their docs, December 2026).
import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto"; import { pipeline } from "node:stream/promises";
import { freshToken, linkedinHeaders, linkedinMe, snapProfile } from "./oauth.js";
import { ask, upload, postOnce, err, refused, fileOf, pieces, base, nap, every, isVideo, clean } from "./send388.js";

const words = (post) => [post.caption, post.hashtags].filter(Boolean).join("\n\n");
const J = { "Content-Type": "application/json" };

// ---- X. Upload: https://docs.x.com/x-api/media/quickstart/media-upload-chunked · Post: https://docs.x.com/x-api/posts/creation-of-a-post
// Counting: https://docs.x.com/fundamentals/counting-characters — an address is 23, an emoji 2, letters up to U+10FF (Latin, Arabic,
// Cyrillic, Greek, Hebrew…) 1, everything else (Chinese, Japanese, Korean…) 2, after NFC.
const URL_RE = /(?<![@\p{L}\p{N}_.-])(?:https?:\/\/[^\s]+|(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?\.)+(?:com|net|org|ai|io|app|dev|co|me|tv|info|store|shop|online|site|sa|ae|eg|kw|qa|bh|om|jo|uk|de|fr|es|it|tr|us|eu)(?![\p{L}\p{N}])(?:\/[^\s]*)?)/giu;
const EMOJI_RE = /\p{RI}\p{RI}|[0-9#*]\uFE0F?\u20E3|\p{Extended_Pictographic}(?:\uFE0F|\p{EMod})?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\p{EMod})?)*/gu;
export function xLength(t) {
  let n = 0; let s = String(t || "").normalize("NFC").replace(URL_RE, () => { n += 23; return ""; }).replace(EMOJI_RE, (m) => { if (m.length === 1 && m.charCodeAt(0) < 0x2000) return m; n += 2; return ""; });   // (© and ® are letters here)
  for (const c of s) { const k = c.codePointAt(0); n += k <= 4351 || (k >= 8192 && k <= 8205) || (k >= 8208 && k <= 8223) || (k >= 8242 && k <= 8247) ? 1 : 2; }
  return n;
}
async function x(post, acc, mark) {
  const text = words(post), max = +process.env.X_MAX_CHARS || 280, n = xLength(text);   // (a Premium account may post longer: X_MAX_CHARS)
  if (n > max) throw err(`The text is too long for X: ${n} of ${max} characters. Shorten it — it wasn't posted.`, `النص أطول مما يقبله إكس: ${n} من ${max} حرفاً. اختصره — لم يُنشر.`);
  if (!text && !post.mediaUrl) throw err("Write something or add a picture or a video for X.", "اكتب شيئاً أو أضف صورة أو فيديو لإكس.");
  const token = await freshToken("x", acc), api = base("X_API_BASE", "https://api.x.com"), auth = { Authorization: "Bearer " + token }; let ids = [];
  if (post.mediaUrl) {
    const vid = isVideo(post.mediaUrl), gif = /\.gif(\?|$)/i.test(post.mediaUrl);
    const f = await fileOf("x", post.mediaUrl, { max: (vid ? 512 : gif ? 15 : 5) * 1048576, images: [".jpg", ".jpeg", ".png", ".gif", ".webp"] });
    try {
      const up = api + "/2/media/upload", { d } = await ask("x", up + "/initialize", { method: "POST", headers: { ...auth, ...J }, body: JSON.stringify({ media_type: f.type, total_bytes: f.size, media_category: f.video ? "tweet_video" : gif ? "tweet_gif" : "tweet_image" }) }, acc);
      const id = d.data && d.data.id; if (!id) throw refused("x", 200, d, "", acc);
      for await (const c of pieces(f.file, f.size, 4 * 1048576)) { const b = new FormData(); b.append("segment_index", String(c.i)); b.append("media", new Blob([c.buf]), "part"); await upload("x", `${up}/${id}/append`, { method: "POST", headers: auth, body: b }, acc); }
      let info = (await upload("x", `${up}/${id}/finalize`, { method: "POST", headers: auth }, acc)).d.data?.processing_info; const t0 = Date.now();
      while (info && info.state !== "succeeded") {
        if (info.state === "failed") throw err("X couldn't process this file" + (info.error ? ": " + clean(info.error.message || info.error.name || "", acc) : "") + " — it wasn't posted.", "تعذّرت معالجة الملف في إكس — لم يُنشر.");
        if (Date.now() - t0 > 15 * 60e3) throw err("X is still processing the video after 15 minutes — it wasn't posted. Try again.", "ما زال إكس يعالج الفيديو بعد 15 دقيقة — لم يُنشر. حاول مجدداً.");
        await nap(every(+info.check_after_secs || 5)); info = (await ask("x", `${up}?command=STATUS&media_id=${encodeURIComponent(id)}`, { headers: auth }, acc)).d.data?.processing_info;
      }
      ids = [String(id)];
    } finally { f.done(); }
  }
  // (X keeps an answer 24 h under this key: the same post sent again by mistake would be answered, not posted twice)
  const { d } = await postOnce("x", api + "/2/tweets", { method: "POST", headers: { ...auth, ...J, "Idempotency-Key": mark.key },
    body: JSON.stringify({ ...(text ? { text } : {}), ...(ids.length ? { media: { media_ids: ids } } : {}), ...(process.env.X_MADE_WITH_AI === "1" ? { made_with_ai: true } : {}) }) }, acc, mark);
  return d.data && d.data.id;
}

// ---- LinkedIn. Videos: https://learn.microsoft.com/linkedin/marketing/community-management/shares/videos-api · images-api · posts-api
// "little" text: these letters are escaped, or LinkedIn cuts the text at the first one (…/little-text-format). Hashtags stay hashtags.
export const little = (t) => String(t || "").replace(/[\\{}@[\]()<>#*_~|]/g, (c, i, s) => (c === "#" && /[\p{L}\p{N}]/u.test(s[i + 1] || "") && !/[\p{L}\p{N}&]/u.test(s[i - 1] || "") ? c : "\\" + c));
async function linkedin(post, acc, mark) {
  const text = words(post); if ([...text].length > 3000) throw err(`The text is too long for LinkedIn: ${[...text].length} of 3000 characters. Shorten it — it wasn't posted.`, `النص أطول مما يقبله لينكدإن: ${[...text].length} من 3000 حرف. اختصره — لم يُنشر.`);
  const token = await freshToken("linkedin", acc), api = base("LINKEDIN_API_BASE", "https://api.linkedin.com"), H = linkedinHeaders(token);
  if (!acc.org && !acc.personId) Object.assign(acc, await linkedinMe(token));   // (connected before v388)
  const author = acc.org || "urn:li:person:" + acc.personId; let media = null;
  if (post.mediaUrl) {
    const f = await fileOf("linkedin", post.mediaUrl, { max: 500 * 1048576 });
    try {
      const init = (kind, more) => ask("linkedin", `${api}/rest/${kind}?action=initializeUpload`, { method: "POST", headers: { ...H, ...J }, body: JSON.stringify({ initializeUploadRequest: { owner: author, ...more } }) }, acc);
      if (f.video) {
        const v = (await init("videos", { fileSizeBytes: f.size, uploadCaptions: false, uploadThumbnail: false })).d.value || {}, parts = [], h = await fs.promises.open(f.file, "r");
        if (!v.video || !Array.isArray(v.uploadInstructions) || !v.uploadInstructions.length) { await h.close(); throw refused("linkedin", 200, null, "no upload address", acc); }
        try { for (const u of v.uploadInstructions) { const n = u.lastByte - u.firstByte + 1, b = Buffer.alloc(n), { bytesRead } = await h.read(b, 0, n, u.firstByte);
          const { r } = await upload("linkedin", u.uploadUrl, { method: "PUT", headers: { "Content-Type": "application/octet-stream" }, body: b.subarray(0, bytesRead) }, acc);
          const tag = (r.headers.get("etag") || "").replace(/^"|"$/g, ""); if (!tag) throw refused("linkedin", r.status, null, "a part of the video wasn't confirmed", acc); parts.push(tag); } } finally { await h.close(); }
        await ask("linkedin", `${api}/rest/videos?action=finalizeUpload`, { method: "POST", headers: { ...H, ...J }, body: JSON.stringify({ finalizeUploadRequest: { video: v.video, uploadToken: v.uploadToken || "", uploadedPartIds: parts } }) }, acc);
        media = v.video;
      } else {
        const v = (await init("images", {})).d.value || {}; if (!v.image || !v.uploadUrl) throw refused("linkedin", 200, null, "no upload address", acc);
        await upload("linkedin", v.uploadUrl, { method: "PUT", headers: { Authorization: "Bearer " + token, "Content-Type": "application/octet-stream" }, body: await fs.promises.readFile(f.file) }, acc); media = v.image;
      }
      // its processing. A member's permission (w_member_social) can write but not read: LinkedIn then publishes the post by itself when
      // the file is ready, so an unreadable state isn't an error.
      for (const t0 = Date.now(); ;) { let s = null; try { s = (await ask("linkedin", `${api}/rest/${f.video ? "videos" : "images"}/${encodeURIComponent(media)}`, { headers: H }, acc)).d; } catch (e) { if (e.network) throw e; break; }
        if (s.status === "AVAILABLE" || !s.status) break;
        if (s.status === "PROCESSING_FAILED") throw err("LinkedIn couldn't process this file" + (s.processingFailureReason ? ": " + clean(s.processingFailureReason, acc) : "") + " — it wasn't posted.", "تعذّرت معالجة الملف في لينكدإن — لم يُنشر.");
        if (Date.now() - t0 > 15 * 60e3) throw err("LinkedIn is still processing the file after 15 minutes — it wasn't posted. Try again.", "ما زال لينكدإن يعالج الملف بعد 15 دقيقة — لم يُنشر. حاول مجدداً."); await nap(every(5)); }
    } finally { f.done(); }
  }
  if (!text && !media) throw err("Write something or add a picture or a video for LinkedIn.", "اكتب شيئاً أو أضف صورة أو فيديو للينكدإن.");
  const { r } = await postOnce("linkedin", api + "/rest/posts", { method: "POST", headers: { ...H, ...J }, body: JSON.stringify({ author, commentary: little(text), visibility: "PUBLIC",
    distribution: { feedDistribution: "MAIN_FEED", targetEntities: [], thirdPartyDistributionChannels: [] }, ...(media ? { content: { media: { id: media, ...(post.title ? { title: String(post.title).slice(0, 200) } : {}) } } } : {}), lifecycleState: "PUBLISHED", isReshareDisabledByAuthor: false }) }, acc, mark);
  return r.headers.get("x-restli-id") || "posted";
}

// ---- Snapchat: the Public Profile API (allow-listed apps only — Snap switches your client ID on).
// https://developers.snap.com/api/marketing-api/Public-Profile-API/ProfileAssetManagement — the file is encrypted here (AES-256-CBC, a new
// key each time), sent in pieces of up to 32 MB, then posted: a picture or a "story" → the public story (24 h); a video → Spotlight.
async function snapchat(post, acc, mark) {
  if (!post.mediaUrl) throw err("Snapchat needs a video or a picture.", "يحتاج سناب شات إلى فيديو أو صورة.");
  const text = words(post), story = post.format === "story" || !isVideo(post.mediaUrl) || process.env.SNAPCHAT_POST_AS === "story";
  if (!story && [...text].length > 160) throw err(`The text is too long for Snapchat Spotlight: ${[...text].length} of 160 characters. Shorten it — it wasn't posted.`, `النص أطول مما يقبله سبوتلايت سناب شات: ${[...text].length} من 160 حرفاً. اختصره — لم يُنشر.`);
  const token = await freshToken("snapchat", acc), api = base("SNAPCHAT_API_BASE", "https://businessapi.snapchat.com"), auth = { Authorization: "Bearer " + token };
  if (!acc.profileId) Object.assign(acc, await snapProfile(token));
  const prof = `${api}/v1/public_profiles/${encodeURIComponent(acc.profileId)}`, said = (d) => { if (d.request_status && d.request_status !== "SUCCESS") throw refused("snapchat", 200, d, d.request_status, acc); return d; };
  const f = await fileOf("snapchat", post.mediaUrl, { max: 1e9, images: [".jpg", ".jpeg", ".png"] }); let id;
  try {
    const key = crypto.randomBytes(32), iv = crypto.randomBytes(16), enc = path.join(f.dir, "file.enc");
      await pipeline(fs.createReadStream(f.file), crypto.createCipheriv("aes-256-cbc", key, iv), fs.createWriteStream(enc));
      const m = said((await ask("snapchat", prof + "/media", { method: "POST", headers: { ...auth, ...J }, body: JSON.stringify({ type: f.video ? "VIDEO" : "IMAGE", name: "nooi " + post.id, key: key.toString("base64"), iv: iv.toString("base64") }) }, acc)).d);
      if (!m.media_id || !m.add_path || !m.finalize_path) throw refused("snapchat", 200, m, "no upload address", acc);
      const at = (p) => { const u = new URL(p, api); if (u.origin !== new URL(api).origin) throw refused("snapchat", 200, null, "an unexpected upload address", acc); return u.href; };
      for await (const c of pieces(enc, fs.statSync(enc).size, 30e6)) { const b = new FormData(); b.append("action", "ADD"); b.append("part_number", String(c.i + 1)); b.append("file", new Blob([c.buf]), "part"); said((await upload("snapchat", at(m.add_path), { method: "POST", headers: auth, body: b }, acc)).d); }
      const b = new FormData(); b.append("action", "FINALIZE"); said((await upload("snapchat", at(m.finalize_path), { method: "POST", headers: auth, body: b }, acc)).d); id = m.media_id;
  } finally { f.done(); }
  const body = story ? { media_id: id } : { media_id: id, locale: process.env.SNAPCHAT_LOCALE || (/[\u0600-\u06FF]/.test(text) ? "ar_SA" : "en_US"), ...(text ? { description: text } : {}) };
  const { d } = await postOnce("snapchat", `${prof}/${story ? "stories" : "spotlights"}`, { method: "POST", headers: { ...auth, ...J }, body: JSON.stringify(body) }, acc, mark);
  if (d.request_status && d.request_status !== "SUCCESS") { mark(null); said(d); }
  return d.spotlight_id || id;
}
export const PUBLISHERS388 = { x, linkedin, snapchat };
