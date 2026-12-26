// (v277) Tracking on this device: the clip's own frames are decoded (WebCodecs, through mediabunny) as small grey pictures,
// 10 a second, and the picked box is followed through them (editor-core trackFrames). No server, no graphics card needed.
import { ALL_FORMATS, BlobSource, CanvasSink, Input } from "mediabunny";
import { trackFrames, type Gray, type MediaClip, type Project, type TrackPath } from "@nooi/editor-core";
import { fileOf } from "./library";

const STEP = 0.1, W = 240, MAX_SECS = 180;

export async function trackClip(p: Project, c: MediaClip, box: [number, number, number, number], onProgress?: (k: number) => void, signal?: AbortSignal): Promise<TrackPath> {
  const a = p.assets[c.asset]; if (!a || a.kind !== "video") throw new Error("Tracking works on videos.");
  const b = await fileOf(a); if (!b) throw new Error("This video isn't on this device.");
  const inp = new Input({ source: new BlobSource(b), formats: ALL_FORMATS });
  try {
    const vt = await inp.getPrimaryVideoTrack(); if (!vt) throw new Error("No picture in this file.");
    const h = Math.max(2, Math.round((W * (vt.displayHeight || 9)) / (vt.displayWidth || 16) / 2) * 2);
    const sink = new CanvasSink(vt, { width: W, height: h, fit: "fill", poolSize: 1 });
    const secs = Math.min(MAX_SECS, c.dur); const times: number[] = []; for (let s = 0; s <= secs + 1e-6; s += STEP) times.push(s);
    const frames: Gray[] = [];
    for (let i = 0; i < times.length; i++) {
      if (signal?.aborted) throw new DOMException("Cancelled", "AbortError");
      const local = times[i]; const src = c.reverse ? c.in + (c.dur - local) * c.speed : c.in + local * c.speed;
      const w = await sink.getCanvas(Math.max(0, src)); const cv = w?.canvas as HTMLCanvasElement | OffscreenCanvas | undefined;
      const g = new Float32Array(W * h);
      if (cv) { const x = (cv as OffscreenCanvas).getContext("2d") as OffscreenCanvasRenderingContext2D; const d = x.getImageData(0, 0, W, h).data; for (let k = 0, j = 0; k < g.length; k++, j += 4) g[k] = 0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2]; }
      frames.push({ data: g, w: W, h }); onProgress?.((i + 1) / times.length * 0.8);
    }
    const cs = trackFrames(frames, box); onProgress?.(1);
    return { box, pts: cs.map((q, i) => [+times[i].toFixed(3), +q[0].toFixed(5), +q[1].toFixed(5)] as [number, number, number]), lock: c.track?.lock || 0 };
  } finally { try { inp.dispose(); } catch { /* */ } }
}

/** (v318) where the person is in a clip (a box in its own picture's fractions, x y w h), found on this device in one frame
 * by the same person finder the cut-out uses; null when no one is there (a landscape, a product, a drawing) */
