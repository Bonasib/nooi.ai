// (v360) Editable text behind moving subjects — the pure parts
import { describe, expect, it } from "vitest";
import * as C from "../src";
import type { Gray360, Quad, RGBA } from "../src";

// a textured background panning right by `dx` px a frame, as grey and as RGBA
const W = 96, H = 64;
const tex = (x: number, y: number) => 128 + 60 * Math.sin(x * 0.37) * Math.cos(y * 0.29) + 40 * Math.sin((x + y) * 0.11);
function frameAt(k: number, dx: number, text?: { x0: number; x1: number; y0: number; y1: number }): { g: Gray360; c: RGBA } {
  const g = new Float32Array(W * H), c = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let v = tex(x + k * dx, y); const i = y * W + x;
    if (text && x >= text.x0 && x < text.x1 && y >= text.y0 && y < text.y1) v = 20;   // the baked lettering: dark, fixed on screen
    g[i] = v; c[i * 4] = v; c[i * 4 + 1] = v; c[i * 4 + 2] = v; c[i * 4 + 3] = 255;
  }
  return { g: { w: W, h: H, data: g }, c: { w: W, h: H, data: c } };
}

describe("v360 behind subject: perspective", () => {
  it("the homography maps the four corners exactly and inverts", () => {
    const src: Quad = [[0, 0], [1, 0], [1, 1], [0, 1]], dst: Quad = [[0.1, 0.2], [0.9, 0.1], [0.8, 0.95], [0.15, 0.8]];
    const H3 = C.homography(src, dst);
    for (let i = 0; i < 4; i++) { const p = C.applyH(H3, src[i][0], src[i][1]); expect(p[0]).toBeCloseTo(dst[i][0], 9); expect(p[1]).toBeCloseTo(dst[i][1], 9); }
    const back = C.applyH(C.invH(H3), 0.8, 0.95); expect(back[0]).toBeCloseTo(1, 9); expect(back[1]).toBeCloseTo(1, 9);
  });
});

describe("v360 behind subject: the plane track", () => {
  it("follows four points both ways, with confidence, and fills one lost corner from the other three", () => {
    const n = 12, i0 = 5, dx = 2; const fr = [...Array(n)].map((_, k) => frameAt(k, dx).g);
    const q0: Quad = [[0.3, 0.3], [0.7, 0.3], [0.7, 0.7], [0.3, 0.7]];
    const pl = C.trackPlane(fr, q0, i0, [...Array(n)].map((_, k) => k / 24), { size: 0.12, radius: 0.06 });
    // the picture moves left by 2 px a frame (the texture is sampled at x + k·dx) → a point moves −2 px per frame
    for (const k of [0, 3, 11]) { const e = pl.pts[k].q[0][0] * W - (0.3 * W - (k - i0) * dx); expect(Math.abs(e)).toBeLessThan(0.6); expect(pl.pts[k].c[0]).toBeGreaterThan(0.8); }
    // a hand covers corner 2 (bottom-right) from frame 8: it is put where the other three say
    const occ = fr.map((g, k) => { if (k < 8) return g; const d = new Float32Array(g.data); for (let y = 36; y < 56; y++) for (let x = 56; x < 80; x++) d[y * W + x] = 255; return { ...g, data: d }; });
    const pl2 = C.trackPlane(occ, q0, i0, [...Array(n)].map((_, k) => k / 24), { size: 0.12, radius: 0.06 });
    const z = pl2.pts[11]; expect(z.c[2]).toBeLessThan(0.5); expect(Math.abs(z.q[2][0] * W - (0.7 * W - (11 - i0) * dx))).toBeLessThan(1.5);
  });
  it("a hand correction wins at its frame and the neighbours lean towards it", () => {
    const pl: C.Plane360 = { t0: 0, pts: [{ t: 0, q: C.FRAME_Q, c: [1, 1, 1, 1] }, { t: 1, q: C.FRAME_Q, c: [1, 1, 1, 1] }], fix: [{ t: 0.5, q: [[0.1, 0], [1, 0], [1, 1], [0, 1]] }] };
    expect(C.planeAt(pl, 0.5)!.q[0][0]).toBeCloseTo(0.1, 9); expect(C.planeAt(pl, 0.6)!.q[0][0]).toBeGreaterThan(0.01); expect(C.planeAt(pl, 0.9)!.q[0][0]).toBe(0);
  });
});

