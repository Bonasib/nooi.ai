// (v360) Every video and sound in the project gets its exact length (frames / samples) in the background, once. Clips that use
// the whole file follow the exact length, and clips that touched end to end on a track still touch after (nothing moves apart).
// A video or sound whose length isn't known yet waits for it before going on the timeline; one that can't be read says so with
// Retry (and the Media tile offers Relink) — it is never put on the timeline as a 4-second placeholder.
import * as C from "@nooi/editor-core";
import type { Asset, Project } from "@nooi/editor-core";
import { editor, autosave, toast } from "./state";
import { exactOf } from "./engine/exact360";
import i18n from "./i18n";

const tried = new Set<string>(); let busy = false;
const wants = (a: Asset) => !a.offline && !a.unreadable && ((a.kind === "video" && !a.frames && !(a as { still?: boolean }).still) || (a.kind === "audio" && !a.samples));

/** put what was learned about a file into the project (not an undo step) and fit the clips that used the whole file */
export function applyExact(id: string, info: Partial<Asset>) {
  editor.run("exact length", (d: Project) => {
    const a = d.assets[id]; if (!a) return; const old = a.duration || 0; Object.assign(a, info);
    const nu = C.exactDur(a); if (!nu || !old || Math.abs(nu - old) < 1e-6) return;
    for (const tr of d.tracks) {
      const sorted = [...tr.clips].sort((x, y) => x.start - y.start); const touched = new Set<string>();
      for (let i = 1; i < sorted.length; i++) if (Math.abs(C.clipEnd(sorted[i - 1]) - sorted[i].start) < 0.02) touched.add(sorted[i].id);
      let changed = false;
      for (const c of sorted) if (c.type === "media" && c.asset === id && !c.freeze) {
        const used = c.dur * (c.speed || 1);
        if (Math.abs(c.in) < 1e-3 && Math.abs(used - old) < 0.03) { const fps = d.fps || 30; c.dur = Math.max(1 / fps, Math.round((nu / (c.speed || 1)) * fps) / fps); changed = true; }
      }
      if (changed) for (let i = 1; i < sorted.length; i++) if (touched.has(sorted[i].id)) sorted[i].start = C.clipEnd(sorted[i - 1]);
    }
  });
  editor.past.pop(); autosave();
}
export async function fillExact() {
  if (busy) return; busy = true;
  try {
    for (;;) {
      const a = Object.values(editor.project.assets).find((x) => wants(x) && !tried.has(x.id)); if (!a) break; tried.add(a.id);
      const info = await exactOf(a, editor.project.fps).catch(() => null);
      if (info && editor.project.assets[a.id]) { if (info.unreadable && C.exactDur(editor.project.assets[a.id])) continue; applyExact(a.id, info); }
    }
  } finally { busy = false; }
}
/** a video or sound with no known length: read it first, then put it on the timeline; unreadable → a clear message, nothing added */
export async function addWhenKnown(a: Asset, add: (a: Asset) => void) {
  toast(i18n.t("x360.reading", { name: a.name }), "info");
  const info = await exactOf(a, editor.project.fps).catch(() => ({ unreadable: "decode" }));
  if (info && !info.unreadable && editor.project.assets[a.id]) { applyExact(a.id, info); tried.add(a.id); add(editor.project.assets[a.id]); return; }
  if (editor.project.assets[a.id]) applyExact(a.id, { unreadable: info?.unreadable || "decode" });
  toast(i18n.t("x360.unreadable", { name: a.name, why: i18n.t("x360.why." + (info?.unreadable || "decode")) }), "warn", { label: i18n.t("x360.retry"), run: () => retryExact(a.id, add) });
}
export function retryExact(id: string, add?: (a: Asset) => void) {
  const a = editor.project.assets[id]; if (!a) return; tried.delete(id); applyExact(id, { unreadable: undefined });
  const fresh = editor.project.assets[id]; if (add) void addWhenKnown(fresh, add); else void fillExact();
}
