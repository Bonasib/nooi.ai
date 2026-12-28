// (v388, QA N11) a song whose tempo changes: the beats follow it on both sides of the change
import { describe, expect, it } from "vitest";
import { beatTrack } from "../src/audio";
function song(parts: [number, number][], rate = 22050) {   // [bpm, seconds]…
  const secs = parts.reduce((a, p) => a + p[1], 0), x = new Float32Array(Math.round(secs * rate)), kicks: number[] = []; let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const hit = (t: number, f: number, len: number, amp: number, noise = 0) => { const i0 = Math.round(t * rate); for (let i = 0; i < len * rate && i0 + i < x.length; i++) { const tt = i / rate; x[i0 + i] += amp * Math.exp(-tt * 18) * ((1 - noise) * Math.sin(2 * Math.PI * f * tt * (1 - tt)) + noise * (rnd() * 2 - 1)); } };
  let at = 0; for (const [bpm, len] of parts) { const P = 60 / bpm; for (let k = 0; k * P < len - 1e-6; k++) { const t = at + k * P; kicks.push(t); hit(t, 60, 0.25, 0.9); if (k % 2) hit(t, 200, 0.18, 0.5, 0.7); hit(t + P / 2, 8000, 0.05, 0.25, 1); } at += len; }
  for (let t = 0.3; t < secs; t += 0.2 + rnd() * 0.9) hit(t, 300 + rnd() * 600, 0.3, 0.3); return { x, rate, kicks };
}
const near = (b: number, K: number[]) => Math.min(...K.map((k) => Math.abs(k - b)));
describe("v388 a tempo that changes", () => {
  for (const parts of [[[100, 24], [140, 24]], [[128, 20], [92, 22]], [[90, 18], [120, 18], [150, 18]]] as [number, number][][]) it(parts.map((p) => p[0]).join(" → ") + " BPM", () => {
    const { x, rate, kicks } = song(parts), r = beatTrack(x, rate); expect(r.tempos?.map((q) => Math.round(q.bpm / 2) * 2)).toEqual(parts.map((p) => p[0]));
    let at = 0; parts.slice(0, -1).forEach((p, i) => { at += p[1]; expect(Math.abs(r.tempos![i + 1].at - at)).toBeLessThan(1); });
    const off = r.beats.map((b) => near(b, kicks)); if (process.env.DBG) console.log("OFF", r.beats.map((b, i) => [b.toFixed(2), off[i].toFixed(3)]).filter((q) => +q[1] >= 0.04).join(" · "));
    expect(off.filter((d) => d < 0.07).length / off.length).toBeGreaterThan(0.95);
    expect(kicks.filter((k) => near(k, r.beats) < 0.07).length / kicks.length).toBeGreaterThan(0.93);
  });
  it("a steady song is as before: one tempo", () => { const { x, rate } = song([[128, 40]]); const r = beatTrack(x, rate); expect(r.tempos).toBeUndefined(); expect(Math.abs(r.bpm - 128)).toBeLessThan(1); });
});
