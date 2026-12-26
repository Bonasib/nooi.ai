// (v371) An AI agent connected to the account (Claude, ChatGPT… through nooi's MCP) builds in the project that is open here. Every
// few seconds the editor asks the server for the agent's latest edits and makes them on the screen — the same edits, by the same
// code, as on the account's copy (editor-core agent371.ts), each request one undo step — and answers what the agent asks of an
// open editor: exact frames, the export, and a sentence for the editor's own agents. Tests: tests/v371.py
import { applyEdits371, migrate, seen371, type Op371, type Project } from "@nooi/editor-core";
import { api } from "./api";
import i18n from "./i18n";
import { autosave, cloudId, editor, getCloudBase, playerRef, saveCloud, toast, ui } from "./state";
import { openCloudId371 } from "./cloud359";
import { diff377, glow377, leave377, pointAt377, snap377 } from "./crew377";

const t = (k: string, o?: Record<string, unknown>) => i18n.t(k, o) as string;
interface Want { rid: string; kind: "look" | "say" | "export"; res?: "720p" | "1080p" | "4k"; times?: number[]; say?: string; after?: number }
interface Poll { owned: boolean; seq: number; ops: Op371[]; gap?: boolean; want: Want[]; agent?: { id: string; name: string; at: number } | null; idle?: boolean }
const KEY = "nooi.ag371";
const book = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } };
export const agentSeen = (id: string) => book()[id] || 0;
export function setAgentSeen(id: string, n: number) { try { const b = book(); delete b[id]; b[id] = n; const k = Object.keys(b); while (k.length > 60) delete b[k.shift()!]; localStorage.setItem(KEY, JSON.stringify(b)); } catch { /* private mode */ } }
/** what a save sends with it: how many of the agent's edits are in it already (nothing until the server said this project is ours) */
let owned = ""; export const agentN = (id: string) => (owned === id ? agentSeen(id) : undefined);

function apply(op: Op371, id: string) {
  if (!seen371(editor.project, op.seed)) {
    const empty = !editor.project.tracks.some((x) => x.clips.length), was = snap377(); editor.run("AI agent", (p) => { applyEdits371(p, op.edits, op.seed, false); });
    requestAnimationFrame(() => { const ids = diff377(was); if (ids.length) { pointAt377("guest", op.label || t("ag371.edit"), ids[0], t("ag377.guest")); glow377(ids, "#7DD3FC"); leave377(2600); } });   // (v377) its cursor shows where it worked
    playerRef.current?.resize(); playerRef.current?.prune(); if (empty) playerRef.current?.seek(0); autosave();
  }
  setAgentSeen(id, op.n);
}
const send = (project: string, rid: string, o: Record<string, unknown>) => api.req("/v1/studio371/answer", { json: { project, rid, ...o } });
const b64 = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = no; r.readAsDataURL(b); });

