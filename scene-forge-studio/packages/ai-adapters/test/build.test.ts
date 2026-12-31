import { execFileSync } from "node:child_process"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { describe, expect, it } from "vitest";
import { CampaignSpec, PLATFORMS, RenderRequest, SceneGraph, TimelineGraph } from "@forge/contracts"; import { build, contrast, SCENE_ASSET, sections, settle, wordsSchema, lookSchema } from "../src/index.ts"; import { chromiumPath, renderTimeline } from "@forge/motion-engine/server"; import { BRIEFS } from "./briefs.ts";
const make = (b: (typeof BRIEFS)[number]) => { const q = settle(b.input); return { q, r: build({ ...q, plan: b.plan }) }; };
describe.each(BRIEFS.map((b, n) => [n, b.input.prompt.slice(0, 40), b] as const))("brief %i · %s", (_, __, b) => {
  const { q, r } = make(b);
  it("its plan is one the model may give, and what is built from it holds", () => {
    expect(wordsSchema(q.language, q.seconds).safeParse(b.plan.words).error?.issues).toBeUndefined(); expect(lookSchema.safeParse(b.plan.look).error?.issues).toBeUndefined();
    expect(TimelineGraph.parse(JSON.parse(JSON.stringify(r.timeline)))).toEqual(r.timeline); expect(CampaignSpec.parse(r.campaign)).toEqual(r.campaign); if (r.scene) SceneGraph.parse(r.scene); expect(!!r.scene).toBe(b.plan.look.objects.length > 0);
    expect(RenderRequest.safeParse({ schemaVersion: 1, projectId: "p", timeline: r.timeline, scenes: r.scene ? [{ assetId: SCENE_ASSET, scene: r.scene }] : [] }).error?.issues).toBeUndefined(); expect(build({ ...q, plan: b.plan })).toEqual(r);
  });
  it("one composition a shape, all the time covered, every word there once in its own layer, right to left for Arabic", () => {
    const films = r.timeline.comps.filter((c) => !/_shot_\d+$/.test(c.id)); expect(films.map((c) => [c.width, c.height])).toEqual(q.aspects.map((a) => [PLATFORMS[a].width, PLATFORMS[a].height])); const s = sections(q.seconds, b.plan.words.beats.map((x) => x.seconds)); expect(s[0]!.from).toBe(0); expect(s.at(-1)!.to).toBe(Math.round(q.seconds * 30)); s.forEach((x, i) => { expect(x.to).toBeGreaterThan(x.from); if (i) expect(x.from).toBe(s[i - 1]!.to); });
    for (const c of films) { const t = c.layers.filter((l) => l.type === "text"), all = t.map((l) => l.text); for (const w of [b.plan.words.headline, b.plan.words.subline, b.plan.words.cta, ...b.plan.words.beats.flatMap((x) => [x.title, x.note])].filter(Boolean)) expect(all).toContain(w); expect(c.layers.some((l) => "keys" in Object(l.transform.position) || "keys" in Object(l.transform.opacity))).toBe(true);
      for (const l of t) { expect(l.direction).toBe(q.language === "ar" ? "rtl" : "ltr"); expect(l.outFrame).toBeLessThanOrEqual(c.durationFrames); expect(l.size as number).toBeGreaterThanOrEqual(20); if (l.id !== "cta" && !c.layers.some((x) => x.id === "card") && !l.id.endsWith("_note")) expect(contrast(c.background!, l.color as string)).toBeGreaterThan(4.5); } }
  });
});
// The words really drawn, alone on nothing: not one pixel may touch the frame's border.
const has = !!chromiumPath(); const LONG = [BRIEFS[5]!, BRIEFS[6]!, BRIEFS[2]!, BRIEFS[3]!, BRIEFS[1]!, BRIEFS[8]!];
describe.skipIf(!has)("drawn by the motion engine", () => { it.each(LONG.flatMap((b) => (["9:16", "1:1", "16:9"] as const).map((a) => [a, b.plan.words.headline.slice(0, 24), b] as const)))("%s · %s stays inside", async (aspect, _, b) => {
  const q = { ...settle(b.input), aspects: [aspect] }, r = build({ ...q, plan: b.plan }), c = r.timeline.comps[0]!, dir = fs.mkdtempSync(path.join(os.tmpdir(), "adapters-")), s = sections(q.seconds, b.plan.words.beats.map((x) => x.seconds));
  const t = { ...r.timeline, assets: [], comps: [{ ...c, background: undefined, layers: c.layers.filter((l) => l.type === "text" || l.id === "cta_button").map((l) => ({ ...l, effects: [] })) }] };
  try { for (const k of [0, 1, s.length - 1]) { const f = s[k]!.from + Math.round((s[k]!.to - s[k]!.from) * 0.8), out = path.join(dir, `f${k}`), w = Math.round(c.width / 4), h = Math.round(c.height / 4); await renderTimeline({ timeline: t, assetsDir: dir, out, format: "png", alpha: true, scale: 0.25, fromFrame: f, toFrame: f + 1, motionBlur: false });
      const px = execFileSync("ffmpeg", ["-v", "error", "-i", path.join(out, fs.readdirSync(out)[0]!), "-f", "rawvideo", "-pix_fmt", "rgba", "-"], { maxBuffer: 1e8 }); expect(px.length).toBe(w * h * 4); let x0 = w, x1 = -1, y0 = h, y1 = -1; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (px[(y * w + x) * 4 + 3]! > 24) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      expect(x1, "nothing was drawn").toBeGreaterThan(0); for (const m of [x0 / w, 1 - (x1 + 1) / w, y0 / h, 1 - (y1 + 1) / h]) expect(m, JSON.stringify({ k, x0, x1, y0, y1, w, h })).toBeGreaterThan(0.035); } } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}, 180_000); });
