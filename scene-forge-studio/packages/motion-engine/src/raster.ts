// Words, shapes and SVG files drawn once into a picture (the browser shapes Arabic itself) that the compositor then moves about.
import type { Animated, Layer } from "@forge/contracts";
import { clamp, ease, spring, valueAt } from "./math.ts";
type Text = Extract<Layer, { type: "text" }>; type Shape = Extract<Layer, { type: "shape" }>;
type C2D = OffscreenCanvasRenderingContext2D;
/** width × height: the words or the shape themselves; the canvas has `pad` more on every side. */
export interface Raster { canvas: OffscreenCanvas; width: number; height: number; pad: number; scale: number }
const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/, STRONG = /[A-Za-z\u00c0-\u024f\u0370-\u052f\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff\u3040-\u9fff]/;
/** The first letter that has a direction decides (Unicode's rule); numbers and marks don't. */
export const directionOf = (s: string): "rtl" | "ltr" => { const m = STRONG.exec(s); return m && RTL.test(m[0]) ? "rtl" : "ltr"; };
export const fontOf = (l: Text, size: number) => `${l.weight} ${size}px ${l.font.split(",").map((f) => f.trim()).filter(Boolean).map((f) => (/^(sans-serif|serif|monospace|system-ui)$/.test(f) ? f : `"${f.replace(/["\\]/g, "")}"`)).join(", ")}`;
const sheet = (w: number, h: number): [OffscreenCanvas, C2D] => { const c = new OffscreenCanvas(Math.max(1, Math.ceil(w)), Math.max(1, Math.ceil(h))), x = c.getContext("2d", { colorSpace: "srgb" }); if (!x) throw new Error("no 2D canvas here"); return [c, x]; };
let meter: C2D | null = null;
interface Unit { text: string; x: number; y: number; w: number; line: number }
/** Lines and words with their places. A line of Arabic with Latin words in it keeps each run in its own order. */
export function layoutText(l: Text, size: number, compWidth: number): { units: Unit[]; width: number; height: number; dir: "rtl" | "ltr"; ascent: number } {
  meter ??= sheet(8, 8)[1]; const m = meter; m.font = fontOf(l, size); const dir = l.direction === "auto" ? directionOf(l.text) : l.direction; m.direction = dir;
  const arabic = RTL.test(l.text); (m as unknown as { letterSpacing: string }).letterSpacing = arabic ? "0px" : l.letterSpacing + "px";   // (spacing would pull joined letters apart)
  const max = l.maxWidth * compWidth, space = m.measureText(" ").width, W = (s: string) => m.measureText(s).width, lines: string[][] = [];
  for (const para of l.text.split("\n")) { let cur: string[] = [], w = 0; for (const word of para.split(/\s+/).filter(Boolean)) { const ww = W(word); if (cur.length && w + space + ww > max) { lines.push(cur); cur = []; w = 0; } cur.push(word); w += (cur.length > 1 ? space : 0) + ww; } lines.push(cur); }
  const widths = lines.map((x) => (x.length ? W(x.join(" ")) : 0)), width = Math.max(1, ...widths), step = size * l.lineHeight, units: Unit[] = [], fm = m.measureText("Hgأج"), up = fm.fontBoundingBoxAscent, ascent = up + (step - up - fm.fontBoundingBoxDescent) / 2;
  lines.forEach((words, li) => { const lw = widths[li]!, left = l.align === "center" ? (width - lw) / 2 : (l.align === "start") === (dir === "ltr") ? 0 : width - lw;
    if (!l.animator || l.animator.by !== "word") { units.push({ text: words.join(" "), x: left, y: li * step, w: lw, line: li }); return; }
    // the order seen on screen, left to right: runs of words of one direction, and inside a run its own order
    const kind = words.map((w) => (STRONG.test(w) ? directionOf(w) : /\d/.test(w) ? "ltr" : dir)), runs: { d: string; at: number[] }[] = []; words.forEach((_, i) => { const r = runs[runs.length - 1]; if (r && r.d === kind[i]) r.at.push(i); else runs.push({ d: kind[i]!, at: [i] }); });
    const seen = (dir === "rtl" ? [...runs].reverse() : runs).flatMap((r) => (r.d === "rtl" ? [...r.at].reverse() : r.at)); const ws = words.map(W), gap = words.length > 1 ? (lw - ws.reduce((a, b) => a + b, 0)) / (words.length - 1) : 0; const xs: number[] = []; let x = left; for (const i of seen) { xs[i] = x; x += ws[i]! + gap; }
    words.forEach((w, i) => units.push({ text: w, x: xs[i]!, y: li * step, w: ws[i]!, line: li })); });
  return { units, width, height: Math.max(1, lines.length) * step, dir, ascent };
}
export function rasterText(l: Text, frame: number, fps: number, compWidth: number, want: number): Raster {
  const size = Math.max(1, valueAt(l.size as Animated<number>, frame, fps)), lay = layoutText(l, size, compWidth), an = l.animator, pad = Math.ceil(size * 0.35 + (l.outline?.width ?? 0) + (an ? Math.max(Math.abs(an.from.x), Math.abs(an.from.y), an.from.blur * 3) + size * Math.max(0, an.from.scale - 1) : 0));
  const w = lay.width + 2 * pad, h = lay.height + 2 * pad, scale = clamp(want, 0.05, Math.min(4, 8192 / Math.max(w, h))), [c, x] = sheet(w * scale, h * scale); x.scale(scale, scale); x.translate(pad, pad); x.font = fontOf(l, size); x.direction = lay.dir; x.textAlign = "left"; x.textBaseline = "alphabetic"; x.lineJoin = "round";
  (x as unknown as { letterSpacing: string }).letterSpacing = RTL.test(l.text) ? "0px" : l.letterSpacing + "px"; const color = valueAt(l.color as Animated<string>, frame, fps), sp = an?.spring ? spring(an.spring) : null;
  lay.units.forEach((u, i) => { let p = 1; if (an) { const n = an.by === "word" ? i : an.by === "line" ? u.line : 0, f = frame - an.at - n * an.stagger; p = sp ? sp(f / fps) : ease("expoOut", clamp(f / an.duration)); }
    x.save(); const cx = u.x + u.w / 2, cy = u.y + (size * l.lineHeight) / 2; if (an && p !== 1) { const q = 1 - p, k = an.from.scale + (1 - an.from.scale) * p; x.globalAlpha = clamp(an.from.opacity + (1 - an.from.opacity) * clamp(p)); x.translate(cx + an.from.x * q, cy + an.from.y * q); x.rotate((an.from.rotation * q * Math.PI) / 180); x.scale(k, k); x.translate(-cx, -cy); const b = an.from.blur * clamp(q); if (b > 0.05) x.filter = `blur(${b * scale}px)`; }
    if (l.outline && l.outline.width > 0) { x.strokeStyle = l.outline.color; x.lineWidth = l.outline.width * 2; x.strokeText(u.text, u.x, u.y + lay.ascent); } x.fillStyle = color; x.fillText(u.text, u.x, u.y + lay.ascent); x.restore(); });
  return { canvas: c, width: lay.width, height: lay.height, pad, scale };
}
export function rasterShape(l: Shape, frame: number, fps: number, want: number): Raster {
  const v = <T>(a: Animated<T>) => valueAt(a, frame, fps), [sw, sh] = v(l.size as Animated<[number, number]>).map((q) => Math.max(0.01, Math.abs(q))) as [number, number], line = Math.max(0, v(l.strokeWidth as Animated<number>)), pad = Math.ceil(line / 2) + 2, w = sw + pad * 2, h = sh + pad * 2, scale = clamp(want, 0.05, Math.min(4, 8192 / Math.max(w, h))), [c, x] = sheet(w * scale, h * scale); x.scale(scale, scale); x.translate(pad, pad);
  const p = new Path2D(), r = Math.min(v(l.radius as Animated<number>), sw / 2, sh / 2); let long = 0; if (l.shape === "rect") { p.roundRect(0, 0, sw, sh, r); long = 2 * (sw + sh) - (8 - 2 * Math.PI) * r; } else if (l.shape === "ellipse") { p.ellipse(sw / 2, sh / 2, sw / 2, sh / 2, 0, -Math.PI / 2, 1.5 * Math.PI); const q = ((sw - sh) / (sw + sh)) ** 2; long = (Math.PI * (sw + sh) * (1 + (3 * q) / (10 + Math.sqrt(4 - 3 * q)))) / 2; } else { p.addPath(new Path2D(l.path)); if (l.trim) { const e = document.createElementNS("http://www.w3.org/2000/svg", "path"); e.setAttribute("d", l.path!); long = e.getTotalLength(); } }
  if (l.fill) { x.fillStyle = v(l.fill as Animated<string>); x.fill(p); } if (l.stroke && line > 0) { x.strokeStyle = v(l.stroke as Animated<string>); x.lineWidth = line; x.lineCap = "round"; x.lineJoin = "round"; if (l.trim) { const a = v(l.trim.start as Animated<number>), b = v(l.trim.end as Animated<number>); if (b <= a) return { canvas: c, width: sw, height: sh, pad, scale }; x.setLineDash([(b - a) * long, long * 2]); x.lineDashOffset = -a * long; } x.stroke(p); }
  return { canvas: c, width: sw, height: sh, pad, scale };
}
/** A colour table from a .cube file (3D, 2–65 points). */
export function parseCube(text: string): { n: number; data: Float32Array; lo: [number, number, number]; hi: [number, number, number] } {
  let n = 0; const v: number[] = [], lo: [number, number, number] = [0, 0, 0], hi: [number, number, number] = [1, 1, 1]; for (const raw of text.split(/\r?\n/)) { const l = raw.trim(); if (!l || l.startsWith("#")) continue; const m = /^LUT_3D_SIZE\s+(\d+)/i.exec(l); if (m) { n = +m[1]!; continue; } const d = /^DOMAIN_(MIN|MAX)\s+(\S+)\s+(\S+)\s+(\S+)/i.exec(l); if (d) { const t = d[1]!.toUpperCase() === "MIN" ? lo : hi; for (let i = 0; i < 3; i++) t[i] = +d[i + 2]!; continue; } if (/^[A-Z_]/i.test(l)) continue; for (const q of l.split(/\s+/)) v.push(+q); }
  if (n < 2 || n > 65 || v.length !== n ** 3 * 3 || v.some((q) => !Number.isFinite(q))) throw new Error("not a 3D .cube colour table"); return { n, data: new Float32Array(v), lo, hi };
}
