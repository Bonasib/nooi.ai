import { fillExact } from "./exactfill360";
import { understandAll } from "./mate";
import { rateOf, exactOf } from "./engine/exact360";
import { tc360 } from "./time360";
import { bh360 } from "./ui/Behind360";
import { VIEW360 } from "./engine/render";
import { drawTemplate } from "./motion/render";
import { defaultsOf, templateOf } from "./motion/templates";
import * as P278 from "./actions278";
import { exportProject, mixSound } from "./engine/export";
import "@nooi/ui/src/tokens.css";
import { NATIVE } from "./site";
import "./app.css";
import "./i18n";
import { createRoot } from "react-dom/client";
import { emptyProject, migrate, mediaClip, addClip, addTrack, textClip, followOffset, twinOf, layoutScene369 } from "@nooi/editor-core";
import i18n from "./i18n";
import { App } from "./App";
import { Recover360, watchChunks360 } from "./ui/Recover360";
import { api } from "./api";
import { editor, openProject, toast, autosave, playerRef, ui, setAgentNOf } from "./state";
setAgentNOf(agentN);
import * as A from "./actions";
import { getJSON } from "./media/idb";
import { installShortcuts } from "./shortcuts";
import { syncCloud359, watchCloud359, checkCloud359, openCloudId371 } from "./cloud359";
import { agentN, agentTick, watchAgent371 } from "./agent371";
import { hasLegacy, importLegacy } from "./legacy";
import { assetFromJob, visualsFor, urlOf, knownAssets, uploadAsset } from "./media/library";
knownAssets(() => editor.project.assets);
import { initPics } from "./motion/pics";

setTimeout(() => void import("./engine/text").then((m) => m.motionFonts383()), 1500);   // (v383)
async function boot() {
  const q = new URLSearchParams(location.search);
  // 1) a project named in the address, 2) the last one on this device, 3) the old editor's edit (once), 4) a new one
  let opened = false;
  const pid = q.get("project");
  if (pid) { const p = await getJSON("proj_" + pid); if (p) { await openProject(p); opened = true; } }
  const opened0 = opened;   // (v371) a project named in the address that isn't on this device comes from the account
  if (!opened) { const last = localStorage.getItem("nooi-studio-last"); const p = last ? await getJSON("proj_" + last) : null; if (p && !q.has("new")) { await openProject(p); opened = true; } }
  if (!opened && !q.has("job") && hasLegacy() && !localStorage.getItem("nooi-studio-legacy")) {   // (v232: a video named in the address wins; the old edit comes over on the next visit)
    const p = await importLegacy(i18n.t("proj.fromEditor")); localStorage.setItem("nooi-studio-legacy", "1");
    if (p) { await openProject(p); opened = true; autosave(); toast(i18n.t("proj.broughtOver"), "ok"); }
  }
  if (!opened) await openProject(emptyProject({ name: i18n.t("proj.untitled") }));
  await api.init();
  // ?job=<id>: a nooi.ai result opened in the studio (from the site's "Edit in the studio")
  const job = q.get("job");
  // (v395) several, separated by commas (a film plan's chosen takes): one after the other on the main track
  if (job && api.online) { let at = 0; for (const id of job.split(",").filter(Boolean).slice(0, 24)) try { const j = await api.job(id); const a = assetFromJob({ ...j, resultUrl: (j as unknown as { url?: string }).url || j.resultUrl }); if (a) { const c = mediaClip(a, at); at += c.dur; editor.run("open job", (d) => { d.assets[a.id] = a; addClip(d, c); }); autosave(); } } catch { toast(i18n.t("proj.jobMissing"), "warn"); } }
  // (v359) your projects on this device too: once signed in, an empty editor opens the newest project on the account, and a project
  // changed on another device opens in its newer version; then it keeps looking while open (cloud359.ts)
  { const fresh = !job && !pid && !q.has("new"); let synced = false;
    const once = () => { if (synced || !api.online || !api.me.signedIn) return; synced = true; if (pid && !opened0) { void openCloudId371(pid).then((ok) => { void agentTick(); if (!ok) toast(i18n.t("ag371.missing"), "warn"); (window as unknown as { __sync359?: string }).__sync359 = ok ? "opened" : "missing"; }); return; } void syncCloud359(fresh).then((r) => { (window as unknown as { __sync359?: string }).__sync359 = r; }); };
    once(); api.on(once); watchCloud359(); watchAgent371(); (window as unknown as { __agent371?: unknown }).__agent371 = agentTick; }
  if (q.has("job") || q.has("project") || q.has("new")) history.replaceState(null, "", location.pathname);
  void migrate;
}
// pictures, length, filmstrip and waveform for assets that lack them (nooi results, older projects) — one at a time, once each;
// kept in the project without an undo step
const tried = new Set<string>(); let filling = false;
async function fillVisuals() {
  if (filling) return; filling = true;
  try {
    for (;;) {
      const a = Object.values(editor.project.assets).find((x) => (x.kind === "video" && !x.strip) || ((x.kind === "video" || x.kind === "audio") && !x.waveform && x.hasAudio !== false) ? !tried.has(x.id) : false);
      if (!a) break; tried.add(a.id);
      const add = await visualsFor(a).catch(() => null);
      if (add && editor.project.assets[a.id]) { editor.run("pictures", (d) => { const x = d.assets[a.id]; if (!x) return; const keep = x.frames ? { fps: x.fps, duration: x.duration } : x.samples ? { duration: x.duration } : {}; Object.assign(x, add, keep); }); editor.past.pop(); autosave(); }   // (v360) the exact length counted from the file wins
    }
  } finally { filling = false; }
}
editor.subscribe(() => { if (Object.values(editor.project.assets).some((x) => !tried.has(x.id) && (x.kind === "video" || x.kind === "audio"))) setTimeout(() => void fillVisuals(), 300); });
// (v360) the exact length of every video (frames) and sound (samples), read in the background
editor.subscribe(() => { setTimeout(() => void fillExact(), 200); });
// (v357) files kept only on this device (added before signing in, brought over from the old editor, or whose upload was cut off)
// are sent to the account in the background, one at a time — the project saved on the account then opens on any device. Files
// added in the last two minutes are left to the Media panel's own upload; the server keeps one copy of the same bytes anyway.
const sent357 = new Set<string>(); let sending357 = false;
async function syncLocal357() {
  if (sending357 || !api.online || !api.me.signedIn) return; sending357 = true;
  try {
    for (;;) {
      const a = Object.values(editor.project.assets).find((x) => x.src.startsWith("local:") && !sent357.has(x.id) && Date.now() - (x.createdAt || 0) > 120e3 && (x.size || 0) < 1.5e9 && x.kind !== "font");
      if (!a) break; sent357.add(a.id);
      const url = await uploadAsset(a).catch(() => null);
      if (url && editor.project.assets[a.id]?.src === a.src) { editor.run("uploaded", (d) => { if (d.assets[a.id]) d.assets[a.id].src = url; }); editor.past.pop(); autosave(); }
    }
  } finally { sending357 = false; }
}
let sync357T = 0; editor.subscribe(() => { clearTimeout(sync357T); sync357T = window.setTimeout(() => void syncLocal357(), 4000); });
// (v380) scenes and angles that finished while the editor was closed go to their place as soon as it opens
const back380 = () => { if (api.online && api.me.signedIn) void import("./angles378").then((m) => m.resume378()); }; api.on(back380); editor.subscribe(back380);
api.on(() => { clearTimeout(sync357T); sync357T = window.setTimeout(() => void syncLocal357(), 4000); });
installShortcuts();
watchChunks360();
createRoot(document.getElementById("root")!).render(<Recover360><App /></Recover360>);
// (v360, N01) opening the last project can't leave the editor blank: a project that fails to open is put aside (kept on the
// device, untouched) and a new empty one opens with a note; ?projects=1 opens the project list
boot().catch((e) => { console.error("boot failed", e); try { localStorage.removeItem("nooi-studio-last"); } catch { /* */ } void openProject(emptyProject({ name: i18n.t("proj.untitled") })).then(() => toast(i18n.t("x360.rc.reopened"), "warn")); })
  .finally(() => { (window as unknown as { __boot360?: boolean }).__boot360 = true; document.getElementById("boot360")?.remove(); if (new URLSearchParams(location.search).has("projects")) ui.set({ projectsOpen: true }); });
