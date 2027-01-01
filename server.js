import "dotenv/config";
import { registerExamples365 } from "./lib/examples365.js";
import express from "express";
import cors from "cors";
import multer from "multer";
import path from "path";
import fs from "fs";
import { requireUser, firebaseWebConfig } from "./lib/auth.js";
import { user, save, uid } from "./lib/store.js";
import { registerFilm395 } from "./lib/film395.js"; import "./lib/mask395.js";   // v395: the film plan, place / take checks, blind tests; a painted fix laid on the untouched original
import { registerRoom380 } from "./lib/room380.js";   // v380: Edit Room
import { registerStock378 } from "./lib/stock378.js"; import { registerReview378 } from "./lib/review378.js"; import { registerSkills378 } from "./lib/skills378.js";   // v378: stock library · client review links · ready skills and the nooi command
import { editEngine378, ownFile380 } from "./lib/jobs.js";
import { createJob, publicJob, isExample378, againParts136, ownMedia136, replaceQuote136, autoTiers272 } from "./lib/jobs.js";
import { STRONG272, LIGHT272 } from "./lib/auto272.js";
import { scan136, withWords136, scanCache136 } from "./lib/scan136.js";
import { transcribeFile, sttReady, sttFree, locPrice } from "./lib/localize.js";
import { media375, inside375 } from "./lib/inside375.js";
import { analyzeSite } from "./lib/site.js";
import { MEDIA_DIR, publicUrl, localPath, download } from "./lib/media.js";
import { PROVIDERS } from "./providers/index.js";
import { kieDefault, kieAuto, KIE_BUILTIN } from "./providers/kie.js";
import { adapterFor } from "./providers/extra.js";
// which studio models currently run on Kie AI, and on which Kie model (shown on the model tiles)
function kieRoutes() { const o = {}; if (!configured("kie")) return o; for (const [cap, map] of Object.entries(KIE_BUILTIN)) for (const id of Object.keys(map)) { try { const r = adapterFor(cap, { kind: cap, model: id }, PROVIDERS); if (r && String(r.key).startsWith("kie@")) o[id] = r.key.slice(4); } catch {} } return o; }
import { llmConfigured, llmJson, llm, llmInfo } from "./providers/anthropic.js";
import { OAUTH, pkcePair } from "./social/oauth.js";
import { runPost } from "./lib/scheduler.js";
import { balance, charge, freeCredits, TEXT_PRICE, startCheckout, finishCheckout, findPayment, findByProviderId, checkRefund189, provider, providerName, enabledPayments, CATALOG } from "./lib/billing.js";
import { roleOf, registerAdmin } from "./lib/admin.js";
import { registerGuard200, stepGate200, secMiddleware200 } from "./lib/guard200.js";
import { registerClientErrors289 } from "./lib/clienterr289.js";
import { registerMonitor291, noteServerError, monitorMiddleware291, errorHandler291 } from "./lib/monitor291.js";   // v291: Admin → Monitor
import { registerProjects139 } from "./lib/projects139.js";   // v139: editor projects kept on the server
import { registerCollab196 } from "./lib/collab196.js";   // v196: team review — comments on frames, versions, shared projects
import { registerProxy196 } from "./lib/proxy196.js"; import { registerMarket416 } from "./lib/market416.js"; import { registerMusic416 } from "./lib/music416.js";
import { registerExport202, range202 } from "./lib/export202.js";
import { registerSocial204 } from "./lib/social204.js";   // v204: profiles + permissions, stories, views, Community shelves   // v202: transparent renders (WebM alpha / ProRes 4444) + a part of the timeline   // v196: light proxies of heavy footage for the editor's preview
import { streamTTS } from "./providers/elevenlabs.js";
import { testAll } from "./lib/health.js";
import { spawn } from "child_process";
import { saveBuffer } from "./lib/media.js";
import { LIMITS, planOf } from "./lib/plans.js";
import { refillPlans, priceTable, ENGINE_COST, engineCost, basePrice, CREDIT_FLOOR_USD, priceFactor, hold, settle, release } from "./lib/billing.js";
import { S as platform, featureOn, configured, cfg, biz, mmOnly240, mmOnlyEnv240 } from "./lib/settings.js";
import { modelNames, publicRegistry } from "./lib/models.js";
import { shotsTable133, probe132, fileOf132 } from "./lib/long132.js";
import { clean134, quote134, ready134 } from "./lib/sound134.js";
import { ANGLES134 } from "./lib/extend134.js";
import { editPlan135, editPrice135, EDIT_MAX135, EDIT_KEEP380, EDIT_VIDEO380 } from "./lib/edit135.js";
import { engineFor134 } from "./lib/engine134.js";
import { createToken, listTokens, revokeToken, userFromToken, updateToken, tokenRules, tokenFor, tokenCtx } from "./lib/tokens.js";
import { handleMcp } from "./lib/mcp.js";
import { authHooks182, verify, canSendSignInLinks, signInLink, customTokenForEmail } from "./lib/auth.js";
import { newCode, checkCode } from "./lib/otp.js";
import { isStaff, requireAdmin, audit } from "./lib/admin.js";
import { proxyForge388, proxyForgeUpgrade388 } from "./lib/forge388.js";
import { registerStudio219, proxyRender219, proxyRenderUpgrade219 } from "./lib/studio219.js";
import { registerShowcase } from "./lib/showcase.js";
import { registerCastViews366 } from "./lib/castviews366.js";
import { registerCast273 } from "./lib/cast273.js";   // v273: the ready cast (30 characters with a face, a sheet and a voice)
import { registerScenes } from "./lib/scenes.js";
import { registerLearn } from "./lib/learn.js";
import { registerVss, vssServer } from "./lib/vss.js";
import { registerLocalize, locEngines } from "./lib/localize.js";
import { registerVoice327 } from "./lib/voice327.js";
import { registerVoice373 } from "./lib/voice373.js"; import { localStt } from "./providers/whisper368.js";   // v327: cloned voices · lips that follow a voice-over
import { registerAgents } from "./lib/agents.js";
import { registerSmall386 } from "./lib/small386.js";   // v386: small copies of pictures for tiles
import { registerV88 } from "./lib/v88.js";   // v88: prompts in English for the engines, poster frames, deleting results
import { registerScrub131 } from "./lib/scrub131.js";
import { registerEdit145 } from "./lib/edit145.js";
import { registerEdit147 } from "./lib/edit147.js";
import { registerStudio371 } from "./lib/studio371.js";   // v371: AI agents build in nooi Studio
import { registerEdit148 } from "./lib/edit148.js";   // v145: the editor's Reverse (a clip's part backwards, made here, free)   // v131: a light copy of a clip for dragging the editor's playhead
import { registerEdit149 } from "./lib/edit149.js";   // v149: captions translated on the server, the price of sound for a whole edit
import { registerCaptions169 } from "./lib/captions169.js";   // v169: the editor's exact captions (every word and when it is said), priced per minute
import { registerMotion150 } from "./lib/motion150.js";   // v150: motion ads planned by the text AI (or without it) + agent tools
import { startKeepMedia } from "./lib/v89.js";   // v89: results that still point at an engine's (expiring) link are kept here
import "./lib/alert138.js";   // v138: an engine out of credits is said at once (Admin, staff line, one email)
import { CAPS187 } from "./lib/caps187.js";   // v187: each video engine's resolutions and sound; slow motion from the words
import "./lib/intent.js";   // v96: the page's choices (style, camera move, type, motion, what to avoid, voice-over) reach the engine as words
import "./lib/words100.js";   // v100: a picture with no words gets plain words for the engine (Kling 3.0 refused "prompt is required")
import "./lib/voices161.js";   // v161: Kling 4.0 hears each character's own voice (library sample or the customer's clip) — speech and lips in one pass
import "./lib/isolate144.js";   // v144: the voice of an editor clip alone (its sound cut out here, priced per started minute)
// a stray error in some background task is logged — it never takes the whole site down (every request in flight would fail
// with "Failed to fetch" while the service restarts)
process.on("unhandledRejection", (e) => { console.error("unhandled rejection:", (e && (e.stack || e.message)) || e); noteServerError("rejection", e); });   // (v291: kept for Admin → Monitor too)
process.on("uncaughtException", (e) => { console.error("uncaught exception:", (e && (e.stack || e.message)) || e); noteServerError("crash", e); if (!UP388) setTimeout(() => process.exit(1), 300); });   // (v388: a mistake before the site listens ends the start — an update then rolls back at once instead of waiting on a server that never answers)
let UP388 = false;
import { registerSlideshow } from "./lib/slideshow.js";
import { registerPhysics } from "./lib/physics.js";
import "./lib/physicsdirector.js";   // video prompts get what really happens (MuJoCo), see the file
import { registerMotion } from "./lib/motion.js";
import { registerSketch, rtEngine } from "./lib/sketch.js";
import { registerWorld } from "./lib/world.js";
import { registerWorld287 } from "./lib/world287.js";   // v287: the 3D World's model library
import { registerIngest } from "./lib/ingest.js";
import { nvReady, nvCfg, nvOn, nvDown176, nvCheck176, nvI2v181 } from "./providers/nvidia.js";
import { cbSig, engineCall387, findJob, pollOne, speedAdvice, setSwapRes, setSwapEngine, setLipsEngine, setHold154 } from "./lib/jobs.js";
import { setPace } from "./lib/line124.js";
import { safetyInfo, setSafety } from "./lib/safety126.js";
import { labelInfo, setLabels, setAiMark, labelExport } from "./lib/label127.js";
import { setLookBy } from "./lib/claude129.js";
import { deleteAccount, noteUpload } from "./lib/account125.js";
import { sameUpload357, noteHash357 } from "./lib/updedupe357.js";   // v357: one copy of the same upload   // v125: Delete my account   // v124: the engine's send line
import { fastFiles, warm } from "./lib/static124.js";   // v124: the page compressed once, kept in memory
import { registerGifts } from "./lib/gifts.js";
import { registerInvoices } from "./lib/invoices.js";
import { registerExplore } from "./lib/explore.js";
import { registerExplore200 } from "./lib/explore200.js";
import { registerRefer173 } from "./lib/refer173.js";   // v173: invite friends (the member dashboard)
import { registerLaunch182, launchMode182, gate182 } from "./lib/launch182.js";   // v182: Coming soon — the team only
import { registerDownload187 } from "./lib/download187.js";
import { registerMoyasar190, hookSeen190 } from "./lib/moyasar190.js";   // v190: the Moyasar setup steps in Admin → Payments (webhook connected in one tap)
import { checkHook191 } from "./lib/webhook191.js";   // v191: Stripe, Airwallex, PayPal (and Moyasar) webhook signatures
import { bucketMedia, bucketFor, startBucket388 } from "./lib/bucket388.js";   // v388: the media files in an object store too (R2, S3…)
import { registerSpace188 } from "./lib/space188.js";   // v188: what fills the disk (Admin), "Free space now", the site's old temporary files cleared
import { mmOn183, mmState183, mmRegion183, mmAll237 } from "./providers/minimax183.js";
import { bdOn241 } from "./providers/bytedance241.js";   // v241: Seedance on the owner's own ByteDance key   // v183: MiniMax voices, pictures and music (v185: + videos)
import { sendEmail, emailConfigured } from "./lib/email.js";
import { renderEmail } from "./public/email-templates.js";
import { uiLang, uiDict, uiTranslate, rateOk } from "./lib/uit.js";
import { noteExport } from "./lib/xstats.js";

