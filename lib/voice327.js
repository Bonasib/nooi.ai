// v327: the customer's own voice, and lips that follow a voice-over — for nooi Studio (and anything else that calls these routes).
//
// Why the lips didn't follow before: an AI voice-over is a new sound laid over a video whose person says other words; nothing
// changed the mouth. Lip sync is its own AI step: the part of the video under the voice + the voice → the same shot with the
// mouth redrawn to the new words (the site's lip-sync engine). The editor puts the result over the original for exactly that time.
//
// Cloning: a 10 s – 5 min recording of ONE person (with their consent) → a voice the natural-voice tool speaks with. Made on
// MiniMax when MiniMax speaks the site's voices (the owner's own key), else on ElevenLabs; kept on the account (u.voices327),
// each plan keeps its number of clones (lib/plans.js), the price is the fixed "voiceclone" price, the team pays nothing.
import fs from "fs"; import path from "path";
import { user, save, uid } from "./store.js";
import { isStaff } from "./admin.js";
import { charge, credit, priceOf } from "./billing.js";
import { cfg } from "./settings.js";
import { MEDIA_DIR } from "./media.js";
import { LIMITS, planOf } from "./plans.js";
import { ownFile } from "./edit145.js";
import { noteUpload } from "./account125.js";
import { createJob, publicJob } from "./jobs.js";
import { run, mediaDur, tmpFile, ffmpeg, speak, cloneVoice, dropVoice } from "./voice.js";
import { mmOn183, mmClone327, mmDropVoice327 } from "../providers/minimax183.js";

const err = (code, m, ar) => Object.assign(new Error(m), { code, ...(ar ? { errorAr: ar } : {}) });
// which engine a new clone is made on (the one that will speak it)
export const cloneEngine327 = () => (mmOn183("voice") ? "minimax" : cfg("elevenlabs").apiKey ? "elevenlabs" : null);
const listOf = (U) => (U.voices327 = Array.isArray(U.voices327) ? U.voices327 : []);
const pub = (c) => ({ id: c.id, name: c.name, engine: c.engine, at: c.at, gender: c.gender || null, langs: c.langs || [], grade: c.grade || null });
// a cloned voice id from the page ("cv_…") → the voice object speak() takes, or null
export function clonedVoice327(uidv, id) {
  if (!/^cv_[a-z0-9]{6,24}$/i.test(String(id || ""))) return null;
  const c = listOf(user(uidv)).find((x) => x.id === id); if (!c) return null;
  return c.engine === "minimax" ? { id: c.vid, name: c.name, gender: c.gender, mm: true, cloned: true } : { id: c.vid, name: c.name, gender: c.gender, elClone: true, cloned: true };
}
const keep = (file, ext, uidv) => { const name = uid() + ext; fs.copyFileSync(file, path.join(MEDIA_DIR, name)); noteUpload(uidv, name); return "/media/" + name; };
const num = (v, lo, hi, d) => { const n = +v; return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };

