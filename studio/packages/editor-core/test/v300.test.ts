import { describe, it, expect } from "vitest";
import { phrasesOf, voicedRanges, scriptCaptions, speakerLines } from "../src/script";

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
  it("(v301) short pieces go with the next one", () => {
    expect(phrasesOf("أولاً: سوق الليل. ثانياً: طعام الشارع.")).toEqual(["أولاً: سوق الليل.", "ثانياً: طعام الشارع."]);
    expect(phrasesOf("Lights, markets, people.")).toEqual(["Lights, markets, people."]);
  });
  it("(v301) edges follow the pauses even when the voice is uneven", () => {
    const t = "In the night, the city turns into another world. Lights, markets, people. Three things to try on your first night here.";
    const sp: [number, number][] = [[0.2, 1.4], [1.7, 3.6], [4.2, 4.8], [5.1, 5.7], [6.0, 6.6], [7.2, 8.6], [8.9, 9.5], [9.75, 10.6]];
    const c = scriptCaptions(t, voice(sp, 11.2), RATE);
    expect(c.map((x) => x.text)).toEqual(["In the night,", "the city turns into another world.", "Lights, markets, people.", "Three things to try on", "your first night here."]);
    [0.2, 1.7, 4.2, 7.2, 8.9].forEach((s, i) => expect(Math.abs(c[i].s - s)).toBeLessThan(0.08));
  });
  it("(v302) labels said aloud are not speakers", () => {
    const a = speakerLines("أولاً: سوق الليل.\nثانياً: طعام الشارع.\nثالثاً: المشي بلا خطة.");
    expect(a.who).toEqual([]); expect(a.lines.map((x) => x.text)).toEqual(["أولاً: سوق الليل.", "ثانياً: طعام الشارع.", "ثالثاً: المشي بلا خطة."]);
    expect(speakerLines("Step 2: mix it.\nFirstly: go.\nNote: it's hot.\nDay 3: the beach.").who).toEqual([]);
    const d = speakerLines("Sara: Hi there.\nOmar: Hey!\nSara: Ready?");
    expect(d.who).toEqual(["Sara", "Omar"]); expect(d.lines.map((x) => x.speaker)).toEqual([0, 1, 0]);
    expect(speakerLines("سارة: أهلاً.\nعمر: مرحبا.").who).toEqual(["سارة", "عمر"]);
  });
});