export async function subjectBox(p: Project, c: MediaClip, o: { fast?: boolean } = {}): Promise<[number, number, number, number] | null> {
  const a = p.assets[c.asset]; if (!a || (a.kind !== "video" && a.kind !== "image")) return null;
  // (v319) fast: the picture the library already keeps (no download of a long video just to find where the person stands)
  const th = o.fast && (a as { thumb?: string }).thumb && (c.in || 0) < 2 ? (a as { thumb?: string }).thumb : null;
  const b = th ? await (await fetch(th)).blob() : await fileOf(a); if (!b) return null;
  let cv: HTMLCanvasElement | OffscreenCanvas | null = null; let inp: Input | null = null;
  try {
    if (a.kind === "image" || th) { const bm = await createImageBitmap(b); const w = 256, h = Math.max(2, Math.round(w * bm.height / Math.max(1, bm.width))); const o = new OffscreenCanvas(w, h); o.getContext("2d")!.drawImage(bm, 0, 0, w, h); cv = o; }
    else { inp = new Input({ source: new BlobSource(b), formats: ALL_FORMATS }); const vt = await inp.getPrimaryVideoTrack(); if (!vt) return null;
      const h = Math.max(2, Math.round((256 * (vt.displayHeight || 9)) / (vt.displayWidth || 16) / 2) * 2);
      const sink = new CanvasSink(vt, { width: 256, height: h, fit: "fill", poolSize: 1 }); const w = await sink.getCanvas(Math.max(0, c.in + Math.min(0.5, c.dur * 0.15) * c.speed)); cv = (w?.canvas as HTMLCanvasElement | OffscreenCanvas) || null; }
    if (!cv) return null;
    const { finder, personConf } = await import("./cutout"); const S = await finder(); const r = personConf(S, cv as unknown as TexImageSource); if (!r) return null;
    // (v378) the biggest connected shape only: a stray patch elsewhere (a tree trunk, a coat on a chair) stretched the box across the picture
    const on = new Uint8Array(r.w * r.h), st: number[] = []; for (let i = 0; i < on.length; i++) on[i] = r.f[i] > 0.5 ? 1 : 0; let x0 = r.w, y0 = r.h, x1 = -1, y1 = -1, n = 0;
    for (let i = 0; i < on.length; i++) { if (on[i] !== 1) continue; let a0 = r.w, b0 = r.h, a1 = -1, b1 = -1, m = 0; st.push(i); on[i] = 2;
      while (st.length) { const k = st.pop()!, x = k % r.w, y = (k / r.w) | 0; m++; if (x < a0) a0 = x; if (x > a1) a1 = x; if (y < b0) b0 = y; if (y > b1) b1 = y; if (x > 0 && on[k - 1] === 1) { on[k - 1] = 2; st.push(k - 1); } if (x < r.w - 1 && on[k + 1] === 1) { on[k + 1] = 2; st.push(k + 1); } if (y > 0 && on[k - r.w] === 1) { on[k - r.w] = 2; st.push(k - r.w); } if (y < r.h - 1 && on[k + r.w] === 1) { on[k + r.w] = 2; st.push(k + r.w); } }
      if (m > n) { n = m; x0 = a0; y0 = b0; x1 = a1; y1 = b1; } }
    if (n < r.w * r.h * 0.006 || x1 < 0) return null;
    return [x0 / r.w, y0 / r.h, (x1 - x0 + 1) / r.w, (y1 - y0 + 1) / r.h];
  } catch { return null; } finally { try { inp?.dispose(); } catch { /* */ } }
}

/** (v357) where a named thing ("car") is in a clip's first frame — the site's vision AI finds it (one small picture, the cheap
 *  "find" price), as a box in the picture's own fractions (x y w h); null when the AI isn't there or doesn't see it */
export async function objectBox357(p: Project, c: MediaClip, label: string): Promise<[number, number, number, number] | null> {
  const a = p.assets[c.asset]; if (!a || a.kind !== "video") return null; const b = await fileOf(a); if (!b) return null;
  const inp = new Input({ source: new BlobSource(b), formats: ALL_FORMATS });
  try {
    const vt = await inp.getPrimaryVideoTrack(); if (!vt) return null;
    const h = Math.max(2, Math.round((640 * (vt.displayHeight || 9)) / (vt.displayWidth || 16) / 2) * 2);
    const sink = new CanvasSink(vt, { width: 640, height: h, fit: "fill", poolSize: 1 }); const w = await sink.getCanvas(Math.max(0, c.reverse ? c.in + c.dur * c.speed : c.in));
    const cv = w?.canvas as OffscreenCanvas | HTMLCanvasElement | undefined; if (!cv) return null;
    const blob = cv instanceof OffscreenCanvas ? await cv.convertToBlob({ type: "image/jpeg", quality: 0.82 }) : await new Promise<Blob | null>((r) => (cv as HTMLCanvasElement).toBlob(r, "image/jpeg", 0.82)); if (!blob) return null;
    const image = await new Promise<string>((r) => { const fr = new FileReader(); fr.onload = () => r(String(fr.result)); fr.readAsDataURL(blob); });
    const { api } = await import("../api");
    const r = await api.req<{ found?: boolean; box?: number[] | null }>("/v1/vision/locate", { method: "POST", json: { image, label } });
    const bx = r && r.found && r.box; if (!bx || bx.length !== 4) return null;
    const [x0, y0, x1, y1] = bx; return x1 - x0 > 0.01 && y1 - y0 > 0.01 ? [x0, y0, x1 - x0, y1 - y0] : null;
  } catch { return null; } finally { try { inp.dispose(); } catch { /* */ } }
}
