import { describe, expect, it } from "vitest";
import { emptyProject, mediaClip, addClip, mergeSameAssets, sameAsset, sameKey, compose } from "../src";
import type { Asset } from "../src";
const A = (id: string, name: string, size: number, src = "local:f_" + id, kind: Asset["kind"] = "audio"): Asset => ({ id, kind, name, size, src, createdAt: 1, duration: 2 });
describe("v357 the same file once", () => {
  it("key: name without extension, case, size, kind", () => {
    expect(sameKey("Clip.MP4", 10, "video")).toBe(sameKey("clip", 10, "video"));
    expect(sameKey("clip", 10)).not.toBe(sameKey("clip", 11));
    expect(sameKey("clip", 0)).toBe("");
  });
  it("finds the asset already there", () => {
    const list = [A("a", "sfx-pop", 100), A("b", "sfx-pop", 200)];
    expect(sameAsset(list, "sfx-pop.wav", 200, "audio")?.id).toBe("b");
    expect(sameAsset(list, "sfx-pop.wav", 300, "audio")).toBeNull();
    expect(sameAsset(list, "sfx-pop.wav", 200, "video")).toBeNull();
  });
  it("merges copies and points the clips at the one kept (the server's)", () => {
    const p = emptyProject();
    p.assets = { a: A("a", "sfx-pop", 100), b: A("b", "sfx-pop", 100, "/media/x.wav"), c: A("c", "sfx-pop", 100), d: A("d", "other", 100) };
    const au = p.tracks.find((t) => t.kind === "audio")!;
    for (const id of ["a", "b", "c", "d"]) addClip(p, mediaClip(p.assets[id], 0), au.id);
    expect(mergeSameAssets(p)).toBe(2);
    expect(Object.keys(p.assets).sort()).toEqual(["b", "d"]);
    expect(p.tracks.flatMap((t) => t.clips).map((c) => (c as { asset: string }).asset).sort()).toEqual(["b", "b", "b", "d"]);
    expect(mergeSameAssets(p)).toBe(0);
  });
});

describe("v357 piano & violin", () => {
  it("every note starts at 0 or later, has piano and violin, ends on the length", () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) for (const secs of [15, 30, 60]) {
      const s = compose("pianoviolin", secs, seed);
      expect(s.notes.every((n) => n.t >= 0 && n.d > 0)).toBe(true);
      expect(s.notes.some((n) => n.inst === "piano")).toBe(true);
      expect(s.notes.some((n) => n.inst === "violin")).toBe(true);
      expect(s.dur).toBeGreaterThanOrEqual(secs - 0.01);
    }
  });
});
