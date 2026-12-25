// (v369) A picture → a paper piece for a layered scene, on this device and free. The subject is found (its own transparency; else a
// plain backdrop is filled away from the edges; else the person finder; else the whole picture is kept as a photo print), cropped,
// given a cut-paper edge (clean, torn or none) and a soft shadow, and saved as a PNG with real transparency — so it looks the same
// in the preview and in every export.
import { putFile } from "./idb";
import { finder, personConf } from "./cutout";
import { uid } from "@nooi/editor-core";
import type { Asset } from "@nooi/editor-core";
export type Edge369 = "paper" | "torn" | "none";
export type Cut369 = "own" | "plain" | "person" | "photo";
const MAX = 1400;
const canvas = (w: number, h: number) => new OffscreenCanvas(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
const g2 = (c: OffscreenCanvas) => c.getContext("2d", { willReadFrequently: true })!;

/** the plain backdrop round the edges (white paper, a studio colour): its colour, or null when the edges aren't plain */
export function plainEdge(d: Uint8ClampedArray, w: number, h: number): [number, number, number] | null {
  const px: number[] = []; const st = Math.max(1, Math.round((w + h) / 240));
  for (let x = 0; x < w; x += st) px.push(x, x + (h - 1) * w); for (let y = 0; y < h; y += st) px.push(y * w, y * w + w - 1);
  const med = [0, 1, 2].map((k) => { const v = px.map((i) => d[i * 4 + k]).sort((a, b) => a - b); return v[v.length >> 1]; }) as [number, number, number];
  const near = px.filter((i) => Math.abs(d[i * 4] - med[0]) + Math.abs(d[i * 4 + 1] - med[1]) + Math.abs(d[i * 4 + 2] - med[2]) < 54).length;
  return near / px.length > 0.72 ? med : null;
}
/** fill the backdrop away from the edges inwards; what it can't reach (white inside the subject) stays */
export function floodMask(d: Uint8ClampedArray, w: number, h: number, bg: [number, number, number], tol = 60): Uint8Array {
  const out = new Uint8Array(w * h).fill(255), q = new Int32Array(w * h); let a = 0, b = 0;
  const dif = (i: number) => Math.abs(d[i * 4] - bg[0]) + Math.abs(d[i * 4 + 1] - bg[1]) + Math.abs(d[i * 4 + 2] - bg[2]);
  const put = (i: number) => { if (out[i] === 255 && dif(i) < tol) { out[i] = 0; q[b++] = i; } };
  for (let x = 0; x < w; x++) { put(x); put(x + (h - 1) * w); } for (let y = 0; y < h; y++) { put(y * w); put(y * w + w - 1); }
  while (a < b) { const i = q[a++], x = i % w; if (x > 0) put(i - 1); if (x < w - 1) put(i + 1); if (i >= w) put(i - w); if (i < w * (h - 1)) put(i + w); }
  // enclosed holes of pure backdrop (between a wheel's spokes, under an arch) go too when they are big enough to be seen through
  const seen = new Uint8Array(w * h), least = w * h * 0.0012;
  for (let s = 0; s < w * h; s++) { if (seen[s] || out[s] === 0 || dif(s) > tol * 0.35) continue; a = 0; b = 0; q[b++] = s; seen[s] = 1;
    while (a < b) { const i = q[a++], x = i % w; for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && !seen[j] && out[j] && dif(j) < tol * 0.35) { seen[j] = 1; q[b++] = j; } }
    if (b > least) for (let k = 0; k < b; k++) out[q[k]] = 0; }
  // crumbs left behind (dust, a cast shadow's specks) are dropped: only parts of at least 0.4 % of the biggest stay
  const lab = new Int32Array(w * h), size: number[] = [0]; let n = 0;
  for (let s = 0; s < w * h; s++) { if (!out[s] || lab[s]) continue; n++; a = 0; b = 0; q[b++] = s; lab[s] = n; while (a < b) { const i = q[a++], x = i % w; for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && out[j] && !lab[j]) { lab[j] = n; q[b++] = j; } } size.push(b); }
  const big = Math.max(...size); for (let i = 0; i < w * h; i++) if (lab[i] && size[lab[i]] < big * 0.004) out[i] = 0;
  return out;
}
const noise = (i: number) => { const s = Math.sin(i * 12.9898) * 43758.5453; return s - Math.floor(s); };
/** smooth value noise in the plane (for the wavering of a hand-cut edge) */
const wave = (x: number, y: number) => { const f = (a: number, b: number) => noise(a * 57 + b * 113), X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y, s = (k: number) => k * k * (3 - 2 * k); const m = (a: number, b: number, k: number) => a + (b - a) * k; return m(m(f(X, Y), f(X + 1, Y), s(u)), m(f(X, Y + 1), f(X + 1, Y + 1), s(u)), s(v)); };

