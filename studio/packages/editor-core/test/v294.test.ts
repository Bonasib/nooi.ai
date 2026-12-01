// (v294) found by making trends in nooi Studio: the beat finder, the beat montage, transitions on short cuts, smooth ramps
import { describe, expect, it } from "vitest";
import { beatTrack, beats, tempoOf } from "../src/audio";

// a drum loop: kick on every beat, snare on 2 and 4, hi-hats on the 8ths, and an off-grid melody (the parts that fooled `beats()`)
function loop(bpm: number, secs: number, rate = 22050, seed = 7) {
  const x = new Float32Array(Math.round(secs * rate)), P = 60 / bpm; let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const hit = (t: number, f: number, len: number, amp: number, noise = 0) => {
    const i0 = Math.round(t * rate);
    for (let i = 0; i < len * rate && i0 + i < x.length; i++) { const tt = i / rate, env = Math.exp(-tt * 18); x[i0 + i] += amp * env * ((1 - noise) * Math.sin(2 * Math.PI * f * tt * (1 - tt)) + noise * (rnd() * 2 - 1)); }
  };
  for (let k = 0; k * P < secs; k++) {
    hit(0.25 + k * P, 60, 0.25, 0.9);                       // kick
    if (k % 2 === 1) hit(0.25 + k * P, 200, 0.18, 0.5, 0.7); // snare
    hit(0.25 + k * P + P / 2, 8000, 0.05, 0.25, 1);          // hat
  }
  for (let t = 0.3; t < secs; t += 0.2 + rnd() * 0.9) hit(t, 300 + rnd() * 600, 0.3, 0.35);   // melody, off the grid
  return { x, rate };
}
const kicks = (bpm: number, secs: number) => { const P = 60 / bpm, o: number[] = []; for (let k = 0; k * P < secs; k++) o.push(0.25 + k * P); return o; };

describe("v294 beat tracker", () => {
  for (const bpm of [90, 128, 150]) {
    it(`finds ${bpm} BPM and puts every beat on a kick`, () => {
      const { x, rate } = loop(bpm, 30); const r = beatTrack(x, rate);
      expect(Math.abs(r.bpm - bpm)).toBeLessThan(1.5);
      const K = kicks(bpm, 30), P = 60 / bpm;
      // evenly spaced: every gap within 4 % of the period
      const gaps = r.beats.slice(1).map((b, i) => b - r.beats[i]);
      expect(Math.max(...gaps.map((g) => Math.abs(g - P) / P))).toBeLessThan(0.05);
      // on the kicks: the median distance to the nearest kick ≤ 25 ms, and nearly all of them found
      const off = r.beats.map((b) => Math.min(...K.map((k) => Math.abs(k - b)))).sort((a, b) => a - b);
      expect(off[Math.floor(off.length / 2)]).toBeLessThan(0.025);
      expect(r.beats.length).toBeGreaterThanOrEqual(K.length - 3);
      expect(r.beats.length).toBeLessThanOrEqual(K.length + 1);
    });
  }
  it("the old onset finder is what gave uneven 'beats' (kept for other uses)", () => {
    const { x, rate } = loop(128, 30); const o = beats(x, rate, { minGap: 0.28 }); const P = 60 / 128;
    const gaps = o.slice(1).map((b, i) => b - o[i]); expect(gaps.some((g) => Math.abs(g - P) / P > 0.2)).toBe(true);
  });
  it("silence has no tempo and no beats", () => {
    const r = beatTrack(new Float32Array(22050 * 5), 22050); expect(r.beats.length).toBeLessThan(3);
    expect(tempoOf(new Float32Array(10))).toBe(120);
  });
});