const app = express();
app.disable("x-powered-by");
// v195: browser safety headers on every answer — no content-type guessing, the site can't be framed by another site (click-jacking),
// no <base> tricks or plug-ins, a short referrer to other sites, camera/microphone for this site only, and HTTPS kept (HSTS) once
// a visit arrives over HTTPS (behind Nginx, trust proxy below). The page's own scripts and styles are inline, so no script policy here.
const PERMS195 = "camera=(self), microphone=(self), geolocation=()";
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff"); res.setHeader("X-Frame-Options", "SAMEORIGIN"); res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", PERMS195); res.setHeader("Content-Security-Policy", "frame-ancestors 'self'; base-uri 'self'; object-src 'none'");
  if (req.secure) res.setHeader("Strict-Transport-Security", "max-age=15552000");
  next();
});
app.use(secMiddleware200); app.use(monitorMiddleware291);   // (v291: every 5xx noted with its route for Admin → Monitor) · (v200: 401/403/429/5xx counted per hour for Admin → Security)
// v220: the studio's desktop (Tauri) and phone (Capacitor) apps run from their own origins and call this site — those origins are
// allowed too (APP_ORIGINS to change the list). Sign-in stays a bearer token (no cookies), so this opens nothing for other sites.
const APP_ORIGINS220 = (process.env.APP_ORIGINS || "tauri://localhost,http://tauri.localhost,https://tauri.localhost,https://app.nooi.ai,capacitor://app.nooi.ai").split(",").map((x) => x.trim()).filter(Boolean);
// v292: the site answers on both https://nooi.ai and https://www.nooi.ai — a result saved with one address must play on the other
const twin292 = (u) => { try { const x = new URL(u); x.hostname = x.hostname.startsWith("www.") ? x.hostname.slice(4) : "www." + x.hostname; return x.origin; } catch { return null; } };
const BASE292 = (process.env.PUBLIC_BASE_URL || "").replace(/\/$/, "");
app.use(cors({ origin: BASE292 ? [BASE292, twin292(BASE292), ...APP_ORIGINS220].filter(Boolean) : true, exposedHeaders: ["Location", "Upload-Offset", "Upload-Length", "Upload-Url", "Upload-Id", "Tus-Resumable"] }));
proxyForge388(app, { requireUser, isOwner: (u) => roleOf(u) === "owner" });   // v388: SceneForge at /forge/, its server behind /forge-api/*
proxyRender219(app);   // v219 S4: /render-api/* → the studio render service (raw bodies: before the JSON reader)
app.use(express.json({ limit: "12mb", verify: (req, _res, buf) => { if (req.url.startsWith("/v1/billing/webhook/")) req.rawBody = buf; } }));   // (v191: payment notices keep their exact bytes for the signature check)
// The browser never sees which AI provider runs the models: every JSON answer says "engine" instead
// (keys kie/kieModel/kieRoutes → engine/engineModel/engineRoutes, "kie@model" → "engine@model"), and the admin
// may address the provider as "engine" (/v1/admin/providers/engine, modelCat[id].engineModel).
const ENG_KEY = /(^|_)kie(?=[A-Z_]|$)/;
const engStr = (s) => s.replace(/Kie AI/g, "AI engine").replace(/KIE AI/g, "AI ENGINE").replace(/(https?:\/\/)?(api\.|docs\.)?kie\.ai/gi, "the engine").replace(/\bkie@/g, "engine@").replace(/^kie$/, "engine").replace(/\bKie\b/g, "Engine");
const engOut = (v, d = 0) => d > 14 ? v : typeof v === "string" ? (/kie/i.test(v) ? engStr(v) : v) : Array.isArray(v) ? v.map((x) => engOut(x, d + 1))
  : v && typeof v === "object" && !(v instanceof Date) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [ENG_KEY.test(k) ? k.replace(ENG_KEY, "$1engine") : k, engOut(x, d + 1)])) : v;
