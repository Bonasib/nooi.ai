// v183: MiniMax with the owner's own key (pay as you go: every call is billed to the owner's MiniMax balance) — voices (Speech
// T2A), pictures (image-01) and music, on MiniMax's own API: https://api.minimax.io (accounts in mainland China:
// https://api.minimaxi.com). Request shapes as in MiniMax's own MCP server (github.com/MiniMax-AI/MiniMax-MCP): a Bearer key and
// no GroupId; MiniMax answers HTTP 200 with base_resp.status_code — 0 done · 1004 key refused · 1008 balance used up · 1002/1039
// too many requests · 2013 a bad input. The owner switches each use on or off in Admin → AI providers → MiniMax (S().minimax183);
// a customer's picked ElevenLabs voice stays where it is. Admin's check (POST /v1/get_voice) costs nothing.
// (v185: + videos — Hailuo on the same key, for MiniMax picks and whenever the AI engine can't take a job for its balance)
import { sendOnce, readFetch } from "../lib/once387.js";
import { inLine } from "../lib/line124.js";
import { cfg, configured, S, mmOnly240 } from "../lib/settings.js";
import { save } from "../lib/store.js";
import { saveBuffer, download, localPath, MEDIA_DIR } from "../lib/media.js";
import fs from "fs";
import path from "path";
import { refsOf130, tagWords130 } from "../lib/refs130.js";   // (v274: reference pictures on H3)

const base = () => (cfg("minimax").baseUrl || "https://api.minimax.io").replace(/\/+$/, "").replace(/\/v1$/, "");
export const MM_DEFAULTS183 = { speechModel: "speech-2.8-hd", imageModel: "image-01", musicModel: "music-2.6" };
const mmCfg = () => ({ ...MM_DEFAULTS183, ...Object.fromEntries(Object.entries(cfg("minimax")).filter(([, v]) => v)) });
export const mmState183 = () => { const st = S(); return (st.minimax183 = st.minimax183 || {}); };
// is MiniMax used for voices / pictures / music? (connected, and not switched off by the owner)
export const mmOn183 = (what) => configured("minimax") && mmState183()[what] !== false;
export const mmRegion183 = () => (/minimaxi\.com/.test(String(cfg("minimax").baseUrl || "")) ? "cn" : "intl");   // (v183b: Admin's region choice)

