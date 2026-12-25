import { describe, expect, it } from "vitest";
import { applyOp371, clipEnd, describe371, emptyProject, mainTrack371, refClip371 } from "../src";
import type { Asset, Edit371, Project } from "../src";
const vid = (id: string, d: number): Asset => ({ id, kind: "video", name: id + ".mp4", src: `/media/${id}.mp4`, w: 1280, h: 720, duration: d, fps: 30, hasAudio: true, createdAt: 1 }), snd = (id: string, d: number): Asset => ({ id, kind: "audio", name: id, src: `/sfx368/${id}.mp3`, duration: d, createdAt: 1 });
const base = () => emptyProject({ id: "p1", width: 1080, height: 1920, createdAt: 1, updatedAt: 1 }); let s = 0; const go = (p: Project, edits: Edit371[]) => applyOp371(p, { seed: "ag" + (s++).toString(36).padStart(4, "0"), edits });
describe("v371 edits from an AI agent", () => {
  it("builds a video from nothing, and the same edits give the same project twice", () => {
    const edits: Edit371[] = [{ do: "project", name: "Watch", aspect: "16:9", background: "#101010", fps: 30 }, { do: "media", asset: vid("a", 6), length: 2, fit: "fill", as: "one" }, { do: "media", asset: vid("b", 6), trim_start: 1, length: 3 },
      { do: "transition", clip: "one", transition: "whipL" }, { do: "text", text: "Time, *drawn*", at: 0.5, length: 2, template: "title", as: "title", place: { y: -0.2 }, style: { accent: "#FFCC00", size: 0.12 } },
      { do: "motion_code", at: 1, length: 3, code: "m.ctx.fillRect(0,0,10,10)", as: "sketch", below: "title" }, { do: "graphic", graphic: "ti-marker", at: 2, length: 2, props: { text: "x" }, above: "title" },
      { do: "media", asset: snd("rain", 1.5), at: 0, length: 5, loop: true, volume: 0.4 }, { do: "keyframes", clip: "title", points: { scale: [[0, 0.8], [1, 1.1, "easeOut"]], opacity: [[0, 0], [0.3, 1]] } }, { do: "marker", at: 2, name: "drop" }, { do: "beats", times: [0.5, 1, 1.5] }];
    const op = { seed: "abc123", edits }, A = applyOp371(base0, op).project, B = applyOp371(structuredClone(base0), op).project; A.updatedAt = B.updatedAt = 0; expect(A).toEqual(B);
    const m = mainTrack371(A)!; expect(m.clips.map((c) => [c.start, clipEnd(c)])).toEqual([[0, 2], [2, 5]]); expect(m.clips[0].transform.scale).toBe(1); expect(A.transitions).toHaveLength(1); expect(A.width).toBe(1920);
    const T = (n: string) => A.tracks.indexOf(refClip371(A, n).track); expect(T("sketch")).toBeGreaterThan(T("title")); expect(T("ti-marker")).toBeLessThan(T("title")); expect(T("sketch")).toBeLessThan(A.tracks.indexOf(m));
    const rain = A.tracks.flatMap((t) => t.clips).filter((c) => c.type === "media" && c.asset === "rain"); expect(rain.map((c) => c.dur)).toEqual([1.5, 1.5, 1.5, 0.5]); expect(applyOp371(A, op).project).toBe(A);
    const d = describe371(A); expect(d.seconds).toBe(5); expect(JSON.stringify(d)).toContain("Time, *drawn*"); expect(d.beats).toBe(3);
  });
  it("moves, trims, reorders, cuts out time — and titles stay on their clip", () => {
    let p = go(base(), [{ do: "media", asset: vid("a", 4), as: "A" }, { do: "media", asset: vid("b", 4), as: "B" }, { do: "media", asset: vid("c", 4), as: "C" }, { do: "text", text: "on C", at: 9, length: 1, as: "t" }]).project;
    p = go(p, [{ do: "remove", clip: "A" }]).project; expect(refClip371(p, "C").clip.start).toBe(4); expect(refClip371(p, "t").clip.start).toBe(5);
    p = go(p, [{ do: "move", clip: "C", position: 1 }]).project; expect(refClip371(p, 1).clip.name).toBe("C"); expect(refClip371(p, "t").clip.start).toBe(1);
    p = go(p, [{ do: "trim", clip: "C", length: 2 }, { do: "speed", clip: "B", speed: 2 }]).project; expect(refClip371(p, "B").clip.start).toBe(2); expect(clipEnd(refClip371(p, "B").clip)).toBe(4);
    p = go(p, [{ do: "remove_time", from: 0, to: 1 }]).project; expect(clipEnd(refClip371(p, "B").clip)).toBe(3);
    p = go(p, [{ do: "media", asset: vid("d", 2), at: 1, as: "D" }]).project; const m = mainTrack371(p)!.clips; expect(m.every((c, i) => !i || c.start >= clipEnd(m[i - 1]) - 1e-3)).toBe(true); expect(refClip371(p, "D").clip.start).toBe(1);
  });
  it("says what is wrong and changes nothing", () => {
    const p = go(base(), [{ do: "media", asset: vid("a", 4), as: "A" }]).project, was = JSON.stringify(p);
    for (const [e, re] of [[{ do: "text", text: "x" }, /when it starts/], [{ do: "transition", clip: "A", transition: "fade" }, /another clip/], [{ do: "effect", clip: "A", effect: "nope" }, /nooi_studio_catalog/], [{ do: "change", clip: "Z", opacity: 1 }, /There's no clip "Z"/],
      [{ do: "change", clip: "A", color: { exposure: "x" } }, /must be a number/], [{ do: "text", text: "x", at: 0, style: { evil: 1 } }, /Unknown text style/], [{ do: "dance" }, /Unknown edit/], [{ do: "keyframes", clip: "A", points: { constructor: [[0, 1]] } }, /Can't animate/]] as [Edit371, RegExp][])
      expect(() => go(p, [{ do: "marker", at: 1, name: "m" }, e])).toThrow(new RegExp("Edit 2 .*" + re.source));
    expect(JSON.stringify(p)).toBe(was); p.tracks.find((t) => t.name === "V1")!.locked = true; expect(() => go(p, [{ do: "change", clip: "A", opacity: 0.5 }])).toThrow(/locked/);
  });
  it("captions take the place of the ones before", () => {
    let p = go(base(), [{ do: "captions", lines: [{ text: "one", start: 0, end: 1 }, { text: "two", start: 1, end: 2 }] }]).project; p = go(p, [{ do: "captions", lines: [{ text: "three", start: 0, end: 1 }] }]).project;
    const t = p.tracks.filter((x) => x.name === "Captions"); expect(t).toHaveLength(1); expect(t[0].clips.map((c) => c.type === "text" && c.text)).toEqual(["three"]);
  });
  it("puts a title over the scene under it, and a scene added later under the title", () => {
    const p = go(base(), [{ do: "motion_code", code: "x", at: 0, length: 3, as: "a" }, { do: "text", text: "Hi", at: 1, length: 1, as: "t" }, { do: "motion_code", code: "y", at: 0.5, length: 3, as: "b" }, { do: "text", text: "Two", at: 1, length: 2, as: "t2" }]).project;
    const order = p.tracks.flatMap((t) => t.clips.map((c) => c.name)); expect(order).toEqual(["t2", "t", "b", "a"]);
  });
});
const base0 = base();