async function look(id: string, w: Want) {
  const { stills } = await import("./engine/export"), { codeErrors } = await import("./motion/code"), p = migrate(JSON.parse(JSON.stringify(editor.project))) as Project;
  const k = Math.min(1, 640 / Math.max(p.width, p.height)), W = Math.round((p.width * k) / 2) * 2, H = Math.round((p.height * k) / 2) * 2, shots = await stills(p, w.times || [0], W, H, 3);
  const frames = []; for (const s of shots) frames.push({ t: s.t, data: await b64(s.blob) });
  const problems = p.tracks.flatMap((x) => x.clips).filter((c) => codeErrors.has(c.id)).map((c) => `Motion code in "${c.name || c.id}" (${c.id}) failed: ${codeErrors.get(c.id)}`);
  await send(id, w.rid, { frames, problems });
}
async function say(id: string, w: Want) {
  const M = await import("./mate"); M.FREE371.on = true; const did: string[] = [], failed: string[] = [];
  try {
    const { cards, missed } = M.understandAll(w.say || "", (k, o) => i18n.getFixedT(/[\u0600-\u06ff]/.test(w.say || "") ? "ar" : "en")(k, o) as string), late = (c: { late?: boolean | number }) => Number(c.late === true ? 1 : c.late || 0);
    toast(t("ag371.say", { q: (w.say || "").slice(0, 80) }), "info");
    for (const c of [...cards].sort((a, b) => late(a) - late(b))) try { await c.run(); did.push(c.title); } catch (e) { failed.push(c.title + ": " + String((e as Error).message || e)); break; }
    await saveCloud(); await send(id, w.rid, { did, failed, missed });   // (saved first: what the agent reads next is what is on the screen)
  } finally { M.FREE371.on = false; }
}
async function make(id: string, w: Want) {
  const X = await import("./engine/export"), p = migrate(JSON.parse(JSON.stringify(editor.project))) as Project; let last = 0; toast(t("ag371.export"), "info");
  const on = (k: number) => { if (Date.now() - last > 2500) { last = Date.now(); void send(id, w.rid, { progress: k }).catch(() => undefined); } };
  const o = { ...p.export, res: w.res || ("1080p" as const), fps: p.fps, quality: "high" as const, codec: null, size: null, loud: X.loudFor(p.export.preset), onProgress: on };
  const r = await X.exportProject(p, { ...o, format: "mp4" }).catch((e) => { if ((e as { code?: string }).code !== "NO_ENCODER") throw e; return X.exportProject(p, { ...o, format: "webm" }); });
  const url = await api.upload(r.blob, r.name), path = url.replace(/^https?:\/\/[^/]+/, ""), j = await api.req<{ id?: string }>("/v1/clips140", { json: { url: path, title: p.name, dur: r.seconds } }).catch(() => ({}) as { id?: string });
  await send(id, w.rid, { url: path, job: j.id, seconds: Math.round(r.seconds * 100) / 100 }); toast(t("ag371.exported"), "ok");
}

let busy = false, offered = ""; const queue: { id: string; w: Want }[] = [];
async function work() {
  if (busy) return; busy = true;
  try { for (let q; (q = queue.shift()); ) { const { id, w } = q; if (cloudId(editor.project.id) !== id) continue;
    try { await (w.kind === "look" ? look(id, w) : w.kind === "say" ? say(id, w) : make(id, w)); } catch (e) { await send(id, w.rid, { error: String((e as Error).message || e).slice(0, 280) }).catch(() => undefined); } } }
  finally { busy = false; }
}
let idle = false;
/** one round: the agent's edits made here, its requests answered. Returns what happened (tests) */
export async function agentTick(): Promise<string> {
  if (!api.online || !api.me.signedIn) return "off"; const p0 = editor.project, id = cloudId(p0.id), kept = getCloudBase() > 0;
  const r = await api.req<Poll>(`/v1/studio371/poll?project=${kept ? id : ""}&after=${agentSeen(id)}`).catch(() => null); if (!r) return "none"; idle = !!r.idle;
  if (cloudId(editor.project.id) !== id) return "moved"; if (r.owned) owned = id;
  if (r.agent && r.agent.id !== id && offered !== r.agent.id) {   // the agent works on another project: an untouched editor goes there, else it offers to
    const a = r.agent, blank = !p0.tracks.some((x) => x.clips.length) && !Object.keys(p0.assets).length; offered = a.id;
    if (blank && !editor.inTx) { if (await openCloudId371(a.id)) { toast(t("ag371.opened", { name: a.name }), "ok"); return "opened"; } } else toast(t("ag371.other", { name: a.name }), "info", { label: t("ag371.open"), run: () => void openCloudId371(a.id) });
  }
  if (r.gap && !editor.dirty && ui.get().saved === "saved") { if (await openCloudId371(id)) return "reloaded"; }   // (more edits than are kept: the account's copy has them all)
  let n = 0; for (const op of r.ops) { if (editor.inTx) return "dragging"; apply(op, id); n++; toast(t("ag371.did", { what: op.label || t("ag371.edit") }), "ok"); }
  for (const w of r.want) queue.push({ id, w }); if (queue.length) void work(); return n ? "applied " + n : "same";
}
let running = false;
export function watchAgent371() {
  const round = async () => { if (running) return; running = true; try { if (!document.hidden || busy) await agentTick(); } finally { running = false; } };
  let k = 0; setInterval(() => { k++; if (!idle || k % 12 === 0) void round(); }, 2500);   // (no connection on this account: once in half a minute)
  document.addEventListener("visibilitychange", () => { if (!document.hidden) void round(); });
}
