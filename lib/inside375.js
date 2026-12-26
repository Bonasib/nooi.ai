// v375: "What's inside" (nooi Studio) — tap a clip on the timeline and see everything in it: the people, animals, vehicles, things,
// places and writing of a video or a picture, and the voices, music and sounds of a video or a sound file; then change any of them.
// Built on Replace things (v136): this file gives it the clip's own seconds instead of the whole file, sound files, the words said
// as lines of their own, and a second engine for videos that show real people.
import fs from "fs";
import path from "path";
import { MEDIA_DIR, publicUrl } from "./media.js";
import { FF, FP, run132, fileOf132 } from "./long132.js";
import { scan136, soundMap136 } from "./scan136.js";
import { transcribeFile, sttReady, sttFree } from "./localize.js";
import { llmConfigured } from "../providers/anthropic.js";
import { watches379, watched379 } from "./watch379.js";
import { nvOn } from "../providers/nvidia.js";

export const PART_MAX375 = 120, SOUND_MAX375 = 600, HEAR_MAX375 = 180;   // seconds: a clip that can be changed, a sound file, what is heard by itself
export const AUDIO_EXT375 = /\.(mp3|wav|m4a|aac|ogg|oga|opus|flac|weba)$/i;
const r2 = (x) => Math.round(x * 100) / 100, bad = (en, ar, code = 400) => Object.assign(new Error(en), { code, errorAr: ar });

