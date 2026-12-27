// (v380) The editor has two modes. Light = Edit Room (/edit-room): one video, a tool, a moment. Pro = this editor, unchanged. The same
// switch stands at the top of both; going to Light takes the picked video clip along. The examples of Light open here as projects of
// their own: what is open now is saved first and one tap brings it back.
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Btn } from "@nooi/ui";
import type { MediaClip } from "@nooi/editor-core";
import * as A from "../actions";
import { api } from "../api";
import { getJSON, putJSON } from "../media/idb";
import { serverPath } from "../media/library";
import { NATIVE } from "../site";
import { autosave, editor, openProject, saveCloud, toast, ui, useUI } from "../state";
import { ensureOnServer } from "./AIPanel";
import { studioProject } from "../room/toStudio";
import { Card } from "../room/card";
import type { Example } from "../room/data";
import { WORDS } from "../room/words";
import type { Word } from "../room/words";

const picked = () => { const c = A.sel1(), a = c?.type === "media" ? editor.project.assets[(c as MediaClip).asset] : null; return a?.kind === "video" ? a : null; };
/** what is open is kept before leaving it: on this device at once, on the account when signed in */
async function keepNow() { const p = editor.project; if (!p.tracks.some((t) => t.clips.length) && !Object.keys(p.assets).length) return; await putJSON("proj_" + p.id, p); const idx = (await getJSON<{ id: string; name: string; updated: number }[]>("projects")) || []; await putJSON("projects", [{ id: p.id, name: p.name, updated: Date.now() }, ...idx.filter((x) => x.id !== p.id)].slice(0, 100)); localStorage.setItem("nooi-studio-last", p.id); editor.dirty = false; if (api.me.signedIn) await Promise.race([saveCloud(), new Promise((r) => setTimeout(r, 4000))]); }
export async function toLight() {
  const a = picked(); let q = ""; try { await keepNow(); if (a) { const w = a.job ? { job: a.job } : serverPath(a.src) ? { src: serverPath(a.src)! } : api.me.signedIn ? await ensureOnServer(a) : null; if (w) q = "?" + (w.job ? "job=" + encodeURIComponent(w.job) : "src=" + encodeURIComponent(serverPath(w.src!) || w.src!) + "&name=" + encodeURIComponent(a.name)); } } catch { /* the page opens without the clip */ }
  location.href = "/edit-room" + q;
}
export function ModePro() { const { t } = useTranslation(); if (NATIVE) return null; return <div className="mode380" role="group" aria-label={t("m380.mode")} data-testid="mode"><button type="button" aria-pressed={false} title={t("m380.lightD")} onClick={() => void toLight()} data-testid="mode-light">{t("m380.light")}</button><button type="button" aria-pressed title={t("m380.proD")}>{t("m380.pro")}</button></div>; }

let list: Promise<Example[]> | null = null;
export function useExamples380() { const [l, set] = useState<Example[]>([]); useEffect(() => { list = list || api.req<{ examples: Example[] }>("/v1/room380/examples").then((r) => r.examples).catch(() => { list = null; return []; }); void list.then(set); }, []); return l; }
export async function openExample380(x: Example) {
  const ar = ui.get().lang === "ar" ? 1 : 0, back = editor.project, had = back.tracks.some((t) => t.clips.length) || Object.keys(back.assets).length > 0; await keepNow();
  const { freeOf } = await import("../room/free");
  await openProject(studioProject({ name: x.name[ar], url: x.src, dur: x.dur, w: x.w, h: x.h, pieces: x.edits.map((e) => ({ a: e.a, b: e.b, ...(e.url ? { url: e.url } : { free: freeOf(e.tool, e.o || {}) }), name: WORDS[("t_" + e.tool) as Word][ar] })) })); autosave(); ui.set({ projectsOpen: false });
  const { default: i18n } = await import("../i18n"); toast(i18n.t("m380.opened"), "ok", had ? { label: i18n.t("m380.back"), run: () => void keepNow().then(() => openProject(back)).then(autosave) } : undefined);
}
/** the examples as moving cards: the edited seconds play under the mouse; a tap opens one as a project of its own */
export function Examples380({ title }: { title?: boolean }) {
  const { t } = useTranslation(); const l = useExamples380(); useUI((s) => s.lang); if (!l.length) return null;
  return (<div className="ex380" data-testid="ex380">{title && <><span className="ns-lbl">{t("m380.examples")}</span><p className="hint">{t("m380.examplesD")}</p></>}<div>{l.map((x) => <Card key={x.id} x={x} on={() => void openExample380(x)} />)}</div></div>);
}
export function LightBtn() { const { t } = useTranslation(); if (NATIVE) return null; return <Btn icon="sparkle" onClick={() => void toLight()} testid="open-light">{t("m380.openLight")}</Btn>; }