app.use((req, res, next) => {
  req.url = req.url.replace(/^\/v1\/admin\/providers\/engine(?=\/|$|\?)/, "/v1/admin/providers/kie");
  const mc = req.body && req.body.modelCat; if (mc && typeof mc === "object") for (const v of Object.values(mc)) if (v && typeof v === "object" && "engineModel" in v) { v.kieModel = v.engineModel; delete v.engineModel; }
  const j = res.json.bind(res); res.json = (d) => j(engOut(d)); next();
});
app.set("trust proxy", 1);   // behind Nginx on the VPS
// v195: a file in /media is a picture, a sound, a video or a model — never a page: anything that a browser could run as a document
// (html, svg, xml, scripts, styles) is answered as plain text inside a sandbox, so an uploaded file can't become a page on the site's own address
const DOC195 = /\.(x?html?|shtml|xml|xsl|xslt|svgz?|mathml|js|mjs|cjs|css)$/i, TEXT195 = /\.(x?html?|shtml|xml|xsl|xslt|mathml|js|mjs|cjs|css)$/i;
app.use("/media", bucketMedia);   // v388: a file only the bucket has comes back first
app.use("/media", express.static(MEDIA_DIR, { maxAge: "7d", setHeaders: (res, f) => { if (DOC195.test(f)) { res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox"); if (TEXT195.test(f)) res.setHeader("Content-Type", "text/plain; charset=utf-8"); } } }));
app.use(fastFiles("public"));
// (v280) the page is minified and compressed AFTER the server listens — done before, it held the start for 4+ s on a 2-core
// VPS and the update's health check rolled the new version back
setTimeout(() => warm("public", ["index.html"]), 1500);
registerStudio219(app, { requireUser, isStaff });   // v219: nooi Studio Editor at /studio (before the static files: its own caching)
app.use(express.static(path.resolve("public")));
// On-device AI: ONNX Runtime's WebAssembly/WebGPU files come from our own server (npm onnxruntime-web), and an
// optional local model mirror (MODELS_DIR, same layout as Hugging Face: <org>/<model>/resolve/main/…).
const ORT_DIR = path.resolve("node_modules/onnxruntime-web/dist");
const vendorHeaders = (res, f) => { if (f.endsWith(".mjs")) res.setHeader("Content-Type", "text/javascript"); if (f.endsWith(".wasm")) res.setHeader("Content-Type", "application/wasm"); };
const TF_DIR = path.resolve("node_modules/@huggingface/transformers/dist");
if (fs.existsSync(TF_DIR)) app.use("/vendor/transformers", express.static(TF_DIR, { maxAge: "30d", immutable: true, setHeaders: vendorHeaders }));
// the 3D engine (public/world/): three.js r186 (WebGPU + WebGL2), Rapier physics, Spark for Gaussian-splat worlds — each under a
// path with its version, so a browser that cached an older copy never mixes it with a newer page (index.html's import map points here)
const pkgVer = (d) => { try { return JSON.parse(fs.readFileSync(path.join(d, "package.json"), "utf8")).version; } catch { return null; } };
const vendor = (url, dir, opt = {}) => { if (fs.existsSync(dir)) app.use(url, express.static(dir, { maxAge: "30d", immutable: true, setHeaders: vendorHeaders, ...opt })); };
const THREE_DIR = path.resolve("node_modules/three"), RAPIER_DIR = path.resolve("node_modules/@dimforge/rapier3d-compat"), SPARK_DIR = path.resolve("node_modules/@sparkjsdev/spark/dist");
export const VENDOR = { three: "/vendor/three-" + pkgVer(THREE_DIR), rapier: "/vendor/rapier-" + pkgVer(RAPIER_DIR), spark: "/vendor/spark-" + pkgVer(path.dirname(SPARK_DIR)) };
vendor(VENDOR.three + "/build", THREE_DIR + "/build"); vendor(VENDOR.three + "/addons", THREE_DIR + "/examples/jsm");
vendor(VENDOR.rapier, RAPIER_DIR, { index: false }); vendor(VENDOR.spark, SPARK_DIR);
// the older viewers (character 3D views, the editor's 3D tab, floor plans before v86, the crew's 3D bots) still use the classic
// global THREE (r128): it keeps its own copy (npm alias three-r128) at the address those pages have always used
const THREE_R128 = path.resolve("node_modules/three-r128");
vendor("/vendor/three/build", THREE_R128 + "/build"); vendor("/vendor/three/examples/js", THREE_R128 + "/examples/js");
// unversioned names for the page's own modules (short cache: they follow the installed version)
app.get("/vendor/rapier/rapier.mjs", (_, res) => res.redirect(302, VENDOR.rapier + "/rapier.mjs"));
// v139: the editor's frame-by-frame export decodes and encodes with mediabunny (MPL-2.0, served unmodified)
VENDOR.mediabunny = "/vendor/mediabunny-" + pkgVer(path.resolve("node_modules/mediabunny"));
vendor(VENDOR.mediabunny, path.resolve("node_modules/mediabunny/dist/bundles"), { index: false });
app.get("/vendor/mediabunny.mjs", (_, res) => res.redirect(302, VENDOR.mediabunny + "/mediabunny.min.mjs"));
app.use("/vendor/ort", express.static(ORT_DIR, { maxAge: "30d", immutable: true, setHeaders: vendorHeaders }));
if (process.env.MODELS_DIR) app.use("/models", express.static(path.resolve(process.env.MODELS_DIR), { maxAge: "30d" }));
const wrap = (fn) => (req, res) => fn(req, res).catch((e) => res.status(e.code && e.code >= 400 && e.code < 600 ? e.code : 500).json({ error: e.message, ...(e.errorAr ? { errorAr: e.errorAr } : {}) }));   // (v125: and in Arabic when the reason has it)

app.get("/v1/health", (_, res) => res.json({ ok: true }));
// v134: what voices & sound for a video would cost (shown before anything is made), and what can be made here
app.post("/v1/sound134/quote", requireUser, wrap(async (req, res) => {
  const b = req.body || {}, U = user(req.user.uid), base = b.job ? (U.jobs || {})[String(b.job)] : null, pub0 = (process.env.PUBLIC_BASE_URL || "").replace(/\/$/, "");
  const src = base ? base.url : String(b.src || "").replace(pub0, ""), ahead = !src && !b.job && +b.dur > 0;   // (v157: a price ahead, for a video not made yet)
  if (!ahead && (!src || (!base && !/^\/media\/[A-Za-z0-9._-]+$/.test(src)))) return res.status(400).json({ error: "Pick a finished video first", errorAr: "اختر فيديو مكتملاً أولاً" });
  const info = ahead ? { dur: Math.min(600, Math.max(1, +b.dur)) } : await probe132(await fileOf132(src)).catch(() => null); if (!info || !info.dur) return res.status(400).json({ error: "The video can't be read", errorAr: "تعذّرت قراءة الفيديو" });
  if (b.clip) b.clip = String(b.clip).replace(pub0, "");
  const c = clean134(b, info.dur), q = quote134(c), staff = isStaff(req.user);
  res.json({ total: staff ? 0 : q.total, parts: q.parts, len: q.len, dur: Math.round(info.dur * 10) / 10, scope: c.scope, t0: c.t0, t1: c.t1, lipsync: c.lipsync, lang: c.lang, missing: ready134(c), cuts: (base && base.cuts134) || [] });
}));
app.get("/v1/extend134/angles", (_, res) => res.json(ANGLES134));
// v135: what an Edit with words costs — the seconds chosen (v380: at least 2), in parts of up to 14 s, each priced like Replace the person
app.post("/v1/edit135/quote", requireUser, wrap(async (req, res) => {
  const b = req.body || {}, U = user(req.user.uid), base = b.job ? (U.jobs || {})[String(b.job)] : null, pub0 = (process.env.PUBLIC_BASE_URL || "").replace(/\/$/, "");
  const src = base ? base.url : String(b.src || "").replace(pub0, "");
  if (!src || (!base && !/^\/media\/[A-Za-z0-9._-]+$/.test(src))) return res.status(400).json({ error: "Pick a finished video first", errorAr: "اختر فيديو مكتملاً أولاً" });
  const info = await probe132(await fileOf132(src)).catch(() => null); if (!info || !info.dur) return res.status(400).json({ error: "The video can't be read", errorAr: "تعذّرت قراءة الفيديو" });
  const eng = editEngine378(b, info, Math.max(0, Math.min(9, +b.pics || 0))), plan = editPlan135(info.dur, b.from, b.to, eng.max, EDIT_KEEP380), ek = engineFor134("video", { model: eng.model, meta: eng.meta });
  res.json({ total: isStaff(req.user) ? 0 : editPrice135(plan, basePrice("video", eng.cost) ?? 30), secs: plan.secs, parts: plan.parts.length, from: plan.from, to: plan.to, dur: Math.round(info.dur * 10) / 10,
    short: info.dur < EDIT_VIDEO380, long: plan.secs > EDIT_MAX135 + 0.01, ready: !!(ek && /^(kie|bd)@/.test(String(ek))) });
}));
// v136: Replace things — what is in a video or a picture (the analysis agents, made once and kept), and, when asked, the words said in it
// (speech-to-text, priced per minute like a transcript, held then charged — released if it fails)
app.post("/v1/scan136", requireUser, wrap(async (req, res) => {
  const b = req.body || {}, lang = String(b.lang || "en").slice(0, 5), o = ownMedia136(req.user, b), file = await fileOf132(o.url), staff = isStaff(req.user);
  let s = await scan136(file, { lang, prompt: (o.job && (o.job.payload?.prompt || o.job.title)) || "", isImage: o.image });
  const hearPrice = o.image || !s.dur ? 0 : staff ? 0 : (locPrice().stt ?? 2) * Math.max(1, Math.ceil(s.dur / 60));
  if (b.hear && !o.image && !s.heard) {
    if (!sttReady()) return res.status(501).json({ error: staff ? "Hearing what is said needs speech-to-text connected (Admin → AI providers)." : "Hearing what is said isn't available right now.", errorAr: "سماع ما يُقال غير متاح الآن." });
    const ref = "hear." + uid(); if (hearPrice) hold(req.user.uid, hearPrice, "Hear what is said · " + String((o.job && o.job.title) || "video").slice(0, 40), ref);
    try { const r = await transcribeFile(file, lang); s = withWords136({ ...s, sounds: [...(s.sounds || [])] }, r.lines || []); fs.writeFileSync(scanCache136(file, lang), JSON.stringify(s)); if (hearPrice) settle(req.user.uid, ref); }
    catch (e) { if (hearPrice) release(req.user.uid, ref); throw Object.assign(new Error("The words couldn't be heard — nothing was charged."), { code: 502, errorAr: "تعذّر سماع الكلام — لم يُخصم شيء." }); } }
  const { err, ...rest } = s;   // (why the agents couldn't look — the owner's to fix — is shown to staff only)
  res.json({ ...rest, ...(err ? { failed: true, ...(staff ? { why: err } : {}) } : {}), image: o.image, src: o.url, job: o.job ? o.job.id : null, hearPrice, canHear: !o.image && sttReady() });
}));
// v375: What's inside a clip (lib/inside375.js) — its own seconds only, a sound file too, the words said when hearing them is free here
app.post("/v1/inside375", requireUser, wrap(async (req, res) => {
  const b = req.body || {}, lang = String(b.lang || "en").slice(0, 2), staff = isStaff(req.user), o = ownMedia136(req.user, b, true), m = await media375(o, b.part), prompt = (o.job && (o.job.payload?.prompt || o.job.title)) || "";
  const hearPrice = m.image || staff || sttFree() ? 0 : (locPrice().stt ?? 2) * Math.max(1, Math.ceil(m.dur / 60)); let s;
  if (b.hear && !m.image) { if (!sttReady()) return res.status(501).json({ error: "Hearing what is said isn't available right now.", errorAr: "سماع ما يُقال غير متاح الآن." });
    const ref = "hear." + uid(); if (hearPrice) hold(req.user.uid, hearPrice, "Hear what is said", ref);
    try { s = await inside375(m, { lang, prompt, hear: true }); if (hearPrice) settle(req.user.uid, ref); } catch { if (hearPrice) release(req.user.uid, ref); throw Object.assign(new Error("The words couldn't be heard — nothing was charged."), { code: 502, errorAr: "تعذّر سماع الكلام — لم يُخصم شيء." }); } }
  else s = await inside375(m, { lang, prompt, again: !!b.again });
  const { why, ...rest } = s, ek = (x) => /^(kie|bd)@/.test(String(engineFor134("video", x) || ""));
  res.json({ ...rest, ...(staff && why ? { why } : {}), image: !!m.image, audio: !!m.audio, hasSound: !!(m.audio || (m.info && m.info.audio)), part: m.part || null, src: o.url, url: m.url, job: o.job ? o.job.id : null, canHear: !m.image && sttReady(), hearPrice,
    engines: { best: ek({ model: "seedance20", meta: { edit135: 1 } }), real: ek({ model: "vedit375", meta: { edit375: 1 } }) } });
}));
app.post("/v1/replace136/quote", requireUser, wrap(async (req, res) => res.json(await replaceQuote136(req.user, req.body || {}))));
// v136: a film that came out with a part missing — make the missing parts again (the price is on the card: publicJob partial136.again)
app.post("/v1/jobs/:id/again136", requireUser, wrap(async (req, res) => res.json(publicJob(againParts136(req.user, req.params.id), isStaff(req.user)))));
app.get("/v1/config", (_, res) => res.json({
  firebase: firebaseWebConfig(), localAI: { tfUrl: fs.existsSync(TF_DIR + "/transformers.min.js") ? "/vendor/transformers/transformers.min.js" : null, ortBase: fs.existsSync(ORT_DIR) ? "/vendor/ort/" : null, modelsHost: process.env.MODELS_DIR ? "/models/" : null, models: platform().localModels || {} }, emailCode: canSendSignInLinks() && emailConfigured(), kieRoutes: kieRoutes(),
  llm: llmConfigured() ? { on: true } : null,   // (which provider and model: the owner's "Test connection" only — this reply is public)
  billing: enabledPayments().length > 0, freeCredits: freeCredits(), stage: process.env.NOOI_STAGE === "1", launch182: launchMode182(), biz: biz(), registry: publicRegistry(), caps187: CAPS187, ownVoice: localStt(), auto272: (() => { try { return autoTiers272(); } catch { return null; } })(),   /* v272: the two engines nooi Auto uses (strong / light) */
   shots133: shotsTable133((m) => { const r = adapterFor("video", { kind: "video", model: m }, PROVIDERS); return r && r.key; }), payments: enabledPayments(), modelLogos: platform().modelLogos || {}, worldEngine: !!(process.env.WORLD_API_URL || (platform().providers || {}).world), modelCat: Object.fromEntries(Object.entries(platform().modelCat || {}).map(([k, v]) => [k, { cr: v.cr, verified: !!v.verified, kie: !!v.kieModel }])), features: platform().features, models: platform().models, prices: priceTable(), support: "contact@nooi.ai",
  providers: { ...Object.fromEntries(Object.entries(PROVIDERS).map(([k, p]) => [k, p.configured || (mmAll237() && ["video", "image", "tts", "music"].includes(k)) || !!kieDefault(k) || !!kieAuto(k, { kind: k === "tts" ? "voice" : k }) || (k === "image" && (nvOn("image") || nvOn("edit"))) || (k === "edit" && nvOn("edit")) || (k === "video" && nvOn("video"))])), kie: configured("kie"), llm: llmConfigured(), auth: !!firebaseWebConfig(), social: Object.values(OAUTH).some((o) => o.configured()), realtime: !!rtEngine(), realtimeEngine: rtEngine(), vss: vssServer(), localize: (() => { try { const e = locEngines(); return { nooi: e.nooi, elevenlabs: e.elevenlabs, camb: e.camb, nvidia: e.nvidia, stt: e.stt }; } catch { return null; } })(), gen3d: { tripo: configured("tripo"), meshy: configured("meshy"), skybox: configured("blockade") }, nvidia: nvReady(), nvUse: nvReady() ? nvCfg().use : null, nvDown: nvReady() ? ((d) => (Object.keys(d).length ? d : null))(Object.fromEntries(["video", "image", "image2", "edit", "3d"].filter((t) => nvDown176(t)).map((t) => [t, true]))) : null, nvI2v: !!nvI2v181(), minimax183: { voice: mmOn183("voice"), image: mmOn183("image"), music: mmOn183("music"), video: mmOn183("video") }, mmOnly240: mmOnly240(), bd241: bdOn241(), billing: enabledPayments().length > 0 }
}));

// Uploads (start frames, references, exports, music…)
// v195: an upload keeps its extension only when it is a media/data kind the site works with; anything else (a page, a script, an unknown kind) is stored as .bin
const UP_EXT195 = new Set(".png .jpg .jpeg .webp .gif .avif .heic .heif .bmp .tif .tiff .svg .mp4 .webm .mov .m4v .mkv .avi .mpg .mpeg .3gp .ogv .mp3 .wav .m4a .aac .ogg .oga .opus .flac .weba .aif .aiff .wma .glb .gltf .obj .fbx .stl .ply .usdz .splat .spz .ksplat .json .srt .vtt .ass .ssa .txt .csv .tsv .md .pdf .zip .cube .3dl .lottie .ttf .otf .woff .woff2 .bin".split(" "));
const upExt195 = (name) => { const e = path.extname(String(name || "")).toLowerCase(); return UP_EXT195.has(e) ? e : ".bin"; };
const upload = multer({ storage: multer.diskStorage({ destination: MEDIA_DIR, filename: (_, f, cb) => cb(null, uid() + upExt195(f.originalname)) }), limits: { fileSize: 1024 * 1024 * 1024, files: 1 } });
// v231: uploads are counted per account (files an hour, bytes a day) so one account can't fill the disk; staff are not limited
const UP231 = new Map(), UP_FILES231 = +process.env.UPLOAD_FILES_HOUR || 300, UP_BYTES231 = (+process.env.UPLOAD_GB_DAY || 20) * 1024 ** 3;
const upKeep231 = (uidv) => { const now = Date.now(), r = (UP231.get(uidv) || []).filter((x) => now - x.t < 864e5); UP231.set(uidv, r); return r; };
const upGate231 = (req, res, next) => { if (isStaff(req.user)) return next(); const r = upKeep231(req.user.uid), hour = r.filter((x) => Date.now() - x.t < 3600e3).length;
  if (hour >= UP_FILES231) return res.status(429).json({ error: "Too many uploads in the last hour — try again a little later.", errorAr: "رفعت ملفات كثيرة في الساعة الأخيرة — حاول بعد قليل." }); next(); };
app.post("/v1/uploads", requireUser, upGate231, upload.single("file"), wrap(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "No file was sent.", errorAr: "لم يُرسل أي ملف." });
  // v357: the same bytes this account already uploaded → the earlier address, no second copy
  const same = await sameUpload357(req.user.uid, req.file.path, req.file.size);
  if (same.name) { try { fs.unlinkSync(req.file.path); } catch { /* */ } return res.json({ url: publicUrl(same.name), same: true }); }
  if (!isStaff(req.user)) { const r = upKeep231(req.user.uid), bytes = r.reduce((s, x) => s + x.b, 0) + req.file.size;
    if (bytes > UP_BYTES231) { try { fs.unlinkSync(req.file.path); } catch { /* */ } return res.status(429).json({ error: "You've uploaded a lot today — the daily limit is reached. It resets within 24 hours.", errorAr: "وصلت إلى حد الرفع اليومي — يتجدد خلال 24 ساعة." }); }
    r.push({ t: Date.now(), b: req.file.size }); }
  noteUpload(req.user.uid, req.file.filename); noteHash357(req.user.uid, same.hash, req.file.filename); res.json({ url: publicUrl(req.file.filename) }); }));   // (v125: noted on the account, so Delete my account removes it)
// v125: Delete my account — the customer, by themselves, with a typed confirmation (lib/account125.js)
app.post("/v1/me/delete", requireUser, wrap(async (req, res) => { if (req.user.viaToken) throw Object.assign(new Error("An account can only be deleted from the site, not through a connection."), { code: 403, errorAr: "لا يُحذف الحساب إلا من الموقع، لا عبر اتصال." }); res.json({ ok: true, ...(await deleteAccount(req.user.uid, req.body?.confirm)) }); }));

// Generation jobs → provider adapters
app.post("/v1/jobs", requireUser, wrap(async (req, res) => res.json(publicJob(await createJob(req.user, req.body), isStaff(req.user)))));
// v95: a result still on the engine's own link is copied here, so the page can read it (the user's own finished job only)
app.post("/v1/jobs/:id/keep", requireUser, wrap(async (req, res) => {
  const j = user(req.user.uid).jobs[req.params.id]; if (!j || j.status !== "done" || !j.url) return res.status(404).json({ error: "Not found" });
  if (/^https?:\/\//.test(j.url) && !localPath(j.url)) { try { j.url = (await download(j.url, null, { tries: 2, timeoutMs: 60000 })).url; save(); } catch (e) { return res.status(502).json({ error: "The result couldn't be copied here: " + e.message }); } }
  res.json({ url: j.url });
}));
// v124: the state of several jobs in one answer — an open page asks once for all its jobs instead of once for each (max 50)
app.get("/v1/jobs/live", requireUser, (req, res) => { const st = isStaff(req.user), mine = user(req.user.uid).jobs, ids = String(req.query.ids || "").split(",").map((x) => x.trim()).filter(Boolean).slice(0, 50);
  res.json({ jobs: Object.fromEntries(ids.map((id) => [id, mine[id] ? publicJob(mine[id], st) : null])) }); });
app.get("/v1/jobs/:id", requireUser, (req, res) => { const j = user(req.user.uid).jobs[req.params.id]; j ? res.json(publicJob(j, isStaff(req.user))) : res.status(404).json({ error: "Not found" }); });

// AI text
app.post("/v1/analyze-site", requireUser, wrap(async (req, res) => { if (!llmConfigured()) throw Object.assign(new Error("Add LLM_API_KEY (Claude or Qwen) to enable analysis"), { code: 501 }); res.json(await analyzeSite(req.body)); }));
app.post("/v1/llm/json", requireUser, wrap(async (req, res) => {
  if (!llmConfigured()) throw Object.assign(new Error("Add LLM_API_KEY (Claude or Qwen)"), { code: 501 });
  const tier = ["quick", "default", "complex"].includes(req.body.tier) ? req.body.tier : "default";
  const cost = TEXT_PRICE[tier]; if (cost) charge(req.user.uid, cost, "AI text · " + (req.body.task || tier));
  const images = (Array.isArray(req.body.images) ? req.body.images : []).filter((d) => typeof d === "string" && d.startsWith("data:image/") && d.length < 8e6).slice(0, 2);
  res.json(await llmJson(String(req.body.prompt || "").slice(0, 30000), { maxTokens: tier === "complex" ? 8000 : 6000, tier, images, provider: req.body.provider, ...(req.body.task === "motion studio" ? { firstMs: Number(process.env.LLM_FIRST_MS) || 15000 } : {}) }));
}));

// Shared interface translations (public: the marketing page is translated before sign-in; no credits used)
app.get("/v1/ui-t/:lang", (req, res) => { const l = uiLang(req.params.lang); if (!l) return res.status(404).json({ error: "Unknown language" }); res.set("Cache-Control", "public, max-age=300"); res.json({ t: uiDict(l) }); });
app.post("/v1/ui-t/:lang", wrap(async (req, res) => {
  const l = uiLang(req.params.lang); if (!l) throw Object.assign(new Error("Unknown language"), { code: 404 });
  if (!rateOk(req.ip)) throw Object.assign(new Error("Too many translation requests — try again in a few minutes"), { code: 429 });
  res.json({ t: await uiTranslate(l, req.body && req.body.strings) });
}));

// the text AI test (which provider and model answer) is for the owner only — customers never see provider names
// v176: Admin → AI providers → NVIDIA AI → Check NVIDIA engines (an empty request to each engine: nothing is made or spent)
app.post("/v1/admin/nvidia/check", requireUser, requireAdmin("providers.manage"), wrap(async (req, res) => res.json(await nvCheck176())));
// v183: MiniMax — what it is used for (voices · pictures · music, each on unless switched off) and the free check of the key
// v272: nooi Auto's two engines — the owner names them (empty = the first one that is on and connected, from the lists in lib/auto272.js)
app.get("/v1/admin/auto272", requireUser, requireAdmin("providers.manage"), (req, res) => { const st = platform().auto272 || {}; res.json({ strong: st.strong || "", light: st.light || "", now: autoTiers272(), strongList: STRONG272, lightList: LIGHT272 }); });
app.put("/v1/admin/auto272", requireUser, requireAdmin("providers.manage"), (req, res) => { const b = req.body || {}, st = (platform().auto272 = platform().auto272 || {}), ok = (v) => typeof v === "string" && /^[a-z0-9]{0,24}$/.test(v);
  for (const k of ["strong", "light"]) if (k in b) { if (!ok(b[k])) return res.status(400).json({ error: "Unknown model" }); if (b[k]) st[k] = b[k]; else delete st[k]; }
  save(); res.json({ strong: st.strong || "", light: st.light || "", now: autoTiers272() }); });
app.get("/v1/admin/minimax183", requireUser, requireAdmin("providers.manage"), (req, res) => { const m = mmState183(); res.json({ keySet: configured("minimax"), region: mmRegion183(), all: mmAll237(), only: mmOnly240(), onlyEnv: mmOnlyEnv240(), engineKey: !!cfg("kie").apiKey, allEnv: /^(1|true|on|yes)$/i.test(String(process.env.MINIMAX_ALL || "")), voice: m.voice !== false, image: m.image !== false, music: m.music !== false, video: m.video !== false, watch: m.watch !== false, voices: (m.voices || []).length, checked: m.checked || 0, status: (platform().status || {}).minimax || null }); });
app.put("/v1/admin/minimax183", requireUser, requireAdmin("providers.manage"), (req, res) => { const m = mmState183(), b = req.body || {}; for (const k of ["voice", "image", "music", "video", "watch"]) if (typeof b[k] === "boolean") m[k] = b[k]; if (typeof b.all === "boolean") m.all = b.all; if (typeof b.only === "boolean") m.only = b.only; save();
  audit(req, "MiniMax used for: " + (m.only ? "ONLY MiniMax (the AI engine off) · " : "") + (m.all ? "everything it can make · " : "") + ["voice", "image", "music", "video", "watch"].filter((k) => m[k] !== false).join(", ")); res.json({ ok: true, all: mmAll237(), only: mmOnly240(), voice: m.voice !== false, image: m.image !== false, music: m.music !== false, video: m.video !== false, watch: m.watch !== false }); });
app.post("/v1/admin/minimax183/check", requireUser, requireAdmin("providers.manage"), wrap(async (req, res) => { const { testProvider } = await import("./lib/health.js"); const st = await testProvider("minimax"); res.json({ ...st, voices: (mmState183().voices || []).length }); }));
app.get("/v1/llm/test", requireUser, requireAdmin("providers.manage"), wrap(async (req, res) => {
  if (!llmConfigured()) throw Object.assign(new Error("The text AI isn't connected yet — add it in Admin → Connections."), { code: 501 });
  const t0 = Date.now(); const reply = await llm("Reply with exactly: OK", { maxTokens: 20, timeoutMs: 30000 });
  res.json({ ok: true, reply: reply.trim(), ms: Date.now() - t0, ...llmInfo() });
}));

// ---- Billing
app.get("/v1/billing", requireUser, (req, res) => { const u = user(req.user.uid); const staff = isStaff(req.user); const plan = staff ? "studio" : planOf(u); res.json({ free: freeCredits(), cid: u.cid, credits: balance(req.user.uid), plan, staff, limits: LIMITS[plan], planUntil: u.planUntil || null, ledger: (u.ledger || []).slice(0, 50) }); });

// Branded sign-in email: the server makes the Firebase sign-in link and sends it with the nooi.ai design.
// Public (people aren't signed in yet) → rate-limited per IP and per address. 501 = not set up → the browser
// falls back to Firebase's own email.
const linkHits = new Map();
const tooMany = (key, max) => { const now = Date.now(), h = linkHits.get(key) || []; const recent = h.filter((t) => now - t < 3600e3); recent.push(now); linkHits.set(key, recent); if (linkHits.size > 5000) linkHits.clear(); return recent.length > max; };
// 6-digit email code (needs FIREBASE_SERVICE_ACCOUNT + an email provider). The code is typed on the same page,
// so sign-in never depends on which browser opens the email.
const emailOf = (req) => { const e = String(req.body?.email || "").trim().toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) || e.length > 200) throw Object.assign(new Error("Enter a valid email address"), { code: 400 }); return e; };
app.post("/v1/auth/email-code", wrap(async (req, res) => {
  const email = emailOf(req), lang = req.body?.lang === "ar" ? "ar" : "en";
  if (!canSendSignInLinks() || !emailConfigured()) throw Object.assign(new Error("Email codes are not set up"), { code: 501 });
  if (tooMany("ip:" + req.ip, 10) || tooMany("em:" + email, 5)) throw Object.assign(new Error("Too many requests — try again later"), { code: 429 });
  const base = (process.env.PUBLIC_BASE_URL || `${req.protocol}://${req.get("host")}`).replace(/\/$/, "");
  const m = renderEmail("signin", { lang, code: newCode(email), base });
  await sendEmail({ to: email, subject: m.subject, text: m.text, html: m.html });
  res.json({ sent: true });
}));
app.post("/v1/auth/email-verify", wrap(async (req, res) => {
  const email = emailOf(req);
  if (tooMany("vip:" + req.ip, 40)) throw Object.assign(new Error("Too many requests — try again later"), { code: 429 });
  const r = checkCode(email, String(req.body?.code || "").replace(/\D/g, ""));
  if (r !== "ok") throw Object.assign(new Error({ wrong: "Wrong code", expired: "Code expired", locked: "Too many attempts" }[r]), { code: 400, reason: r });
  res.json({ token: await customTokenForEmail(email) });
}));
app.post("/v1/auth/email-link", wrap(async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase(), lang = req.body?.lang === "ar" ? "ar" : "en";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 200) throw Object.assign(new Error("Enter a valid email address"), { code: 400 });
  if (!canSendSignInLinks() || !emailConfigured()) throw Object.assign(new Error("Branded sign-in email is not set up"), { code: 501 });
  if (tooMany("ip:" + req.ip, 10) || tooMany("em:" + email, 5)) throw Object.assign(new Error("Too many requests — try again later"), { code: 429 });
  const base = (process.env.PUBLIC_BASE_URL || `${req.protocol}://${req.get("host")}`).replace(/\/$/, "");
  const link = await signInLink(email, `${base}/?e=${encodeURIComponent(email)}`);
  const m = renderEmail("signin", { lang, link, base });
  await sendEmail({ to: email, subject: m.subject, text: m.text, html: m.html });
  res.json({ sent: true });
}));
app.post("/v1/billing/checkout", requireUser, wrap(async (req, res) => {
  if (!featureOn("payments")) throw Object.assign(new Error("Payments are paused"), { code: 403 });
  const name = providerName(req.body.provider); const P = provider(req.body.provider); if (!P) throw Object.assign(new Error("Payments are not connected yet"), { code: 501 });
  const c = startCheckout(req.user.uid, req.body.annual && CATALOG[req.body.item + "_y"] ? req.body.item + "_y" : req.body.item, name === "paypal" ? "USD" : req.body.currency, req.body.coupon, { gift: req.body.gift, email: req.user.email });
  const r = await P.create({ ...c, email: req.user.email });
  const pay = user(req.user.uid).payments[c.ref]; pay.providerId = r.id; pay.provider = name; save(); res.json(r.url ? { url: r.url } : { airwallex: r.airwallex });
}));
app.get("/v1/billing/return", wrap(async (req, res) => {
  const ref = String(req.query.ref || ""); const owner = findPayment(ref); if (!owner) return res.redirect("/#account");
  const p = user(owner).payments[ref]; try { await finishCheckout(owner, ref, req.query.id || p.providerId); } catch (e) { console.warn("payment", e.message); }
  const pd = user(owner).payments[ref]; res.redirect("/?paid=" + (pd.status === "paid" ? "1" : "0") + (pd.giftCode ? "&gift=" + encodeURIComponent(pd.giftCode) : "") + (pd.invoice ? "&inv=" + encodeURIComponent(pd.invoice) : "") + (pd.giftCode ? "#wallet" : "#account"));
}));
// v190: Moyasar also POSTs the paid invoice to its callback_url (the address above) from its own servers — that only asks for the
// same check of the payment this server made for the order, so it needs no secret; it answers at once
app.post("/v1/billing/return", wrap(async (req, res) => {
  const ref = String(req.query.ref || ""), owner = ref && findPayment(ref); res.json({ received: true }); if (!owner) return;
  try { await finishCheckout(owner, ref); } catch (e) { console.warn("payment callback", e.message); }
}));
app.post("/v1/billing/webhook/:provider", wrap(async (req, res) => {
  // Never trust the webhook body: we re-fetch the payment from the provider before crediting — always the payment this server made
  // for the order (v189), so a forged or replayed webhook can't pay an order with another payment.
  const b = req.body || {}, prov = String(req.params.provider || "");
  // v189/v191: each provider's own signature when the owner saved what it needs (Moyasar's secret token, Stripe's signing secret,
  // Airwallex's webhook secret, PayPal's webhook ID — lib/webhook191.js); a notice that fails it is refused and shown in Admin
  const chk = await checkHook191(prov, req);
  if (!chk.ok) { console.warn("webhook " + prov + ": the signature didn't match"); hookSeen190(prov, false); return res.status(401).json({ error: "Wrong signature" }); }
  hookSeen190(prov, true, b.type || b.event_type || b.name, chk.checked);
  const R = b.resource || {}, O = b.data?.object || {};   // (PayPal: resource — the order, or a capture of it; Airwallex/Stripe: data.object)
  const id = b.id || b.data?.id || O.id; let ref = b.reference?.transaction || b.metadata?.ref || b.data?.metadata?.ref || O.client_reference_id || O.merchant_order_id || O.metadata?.ref || R.custom_id || R.purchase_units?.[0]?.custom_id;
  let owner = ref && findPayment(ref);
  if (!owner) { const hit = findByProviderId(b.data?.invoice_id) || findByProviderId(b.data?.id) || findByProviderId(O.id) || findByProviderId(R.supplementary_data?.related_ids?.order_id) || findByProviderId(R.id) || findByProviderId(id); if (hit) [owner, ref] = hit; }   // (Moyasar: the invoice the payment was made on; PayPal: the order a capture belongs to)
  res.json({ received: true });   // (answered at once — the provider waits for nothing)
  if (!owner) return;
  try { await finishCheckout(owner, ref); if (/refund|void/i.test(String(b.type || b.event || b.event_type || b.name || b.data?.status || ""))) await checkRefund189(owner, ref); } catch (e) { console.warn("webhook", e.message); }
}));
app.get("/v1/billing/catalog", (_, res) => res.json(CATALOG));