describe("v360 behind subject: the composite", () => {
  it("is made in order (original, plate, title, foreground, matte) and its members move, trim and slow together — one undo step", () => {
    const p = C.emptyProject({ name: "t" }); p.fps = 24;
    const a: C.Asset = { id: "a1", kind: "video", name: "shot", src: "x", duration: 4, frames: 96, fps: 24, createdAt: 0 } as C.Asset;
    p.assets.a1 = a; const v1 = p.tracks.filter((t) => t.kind === "video").slice(-1)[0]; const base = C.addClip(p, C.mediaClip(a, 1), v1.id);
    const title = C.textClip("ORBIT", 0), fg = { ...C.mediaClip(a, 0), twin: base.id } as C.MediaClip, matte = C.mediaClip(a, 0);
    const plate = C.mediaClip(a, 0);
    const comp = C.makeComposite(p, { base: base.id, title, fg, matte, plate });
    const order = p.tracks.map((t) => t.clips.map((c) => c.id)[0]).filter(Boolean);
    expect(order.indexOf(matte.id)).toBeLessThan(order.indexOf(fg.id)); expect(order.indexOf(fg.id)).toBeLessThan(order.indexOf(title.id));
    expect(order.indexOf(title.id)).toBeLessThan(order.indexOf(plate.id)); expect(order.indexOf(plate.id)).toBeLessThan(order.indexOf(base.id));
    for (const id of C.membersOf(comp)) expect(C.findClip(p, id)!.clip.start).toBe(1);
    const ed = new C.Editor(p);
    ed.run("trim", (d) => { const f = C.findClip(d, base.id)!; f.clip.dur = 2; (f.clip as C.MediaClip).speed = 0.5; f.clip.start = 1.5; });
    for (const id of C.membersOf(comp)) { const c = C.findClip(ed.project, id)!.clip; expect(c.start).toBe(1.5); expect(c.dur).toBe(2); }
    expect((C.findClip(ed.project, fg.id)!.clip as C.MediaClip).speed).toBe(0.5);
    ed.run("move fg", (d) => { C.findClip(d, fg.id)!.clip.start = 3; }); expect(C.findClip(ed.project, base.id)!.clip.start).toBe(3);
    ed.undo(); expect(C.findClip(ed.project, base.id)!.clip.start).toBe(1.5);
    const span = C.compSpan(ed.project, C.compsOf(ed.project)[0]); expect(span).toEqual([1.5, 3.5]);
    expect([...C.viewMembers(comp, "orig")]).toEqual([base.id]); expect([...C.viewMembers(comp, "plate")]).toEqual([plate.id]);
  });
  it("a title bound to a tracked plane moves with it in perspective; its offset never rewrites its own corners", () => {
    const p = C.emptyProject({ name: "t" }); const a = { id: "a", kind: "video", name: "s", src: "x", duration: 2, createdAt: 0 } as C.Asset; p.assets.a = a;
    const v = C.addClip(p, C.mediaClip(a, 0), p.tracks.filter((t) => t.kind === "video").slice(-1)[0].id) as C.MediaClip & { plane360?: C.Plane360 };
    v.plane360 = { t0: 0, pts: [{ t: 0, q: [[0.2, 0.2], [0.8, 0.2], [0.8, 0.8], [0.2, 0.8]], c: [1, 1, 1, 1] }, { t: 1, q: [[0.3, 0.2], [0.9, 0.2], [0.9, 0.8], [0.3, 0.8]], c: [1, 1, 1, 1] }] };
    const title = C.textClip("GOLD", 0) as C.TextClip & { pin360?: C.Pin360 }; title.pin360 = { q: [[0.3, 0.4], [0.7, 0.4], [0.7, 0.6], [0.3, 0.6]], plane: v.id, at: 0, off: [0, 0.01] }; C.addClip(p, title);
    const q1 = C.pinAt(p, title, 1)!; expect(q1[0][0]).toBeCloseTo(0.4, 6); expect(q1[0][1]).toBeCloseTo(0.41, 6);
    expect(title.pin360.q[0][0]).toBe(0.3);
  });
});

