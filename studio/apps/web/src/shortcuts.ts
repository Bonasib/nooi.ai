// Keyboard (computer): J K L, Space, S split, Delete / Shift+Delete, Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y, Ctrl+C/V/D, M marker,
// ← → a frame, Shift+← → a second, Home / End, + / − zoom, V B N Y U tools, Ctrl+K commands, Ctrl+E export, Ctrl+S save, Ctrl+Shift+S a .nooi file.
// (v393) what each key does is in registry393.ts; this only decides when a key is ours.
import { ui } from "./state";
import { actionFor, runAction } from "./registry393";

export function installShortcuts() {
  window.addEventListener("keydown", (e) => {
    const el = e.target as HTMLElement; if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) && !(e.key === "Escape")) return;
    const u = ui.get(); if (u.exportOpen || u.paletteOpen || u.projectsOpen || u.settingsOpen || u.reframeOpen || u.keysOpen || u.align393) { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); ui.set({ paletteOpen: false }); } return; }
    if (e.altKey) return; const a = actionFor(e); if (!a) return;
    // Space or Enter on a focused button presses that button
    if (e.key === " " && el?.closest?.("button,a,summary,[role=button]") && !el.closest(".stagebox")) return;
    if (a.id !== "copy" && a.id !== "clear") e.preventDefault(); if (e.repeat && !/^(prev|next)|zoom|undo|redo/.test(a.id)) return; runAction(a.id);
  });
}
