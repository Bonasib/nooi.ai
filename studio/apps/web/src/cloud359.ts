// (v359) Your projects on every device. The editor saved each project to the account, but a device that hadn't opened it before
// started on an empty "Untitled project" (its own last one) — the projects were there only inside Projects → On your account. And a
// device with an older copy wrote it over the newer one on its first save (it sent no "what I last saw" with the save).
// Now, once signed in: an empty editor opens the newest project on the account; a project changed on another device opens in its
// newer version (or, with changes not saved here yet, asks); every save says which account copy it was made on, so the server
// refuses a save from a device that hasn't seen the newer one (v149's 409 — the editor then asks).
import { api } from "./api";
import { setAgentSeen } from "./agent371";
import { editor, cloudId, openProject, setCloudBase, getCloudBase, cloudSaving395, toast, ui } from "./state";
import { getJSON, putJSON } from "./media/idb";
import i18n from "./i18n";
import type { Project } from "@nooi/editor-core";

type Row = { id: string; name: string; updated: number; devAt?: number };
const isEmpty = (p: Project) => !p.tracks.some((t) => t.clips.length) && !Object.keys(p.assets || {}).length;
const at = (r: Row) => r.devAt || r.updated || 0;
async function rows(): Promise<Row[]> { const l = (await api.listProjects()) as Row[]; return l.filter((x) => x.id.startsWith("st")).sort((a, b) => at(b) - at(a)); }
async function localAt(id: string): Promise<number> { const idx = (await getJSON<{ id: string; updated: number }[]>("projects")) || []; return idx.find((x) => x.id === id)?.updated || 0; }
/** the account copy opened here and kept on this device (without sending it back) */
export async function openCloud359(r: Row): Promise<boolean> {
  try { const g = await api.getProject(r.id); const st = (g.doc as { studio?: Project } | undefined)?.studio; if (!st) return false;
    await openProject(st); setCloudBase(at(r)); const p = editor.project; setAgentSeen(r.id, (g as { agentSeq?: number }).agentSeq || 0);   // (v371: the AI agent's edits so far are in this copy)
    await putJSON("proj_" + p.id, p); localStorage.setItem("nooi-studio-last", p.id);
    const idx = (await getJSON<{ id: string; name: string; updated: number }[]>("projects")) || []; await putJSON("projects", [{ id: p.id, name: p.name, updated: Date.now() }, ...idx.filter((x) => x.id !== p.id)].slice(0, 100));
    ui.set({ saved: "saved" }); return true; } catch { return false; }
}
/** (v371) a project on the account opened by its id (an AI agent's address, or the project it is working on) */
export async function openCloudId371(id: string): Promise<boolean> { const r = (await rows().catch(() => [] as Row[])).find((x) => x.id === id); return !!r && openCloud359(r); }
/** after the editor opened (boot): fresh = it opened an empty project (nothing named in the address) */
export async function syncCloud359(fresh: boolean): Promise<string> {
  if (!api.online || !api.me.signedIn) return "off"; const list = await rows().catch(() => [] as Row[]); if (!list.length) return "none";
  const cur = editor.project, row = list.find((x) => x.id === cloudId(cur.id));
  if (fresh && isEmpty(cur) && list[0].id !== cloudId(cur.id)) { if (await openCloud359(list[0])) { toast(i18n.t("proj.fromCloud", { name: list[0].name }), "ok"); return "opened"; } return "fail"; }
  if (!row) return "local";
  const mine = await localAt(cur.id), theirs = at(row);
  if (theirs > mine + 10000) { if (await openCloud359(row)) { toast(i18n.t("proj.newer"), "ok"); return "newer"; } return "fail"; }
  setCloudBase(theirs); return "same";
}
let asked = 0;
/** while the editor is open: every minute and when the tab comes back, look for a newer copy made on another device */
export async function checkCloud359(): Promise<string> {
  if (typeof document !== "undefined" && document.hidden) return "hidden";
  if (!api.online || !api.me.signedIn) return "off"; if (!getCloudBase()) return "nobase"; const id0 = editor.project.id;
  const list = await rows().catch(() => [] as Row[]);
  // (v395) read after the answer, not before it: a save of our own that ended meanwhile was taken for another device's newer copy, and
  // the project was opened again under the hands (the selection gone, the last second of edits with it)
  const base = getCloudBase(); if (!base || editor.project.id !== id0 || cloudSaving395()) return "busy"; const row = list.find((x) => x.id === cloudId(editor.project.id)); if (!row) return "none";
  const theirs = at(row); if (theirs <= base + 2000 || theirs === asked) return "same";
  if (ui.get().saved === "saved" && !editor.dirty) { if (await openCloud359(row)) { toast(i18n.t("proj.newer"), "ok"); return "newer"; } return "fail"; }
  asked = theirs; toast(i18n.t("proj.newerAsk"), "warn", { label: i18n.t("proj.openNewer"), run: () => void openCloud359(row) }); return "asked";
}
export function watchCloud359() {
  setInterval(() => void checkCloud359(), 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) void checkCloud359(); });
}
