import { describe, expect, it } from "vitest";
import { emptyProject, follow, speedRamp, RAMPS, clipEnd } from "../src";
import type { MediaClip, TextClip } from "../src";
// (v311) a ramp keeps what is on the other tracks with its pictures
describe("v311 ramp and the other tracks", () => {
  it("a title that lasted the clip lasts all its parts; a bed runs on; an attached sound stays on its picture", () => {
    const p = emptyProject({ width: 1080, height: 1920 } as any) as any; p.tracks = [];
    p.assets = { v: { id: "v", kind: "video", name: "v", duration: 10, width: 640, height: 360 }, m: { id: "m", kind: "audio", name: "m", duration: 30 } };
    const V = p.tracks.find((t: any) => t.kind === "video") || (p.tracks.push({ id: "V1", kind: "video", clips: [] }), p.tracks.at(-1));
    const mk = (id: string, start: number, extra: any = {}): MediaClip => ({ id, type: "media", asset: "v", start, dur: 2, in: 0, speed: 1, reverse: false, freeze: null, volume: 1, muted: false, fadeIn: 0, fadeOut: 0, keyframes: {}, transform: { x: 0, y: 0, scale: 1, rotation: 0 }, opacity: 1, effects: [], ...extra } as any);
    V.clips = [mk("a", 0), mk("b", 2)];
    const T = { id: "T", kind: "text", clips: [{ id: "t", type: "text", text: "x", start: 2, dur: 2, keyframes: {}, transform: { x: 0, y: 0, scale: 1, rotation: 0 }, opacity: 1, anchor: { clip: "b", at: 0 } } as unknown as TextClip] };
    const A = { id: "A", kind: "audio", clips: [{ ...mk("mu", 0), asset: "m", dur: 4, anchor: { clip: "a", at: 0 } }] };
    const W = { id: "W", kind: "audio", clips: [{ ...mk("wh", 3.5), asset: "m", dur: 0.3, anchor: { clip: "b", at: 1.5 } }] };
    p.tracks.unshift(T); p.tracks.push(A, W); p.magnetic = true;
    const before = JSON.parse(JSON.stringify(p));
    const r = RAMPS.find((x) => x.id === "bullet")!;
    expect(speedRamp(p, "b", r.curve)).toBeTruthy(); follow(before, p);
    const parts = V.clips.filter((c: any) => c.start >= 2 - 1e-6); const end = Math.max(...parts.map((c: any) => clipEnd(c)));
    const t = T.clips[0]; expect(t.start).toBeCloseTo(2, 4); expect(clipEnd(t)).toBeCloseTo(end, 4);
    const mu = A.clips[0]; expect(clipEnd(mu)).toBeCloseTo(end, 4);
    const wh = W.clips[0] as any; const host = parts.find((c: any) => c.id === wh.anchor.clip); expect(host).toBeTruthy();
    expect(wh.start).toBeCloseTo(host.start + (1.5 - host.in) / host.speed, 4);
  });
});
