// v298: a clip of another shape with "blurred background" — in the FFmpeg export the empty bars show the same picture, enlarged and blurred
import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addAssetClip, compile, emptyProject } from "../src";
import type { Asset, MediaClip } from "../src";

const ff = spawnSync("ffmpeg", ["-version"]).status === 0;
function run(args: string[]) { const r = spawnSync("ffmpeg", args, { encoding: "utf8" }); if (r.status !== 0) throw new Error(r.stderr); }
function pixel(file: string, x: number, y: number): number[] { const r = spawnSync("ffmpeg", ["-v", "error", "-ss", "0.5", "-i", file, "-frames:v", "1", "-vf", `format=rgb24,crop=2:2:${x}:${y}`, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]); return [...r.stdout]; }
function scene(blur: boolean) {
  const p = emptyProject(); p.width = 180; p.height = 320;   // 9:16
  const a: Asset = { id: "w", kind: "video", name: "w", src: "w", w: 320, h: 180, duration: 2, hasAudio: false, createdAt: 0 };   // 16:9
  p.assets.w = a; const v = p.tracks.find((t) => t.kind === "video")!; const c = addAssetClip(p, a, 0, v.id) as MediaClip; c.dur = 1.5; if (blur) c.fillBg = "blur";
  return p;
}
describe("v298 blurred background in compile()", () => {
  it("adds a second read of the file, enlarged, cropped to the frame and blurred, under the picture", () => {
    const g = (b: boolean) => { const r = compile({ project: scene(b), media: { w: "/w.mp4" }, out: "/o.mp4", format: "mp4", width: 180, height: 320, fps: 25 }); return { g: r.args[r.args.indexOf("-filter_complex") + 1], n: r.inputs.length }; };
    const on = g(true), off = g(false);
    expect(on.n).toBe(off.n + 1); expect(on.g).toContain("crop=180:320"); expect(on.g).toMatch(/gblur=sigma=7\.92/); expect(off.g).not.toContain("gblur");
  });
  it.skipIf(!ff)("the bars are filled with colour from the picture, not black", () => {
    const d = mkdtempSync(join(tmpdir(), "v298-")), src = join(d, "w.mp4");
    run(["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=0xff3020:s=320x180:r=25:d=2", "-pix_fmt", "yuv420p", src]);
    const out = (b: boolean) => { const o = join(d, (b ? "b" : "n") + ".mp4"); run(compile({ project: scene(b), media: { w: src }, out: o, format: "mp4", width: 180, height: 320, fps: 25 }).args); return pixel(o, 90, 20); };
    const bar = out(false), blur = out(true);
    expect(Math.max(...bar)).toBeLessThan(20); expect(blur[0]).toBeGreaterThan(150); expect(blur[2]).toBeLessThan(90);
  });
});
