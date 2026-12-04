// (v355) a clip's look (colour, curves, wheels, HSL, its own LUT, and its studio light's colour if it is even) as a .cube 3D LUT —
// to take the grade to DaVinci Resolve, Premiere, Final Cut, After Effects, OBS or a camera monitor. Made by drawing a 33³ colour
// lattice through the same compositor that draws the preview, so the LUT matches what you see (spatial effects are left out).
import type { MediaClip, Project } from "@nooi/editor-core";
import { Compositor, parseCube } from "./compositor";
import { fileOf } from "../media/library";

export async function lookCube(p: Project, c: MediaClip, N = 33): Promise<string> {
  const W = N * N, H = N; const cv = new OffscreenCanvas(W, H); const comp = new Compositor(cv); comp.resize(W, H);
  try {
    // the lattice: red runs fastest across each block, green across the blocks, blue down the rows
    const src = new OffscreenCanvas(W, H), x = src.getContext("2d")!; const id = x.createImageData(W, H);
    for (let b = 0; b < N; b++) for (let g = 0; g < N; g++) for (let r = 0; r < N; r++) { const i = (b * W + g * N + r) * 4; id.data[i] = Math.round((r / (N - 1)) * 255); id.data[i + 1] = Math.round((g / (N - 1)) * 255); id.data[i + 2] = Math.round((b / (N - 1)) * 255); id.data[i + 3] = 255; }
    x.putImageData(id, 0, 0);
    let lut: { tex: WebGLTexture; size: number; amount: number } | null = null;
    if (c.lut) { const a = p.assets[c.lut.asset]; const blob = a ? await fileOf(a) : null; if (blob) { const q = parseCube(await blob.text()); lut = { tex: comp.makeLut(q.data, q.size), size: q.size, amount: c.lut.amount }; } }
    comp.begin("#000000");
    comp.draw({ src: src as unknown as TexImageSource, w: W, h: H, key: "lattice", transform: { x: 0, y: 0, scale: 1, rotation: 0, flipH: false, flipV: false, crop: [0, 0, 0, 0] }, x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, blend: "normal", color: c.color, effects: [], lut, fit: "frame" });
    const px = comp.readPixels();   // GL rows: bottom → top
    const out = [`TITLE "${(c.name || "nooi look").replace(/"/g, "'").slice(0, 60)}"`, "# Made with nooi Studio", `LUT_3D_SIZE ${N}`, "DOMAIN_MIN 0.0 0.0 0.0", "DOMAIN_MAX 1.0 1.0 1.0"];
    for (let b = 0; b < N; b++) for (let g = 0; g < N; g++) for (let r = 0; r < N; r++) { const row = H - 1 - b, i = (row * W + g * N + r) * 4; out.push(`${(px[i] / 255).toFixed(6)} ${(px[i + 1] / 255).toFixed(6)} ${(px[i + 2] / 255).toFixed(6)}`); }
    return out.join("\n") + "\n";
  } finally { comp.dispose(); }
}
