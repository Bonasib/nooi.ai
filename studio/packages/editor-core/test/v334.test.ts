import { describe, expect, it } from "vitest";
import { EFFECTS, MOTIONS, TEXT_ANIMS, TRANSITIONS, TRANS_DUR, TRANS_SFX, SFX_LEAD, motionKeyframes } from "../src/index";

describe("v334 — the reference ads' cuts, effects and motions", () => {
  const T = TRANSITIONS.map((x) => x.id), F = EFFECTS.map((x) => x.id);
  it("adds 13 transitions at the end (the shader numbers them by position) and 7 effects", () => {
    expect(T.slice(-13)).toEqual(["blurSlideU", "blurSlideD", "focusPull", "passBy", "flareBurst", "filmFlash", "discFlip", "smokeT", "archUp", "filmStrip", "punchCut", "styleFlick", "glowWipe"]);
    expect(F.slice(F.indexOf("glowEdge"), F.indexOf("glowEdge") + 7)).toEqual(["glowEdge", "aurora", "filmGate", "goldFrame", "slit", "styleCycle", "paintFlow"]);
    expect(F.length).toBeLessThanOrEqual(112);
    for (const x of [...TRANSITIONS, ...EFFECTS]) { expect(x.en.length).toBeGreaterThan(1); expect(/[؀-ۿ]/.test(x.ar)).toBe(true); }
    expect(new Set(T).size).toBe(T.length); expect(new Set(F).size).toBe(F.length);
  });
  it("each sound and length belongs to a real transition; every new one has a sound", () => {
    for (const k of Object.keys(TRANS_SFX)) expect(T).toContain(k);
    for (const k of Object.keys(TRANS_DUR)) expect(T).toContain(k);
    for (const k of T.slice(-13)) { expect(TRANS_SFX[k]).toBeTruthy(); expect(TRANS_DUR[k]).toBeGreaterThan(0.2); }
    for (const s of new Set(Object.values(TRANS_SFX))) expect(SFX_LEAD[s] ?? 0.2).toBeGreaterThanOrEqual(0);
  });
  it("text motions and the marquee", () => {
    expect(TEXT_ANIMS.map((x) => x.id)).toEqual(expect.arrayContaining(["trackIn", "wordRise"]));
    expect(MOTIONS.map((x) => x.id)).toEqual(expect.arrayContaining(["marqueeL", "marqueeR"]));
    const k = motionKeyframes("marqueeL", { dur: 4, transform: { x: 0, y: 0, scale: 1, rotation: 0, flipH: false, flipV: false, crop: [0, 0, 0, 0] }, opacity: 1 });
    expect(k.x!.map((p) => [p.t, p.v])).toEqual([[0, 1.15], [4, -1.15]]);
    expect(motionKeyframes("marqueeR", { dur: 2, transform: { x: 0.1, y: 0, scale: 1, rotation: 0, flipH: false, flipV: false, crop: [0, 0, 0, 0] }, opacity: 1 }).x!.map((p) => p.v)).toEqual([0.1 - 1.15, 0.1 + 1.15]);
  });
});
