import { describe, expect, it } from "vitest";
import * as C from "../src";
import type { Asset, MediaClip, Project } from "../src";

const vid = (id: string, duration = 20): Asset => ({ id, kind: "video", name: id, src: "/media/" + id + ".mp4", duration, w: 1280, h: 720, fps: 24, createdAt: 0 });
function proj(): { ed: C.Editor; p: () => Project } {
  const q = C.emptyProject({ fps: 24 }); q.assets.a = vid("a"); q.assets.b = vid("b", 6);
  C.addAssetClip(q, q.assets.a, 0); C.addAssetClip(q, q.assets.b, 20); const ed = new C.Editor(q); return { ed, p: () => ed.project };
}
const add = (ed: C.Editor, tool: string, a: number, b: number, free: C.Free380 | null = { move: "in" }) => ed.run("e", (p) => { const e = C.addEdit380(p, tool, a, b)!; if (free) C.putVersion380(p, e.id, C.version380(p, e, { free })!); C.sync380(p); return e.id; });
const clipOf = (p: Project, id: string) => { const e = C.roomOf(p).edits.find((x) => x.id === id)!; return e.clip ? (C.findClip(p, e.clip)?.clip as MediaClip) : null; };

describe("v380 edits over the video", () => {
  it("an edit is a clip of its own just above the main track; the video under it is untouched", () => {
    const { ed, p } = proj(); const before = JSON.stringify(C.spineOf(p())!.clips); const id = add(ed, "camera", 4, 9); const c = clipOf(p(), id)!;
    expect([c.start, c.dur, c.in, c.muted, c.asset]).toEqual([4, 5, 4, true, "a"]); expect(c.keyframes.scale!.length).toBe(2);
    expect(JSON.stringify(C.spineOf(p())!.clips)).toBe(before); const i = p().tracks.findIndex((t) => t.clips.some((x) => x.id === c.id)); expect(p().tracks[i + 1].id).toBe(C.spineOf(p())!.id);
    expect(C.before380(p()).tracks.flatMap((t) => t.clips).length).toBe(2);
  });
  it("stacks: a later edit on the same seconds sits higher and is made from the one under it", () => {
    const { ed, p } = proj(); const a = add(ed, "light", 2, 10, { rig: C.setupRig("moonlight") }), b = add(ed, "camera", 4, 8), c = add(ed, "look", 12, 15, { color: { saturation: -1 } });
    const r = C.rows380(p()); expect([r.get(a), r.get(b), r.get(c)]).toEqual([0, 1, 0]); expect(clipOf(p(), b)!.rig?.lights.length).toBeGreaterThan(0); expect(clipOf(p(), b)!.keyframes.scale).toBeTruthy(); expect(clipOf(p(), c)!.rig).toBeFalsy();
    ed.run("rm", (q) => { C.removeEdit380(q, a); C.sync380(q); }); expect(C.rows380(p()).get(b)).toBe(0); expect(C.roomOf(p()).tracks.length).toBe(1);
    ed.undo(); expect(C.roomOf(p()).tracks.length).toBe(2); expect(clipOf(p(), a)).toBeTruthy();
  });
  it("an AI version keeps the light under it and shows the same source seconds of the new file", () => {
    const { ed, p } = proj(); add(ed, "light", 2, 12, { rig: C.setupRig("campfire") });
    const id = ed.run("ai", (q) => { const e = C.addEdit380(q, "place", 4, 9)!; C.putVersion380(q, e.id, C.version380(q, e, { asset: vid("new"), id: "job1" })!); C.sync380(q); return e.id; });
    const c = clipOf(p(), id)!; expect([c.asset, c.in, c.start, c.dur]).toEqual(["new", 4, 4, 5]); expect(c.rig?.setup).toBe("campfire");
  });
  it("follows the video's own seconds: cuts split and deleted before it carry it along, its own cut takes it away", () => {
    const { ed, p } = proj(); const id = add(ed, "camera", 10, 14); const sp = () => C.spineOf(p())!.clips;
    ed.run("cut", (q) => { C.split(q, C.spineOf(q)!.clips[0].id, 5); C.sync380(q); }); expect(clipOf(p(), id)!.start).toBe(10);
    ed.run("del", (q) => { C.deleteClips(q, [C.spineOf(q)!.clips[0].id], true); C.sync380(q); }); expect(sp()[0].start).toBe(0); const c = clipOf(p(), id)!; expect([c.start, c.in, c.dur]).toEqual([5, 10, 4]);
    ed.run("del2", (q) => { C.deleteClips(q, [C.spineOf(q)!.clips[0].id], true); C.sync380(q); }); expect(C.live380(p()).length).toBe(0); expect(p().tracks.flatMap((t) => t.clips).length).toBe(1);
  });
  it("covers seconds that run over a plain split, but never over two videos", () => {
    const { ed, p } = proj(); ed.run("cut", (q) => C.split(q, C.spineOf(q)!.clips[0].id, 6)); const id = add(ed, "look", 3, 9, { color: { saturation: 0.4 } }); expect([clipOf(p(), id)!.start, clipOf(p(), id)!.dur]).toEqual([3, 6]);
    const id2 = add(ed, "look", 18, 23, { color: { saturation: 0.4 } }); const r = C.rangeOf(p(), C.roomOf(p()).edits.find((e) => e.id === id2)!)!; expect(r[1] - r[0]).toBeLessThanOrEqual(3.001);
  });
  it("hide, show, versions, a shorter range and a deleted clip", () => {
    const { ed, p } = proj(); const id = add(ed, "camera", 4, 10); const set = (f: (e: C.Edit380) => void) => ed.run("s", (q) => { f(C.room(q).edits.find((e) => e.id === id)!); C.sync380(q); });
    set((e) => { e.hidden = true; }); expect(clipOf(p(), id)).toBeFalsy(); expect(C.live380(p()).length).toBe(1); set((e) => { e.hidden = false; }); expect(clipOf(p(), id)!.dur).toBe(6);
    set((e) => { e.s = 6; }); expect([clipOf(p(), id)!.start, clipOf(p(), id)!.in, clipOf(p(), id)!.dur]).toEqual([6, 6, 4]);
    ed.run("v2", (q) => { const e = C.room(q).edits[0]; C.putVersion380(q, id, C.version380(q, e, { asset: vid("n2"), id: "j2" })!); C.sync380(q); }); expect(clipOf(p(), id)!.asset).toBe("n2"); expect(C.room(p()).edits[0].vers.length).toBe(2);
    ed.run("pro delete", (q) => C.deleteClips(q, [C.room(q).edits[0].clip!])); expect(C.live380(p()).length).toBe(0);
  });
  it("speed: an edit on a clip played twice as fast covers the same moments", () => {
    const { ed, p } = proj(); ed.run("x2", (q) => C.setSpeed(q, C.spineOf(q)!.clips[0].id, 2)); const id = add(ed, "camera", 2, 6); const c = clipOf(p(), id)!; expect([c.start, c.dur, c.in, c.speed]).toEqual([2, 4, 4, 2]);
  });
  it("a saved project opens with its edits, and merged files stay linked", () => {
    const { ed, p } = proj(); const id = add(ed, "camera", 4, 10); const q = C.migrate(JSON.parse(JSON.stringify(p()))); expect(C.roomOf(q).edits[0].id).toBe(id); expect(C.live380(q).length).toBe(1);
    q.assets.a.size = 5; q.assets.a.name = "x.mp4"; q.assets.a.createdAt = 2; q.assets.z = { ...vid("z"), name: "x.mp4", size: 5, createdAt: 1 }; expect(C.mergeSameAssets(q)).toBe(1); expect(q.assets[C.roomOf(q).edits[0].asset]).toBeTruthy(); expect(q.assets[C.roomOf(q).edits[0].vers[0].clip.asset]).toBeTruthy();
  });
});
