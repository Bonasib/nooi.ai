// (v360) Relink: a file that is missing or can't be read is replaced by one you pick. The new file takes the old one's place (same
// id, so every clip that used it plays it), after a check that it is the same media: its kind and its length (within two frames)
// must match, else you are asked first. The old file's place in the project, its clips, trims and effects are kept.
import * as C from "@nooi/editor-core";
import { editor, autosave, toast } from "./state";
import { importFiles } from "./media/library";
import { exactOf } from "./engine/exact360";
import i18n from "./i18n";

export async function relink360(id: string, f: File): Promise<boolean> {
  const old = editor.project.assets[id]; if (!old) return false;
  const r = await importFiles([f], old.folder || null, () => undefined, () => undefined);
  const nu = r.assets[0]; if (!nu || nu.kind !== old.kind) { toast(i18n.t("x360.relinkKind"), "warn"); return false; }
  const info = await exactOf(nu, editor.project.fps).catch(() => null); if (info?.unreadable) { toast(i18n.t("x360.unreadable", { name: nu.name, why: i18n.t("x360.why." + info.unreadable) }), "warn"); return false; }
  const merged = { ...nu, ...(info || {}) }; const d0 = C.exactDur(old), d1 = C.exactDur(merged), fps = merged.fps || editor.project.fps || 30;
  if (d0 && d1 && Math.abs(d0 - d1) > 2 / fps && !confirm(i18n.t("x360.relinkLen", { a: d0.toFixed(3), b: d1.toFixed(3) }))) return false;
  editor.run("relink", (d) => { const keep = d.assets[id]; if (!keep) return; d.assets[id] = { ...merged, id, folder: keep.folder, createdAt: keep.createdAt, unreadable: undefined, offline: undefined } as typeof keep; if (nu.id !== id) delete d.assets[nu.id]; });
  autosave(); toast(i18n.t("x360.relinked", { name: f.name }), "ok"); return true;
}
