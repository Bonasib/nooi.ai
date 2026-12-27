import crypto from "crypto";
// v380: Edit Room (/edit-room) — one video, a moment picked on it, one tool. It is the Edit-with-words engine (lib/edit135.js, job kind
// "video" with meta.edit135) with the words written here from the tool and its settings (meta.edit135.room), so the site keeps ONE
// edit engine: the same price, holds, refunds, refusals and engines as the editor's Edit with AI.
//   room = { tool, preset?, light?, box?, who?, soft? } — the customer's own words stay in the job's prompt
// Edits are stacked: each result is the WHOLE video with those seconds changed, so it lines up with the original by itself. An edit
// made over other edits says which (edit135.under = [{job, a, b}]); they are laid in first (compose380). Export = the same laying-in,
// once, over the original's own sound. The page is studio/apps/web/room.html, built into public/studio/room.html.
import fs from "fs";
import path from "path";
import { spawn } from "child_process";
import { MEDIA_DIR, publicUrl } from "./media.js";
import { uid, user, save } from "./store.js";
import { FF, run132, probe132 } from "./long132.js";
import { whereWords136 } from "./scan136.js";
import { hasLight, light383 } from "./light383.js";   // (v383)

export const TOOLS380 = ["person", "object", "place", "camera", "angle", "area", "light"];
export const ANGLES380 = {
  front: "straight on from the front, eye level, the main person facing the camera",
  left34: "three-quarter view from the front left of the main person, eye level",
  right34: "three-quarter view from the front right of the main person, eye level",
  profileL: "a full side view from the left: the main person seen in profile, eye level",
  profileR: "a full side view from the right: the main person seen in profile, eye level",
  back: "from directly behind the main person, their back to the camera, what they are looking at in front of them",
  overL: "over the main person's left shoulder from behind, the shoulder and hair large in the foreground, looking the way they look",
  overR: "over the main person's right shoulder from behind, the shoulder and hair large in the foreground, looking the way they look",
  top: "a top-down view from high above, looking straight down at the main person and what is around them",
  high: "a high angle from well above head height, looking down at the main person",
  highL: "a high three-quarter angle from above on the left, looking down at the main person",
  highR: "a high three-quarter angle from above on the right, looking down at the main person",
  low: "a low angle from near the floor looking up at the main person, clearly from below",
  worm: "from the ground itself, right at floor level, looking steeply up at the main person",
  close: "a close-up of the main person's face and shoulders, eye level, shallow depth of field, the background softly out of focus",
  wide: "a wide view from further back that shows the whole room or place around the main person",
};
export const MOVES380 = {
  pushin: "a slow, steady dolly in toward the main person", pullout: "a slow, steady dolly out away from the main person, showing more of the place",
  orbitL: "a smooth orbit to the left around the main person, keeping them in the centre", orbitR: "a smooth orbit to the right around the main person, keeping them in the centre",
  panL: "a smooth pan to the left from one spot", panR: "a smooth pan to the right from one spot", tiltU: "a smooth tilt up from one spot", tiltD: "a smooth tilt down from one spot",
  craneU: "a crane shot rising slowly while looking at the main person", craneD: "a crane shot coming down slowly while looking at the main person",
  truckL: "the camera slides sideways to the left, parallel to the scene", truckR: "the camera slides sideways to the right, parallel to the scene",
  handheld: "a natural handheld camera with small, organic movement", crash: "a fast crash zoom in to the main person's face",
  dollyzoom: "a dolly zoom: the camera moves in while the lens zooms out, so the main person keeps their size and the background stretches away", aerial: "the camera rises like a drone, high above the main person, looking down as the place opens up",
  follow: "the camera follows the main person, keeping the same distance as they move", whip: "a fast whip pan that settles on the main person",
};
export const LIGHTS380 = {
  golden: "low, warm golden-hour sun from one side, long soft shadows, glowing edges on hair and clothes", blue: "cool blue-hour twilight just after sunset, soft and even, a few warm lamps in the background",
  night: "night: deep blue darkness, the main person lit by one soft practical lamp nearby", noon: "bright clear midday sun, crisp shadows, fresh natural colours",
  studio: "large soft studio key light from the front side with a gentle fill, clean and flattering", rembrandt: "a hard key light from high on one side (Rembrandt light: a small triangle of light on the far cheek), dark background",
  neon: "neon night light: magenta from one side and cyan from the other, dark surroundings, coloured reflections", storm: "an overcast stormy sky, flat cold grey light, dim and moody",
  candle: "warm flickering candlelight from below and in front, deep dark surroundings", backlit: "strong light from behind: a bright rim around the main person, the front in soft shade",
  window: "soft daylight coming through a large window on one side, gentle shadows falling away from it", overhead: "one light straight above the main person, the eyes and the background in shadow",
  silhouette: "the main person as a dark silhouette in front of a bright background", under: "one light from below, lifting shadows upwards on the face, everything else dark",
};
// v382: a camera place set by hand — degrees round the person (0 in front, + their picture-right side) and its height; the framing
const HEIGHT = { ground: "right at floor level, looking steeply up", low: "from a low height, looking up", eye: "at eye level", high: "from well above head height, looking down", top: "from high above, looking almost straight down" };
export const camWords380 = (c) => { const a = Math.round(c.az / 45) * 45, side = a > 0 ? "right" : "left", v = { 0: "straight on from the front", 45: `three-quarter view from the front ${side}`, 90: `full side view from the ${side}, the main person in profile`, 135: `three-quarter view from behind on the ${side}, the main person's face turned away`, 180: "from directly behind the main person, their back to the camera" }[Math.abs(a)]; return `${v}, ${HEIGHT[c.el]}`; };
const FRAME = { wide: "Framed wide, from further back: the whole person and the place around them are seen.", close: "Framed close: the main person's head and shoulders fill the picture." };
const PACE = { slow: "slowly and gently", fast: "quickly, with energy" }, REACH = { small: "The movement is small and subtle.", big: "The movement is long and clear to see." };
// where a light of one's own stands (x, y from -1 to 1 round the subject, y down)
export const spot380 = (l) => { const v = l.y < -0.35 ? "above" : l.y > 0.35 ? "below" : "", h = l.x < -0.3 ? "the left" : l.x > 0.3 ? "the right" : ""; return l.back ? `behind the main person${v ? ", " + (v === "above" ? "high up" : "low down") : ""}${h ? ", towards " + h : ""} (a bright edge on hair and shoulders)` : v && h ? `${v}, on ${h}` : v || h || "in front"; };
export const lampWords380 = (l) => `a ${l.power > 72 ? "strong" : l.power < 34 ? "dim" : "medium"}, ${l.soft > 66 ? "very soft" : l.soft < 34 ? "hard" : "medium-soft"} ${colour(l.color)} light from ${spot380(l)}`;
const DIRS = { front: "in front", left: "the left", right: "the right", back: "behind", top: "above", bottom: "below" };
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, String(k));
const tidy = (w) => String(w || "").trim().replace(/[.\s]+$/, "");
const num = (v, d) => (Number.isFinite(+v) ? Math.max(0, Math.min(100, Math.round(+v))) : d);
/** what the page sent, checked → the settings the words are written from (null: no Edit Room settings) */
export function clean380(r) {
  if (!r || typeof r !== "object" || !TOOLS380.includes(r.tool)) return null; const o = { tool: r.tool, soft: !!r.soft };
  if (r.tool === "angle" && has(ANGLES380, r.preset)) o.preset = String(r.preset);
  if (r.tool === "camera" && has(MOVES380, r.preset)) o.preset = String(r.preset);
  if (r.tool === "light") { if (has(LIGHTS380, r.preset)) o.preset = String(r.preset);
    const l = r.light; if (l && has(DIRS, l.dir)) o.light = { dir: String(l.dir), color: /^#[0-9a-f]{6}$/i.test(l.color) ? String(l.color).toLowerCase() : "#ffffff", power: num(l.power, 60), soft: num(l.soft, 50) };
    const at = (v) => (Number.isFinite(+v) ? Math.max(-1, Math.min(1, +v)) : 0), L = (Array.isArray(r.lights) ? r.lights : []).filter((x) => x && typeof x === "object").slice(0, 3).map((x) => ({ x: at(x.x), y: at(x.y), back: !!x.back, color: /^#[0-9a-f]{6}$/i.test(x.color) ? String(x.color).toLowerCase() : "#ffffff", power: num(x.power, 60), soft: num(x.soft, 50) })); if (L.length) { o.lights = L; o.dim = num(r.dim, 60); } }
  if (r.tool === "angle") { const c = r.cam; if (!o.preset && c && has(HEIGHT, c.el) && Number.isFinite(+c.az)) o.cam = { az: Math.max(-180, Math.min(180, +c.az)), el: String(c.el) }; if (has(FRAME, r.frame)) o.frame = String(r.frame); }
  if (r.tool === "camera") { if (has(PACE, r.pace)) o.pace = String(r.pace); if (has(REACH, r.reach)) o.reach = String(r.reach); }
  if (Array.isArray(r.box) && r.box.length === 4 && r.box.every((v) => Number.isFinite(+v))) { const b = r.box.map((v) => Math.max(0, Math.min(1, +v))); if (b[2] > 0.01 && b[3] > 0.01) o.box = b; }
  if (r.who) o.who = String(r.who).replace(/\s+/g, " ").trim().slice(0, 120);
  return o;
}
/** enough to work from without the customer's own words? */
export const enough380 = (r, words, pics) => !!r && (r.tool === "angle" || r.tool === "camera" ? !!(r.preset || r.cam || words) : r.tool === "light" ? !!(r.preset || r.light || r.lights || words) : r.tool === "area" ? !!(r.box && (words || pics)) : !!(words || pics));
// a colour in words the engine follows (hue names; a pale colour is "slightly …")
function colour(hex) { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, s = mx ? d / mx : 0; if (s < 0.08) return "neutral white";
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360;
  const n = [[15, "red"], [40, "warm orange"], [65, "golden yellow"], [95, "lime"], [160, "green"], [195, "cyan"], [250, "blue"], [285, "violet"], [335, "magenta"], [361, "red"]].find((x) => h < x[0])[1]; return (s < 0.35 ? "slightly " : s > 0.8 ? "deep " : "") + n; }
export const lightWords380 = (l) => `one ${l.soft > 66 ? "large, very soft" : l.soft < 34 ? "small, hard" : "medium-soft"} ${colour(l.color)} light coming from ${DIRS[l.dir]}, ${l.power > 72 ? "strong and bright" : l.power < 34 ? "dim and low" : "medium in strength"}, the rest of the picture falling into ${l.power > 72 ? "natural shade" : "darker shade"}`;
const pList = (n) => Array.from({ length: n }, (_, i) => "@Image" + (i + 1)).join(", ");
/** the words for the engine: the change of one tool, what stays, and (after the first part of a long one) what it goes on from */
export function roomWords380(r, { change = "", part = 1, parts = 1, pics = 0, prev = false } = {}) {
  const w = tidy(change), ref = pics ? pList(pics) : "", LAST = "One continuous shot of the same length, the same moments from its first frame to its last. No cut, nothing added before or after. The same look and visual style (a photo stays a photo, an animation stays an animation). No new text, captions or watermarks.";
  const same = "Every movement, expression, gaze and lip movement stays at the same moments as in @Video1", l = [];
  if (r.tool === "angle") l.push(`Film the same moment as @Video1 with a second camera: ${r.preset ? ANGLES380[r.preset] : r.cam ? camWords380(r.cam) : w}${(r.preset || r.cam) && w ? ` — ${w}` : ""}.${r.frame ? " " + FRAME[r.frame] : ""}`,
    "Only the camera position, framing and lens are different, and the difference is clear to see. The people are exactly the same people (face, hair, body, clothes), doing the same movements, gestures and lip movements at the same moments as in @Video1; the same place, objects, light, colours and time of day. What the first camera did not see is a natural continuation of the same place.");
  else if (r.tool === "camera") l.push(`Edit @Video1 — only the camera moves: ${r.preset ? MOVES380[r.preset] : w}${r.pace ? `, ${PACE[r.pace]}` : ""}${r.preset && w ? ` — ${w}` : ""}.${r.reach ? " " + REACH[r.reach] : ""}`, `Everything in front of the camera stays exactly as it is in @Video1: every person (face, hair, body, clothes), the place, the objects, the light and the colours. ${same}.`);
  else if (r.tool === "light") l.push(`Relight @Video1: ${[r.preset && LIGHTS380[r.preset], r.light && lightWords380(r.light), r.lights && `${r.lights.map(lampWords380).join("; and ")}; the rest of the picture ${r.dim > 72 ? "falls into deep shadow" : r.dim < 34 ? "stays almost as bright as it is" : "falls into soft shade"}`, w].filter(Boolean).join("; ")}.`,
    `Only the light changes: its direction, colour and strength, with shadows, highlights and reflections that follow it on the people, the objects and the whole place (and the sky, when it is seen). Every person (face, hair, body, clothes), the place, the objects, the camera position, framing and movement stay exactly as they are in @Video1. ${same}.`);
  else if (r.tool === "place") l.push(`Edit @Video1: change the place to ${[w, ref && `the place in ${ref}`].filter(Boolean).join(" — exactly like ")}.`,
    `Only the surroundings change. The people stay exactly the same (face, hair, body, clothes, size and position in the picture), and the camera's framing and movement stay the same. ${same}. The light on the people fits the new place, with natural contact shadows.`);
  else if (r.tool === "person") l.push(`Edit @Video1: replace ${r.who || "the main person"} with ${[w, ref && `the person in ${ref}`].filter(Boolean).join(" — exactly like ")}.`,
    `The new person does exactly what the person replaced did: the same position, movement, expressions, gaze and lip movement at the same moments, lit the same way${ref ? "; their face, hair, body and clothes look exactly like the picture and stay the same all through" : ""}. Everyone else, the place, the objects, the camera and the light stay exactly as they are in @Video1.`);
  else if (r.tool === "object") l.push(r.who ? `Edit @Video1: replace ${r.who} with ${[w, ref && `what is in ${ref}`].filter(Boolean).join(" — exactly like ")}.` : `Edit @Video1: ${[w, ref && `use what is in ${ref}, exactly as it looks`].filter(Boolean).join(" — ")}.`,
    `It has the same place, size, movement and light as before, with natural shadows. Every person, everything else in the place, the camera and the light stay exactly as they are in @Video1. ${same}.`);
  else l.push(`Edit @Video1 — change only what is ${whereWords136(r.box).replace(/^(is|are) /, "")}: ${[w, ref && `use what is in ${ref}, exactly as it looks`].filter(Boolean).join(" — ")}.`,
    `Nothing outside that part of the picture changes: every person, the place, the objects, the camera and the light stay exactly as they are in @Video1. ${same}. What is new follows the movement of what it replaces and is lit like the rest.`);
  l.push(LAST);
  if (prev) l.push(`This is part ${part} of ${parts} of one video edited the same way. @Image${pics + 1} is the last frame of the part before, after the edit: everything changed looks exactly the same here.`);
  return l.join("\n");
}
// ---- edits laid over a video in their own seconds, in order (the last one on top), the video's own sound kept.
// layers: [{ file, a, b, soft, at }] — each file is the whole video with something changed (at: the file begins at that second of the
// video — the free edits are drawn in the browser and sent as just their own seconds). The largest picture and frame rate win (an
// upscaled or smoother copy is a layer too)
export async function compose380(file, layers, { tag = "room" } = {}) {
  const inf = await probe132(file), li = []; for (const l of layers) li.push(await probe132(l.file));
  let W = inf.w, H = inf.h, F = Math.max(1, inf.fps || 24); for (const x of li) { if (x.w * x.h > W * H * 1.02 && Math.abs(x.w / x.h - inf.w / inf.h) < 0.02) { W = x.w; H = x.h; } F = Math.max(F, x.fps || 0); }
  W -= W % 2; H -= H % 2; F = Math.min(120, Math.round(F * 1000) / 1000);
  const fit = `scale=${W}:${H}:force_original_aspect_ratio=decrease:flags=lanczos,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2,setsar=1`, fc = [`[0:v]fps=${F},${fit},format=yuv420p[b0]`];
  layers.forEach((l, i) => { const a = Math.max(0, +l.a || 0), b = Math.min(inf.dur, +l.b || inf.dur), s = l.soft ? Math.min(0.4, (b - a) / 4) : 0, f0 = s && a > 0.05, f1 = s && b < inf.dur - 0.05;
    const at = Math.max(0, +l.at || 0); fc.push(`[${i + 1}:v]fps=${F},trim=start=${Math.max(0, a - at).toFixed(4)}:end=${(b - at).toFixed(4)},setpts=PTS-STARTPTS+${a.toFixed(4)}/TB,${fit},format=yuva420p${f0 ? `,fade=t=in:st=${a.toFixed(4)}:d=${s.toFixed(3)}:alpha=1` : ""}${f1 ? `,fade=t=out:st=${(b - s).toFixed(4)}:d=${s.toFixed(3)}:alpha=1` : ""}[l${i}]`, `[b${i}][l${i}]overlay=eof_action=pass:enable='between(t,${(a - 0.0005).toFixed(4)},${(b - 0.0005).toFixed(4)})'[b${i + 1}]`); });
  const name = uid() + `-${tag}.mp4`, out = path.join(MEDIA_DIR, name);
  await run132(FF(), ["-y", "-v", "error", "-i", file, ...layers.flatMap((l) => ["-i", l.file]), "-filter_complex", fc.join(";"), "-map", `[b${layers.length}]`, ...(inf.audio ? ["-map", "0:a:0", "-c:a", "aac", "-b:a", "192k"] : ["-an"]),
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "17", "-pix_fmt", "yuv420p", "-r", String(F), "-t", inf.dur.toFixed(3), "-movflags", "+faststart", out], Math.max(240000, inf.dur * 12000));
  if (!fs.existsSync(out) || !fs.statSync(out).size) throw new Error("the edits couldn't be put together");
  return { url: publicUrl(name), file: out, dur: inf.dur };
}
/** the seconds where a video cuts to another shot */
export function shots380(file) {
  return new Promise((ok) => { const p = spawn("nice", ["-n", "10", FF(), "-hide_banner", "-nostats", "-i", file, "-an", "-vf", "scale=320:-2,select='gt(scene,0.3)',showinfo", "-f", "null", "-"], { stdio: ["ignore", "ignore", "pipe"] });
    let e = ""; const tm = setTimeout(() => p.kill("SIGKILL"), 120000); p.stderr.on("data", (d) => { e += d; if (e.length > 4e6) e = e.slice(-2e6); }); p.on("error", () => ok([])); p.on("close", () => { clearTimeout(tm); const t = [...e.matchAll(/pts_time:([\d.]+)/g)].map((m) => Math.round(+m[1] * 1000) / 1000).filter((x) => x > 0.3); ok(t.filter((x, i) => !i || x - t[i - 1] > 0.3).slice(0, 200)); }); });
}
// ---- the clickable examples: real edits made on nooi (lib/ex380.json: files in /media). One whose files are gone is left out
const EXF = new URL("./ex380.json", import.meta.url), okName = (f) => /^[A-Za-z0-9][\w.-]{3,80}\.(mp4|webm|jpg|webp)$/.test(String(f || "")) && fs.existsSync(path.join(MEDIA_DIR, String(f)));
// Ready examples. An entry of lib/ex380.json is either a real AI edit kept as files (src, edits[].file), or `shots`: nooi's own clips
// (lib/ex365.json) put one after the other into one film here, once, with free edits on it (drawn in the browser, nothing made up).
// v381: nooi's clips are 752×560 and looked soft once the page drew them larger (and closer still in a camera move). A small clip is
// cleaned of its compression noise, enlarged up to 2× and its edges brought back; one that is already large enough is left as it is
const FILM381 = 1504, sharp381 = (k, fit) => (k > 1.05 ? `hqdn3d=1:1:3:3,${fit},cas=0.6,unsharp=5:5:0.5:5:5:0` : fit);
const FILMS = {}, LIGHT = [], readEx = () => { try { return JSON.parse(fs.readFileSync(process.env.EX380_FILE || EXF, "utf8")); } catch { return []; } };
export async function films380(clips, dir = MEDIA_DIR) {
  for (const x of readEx()) { if (!Array.isArray(x?.shots)) continue; const fs_ = x.shots.map(([g, k]) => clips?.[g]?.[k]); if (!fs_.length || fs_.some((f) => !okName(f))) continue;
    try { const inf = []; for (const f of fs_) inf.push(await probe132(path.join(dir, f))); const k = Math.min(2, FILM381 / Math.max(inf[0].w, inf[0].h)), W = 2 * Math.round((inf[0].w * k) / 2), H = 2 * Math.round((inf[0].h * k) / 2), ds = inf.map((i) => Math.min(5, Math.floor(i.dur * 24) / 24)), n = fs_.length;
      const id = "ex380f-" + crypto.createHash("sha1").update(JSON.stringify([fs_, W, H, 2])).digest("hex").slice(0, 10), mp4 = path.join(dir, id + ".mp4"), pt = Math.max(0, +x.still || 1), jpg = path.join(dir, `${id}-${Math.round(pt * 10)}.jpg`);   // (v382: the second of its picture)
      if (!fs.existsSync(mp4)) { const tmp = path.join(dir, id + ".tmp.mp4"), make = async (sharp) => { const f = inf.flatMap((v, i) => [`[${i}:v]fps=24,trim=duration=${ds[i]},setpts=PTS-STARTPTS,format=yuv420p,${sharp381(sharp ? Math.max(W / v.w, H / v.h) : 1, `scale=${W}:${H}:force_original_aspect_ratio=increase:flags=lanczos,crop=${W}:${H}`)},setsar=1,format=yuv420p[v${i}]`, v.audio ? `[${i}:a:0]aresample=48000,aformat=channel_layouts=stereo,apad,atrim=duration=${ds[i]},asetpts=PTS-STARTPTS[a${i}]` : `anullsrc=r=48000:cl=stereo,atrim=duration=${ds[i]}[a${i}]`]);
        f.push(fs_.map((_, i) => `[v${i}][a${i}]`).join("") + `concat=n=${n}:v=1:a=1[v][a]`); await run132(FF(), ["-y", "-v", "error", ...fs_.flatMap((c) => ["-i", path.join(dir, c)]), "-filter_complex", f.join(";"), "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-pix_fmt", "yuv420p", "-g", "24", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", tmp], 600000); };
        await make(true).catch((e) => { console.warn("room380 sharper example", x.id, String(e.message).slice(0, 200)); return make(false); }); fs.renameSync(tmp, mp4); }
      if (!fs.existsSync(jpg)) await run132(FF(), ["-y", "-v", "error", "-ss", String(pt), "-i", mp4, "-frames:v", "1", "-vf", "scale=640:-2:flags=lanczos", "-q:v", "3", jpg], 30000);
      const lt = hasLight(mp4), lite = lt && "/media/" + lt; if (!lt) LIGHT.push([x.id, mp4]);   // (v383) for slow connections, made after the list is out
      const st = ds.map((_, i) => ds.slice(0, i).reduce((a, b) => a + b, 0)), r2 = (v) => Math.round(v * 100) / 100, dur = r2(st[n - 1] + ds[n - 1]);
      FILMS[x.id] = { id: x.id, name: x.name, src: "/media/" + id + ".mp4", ...(lite ? { lite } : {}), poster: "/media/" + path.basename(jpg), dur, w: W, h: H, cuts: st.slice(1).map(r2), edits: x.edits.map((e, i) => ({ id: "f" + i, tool: e.tool, a: r2(st[e.shot] + ds[e.shot] * (e.from ?? 0)), b: Math.min(dur, r2(st[e.shot] + ds[e.shot] * (e.to ?? 1))), o: { mode: "free", free: e.free, ...(e.amount ? { amount: e.amount } : {}), ...(e.at ? { at: e.at } : {}) } })) };
    } catch (e) { console.warn("room380 example", x.id, String(e.message).slice(0, 200)); } }
  for (const [id, f] of LIGHT.splice(0)) await light383(f).then((n) => { if (FILMS[id]) FILMS[id].lite = "/media/" + n; }).catch((e) => console.warn("room380 light copy", id, String(e.message).slice(0, 160)));
}
/** the examples whose files are all there */
export function examples380() {
  return readEx().map((x) => { if (Array.isArray(x?.shots)) return FILMS[x.id] || null; if (!x || !okName(x.src)) return null;
    const lt = hasLight(path.join(MEDIA_DIR, x.src)); return { ...x, src: "/media/" + x.src, ...(lt ? { lite: "/media/" + lt } : {}), poster: okName(x.poster) ? "/media/" + x.poster : null, edits: (x.edits || []).filter((e) => okName(e.file) || e.o?.free).map(({ file, pics, ...e }) => ({ ...e, ...(file ? { url: "/media/" + file } : {}), pics: (pics || []).filter(okName).map((p) => "/media/" + p) })) }; }).filter((x) => x && x.edits.length);
}
const MAXP = 60;
export function registerRoom380(app, requireUser, fileOfOwn) {
  const bad = (en, ar, code = 400) => Object.assign(new Error(en), { code, errorAr: ar });
  const wrap = (fn) => async (req, res) => { try { res.set("Cache-Control", "no-store"); res.json(await fn(req)); } catch (e) { res.status(e.code >= 400 && e.code < 600 ? e.code : 500).json({ error: e.code ? e.message : "Something went wrong", ...(e.errorAr ? { errorAr: e.errorAr } : {}) }); } };
  app.get(["/edit-room", "/edit-room/"], (req, res) => { res.set("Cache-Control", "no-cache"); res.sendFile(path.resolve("public/studio/room.html")); });
  app.get("/v1/room380/examples", wrap(() => ({ examples: examples380() })));
  // (v383) the light copy of one's own video: asked for only when the connection can't carry the original. Answers at once: {url} or {busy}
  app.post("/v1/room380/light", requireUser, wrap(async (req) => { const f = await fileOfOwn(req.user, req.body || {}), n = hasLight(f); if (n) return { url: "/media/" + n }; light383(f).catch((e) => console.warn("room380 light copy", String(e.message).slice(0, 160))); return { busy: true }; }));
  const SH = new Map(); app.post("/v1/room380/shots", requireUser, wrap(async (req) => { const f = await fileOfOwn(req.user, req.body || {}), k = path.basename(f); if (!SH.has(k)) { if (SH.size > 300) SH.clear(); SH.set(k, shots380(f)); } const inf = await probe132(f); return { cuts: await SH.get(k), dur: inf.dur, w: inf.w, h: inf.h, fps: inf.fps }; }));
  // the projects of a customer (addresses and settings only — the videos are jobs and uploads of the same account)
  const mine = (req) => { const U = user(req.user.uid); return (U.room380 = U.room380 || {}); }, okId = (id) => { if (!/^r[a-z0-9]{5,24}$/.test(id)) throw bad("Unknown project.", "مشروع غير معروف.", 404); return id; };
  app.get("/v1/room380/projects", requireUser, wrap((req) => ({ projects: Object.values(mine(req)).sort((a, b) => b.at - a.at) })));
  app.put("/v1/room380/projects/:id", requireUser, wrap((req) => { const id = okId(req.params.id), M = mine(req), d = req.body && req.body.doc; if (!d || typeof d !== "object" || JSON.stringify(d).length > 120000) throw bad("This project is too large to save.", "هذا المشروع أكبر من أن يُحفظ.", 413);
    if (!M[id] && Object.keys(M).length >= MAXP) { const old = Object.values(M).sort((a, b) => a.at - b.at)[0]; delete M[old.id]; }
    M[id] = { id, at: Date.now(), doc: d }; save(); return { ok: true, at: M[id].at }; }));
  app.delete("/v1/room380/projects/:id", requireUser, wrap((req) => { delete mine(req)[okId(req.params.id)]; save(); return { ok: true }; }));
}