function mmErr(code, msg) {
  const m = code === 1008 ? "MiniMax: insufficient balance — top up the MiniMax account (pay as you go)"
    : code === 1004 || code === 2049 ? `MiniMax refused the key (${code}) — check it in Admin → AI providers → MiniMax`
    : code === 1002 || code === 1039 ? "MiniMax is busy (too many requests) — try again later"
    : `MiniMax ${code}: ${String(msg || "").slice(0, 200)}`;
  return Object.assign(new Error(m), { mmCode: code, code: code === 1008 ? 402 : code === 1004 || code === 2049 ? 401 : 502, ...(code === 1002 || code === 1039 ? { status: 429 } : {}) });
}
async function music357(path, body, ms) { try { return await call(path, body, ms); } catch (e) { if (MM_SHUT357.test(String(e && e.message))) { musicShut357 = Date.now(); throw Object.assign(e, { mmShut357: true }); } throw e; } }
// (v365) MiniMax takes only so many new pictures / videos a minute from one account and refuses the rest ("busy"): they wait their turn in
// the v124 line (fair between customers, a refused one goes back to the front) instead of failing. Limits: MMIMAGE_RATE / MMVIDEO_RATE.
const call = (path, body, ms) => { const l = path === "/v1/image_generation" ? "mmimage" : /\/video_generation$/.test(path) ? "mmvideo" : null; return l ? inLine(l, () => send365(path, body, ms)) : send365(path, body, ms); };
async function send365(path, body, ms = 180000) {
  const init = { method: "POST", headers: { Authorization: "Bearer " + cfg("minimax").apiKey, "Content-Type": "application/json" }, body: JSON.stringify(body) };
  const r = await (/(video|image|music)_generation$/.test(path) ? sendOnce(base() + path, init, { ms, job: null }) : readFetch(base() + path, init, ms));   // (v387: paid pictures, videos and music are sent once)
  const t = await r.text(); let d = {}; try { d = JSON.parse(t); } catch {}
  const v2 = d.error && typeof d.error === "object" ? d.error : null, v2code = v2 && +((String(v2.message || "").match(/\((\d{3,5})\)\s*$/) || [])[1] || 0);   // (v271: the v2 API's errors)
  const code = d.base_resp ? +d.base_resp.status_code || 0 : r.ok && !v2 ? 0 : v2code || r.status;
  if (!r.ok || code) throw mmErr(code || r.status, (d.base_resp && d.base_resp.status_msg) || (v2 && v2.message) || t.slice(0, 200));
  return d;
}
const abs = (u) => (typeof u === "string" && u.startsWith("/") ? (process.env.PUBLIC_BASE_URL || "").replace(/\/$/, "") + u : u);
// a result MiniMax gives as a link (it doesn't stay up for long) or as hex audio → a file on this server
async function keep(v, ext) { if (/^https?:\/\//.test(v)) return (await download(v, ext, { tries: 2, timeoutMs: 120000 })).url; return saveBuffer(Buffer.from(v, "hex"), ext).url; }

// ---- voices: the language to speak, the voice for the wanted person, the feeling
const ARABIC = new Set(["msa", "najdi", "hijazi", "gulf", "egy", "lev", "iraqi", "kuwaiti", "emirati", "omani", "bahraini", "qatari", "yemeni", "sudani", "libyan", "tunisian", "algerian", "moroccan", "maghrebi", "jordanian", "palestinian", "syrian", "lebanese"]);
const LANGS = { ar: "Arabic", en: "English", zh: "Chinese", yue: "Chinese,Yue", fr: "French", es: "Spanish", de: "German", pt: "Portuguese", ru: "Russian", tr: "Turkish", it: "Italian", ja: "Japanese", ko: "Korean",
  hi: "Hindi", id: "Indonesian", vi: "Vietnamese", th: "Thai", nl: "Dutch", pl: "Polish", uk: "Ukrainian", ro: "Romanian", el: "Greek", cs: "Czech", fi: "Finnish", fa: "Persian",
  bg: "Bulgarian", da: "Danish", he: "Hebrew", iw: "Hebrew", ms: "Malay", sk: "Slovak", sv: "Swedish", hr: "Croatian", fil: "Filipino", tl: "Filipino", hu: "Hungarian", no: "Norwegian", nb: "Norwegian", sl: "Slovenian", ca: "Catalan", nn: "Nynorsk", ta: "Tamil", af: "Afrikaans" };   // (v373: all 40)
export function mmLang183(meta, text) {
  const d = String((meta && (meta.lang || meta.dialect)) || "").trim(), low = d.toLowerCase();
  if (ARABIC.has(low) || /^ar([-_]|$)/.test(low)) return "Arabic";
  if (/^en/.test(low)) return "English";
  const two = low.split(/[-_]/)[0]; if (LANGS[two]) return LANGS[two];
  const t = String(text || ""); if (/[؀-ۿ]/.test(t)) return "Arabic"; if (/[぀-ヿ]/.test(t)) return "Japanese"; if (/[가-힯]/.test(t)) return "Korean";
  if (/[一-鿿]/.test(t)) return "Chinese"; if (/[Ѐ-ӿ]/.test(t)) return "Russian"; if (/[฀-๿]/.test(t)) return "Thai"; if (/[ऀ-ॿ]/.test(t)) return "Hindi";
  return "auto";
}
// MiniMax's own system voices (multilingual); the list read by Admin's check takes over when there is one
const FALLBACK = { female: { young: "Lively_Girl", middle: "Wise_Woman", old: "Wise_Woman", child: "Lovely_Girl" }, male: { young: "Casual_Guy", middle: "Deep_Voice_Man", old: "Patient_Man", child: "Decent_Boy" }, neutral: { middle: "Friendly_Person" } };
const FEMALE = /woman|girl|lady|female|mother|mom|sister|queen|princess|wife|aunt|grandma|abbess/i, MALE = /\bman\b|_man\b|man$|guy|boy|male|gentleman|knight|father|dad|brother|king|prince|husband|uncle|grandpa|lord/i;
export function mmVoice183(meta, lang) {
  meta = meta || {};
  if (meta.mmVoice && /^[A-Za-z][\w-]{2,80}$/.test(meta.mmVoice)) return meta.mmVoice;
  const g = ["female", "male"].includes(meta.gender) ? meta.gender : "neutral", age = meta.age === "child" || meta.age === "kid" ? "child" : ["young", "old", "middle"].includes(meta.age) ? meta.age : "middle";
  const list = (mmState183().voices || []).filter((v) => v && v.id);
  if (list.length) {
    const sex = (v) => { const s = v.id + " " + (v.name || ""); return FEMALE.test(s) ? "female" : MALE.test(s) ? "male" : "neutral"; };
    const inLang = lang && lang !== "auto" ? list.filter((v) => v.id.toLowerCase().startsWith(lang.split(",")[0].toLowerCase() + "_")) : [];
    const pick = (pool) => { const same = pool.filter((v) => g === "neutral" || sex(v) === g); if (!same.length) return null;
      const kid = same.filter((v) => /girl|boy|kid|child/i.test(v.id)), old = same.filter((v) => /old|elder|grand|senior|wise|patient/i.test(v.id)), tone = String(meta.tone || "").toLowerCase();
      const byAge = age === "child" && kid.length ? kid : age === "old" && old.length ? old : same.filter((v) => !/girl|boy|kid|child/i.test(v.id)).length ? same.filter((v) => !/girl|boy|kid|child/i.test(v.id)) : same;
      return (tone && byAge.find((v) => (v.id + " " + (v.name || "")).toLowerCase().includes(tone))) || byAge[0]; };
    const v = pick(inLang) || null; if (v) return v.id;
  }
  const f = FALLBACK[g] || FALLBACK.neutral; return f[age] || f.middle || FALLBACK.neutral.middle;
}
const EMOTION = { excited: "happy", funny: "happy", warm: "happy", happy: "happy", sad: "sad", angry: "angry", fearful: "fearful", scared: "fearful", surprised: "surprised" };
export const mmSpeech183 = () => ({ name: "MiniMax Speech", configured: configured("minimax"),
  async submit(p) {
    const c = mmCfg(), text = String(p.prompt || "").trim().slice(0, 9500); if (!text) throw Object.assign(new Error("Nothing to say"), { code: 400 });
    if (!(mmState183().voices || []).length && Date.now() - (+mmState183().vtry327 || 0) > 6e5) { mmState183().vtry327 = Date.now(); try { await mmCheck183(); } catch {} }   // (v327: the native voices of the language, not the English fallback — read once, free)
    const lang = mmLang183(p.meta, text), emo = EMOTION[String(p.meta?.tone || "").toLowerCase()], speed = Math.min(2, Math.max(.5, +p.meta?.speed || 1));
    const t2a = (vid) => call("/v1/t2a_v2", { model: c.speechModel, text: mmText327(p.meta?.raw327 || text, c.speechModel).slice(0, 9800), stream: false, language_boost: lang,
      voice_setting: { voice_id: vid, speed, vol: 1, pitch: 0, ...(emo ? { emotion: emo } : {}) },
      audio_setting: { sample_rate: 32000, bitrate: 128000, format: "mp3", channel: 1 } });
    let d; try { d = await t2a(mmVoice183(p.meta, lang)); }
    catch (e) { if (!p.meta?.d328 || e.mmCode !== 2054) throw e;   // (v328) a designed dialect voice MiniMax no longer has → designed again once
      const { designed328 } = await import("../lib/saudi328.js"); d = await t2a((await designed328(p.meta.d328, true)).id); }
    const a = d.data && d.data.audio; if (!a) throw new Error("MiniMax gave no voice back");
    return { done: true, url: await keep(a, ".mp3") };
  },
  async poll() { return { status: "done" }; } });

// ---- pictures: image-01 (words, and a person's picture as the character reference)
const RATIOS = ["1:1", "16:9", "4:3", "3:2", "2:3", "3:4", "9:16", "21:9"];
const words = (p) => [p.prompt, p.character && p.character.description && `Main character: ${p.character.description}`, ...(p.meta?.refs || []).map((r) => r.description && `${r.type}: ${r.description}`), p.meta?.style && `Style: ${p.meta.style}`].filter(Boolean).join("\n");
export const mmImage183 = () => ({ name: "MiniMax Image-01", configured: configured("minimax"),
  async submit(p) {
    const c = mmCfg(), ref = abs(p.inputs?.chRef || p.inputs?.iRef || (p.meta?.refs || []).find((r) => r && r.url && r.type === "character")?.url || "");
    const d = await call("/v1/image_generation", { model: c.imageModel, prompt: words(p).slice(0, 1500), aspect_ratio: RATIOS.includes(p.aspect) ? p.aspect : "1:1", n: 1, response_format: "url", prompt_optimizer: true,
      ...(ref ? { subject_reference: [{ type: "character", image_file: ref }] } : {}) });
    const u = d.data && ((d.data.image_urls || [])[0] || (d.data.image_base64 || [])[0]); if (!u) throw new Error("MiniMax made no picture");
    return { done: true, url: /^https?:/.test(u) ? (await download(u, ".jpeg", { tries: 2, timeoutMs: 120000 })).url : saveBuffer(Buffer.from(u, "base64"), ".jpeg").url };
  },
  async poll() { return { status: "done" }; } });

// ---- music: a description (and words to sing when there are any; without them the piece is instrumental)
// v357: MiniMax answered 2153 "This Music API is no longer available to new users" on the live site — its music is closed to this
// key. Marked for 12 h: music goes to the site's other music engine (the AI engine), and a job already sent is moved there once.
let musicShut357 = 0;
export const mmMusicShut357 = () => Date.now() - musicShut357 < 12 * 3600e3;
export const MM_SHUT357 = /\b2153\b|no longer available to new users|no longer available/i;
export const mmMusic183 = () => ({ name: "MiniMax Music", configured: configured("minimax"),
  async submit(p) {
    const c = mmCfg(), lyr = String(p.meta?.lyrics || "").trim();
    const d = await music357("/v1/music_generation", { model: c.musicModel, prompt: String(p.prompt || "").trim().slice(0, 2000) || "cinematic background music", ...(lyr ? { lyrics: lyr.slice(0, 3500) } : { is_instrumental: true }),
      output_format: "hex", audio_setting: { sample_rate: 44100, bitrate: 256000, format: "mp3" } }, 300000);
    const a = d.data && d.data.audio; if (!a) throw new Error("MiniMax made no music");
    return { done: true, url: await keep(a, ".mp3") };
  },
  async poll() { return { status: "done" }; } });

// ---- videos (v185): Hailuo on the owner's own MiniMax key — POST /v1/video_generation (a task) → GET
// /v1/query/video_generation (Queueing · Preparing · Processing · Success · Fail) → GET /v1/files/retrieve (the file's link), as
// in MiniMax's MCP server. MiniMax-Hailuo-2.3 by default: 768P makes 6 or 10 s (1080P only 6 s); the picture to start from goes
// as first_frame_image — a file of ours as its bytes (a data URL), so MiniMax never needs to reach this server. Without a picture
// Hailuo makes a wide (16:9) video, so a tall or square one starts from a first frame made with image-01 in that format.
async function get(path, ms = 30000) {
  const r = await fetch(base() + path, { headers: { Authorization: "Bearer " + cfg("minimax").apiKey }, signal: AbortSignal.timeout(ms) });
  const t = await r.text(); let d = {}; try { d = JSON.parse(t); } catch {}
  const v2 = d.error && typeof d.error === "object" ? d.error : null, v2code = v2 && +((String(v2.message || "").match(/\((\d{3,5})\)\s*$/) || [])[1] || 0);   // (v271: the v2 API's errors)
  const code = d.base_resp ? +d.base_resp.status_code || 0 : r.ok && !v2 ? 0 : v2code || r.status;
  if (!r.ok || code) throw mmErr(code || r.status, (d.base_resp && d.base_resp.status_msg) || (v2 && v2.message) || t.slice(0, 200));
  return d;
}
// v271: MiniMax H3 (Hailuo 3) by default — it makes the sound with the picture (Hailuo 2.x makes silent videos). The owner asked to
// move from 2.x to 3, so a Hailuo 2.x name saved in Admin is read as H3 too; H3 Highspeed / Lite / Max can be typed in Admin.
const VIDEO_DEFAULT = "MiniMax-H3";
const videoModel = () => { const c = cfg("minimax"), m = c.videoModel || (/hailuo|^[it]2v-|^minimax-h3/i.test(String(c.model || "")) ? c.model : VIDEO_DEFAULT);
  return /hailuo|^[it]2v-/i.test(String(m)) ? VIDEO_DEFAULT : m; };
export const isH3271 = (m) => /^minimax-h3/i.test(String(m || ""));
const H3_RATIOS = ["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"];
// H3 on the v2 address (platform.minimax.io → Create Video Generation Task): the words and the pictures go in one "content" list —
// a first frame (and a last one) or nothing; 4–15 s (Max 5–15); 768P (2K only on MiniMax-H3, when the owner sets 2K in Admin);
// text-only needs a real shape (not "adaptive"), a picture decides its own shape. The result: GET /v2/query/video_generation/{id}
// → task.status (queued · running · succeeded · failed · cancelled), task.content.url
// v274: or reference pictures (the person to keep — "reference image 1"…, up to 9) and a reference voice ("the voice follows reference
// audio 1"), never with a frame (MiniMax doesn't mix the two); the shape is then said, not taken from a picture
function h3Body(model, p, prompt) {
  const c = mmCfg(), first = p.inputs?.startImage || p.inputs?.vStart || "", last = p.inputs?.vEnd || "";
  const refs = first || last ? [] : refsOf130(p).slice(0, 9), voice = refs.length && typeof p.inputs?.vVoice274 === "string" ? p.inputs.vVoice274 : "";
  let text = prompt || "A cinematic shot.";
  if (refs.length) text = [tagWords130(text, refs, (i) => "reference image " + (i + 1)), "Keep every person exactly as they look in the reference " + (refs.length > 1 ? "images" : "image") + ": the same face, hair, age and build.", voice && "The voice timbre follows reference audio 1."].filter(Boolean).join("\n");
  const content = [{ type: "text", text: text.slice(0, 7000) }];
  if (first) content.push({ type: "image_url", image_url: { url: asData(first) }, role: "first_frame" });
  if (last) content.push({ type: "image_url", image_url: { url: asData(last) }, role: "last_frame" });
  for (const r of refs) content.push({ type: "image_url", image_url: { url: asData(r.url) }, role: "reference_image" });
  if (voice) content.push({ type: "audio_url", audio_url: { url: asData(voice, "audio") }, role: "reference_audio" });
  const lo = /max$/i.test(model) ? 5 : 4, duration = Math.max(lo, Math.min(15, Math.round(+p.dur || 5)));
  const resolution = /^minimax-h3$/i.test(model) && /^2k$/i.test(String(c.videoResolution || "")) ? "2K" : "768P";
  const shape = H3_RATIOS.includes(p.aspect) ? p.aspect : "16:9", frames = !!(first || last);
  return { model, content, resolution, duration, ratio: frames && !/lite$/i.test(model) ? "adaptive" : shape };
}
function asData(u, kind = "image") {   // a picture (or a voice) of ours → its bytes; a link elsewhere stays a link
  const f = typeof u === "string" && (/^\/media\//.test(u) ? path.join(MEDIA_DIR, path.basename(u.split("?")[0])) : localPath(u.split("?")[0]));
  if (f && fs.existsSync(f) && fs.statSync(f).size < 14e6) { const ext = path.extname(f).slice(1).toLowerCase(); return `data:${kind}/${kind === "audio" ? (ext === "wav" ? "wav" : "mp3") : ext === "jpg" ? "jpeg" : ext || "jpeg"};base64,` + fs.readFileSync(f).toString("base64"); }
  return abs(u);
}
export const mmVideo185 = (mo) => ({ name: "MiniMax Hailuo", configured: configured("minimax"),
  async submit(p) {
    const c = mmCfg(), model = mo || videoModel(), prompt = [words(p), p.camera && `Camera: ${p.camera}`].filter(Boolean).join("\n").slice(0, 2000);
    if (isH3271(model)) { const body = h3Body(model, p, prompt.slice(0, 7000)), d = await call("/v2/video_generation", body, 60000);
      if (!d.task_id) throw new Error("MiniMax gave no task for the video");
      return { remoteId: "h3:" + d.task_id, sent: { prompt: body.content[0].text, model, duration: body.duration, resolution: body.resolution, ratio: body.ratio, sound: "always", ...(body.content.length > 1 ? { pictures: body.content.filter((x) => x.type === "image_url").length } : {}), ...(body.content.some((x) => x.role === "reference_image") ? { refs: "reference_image" } : {}), ...(body.content.some((x) => x.type === "audio_url") ? { voice: "reference_audio" } : {}) } }; }
    let img = p.inputs?.startImage || p.inputs?.vStart || "";
    if (!img && p.aspect && p.aspect !== "16:9") { const d = await call("/v1/image_generation", { model: c.imageModel, prompt: prompt.slice(0, 1500), aspect_ratio: RATIOS.includes(p.aspect) ? p.aspect : "9:16", n: 1, response_format: "url", prompt_optimizer: true });
      img = (d.data && (d.data.image_urls || [])[0]) || ""; }
    // (v187: the resolution the customer chose — 1080P when the length allows it, 6 s; else the setting in Admin)
    const duration = +p.dur > 7 ? 10 : 6, want = String(p.meta?.res || c.videoResolution || ""), resolution = duration === 10 || !/^(1080p|2k|4k)$/i.test(want) ? "768P" : "1080P";
    const d = await call("/v1/video_generation", { model, prompt, duration, resolution, prompt_optimizer: true, ...(img ? { first_frame_image: asData(img) } : {}) }, 60000);
    if (!d.task_id) throw new Error("MiniMax gave no task for the video");
    return { remoteId: String(d.task_id), sent: { prompt, model, duration, resolution, ...(img ? { pictures: 1 } : {}) } };
  },
  async poll(id) {
    if (String(id).startsWith("h3:")) { const d = await get("/v2/query/video_generation/" + encodeURIComponent(String(id).slice(3))), t = d.task || {}, s = String(t.status || "").toLowerCase();
      if (s === "succeeded") { const u = t.content && t.content.url; return u ? { status: "done", url: u } : { status: "failed", error: "MiniMax finished but gave no video" }; }
      if (s === "failed" || s === "cancelled") { const why = (t.error && (t.error.message || t.error.code)) || s;
        return { status: "failed", error: "MiniMax couldn't make this video: " + String(why).slice(0, 200) }; }
      return { status: s === "queued" ? "queued" : "rendering" }; }
    const d = await get("/v1/query/video_generation?task_id=" + encodeURIComponent(id)), s = String(d.status || "").toLowerCase();
    if (s === "success") { if (!d.file_id) return { status: "failed", error: "MiniMax finished but gave no video file" };
      const f = await get("/v1/files/retrieve?file_id=" + encodeURIComponent(d.file_id)), u = f.file && f.file.download_url;
      return u ? { status: "done", url: u } : { status: "failed", error: "MiniMax gave no link to the video" }; }
    if (s === "fail" || s === "failed") { const why = d.error_message || (d.base_resp && d.base_resp.status_msg) || "";
      return { status: "failed", error: "MiniMax couldn't make this video" + (why ? ": " + String(why).slice(0, 200) : "") }; }
    return { status: s === "queueing" || s === "preparing" ? "queued" : "rendering" };
  } });

export const MM_KEYS183 = { "mm183-voice": mmSpeech183, "mm183-image": mmImage183, "mm183-music": mmMusic183, "mm183-video": () => mmVideo185() };
// v185: what MiniMax can make in place of the site's AI engine when that engine refused a job for its own balance (or our key):
// a video made from words or a picture (not a swap, Motion Control, lip-sync or a job that reads a video), a picture — each while
// its switch is on. The customer pays what was asked; the card names MiniMax as the engine that made it.
const VIDEO_FILE = /\.(mp4|mov|webm|mkv|m4v)(\?|$)/i;
export function mmBackup185(cap, body) {
  body = body || {}; const inp = body.inputs || {}, kind = String(body.kind || "");
  if (cap === "video" && mmOn183("video") && !/^mc(26|30|swap)$/.test(String(body.model || "")) && !["lipsync", "avatar", "swap"].includes(kind) && !body.meta?.swap93
      && !Object.values(inp).some((v) => VIDEO_FILE.test(String(v || "")))) return { key: "mm183-video", a: mmVideo185() };
  if (cap === "image" && mmOn183("image") && !["edit", "upscale", "bgremove"].includes(kind)) return { key: "mm183-image", a: mmImage183() };
  return null;
}
// v239: why MiniMax didn't take a job over when the AI engine refused it for its balance — said to the owner and admins only (the
// card's staff line): no MiniMax key, the switch off, or a job MiniMax can't make (it makes videos from words or a picture; a swap,
// Motion Control, lip-sync, Replace things or anything that starts from a video needs the AI engine's balance)
export function mmWhyNot239(cap, body) {
  body = body || {}; const inp = body.inputs || {}, kind = String(body.kind || ""), m = body.meta || {};
  if (!configured("minimax")) return "no MiniMax key — add it in Admin → AI providers → MiniMax";
  const cant = m.replace136 ? "Replace things re-makes seconds of your own video" : /^mc(26|30|swap)$/.test(String(body.model || "")) || m.swap93 || kind === "swap" ? "a Character Swap / Motion Control works from a video"
    : ["lipsync", "avatar"].includes(kind) ? "lip-sync works from a video" : m.edit135 || m.edit375 || m.extend132 ? "editing or extending a video works from that video"
    : Object.values(inp).some((v) => VIDEO_FILE.test(String(v || ""))) ? "the job starts from a video" : cap === "image" && editsPicture(body) ? "it changes a picture you gave (an edit)" : "";
  if (cant) return `MiniMax can't make this one: ${cant} — it needs the AI engine's balance`;
  if (cap === "video" && !mmOn183("video")) return "MiniMax's video switch is off (Admin → AI providers → MiniMax)";
  if (cap === "image" && !mmOn183("image")) return "MiniMax's picture switch is off (Admin → AI providers → MiniMax)";
  if (!["video", "image"].includes(cap)) return "MiniMax doesn't make this kind of job as a backup";
  return "";
}
// v237: "Everything on MiniMax" — the owner's switch in Admin (or MINIMAX_ALL=1 on the server): every job MiniMax can make goes to
// the owner's MiniMax balance, whatever model was picked — videos from words or a picture, pictures, voices, music, and the site's
// text AI (MiniMax-M3 over MiniMax's Anthropic-compatible API). What MiniMax can't make (a Character Swap, Motion Control, lip-sync,
// a job that reads a video, picture edits, upscaling, 3D…) stays with its own engine. Customers pay the same credits.
export const mmAll237 = () => configured("minimax") && (mmState183().all === true || mmOnly240() || /^(1|true|on|yes)$/i.test(String(process.env.MINIMAX_ALL || "")));
const editsPicture = (body) => !!(body.inputs && (body.inputs.iRef || body.inputs.edit || body.inputs.mask)) || ["edit", "upscale", "bgremove", "inpaint", "outpaint"].includes(String(body.kind || ""));
const mmVideoFits = (body) => { const inp = body.inputs || {}; return !/^mc(26|30|swap)$/.test(String(body.model || "")) && !["lipsync", "avatar", "swap"].includes(String(body.kind || "")) && !body.meta?.swap93
  && !Object.values(inp).some((v) => VIDEO_FILE.test(String(v || ""))); };
export const MM_TEXT237 = "MiniMax-M3";
/** the site's text AI on MiniMax (Anthropic-compatible): its address, the key and the model */
export const mmText237 = () => mmAll237() ? { base: base() + "/anthropic", key: cfg("minimax").apiKey, model: cfg("minimax").textModel || MM_TEXT237, provider: "minimax" } : null;
/** (v326) MiniMax's text AI whenever its key is saved — the last text AI to try when the others fail (not only "everything on MiniMax") */
export const mmTextAny326 = () => configured("minimax") ? { base: base() + "/anthropic", key: cfg("minimax").apiKey, model: cfg("minimax").textModel || MM_TEXT237, provider: "minimax" } : null;
// which MiniMax engine takes a job (null = not MiniMax): the voice and music switches, and MiniMax Image picked by hand
export function mmRoute183(cap, body) {
  body = body || {};
  // (v272: "Everything on MiniMax" takes the jobs with no model of their own — a model the customer picked is made on that model)
  const own272 = !body.model || body.model === "auto";
  if (mmAll237()) {
    if (cap === "video" && own272 && ["video", "chapter", ""].includes(String(body.kind || "")) && mmVideoFits(body)) return { key: "mm183-video", a: mmVideo185() };
    if (cap === "image" && own272 && !editsPicture(body)) return { key: "mm183-image", a: mmImage183() };
    if (cap === "tts" && body.kind === "voice" && body.meta?.engine !== "elevenlabs") return { key: "mm183-voice", a: mmSpeech183() };
    if (cap === "music" && body.kind === "music" && !mmMusicShut357()) return { key: "mm183-music", a: mmMusic183() };
  }
  if (cap === "image" && body.model === "mmimage") return { key: "mm183-image", a: mmOn183("image") ? mmImage183() : { ...mmImage183(), configured: false } };   // (switched off → "not available", nothing charged)
  if (cap === "video" && body.model === "hailuo" && mmBackup185(cap, body)) return { key: "mm183-video", a: mmVideo185() };   // v185: MiniMax picked → MiniMax's own engine (H3)
  if (cap === "tts" && body.kind === "voice" && body.meta?.engine !== "elevenlabs" && mmOn183("voice")) return { key: "mm183-voice", a: mmSpeech183() };
  if (cap === "music" && body.kind === "music" && mmOn183("music") && !mmMusicShut357()) return { key: "mm183-music", a: mmMusic183() };
  return null;
}

// Admin's check: the key against MiniMax's voice list (free); the voices are kept to pick from
export async function mmCheck183() {
  const t0 = Date.now();
  try {
    const d = await call("/v1/get_voice", { voice_type: "system" }, 15000);
    const voices = (d.system_voice || []).map((v) => ({ id: String(v.voice_id || ""), name: String(v.voice_name || "").slice(0, 60) })).filter((v) => v.id).slice(0, 600);
    const st = mmState183(); st.voices = voices; st.checked = Date.now(); save();
    return { state: "online", status: 200, latency: Date.now() - t0, note: `OK · ${voices.length} voices`, voices: voices.length };
  } catch (e) {
    const c = e.mmCode, type = c === 1004 || c === 2049 ? "auth" : c === 1008 ? "quota" : c === 1002 || c === 1039 ? "rate" : e.name === "TimeoutError" || e.name === "AbortError" ? "network" : "provider";
    return { state: type === "auth" || type === "quota" || type === "network" ? "down" : "degraded", type, status: c || 0, latency: Date.now() - t0, note: type === "auth" ? "Key rejected or expired" : type === "quota" ? "Balance used up — top up MiniMax" : e.message.slice(0, 160) };
  }
}

// ---- v327: speech that breathes, and the customer's own voice (voice cloning on the same MiniMax key)
// MiniMax reads <#0.35#> as a pause of that many seconds and, on speech-2.8, sounds such as (laughs) (sighs) (breath) as the sound
// itself; the text written for the ear (lib/voice.js) uses "…" for a thinking pause and [laughs]-style tags.
const MM_TAGS327 = { laughs: "laughs", laugh: "laughs", chuckles: "chuckle", chuckle: "chuckle", sighs: "sighs", sigh: "sighs", breath: "breath", breathes: "breath", inhales: "inhale", exhales: "exhale", gasps: "gasps", coughs: "coughs", hmm: "emm", whispers: "" };
export function mmText327(t, model) {
  const tags = /speech-2\.[89]/i.test(String(model || ""));
  return String(t || "").replace(/\[([a-z][a-z ]{1,24})\]\s*/gi, (_, w) => { const k = MM_TAGS327[String(w).toLowerCase().trim()]; return tags && k ? `(${k}) ` : ""; })
    .replace(/\s*(…|\.\.\.)\s*/g, " <#0.35#> ").replace(/\s{2,}/g, " ").trim();
}
async function upload327(file, purpose = "voice_clone") {
  const fd = new FormData(); fd.append("purpose", purpose); fd.append("file", new Blob([fs.readFileSync(file)], { type: "audio/mpeg" }), "voice.mp3");
  const r = await fetch(base() + "/v1/files/upload", { method: "POST", headers: { Authorization: "Bearer " + cfg("minimax").apiKey }, body: fd, signal: AbortSignal.timeout(120000) });
  const t = await r.text(); let d = {}; try { d = JSON.parse(t); } catch {}
  const code = d.base_resp ? +d.base_resp.status_code || 0 : r.ok ? 0 : r.status; if (!r.ok || code) throw mmErr(code || r.status, (d.base_resp && d.base_resp.status_msg) || t.slice(0, 200));
  const id = d.file && (d.file.file_id || d.file.id); if (!id) throw new Error("MiniMax kept no file"); return id;
}
// a sample (mp3, 10 s – 5 min, one speaker) → a voice id on this MiniMax account that t2a_v2 speaks with
// (v373) o.clean: a recording already checked (quiet room) isn't put through noise reduction, which dulls ق ض ظ s f; o.prompt = {file (<8 s),
// text}: one line and its exact words, which MiniMax uses to follow the speaker's own way of saying things; o.lang: the language it was read in
export async function mmClone327(file, voiceId, o = {}) {
  const fileId = await upload327(file); let prompt = null;
  if (o.prompt) try { prompt = { prompt_audio: await upload327(o.prompt.file, "prompt_audio"), prompt_text: String(o.prompt.text).slice(0, 400) }; } catch (e) { console.warn("voice clone prompt:", e.message); }
  const b = { file_id: fileId, voice_id: voiceId, need_noise_reduction: !o.clean, need_volume_normalization: !o.clean, ...(LANGS[o.lang] ? { language_boost: LANGS[o.lang] } : {}) };
  try { await call("/v1/voice_clone", { ...b, ...(prompt ? { clone_prompt: prompt } : {}) }, 180000); } catch (e) { if (!prompt) throw e; console.warn("voice clone with its line:", e.message); await call("/v1/voice_clone", b, 180000); }
  return voiceId;
}
export async function mmDropVoice327(id) { try { await call("/v1/delete_voice", { voice_type: "voice_cloning", voice_id: id }, 20000); } catch {} }

// v328: a voice designed from a description (MiniMax Voice Design, POST /v1/voice_design {prompt, preview_text} → voice_id +
// trial_audio as hex; platform.minimax.io/docs/api-reference/voice-design-design). Used for voices that sound like a native
// speaker of a dialect (a Riyadh man speaking Najdi…), which the general library voices don't. The preview costs about $30 per
// 1M characters on the owner's MiniMax balance; the voice id is then spoken with t2a_v2 like any other.
export async function mmDesign328(prompt, preview) {
  const d = await call("/v1/voice_design", { prompt: String(prompt).slice(0, 1000), preview_text: String(preview).slice(0, 500) }, 120000);
  if (!d.voice_id) throw new Error("MiniMax designed no voice");
  return { id: String(d.voice_id), sample: d.trial_audio ? await keep(d.trial_audio, ".mp3") : null };
}

// v379: MiniMax watches a whole video (MiniMax-M3, POST /v1/chat/completions, a video part at a few frames a second — it sees, it doesn't
// hear) and hears who says what (asr-1.0, POST /v1/speech_to_text: sentences with their times and speakers, up to 500 s and 20 languages).
// Both on the owner's own key; both off with Admin → MiniMax → Watch & hear.
export const mmWatchOn379 = () => mmOn183("watch");
export const HEAR_LANGS379 = new Set("zh yue en ja ko th vi id ms fil ar tr fr de es it pt pl ru uk".split(" "));
export async function mmWatch379(file, prompt, o = {}) {
  const b64 = fs.readFileSync(file).toString("base64"); if (b64.length > 48e6) throw new Error("The copy for watching is too big");
  const body = { model: cfg("minimax").watchModel || "MiniMax-M3", messages: [{ role: "user", content: [{ type: "video_url", video_url: { url: "data:video/mp4;base64," + b64, detail: o.detail || "default", fps: o.fps || 1 } }, { type: "text", text: prompt }] }],
    max_completion_tokens: o.maxTokens || 8000, thinking: { type: "disabled" } };
  const d = await call("/v1/chat/completions", body, o.timeoutMs || 240000), c = d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content;
  const t = String(Array.isArray(c) ? c.map((x) => x.text || "").join("") : c || "").replace(/<think>[\s\S]*?<\/think>/g, ""), a = t.indexOf("{"), z = t.lastIndexOf("}");
  if (a < 0 || z < a) throw new Error("MiniMax gave no answer about the video"); return JSON.parse(t.slice(a, z + 1));
}
export async function mmHear379(mp3, lang) {
  const fd = new FormData(); fd.append("model", "asr-1.0"); fd.append("response_format", "verbose_json"); fd.append("timestamp_level", "sentence"); fd.append("file", new Blob([fs.readFileSync(mp3)], { type: "audio/mpeg" }), "audio.mp3");
  const r = await fetch(base() + "/v1/speech_to_text", { method: "POST", headers: { Authorization: "Bearer " + cfg("minimax").apiKey, ...(lang ? { language: lang } : {}) }, body: fd, signal: AbortSignal.timeout(240000) });
  const t = await r.text(); let d = {}; try { d = JSON.parse(t); } catch {}
  const code = d.base_resp ? +d.base_resp.status_code || 0 : r.ok ? 0 : r.status; if (!r.ok || code) throw mmErr(r.status === 402 ? 1008 : r.status === 401 ? 1004 : r.status === 429 ? 1002 : code || r.status, (d.error && d.error.message) || (d.base_resp && d.base_resp.status_msg) || t.slice(0, 200));
  return (d.segments || []).map((x) => ({ s: +x.start || 0, e: +x.end || 0, text: String(x.text || "").trim(), who: String(x.speaker || "S1") })).filter((x) => x.text && x.e > x.s);
}
