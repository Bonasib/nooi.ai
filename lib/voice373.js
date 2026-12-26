// v373: the voice cloning studio's server side — was the line really read (heard on our own server), how clearly the finished clone
// says each language's hardest line, words it gets wrong tried again another way (kept as that voice's own pronunciation), the
// customer's pronunciation dictionary, and Arabic written with its vowels before a voice reads it. The page is public/voice373/.
import fs from "fs"; import path from "path"; import express from "express";
import { user, save, uid } from "./store.js";
import { isStaff } from "./admin.js";
import { MEDIA_DIR } from "./media.js";
import { noteUpload } from "./account125.js";
import { jobHooks } from "./jobs.js";
import { llmJson, llmConfigured } from "../providers/anthropic.js";
import { localStt, hear368 } from "../providers/whisper368.js";
import { speak, run, ffmpeg, tmpFile, stripTags, langName, DIALECTS } from "./voice.js";
import { clonedVoice327 } from "./voice327.js";
import { sttReady, transcribeWords } from "./localize.js";
import { LANGS373, match373, sayAs373, fold373, like373 } from "../public/voice373/scripts.js";

const E = (code, m, ar) => Object.assign(new Error(m), { code, errorAr: ar });
const send = (res, e) => res.status(e.code >= 400 && e.code < 600 ? e.code : 502).json({ error: e.message, ...(e.errorAr ? { errorAr: e.errorAr } : {}) });
const base = (k) => LANGS373[k]?.base || String(k || "").split("-")[0], DIA = { "ar-najdi": "najdi", "ar-egy": "egy", "ar-lev": "lev" };
const cloneOf = (u, id) => (user(u).voices327 || []).find((x) => x.id === id);
const canHear = (staff) => localStt() || (staff && sttReady());   // a paid speech-to-text is the owner's money: customers are heard on our own server only
const hearing = new Set();
async function hear(file, lang) { if (localStt()) { const w = tmpFile(".wav"); try { await run(ffmpeg(), ["-v", "error", "-y", "-i", file, "-vn", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", w]); return (await hear368(w, lang)).words.map((x) => x.text).join(" "); } finally { fs.unlink(w, () => {}); } }
  return ((await transcribeWords(file, lang)).words || []).map((x) => x.text).join(" "); }

/** the words said the customer's way: their dictionary, then what this voice learned for this language */
export function sayFor373(uidv, text, lang, cloneId) { const U = user(uidv), c = cloneId ? cloneOf(uidv, cloneId) : null, lx = c?.lex || {}, own = Object.fromEntries((U.lex373 || []).map((x) => [x.w, x.say])); return sayAs373(text, { ...(lx[lang] || {}), ...(lang && base(lang) !== lang ? lx[base(lang)] || {} : {}), ...own }); }
/** Arabic lines with their vowels (tashkeel): the same letters exactly, or the line stays as it was */
export async function vowels373(lines, dialect) {
  const need = lines.map((t) => /[\u0621-\u064a]{3}/.test(t) && (t.match(/[\u064b-\u0652]/g) || []).length < (t.match(/[\u0621-\u064a]/g) || []).length * 0.25); if (!need.some(Boolean) || !llmConfigured()) return lines;
  let j = null; try { j = await llmJson(`Add full Arabic diacritics (tashkeel) to each line so a voice engine pronounces it right${dialect && dialect !== "msa" ? ` as spoken in this dialect: ${String(DIALECTS[dialect] || dialect).split("—")[0]} (its own vowels, not the Fusha ones, and no case endings)` : " (Modern Standard Arabic, with the case endings that are really said)"}. Change NOTHING else: same letters, same words, same punctuation, same tags in [brackets].\nLINES: ${JSON.stringify(lines.map((text, i) => ({ i, text })))}\nReturn {"lines":[{"i":0,"text":"…"}]}`, { maxTokens: 6000, tier: "quick", timeoutMs: 40000 }); } catch { return lines; }
  return lines.map((t, i) => { const x = need[i] && (j?.lines || []).find((y) => +y.i === i)?.text; return x && like373(fold373(x), fold373(t)) > 0.985 ? String(x) : t; });
}
async function respell(lang, line, missed) {
  if (!llmConfigured()) return {};
  const j = await llmJson(`A text-to-speech voice mispronounced these words in ${langName(base(lang))}: ${JSON.stringify(missed)}\nThe line: ${JSON.stringify(line)}\nFor each word write how to spell it so the voice says it right: ${base(lang) === "ar" ? "the same word with complete, unambiguous diacritics (tashkeel), a long vowel written out if that helps" : "a phonetic respelling in the same script, as a native reader would read it aloud"}. Never another word.\nReturn {"words":{"<word>":"<spelling>"}}`, { maxTokens: 1200, tier: "quick", timeoutMs: 40000 }).catch(() => null);
  return Object.fromEntries(Object.entries(j?.words || {}).filter(([w, s]) => missed.includes(w) && typeof s === "string" && s.trim() && s.length < 80 && s !== w));
}
const keep = (u, sp) => { const n = uid() + ".mp3"; fs.copyFileSync(sp.file, path.join(MEDIA_DIR, n)); if (sp.temp) fs.unlink(sp.file, () => {}); noteUpload(u, n); return "/media/" + n; };

export function registerVoice373(app, requireUser) {
  app.get("/v1/voice373", requireUser, (req, res) => { const U = user(req.user.uid), staff = isStaff(req.user);
    res.json({ hear: canHear(staff), own: localStt(), tune: llmConfigured(), dict: U.lex373 || [], clones: (U.voices327 || []).map((c) => ({ id: c.id, langs: c.langs || [], grade: c.grade || null, tests: c.tests || {}, lex: c.lex || {} })) }); });
  // the customer's own pronunciations: [{w: "nooi", say: "نُوِي"}] — used in every voice-over, whatever the voice
  app.put("/v1/voice373/dict", requireUser, (req, res) => { const U = user(req.user.uid), seen = new Set(), clean = (s, n) => String(s || "").replace(/[<>{}\[\]]/g, "").replace(/\s+/g, " ").trim().slice(0, n);
    U.lex373 = (Array.isArray(req.body?.words) ? req.body.words : []).map((x) => ({ w: clean(x?.w, 40), say: clean(x?.say, 80) })).filter((x) => { const k = fold373(x.w); if (!k || !x.say || seen.has(k)) return false; seen.add(k); return true; }).slice(0, 200); save(); res.json({ dict: U.lex373 }); });
  // one take (16 kHz mono wav, up to 40 s) against the line that was on the screen
  app.post("/v1/voice373/check", requireUser, express.raw({ type: ["audio/wav", "application/octet-stream"], limit: "3mb" }), async (req, res) => {
    const u = req.user.uid, U = user(u), lang = String(req.query.lang || ""), text = String(req.query.text || "").slice(0, 600); let f = null;
    try {
      if (!canHear(isStaff(req.user))) return res.json({ off: true }); if (!LANGS373[lang] || !text) throw E(400, "Unknown language or line", "لغة أو جملة غير معروفة"); if (!Buffer.isBuffer(req.body) || req.body.length < 8000) throw E(400, "The recording is empty", "التسجيل فارغ");
      const day = new Date().toISOString().slice(0, 10); U.chk373 = U.chk373?.day === day ? U.chk373 : { day, n: 0 }; if (U.chk373.n >= 300) return res.json({ off: true }); if (hearing.has(u)) return res.status(429).json({ error: "One line at a time" });
      hearing.add(u); U.chk373.n++; f = tmpFile(".wav"); fs.writeFileSync(f, req.body); const heard = await hear(f, base(lang)); res.json({ heard, ...match373(text, heard) });
    } catch (e) { send(res, e); } finally { hearing.delete(u); if (f) fs.unlink(f, () => {}); }
  });
  // the finished voice says a language's hardest line; what was heard is compared; words that failed are tried spelled another way once,
  // and the way that is heard better stays with this voice
  app.post("/v1/voice373/test", requireUser, async (req, res) => {
    const u = req.user.uid, c = cloneOf(u, req.body?.id), lang = String(req.body?.lang || ""), staff = isStaff(req.user), key = "t:" + u;
    try {
      if (!c) throw E(404, "This voice isn't on your account any more", "هذا الصوت لم يعد في حسابك"); const L = LANGS373[lang]; if (!L) throw E(400, "Unknown language", "لغة غير معروفة");
      c.tests = c.tests || {}; const old = c.tests[lang]; if (old && !req.body.again && fs.existsSync(path.join(MEDIA_DIR, path.basename(old.url)))) return res.json(old);
      const day = new Date().toISOString().slice(0, 10); c.tday = c.tday?.day === day ? c.tday : { day, n: 0 }; if (!staff && c.tday.n >= 60) throw E(429, "That's enough tests of this voice for today", "يكفي اختبار هذا الصوت لهذا اليوم"); if (hearing.has(key)) throw E(429, "One test at a time", "اختبار واحد في كل مرة");
      hearing.add(key); c.tday.n++;
      const say = async (dict) => { const sp = await speak(sayAs373(L.hard, dict), { lang: base(lang), dialect: DIA[lang] || (base(lang) === "ar" ? "msa" : undefined), voice: clonedVoice327(u, c.id), emotion: "neutral", expressive: base(lang) !== "ar" && !["en", "fr", "es", "de"].includes(lang) }); const url = keep(u, sp);
        let r = { score: null, missed: [], weak: [] }; if (canHear(staff)) { try { const heard = await hear(path.join(MEDIA_DIR, path.basename(url)), base(lang)); if (heard.trim()) r = { heard, ...match373(L.hard, heard) }; } catch (e) { console.warn("voice test:", e.message); } } return { url, ...r }; };
      const lex = (c.lex = c.lex || {}), have = lex[lang] || {}; let best = await say(have), tuned = 0;
      if (best.score != null && best.score < 94 && best.missed.length) { const more = await respell(lang, L.hard, best.missed); if (Object.keys(more).length) { const b = await say({ ...have, ...more }); if (b.score > best.score) { best = b; tuned = Object.keys(more).length; lex[lang] = { ...have, ...more }; } } }
      c.tests[lang] = { lang, text: L.hard, url: best.url, score: best.score, missed: best.missed, weak: best.weak || [], tuned, at: Date.now() }; save(); res.json(c.tests[lang]);
    } catch (e) { send(res, e); } finally { hearing.delete(key); }
  });
}

// the Voice page and the avatars speak with the customer's cloned voice (before v373 a clone made there was never used by the voice engine)
jobHooks.before.unshift(async (u, body) => {
  const m = body?.meta; if (!m || !["voice", "lipsync"].includes(body.kind)) return; delete m.mmVoice; delete m.raw327; delete m.d328;   // (an engine voice is only ever set here)
  const cv = clonedVoice327(u.uid, m.cloneVoice?.id), lang = String(m.lang || m.dialect || "").slice(0, 8);
  if (body.kind === "voice") { if (body.prompt) { const t = sayFor373(u.uid, body.prompt, /[\u0621-\u064a]/.test(body.prompt) ? "ar" : lang.split("-")[0], cv && m.cloneVoice.id); if (t !== body.prompt) { m.said = m.said || body.prompt; body.prompt = t; } } if (cv) { if (cv.mm) m.mmVoice = cv.id; else { m.engine = "elevenlabs"; m.elVoice = cv.id; } } return; }
  const words = String(body.prompt || "").trim(); if (!cv || !words || body.inputs?.lsA) return;
  const ar = /[\u0621-\u064a]/.test(words), sp = await speak(sayFor373(u.uid, stripTags(words).slice(0, 2500), ar ? "ar" : lang.split("-")[0] || null, m.cloneVoice.id), { lang: ar ? "ar" : lang.split("-")[0] || null, dialect: ar ? lang || undefined : undefined, voice: cv, emotion: String(m.tone || "").toLowerCase() });
  body.inputs = { ...(body.inputs || {}), lsA: keep(u.uid, sp) };
});
