// Which projects the server draws with FFmpeg alone and which need the studio's own engine (v390).
import { describe, expect, it } from "vitest";
import { addTransition, browserReasons, browserWork, EFFECTS, emptyProject, encodeArgs, is3dShot, keyEffect, layMotions, mediaClip, needsBrowser, renderAssets, setupRig, textClip, TRANSITIONS, usedRange, type Asset, type MediaClip, type Project, type TextClip } from "../src/index";

const vid = (id = "v"): Asset => ({ id, kind: "video", name: id, src: `/media/${id}.mp4`, duration: 100, hasAudio: true, createdAt: 0 });
function base(): { p: Project; a: MediaClip; b: MediaClip; t: TextClip } {
  const p = emptyProject({}); p.assets.v = vid(); const V = p.tracks.find((t) => t.kind === "video")!, T = p.tracks.find((t) => t.kind === "text")!;
  const a = mediaClip(p.assets.v, 0, { id: "a", dur: 2 }), b = mediaClip(p.assets.v, 2, { id: "b", dur: 2 }), t = textClip("hi", 0, { id: "t", dur: 2 }); t.animIn = { type: "fade", dur: 0.3 }; t.animOut = { type: "none", dur: 0 }; V.clips.push(a, b); T.clips.push(t); return { p, a, b, t };
}
const why = (f: (x: ReturnType<typeof base>) => void, format?: string) => { const x = base(); f(x); return browserReasons(x.p, format); };

describe("needsBrowser", () => {
  it("plain edits stay with FFmpeg", () => {
    expect(why(() => undefined)).toEqual([]);
    expect(why(({ p, a, b }) => { addTransition(p, "a", "fade", 0.5); a.color.exposure = 0.2; a.color.temperature = 0.3; a.effects = [{ id: "e", type: "blur", enabled: true, params: { amount: 0.4 } }, { id: "f", type: "aurora", enabled: false, params: {} }]; b.effects = [keyEffect()]; b.transform.scale = 0.5; a.fillBg = "blur"; b.keyframes = { x: [{ t: 0, v: 0.1 }] }; b.speed = 2; })).toEqual([]);
  });
  it("says why for each thing the graph leaves out", () => {
    const one: [string, (x: ReturnType<typeof base>) => void][] = [["keyframes", ({ a }) => { a.keyframes = { scale: [{ t: 0, v: 1 }, { t: 1, v: 2 }] }; }], ["keyframes", ({ a }) => { a.keyframes = { "color.exposure": [{ t: 0, v: 1 }] }; }], ["light", ({ a }) => { a.rig = setupRig("noir") || setupRig("threePoint"); }], ["textAnim", ({ t }) => { t.animIn = { type: "pop", dur: 0.4 }; }],
      ["motion", ({ t }) => { t.motion = { tpl: "lt-news", props: {} }; }], ["blend", ({ a }) => { a.blend = "screen"; }], ["grade", ({ a }) => { a.color.shadows = 0.3; }], ["grade", ({ a }) => { a.color.hsl.red = [0.1, 0, 0]; }], ["adjust", ({ a }) => { a.adjust = true; }], ["motionBlur", ({ a }) => { a.mblur = 0.5; }], ["slowMotion", ({ a }) => { a.speed = 0.5; }], ["transition", ({ p }) => { addTransition(p, "a", "filmStrip", 0.5); }],
      ["text3d", ({ t }) => { (t as TextClip & { reveal360: unknown }).reveal360 = { unit: "char", start: 0, per: 2 }; }], ["mask", ({ a }) => { a.matte = { mode: "alpha", invert: false }; }], ["sound", ({ a }) => { a.denoise = true; }], ["sound", ({ a }) => { a.keyframes = { volume: [{ t: 0, v: 1 }, { t: 1, v: 0 }] }; }]];
    for (const [r, f] of one) expect(why(f), r).toEqual([r]);
  });
  it("every effect and transition of the catalogue is either drawn by the graph or counted", () => {
    const ok = new Set(["mono", "sepia", "invert", "blur", "vignette", "deblur", "key"]);
    for (const e of EFFECTS) expect(needsBrowser(((x) => { x.a.effects = [{ id: "e", type: e.id, enabled: true, params: { amount: 0.5 } }]; return x.p; })(base())), e.id).toBe(!ok.has(e.id));
    for (const t of TRANSITIONS) expect(why(({ p }) => { addTransition(p, "a", t.id, 0.5); }).length > 0, t.id).toBe(!["fade", "white", "black"].includes(t.id));
  });
  it("hidden tracks and a sound-only export don't count what isn't drawn", () => {
    expect(why(({ p, a }) => { a.blend = "add"; p.tracks.find((t) => t.kind === "video")!.hidden = true; })).toEqual([]);
    expect(why(({ a }) => { a.blend = "add"; }, "mp3")).toEqual([]); expect(why(({ a }) => { a.denoise = true; }, "gif")).toEqual([]);
  });
});
it("the files a render reads, the seconds it uses, a baked motion in its clip's place, the work it is", () => {
  const { p, b, t } = base(); p.assets.pic = { id: "pic", kind: "image", name: "p", src: "/media/p.png", createdAt: 0 }; t.motion = { tpl: "scene3d", props: { pics: ["pic", "gone"], models: { car: "/media/car.glb" } } }; b.in = 40; b.speed = 2;
  expect(renderAssets(p)).toEqual({ assets: expect.arrayContaining(["v", "pic"]), files: ["/media/car.glb"] }); expect(usedRange(p, "v")).toEqual([0, 44]); expect(is3dShot(t)).toBe(true);
  const q = layMotions(p, ["t"]), c = q.tracks.flatMap((x) => x.clips).find((x) => x.id === "t")!; expect(c).toMatchObject({ type: "media", asset: "_m_t", start: 0, dur: 2 }); expect(q.assets._m_t).toMatchObject({ alpha: "stacked", premul: true }); expect(p.tracks.flatMap((x) => x.clips).find((x) => x.id === "t")!.type).toBe("text");
  expect(browserWork(10, 1920, 1080, 30)).toBe(10); expect(browserWork(10, 3840, 2160, 60)).toBe(80);
});
it("frames on stdin are encoded with the graph's own settings, in Rec. 709", () => {
  const a = encodeArgs({ W: 1920, H: 1080, fps: 29.97, seconds: 3, sound: "/s.f32", out: "/o.mp4", format: "mp4", codec: "hevc10" }).join(" ");
  for (const x of ["-pix_fmt rgba -s 1920x1080 -r 30000/1001 -i pipe:0", "-f f32le", "libx265", "format=yuv420p10le", "out_color_matrix=bt709", "-colorspace bt709", "vflip"]) expect(a).toContain(x);
  expect(encodeArgs({ W: 100, H: 100, fps: 30, seconds: 3, sound: null, out: "/o.mp3", format: "mp3" }).join(" ")).not.toContain("rawvideo");
});