app.use("/v1/admin", (req, res, next) => (req.method === "GET" || req.method === "HEAD" ? next() : requireUser(req, res, () => stepGate200(req, res, next))));   // (v200: step-up for admin changes)
registerGuard200(app); registerClientErrors289(app); registerMonitor291(app); registerAdmin(app, requireUser); registerCollab196(app, requireUser); registerProjects139(app, requireUser);   // (v196: team review routes first — a member's GET/PUT of a shared project is answered there, the owner's fall through)
registerSlideshow(app, requireUser);
registerPhysics(app, requireUser);
// admin: engine cost per model → credits charged → margin; costs and margin are editable (prices recompute)
const PR_NAMES = { ...modelNames(), worldlabs: "3D world · World Labs (Marble)", voice: "Voice", music: "Music", sfx: "Sound effect", bg: "Background removal", finish: "Upscale", lipsync: "Lip-sync avatar", locstt: "Speech-to-text · per min", loctr: "Dubbing translation · per min", loctts: "Natural voices · per min", locel: "ElevenLabs Dubbing · per min", loccamb: "CAMB.AI dubbing · per min", locnv: "NVIDIA Content Localization · per min" };
const pricingRows = () => Object.entries(ENGINE_COST).flatMap(([g, m]) => Object.keys(m).map((id) => { const cost = engineCost(g, id), credits = basePrice(g, id), rev = credits * CREDIT_FLOOR_USD;
  return { id, group: g, name: PR_NAMES[id] || id, cost: +cost.toFixed(4), credits, override: platform().prices?.[id] != null, margin: cost ? Math.round((rev / cost - 1) * 100) : 0 }; }).sort((a, b) => b.credits - a.credits));   // strongest (most credits) first
