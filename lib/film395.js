// v395: the film plan — a short film made the way a set works: idea → locked pictures → shot list → takes → one fix at a time.
//  · POST /v1/film395/plan    the text AI writes the logline, the beats, what has to look the same in every shot, and a shot
//                             list with every field filled (size · angle · lens, what happens, the line, seconds)   1 credit
//  · POST /v1/film395/place   the vision AI looks at a place's picture before any video is made from it: is the light from a
//                             source one can point at, is there a big landmark, does the angle show depth          1 credit
//  · POST /v1/film395/take    the vision AI looks at a finished take, from the bottom up — is everything whole, does it make
//                             sense, does it read as cinema — names what broke and gives ONE change for the next run  1 credit
//  · POST /v1/arena395        a blind test: the same words on two engines, a vote before their names are shown       free
//    GET  /v1/arena395        the engines ranked by those votes (per kind of shot)
//  · meta.vref395             "how it works" clips (a thing that opens, a person's way of moving) sent to Seedance as reference videos
// Paid looks are given back when the AI can't answer.
import fs from "fs";
import path from "path";
import { execFile } from "child_process";
import { promisify } from "util";
import { col, save, user, uid } from "./store.js";
import { charge, credit } from "./billing.js";
import { isStaff } from "./admin.js";
import { MEDIA_DIR } from "./media.js";
import { FF, FP } from "./long132.js";
import { llmJson, llmConfigured } from "../providers/anthropic.js";
import { jobHooks } from "./jobs.js";
import { LEARN_CATS } from "./learn.js";
const run = promisify(execFile);

export const SIZES395 = ["ews", "ws", "ms", "mcu", "cu", "ecu"], ANGLES395 = ["eye", "low", "high", "threeq", "over", "top", "rev"], LENS395 = [24, 35, 50, 85, 135];
const txt = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
const pick = (v, list, d) => (list.includes(v) ? v : d), LANG = (l) => (String(l || "").slice(0, 2) === "ar" ? "Arabic" : "English");
const bad = (en, ar, code = 400) => { throw Object.assign(new Error(en), { code, errorAr: ar }); };
const own = (u) => { const m = /^(?:https?:\/\/[^/]+)?\/media\/([A-Za-z0-9][A-Za-z0-9._-]{0,200})$/.exec(String(u || "")), f = m && path.join(MEDIA_DIR, m[1]); return f && fs.existsSync(f) ? f : null; };

// a plan as the page may trust it: every field of every shot is there, seconds add up to what was asked (3–15 s a shot)
export function cleanFilm395(j, { secs = 30, names = [] } = {}) {
  const shots = (Array.isArray(j && j.shots) ? j.shots : []).slice(0, 12).map((s) => ({ size: pick(s && s.size, SIZES395, "ms"), angle: pick(s && s.angle, ANGLES395, "eye"), lens: pick(+(s && s.lens), LENS395, 50),
    action: txt(s && s.action, 400), line: txt(s && s.line, 240), who: txt(s && s.who, 40), how: txt(s && s.how, 80), light: txt(s && s.light, 120), secs: Math.max(3, Math.min(15, Math.round(+(s && s.secs) || 5))),
    els: [...new Set((Array.isArray(s && s.els) ? s.els : []).map((x) => txt(x, 40)).filter(Boolean))].slice(0, 6) })).filter((s) => s.action);
  if (!shots.length) return null;
  let sum = shots.reduce((a, s) => a + s.secs, 0); for (let g = 0; g < 200 && sum !== secs; g++) { const d = sum < secs ? 1 : -1, c = shots.filter((s) => (d > 0 ? s.secs < 15 : s.secs > 3)); if (!c.length) break; c.sort((a, b) => d * (a.secs - b.secs))[0].secs += d; sum += d; }
  const seen = new Set(), assets = [];
  for (const a of Array.isArray(j.assets) ? j.assets : []) { const name = txt(a && a.name, 40), k = pick(a && a.k, ["char", "loc", "prop"], "prop"); if (!name || seen.has(name.toLowerCase())) continue; seen.add(name.toLowerCase()); assets.push({ k, name, d: txt(a.d, 260) }); }
  for (const n of names) if (!seen.has(n.toLowerCase())) assets.unshift({ k: "char", name: n, d: "" });
  return { title: txt(j.title, 60), logline: txt(j.logline, 240), look: txt(j.look, 300), beats: (Array.isArray(j.beats) ? j.beats : []).map((b) => txt(b, 160)).filter(Boolean).slice(0, 6), assets: assets.slice(0, 10), shots };
}
const num = (v) => { const n = +v; return Number.isFinite(n) ? n : 0; };
export function cleanTake395(j) {
  const L = ["integrity", "logic", "cinema"], issues = (Array.isArray(j && j.issues) ? j.issues : []).map((i) => ({ level: pick(i && i.level, L, "cinema"), what: txt(i && i.what, 160), at: Math.max(0, Math.round(num(i && i.at) * 10) / 10), why: txt(i && i.why, 160) })).filter((i) => i.what).slice(0, 5);
  issues.sort((a, b) => L.indexOf(a.level) - L.indexOf(b.level));   // (from the bottom up: a melted hand comes before a flat performance)
  return { ok: !issues.length, level: issues.length ? issues[0].level : "", issues, fix: issues.length ? txt(j.fix, 240) : "", fixEn: issues.length ? txt(j.fix_en, 300) : "" };
}
export function cleanPlace395(j) { const f = (o) => ({ ok: !!(o && o.ok), note: txt(o && o.note, 160) }), r = { light: f(j && j.light), anchor: f(j && j.anchor), angle: f(j && j.angle), clean: f(j && j.clean) }; return { ...r, ok: Object.values(r).every((x) => x.ok), fixEn: txt(j && j.fix_en, 300) }; }

