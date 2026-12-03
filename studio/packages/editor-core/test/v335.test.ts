// v335: on the server/desktop FFmpeg export a transition through white (light burst, film flash, flash…) or black (pass-by, smoke)
// dips the two pictures through that colour; the others still cross-fade
import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addAssetClip, addTransition, compile, dip335, emptyProject } from "../src";
import type { Asset } from "../src";

const img = (id: string): Asset => ({ id, kind: "image", name: id, src: id, w: 320, h: 180, createdAt: 0 });
const ff = spawnSync("ffmpeg", ["-version"]).status === 0;
function run(args: string[]) { const r = spawnSync("ffmpeg", args, { encoding: "utf8" }); if (r.status !== 0) throw new Error(r.stderr); }
function pix(file: string, t: number): number[] { const r = spawnSync("ffmpeg", ["-v", "error", "-ss", String(t), "-i", file, "-frames:v", "1", "-vf", "format=rgb24,crop=2:2:160:90", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]); return [...r.stdout].slice(0, 3); }
function film(type: string) {
  const p = emptyProject(); p.width = 320; p.height = 180; p.assets.a = img("a"); p.assets.b = img("b");
  const v = p.tracks.find((t) => t.kind === "video")!; const a = addAssetClip(p, p.assets.a, 0, v.id); a.dur = 2; const b = addAssetClip(p, p.assets.b, 2, v.id); b.dur = 2;
  addTransition(p, a.id, type, 1);
  return p;
}

describe("v335 — dips on the server export", () => {
  it("knows which transitions pass through white and black", () => {
    expect(dip335("flareBurst")).toBe("white"); expect(dip335("filmFlash")).toBe("white"); expect(dip335("white")).toBe("white");
    expect(dip335("passBy")).toBe("black"); expect(dip335("crossfade")).toBe(""); expect(dip335(undefined)).toBe("");
  });
  it("writes the colour into the fades", () => {
    const g = (t: string) => { const r = compile({ project: film(t), media: { a: "/a.png", b: "/b.png" }, out: "/o.mp4", format: "mp4", width: 320, height: 180, fps: 25 }); return r.args[r.args.indexOf("-filter_complex") + 1]; };
    expect(g("flareBurst")).toMatch(/fade=t=out[^,;]*alpha=0:color=white/); expect(g("flareBurst")).toMatch(/fade=t=in[^,;]*alpha=0:color=white/);
    expect(g("passBy")).toMatch(/color=black/); expect(g("fade")).not.toMatch(/:color=/);
  });
  it.skipIf(!ff)("a light burst really goes white at the cut, a pass-by goes dark", () => {
    const dir = mkdtempSync(join(tmpdir(), "v335-"));
    run(["-y", "-v", "error", "-f", "lavfi", "-i", "color=c=red:s=320x180", "-frames:v", "1", join(dir, "a.png")]);
    run(["-y", "-v", "error", "-f", "lavfi", "-i", "color=c=blue:s=320x180", "-frames:v", "1", join(dir, "b.png")]);
    for (const [t, want] of [["flareBurst", "white"], ["passBy", "black"]] as const) {
      const out = join(dir, t + ".mp4");
      const r = compile({ project: film(t), media: { a: join(dir, "a.png"), b: join(dir, "b.png") }, out, format: "mp4", width: 320, height: 180, fps: 25 });
      run(["-y", "-v", "error", ...r.args]);
      const mid = pix(out, 1.98), start = pix(out, 0.5), end = pix(out, 3.5);
      expect(start[0]).toBeGreaterThan(180); expect(end[2]).toBeGreaterThan(180);
      if (want === "white") expect(Math.min(...mid)).toBeGreaterThan(200); else expect(Math.max(...mid)).toBeLessThan(60);
    }
  });
});