describe("v360 behind subject: reveal per letter and per word", () => {
  it("keeps grapheme clusters and Arabic words whole, and times each unit in frames (manual keys win)", () => {
    expect(C.revealUnits("Crimson", "char")).toHaveLength(7);
    expect(C.revealUnits("é👍🏽a", "char")).toEqual(["é", "👍🏽", "a"]);
    expect(C.revealUnits("Honey dripping", "word")).toEqual(["Honey ", "dripping"]);
    expect(C.revealUnits("قرمزي اللون", "word")).toEqual(["قرمزي ", "اللون"]);
    const rv: C.Reveal360 = { unit: "char", start: 0, per: 2, ease: "linear" };
    // Cri at frame 295 → Crim at 297 → Crimson at 312 in the reference; here "Crimson" with a key on the 5th letter
    const at = (f: number) => C.revealAt({ ...rv, start: 0, per: 2, keys: { 4: 12 } }, 7, f).map((k) => +k.toFixed(2));
    expect(at(0)).toEqual([0, 0, 0, 0, 0, 0, 0]); expect(at(2)[0]).toBe(1); expect(at(6).slice(0, 3)).toEqual([1, 1, 1]); expect(at(6)[4]).toBe(0); expect(at(14)[4]).toBe(1);
    const out = C.revealAt({ ...rv, out: { start: 20, per: 2 } }, 3, 21); expect(out[0]).toBe(0.5);
  });
});

describe("v360 behind subject: old lettering → clean plate", () => {
  it("removes baked lettering from a panning shot with pixels from registered neighbour frames, and says where it guessed", () => {
    const n = 9, dx = 3, box = { x0: 30, x1: 60, y0: 20, y1: 40 };
    const fr = [...Array(n)].map((_, k) => frameAt(k, dx, box)), truth = [...Array(n)].map((_, k) => frameAt(k, dx).c);
    const mask = C.rasterMask([{ kind: "rect", pts: [[box.x0 / W, box.y0 / H], [box.x1 / W, box.y1 / H]] }], W, H, 1);
    const masks = fr.map(() => mask), grays = fr.map((f) => f.g), rgbas = fr.map((f) => f.c);
    const path = C.cameraPath(grays, masks, 8); expect(Math.round(path[4][0])).toBe(4 * dx);   // the content slid 3 px a frame
    const r = C.cleanFrame(rgbas, grays, masks, 4, path, 8);
    let err = 0, cnt = 0; for (let y = box.y0; y < box.y1; y++) for (let x = box.x0; x < box.x1; x++) { const k = y * W + x; if (r.conf[k] > 0) { err += Math.abs(r.rgba[k * 4] - truth[4].data[k * 4]); cnt++; } }
    expect(cnt).toBeGreaterThan(0); expect(err / cnt).toBeLessThan(3);   // the pixels seen elsewhere are the real background
    expect(r.filled + r.guessed).toBe([...mask].filter(Boolean).length);
    // a static camera: nothing behind the lettering is ever shown → all guessed (confidence 0), never claimed as real
    const still = [...Array(5)].map(() => frameAt(0, 0, box)); const r2 = C.cleanFrame(still.map((f) => f.c), still.map((f) => f.g), still.map(() => mask), 2, still.map(() => [0, 0] as [number, number]), 4);
    expect(r2.filled).toBe(0); expect(r2.guessed).toBeGreaterThan(0);
  });
  it("negative strokes protect pixels inside a box", () => {
    const m = C.rasterMask([{ kind: "rect", pts: [[0, 0], [1, 1]] }, { kind: "brush", neg: true, r: 0.05, pts: [[0.5, 0.5]] }], 40, 40, 0);
    expect(m[0]).toBe(1); expect(m[20 * 40 + 20]).toBe(0);
  });
});