async function paid(u, why, fn) {
  if (!llmConfigured()) bad("This needs the site's AI, which isn't connected right now. Nothing was charged.", "يحتاج هذا إلى ذكاء الموقع وهو غير متصل الآن. لم يُخصم شيء.", 503);
  const cost = isStaff(u) ? 0 : 1, ref = "film395:" + uid(); if (cost) charge(u.uid, cost, "Film plan · " + why, ref);
  try { return await fn(); } catch (e) { if (cost) credit(u.uid, cost, "Refund · Film plan · " + why, ref); if (e.code && e.errorAr) throw e; console.warn("film395", why, e.message); bad("The AI couldn't answer this time — nothing was charged. Try again.", "لم يستطع الذكاء الإجابة هذه المرة — لم يُخصم شيء. حاول مرة أخرى.", 502); }
}
async function gridOf(file, tag) {   // 8 moments of a take in one picture, left to right then top to bottom
  const { stdout } = await run(FP(), ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]); const dur = parseFloat(stdout) || 0; if (dur < .5) throw new Error("no length");
  const out = path.join(MEDIA_DIR, `tmp395-${tag}.jpg`); try { await run(FF(), ["-v", "error", "-y", "-i", file, "-vf", `fps=${(8 / dur).toFixed(5)},scale=480:-2,tile=4x2:padding=6:color=white`, "-frames:v", "1", "-q:v", "4", out], { timeout: 60000 });
    return { dur, data: "data:image/jpeg;base64," + fs.readFileSync(out).toString("base64") }; } finally { fs.rmSync(out, { force: true }); }
}
async function smallPic(file, tag) { const out = path.join(MEDIA_DIR, `tmp395-${tag}.jpg`); try { await run(FF(), ["-v", "error", "-y", "-i", file, "-vf", "scale='min(1024,iw)':-2", "-frames:v", "1", "-q:v", "4", out], { timeout: 30000 }); return "data:image/jpeg;base64," + fs.readFileSync(out).toString("base64"); } finally { fs.rmSync(out, { force: true }); } }

