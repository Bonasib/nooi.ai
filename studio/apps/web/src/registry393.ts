// (v393) One list of the editor's actions: its name, icon, keys, what it does and — when it can't run now — why, in words. The command
// list (Ctrl+K), the keyboard, the shortcuts sheet and the tools' hints all read it, so a new action is written once.
import { clipEnd, duration, findClip } from "@nooi/editor-core";
import type { MediaClip } from "@nooi/editor-core";
import { autosave, editor, playerRef, saveCloud, toast, ui } from "./state";
import type { Tool } from "./state";
import * as A from "./actions";
import i18n from "./i18n";
import { canAlign } from "./ui/Stack393";

export type Group = "edit" | "play" | "view" | "tool" | "file";
export interface Action { id: string; name: string; icon: string; group: Group; keys?: string[]; run: () => void; why?: () => string | null; quiet?: boolean }
const need = {
  one: () => (editor.selection.length ? null : "s393.w.pick"),
  media: () => { const c = A.sel1(); return !c ? "s393.w.pick" : c.type !== "media" ? "s393.w.media" : null; },
  sound: () => { const c = A.sel1(); if (!c) return "s393.w.pick"; const a = c.type === "media" ? editor.project.assets[(c as MediaClip).asset] : null; return a?.kind === "video" && a.hasAudio !== false ? null : "s393.w.noSound"; },
  any: () => (duration(editor.project) > 0 ? null : "s393.w.empty"),
};
const pl = () => playerRef.current; let shuttle = 0;
const tool = (x: Tool, k: string): Action => ({ id: "tool." + x, name: "tool." + x, icon: x, group: "tool", keys: [k], run: () => ui.set({ tool: x }) });
/** the clip under the playhead cut there needs the playhead inside a clip that isn't locked */
const underHead = () => { const t = pl()?.clock.t ?? 0; return editor.project.tracks.some((x) => !x.locked && x.clips.some((c) => t > c.start + 1e-3 && t < clipEnd(c) - 1e-3)) ? null : "s393.w.head"; };
export const ACTIONS: Action[] = [
  { id: "split", name: "act.split", icon: "split", group: "edit", keys: ["S"], run: () => A.split(), why: () => need.any() || underHead() },
  { id: "delete", name: "act.delete", icon: "trash", group: "edit", keys: ["Delete", "Backspace"], run: () => A.del(false), why: need.one },
  { id: "rippleDelete", name: "act.rippleDelete", icon: "gap", group: "edit", keys: ["Shift+Delete", "Shift+Backspace"], run: () => A.del(true), why: need.one },
  { id: "duplicate", name: "act.duplicate", icon: "copy", group: "edit", keys: ["Mod+D"], run: () => { A.duplicate(); }, why: need.one },
  { id: "copy", name: "s393.k.copy", icon: "copy", group: "edit", keys: ["Mod+C"], run: () => { A.copy(); }, why: need.one, quiet: true },
  { id: "paste", name: "s393.k.paste", icon: "copy", group: "edit", keys: ["Mod+V"], run: () => { A.paste(); } },
  { id: "undo", name: "act.undo", icon: "undo", group: "edit", keys: ["Mod+Z"], run: () => { A.undo(); }, why: () => (editor.canUndo || editor.inTx ? null : "s393.w.undo") },
  { id: "redo", name: "act.redo", icon: "redo", group: "edit", keys: ["Mod+Shift+Z", "Mod+Y"], run: () => { A.redo(); }, why: () => (editor.canRedo ? null : "s393.w.redo") },
  { id: "all", name: "s393.k.all", icon: "select", group: "edit", keys: ["Mod+A"], run: () => editor.select(editor.project.tracks.flatMap((t) => t.clips.map((c) => c.id))), why: need.any },
  { id: "marker", name: "act.marker", icon: "marker", group: "edit", keys: ["M"], run: () => { A.marker(); } },
  { id: "text", name: "text.add", icon: "text", group: "edit", keys: ["T"], run: () => { A.addText("title"); } },
  { id: "freeze", name: "insp.freeze", icon: "freeze", group: "edit", run: () => { A.freeze(); }, why: need.media },
  { id: "reverse", name: "insp.reverse", icon: "reverse", group: "edit", run: () => A.reverse(), why: need.media },
  { id: "detach", name: "insp.detach", icon: "detach", group: "edit", run: () => { A.detach(); }, why: need.sound },
  { id: "align", name: "s393.a.title", icon: "sync393", group: "edit", run: () => ui.set({ align393: [...editor.selection] }), why: () => (canAlign(editor.project, editor.selection) ? null : "s393.w.two") },
  { id: "play", name: "preview.play", icon: "play", group: "play", keys: ["Space"], run: () => { shuttle = 0; pl()?.toggle(); }, why: need.any },
  { id: "pause", name: "s393.k.pause", icon: "pause", group: "play", keys: ["K"], run: () => { pl()?.pause(); shuttle = 0; }, quiet: true },
  { id: "fwd", name: "s393.k.fwd", icon: "play", group: "play", keys: ["L"], run: () => { shuttle = Math.min(3, shuttle + 1); pl()?.play(); }, quiet: true },
  { id: "back", name: "s393.k.back", icon: "prev", group: "play", keys: ["J"], run: () => { pl()?.pause(); pl()?.seek(Math.max(0, (pl()?.clock.t || 0) - 1)); }, quiet: true },
  { id: "prevF", name: "s393.k.prevF", icon: "prev", group: "play", keys: ["ArrowLeft"], run: () => pl()?.step(-1), quiet: true },
  { id: "nextF", name: "s393.k.nextF", icon: "next", group: "play", keys: ["ArrowRight"], run: () => pl()?.step(1), quiet: true },
  { id: "prevS", name: "s393.k.prevS", icon: "prev", group: "play", keys: ["Shift+ArrowLeft"], run: () => pl()?.step(-editor.project.fps), quiet: true },
  { id: "nextS", name: "s393.k.nextS", icon: "next", group: "play", keys: ["Shift+ArrowRight"], run: () => pl()?.step(editor.project.fps), quiet: true },
  { id: "prevM", name: "s393.k.prevM", icon: "marker", group: "play", keys: ["ArrowUp"], run: () => A.nextMarker(-1) },
  { id: "nextM", name: "s393.k.nextM", icon: "marker", group: "play", keys: ["ArrowDown"], run: () => A.nextMarker(1) },
  { id: "home", name: "s393.k.start", icon: "prev", group: "play", keys: ["Home"], run: () => pl()?.seek(0) },
  { id: "end", name: "s393.k.end", icon: "next", group: "play", keys: ["End"], run: () => pl()?.seek(duration(editor.project)) },
  { id: "zoomIn", name: "tl.zoomIn", icon: "zoomIn", group: "view", keys: ["+", "="], run: () => A.zoom(1.25) },
  { id: "zoomOut", name: "tl.zoomOut", icon: "zoomOut", group: "view", keys: ["-"], run: () => A.zoom(1 / 1.25) },
  { id: "snap", name: "tl.snap", icon: "snap", group: "view", run: () => ui.set({ snap: !ui.get().snap }) },
  { id: "clear", name: "s393.k.clear", icon: "close", group: "view", keys: ["Escape"], run: () => { editor.select([]); ui.set({ preview: null }); }, quiet: true },
  { id: "commands", name: "palette.open", icon: "search", group: "view", keys: ["Mod+K"], run: () => ui.set({ paletteOpen: true }), quiet: true },
  { id: "keys", name: "s393.k.sheet", icon: "words", group: "view", keys: ["?"], run: () => ui.set({ keysOpen: true }) },
  tool("select", "V"), tool("ripple", "B"), tool("roll", "N"), tool("slip", "Y"), tool("slide", "U"),
  { id: "export", name: "top.export", icon: "export", group: "file", keys: ["Mod+E"], run: () => ui.set({ exportOpen: true }) },
  { id: "projects", name: "top.projects", icon: "folder", group: "file", run: () => ui.set({ projectsOpen: true }) },
  { id: "save", name: "s393.k.save", icon: "check", group: "file", keys: ["Mod+S"], run: () => { autosave(); void saveCloud().then((ok) => toast(i18n.t(ok ? "save.saved" : "save.local"), ok ? "ok" : "info")); } },
  { id: "saveFile", name: "s393.k.file", icon: "download", group: "file", keys: ["Mod+Shift+S"], run: () => { void import("./ui/Shell").then((m) => m.saveNooi()); } },
];
const BY = new Map(ACTIONS.map((a) => [a.id, a]));
export const actionOf = (id: string) => BY.get(id)!;
/** why it can't run now (a key of the dictionary), or null */
export const whyNot = (id: string): string | null => actionOf(id).why?.() ?? null;
/** run it, or say why it can't */
export function runAction(id: string): boolean { const a = actionOf(id), w = a.why?.() ?? null; if (w) { if (!a.quiet) toast(i18n.t(w), "info"); return false; } a.run(); return true; }
/** a pressed key → the action's name for it: Mod is Ctrl (⌘ on a Mac); a shifted character (+ ?) is itself */
export function comboOf(e: { key: string; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }): string {
  const k = e.key === " " ? "Space" : e.key.length === 1 ? e.key.toUpperCase() : e.key, letter = /^[A-Z]$/.test(k) || k.length > 1; return (e.ctrlKey || e.metaKey ? "Mod+" : "") + (e.shiftKey && letter ? "Shift+" : "") + k;
}
const KEYS = new Map(ACTIONS.flatMap((a) => (a.keys || []).map((k) => [k, a] as const)));
export function actionFor(e: { key: string; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }): Action | null { const c = comboOf(e); return KEYS.get(c) || (/^Shift\+[A-Z]$/.test(c) ? KEYS.get(c.slice(6)) || null : null); }   // (Caps Lock or Shift with a tool's letter: the same tool)
const MAC = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || "");
const PRETTY: Record<string, string> = { ArrowLeft: "←", ArrowRight: "→", ArrowUp: "↑", ArrowDown: "↓", Delete: "Del", Backspace: "⌫", Escape: "Esc" };
export const showKey = (k: string) => k.split("+").map((x, i, l) => (x === "" && i === l.length - 1 ? "+" : x === "Mod" ? (MAC ? "⌘" : "Ctrl") : PRETTY[x] || x)).filter(Boolean).join(MAC ? " " : "+") || "+";
