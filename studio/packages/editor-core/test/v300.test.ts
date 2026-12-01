import { describe, it, expect } from "vitest";
import { phrasesOf, voicedRanges, scriptCaptions } from "../src/script";

const RATE = 8000;
function voice(parts: [number, number][], dur: number) { const s = new Float32Array(Math.round(dur * RATE));
  for (const [a, b] of parts) for (let i = Math.round(a * RATE); i < Math.round(b * RATE); i++) s[i] = 0.4 * Math.sin(i * 0.31) * (0.6 + 0.4 * Math.sin(i * 0.002)); return s; }

describe("v300 captions from a script", () => {
  it("cuts phrases at punctuation and length (English and Arabic)", () => {
    expect(phrasesOf("Hello there. This is a quick test, with a comma!")).toEqual(["Hello there.", "This is a quick test,", "with a comma!"]);
    const ar = phrasesOf("في الليل، تتحول المدينة إلى عالم آخر. الأضواء والأسواق والناس في كل مكان حولك الآن هنا");
    expect(ar[0]).toBe("في الليل،"); expect(ar.every((p) => p.split(" ").length <= 6)).toBe(true);
  });
  it("finds the spoken stretches", () => {
    const r = voicedRanges(voice([[0.5, 2], [2.08, 3], [4, 5.5]], 6), RATE);
    expect(r.length).toBe(2); expect(Math.abs(r[0][0] - 0.5)).toBeLessThan(0.05); expect(Math.abs(r[0][1] - 3)).toBeLessThan(0.05); expect(Math.abs(r[1][0] - 4)).toBeLessThan(0.05);
  });
  it("puts each sentence on its own spoken stretch", () => {
    const c = scriptCaptions("First sentence here. Second one comes next. And the third.", voice([[0.3, 2.1], [2.6, 4.4], [5, 6.2]], 7), RATE);
    expect(c.map((x) => x.text)).toEqual(["First sentence here.", "Second one comes next.", "And the third."]);
    expect(Math.abs(c[0].s - 0.3)).toBeLessThan(0.06); expect(Math.abs(c[1].s - 2.6)).toBeLessThan(0.06); expect(Math.abs(c[2].s - 5)).toBeLessThan(0.06);
    for (let i = 0; i < c.length - 1; i++) expect(c[i].e).toBeLessThanOrEqual(c[i + 1].s + 1e-9);
    expect(c[2].e).toBeLessThanOrEqual(7);
  });
  it("silence → spread over the file", () => {
    const c = scriptCaptions("one two. three four.", new Float32Array(4 * RATE), RATE);
    expect(c.length).toBe(2); expect(c[0].s).toBe(0); expect(c[1].e).toBeLessThanOrEqual(4);
  });
});