// v109: how busy the server is and where the time of the last jobs went (Admin → Overview → Speed)
app.get("/v1/admin/speed", requireUser, async (req, res) => { if (!isStaff(req.user)) return res.status(403).json({ error: "Not allowed" }); try { res.json(await speedAdvice()); } catch (e) { res.status(500).json({ error: e.message }); } });   // (v110: with what slows jobs, in words)
app.post("/v1/admin/speed/swapres", requireUser, requireAdmin("providers.manage"), (req, res) => { try { res.json({ swapRes: setSwapRes(String(req.body?.res || "").toUpperCase() === "768P" ? "768P" : "2K") }); } catch (e) { res.status(e.code || 500).json({ error: e.message }); } });   // v112: Replace the person 2K / 768P
app.post("/v1/admin/speed/swapengine", requireUser, requireAdmin("providers.manage"), (req, res) => { try { res.json({ swapEngine: setSwapEngine(String(req.body?.engine || "").toLowerCase()) }); } catch (e) { res.status(e.code || 500).json({ error: e.message }); } });   // v114: Seedance 2.0 / MiniMax H3
app.post("/v1/admin/speed/hold154", requireUser, requireAdmin("providers.manage"), (req, res) => { try { res.json({ hold154: setHold154(req.body?.on !== false) }); } catch (e) { res.status(e.code || 500).json({ error: e.message }); } });   // v154: the swap holds to the end
app.post("/v1/admin/speed/pace", requireUser, requireAdmin("providers.manage"), (req, res) => { try { const p = setPace(String(req.body?.engine || "kie"), req.body?.pace); res.json({ pace: p ? p.n + "/" + p.per / 1000 : null }); } catch (e) { res.status(e.code || 500).json({ error: e.message }); } });   // v124: the engine's limit (after its support raised it)
app.post("/v1/admin/speed/lipsengine", requireUser, requireAdmin("providers.manage"), (req, res) => { try { res.json({ lipsEngine: setLipsEngine(String(req.body?.engine || "").toLowerCase()) }); } catch (e) { res.status(e.code || 500).json({ error: e.message }); } });   // v117: Volcengine / Sync Lipsync 2 Pro
app.post("/v1/admin/speed/look", requireUser, requireAdmin("providers.manage"), (req, res) => { try { res.json(setLookBy(String(req.body?.by || ""))); } catch (e) { res.status(e.code || 500).json({ error: e.message }); } });   // v129: the text AI look — Claude or the site's text AI
app.get("/v1/admin/safety", requireUser, (req, res) => { if (!isStaff(req.user)) return res.status(403).json({ error: "Not allowed" }); res.json(safetyInfo()); });   // v126: the content check (every language, pictures)
app.post("/v1/admin/safety", requireUser, requireAdmin("features.manage"), (req, res) => { try { setSafety(req.body || {}); res.json(safetyInfo()); } catch (e) { res.status(e.code || 500).json({ error: e.message }); } });
app.get("/v1/admin/labels", requireUser, async (req, res) => { if (!isStaff(req.user)) return res.status(403).json({ error: "Not allowed" }); res.json(await labelInfo()); });   // v127: content credentials
app.post("/v1/admin/labels", requireUser, requireAdmin("features.manage"), async (req, res) => { try { res.json(await setLabels(req.body || {})); } catch (e) { res.status(e.code || 500).json({ error: e.message, errorAr: e.errorAr }); } });
app.get("/v1/me/aimark", requireUser, (req, res) => res.json({ on: user(req.user.uid).aiMark127 === true }));   // v127: the customer's own "Made with AI" mark
app.post("/v1/me/aimark", requireUser, (req, res) => res.json(setAiMark(req.user.uid, req.body?.on)));
app.get("/v1/admin/pricing", requireUser, (req, res) => { if (!isStaff(req.user)) return res.status(403).json({ error: "Not allowed" }); res.json({ rows: pricingRows(), factor: priceFactor(), floor: CREDIT_FLOOR_USD }); });
app.put("/v1/admin/pricing", requireUser, (req, res) => { if (!isStaff(req.user)) return res.status(403).json({ error: "Not allowed" });
  const st = platform(), b = req.body || {}; st.costs = st.costs || {};
  for (const [id, v] of Object.entries(b.costs || {})) { const n = +v; if (Object.values(ENGINE_COST).some((m) => id in m) && n >= 0 && n < 50) st.costs[id] = n; }
  if (b.factor != null) { const f = +b.factor; if (f >= 1 && f <= 10) st.priceFactor = f; }
  save(); res.json({ rows: pricingRows(), factor: priceFactor(), floor: CREDIT_FLOOR_USD }); });
