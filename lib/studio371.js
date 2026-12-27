// v371: AI agents (Claude, ChatGPT and other MCP clients) build videos in nooi Studio, the new editor. An agent starts or opens a
// project kept on the user's account and sends lists of plain edits; each list is applied to the account's copy at once by the
// editor's own code (lib/studio371/core.mjs, made from studio/packages/editor-core by scripts/studio-agent.mjs) and kept beside the
// project, and an editor that has the project open makes the same edits on the screen a few seconds later — the user watches it
// being built and can undo any step. The open editor also draws exact frames for the agent, exports the video and carries out what
// the editor's own agents understand in words. Nothing here spends credits.
//   GET  /v1/studio371/poll?project=st…&after=N → {owned, seq, ops, want, idle, agent}      (the open editor, every few seconds)
//   POST /v1/studio371/answer {project, rid, …}                                             (its answer to a request)
import fs from "fs"; import path from "path"; import crypto from "crypto"; import vm from "vm"; import { spawn } from "child_process";
import { user, uid } from "./store.js"; import { MEDIA_DIR } from "./media.js";
import { getProject139, saveProject139, projDir139, HOOK139 } from "./projects139.js";
import * as C from "./studio371/core.mjs";
const HERE = path.dirname(new URL(import.meta.url).pathname), KEEP = 60, MAX_EDITS = 200;
const { graphics: GRAPHICS, groups: GROUPS } = JSON.parse(fs.readFileSync(path.join(HERE, "studio371/graphics.json"), "utf8"));
const SOUNDS = JSON.parse(fs.readFileSync(path.join(HERE, "../public/sfx368/index.json"), "utf8"));
const bad = (en, ar, code = 400) => Object.assign(new Error(en), { code, errorAr: ar || en }), r3 = (n) => Math.round(n * 1000) / 1000;
const base = () => (process.env.PUBLIC_BASE_URL || "").replace(/\/$/, ""), urlOf = (id) => `${base()}/studio/?project=${id}`;
const opsFile = (u, id) => path.join(projDir139(u), id + ".ag371.json");
const readOps = (u, id) => { try { const o = JSON.parse(fs.readFileSync(opsFile(u, id), "utf8")); return { seq: +o.seq || 0, ops: Array.isArray(o.ops) ? o.ops : [] }; } catch { return { seq: 0, ops: [] }; } };
const writeOps = (u, id, o) => { const f = opsFile(u, id); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + ".tmp", JSON.stringify(o)); fs.renameSync(f + ".tmp", f); };
const TOUCHED = new Map();   // the project an agent last worked on, per user (an editor open on something else offers to open it)

function load(u, id) {
  const p = getProject139(u, String(id || "")); if (!p.doc.studio) throw bad("This project is from nooi's classic editor — use nooi_timeline_read, nooi_clip_add and the other classic tools, or start one with nooi_studio_new.", "هذا المشروع من المحرر القديم.");
  return { row: p, project: C.migrate(p.doc.studio) };
}
function commit(u, id, edits, label, who) {
  const { row, project } = load(u, id), seed = crypto.randomBytes(5).toString("hex").slice(0, 8);   // (letters and digits: the ids of what is made)
  const r = C.applyOp371(project, { seed, edits }); saveProject139(u, id, { name: r.project.name, doc: { ...row.doc, studio: r.project } });
  const o = readOps(u, id); o.seq++; o.ops.push({ n: o.seq, seed, edits, label: String(label || "").slice(0, 120), at: Date.now(), by: who || "agent" }); o.ops = o.ops.slice(-KEEP);
  while (o.ops.length > 1 && JSON.stringify(o.ops).length > 3e6) o.ops.shift(); writeOps(u, id, o); TOUCHED.set(u, { id, name: r.project.name, at: Date.now() }); return r;
}
// a save from an editor that hasn't made the latest edits yet gets them on the way in, so neither side's work is lost
const was = HOOK139.beforeSave;
HOOK139.beforeSave = (u, id, body) => {
  if (!body || !body.doc || !body.doc.studio) return was ? was(u, id, body) : body;
  const o = readOps(u, id); if (!o.ops.length) return body; const row = (user(u).projects139 || {})[id], seen = body.agentN == null ? null : +body.agentN || 0;
  const late = o.ops.filter((x) => (seen == null ? x.at > ((row && row.devAt) || 0) : x.n > seen)); if (!late.length) return body;
  try { let p = C.migrate(body.doc.studio); for (const x of late) p = C.applyOp371(p, x, false).project; return { ...body, doc: { ...body.doc, studio: p } }; } catch { return body; }
};

HOOK139.more = (u, id) => { const n = readOps(u, id).seq; return n ? { agentSeq: n } : {}; };

// ---- an open editor: it asks every few seconds, takes what is asked of it, and answers
const ASK = new Map(), SEEN = new Map(), key = (u, id) => u + "|" + id;
const isOpen = (u, id) => Date.now() - (SEEN.get(key(u, id)) || 0) < 15000;
// an editor that has just been opened needs a few seconds before its first question to the server: wait for it rather than refuse
const opened = async (u, id) => { for (let i = 0; i < 24 && !isOpen(u, id); i++) await new Promise((r) => setTimeout(r, 400)); return isOpen(u, id); };
function take(u, id) {
  const L = (ASK.get(key(u, id)) || []).filter((r) => Date.now() - Math.max(r.at, r.taken || 0) < 20 * 60e3); ASK.set(key(u, id), L);
  for (const r of L) if (r.taken && !r.done && Date.now() - r.taken > (r.kind === "export" ? 15 * 60e3 : 3 * 60e3)) r.taken = 0;   // (the tab closed half-way: offered again)
  const out = L.filter((r) => !r.taken && !r.done); out.forEach((r) => (r.taken = Date.now())); return out.map(({ rid, kind, times, say, after, res }) => ({ rid, kind, times, say, after, res }));
}
function ask(u, id, q) { const r = { rid: crypto.randomBytes(6).toString("hex"), at: Date.now(), taken: 0, after: readOps(u, id).seq, ...q }, L = ASK.get(key(u, id)) || []; L.push(r); ASK.set(key(u, id), L.slice(-20)); return r; }
const wait = (r, ms) => new Promise((ok) => { const t0 = Date.now(), tick = () => (r.done || Date.now() - t0 > ms ? ok(!!r.done) : setTimeout(tick, 150)); tick(); });
const old = (u, id, rid, kind) => { const r = (ASK.get(key(u, id)) || []).find((x) => x.rid === String(rid) && x.kind === kind); if (!r) throw bad(`There's no request ${String(rid).slice(0, 20)} for this project (they are kept 20 minutes).`, "لا يوجد طلب بهذا الرقم."); return r; };
const NOT_OPEN = (id) => `No editor has this project open. Ask the user to open ${urlOf(id)} (any device, the tab in front), then ask again.`;

