import { describe, expect, it } from "vitest";
import { addAssetClip, applyOp371, Editor, emptyProject, findClip, isEdited, mergeSameAssets, split, type Asset, type MediaClip } from "../src";
const A = (id: string, o: Partial<Asset> = {}): Asset => ({ id, kind: "video", name: id, src: "/media/" + id, duration: 10, createdAt: 1, w: 1920, h: 1080, ...o });
const make = () => { const e = new Editor(emptyProject()); const id = e.run("add", (p) => { p.assets.a = A("a"); p.assets.b = A("b"); return addAssetClip(p, p.assets.a, 0, null).id; }); return { e, id, c: () => findClip(e.project, id)!.clip as MediaClip, set: (f: (c: MediaClip) => void) => e.run("x", (p) => f(findClip(p, id)!.clip as MediaClip)) }; };
describe("v376 edited clips", () => {
  it("a new clip isn't edited, nor one only moved, trimmed or split", () => {
    const { e, c, set, id } = make(); expect(isEdited(c())).toBe(false);
    set((k) => { k.start = 3; k.in = 1; k.dur = 4; k.name = "x"; }); expect(isEdited(c())).toBe(false);
    const c2 = make(); c2.e.run("music", (p) => { const k = findClip(p, c2.id)!.clip as MediaClip; k.id = "m1"; k.fadeOut = 2; }); c2.e.run("split", (p) => split(p, "m1", 5)); expect(c2.e.project.tracks.flatMap((t) => t.clips).some(isEdited)).toBe(false);   // a song that came with a fade, cut in two
    e.run("split", (p) => split(p, id, 5)); expect(e.project.tracks.flatMap((t) => t.clips).length).toBe(2); expect(e.project.tracks.flatMap((t) => t.clips).some(isEdited)).toBe(false);
  });
  it("any change to the clip itself is an edit; putting it back or undo takes it away", () => {
    for (const f of [(k: MediaClip) => { k.color.saturation = 0.3; }, (k: MediaClip) => { k.volume = 0.5; }, (k: MediaClip) => { k.transform.scale = 1.4; }, (k: MediaClip) => { k.speed = 2; }, (k: MediaClip) => { k.asset = "b"; }, (k: MediaClip) => { k.fadeIn = 1; }, (k: MediaClip) => { k.keyframes = { x: [{ t: 0, v: 0, e: "linear" } as never] }; }]) {
      const { e, c, set } = make(); const o = structuredClone(c()); set(f); expect(isEdited(c())).toBe(true); e.undo(); expect(isEdited(c())).toBe(false); e.redo(); expect(isEdited(c())).toBe(true);
      set((k) => { Object.assign(k, structuredClone(o)); k.fillBg = null; k.mblur = 0; }); expect(isEdited(c())).toBe(false);
    }
  });
  it("a drag counts once it is done, a cancelled one doesn't; a split keeps it on both pieces", () => {
    const { e, c, id } = make(); e.begin("size"); e.live((p) => { findClip(p, id)!.clip.transform.x = 0.2; }); e.cancel(); expect(isEdited(c())).toBe(false);
    e.begin("size"); e.live((p) => { findClip(p, id)!.clip.transform.x = 0.1; }); e.live((p) => { findClip(p, id)!.clip.transform.x = 0.2; }); e.commit(); expect(isEdited(c())).toBe(true);
    e.run("split", (p) => split(p, id, 5)); expect(e.project.tracks.flatMap((t) => t.clips).filter(isEdited).length).toBe(2);
  });
  it("a project from before: seen by what the clip carries; merged copies of a file aren't an edit", () => {
    const { e, c, set, id } = make(); const p = structuredClone(e.project); (findClip(p, id)!.clip as MediaClip).color.exposure = 0.2; expect(isEdited(findClip(p, id)!.clip)).toBe(true);
    e.project.assets.a.size = e.project.assets.b.size = 5; e.project.assets.b.name = "a"; set((k) => { k.volume = 0.4; }); const q = structuredClone(e.project); mergeSameAssets(q); const m = findClip(q, id)!.clip as MediaClip; expect(m.was!.a).toBe(m.asset); m.volume = 1; expect(isEdited(m)).toBe(false); expect(isEdited(c())).toBe(true);
  });
  it("an AI agent's edit counts too", () => {
    const { e, id } = make(); const r = applyOp371(e.project, { seed: "ag0001", edits: [{ do: "change", clip: id, volume: 0.3 } as never] }, false).project; const c = findClip(r, id)!.clip as MediaClip; if (c.volume !== 1) expect(isEdited(c)).toBe(true); else throw new Error("the edit wasn't made");
  });
});
