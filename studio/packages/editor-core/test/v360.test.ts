import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { emptyProject, addClip, mediaClip, duration, layersAt, parseCutList, parseCSV, matchCuts, applyCutList, appendPlan, numericCompare, isMatte, framesIn, frameAt, snapFrame, MIN_DUR, mainTrackEnd } from "../src";
import type { Asset, MediaClip } from "../src";

const csv = readFileSync(new URL("../../../../tests/fixtures360/cuts.csv", import.meta.url), "utf8");
const vid = (name: string, frames: number, fps = 24, extra: Partial<Asset> = {}): Asset => ({ id: "a_" + name, kind: "video", name: name + ".webm", src: "x", duration: Math.ceil((frames / fps) * 1000) / 1000, fps, frames, createdAt: 0, ...extra });

describe("v360 exact frames", () => {
  it("a 2-frame shot stays 2 frames (no 0.1 s minimum)", () => {
    const p = emptyProject({ fps: 24 }); const a = vid("x", 2); p.assets[a.id] = a; const c = addClip(p, mediaClip(a, 0)) as MediaClip;
    expect(framesIn(c.dur, 24)).toBe(2); expect(MIN_DUR).toBeLessThan(1 / 60);
  });
  it("without a frame count the container length (ms-rounded 0.084) still lands on 2 frames", () => {
    const p = emptyProject({ fps: 24 }); const a = vid("x", 2, 24, { frames: undefined }); p.assets[a.id] = a; const c = addClip(p, mediaClip(a, 0));
    expect(framesIn(c.dur, 24)).toBe(2);
  });
  it("46 shots appended in numeric order end exactly at frame 928, contiguous, no gaps or overlaps", () => {
    const L = parseCutList(csv, 24); const p = emptyProject({ fps: 24 });
    for (const r of L.rows) { const a = vid(r.clip, r.length); p.assets[a.id] = a; }
    const order = appendPlan(Object.values(p.assets), 24).order; expect(order.map((a) => a.name.replace(".webm", ""))).toEqual(L.rows.map((r) => r.clip));
    for (const a of order) addClip(p, mediaClip(a, mainTrackEnd(p, "video")));
    const v1 = [...p.tracks].reverse().find((t) => t.kind === "video")!; let f = 0;
    for (const c of v1.clips) { expect(Math.round(c.start * 24)).toBe(f); f += Math.round(c.dur * 24); }
    expect(framesIn(duration(p), 24)).toBe(928);
    // the expected ends after 06, 20, 33 and 45 (mm:ss:ff 00:03:02, 00:06:19, 00:19:09, 00:38:16)
    const endAfter = (n: string) => { const c = v1.clips.find((x) => x.name?.startsWith(n))!; return Math.round((c.start + c.dur) * 24); };
    expect([endAfter("06-"), endAfter("20-"), endAfter("33-"), endAfter("45-")]).toEqual([74, 163, 465, 928]);
    // every frame time belongs to exactly one clip
    for (let i = 0; i < 928; i++) { const ls = layersAt(p, i / 24, ["video"]); expect(ls.length).toBe(1); }
    expect(frameAt(duration(p) - 1 / 24, 24)).toBe(927);
  });
  it("the hands run 68–85 changes every two frames", () => {
    const L = parseCutList(csv, 24); const p = emptyProject({ fps: 24 }); for (const r of L.rows) { const a = vid(r.clip, r.length); p.assets[a.id] = a; }
    const m = matchCuts(L.rows, Object.values(p.assets)); applyCutList(p, L.rows, Object.fromEntries(m.map((x) => [x.row.line, x.asset!.id])), { fps: 24 });
    const names = []; for (let i = 68; i <= 85; i++) names.push(layersAt(p, i / 24, ["video"])[0].clip.name);
    for (let i = 0; i < names.length; i += 2) { expect(names[i]).toBe(names[i + 1]); if (i) expect(names[i]).not.toBe(names[i - 1]); }
  });
  it("snaps at 25, 30, 60 and 30000/1001", () => {
    for (const fps of [24, 25, 30, 60, 30000 / 1001]) { const p = emptyProject({ fps }); let at = 0;
      for (let k = 1; k <= 20; k++) { const a = vid("c" + k, k, fps); p.assets[a.id] = a; const c = addClip(p, mediaClip(a, at)); at = c.start + c.dur; }
      expect(framesIn(duration(p), fps)).toBe(210); expect(Math.abs(snapFrame(1001 / 30000 * 7, 30000 / 1001) - 7 * 1001 / 30000)).toBeLessThan(2e-6); }
  });
  it("a mixed-rate clip (30 fps in a 24 fps project) is conformed to whole project frames", () => {
    const p = emptyProject({ fps: 24 }); const a = vid("m", 45, 30); p.assets[a.id] = a; const c = addClip(p, mediaClip(a, 0));
    expect(c.dur * 24).toBeCloseTo(36, 5);
  });
});
describe("v360 cut list", () => {
  it("reads the embedded CSV: 46 rows, 928 frames, ms at 24 fps, no issues", () => {
    const L = parseCutList("\uFEFF" + csv, 24); expect(L.rows.length).toBe(46); expect(L.total).toBe(928); expect(L.impliedFps).toBe(24); expect(L.issues).toEqual([]);
  });
  it("quoted fields and errors: duplicate stem, gap, overlap, non-integer, zero length, length mismatch, rate conflict", () => {
    expect(parseCSV('a,"b, c","d ""e"""\n1,2,3')).toEqual([["a", "b, c", 'd "e"'], ["1", "2", "3"]]);
    const bad = "clip,in_frame,out_exclusive,length,start_ms,end_ms\nA,0,10,10,0,416.667\nA,10,12,2,416.667,500\nB,14,20,6,583.333,833.333\nC,18,22,4,750,916.667\nD,22.5,30,7,0,0\nE,30,30,0,0,0\nF,30,35,4,1250,1458.333";
    const L = parseCutList(bad, 30); const codes = L.issues.map((i) => i.code);
    for (const c of ["dup", "gap", "overlap", "int", "len", "lenmismatch", "fps"]) expect(codes).toContain(c);
  });
  it("matches by stem (folder, case and extension ignored), ambiguous stems are left for the person", () => {
    const L = parseCutList("clip,in_frame,out_exclusive\nShot-1,0,5\nShot-2,5,9\nShot-3,9,12", 24);
    const as: Asset[] = [vid("shot-1", 5), { ...vid("Shot-2", 4), name: "clips/SHOT-2.MP4" }, vid("shot-3", 3), { ...vid("shot-3", 3), id: "dup3" }];
    const m = matchCuts(L.rows, as); expect(m[0].asset?.id).toBe("a_shot-1"); expect(m[1].asset?.id).toBe("a_Shot-2"); expect(m[2].asset).toBeNull(); expect(m[2].candidates.length).toBe(2);
  });
  it("never moves the person's clips: a busy track sends the list to a new track", () => {
    const p = emptyProject({ fps: 24 }); const own = vid("own", 48); p.assets[own.id] = own; addClip(p, mediaClip(own, 0));
    const L = parseCutList("clip,in_frame,out_exclusive\nX,0,24", 24); const x = vid("X", 24); p.assets[x.id] = x;
    applyCutList(p, L.rows, { [L.rows[0].line]: x.id }, { fps: 24 });
    const owner = p.tracks.find((t) => t.clips.some((c) => (c as MediaClip).asset === own.id))!; const n0 = 2; expect(owner.clips.length).toBe(1); expect(p.tracks.filter((t) => t.kind === "video").length).toBe(n0 + 1);
  });
});
describe("v360 append order", () => {
  it("numeric file order, mattes aside, duplicate stems reported, sounds offered", () => {
    expect(["10-A", "2-B", "1-C"].sort(numericCompare)).toEqual(["1-C", "2-B", "10-A"]);
    expect(isMatte("Honey-Matte.webm") && isMatte("valley_mask.mov") && !isMatte("Mattes-intro.mp4")).toBe(true);
    const plan = appendPlan([vid("10-x", 24), vid("2-y", 24), vid("Honey-Matte", 24), { ...vid("2-y", 24), id: "b" }, { id: "s", kind: "audio", name: "Ref.wav", src: "", createdAt: 0, duration: 1 }], 24);
    expect(plan.order.map((a) => a.name)).toEqual(["2-y.webm", "2-y.webm", "10-x.webm"]); expect(plan.mattes.length).toBe(1); expect(plan.dupStems).toEqual(["2-y"]); expect(plan.audio.length).toBe(1); expect(plan.frames).toBe(72);
  });
});