export function registerVoice327(app, requireUser) {
  app.get("/v1/voice/clones327", requireUser, (req, res) => {
    const U = user(req.user.uid), L = LIMITS[planOf(U)], staff = isStaff(req.user), list = listOf(U);
    res.json({ clones: list.map(pub), engine: cloneEngine327(), max: staff ? 99 : L.clones, left: staff ? 99 : Math.max(0, L.clones - list.length), price: staff ? 0 : priceOf("voiceclone", { kind: "voiceclone" }), staff });
  });
  // { url: "/media/…" (the customer's own upload: a voice or a video with one person speaking), name, gender, consent: true }
  app.post("/v1/voice/clones327", requireUser, async (req, res) => {
    const b = req.body || {}, U = user(req.user.uid), staff = isStaff(req.user), list = listOf(U), tmp = [];
    let cost = 0;
    try {
      if (b.consent !== true) throw err(400, "Confirm that this is your voice, or that the speaker agreed to have it cloned.", "أكّد أن هذا صوتك أو أن صاحبه وافق على نسخه.");
      const engine = cloneEngine327(); if (!engine) throw err(501, "Voice cloning isn't connected on this site yet.", "نسخ الصوت غير متاح في الموقع حالياً.");
      const L = LIMITS[planOf(U)]; if (!staff && list.length >= L.clones) throw err(402, L.clones ? `Your plan keeps ${L.clones} cloned voice(s) — delete one or upgrade your plan` : "Cloning a voice is part of the paid plans — upgrade your plan", L.clones ? `خطتك تحفظ ${L.clones} من الأصوات المنسوخة — احذف صوتاً أو رقِّ خطتك` : "نسخ الصوت متاح في الخطط المدفوعة — رقِّ خطتك");
      const src = ownFile(U, b.url); if (!src) throw err(404, "Upload the recording first.", "ارفع التسجيل أولاً.");
      const mp3 = tmpFile(".mp3"); tmp.push(mp3);
      try { await run(ffmpeg(), ["-v", "error", "-y", "-i", src, "-vn", "-t", "300", "-ac", "1", "-ar", "44100", "-af", b.clean === true ? "highpass=f=55" : "highpass=f=60,loudnorm=I=-18:TP=-1.5", "-c:a", "libmp3lame", "-b:a", "160k", mp3]); }
      catch { throw err(400, "This file has no voice in it.", "هذا الملف لا يحتوي على صوت."); }
      const d = await mediaDur(mp3); if (d < 9.5) throw err(400, "The recording needs at least 10 seconds of one person speaking.", "التسجيل يحتاج ١٠ ثوانٍ على الأقل من كلام شخص واحد.");
      cost = staff ? 0 : priceOf("voiceclone", { kind: "voiceclone" }) || 0;
      if (cost) charge(req.user.uid, cost, "Voice clone · " + String(b.name || "").slice(0, 30));
      const name = String(b.name || "My voice").replace(/[<>]/g, "").trim().slice(0, 40) || "My voice", gender = ["female", "male"].includes(b.gender) ? b.gender : null;
      let vid;
      // (v373: from the cloning studio — the languages read, the recording's own grade, and one line with its exact words)
      const langs = (Array.isArray(b.langs) ? b.langs : []).map(String).filter((x) => /^[a-z]{2,3}(-[a-z]{2,8})?$/.test(x)).slice(0, 8); let prompt = null;
      const pl = b.line; if (pl && +pl.to - +pl.from > 1.5 && +pl.to - +pl.from < 7.9 && String(pl.text || "").trim()) { const pf = tmpFile(".mp3"); tmp.push(pf); await run(ffmpeg(), ["-v", "error", "-y", "-ss", String(+pl.from), "-t", String(+pl.to - +pl.from), "-i", mp3, "-c:a", "libmp3lame", "-b:a", "160k", pf]); prompt = { file: pf, text: String(pl.text).trim() }; }
      if (engine === "minimax") vid = await mmClone327(mp3, "nooi" + uid().replace(/[^a-z0-9]/gi, "").slice(0, 14) + Date.now().toString(36), { clean: b.clean === true, lang: (langs[0] || "").split("-")[0], prompt });
      else vid = await cloneVoice("nooi · " + name, mp3, b.clean === true);
      const c = { id: "cv_" + uid().replace(/[^a-z0-9]/gi, "").slice(0, 14).toLowerCase(), name, gender, engine, vid, at: Date.now(), ...(langs.length ? { langs } : {}), ...(+b.grade > 0 ? { grade: Math.min(100, Math.round(+b.grade)) } : {}), sample: keep(mp3, ".mp3", req.user.uid) };
      list.unshift(c); save();
      res.json({ clone: pub(c), cost });
    } catch (e) {
      if (cost) credit(req.user.uid, cost, "Refund · voice clone failed");
      res.status(e.code && e.code < 600 ? e.code : 502).json({ error: e.message, ...(e.errorAr ? { errorAr: e.errorAr } : {}) });
    } finally { for (const f of tmp) fs.unlink(f, () => {}); }
  });
  app.delete("/v1/voice/clones327/:id", requireUser, async (req, res) => {
    const U = user(req.user.uid), list = listOf(U), i = list.findIndex((x) => x.id === req.params.id); if (i < 0) return res.status(404).json({ error: "Not found" });
    const [c] = list.splice(i, 1); save();
    if (c.engine === "minimax") await mmDropVoice327(c.vid); else await dropVoice(c.vid);
    res.json({ ok: true });
  });
  // hear a cloned voice say a short line (made once per voice and language, free)
  app.post("/v1/voice/clones327/:id/sample", requireUser, async (req, res) => {
    const U = user(req.user.uid), c = listOf(U).find((x) => x.id === req.params.id); if (!c) return res.status(404).json({ error: "Not found" });
    const ar = req.body?.lang === "ar", key = "s327" + (ar ? "ar" : "en");
    if (c[key] && fs.existsSync(path.join(MEDIA_DIR, path.basename(c[key])))) return res.json({ url: c[key] });
    try { const sp = await speak(ar ? `هلا، هذا صوت ${c.name}. وش رايك؟ يطلع طبيعي؟` : `Hi, this is ${c.name}'s voice. How does it sound?`, { lang: ar ? "ar" : "en", dialect: ar ? "najdi" : undefined, voice: clonedVoice327(req.user.uid, c.id), emotion: "warm" });
      c[key] = keep(sp.file, ".mp3", req.user.uid); if (sp.temp) fs.unlink(sp.file, () => {}); save(); res.json({ url: c[key] }); }
    catch (e) { res.status(e.code && e.code < 600 ? e.code : 502).json({ error: e.message }); }
  });

  // lips that follow a voice: { video, from, to } (the customer's own video and the seconds under the voice) + { audio, aFrom, aTo }
  // → both parts cut here (CPU), then one lip-sync job; the editor puts its result over the original for that time.
  app.post("/v1/lips327", requireUser, async (req, res) => {
    const b = req.body || {}, U = user(req.user.uid), tmp = [];
    try {
      const v = ownFile(U, b.video), a = ownFile(U, b.audio);
      if (!v) throw err(404, "The video isn't on the server yet — save the project to your account and try again.", "الفيديو غير موجود على الخادم — احفظ المشروع في حسابك وحاول مرة أخرى.");
      if (!a) throw err(404, "The voice-over isn't on the server yet.", "التعليق الصوتي غير موجود على الخادم.");
      const from = num(b.from, 0, 36000, 0), to = num(b.to, from + 0.5, from + 60, from + 5), aFrom = num(b.aFrom, 0, 36000, 0), aTo = num(b.aTo, aFrom + 0.5, aFrom + 60, aFrom + (to - from));
      const len = Math.min(to - from, aTo - aFrom); if (len < 1) throw err(400, "The voice under the video is shorter than a second.", "الصوت فوق الفيديو أقصر من ثانية.");
      const vo = tmpFile(".mp4"), ao = tmpFile(".mp3"); tmp.push(vo, ao);
      await run(ffmpeg(), ["-v", "error", "-y", "-ss", String(from), "-t", String(len), "-i", v, "-map", "0:v:0", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", "-vf", "scale='min(1920,iw)':-2", "-an", "-movflags", "+faststart", vo]);
      await run(ffmpeg(), ["-v", "error", "-y", "-ss", String(aFrom), "-t", String(len), "-i", a, "-vn", "-ac", "1", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "160k", ao]);
      const lsV = keep(vo, ".mp4", req.user.uid), lsA = keep(ao, ".mp3", req.user.uid);
      const j = await createJob(req.user, { kind: "lipsync", prompt: "", inputs: { lsV, lsA }, title: String(b.title || "Lips follow the voice").slice(0, 80), meta: { lips327: { len } } });
      res.json(publicJob(j, isStaff(req.user)));
    } catch (e) { res.status(e.code && e.code < 600 ? e.code : 502).json({ error: e.message, ...(e.errorAr ? { errorAr: e.errorAr } : {}) }); }
    finally { for (const f of tmp) fs.unlink(f, () => {}); }
  });
}
