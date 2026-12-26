// (v378) the links sent to clients for this project and the notes they wrote (lib/review378.js), kept in one place for the dialog,
// the header's count and the marks. A note is never carried out by itself: the owner taps "Let the agents do it".
import { api } from "./api";
import { cloudId, editor } from "./state";
export interface Note378 { id: string; name: string; text: string; t: number; x: number | null; y: number | null; at: number; done: boolean }
export interface Link378 { token: string; project: string; title: string; url: string; at: number; seen: number; approved: { name: string; at: number } | null; notes: Note378[] }
export const rev378: { id: string; links: Link378[]; ls: Set<() => void> } = { id: "", links: [], ls: new Set() };
const tell = () => rev378.ls.forEach((f) => f());
export const pid378 = () => cloudId(editor.project.id);
export async function loadReviews378() { const id = pid378(); if (!api.online || !api.me.signedIn) return; try { const r = await api.req<{ links: Link378[] }>("/v1/review378?project=" + encodeURIComponent(id)); if (pid378() !== id) return; rev378.id = id; rev378.links = r.links; tell(); } catch { /* offline: what is known stays */ } }
export const open378 = () => (rev378.id === pid378() ? rev378.links.reduce((n, l) => n + l.notes.filter((x) => !x.done).length, 0) : 0);
export async function makeLink378(url: string, title: string) { const l = await api.req<Link378>("/v1/review378", { json: { project: pid378(), title, url } }); rev378.id = pid378(); rev378.links = [l, ...rev378.links.filter((x) => x.project === l.project)]; tell(); return l; }
export async function doneNote378(token: string, note: string, done: boolean) { const l = await api.req<Link378>("/v1/review378/" + token, { method: "PATCH", json: { note, done } }); rev378.links = rev378.links.map((x) => (x.token === token ? l : x)); tell(); }
export async function dropLink378(token: string) { await api.req("/v1/review378/" + token, { method: "DELETE" }); rev378.links = rev378.links.filter((x) => x.token !== token); tell(); }