/** the subject alone (cropped to itself), and how it was found */
export async function cutSubject(file: Blob, force?: Cut369): Promise<{ cv: OffscreenCanvas; how: Cut369 }> {
  const bm = await createImageBitmap(file); const k = Math.min(1, MAX / Math.max(bm.width, bm.height)); const w = Math.round(bm.width * k), h = Math.round(bm.height * k);
  const cv = canvas(w, h), x = g2(cv); x.imageSmoothingQuality = "high"; x.drawImage(bm, 0, 0, w, h); bm.close(); const im = x.getImageData(0, 0, w, h), d = im.data; let how: Cut369 = "photo", A: Uint8Array | null = null;
  let clear = 0; for (let i = 3; i < d.length; i += 40) if (d[i] < 128) clear++;
  if ((!force || force === "own") && clear > d.length / 40 * 0.02) how = "own";
  if (how === "photo" && (!force || force === "plain")) { const bg = plainEdge(d, w, h); if (bg) { const m = floodMask(d, w, h, bg); let on = 0; for (const v of m) if (v) on++; const sh = on / m.length; if (sh > 0.01 && sh < 0.985) { A = m; how = "plain"; } } }
  if (how === "photo" && (!force || force === "person")) { try { const c = personConf(await finder(), cv as unknown as TexImageSource); if (c) { const m = new Uint8Array(w * h); let on = 0;
    for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) { const fx = (xx / w) * (c.w - 1), fy = (yy / h) * (c.h - 1), X = Math.floor(fx), Y = Math.floor(fy), u = fx - X, v = fy - Y, X1 = Math.min(c.w - 1, X + 1), Y1 = Math.min(c.h - 1, Y + 1);
      const p = (c.f[Y * c.w + X] * (1 - u) + c.f[Y * c.w + X1] * u) * (1 - v) + (c.f[Y1 * c.w + X] * (1 - u) + c.f[Y1 * c.w + X1] * u) * v; const a = Math.max(0, Math.min(1, (p - 0.42) / 0.3)); m[yy * w + xx] = a * 255; if (a > 0.5) on++; }
    const sh = on / m.length; if (sh > 0.03 && sh < 0.92) { A = m; how = "person"; } } } catch { /* the finder isn't available: the picture stays a photo print */ } }
  if (A) { for (let i = 0; i < A.length; i++) d[i * 4 + 3] = Math.min(d[i * 4 + 3], A[i]); x.putImageData(im, 0, 0);
    // soften the stair-steps of the mask and pull it in by about a pixel, so no rim of the old backdrop is left
    const s = canvas(w, h), sx = g2(s); sx.filter = "blur(1.1px)"; sx.drawImage(cv, 0, 0); const sd = sx.getImageData(0, 0, w, h).data; for (let i = 3; i < d.length; i += 4) d[i] = Math.min(d[i], Math.max(0, Math.min(255, (sd[i] - 118) * 2.3))); x.putImageData(im, 0, 0); }
  let x0 = w, y0 = h, x1 = 0, y1 = 0; for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) if (d[(yy * w + xx) * 4 + 3] > 40) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (yy < y0) y0 = yy; if (yy > y1) y1 = yy; }
  if (x1 <= x0 || y1 <= y0) return { cv, how: "photo" }; const o = canvas(x1 - x0 + 1, y1 - y0 + 1); g2(o).drawImage(cv, -x0, -y0); return { cv: o, how };
}
/** the paper edge and the shadow round a cut subject */
export function paperPiece(sub: OffscreenCanvas, edge: Edge369, shadow: number, how: Cut369): OffscreenCanvas {
  const m = Math.max(sub.width, sub.height), b = edge === "none" ? 0 : m * (how === "photo" ? 0.028 : 0.0125), sh = m * 0.03 * shadow, pad = Math.ceil(b * 2 + sh * 2.6 + 4); const W = sub.width + pad * 2, H = sub.height + pad * 2;
  const body = canvas(W, H), bx = g2(body);
  if (b > 0) {
    // the silhouette grown by the edge: stamped round a circle, then its rim wavers like scissors (or tears)
    const sil = canvas(W, H), sx = g2(sil); sx.drawImage(sub, pad, pad); sx.globalCompositeOperation = "source-in"; sx.fillStyle = "#f6f1e6"; sx.fillRect(0, 0, W, H);
    const N = 28; for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2; bx.drawImage(sil, Math.cos(a) * b, Math.sin(a) * b); } for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; bx.drawImage(sil, Math.cos(a) * b * 0.55, Math.sin(a) * b * 0.55); } bx.drawImage(sil, 0, 0);
    const torn = edge === "torn", amp = b * (torn ? 1.5 : 0.45), fq = torn ? 9 / b : 1.6 / b; const src = bx.getImageData(0, 0, W, H), out = bx.createImageData(W, H);
    for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) { const nx = (wave(xx * fq * 0.12, y * fq * 0.12) - 0.5) * amp + (torn ? (wave(xx * 0.33, y * 0.33) - 0.5) * b * 0.7 : 0), ny = (wave(xx * fq * 0.12 + 40, y * fq * 0.12 + 17) - 0.5) * amp + (torn ? (wave(xx * 0.33 + 9, y * 0.33 + 31) - 0.5) * b * 0.7 : 0);
      const X = Math.min(W - 1, Math.max(0, Math.round(xx + nx))), Y = Math.min(H - 1, Math.max(0, Math.round(y + ny))), j = (Y * W + X) * 4, i = (y * W + xx) * 4, g = (noise(xx * 3.1 + y * 911) - 0.5) * 9 + (wave(xx * 0.05, y * 0.4) - 0.5) * 8; out.data[i] = src.data[j] + g; out.data[i + 1] = src.data[j + 1] + g; out.data[i + 2] = src.data[j + 2] + g; out.data[i + 3] = src.data[j + 3]; }
    bx.putImageData(out, 0, 0);
    bx.save(); bx.shadowColor = "rgba(60,45,20,.35)"; bx.shadowBlur = b * 0.5; bx.drawImage(sub, pad, pad); bx.restore();
  } else bx.drawImage(sub, pad, pad);
  if (shadow <= 0) return body; const o = canvas(W, H), ox = g2(o);
  ox.shadowColor = `rgba(20,14,8,${0.5 * Math.min(1, shadow + 0.2)})`; ox.shadowBlur = sh * 1.5; ox.shadowOffsetX = sh * 0.45; ox.shadowOffsetY = sh * 0.8; ox.drawImage(body, 0, 0);
  ox.shadowColor = "rgba(20,14,8,.4)"; ox.shadowBlur = Math.max(1, sh * 0.25); ox.shadowOffsetX = sh * 0.06; ox.shadowOffsetY = sh * 0.12; ox.drawImage(body, 0, 0); return o;
}
/** file → the finished piece as an asset kept on this device; `sub` = the subject's share of the piece's width (the rest is edge and shadow) */
export async function makePiece(file: Blob, name: string, o: { edge: Edge369; shadow: number; cut?: Cut369 }): Promise<{ asset: Asset; how: Cut369 }> {
  const { cv, how } = await cutSubject(file, o.cut); const p = paperPiece(cv, o.edge, o.shadow, how); const blob = await p.convertToBlob({ type: "image/png" });
  const id = uid("a"), key = "f_" + id; await putFile(key, new File([blob], name + ".png", { type: "image/png" }));
  const tk = 160 / Math.max(p.width, p.height), th = canvas(p.width * tk, p.height * tk), tx = g2(th); tx.fillStyle = "#3a3d44"; tx.fillRect(0, 0, th.width, th.height); tx.drawImage(p, 0, 0, th.width, th.height);
  const tb = await th.convertToBlob({ type: "image/jpeg", quality: 0.75 }); const thumb = await new Promise<string>((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.readAsDataURL(tb); });
  return { asset: { id, kind: "image", name, src: "local:" + key, size: blob.size, mime: "image/png", w: p.width, h: p.height, thumb, alpha: "own", createdAt: Date.now() }, how };
}