if ("serviceWorker" in navigator && location.protocol === "https:" && !NATIVE && location.pathname.startsWith("/studio/")) navigator.serviceWorker.register("/studio/sw.js", { scope: "/studio/" }).catch(() => undefined);
window.addEventListener("beforeunload", (e) => { if (editor.dirty) { autosave(); e.preventDefault(); } });
// for tests and the agents (the same named commands the AI prompt edit will use)
initPics(async (id) => { const a = editor.project.assets[id]; return a ? (await urlOf(a)) || null : null; }, () => playerRef.current?.redraw());   // (v247) pictures in motion scenes
(window as unknown as Record<string, unknown>).__studio = { layers369: { add: (i: never, o: never) => import("./ui/Layers369").then((m) => m.addPieces369(i, o)) }, x360: { rateOf, exactOf, tc360, bh: bh360, VIEW: VIEW360 }, editor, api, actions: A, pro: P278, engine: { exportProject, mixSound }, mate: { understandAll: (q: string) => understandAll(q, i18n.t.bind(i18n) as never) }, motion: { drawTemplate, defaultsOf, templateOf }, ui, core: { layout369: layoutScene369, addTrack, textClip, addClip, followOffset, twinOf }, agents: { subjectBox: (c: unknown) => import("./media/track").then((m) => m.subjectBox(editor.project, c as never)), fit319: () => import("./mate").then((m) => m.fit319()) }, v327: () => import("./ui/Voice327"), sfx: () => import("./media/sfx"), synth357: () => import("./media/synth"), v325: () => Promise.all([import("./ui/Backdrop"), import("./media/hand"), import("./ui/Pro"), import("./media/backdrop")]), get player() { return playerRef.current; }, v359: { syncCloud359, checkCloud359, aiEdit: () => import("./ui/AiEdit359"), mate: () => import("./mate"), text: () => import("./engine/text") } };