const answer = (h) => async (req, res) => { try { res.json(await h(req)); } catch (e) { res.status(e.code >= 400 && e.code < 600 ? e.code : 502).json({ error: e.message, ...(e.errorAr ? { errorAr: e.errorAr } : {}) }); } };
const arena = () => col("arena395", { models: {}, seen: {}, n: 0 });
export function vote395(d, a, b, win, cat = "general") {   // Elo, over all shots and for this kind of shot
  for (const k of ["all", cat]) { const A = ((d.models[a] = d.models[a] || {})[k] = d.models[a][k] || { r: 1000, w: 0, l: 0, t: 0 }), B = ((d.models[b] = d.models[b] || {})[k] = d.models[b][k] || { r: 1000, w: 0, l: 0, t: 0 });
    const e = 1 / (1 + 10 ** ((B.r - A.r) / 400)), s = win === "a" ? 1 : win === "b" ? 0 : .5, x = 24 * (s - e); A.r += x; B.r -= x; if (s === 1) { A.w++; B.l++; } else if (s === 0) { B.w++; A.l++; } else { A.t++; B.t++; } }
  d.n++;
}
export function registerFilm395(app, requireUser) {
  app.post("/v1/film395/plan", requireUser, answer(async (req) => {
    const b = req.body || {}, idea = txt(b.idea, 1500), secs = Math.max(10, Math.min(120, Math.round(+b.secs || 30))), names = (Array.isArray(b.names) ? b.names : []).map((x) => txt(x, 40)).filter(Boolean).slice(0, 6), have = (Array.isArray(b.have) ? b.have : []).map((x) => txt(x, 40)).filter(Boolean).slice(0, 12);
    if (idea.length < 4) bad("Write your idea first.", "اكتب فكرتك أولاً.");
    const n = Math.max(3, Math.min(12, Math.round(secs / 8))), lang = LANG(b.lang);
    return paid(req.user, "shot list", async () => {
      const j = await llmJson(`You are the writer and the director of a short film of ${secs} seconds. The client's idea, in their own words:
"""${idea}"""
${names.length ? `The people in it (use exactly these names, never rename or add anyone): ${names.join(", ")}.\n` : "Give each person a short first name.\n"}${have.length ? `Places and things that already have a picture (use these names when they fit): ${have.join(", ")}.\n` : ""}Work in this order:
1. "logline": who, what they want, what stands in the way — one sentence. "beats": 3 to 5 emotional turns.
2. "assets": everyone and everything that must look the same in more than one shot — each person ("char"), each place ("loc", as few as possible: one room lets the shots cut together), each object that matters ("prop"). "d": how it looks, concrete and short. For a place: one light source you can point at, one large landmark, seen from a three-quarter angle.
3. "shots": exactly ${n} shots that add up to ${secs} seconds, each 3 to 15 seconds, one action each. Open wide so the place is understood, then change the size at every cut. "size": ${JSON.stringify(SIZES395)}. "angle": ${JSON.stringify(ANGLES395)} (threeq = three-quarter, over = over the shoulder, rev = the reverse view). "lens": ${JSON.stringify(LENS395)} mm. "action": what the camera sees, how it starts and how it ends, where people stand compared with the landmark; for a feeling give the situation ("she just lost her job and hides it"), never face muscles. "line": the words said aloud, or "". "who": the speaker's name. "how": how it is said. "light": the light and where it comes from. "els": the names from "assets" seen in this shot.
Every hit leaves a mark, nobody changes clothes or side of the frame without a reason, and nothing is added that the idea doesn't need.
Write "title", "logline", "beats", "action", "line", "how" in ${lang}; "d", "look" and "light" in English. "look": one sentence — palette, texture, time of day.
Return {"title":"","logline":"","beats":[],"look":"","assets":[{"k":"","name":"","d":""}],"shots":[{"size":"","angle":"","lens":50,"action":"","line":"","who":"","how":"","light":"","secs":8,"els":[]}]}`, { maxTokens: 4000, tier: "default", timeoutMs: 90000 });
      const f = cleanFilm395(j, { secs, names }); if (!f) throw new Error("no shots"); return { ok: true, film: f };
    });
  }));
  app.post("/v1/film395/place", requireUser, answer(async (req) => {
    const f = own(req.body && req.body.url); if (!f) bad("Add the place's picture first.", "أضف صورة المكان أولاً.");
    return paid(req.user, "place check", async () => {
      const j = await llmJson(`This picture is a film location that every shot will be made from. Judge only these four things:
"light": the light comes from a source one can point at (a window, a lamp, the sun, a screen) and the shadows keep their texture — not flat light from nowhere or an unexplained glow.
"anchor": there is one large landmark (a counter, a sofa, a truck, a stage) people can be placed against.
"angle": a three-quarter view that shows depth, corners and the floor — not a flat wall seen head-on.
"clean": no people, no writing, no warped or repeated objects, no plastic or game-render look.
"note": at most 14 words in ${LANG(req.body.lang)} saying what you see. "fix_en": one English sentence that would make a better picture of the same place, or "" when all four are fine.
Return {"light":{"ok":true,"note":""},"anchor":{"ok":true,"note":""},"angle":{"ok":true,"note":""},"clean":{"ok":true,"note":""},"fix_en":""}`, { images: [await smallPic(f, uid())], maxTokens: 700, tier: "quick", timeoutMs: 60000 });
      if (!j || !j.light) throw new Error("no answer"); return { ok: true, check: cleanPlace395(j) };
    });
  }));
  app.post("/v1/film395/take", requireUser, answer(async (req) => {
    const b = req.body || {}, job = (user(req.user.uid).jobs || {})[String(b.job || "")], f = job && job.status === "done" && own(job.url); if (!f) bad("Only a finished take can be checked.", "يمكن فحص المحاولة المكتملة فقط.");
    return paid(req.user, "take check", async () => {
      const g = await gridOf(f, uid()), step = Math.round(g.dur / 8 * 100) / 100;
      const j = await llmJson(`You check one take of a film. The picture shows 8 moments of a ${Math.round(g.dur * 10) / 10}-second clip, left to right then top to bottom, one every ${step} seconds (the first at 0).${b.words ? ` It was meant to show: """${txt(b.words, 900)}"""` : ""}
Look from the bottom up and report only what you can really see:
"integrity" — bodies, hands or objects that melt or change shape, things that change size, contact that misses, weightless movement.
"logic" — a hit with no effect, light with no source, a mark or a piece of clothing that disappears, somebody going the wrong way, somebody else speaking.
"cinema" — everything is whole but not believed: a flat pose in the middle of the frame, waxy skin, everything in focus, an emotion overplayed, not the shot that was asked for.
If the take is good, return no issues. "at": the second you see it. "why": the likely cause in what the engine was given. "fix": the ONE change to make in the next run (only one, the lowest problem first), in ${LANG(b.lang)}; "fix_en": that same change as one short English instruction for the engine. "what" and "why" in ${LANG(b.lang)}, at most 16 words each.
Return {"issues":[{"level":"","what":"","at":0,"why":""}],"fix":"","fix_en":""}`, { images: [g.data], maxTokens: 900, tier: "quick", timeoutMs: 90000 });
      if (!j || !Array.isArray(j.issues)) throw new Error("no answer"); const r = cleanTake395(j); job.take395 = { ...r, at: Date.now() }; save(); return { ok: true, check: r };
    });
  }));
  app.get("/v1/arena395", (req, res) => { const d = arena(), c = LEARN_CATS.includes(req.query.cat) ? req.query.cat : "all"; res.json({ n: d.n, cat: c, items: Object.entries(d.models).filter(([, m]) => m[c]).map(([id, m]) => ({ id, score: Math.round(m[c].r), w: m[c].w, l: m[c].l, t: m[c].t })).sort((a, b) => b.score - a.score) }); });
  app.post("/v1/arena395", requireUser, answer(async (req) => {
    const b = req.body || {}, J = user(req.user.uid).jobs || {}, a = J[String(b.a || "")], c = J[String(b.b || "")], ga = a?.payload?.meta?.blind395, gc = c?.payload?.meta?.blind395, ma = a?.payload?.model, mc = c?.payload?.model;
    if (!["a", "b", "tie"].includes(b.win) || !a || !c || a === c || !ga || ga !== gc || !ma || !mc || ma === mc || a.status !== "done" || c.status !== "done") bad("This blind test isn't finished.", "هذا الاختبار غير مكتمل.");
    const d = arena(), key = req.user.uid + ":" + ga; if (d.seen[key]) bad("You already voted here.", "لقد صوّتَّ هنا من قبل.", 409);
    d.seen[key] = Date.now(); const ks = Object.keys(d.seen); if (ks.length > 8000) ks.slice(0, 1000).forEach((k) => delete d.seen[k]);
    vote395(d, ma, mc, b.win, LEARN_CATS.includes(a.payload.meta.cat) ? a.payload.meta.cat : "general"); save(); return { ok: true, a: ma, b: mc };
  }));
}

// "how it works" clips: only files of this site, up to 3 and 15 s together, only for Seedance (another engine gets the pictures alone)
jobHooks.before.push(async (u, body) => {
  const m = body?.meta; if (!m || !("vref395" in m)) return; const { vref395, ...rest } = m, list = [];
  if (body.kind === "video" && /^seedance/.test(String(body.model || "")) && Array.isArray(rest.refs130) && rest.refs130.length) { let sum = 0;
    for (const v of (Array.isArray(vref395) ? vref395 : []).slice(0, 3)) { const f = own(v && v.url); if (!f) continue; let d = 0; try { d = parseFloat((await run(FP(), ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f])).stdout) || 0; } catch {}
      if (d < 1 || sum + d > 15.2) continue; sum += d; list.push({ url: "/media/" + path.basename(f), name: txt(v.name, 40), k: pick(v.k, ["char", "prop"], "prop"), dur: Math.round(d * 10) / 10 }); } }
  body.meta = list.length ? { ...rest, vref395: list } : rest;
});