import { addAssetClip, emptyProject, paramAt, rampParts, setKeyframe, smoothCurve, speedRamp, split, textClip, withParams } from "../src";
import type { Asset, MediaClip, TextClip } from "../src";
const vid = (id: string, d = 20): Asset => ({ id, kind: "video", name: id, src: id, w: 1920, h: 1080, duration: d, hasAudio: true, createdAt: 0 });
describe("v294 keyframed colour, effect amounts and letter spacing", () => {
  it("saturation −1 → 0 over 4 s (colour coming back), letterbox closing, spacing 0 → 0.2", () => {
    const p = emptyProject(); p.assets.v = vid("v"); const c = addAssetClip(p, p.assets.v, 0) as MediaClip; c.dur = 6;
    c.effects.push({ id: "lb", type: "letterbox", enabled: true, params: { amount: 1 } });
    c.keyframes = setKeyframe(setKeyframe(c.keyframes, "color.saturation", 0, -1, "linear"), "color.saturation", 4, 0, "linear");
    c.keyframes = setKeyframe(setKeyframe(c.keyframes, "fx.lb", 4, 1, "linear"), "fx.lb", 6, 2, "linear");
    expect(paramAt(c, "color.saturation", 2)).toBeCloseTo(-0.5, 5);
    const at5 = withParams(c, 5); expect(at5.color.saturation).toBeCloseTo(0, 5); expect(at5.effects[0].params.amount).toBeCloseTo(1.5, 5);
    expect(c.color.saturation).toBe(0); expect(c.effects[0].params.amount).toBe(1);   // the clip itself is untouched
    expect(withParams(c, 1).color.saturation).toBeCloseTo(-0.75, 5);
    const tx = textClip("ليلة في المدينة", 0) as TextClip; tx.keyframes = setKeyframe(setKeyframe(tx.keyframes, "style.letterSpacing", 0, 0, "linear"), "style.letterSpacing", 2, 0.2, "linear");
    expect(withParams(tx, 1).style.letterSpacing).toBeCloseTo(0.1, 5);
    const plain = textClip("x", 0); expect(withParams(plain, 1)).toBe(plain);
  });
  it("a split keeps each half's colour keyframes at the right moments", () => {
    const p = emptyProject(); p.assets.v = vid("v"); const v1 = p.tracks.find((t) => t.kind === "video")!; const c = addAssetClip(p, p.assets.v, 0, v1.id) as MediaClip; c.dur = 6;
    c.keyframes = setKeyframe(setKeyframe(c.keyframes, "color.saturation", 0, -1, "linear"), "color.saturation", 6, 1, "linear");
    const b = split(p, c.id, 3) as MediaClip; expect(b).toBeTruthy();
    expect(paramAt(c, "color.saturation", 3)).toBeCloseTo(0, 3); expect(paramAt(b, "color.saturation", 0)).toBeCloseTo(0, 3); expect(paramAt(b, "color.saturation", 3)).toBeCloseTo(1, 3);
  });
});
describe("v294 smooth speed ramps", () => {
  it("the Hero curve eased into 24 parts: no jump bigger than 40 % between neighbours (10 steps jumped 2×)", () => {
    const hero = [1, 1, 1, 0.6, 0.3, 0.25, 0.3, 0.6, 1, 1]; const s = smoothCurve(hero, 24);
    expect(s.length).toBe(24); expect(Math.min(...s)).toBeGreaterThan(0.24); expect(Math.max(...s)).toBeLessThanOrEqual(1);
    for (let i = 1; i < s.length; i++) expect(Math.max(s[i] / s[i - 1], s[i - 1] / s[i])).toBeLessThan(1.4);
  });
  it("a smooth ramp keeps the source range and the length the preset gives", () => {
    const p = emptyProject(); p.assets.v = vid("v"); const v1 = p.tracks.find((t) => t.kind === "video")!; const c = addAssetClip(p, p.assets.v, 0, v1.id) as MediaClip; c.dur = 4; c.in = 1;
    const hero = [1, 1, 1, 0.6, 0.3, 0.25, 0.3, 0.6, 1, 1]; const n = rampParts(c, hero); expect(n).toBeGreaterThan(10);
    const ids = speedRamp(p, c.id, hero, { smooth: n })!; expect(ids.length).toBe(n);
    const parts = v1.clips.filter((x) => ids.includes(x.id)) as MediaClip[]; const last = parts[parts.length - 1];
    expect(parts[0].in).toBe(1); expect(last.in + last.dur * last.speed).toBeCloseTo(5, 4);
  });
});
