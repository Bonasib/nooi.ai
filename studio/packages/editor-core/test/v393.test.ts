import { describe, expect, it } from "vitest";
import * as C from "../src";
import type { Asset, Effect, MediaClip, RefFrame } from "../src";
const asset = (id: string, duration: number, kind: Asset["kind"] = "video"): Asset => ({ id, kind, name: id, src: "/media/" + id, duration, w: 1280, h: 720, hasAudio: true, createdAt: 0 });
const proj = () => { const p = C.emptyProject({ name: "t" }); p.fps = 30; for (const a of [asset("a", 10), asset("b", 10), asset("i", 5, "image")]) p.assets[a.id] = a; return p; };
const main = (p: C.Project) => p.tracks.filter((t) => t.kind === "video").at(-1)!;
const fx = (type: string, params: Effect["params"] = { amount: 0.5 }): Effect => ({ id: "e_" + type, type, enabled: true, params });
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

describe("v393 effects", () => {
  it("the catalogue still fits the shader's slots, and every setting belongs to a real effect", () => { expect(C.EFFECTS.length).toBeLessThanOrEqual(112); expect(new Set(C.EFFECTS.map((e) => e.id)).size).toBe(C.EFFECTS.length); for (const k of Object.keys(C.EFFECT_PARAMS)) expect(C.EFFECTS.some((e) => e.id === k)).toBe(true); });
  it("the defaults are the numbers the shader always had", () => { const u = C.fxUniforms([]); expect(u.q).toEqual([0, 0.55, 0, 1]); expect(u.q2[0]).toBe(0); expect(u.q2[1]).toBe(0.35); });
  it("order: one pass until the clip has an order of its own; the key stays in the first pass; off effects draw nothing", () => {
    const c = C.mediaClip(asset("a", 10), 0) as MediaClip; c.effects = [fx("key", { on: true }), fx("blur"), fx("mono"), { ...fx("glow"), enabled: false }];
    expect(C.fxPasses(c, c.effects)).toHaveLength(1); expect(C.moveFx(c, "e_mono", -1)).toBe(true); expect(C.fxPasses(c, c.effects).map((l) => l.map((e) => e.type))).toEqual([["key", "mono"], ["blur"]]);
    expect(C.moveFx(c, "e_mono", -1)).toBe(false); c.brush = { ...C.BRUSH0(), strokes: [{ kind: "move", r: 0.1, pts: [[0.2, 0.5], [0.8, 0.5]] }] }; expect(C.fxPasses(c, c.effects).map((l) => l.map((e) => e.type))).toEqual([["key"], ["mono"], ["blur"]]);
  });
  it("reset keeps a box's place; a preset lets in only known effects and numbers", () => {
    expect(C.resetFx(fx("blurBox", { amount: 0.2, x: 0.1, y: 0.2, w: 0.3, h: 0.4 }), 1).params).toEqual({ amount: 1, x: 0.1, y: 0.2, w: 0.3, h: 0.4 });
    const p = C.cleanPreset({ name: "x".repeat(99), list: [{ type: "glow", params: { amount: 0.4, threshold: "1", "<b>": 2 } }, { type: "nope", params: {} }] })!; expect(p.list).toEqual([{ type: "glow", params: { amount: 0.4 } }]); expect(p.name).toHaveLength(40); expect(C.cleanPreset({ list: [] })).toBeNull(); expect(C.cleanPreset(null)).toBeNull();
  });
  it("what FFmpeg can't draw goes to the browser renderer", () => { const p = proj(), c = C.addClip(p, C.mediaClip(p.assets.i, 0, { dur: 2 }), main(p).id) as MediaClip; expect(C.browserReasons(p)).toEqual([]); c.effects = [fx("mono"), fx("blur")]; expect(C.browserReasons(p)).toEqual([]); c.fxOrder = true; expect(C.browserReasons(p)).toContain("stack"); });
});
describe("v393 transitions", () => {
  const two = () => { const p = proj(), t = main(p).id; const a = C.addClip(p, C.mediaClip(p.assets.a, 0, { dur: 2, in: 1 }), t), b = C.addClip(p, C.mediaClip(p.assets.b, 2, { dur: 2, in: 1 }), t); return { p, a: a as MediaClip, b: b as MediaClip, tr: C.addTransition(p, a.id, "fade", 1)! }; };
  it("around, after or before the cut", () => { const { p, tr } = two(); const roles = (t: number) => C.layersAt(p, t).filter((l) => l.trans).length; expect([roles(1.6), roles(2.4), roles(2.6)]).toEqual([2, 2, 0]); tr.align = "start"; expect([roles(1.9), roles(2.1), roles(2.9)]).toEqual([0, 2, 2]); tr.align = "end"; expect([roles(1.1), roles(1.9), roles(2.1)]).toEqual([2, 2, 0]); });
  it("says how long the first clip stands still", () => { const { p, a, tr } = two(); expect(C.transHeld(p, tr)).toBe(0); a.in = 8; expect(C.transHeld(p, tr)).toBe(0.5); tr.align = "start"; expect(C.transHeld(p, tr)).toBe(1); tr.align = "end"; expect(C.transHeld(p, tr)).toBe(0); a.speed = 0.5; a.in = 8.8; tr.align = "start"; expect(C.transHeld(p, tr)).toBeCloseTo(0.6, 3); });
});
describe("v393 two recordings lined up by their sound", () => {
  const rate = 16000, talk = (secs: number) => { const x = new Float32Array(secs * rate); let t = 0.3; while (t < secs - 0.5) { const f = 120 + rnd() * 500, d = 0.08 + rnd() * 0.25, g = 0.2 + rnd() * 0.6; for (let i = 0; i < d * rate; i++) { const k = i / rate; x[Math.floor(t * rate) + i] += Math.sin(2 * Math.PI * f * k) * g * Math.exp(-k * 9); } t += d + 0.05 + rnd() * 0.5; } return x; };
  const all = talk(40), other = (x: Float32Array, noise: number) => x.map((v, i) => v * 0.35 + (i > 80 ? x[i - 80] * 0.12 : 0) + (rnd() - 0.5) * noise);
  for (const [name, at] of [["b begins later", 7.4321], ["b began first", -5.2468]] as const) it(name, () => { const A = at > 0 ? all.slice(0, 24 * rate) : all.slice(Math.round(-at * rate), 30 * rate), B = at > 0 ? all.slice(Math.round(at * rate), 30 * rate) : all.slice(0, 20 * rate); const m = C.alignSound(A, other(B, 0.03), rate)!; expect(Math.abs(m.samples - Math.round(at * rate))).toBeLessThanOrEqual(3); expect(m.confidence).toBeGreaterThan(0.5); });
  it("two different recordings: not sure", () => { const m = C.alignSound(talk(15), talk(15), rate)!; expect(m.confidence).toBeLessThan(0.35); });
  it("too short to say", () => expect(C.alignSound(new Float32Array(100), new Float32Array(100), rate)).toBeNull());
});
describe("v393 the motion brush", () => {
  const b: C.MotionBrush = { ...C.BRUSH0(), strokes: [{ kind: "move", r: 0.12, pts: [[0.1, 0.5], [0.9, 0.5]] }, { kind: "hold", r: 0.08, pts: [[0.5, 0.3], [0.5, 0.7]] }], pins: [[0.75, 0.5]] };
  const at = (m: Uint8Array, x: number, y: number) => { const i = (Math.floor(y * 96) * 96 + Math.floor(x * 96)) * 4; return [m[i] - 128, m[i + 1] - 128]; };
  it("flows along the stroke, still elsewhere, held where asked", () => { const m = C.flowMap(b, 16 / 9); expect(at(m, 0.25, 0.5)[0]).toBeGreaterThan(110); expect(Math.abs(at(m, 0.25, 0.5)[1])).toBeLessThan(4); expect(at(m, 0.25, 0.05)).toEqual([0, 0]); expect(at(m, 0.5, 0.5)).toEqual([0, 0]); expect(at(m, 0.75, 0.5)).toEqual([0, 0]); expect(at(m, 0.002, 0.5)[0]).toBeLessThan(20); });
  it("a whole number of loops fits the clip, so its end runs into its start", () => { expect(C.brushPhase(b, 0, 7)).toBe(0); expect(C.brushPhase(b, 7, 7)).toBeCloseTo(0, 6); expect(C.brushPhase(b, 1.75, 7)).toBeCloseTo(0.5, 6); expect(C.brushOn({ ...b, amount: 0 })).toBe(false); expect(C.brushOn({ ...b, strokes: [] })).toBe(false); });
});
describe("v393 a reference video", () => {
  const W = 64, H = 36; const tex = (k: number, x: number, y: number) => 128 + 90 * Math.sin(x * 0.31 + k * 3) * Math.cos(y * 0.37 + k) + 30 * Math.sin((x + y) * 0.11 * (k + 1));
  const frame = (t: number, k: number, mv: (t: number) => [number, number, number]): RefFrame => { const rgb = new Uint8Array(W * H * 3), [dx, dy, s] = mv(t); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = tex(k, (x - W / 2) / s + W / 2 - dx, (y - H / 2) / s + H / 2 - dy), i = (y * W + x) * 3; rgb[i] = v * (k === 1 ? 1 : 0.6); rgb[i + 1] = v * 0.8; rgb[i + 2] = v * (k === 2 ? 1 : 0.5); } return { t, w: W, h: H, rgb }; };
  const shots: [number, number, (t: number) => [number, number, number]][] = [[0, 2, () => [0, 0, 1]], [1, 1.2, (t) => [0, 0, 1 + t * 0.14]], [2, 1.6, (t) => [-t * 9, 0, 1]], [0, 0.8, () => [0, 0, 1]]]; const fr: RefFrame[] = []; let t0 = 0; for (const [k, d, mv] of shots) { for (let t = 0; t < d - 1e-6; t += 0.1) fr.push(frame(t0 + t, k, mv)); t0 += d; }
  it("finds the cuts and what the camera does", () => { const r = C.readReference(fr); expect(r.map((s) => Math.round(s.start * 10) / 10)).toEqual([0, 2, 3.2, 4.8]); expect(r.map((s) => s.move)).toEqual(["still", "in", "right", "still"]); expect(r[3].end).toBeCloseTo(5.6, 1); for (const s of r) expect(s.conf).toBeGreaterThan(0.4); });
  it("a flash isn't a cut", () => { const f = Array.from({ length: 20 }, (_, i) => frame(i * 0.1, 0, () => [0, 0, 1])); f[10] = { ...f[10], rgb: new Uint8Array(W * H * 3).fill(255) }; expect(C.readReference(f)).toHaveLength(1); });
  it("clips take the rhythm, never longer than their footage", () => { const p = proj(), t = main(p); for (let i = 0; i < 5; i++) C.addClip(p, C.mediaClip(p.assets.a, i * 3, { dur: 3, in: i === 2 ? 9.5 : 1 }), t.id); t.clips.find((c) => (c as MediaClip).in === 9.5)!.dur = 0.5; expect(C.applyRhythm(p, t.id, [1, 0.5])).toBeGreaterThan(3); const l = [...t.clips].sort((x, y) => x.start - y.start); expect(l.map((c) => +c.dur.toFixed(3))).toEqual([1, 0.5, 0.5, 0.5, 1]); for (let i = 1; i < l.length; i++) expect(l[i].start).toBeCloseTo(C.clipEnd(l[i - 1]), 5); });
});
it("v393 a match cut puts the subject where it was, never showing an edge", () => {
  const m = C.matchPlace([0.5, 0.2, 0.2, 0.6], [0.4, 0.35, 0.1, 0.4], { x: 0, y: 0, scale: 1 }); expect(m.scale).toBeCloseTo(1.5, 3); expect(0.5 + (0.45 - 0.5) * 1.5 + m.x).toBeCloseTo(0.6, 3); expect(Math.abs(m.x)).toBeLessThanOrEqual((m.scale - 1) / 2 + 1e-6);
  expect(C.matchPlace([0, 0, 0.1, 0.1], [0.9, 0.9, 0.1, 0.2], { x: 0, y: 0, scale: 1 })).toEqual({ scale: 1, x: 0, y: 0 });
});