// ---- files
const run = (bin, args, bin2) => new Promise((ok, no) => { const p = spawn(bin, args), out = []; let err = ""; p.stdout.on("data", (d) => out.push(d)); p.stderr.on("data", (d) => (err = (err + d).slice(-300))); p.on("error", no); p.on("close", (c) => (c === 0 ? ok(bin2 ? Buffer.concat(out) : Buffer.concat(out).toString()) : no(new Error(err.trim().split("\n").pop() || "ffmpeg failed")))); });
const FF = () => process.env.FFMPEG_PATH || "ffmpeg", FP = () => process.env.FFPROBE_PATH || "ffprobe";
function fileOf(src) {
  const s = String(src || "").replace(/^https?:\/\/[^/]+/, ""), m = /^\/media\/([A-Za-z0-9][A-Za-z0-9._-]{0,200})(?:[?#].*)?$/.exec(s), q = /^\/sfx368\/([a-z0-9-]+\.mp3)$/.exec(s);
  const f = m ? path.join(MEDIA_DIR, m[1]) : q ? path.join(HERE, "../public/sfx368", q[1]) : null; return f && fs.existsSync(f) ? f : null;
}
async function assetOf(u, id) {
  const j = user(u).jobs[String(id)]; if (!j || j.status !== "done" || !j.url) throw bad(`"${String(id).slice(0, 40)}" isn't a finished file of this user — take an id from nooi_list_assets (a job still being made: nooi_job_status).`, "هذا ليس ملفاً جاهزاً لك.");
  const src = String(j.url).replace(/^https?:\/\/[^/]+(?=\/media\/)/, ""), f = fileOf(src); if (!f) throw bad("That file isn't on nooi's server any more.", "هذا الملف لم يعد على الخادم.");
  let d = {}; try { d = JSON.parse(await run(FP(), ["-v", "error", "-show_entries", "stream=codec_type,width,height,avg_frame_rate:stream_side_data=rotation:format=duration", "-of", "json", f])); } catch {}
  const S = d.streams || [], v = S.find((x) => x.codec_type === "video"), a = S.find((x) => x.codec_type === "audio"), pic = /\.(png|jpe?g|webp|gif|avif)$/i.test(f), rot = Math.abs((v?.side_data_list || []).map((x) => +x.rotation).find(Number.isFinite) || 0) % 180 === 90;
  if (!v && !a) throw bad("That file isn't a video, a picture or a sound.", "هذا الملف ليس فيديو ولا صورة ولا صوتاً."); const [n, m] = String(v?.avg_frame_rate || "0/1").split("/").map(Number);
  return { id: "a" + String(j.id).replace(/[^A-Za-z0-9]/g, "").slice(0, 30), kind: pic ? "image" : v ? "video" : "audio", name: String(j.title || j.payload?.prompt || "File").slice(0, 80), src, job: j.id, createdAt: j.created || 1,
    ...(v ? { w: rot ? v.height : v.width, h: rot ? v.width : v.height } : {}), ...(pic ? { thumb: src } : { duration: +(+d.format?.duration || +j.dur || 5).toFixed(4), hasAudio: !!a, ...(v && n / m > 1 && n / m < 241 ? { fps: r3(n / m) } : {}) }) };
}
const soundOf = (id) => { const s = SOUNDS.find((x) => x.id === String(id)); if (!s) throw bad(`There's no sound "${String(id).slice(0, 40)}" — nooi_studio_catalog {kind: "sounds", search: "…"}`, "لا يوجد صوت بهذا الاسم."); return { s, a: { id: "snd-" + s.id, kind: "audio", name: s.en, src: `/sfx368/${s.id}.mp3`, duration: s.d, hasAudio: true, createdAt: 1 } }; };
const AR = /[؀-ۿ]/;
/** a motion graphic's fields: checked, and the ones left out filled with its own (in the language of the words given) */
async function propsOf(u, tpl, props, p, asked, part) {
  const g = GRAPHICS.find((x) => x.id === tpl); if (!g) throw bad(`There's no motion graphic "${String(tpl).slice(0, 40)}" — nooi_studio_catalog {kind: "graphics", search: "…"}`); const out = {}, given = props && typeof props === "object" ? props : {}, ar = AR.test(JSON.stringify(given)) ? 1 : 0, assets = [];
  for (const k of Object.keys(given)) if (!g.fields.some((f) => f.k === k)) throw bad(`"${tpl}" has no field "${k.slice(0, 30)}" — it has ${g.fields.map((f) => f.k).join(", ") || "none"}`);
  for (const f of g.fields) {
    let v = given[f.k]; if (v == null) { if (!part) out[f.k] = Array.isArray(f.def) ? f.def[ar] : f.def; continue; }
    if (f.type === "number") { v = +v; if (!Number.isFinite(v)) throw bad(`${tpl}: ${f.k} must be a number`); if (f.min != null) v = Math.max(f.min, v); if (f.max != null) v = Math.min(f.max, v); }
    else if (f.type === "bool") v = !!v; else if (f.type === "color") { if (!/^#[0-9a-f]{3,8}$|^rgba?\([\d\s.,%]+\)$/i.test(String(v))) throw bad(`${tpl}: ${f.k} must be a colour like #FFCC00`); }
    else if (f.type === "select") { if (!f.options.includes(String(v))) throw bad(`${tpl}: ${f.k} is one of ${f.options.join(", ")}`); }
    else if (f.type === "glb") v = v ? await glbOf(u, v) : "";
    else if (f.type === "pics") { if (!Array.isArray(v)) throw bad(`${tpl}: ${f.k} is a list of picture ids from nooi_list_assets`); const ids = []; for (const id of v.slice(0, f.max || 12)) { if (p.assets[id]) { ids.push(id); continue; } const a = await assetOf(u, id); if (a.kind !== "image") throw bad(`${tpl}: ${f.k} takes pictures`); assets.push(a); ids.push(a.id); } v = ids; }
    else v = Array.isArray(v) ? v.join(", ").slice(0, 4000) : String(v).slice(0, 4000);
    out[f.k] = v;
  }
  return { props: out, assets };
}
/** a 3D file of this user (.glb), by its library id or its address on this server */
async function glbOf(u, id) {
  const s = String(id || ""), j = user(u).jobs[s], src = String(j ? j.url || "" : s).replace(/^https?:\/\/[^/]+(?=\/media\/)/, "").replace(/[?#].*$/, ""); if (j && (j.status !== "done" || !j.url)) throw bad("That 3D file isn't finished yet.", "هذا الملف لم يكتمل بعد.");
  if (!/^\/media\/[A-Za-z0-9][A-Za-z0-9._-]{0,200}\.glb$/i.test(src) || !fileOf(src) || !(j || (user(u).uploads || []).some((x) => String(x.url || x).endsWith(src.slice(7))) || Object.values(user(u).jobs).some((q) => String(q.url || "").endsWith(src)))) throw bad(`"${s.slice(0, 60)}" isn't a 3D file (.glb) of this user — nooi_list_assets {kind: "3d"}`, "هذا ليس ملفاً ثلاثي الأبعاد لك."); return src;
}
function codeOk(code, solid) {   // read, never run here: the user's browser draws it inside a sealed frame
  const c = String(code || ""); if (c.length > 60000) throw bad("Motion code can be at most 60,000 characters."); try { new vm.Script(`(function (${solid ? "K, T, M" : "m, M"}) { "use strict";\n` + c + "\n})"); } catch (e) { throw bad((solid ? "3D scene: " : "Motion code: ") + e.message + (/<anonymous>:(\d+)|evalmachine\S*:(\d+)/.test(e.stack || "") ? " (line " + (+(/evalmachine\S*:(\d+)/.exec(e.stack) || [0, 2])[1] - 1) + ")" : "")); }
}
/** the edits as an agent writes them → as the editor's code takes them (files looked up, graphics and code checked) */
async function resolve(u, p, edits) {
  if (!Array.isArray(edits) || !edits.length) throw bad('edits is a list, like [{"do": "text", "text": "Hello", "at": 0, "length": 2}] — see nooi_studio_guide'); if (edits.length > MAX_EDITS) throw bad(`At most ${MAX_EDITS} edits at once.`); const out = [];
  for (const [i, e0] of edits.entries()) {
    if (!e0 || typeof e0 !== "object" || typeof e0.do !== "string") throw bad(`Edit ${i + 1}: each edit needs "do" (one of ${C.EDITS371.join(", ")})`); const e = { ...e0 }; delete e.asset; delete e.assets;
    try {
      if (e.do === "media") {
        if (e.sound != null) { const { s, a } = soundOf(e.sound); e.asset = a; if (s.loop && e.length > s.d) e.loop = true; if (e.hit_at != null && Number.isFinite(+e.hit_at)) e.at = Math.max(0, r3(+e.hit_at - (s.h || 0))); }
        else if (e.library_id != null) e.asset = Object.values(p.assets).find((a) => a.job === e.library_id) || await assetOf(u, e.library_id);
        else if (e.file != null) { e.asset = p.assets[e.file] || Object.values(p.assets).find((a) => a.name === e.file); if (!e.asset) throw bad(`There's no file "${String(e.file).slice(0, 40)}" in this project — nooi_studio_read lists them`); if (!e.asset.duration && e.asset.kind !== "image") throw bad("The editor hasn't read that file's length yet."); }
        else throw bad("say which file: library_id (nooi_list_assets), sound (nooi_studio_catalog sounds) or file (already in the project)");
        delete e.sound; delete e.library_id; delete e.file; delete e.hit_at;
      }
      if (e.do === "graphic") { const r = await propsOf(u, e.graphic, e.props, p, null, false); e.props = r.props; if (r.assets.length) e.assets = r.assets; if (e.length == null) e.length = GRAPHICS.find((x) => x.id === e.graphic).dur; }
      if (e.do === "motion_code" || e.do === "scene_3d" || (e.do === "change" && e.code != null)) codeOk(e.code, e.do === "scene_3d" || (e.do === "change" && C.refClip371(p, e.clip).clip.motion?.tpl === "scene3d"));
      if (e.models != null) { const o = {}; if (typeof e.models !== "object") throw bad('models: {"name": "library id"}'); for (const [n, id] of Object.entries(e.models).slice(0, 6)) o[String(n).replace(/\W/g, "").slice(0, 30) || "model"] = await glbOf(u, id); e.models = o; }
      if (e.do === "change" && e.props) { const f = C.refClip371(p, Array.isArray(e.clips) ? e.clips[0] : e.clip).clip; if (f.motion && f.motion.tpl !== "code" && f.motion.tpl !== "scene3d") { const r = await propsOf(u, f.motion.tpl, e.props, p, null, true); e.props = r.props; if (r.assets.length) e.assets = r.assets; } }
    } catch (x) { throw bad(`Edit ${i + 1} (${e.do.slice(0, 30)}): ${x.message}`); }
    out.push(e);
  }
  return out;
}

// ---- what an agent can pick from
const names = (l) => l.map((x) => ({ id: x.id, name: x.en, ...(x.group ? { group: x.group } : {}) }));
const LISTS = { transitions: () => names(C.TRANSITIONS), effects: () => names(C.EFFECTS), looks: () => names(C.LOOKS), motions: () => names(C.MOTIONS), speed_ramps: () => names(C.RAMPS), text_animations: () => names(C.TEXT_ANIMS), text_templates: () => C.TEXT_TEMPLATES.map((t) => ({ id: t.id, name: t.en, font: t.style.font, size: t.style.size })),
  fonts: () => C.FONT_LIST.map((f) => ({ id: f.name, name: f.name, scripts: f.scripts.join(", ") })), blend_modes: () => C.BLEND_MODES.map((id) => ({ id, name: id })), sounds: () => SOUNDS.map((s) => ({ id: s.id, name: s.en, ar: s.ar, tags: s.t, group: s.g, seconds: s.d, ...(s.h ? { hits_at: s.h } : {}), ...(s.loop ? { loops: true } : {}) })),
  graphics: () => GRAPHICS.map((g) => ({ id: g.id, name: g.en, ar: g.ar, group: g.group, seconds: g.dur })) };
const norm = (s) => String(s).toLowerCase().replace(/[ً-ٰٟ]/g, "").replace(/[إأآ]/g, "ا");
function catalog(a) {
  const kind = String(a.kind || ""); if (!LISTS[kind]) return { kinds: Object.keys(LISTS), graphics_groups: GROUPS.filter((g) => g.id !== "code").map((g) => ({ id: g.id, name: g.en, how_many: GRAPHICS.filter((x) => x.group === g.id).length })), note: 'Ask for one kind: {"kind": "graphics", "search": "price"} — a search in graphics also gives each one\'s fields.' };
  const ws = norm(a.search || "").split(/\s+/).filter(Boolean); let l = LISTS[kind](); if (a.group) l = l.filter((x) => x.group === a.group); if (ws.length) l = l.map((x) => ({ x, k: ws.reduce((n, w) => n + (norm(x.id + " " + x.name + " " + (x.ar || "") + " " + (x.tags || "") + " " + (x.group || "")).includes(w) ? 1 : 0), 0) })).filter((q) => q.k).sort((p, q) => q.k - p.k).map((q) => q.x);
  const n = l.length, some = kind === "graphics" && (ws.length || a.group); l = l.slice(0, some ? 24 : 260).map(({ tags, ar, ...x }) => (some ? { ...x, fields: GRAPHICS.find((g) => g.id === x.id).fields.map((f) => ({ [f.k]: f.type + (f.options ? ": " + f.options.join(" | ") : "") + (f.min != null ? ` ${f.min}–${f.max}` : ""), about: f.en, example: Array.isArray(f.def) ? f.def[0] : f.def })) } : x));
  return { kind, found: n, items: l };
}

const GUIDE = {
  start: `nooi Studio — how to build a video here
1. nooi_studio_new → a project_id and an address. Give the user the address and ask them to open it: they watch the video being built, and only an open editor can draw exact frames (nooi_studio_look) and export.
2. Plan first: the length, the beats of the story, what is on screen in each shot. With music: put it on, then nooi_studio_beats — cut on those times.
3. Build in passes with nooi_studio_edit, many edits per call (one call = one undo step for the user): first the skeleton (shots, lengths, rough titles), look at it, then the real pictures, then motion, transitions, sound, then details.
4. Look after every pass: nooi_studio_look at the middle of each shot and just before / after each cut. Fix what is off: words outside the frame, two things on top of each other, an empty moment, text too small to read, a colour that doesn't belong.
5. Sound sells it: a bed under the whole video (quiet, volume 0.15–0.3), a hit or a whoosh where something moves — hit_at puts a sound's loudest moment on the exact second.
6. nooi_studio_export when the user is happy.
Where pictures come from: the user's library (nooi_list_assets), new ones (nooi_generate_image / nooi_generate_video / nooi_generate_sound — these cost credits, so say so first), nooi's 232 motion graphics (nooi_studio_catalog graphics), or drawn by you with motion_code — anything a canvas can draw, animated: diagrams, charts, type, drawn scenes. A product, a machine, jewellery, a package: film it in 3D with scene_3d — far more real than drawing it flat.
More: nooi_studio_guide {topic: "edits"}, {topic: "scene_3d"} and {topic: "motion_code"}. Building and editing here is free.`,
  edits: `Edits for nooi_studio_edit — each is {"do": …}. Times are seconds on the timeline. "clip" is an id, the name you gave with "as", or a number (1 = first clip of the main track). If one edit can't be done nothing is changed and the answer says which and why.
PLACE (any clip): "place": {"x": 0, "y": -0.3, "scale": 1, "rotation": 0} — x, y from the middle of the frame, ±0.5 = its edges; "opacity" 0–1; "as": "name".
LAYERS: videos and pictures go on the main track, one after another. "track": "over" puts one over the main video; "above": clip / "below": clip puts it right over / under another clip. Titles and graphics are over the video: a title goes on top of what is there at that time, a graphic or motion scene on top of earlier graphics but never over a title. "above" / "below" decides otherwise.
ADD
 {"do":"project","aspect":"9:16","fps":30,"background":"#0b0c0e","name":"…"}   aspects: ${C.ASPECTS.join(", ")}
 {"do":"media","library_id":"…","trim_start":1.5,"length":3,"fit":"fill","as":"shot1"}   fit: fit | fill | blur. With "at" on the main track it is put in there and the rest moves along. Also speed, volume, muted, fade_in, fade_out, blend, crop [l,t,r,b], flip_h, choppy (stop motion: pictures a second), motion_blur, color {exposure, contrast, saturation, temperature, tint, highlights, shadows, vibrance: −1…1}
 {"do":"media","sound":"rain","at":0,"length":12,"volume":0.25,"fade_out":1}   {"do":"media","sound":"thud","hit_at":4.2}   sounds from the catalog; a loop is repeated to its length
 {"do":"text","text":"Built by *hand*","at":1,"length":2.5,"template":"title","style":{"font":"Anton","size":0.12,"color":"#fff","accent":"#FFCC00"},"anim_in":{"type":"slideUp","seconds":0.4},"place":{"y":-0.25}}   size is a share of the frame's height. style: font, size, weight, italic, color, accent (words between *stars*), accentFont, align, anchor, dir, lineHeight, letterSpacing, arc, gradient [a,b], stroke, outline2, glow, extrude, shadow, box
 {"do":"graphic","graphic":"ti-marker","at":3,"length":4,"props":{"text":"…"}}   its fields: nooi_studio_catalog graphics
 {"do":"scene_3d","at":0,"length":5,"code":"…","as":"shot1"}   a product filmed in 3D: see topic scene_3d
 {"do":"motion_code","at":0,"length":5,"code":"…","as":"lines"}   a flat drawing: see topic motion_code
 {"do":"captions","lines":[{"text":"…","start":0,"end":1.8}],"y":0.32,"style":{…}}   replaces the captions made before
CHANGE
 {"do":"change","clip":"shot1", …any of the values above…}   also "clips": [a, b], "text", "props", "code", "style", "template"
 {"do":"keyframes","clip":"title","points":{"scale":[[0,0.8],[0.5,1.05,"easeOut"],[2,1]],"x":[…],"color.exposure":[…],"fx.blur":[…]}}   [second inside the clip, value, easing]; easing: linear, easeIn, easeOut, easeInOut, hold or [x1,y1,x2,y2]. An empty list removes them. Properties: x, y, scale, rotation, opacity, volume, color.<value>, fx.<effect>, style.letterSpacing
 {"do":"motion","clip":1,"motion":"zoomIn"}   a ready camera move · {"do":"effect","clip":1,"effect":"grain","amount":0.4} (remove: true) · {"do":"look","look":"film"} (all of the main track, or clip) · {"do":"transition","clip":"shot1","transition":"whipL","seconds":0.4} from this clip to the next
 {"do":"speed","clip":1,"speed":0.5} or "ramp" · reverse · {"do":"freeze","clip":1,"at":3,"length":1}
ARRANGE
 {"do":"layout","layout":"laptop"} the main video on an angled laptop · {"do":"layout","layout":"words","text":"RIYADH","color":"#3a0206"} the clip only through big letters · {"do":"layout","layout":"speaker","media":["a3","a4"]} pictures beside a person who talks, changed at the pauses. A before-and-after reel, a wall of poses, outfits: ask with nooi_studio_say
 {"do":"move","clip":"title","at":4} (also track / above / below) · {"do":"move","clip":"shot3","position":1} · {"do":"trim","clip":1,"length":2} (or start / end on the timeline, trim_start in the file) · {"do":"split","at":5.2} · {"do":"remove","clips":["a","b"]} · {"do":"remove_time","from":3,"to":4.5} · {"do":"duplicate","clip":"x","at":6} · detach_sound
SOUND & RULER
 {"do":"track","track":"A1","muted":true} · {"do":"ducking","voice_tracks":["A2"],"amount":0.7} · {"do":"marker","at":4,"name":"drop"} · {"do":"beats","times":[…]}
A clip on another track stays on its main-track clip when that one moves. Arabic text is shaped and set right to left by itself.`,
  scene_3d: `scene_3d — a product filmed in 3D: real metal, glass, cut stones that split the light, studio lighting, lenses, and looks that turn into one another (pencil sketch → wireframe → real). {"do":"scene_3d","at":0,"length":5,"code":"…","as":"shot1"}; also "fonts": ["Cairo 800"], "models": {"bottle": "<library id of a .glb>"}, place, opacity, keyframes.
Your code runs once to build the scene, then returns a function that says how each moment is shot:
 const w = K.watch({ dial: "#8fb9d6", metal: "steel" }); K.env("dark");
 return (m) => { w.time(10, 9, 30 + m.t); K.cam([0, 10, 6], [0, 0, 0.2], 50); return { look: "wire", to: "real", mix: M.interpolate(m.t, [1, 2.5], [0, 1]), wipe: "x", bg: "#050608" }; };
Up is +y. m: t (seconds), k (0–1 through the clip), dur, fps, frame, W, H, wide, audio(), bars(n). M is nooi Motion (interpolate, spring, Easing, noise2). T is three.js. The picture must depend only on m.
SHOT (what the function returns; all optional): look / to: "real" | "wire" | "xray" (glass lines, see through) | "sketch" (pencil); mix 0–1 from look to "to"; wipe "fade" | "x" | "y" | "radial" | "noise" | an angle in degrees; edge (light on the wipe line); draw 0–1 (the pencil draws itself); paper, ink, wireColor, wireGlow; bg "#…" or [middle or top, edge or bottom] with bgShape "radial" | "linear" — leave bg out and the clip is see-through: what is on lower tracks shows behind the object (big words behind a product); exposure (1), bloom (0.35), vignette, grain, saturation; focus: a point, an object or a distance, with blur 0–1 (0.3–0.6 for close-ups); spin / tilt: turns the lights in degrees (a slow spin makes metal and stones live); envPower; shutter (motion blur, 0.5); over: (x, at) => …, Canvas 2D on top, at(point) → [x, y].
CAMERA K.cam([x,y,z], [target], millimetres, roll) — 24 wide, 50 normal, 85–135 close-ups; K.path([[…],[…],…])(k) a smooth path. K.size(r): the subject's radius (shadows follow it).
LIGHT K.env("studio" | "bright" | "dark" | "warm") or {sky, ground, cards: [{az, el, w, h, power, color, soft}]} — az 0 = from the camera, 90 right; long narrow cards make fine highlights on metal.
READY K.watch({dial, metal: steel|gold|rose|black|twotone, gems, stone, numerals: ar|en|none, brand, line, strap: bracelet|leather|none}) → {group, parts: {case, bezel, crystal, dial, hands, crown, movement, rotor, back, strap}, time(h,m,s), run(t) the gears, explode(k or (part) => k), curl(k) the bracelet, dial(colour), stone(colour), show(...parts)}. It lies flat, dial up, about 2 across the radius; 6 o'clock is towards +z. K.model("bottle", size): a 3D file (a picture becomes one in nooi's 3D World). K.gem("round" | "step", {color, a, b}).
SHAPES (put in a mesh with K.mesh(shape, material), then K.add(…)): K.lathe([[r,y],…], 128) turned things — bottles, cups, rings, knobs; K.ring(r0,r1,y0,y1,bevel); K.disc; K.face; K.box(w,h,d,bevel); K.plate(K.shape([[x,z],…]), depth, bevel); K.gear(r, teeth, {spokes}); K.screw(r, length); K.print(size, y, (x, n) => …) words or a drawing on a surface; or any three.js geometry.
MATERIALS K.metal(colour, roughness), K.brushed, K.gold(), K.rose(), K.brass(), K.lacquer(colour), K.matte(colour), K.sunburst(colour), K.glass(), K.ruby(); or new T.MeshPhysicalMaterial({…}).
CALLOUT over: (x, at) => K.callout(x, at([1.6, 0.5, 0]), {text: "Every stone", dx: 0.2, dy: -0.15, k: 0–1 drawn on, size: 0.05}).
Good shots: one idea each, 1–3 s; start close (stones, crown, gears) and end wide; the camera always drifts; the light spins 20–60° over a shot; cut on the beat; put a sound on every change of look. Ready shots without code: graphics in the group product3d (nooi_studio_catalog {kind: "graphics", group: "product3d"}).
Look at frames with nooi_studio_look: it returns the error if the code failed.`,
  motion_code: `motion_code — you write the body of a JavaScript function that draws ONE frame on a canvas. It is called for every frame, in any order, so the picture depends only on the time — keep nothing between frames, no Math.random (use M.random(seed)), no timers, no network, no images.
You get m and M:
 m.ctx (Canvas 2D, cleared and see-through for each frame), m.W, m.H (the drawing size — it changes between the preview and the export: size everything from m.W, m.H or m.u, the shorter side), m.t (seconds in the clip), m.frame, m.fps, m.dur, m.p (props), m.audio() 0–1 the loudness now, m.bars(n) the sound's spectrum
 M.interpolate(x, [in…], [out…], {easing: M.Easing.easeOut}) (kept inside its ends), M.spring({frame, fps, delay, config: {damping: 14, stiffness: 120}}) 0→1 with a settle, M.Easing, M.interpolateColors(x, [in…], ["#…"…]), M.random(seed), M.noise2(seed, x, y), M.shapes, M.toPath(points), M.pointAt, M.evolve(points, k) → {dash, offset} (a line drawing itself), M.stagger(frame, i, each), M.loop(frame, n)
A drawing that sketches itself, then fills:
 const x = m.ctx, u = m.u; x.translate(m.W/2, m.H/2);
 const k = M.interpolate(m.t, [0, 1.2], [0, 1], {easing: M.Easing.easeInOut}), f = M.interpolate(m.t, [1.2, 2], [0, 1]);
 const R = u*0.3; x.lineWidth = u*0.006; x.strokeStyle = "#111"; x.beginPath(); x.arc(0, 0, R, -Math.PI/2, -Math.PI/2 + k*Math.PI*2); x.stroke();
 x.globalAlpha = f; const g = x.createRadialGradient(-R*.4, -R*.5, R*.1, 0, 0, R); g.addColorStop(0, "#fff"); g.addColorStop(1, "#9aa3ad"); x.fillStyle = g; x.beginPath(); x.arc(0, 0, R*.97, 0, 7); x.fill();
Good work: real-looking materials are layers of gradients, a soft shadow under the object (x.shadowBlur or an ellipse), a highlight that moves, fine details (ticks, screws, seams). Move with springs and easing, never linear; stagger the parts by 2–4 frames; let something always drift a little. Build one object in ONE clip and change its stage with m.t, or give each stage its own clip and cross-fade with keyframes on opacity.
Words: give the edit "fonts": ["Cairo 800", "Anton"] (names from the fonts catalog, with a weight) and use them in m.ctx.font; for ordinary titles use text edits, over it.
Each frame must take under 2 seconds. nooi_studio_look tells you if the code failed, with the error.`,
};
const TOPICS = Object.keys(GUIDE), PID = { project_id: { type: "string", description: "From nooi_studio_new or nooi_editor_projects" } };
export const TOOLS371 = [
  { name: "nooi_studio_guide", description: "START HERE to make or edit a video in nooi Studio, nooi's professional editor: how to work, every edit you can make, and how to draw your own animated scenes with code. Topics: start, edits, scene_3d (products filmed in 3D), motion_code.", inputSchema: { type: "object", properties: { topic: { type: "string", enum: TOPICS, default: "start" } } } },
  { name: "nooi_studio_new", description: "Start a new, empty nooi Studio project on the user's account. Returns its project_id and the address where the user can open it and watch it being built.", inputSchema: { type: "object", properties: { name: { type: "string" }, aspect: { type: "string", enum: C.ASPECTS, default: "9:16" }, fps: { type: "number", enum: [24, 25, 30, 60], default: 30 }, background: { type: "string", description: "A colour like #0b0c0e" } }, required: ["name"] } },
  { name: "nooi_studio_read", description: "Read a nooi Studio project: its size, length, every track and clip (id, time, place, words, keyframes), transitions, markers and the files in it.", inputSchema: { type: "object", properties: { ...PID, full: { type: "boolean", description: "Also whole motion code and every keyframe" } }, required: ["project_id"] } },
  { name: "nooi_studio_catalog", description: "What you can pick from: graphics (232 ready motion graphics with their fields), transitions, effects, looks, motions (camera moves), speed_ramps, text_templates, text_animations, fonts, sounds (194 real sounds), blend_modes. Without a kind: the kinds and the groups.", inputSchema: { type: "object", properties: { kind: { type: "string", enum: Object.keys(LISTS) }, search: { type: "string", description: "Words in English or Arabic" }, group: { type: "string" } } } },
  { name: "nooi_studio_edit", description: "Build and change a nooi Studio project with a list of edits done together (one undo step): clips, titles, motion graphics, your own motion code, sounds, keyframes, transitions, effects, colour, order, timing. All or nothing: an edit that can't be done is named and nothing changes. Free. Read nooi_studio_guide {topic: \"edits\"} first.", inputSchema: { type: "object", properties: { ...PID, edits: { type: "array", items: { type: "object", properties: { do: { type: "string", enum: C.EDITS371 } }, required: ["do"], additionalProperties: true }, maxItems: MAX_EDITS }, note: { type: "string", description: "What this step does, in a few words — shown to the user" } }, required: ["project_id", "edits"] } },
  { name: "nooi_studio_beats", description: "Find the tempo and the beats of a sound (music from the library, or a clip on the timeline) — cut on these times. For a clip on the timeline the times are timeline seconds and can go on the ruler.", inputSchema: { type: "object", properties: { ...PID, clip: { type: "string", description: "A sound or video clip on the timeline" }, library_id: { type: "string" }, on_ruler: { type: "boolean", description: "Also mark them on the ruler" } }, required: ["project_id"] } },
  { name: "nooi_studio_look", description: "See the video at up to 6 moments, exactly as it will be exported — drawn by the user's open editor. Look after every pass, before you call anything finished. Without an open editor: the video's own picture and what is on screen, in words.", inputSchema: { type: "object", properties: { ...PID, times: { type: "array", items: { type: "number" }, maxItems: 6, description: "Seconds" }, request_id: { type: "string", description: "From an answer that said to ask again" } }, required: ["project_id"] } },
  { name: "nooi_studio_say", description: "Ask the open editor's own agents in one plain sentence, in English or Arabic, for what they do by looking at or listening to the footage: \"cut out the person\", \"track the hand and attach the logo\", \"captions\", \"cut to the beat\", \"follow the person in 9:16\", \"vox style explainer\". Returns what they did and what they didn't understand. Free.", inputSchema: { type: "object", properties: { ...PID, say: { type: "string" }, request_id: { type: "string" } }, required: ["project_id"] } },
  { name: "nooi_studio_export", description: "Make the finished MP4 — by the user's open editor, frame by frame with its sound, and kept in the user's library. Call with a project_id to start; call again with the request_id to get the file's address.", inputSchema: { type: "object", properties: { ...PID, request_id: { type: "string" }, size: { type: "string", enum: ["720p", "1080p", "4k"], default: "1080p" } }, required: ["project_id"] } },
];
export const WRITE371 = new Set(["nooi_studio_new", "nooi_studio_edit", "nooi_studio_say", "nooi_studio_export"]);
const txt = (o) => ({ content: [{ type: "text", text: typeof o === "string" ? o : JSON.stringify(o) }] });
function shownAt(p, t) { return C.layersAt(p, t).map((L) => ({ clip: L.clip.id, name: L.clip.name, ...(L.clip.type === "text" ? (L.clip.motion ? { graphic: L.clip.motion.tpl, ...(L.clip.motion.tpl === "code" ? {} : { words: Object.values(L.clip.motion.props).filter((v) => typeof v === "string" && !v.startsWith("#")).slice(0, 4).join(" · ").slice(0, 160) }) } : { text: L.clip.text }) : { file: p.assets[L.clip.asset]?.name }), seconds_in: r3(L.local) })); }
async function still(p, t) {   // no open editor: the picture of the lowest video or photo at that moment
  const L = C.layersAt(p, t, ["video"]).filter((x) => x.clip.type === "media" && p.assets[x.clip.asset] && fileOf(p.assets[x.clip.asset].src)); const x = L[0]; if (!x) return null; const a = p.assets[x.clip.asset], f = fileOf(a.src), out = path.join(MEDIA_DIR, uid() + "-look371.jpg");
  try { await run(FF(), ["-y", "-v", "error", ...(a.kind === "image" ? [] : ["-ss", Math.max(0, C.sourceTime(x.clip, x.local, C.srcLimit(p, x.clip))).toFixed(3)]), "-i", f, "-frames:v", "1", "-vf", "scale='min(640,iw)':-2", "-q:v", "4", out]); return fs.readFileSync(out).toString("base64"); } catch { return null; } finally { fs.rm(out, { force: true }, () => {}); }
}
export async function call371(u, name, a) {
  if (name === "nooi_studio_guide") return txt(GUIDE[a.topic] || GUIDE.start); if (name === "nooi_studio_catalog") return txt(catalog(a));
  if (name === "nooi_studio_new") {
    const s = C.frameSize(C.ASPECTS.includes(a.aspect) ? a.aspect : "9:16", "1080p"), fps = [24, 25, 30, 60].includes(+a.fps) ? +a.fps : 30, k = crypto.randomBytes(8).toString("hex"), id = "st" + k, nm = String(a.name || "").replace(/\s+/g, " ").trim().slice(0, 80) || "Untitled project";
    const p = C.emptyProject({ id: k, name: nm, width: s.w, height: s.h, fps, ...(/^#[0-9a-f]{3,8}$/i.test(String(a.background)) ? { background: a.background } : {}) }); saveProject139(u, id, { name: nm, doc: { studio: p } }); TOUCHED.set(u, { id, name: nm, at: Date.now() });
    return txt({ project_id: id, name: nm, size: `${s.w}x${s.h}`, fps, open: urlOf(id), next: "Ask the user to open that address and keep it in front — they see every step, and you can look at exact frames. Then nooi_studio_edit." });
  }
  const id = String(a.project_id || ""), { project: p } = load(u, id);
  switch (name) {
    case "nooi_studio_read": return txt({ project_id: id, ...C.describe371(p, { full: !!a.full }), files: Object.values(p.assets).filter((x) => ["video", "image", "audio"].includes(x.kind)).map((x) => ({ file: x.id, name: x.name, kind: x.kind, ...(x.w ? { size: `${x.w}x${x.h}` } : {}), ...(x.duration ? { seconds: r3(x.duration) } : {}), ...(String(x.src).startsWith("local:") ? { only_on_the_users_device: true } : {}) })), editor_open: isOpen(u, id), open: urlOf(id) });
    case "nooi_studio_edit": {
      const r = commit(u, id, await resolve(u, p, a.edits), a.note), q = r.project;
      return txt({ ok: true, did: r.done.map((d) => ({ do: d.do, ...(d.ids?.length ? { ids: d.ids } : {}), ...(d.note ? { note: d.note } : {}) })), seconds: r3(C.duration(q)), clips: q.tracks.reduce((n, t) => n + t.clips.length, 0), ...(isOpen(u, id) ? { seen: "The user's open editor shows it in a few seconds — nooi_studio_look at it." } : { note: NOT_OPEN(id) }) });
    }
    case "nooi_studio_beats": {
      let f, at = (t) => t, end = Infinity, clip = null;
      if (a.clip != null) { clip = C.refClip371(p, a.clip).clip; if (clip.type !== "media") throw bad("That clip has no sound."); f = fileOf(p.assets[clip.asset]?.src); at = (t) => clip.start + (t - clip.in) / clip.speed; end = C.clipEnd(clip); } else if (a.library_id != null) f = fileOf((await assetOf(u, a.library_id)).src); else throw bad("Say which sound: clip or library_id.");
      if (!f) throw bad("That sound is only on the user's device — save the project to the account first."); const buf = await run(FF(), ["-v", "error", "-t", "600", "-i", f, "-ac", "1", "-ar", "22050", "-f", "f32le", "-"], true).catch(() => null); if (!buf || buf.length < 22050 * 4) throw bad("There's no sound to listen to in that file.");
      const B = C.beatTrack(new Float32Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + (buf.length >> 2) * 4)), 22050), t = B.beats.map((x, i) => [r3(at(x)), B.strength[i] || 0]).filter(([x]) => x >= (clip ? clip.start - 1e-3 : 0) && x <= end + 1e-3); if (!t.length) return txt({ bpm: 0, beats: [], note: "No steady beat in this sound." });
      if (a.on_ruler && clip) commit(u, id, [{ do: "beats", times: t.map(([x]) => x) }], "beats on the ruler"); const max = Math.max(...t.map((x) => x[1])) || 1; let best = 0, w = -1; for (let k = 0; k < 4; k++) { const s = t.filter((_, i) => i % 4 === k).reduce((n, x) => n + x[1], 0); if (s > w) { w = s; best = k; } }
      return txt({ bpm: Math.round(B.bpm * 10) / 10, beats: t.slice(0, 600).map(([x]) => x), bars: t.filter((_, i) => i % 4 === best).slice(0, 200).map(([x]) => x), strongest: t.filter((x) => x[1] > max * 0.75).slice(0, 60).map(([x]) => x), ...(clip ? {} : { note: "Seconds in the file." }) });
    }
    case "nooi_studio_look": {
      const len = C.duration(p), T = (Array.isArray(a.times) && a.times.length ? a.times : [len * 0.1, len * 0.5, len * 0.9]).slice(0, 6).map((t) => r3(Math.max(0, Math.min(Math.max(0, len - 0.02), +t || 0))));
      if (a.request_id || (await opened(u, id))) {
        const r = a.request_id ? old(u, id, a.request_id, "look") : ask(u, id, { kind: "look", times: T }); await wait(r, 40000);
        if (!r.done) return txt({ state: "drawing", request_id: r.rid, note: "The editor is still loading or drawing — call nooi_studio_look again with this request_id." }); if (r.error) throw bad("The editor couldn't draw it: " + r.error);
        return { content: r.frames.flatMap((f) => [{ type: "text", text: JSON.stringify({ time: f.t, on_screen: shownAt(p, f.t) }) }, { type: "image", data: f.data, mimeType: "image/jpeg" }]).concat(r.problems?.length ? [{ type: "text", text: JSON.stringify({ problems: r.problems }) }] : []) };
      }
      const out = []; for (const t of T) { const d = await still(p, t); out.push({ type: "text", text: JSON.stringify({ time: t, on_screen: shownAt(p, t), ...(d ? { picture: "the video's own frame only — nothing drawn over it" } : {}) }) }); if (d) out.push({ type: "image", data: d, mimeType: "image/jpeg" }); }
      return { content: [...out, { type: "text", text: NOT_OPEN(id) }] };
    }
    case "nooi_studio_say": {
      const say = String(a.say || "").trim().slice(0, 1000); if (!a.request_id && !say) throw bad("Say what the editor's agents should do."); if (!a.request_id && !(await opened(u, id))) throw bad(NOT_OPEN(id), "لا يوجد محرر فتح هذا المشروع.");
      const r = a.request_id ? old(u, id, a.request_id, "say") : ask(u, id, { kind: "say", say }); await wait(r, 45000); if (!r.done) return txt({ state: "working", request_id: r.rid, note: "Looking at footage can take a minute or two — call nooi_studio_say again with this request_id." });
      if (r.error) throw bad(r.error); return txt({ did: r.did || [], ...(r.failed?.length ? { failed: r.failed } : {}), ...(r.missed?.length ? { not_understood: r.missed } : {}), next: "nooi_studio_read shows the project as it is now." });
    }
    case "nooi_studio_export": {
      if (!a.request_id && !(await opened(u, id))) throw bad(NOT_OPEN(id), "لا يوجد محرر فتح هذا المشروع."); if (!C.duration(p)) throw bad("This project has nothing to export yet.", "لا شيء في هذا المشروع للتصدير بعد.");
      const r = a.request_id ? old(u, id, a.request_id, "export") : ask(u, id, { kind: "export", res: ["720p", "1080p", "4k"].includes(a.size) ? a.size : "1080p" }); await wait(r, a.request_id ? 30000 : 3000); if (r.error) throw bad("The export didn't finish: " + r.error);
      return txt(r.done ? { state: "done", url: base() + r.url, library_id: r.job || undefined, seconds: r.seconds } : { state: r.taken ? "exporting" : "waiting for the open editor", progress: r.k ? Math.round(r.k * 100) + "%" : undefined, request_id: r.rid, note: "Call again with this request_id." });
    }
  }
  return null;
}

export function registerStudio371(app, requireUser) {
  const wrap = (f) => (req, res) => { try { if (req.user.viaToken) throw bad("Only the editor uses this.", "المحرر وحده يستخدم هذا.", 403); res.json(f(req.user.uid, req)); } catch (e) { res.status(e.code >= 400 && e.code < 600 ? e.code : 500).json({ error: e.message, errorAr: e.errorAr }); } };
  app.get("/v1/studio371/poll", requireUser, wrap((u, req) => {
    const id = String(req.query.project || ""), mine = /^st[a-z0-9]{4,22}$/.test(id) && !!(user(u).projects139 || {})[id], t = TOUCHED.get(u), agent = t && t.id !== id && Date.now() - t.at < 10 * 60e3 ? t : null, idle = !(user(u).tokens || []).length && !t;
    if (!mine) return { owned: false, seq: 0, ops: [], want: [], agent, idle }; SEEN.set(key(u, id), Date.now()); const o = readOps(u, id), n = +req.query.after || 0;
    return { owned: true, seq: o.seq, ops: o.ops.filter((x) => x.n > n), ...(o.ops.length && o.ops[0].n > n + 1 && o.seq > n ? { gap: true } : {}), want: take(u, id), agent, idle };
  }));
  app.post("/v1/studio371/answer", requireUser, wrap((u, req) => {
    const b = req.body || {}, r = (ASK.get(key(u, String(b.project || ""))) || []).find((x) => x.rid === String(b.rid || "")); if (!r) throw bad("That request is over.", "انتهى هذا الطلب.", 404); if (r.done) return { ok: true };
    if (b.progress != null) { r.k = Math.max(0, Math.min(1, +b.progress || 0)); r.taken = Date.now(); return { ok: true }; } const list = (v) => (Array.isArray(v) ? v.slice(0, 40).map((x) => String(x).slice(0, 300)) : []);
    if (b.error) r.error = String(b.error).slice(0, 300);
    else if (r.kind === "look") { const F = (Array.isArray(b.frames) ? b.frames : []).slice(0, 6).map((f) => ({ t: r3(+f.t || 0), data: String(f.data || "").replace(/^data:image\/jpeg;base64,/, "") })); if (!F.length || F.some((f) => !/^[A-Za-z0-9+/]+=*$/.test(f.data) || f.data.length < 200 || f.data.length > 1.5e6)) throw bad("Those aren't pictures.", "هذه ليست صوراً."); r.frames = F; r.problems = list(b.problems); }
    else if (r.kind === "say") { r.did = list(b.did); r.failed = list(b.failed); r.missed = list(b.missed); }
    else { const url = String(b.url || ""); if (!/^\/media\/[\w.-]+$/.test(url)) throw bad("That isn't a file on this server.", "هذا ليس ملفاً على الخادم."); r.url = url; r.job = b.job ? String(b.job).slice(0, 60) : null; r.seconds = +b.seconds || undefined; }
    r.done = Date.now(); return { ok: true };
  }));
}