export async function probe375(file) {
  const j = JSON.parse(await run132(FP(), ["-v", "error", "-show_entries", "stream=codec_type,width,height,r_frame_rate,disposition:format=duration", "-of", "json", file], 30000));
  const v = (j.streams || []).find((s) => s.codec_type === "video" && !(s.disposition && s.disposition.attached_pic)), [a, b] = String((v && v.r_frame_rate) || "24/1").split("/").map(Number);
  return { w: v ? +v.width : 0, h: v ? +v.height : 0, fps: b ? a / b : 24, audio: (j.streams || []).some((s) => s.codec_type === "audio"), dur: +(j.format && j.format.duration) || 0 };
}
// the customer's media, cut to the seconds the clip shows (the cut is made once and kept a few days). own: jobs.js ownMedia136
export async function media375(o, part) {
  if (o.image) return { ...o, info: null, dur: 0 };
  let file = await fileOf132(o.url), info = await probe375(file).catch(() => null);
  if (!info || !info.dur) throw bad("This file can't be read.", "تعذّرت قراءة هذا الملف.");
  const audio = !info.w, max = audio ? SOUND_MAX375 : PART_MAX375;
  let a = 0, b = info.dur;
  if (Array.isArray(part) && part.length === 2) { a = Math.max(0, Math.min(info.dur, +part[0] || 0)); b = Math.max(0, Math.min(info.dur, +part[1] || info.dur)); if (b - a < 0.2) { a = 0; b = info.dur; } }
  if (b - a > max + 0.5) throw bad(`Up to ${max / 60} minutes of a clip at once — split the clip first.`, `حتى ${max / 60} دقائق من المقطع في المرة الواحدة — قسّم المقطع أولاً.`);
  let url = o.url;
  if (a > 0.04 || info.dur - b > 0.04) {
    const ms = (x) => Math.round(x * 1000), name = `${path.basename(file).replace(/\.[^.]+$/, "").slice(0, 60)}-p375-${ms(a)}-${ms(b)}${audio ? ".m4a" : ".mp4"}`, out = path.join(MEDIA_DIR, name);
    if (!fs.existsSync(out) || !fs.statSync(out).size) { const tmp = out.replace(/(\.\w+)$/, ".tmp$1");
      await run132(FF(), ["-y", "-v", "error", "-ss", a.toFixed(3), "-i", file, "-t", (b - a).toFixed(3), ...(audio ? ["-vn"] : ["-map", "0:v:0", "-map", "0:a:0?", "-vf", "scale='trunc(min(1,1920/max(iw,ih))*iw/2)*2':'trunc(min(1,1920/max(iw,ih))*ih/2)*2',format=yuv420p", "-c:v", "libx264", "-preset", "veryfast", "-crf", "16"]),
        "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", tmp], 240000);
      fs.renameSync(tmp, out); }
    file = out; url = publicUrl(name); info = await probe375(file);
  }
  return { ...o, url, file, info, audio, dur: info.dur, part: [r2(a), r2(b)] };
}
// what is in it, made once per file and language: the things seen (scan136, deep) and the sounds, with the words said as lines of
// their own when speech-to-text runs on our own server (free); a paid one only when asked (hear)
const LOOK = new Map(), cacheOf = (file, lang) => path.join(MEDIA_DIR, `${path.basename(file).replace(/\.[^.]+$/, "")}.in375.${lang}.json`);
const canLook = () => llmConfigured() || nvOn("vision");
export async function inside375(m, { lang = "en", prompt = "", hear = false, again = false } = {}) {
  const L = lang === "ar" ? "ar" : /^[a-z]{2}$/.test(lang) ? lang : "en", file = m.file || (await fileOf132(m.url)), cache = cacheOf(file, L), key = cache + (hear ? "h" : "");
  if (LOOK.has(key)) return LOOK.get(key);
  const job = (async () => {
    let c = null; try { c = JSON.parse(fs.readFileSync(cache, "utf8")); } catch { /* the first look */ }
    // (v379) at the same time the clip is watched from beginning to end: what happens and when, not only what is in a few of its frames
    const seeing = !m.image && !m.audio && !(c && c.story) && watches379() && m.dur >= 2 ? watched379(file, L === "ar" ? "ar" : "en").catch((e) => { console.warn("inside375 watch:", String(e.message || e).slice(0, 160)); return null; }) : null;
    if (!c || (again && c.failed && canLook())) { const old = c;
      if (m.audio) c = { kind: "audio", dur: r2(m.dur), items: [], sounds: await soundMap136(file, m.dur), scene: "", people: "none", by: "ears" };
      else { const s = await scan136(file, { lang: L, prompt, isImage: !!m.image, deep: true }); const { err, ...rest } = s; c = { ...rest, ...(err ? { failed: true, why: err } : !m.image && s.by === "basic" ? { failed: true } : m.image && s.by === "basic" ? { failed: true } : {}) }; }
      if (old && old.heard) c = { ...c, sounds: old.sounds, heard: true }; }
    if (!m.image && !c.heard && sttReady() && (hear || (sttFree() && m.dur <= HEAR_MAX375)) && (m.audio || m.info.audio)) {
      try { const r = await transcribeFile(file, "auto"); c = { ...c, sounds: lines375(c.sounds || [], r.lines || [], m.dur), heard: true }; }
      catch (e) { console.warn("inside375 hear:", String(e.message || e).slice(0, 160)); if (hear) throw e; } }
    const w = await seeing; if (w) { c.story = w.summary; c.moments = w.scenes; }
    fs.writeFileSync(cache, JSON.stringify(c)); return c;
  })();
  LOOK.set(key, job); try { return await job; } finally { LOOK.delete(key); }
}
// the words said, each line a thing of its own; a stretch that sounded like a voice where nothing was said is the sound of the place
export function lines375(sounds, lines, dur) {
  const L = lines.map((l) => ({ s: Math.max(0, +l.s || 0), e: Math.min(dur, Math.max(+l.e || 0, (+l.s || 0) + 0.3)), text: String(l.text || "").trim(), spk: +l.spk || 0 })).filter((l) => l.text && l.e > l.s).slice(0, 80);
  const many = new Set(L.map((l) => l.spk)).size > 1, near = (s, l) => l.e > s.from - 0.2 && l.s < s.to + 0.2, out = [];
  for (const s of sounds) if (s.kind !== "speech") out.push(s); else if (!L.some((l) => near(s, l))) out.push({ ...s, kind: "ambience" });
  L.forEach((l, i) => { const s = sounds.find((x) => near(x, l)); out.push({ id: "w" + (i + 1), kind: "speech", from: r2(l.s), to: r2(l.e), db: s ? s.db : null, name: null, text: l.text, ...(many ? { who: l.spk + 1 } : {}) }); });
  return out.sort((a, b) => a.from - b.from);
}
// ---- the engines that change a video. Seedance 2.0 (v135) is the closest to the original, and refuses videos that show real people;
// WAN 2.7 Edit takes them (one picture beside the video), HappyHorse Edit when there are more pictures (up to five).
export function engine375(eng, pics, partsOf) {
  if (eng !== "real") return { model: "seedance20", cost: "mcswap", max: 14, meta: { edit135: 1 } };
  const wan = partsOf(9), n = pics + (wan > 1 ? 1 : 0);
  return n <= 1 ? { model: "vedit375", cost: "vedit375", max: 9, meta: { edit375: 1 } } : { model: "vedit375h", cost: "vedit375h", max: 14, meta: { edit375: 1 } };
}
export const PERSON375 = /real[- ]?(person|people|human|face)|privacy|portrait|likeness|human face|contains? (a )?(face|person)/i;   // the engine's words when it refuses one
export const REFUSED375 = ["This engine doesn't take videos that show real people. Choose “Real people” and make it again. Nothing was charged.", "هذا المحرك لا يقبل الفيديو الذي يظهر فيه أشخاص حقيقيون. اختر «أشخاص حقيقيون» ثم أعد المحاولة. لم يُخصم شيء."];
// the cut pieces are only needed while a clip is being changed: gone after three days (their results are files of their own)
export function sweep375(days = 3) {
  let n = 0; try { for (const f of fs.readdirSync(MEDIA_DIR)) { if (!/-p375-\d+-\d+\.|\.in375\.|\.w379\.|-p375-\d+-\d+$/.test(f) && !/-p375-/.test(f)) continue; const p = path.join(MEDIA_DIR, f); try { if (Date.now() - fs.statSync(p).mtimeMs > days * 864e5) { fs.unlinkSync(p); n++; } } catch { /* gone */ } } } catch { /* no folder yet */ }
  return n;
}
if (process.env.NOOI_STAGE !== "1") { setInterval(() => sweep375(), 6 * 3600e3).unref(); setTimeout(() => sweep375(), 120e3).unref(); }