// the engine calls back when a job is ready → check it now (the body is never trusted; we poll the job ourselves)
app.post("/v1/engine/cb/:id/:sig", (req, res) => { if (req.params.sig === cbSig(req.params.id)) { const f = findJob(req.params.id); if (f) { engineCall387(f[1], req.body); pollOne(f[0], f[1]); } } res.json({ ok: true }); });
registerScenes(app);
registerLearn(app);
registerVss(app);
registerLocalize(app); registerVoice327(app, requireUser); registerVoice373(app, requireUser);
registerAgents(app);
registerMotion(app);
registerSketch(app);
registerWorld(app); registerWorld287(app, requireUser);
registerV88(app, requireUser); registerSmall386(app); startKeepMedia(); startBucket388(); authHooks182.files = bucketFor; registerScrub131(app, requireUser); registerEdit145(app, requireUser); registerProxy196(app, requireUser); registerExport202(app);
registerEdit147(app, requireUser);
registerEdit148(app, requireUser); registerStudio371(app, requireUser); registerStock378(app, requireUser); registerReview378(app, requireUser); registerFilm395(app, requireUser); registerMarket416(app, requireUser); registerMusic416(app, requireUser); registerRoom380(app, requireUser, ownFile380); registerSkills378(app); registerEdit149(app, requireUser, isStaff); registerCaptions169(app, requireUser, isStaff); registerMotion150(app, requireUser);
registerIngest(app);
registerExplore(app); registerExplore200(app); registerSocial204(app); registerShowcase(app); registerCast273(app); registerCastViews366(app); registerGifts(app); registerInvoices(app); registerRefer173(app); registerLaunch182(app, requireUser);
registerExamples365(app);   // (v365) the moving examples of the options
registerDownload187(app, requireUser);   // v187: the Download menu — MP4, MP3 (when there is sound), a PNG of a frame
registerMoyasar190(app, requireUser, requireAdmin, audit, wrap);   // v190: GET /v1/admin/pay190/moyasar · POST …/webhook · …/ip · …/mark
registerSpace188(app, requireUser, isStaff);   // v188: GET /v1/admin/space188 · POST /v1/admin/space188/free
// Low-latency voice preview (ElevenLabs stream, key never leaves the server)
app.post("/v1/tts/stream", requireUser, async (req, res) => { try { const { planOf } = await import("./lib/plans.js"); const plan = planOf(user(req.user.uid)); if (!["pro", "studio"].includes(plan)) return res.status(402).json({ error: "ElevenLabs voices start from the Pro plan" }); await streamTTS(res, req.body || {}); } catch (e) { if (!res.headersSent) res.status(502).json({ error: e.message }); } });
// Export: convert a browser WebM recording to MP4 (H.264/AAC) with ffmpeg
app.post("/v1/media/transcode", requireUser, express.raw({ type: ["video/webm", "application/octet-stream"], limit: "300mb" }), (req, res) => {
  // the editor's recording → the exact size of the chosen format (scaled + padded), with a proper duration; MP4 (H.264/AAC) or WebM (VP9/Opus)
  // + professional deliveries: ProRes 422 HQ (.mov), DNxHR HQ (.mxf), H.265 10-bit (.mp4), GIF, WAV 24-bit/48 kHz (audio only)
  const ev = (v) => { v = Math.round(+v || 0); return v >= 16 && v <= 4096 ? v - (v % 2) : 0; }, W = ev(req.query.w), H = ev(req.query.h), F = String(req.query.fmt || "mp4");
  const fps = [24, 25, 30, 50, 60].includes(+req.query.fps) ? +req.query.fps : 30;
  const PRESET = { mp4: [".mp4", ["-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart"]],
    webm: [".v.webm", ["-c:v", "libvpx-vp9", "-deadline", "realtime", "-cpu-used", "8", "-b:v", "6M", "-c:a", "libopus"]],
    prores: [".mov", ["-c:v", "prores_ks", "-profile:v", "3", "-pix_fmt", "yuv422p10le", "-vendor", "apl0", "-c:a", "pcm_s24le", "-ar", "48000"]],
    dnxhr: [".mxf", ["-c:v", "dnxhd", "-profile:v", "dnxhr_hq", "-pix_fmt", "yuv422p", "-c:a", "pcm_s24le", "-ar", "48000", "-f", "mxf"]],
    hevc: [".hevc.mp4", ["-c:v", "libx265", "-preset", "fast", "-crf", "22", "-pix_fmt", "yuv420p10le", "-tag:v", "hvc1", "-x265-params", "log-level=error", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart"]],
    gif: [".gif", null], wav: [".wav", null] };
  if (!PRESET[F]) return res.status(400).json({ error: "Unknown format" });
  const inp = saveBuffer(req.body, ".webm"), ext = PRESET[F][0], outName = inp.name.replace(/\.webm$/, ext), out = inp.file.replace(/\.webm$/, ext);
  const fit = W && H ? `scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1` : "";
  const args = F === "wav" ? ["-y", "-i", inp.file, "-vn", "-c:a", "pcm_s24le", "-ar", "48000", out]
    : F === "gif" ? ["-y", "-i", inp.file, "-vf", `fps=12,scale=${Math.min(W || 540, 720)}:-2:flags=lanczos,split[a][b];[a]palettegen=max_colors=160[p];[b][p]paletteuse=dither=sierra2_4a`, out]
    : ["-y", "-i", inp.file, ...range202(req.query), ...(fit ? ["-vf", fit] : []), "-r", String(fps), ...PRESET[F][1], out];   // (v202: a=…&b=… exports only that part)
  // v119: a recording that is already H.264 at the format's exact size (the browser recorded MP4 at full size) is only
  // re-packed into a proper MP4 — about a second, whatever the server — instead of being made again frame by frame
  const t0 = Date.now(), probe = spawn(process.env.FFPROBE_PATH || "ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=codec_name,width,height:format=duration", "-of", "json", inp.file]); let pj = "";
  probe.stdout.on("data", (d) => (pj += d)); probe.on("error", () => go(null)); probe.on("close", () => { let v = null; try { v = JSON.parse(pj); } catch {} go(v); });
  function go(v) {
    const st = v?.streams?.[0] || {}, secs = +v?.format?.duration || 0, copy = F === "mp4" && st.codec_name === "h264" && (!W || (st.width === W && st.height === H)) && !range202(req.query).length;
    const a = copy ? ["-y", "-i", inp.file, "-map", "0:v:0", "-map", "0:a:0?", "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", out] : args;
    const p = spawn(process.env.FFMPEG_PATH || "ffmpeg", a);
    p.on("error", (e) => res.status(500).json({ error: "ffmpeg: " + e.message }));
    p.on("close", (code) => { if (code === 0) noteExport({ ms: Date.now() - t0, secs: Math.round(secs * 10) / 10, fmt: F, w: W || st.width || 0, h: H || st.height || 0, copy });
      if (code !== 0) return res.status(500).json({ error: "ffmpeg exited " + code });
      // v127: an MP4 / MOV export carries content credentials ("edited on nooi.ai, may contain media made with AI")
      labelExport(out).then((cr) => res.json({ url: (process.env.PUBLIC_BASE_URL || "").replace(/\/$/, "") + "/media/" + outName, copy, ms: Date.now() - t0, credentials: cr === "signed" })); });
  }
});
// what a delivered file really is (codec, size, frame rate, duration, audio) — the editor's render check reads it for pro formats
app.post("/v1/media/probe", requireUser, (req, res) => {
  const name = path.basename(String((req.body && req.body.url) || "").split("?")[0]); const file = path.join(MEDIA_DIR, name);
  if (!name || !fs.existsSync(file)) return res.status(404).json({ error: "Not found" });
  const p = spawn(process.env.FFPROBE_PATH || "ffprobe", ["-v", "error", "-print_format", "json", "-show_streams", "-show_format", file]); let out = "";
  p.stdout.on("data", (d) => (out += d)); p.on("error", (e) => res.status(500).json({ error: "ffprobe: " + e.message }));
  p.on("close", (code) => { if (code !== 0) return res.status(500).json({ error: "ffprobe exited " + code }); try { const j = JSON.parse(out), v = (j.streams || []).find((x) => x.codec_type === "video"), a = (j.streams || []).find((x) => x.codec_type === "audio"), fr = v && v.r_frame_rate ? v.r_frame_rate.split("/") : null;
    res.json({ duration: +(j.format && j.format.duration) || 0, format: j.format && j.format.format_name, video: v ? { codec: v.codec_name, profile: v.profile || "", width: v.width, height: v.height, pix: v.pix_fmt, fps: fr ? Math.round((+fr[0] / (+fr[1] || 1)) * 100) / 100 : 0 } : null, audio: a ? { codec: a.codec_name, rate: +a.sample_rate, channels: a.channels, bits: a.bits_per_raw_sample || a.bits_per_sample || 0 } : null }); } catch (e) { res.status(500).json({ error: "probe parse" }); } });
});
setInterval(() => { if (process.env.NOOI_STAGE !== "1") testAll().catch(() => {}); }, 15 * 60e3);   // (v110: the live site checks; not the preview copy too)

// ---- API tokens (MCP, Blender, Unity)
app.get("/v1/tokens", requireUser, (req, res) => res.json({ tokens: listTokens(req.user.uid) }));
app.post("/v1/tokens", requireUser, (req, res) => { if (req.user.viaToken) return res.status(403).json({ error: "Create tokens from the app" }); if (!LIMITS[planOf(user(req.user.uid))].api) return res.status(402).json({ error: "API & MCP access is part of the Studio plan" }); res.json({ token: createToken(req.user.uid, req.body.name) }); });
// a connection's rules (read-only, daily limit, approve its posts) — changed from the app only, never by a connection itself
app.put("/v1/tokens/:id", requireUser, (req, res) => { if (req.user.viaToken) return res.status(403).json({ error: "Change connections from the app" }); const k = updateToken(req.user.uid, req.params.id, req.body || {}); k ? res.json({ ok: true, token: listTokens(req.user.uid).find((t) => t.id === k.id) }) : res.status(404).json({ error: "Not found" }); });
app.delete("/v1/tokens/:id", requireUser, (req, res) => { revokeToken(req.user.uid, req.params.id); res.json({ ok: true }); });

// ---- Assets & jobs list (library sync, Blender/Unity)
app.get("/v1/jobs", requireUser, (req, res) => { const L = Object.values(user(req.user.uid).jobs).sort((a, b) => b.created - a.created), ex = L.filter(isExample378);   // (v378: the clips the site shows as examples were made in the owner's account — they no longer push his own work out of the last 100)
  res.json({ jobs: L.filter((j) => !isExample378(j)).slice(0, 100).map((j) => publicJob(j, isStaff(req.user))), ...(ex.length ? { examples: ex.map((j) => ({ id: j.id, kind: j.kind, title: j.title, url: j.url, created: j.created })) } : {}) }); });   // (v175: map(publicJob) passed the index as "staff" — every job after the first showed the engine's details to customers)
app.get("/v1/assets", requireUser, (req, res) => { const k = req.query.kind; res.json({ assets: Object.values(user(req.user.uid).jobs).filter((j) => j.status === "done" && j.url && (!k || j.kind === k)).sort((a, b) => b.created - a.created).slice(0, 100).map((j) => ({ id: j.id, kind: j.kind, title: j.title, url: j.url })) }); });
// v231: only a 3D model the person uploaded themselves becomes a library item here (it was any address and any kind — a way to
// pass another person's file, or an outside address, to the AI tools as one's own finished video)
app.post("/v1/assets", requireUser, (req, res) => { const U = user(req.user.uid), b = req.body || {}, pub0 = (process.env.PUBLIC_BASE_URL || "").replace(/\/$/, "");
  const url = String(b.url || "").replace(pub0, "").replace(/^https?:\/\/[^/]+(?=\/media\/)/, ""), name = path.basename(url);
  if ((b.kind || "3d") !== "3d") return res.status(400).json({ error: "Only 3D models can be added here.", errorAr: "يمكن إضافة النماذج ثلاثية الأبعاد فقط هنا." });
  if (!/^\/media\/[A-Za-z0-9._-]+$/.test(url) || !(U.uploads || []).includes(name) || !fs.existsSync(path.join(MEDIA_DIR, name))) return res.status(400).json({ error: "Only a file you uploaded can be added.", errorAr: "يمكن إضافة ملف رفعته أنت فقط." });
  const id = uid(); U.jobs[id] = { id, kind: "3d", status: "done", progress: 1, url, title: String(b.title || "Imported").slice(0, 80), created: Date.now(), payload: {} }; save(); res.json({ id }); });
// v140: a clip you uploaded to the editor becomes one of your videos (or pictures) on the server, so the AI tools — extend, edit with
// words, replace things, voices & sound, dubbing — can work on it. Only a file you uploaded yourself; the same file gives the same one back.
app.post("/v1/clips140", requireUser, (req, res) => {
  const U = user(req.user.uid), b = req.body || {}, pub0 = (process.env.PUBLIC_BASE_URL || "").replace(/\/$/, "");
  const url = String(b.url || "").replace(pub0, "").replace(/^https?:\/\/[^/]+(?=\/media\/)/, ""), name = path.basename(url);
  if (!/^\/media\/[A-Za-z0-9._-]+$/.test(url) || !(U.uploads || []).includes(name) || !fs.existsSync(path.join(MEDIA_DIR, name)))
    return res.status(400).json({ error: "Only a clip you uploaded can be used here.", errorAr: "يمكن استخدام مقطع رفعته أنت فقط هنا." });
  const kind = /\.(png|jpe?g|webp|gif|avif)$/i.test(name) ? "image" : "video";
  let j = Object.values(U.jobs || {}).find((x) => x.clip140 && x.url === url && x.kind === kind);
  if (!j) { const id = uid(); j = U.jobs[id] = { id, kind, status: "done", progress: 1, url, title: String(b.title || "My clip").slice(0, 80), created: Date.now(), payload: { prompt: "" }, clip140: true, ...(+b.dur > 0 ? { dur: Math.round(+b.dur * 10) / 10 } : {}) }; save(); }
  res.json({ id: j.id, kind: j.kind, url: j.url, title: j.title, dur: j.dur || 0 });
});

// ---- Live AI sketch (realtime engine, credits per rendered frame) → lib/sketch.js

// ---- MCP endpoint (Claude · ChatGPT · Qwen · Cursor …). Auth: Bearer nooi_… or ?token=nooi_…
app.post("/mcp", async (req, res) => {
  const h = req.headers.authorization || ""; const t = h.startsWith("Bearer ") ? h.slice(7) : req.query.token;
  const u = userFromToken(t) || (String(t || "").startsWith("nooi_") ? null : await verify(t)); if (!u) return res.status(401).set("WWW-Authenticate", "Bearer").json({ jsonrpc: "2.0", id: null, error: { code: -32001, message: "Invalid or missing nooi.ai token" } });
  const g182 = gate182(u, { path: "/mcp" }); if (g182) return res.status(403).json({ jsonrpc: "2.0", id: null, error: { code: -32003, message: g182.error } });   // (v182: Coming soon — the team only)
  const body = req.body; const msgs = Array.isArray(body) ? body : [body];
  const all = () => Promise.all(msgs.map((m) => handleMcp(u.uid, m, u)));   // a connection's charges count toward its daily limit
  const out = (await (u.viaToken ? tokenCtx.run(u, all) : all())).filter(Boolean);
  if (!out.length) return res.status(202).end();
  res.json(Array.isArray(body) ? out : out[0]);
});
app.get("/mcp", (_, res) => res.status(405).set("Allow", "POST").end());

// Posts & scheduling
app.get("/v1/posts", requireUser, (req, res) => res.json({ posts: Object.values(user(req.user.uid).posts || {}).map((p) => ({ id: p.id, clientId: p.clientId, status: p.status, error: p.error || "", ...(p.errorAr ? { errorAr: p.errorAr } : {}), at: p.at, ...(p.status === "awaiting" ? { caption: p.caption, platforms: p.platforms, mediaUrl: p.mediaUrl, via: p.via || "api" } : {}) })) }));
// posts a connection (MCP / API token) scheduled wait for the owner: approve → scheduled, reject → removed. A connection can't approve.
app.post("/v1/posts/:id/:op(approve|reject)", requireUser, (req, res) => { if (req.user.viaToken) return res.status(403).json({ error: "Only you can approve posts, from the app" }); const U = user(req.user.uid), p = U.posts[req.params.id];
  if (!p || p.status !== "awaiting") return res.status(404).json({ error: "Not waiting for approval" }); if (req.params.op === "reject") delete U.posts[p.id]; else { p.status = "scheduled"; p.approved = Date.now(); if (!p.at) p.at = new Date().toISOString(); } save(); res.json({ ok: true, status: req.params.op === "reject" ? "removed" : "scheduled" }); });
app.post("/v1/posts", requireUser, wrap(async (req, res) => {
  const u = user(req.user.uid), b = req.body;
  let post = Object.values(u.posts).find((p) => p.clientId === b.id);
  if (!post) { post = { id: uid(), clientId: b.id }; u.posts[post.id] = post; }
  const wait = req.user.viaToken && tokenRules(tokenFor(req.user)).approvePosts && b.status !== "draft";   // a connection's post waits for the owner
  Object.assign(post, { title: b.title || "", caption: b.caption || "", hashtags: b.hashtags || "", platforms: b.platforms || [], format: b.format || "post", mediaUrl: b.mediaUrl || null, at: b.at || null, status: wait ? "awaiting" : b.publishNow ? "publishing" : b.status === "draft" ? "draft" : "scheduled", ...(wait ? { via: "api" } : {}), error: "", errorAr: "" });
  save(); if (b.publishNow && !wait) runPost(u, post).catch(() => {});
  res.json({ id: post.id, status: post.status });
}));
app.delete("/v1/posts/:id", requireUser, (req, res) => { delete user(req.user.uid).posts[req.params.id]; save(); res.json({ ok: true }); });

// Connected accounts (OAuth)
const pending = new Map();
app.get("/v1/accounts", requireUser, (req, res) => { const a = user(req.user.uid).accounts || {}; res.json({ accounts: Object.fromEntries(Object.keys(a).map((k) => [k, true])) }); });
app.get("/v1/oauth/:p/start", requireUser, (req, res) => {
  const key = OAUTH[req.params.p]?.alias || req.params.p, o = OAUTH[key];
  if (!o || !o.configured()) return res.status(501).send("This platform's app keys are not set on the server yet.");
  const state = uid(), pk = o.pkce ? pkcePair() : null;
  pending.set(state, { uid: req.user.uid, key, verifier: pk && pk.verifier, t: Date.now() });
  res.redirect(o.authUrl(state, pk && pk.challenge));
});
app.get("/v1/oauth/:p/callback", async (req, res) => {
  const st = pending.get(req.query.state); pending.delete(req.query.state);
  const done = (msg) => res.send(`<!doctype html><meta charset="utf-8"><body style="font-family:sans-serif;background:#060706;color:#eee;display:grid;place-items:center;height:100vh"><p>${msg}</p><script>setTimeout(()=>window.close(),1500)</script>`);
  if (!st || Date.now() - st.t > 15 * 60e3) return done("Session expired — try again.");
  try { Object.assign(user(st.uid).accounts, await OAUTH[st.key].exchange(req.query.code, st.verifier)); save(); done("✓ Connected. You can close this window."); }
  catch (e) { done("Connection failed: " + e.message); }
});
app.delete("/v1/oauth/:p", requireUser, (req, res) => { delete user(req.user.uid).accounts[req.params.p]; save(); res.json({ ok: true }); });

app.use(errorHandler291);   // (v291: a route that throws is noted and answered as JSON — the last handler, after every route)
const port = process.env.PORT || 8080;
setInterval(refillPlans, 6 * 3600e3); refillPlans();
const srv388 = app.listen(port, () => { UP388 = true; console.log(`nooi.ai Studio server → http://localhost:${port}`); }); proxyRenderUpgrade219(srv388); proxyForgeUpgrade388(srv388);
// v177: the free NVIDIA check (empty requests — nothing made or spent) 10 minutes after start and every 6 hours, so an engine
// NVIDIA closed to the key is known before a customer picks it
if (process.env.NV_AUTOCHECK !== "false") { const nvAuto = () => { if (nvReady()) nvCheck176().catch((e) => console.warn("NVIDIA check:", e.message)); };
  setTimeout(nvAuto, +process.env.NV_AUTOCHECK_MS || 600e3).unref(); setInterval(nvAuto, 6 * 3600e3).unref(); }
