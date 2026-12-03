// (v337) nooi Motion "ad films": whole commercials drawn frame by frame, made after the owner's reference ads. This file is the
// film toolkit they share: keyframes with motion-design easing (strong ease in-out, overshoot springs), a camera that pushes, pans
// and turns over a laid-out scene, real motion blur (sub-frames over a 180° shutter, added when things move fast), focus blur on a
// layer, kinetic words (tracking in, blur to sharp, a line that re-centres as words arrive), and small drawn UI parts (pills, cards,
// avatars, icons). Our own code; the same moment always draws the same picture, so the preview, the tile and the export match.

export type Ease = (k: number) => number;
export const C = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
/** strong ease in-out (quint) — the motion designers' "easy ease" with high influence */
export const eio: Ease = (k) => { k = C(k); return k < 0.5 ? 16 * k ** 5 : 1 - (-2 * k + 2) ** 5 / 2; };
export const eio3: Ease = (k) => { k = C(k); return k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2; };
export const eo: Ease = (k) => 1 - (1 - C(k)) ** 4;
export const eo2: Ease = (k) => 1 - (1 - C(k)) ** 2;
export const ei: Ease = (k) => C(k) ** 3;
export const lin: Ease = (k) => C(k);
/** a spring that overshoots a little and settles (k in seconds since it started) */
export const spr = (s: number, f = 11, d = 7) => (s <= 0 ? 0 : 1 - Math.exp(-d * s) * Math.cos(f * s));
/** 0 → 1 between two moments */
export const win = (t: number, a: number, b: number, e: Ease = eio) => e((t - a) / (b - a));
/** a value through keyframes [time, value, easing of the segment that ends there] */
export function kf(t: number, keys: [number, number, Ease?][]): number {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) { const [t0, v0] = keys[i], [t1, v1, e] = keys[i + 1]; if (t <= t1) return lerp(v0, v1, (e || eio)((t - t0) / Math.max(1e-6, t1 - t0))); }
  return keys[keys.length - 1][1];
}
export interface Cam { x: number; y: number; z: number; r: number }
export type CamKeys = [number, number, number, number, number?, Ease?][];   // t, x, y, zoom, turn, easing
export function camAt(keys: CamKeys, t: number): Cam {
  const pick = (j: number) => kf(t, keys.map((k) => [k[0], (k[j] as number) ?? 0, k[5]] as [number, number, Ease?]));
  return { x: pick(1), y: pick(2), z: pick(3), r: pick(4) };
}
/** puts the design frame's world under the camera: the point (cam.x, cam.y) at the centre, zoomed and turned */
export function applyCam(x: CanvasRenderingContext2D, c: Cam, DW: number, DH: number) { x.translate(DW / 2, DH / 2); x.rotate(c.r); x.scale(c.z, c.z); x.translate(-c.x, -c.y); }
/** how far (design px) the picture moves between two camera states — for the motion blur */
export function camShift(a: Cam, b: Cam, DW: number, DH: number) {
  let d = 0; for (const [px, py] of [[0, 0], [DW, 0], [0, DH], [DW, DH], [DW / 2, DH / 2]]) {
    const wa = [(px - DW / 2) / a.z + a.x, (py - DH / 2) / a.z + a.y], sb = [(wa[0] - b.x) * b.z + DW / 2, (wa[1] - b.y) * b.z + DH / 2];
    d = Math.max(d, Math.hypot(sb[0] - px, sb[1] - py) + Math.abs(a.r - b.r) * DW * 0.5); }
  return d;
}

// ---- canvases kept between frames (one set per size)
const POOL = new Map<string, (HTMLCanvasElement | OffscreenCanvas)[]>();
function cv(w: number, h: number, i: number) {
  const k = w + "x" + h; let L = POOL.get(k); if (!L) { L = []; POOL.set(k, L); }
  while (L.length <= i) L.push(typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(w, h) : Object.assign(document.createElement("canvas"), { width: w, height: h }));
  return L[i];
}
let depth = 0;
/** draws `fn` on a layer of its own, then lays it down blurred (focus) and faded; the current transform is kept */
export function layer(x: CanvasRenderingContext2D, blur: number, alpha: number, fn: (x: CanvasRenderingContext2D) => void, op: GlobalCompositeOperation = "source-over") {
  if (alpha <= 0.002) return; const m = x.getTransform();
  if (blur < 0.35 && op === "source-over") { x.save(); x.globalAlpha *= alpha; fn(x); x.restore(); return; }
  const W = x.canvas.width, H = x.canvas.height, c = cv(W, H, 10 + depth++), y = c.getContext("2d") as CanvasRenderingContext2D;
  try { y.setTransform(1, 0, 0, 1, 0, 0); y.clearRect(0, 0, W, H); y.setTransform(m); y.filter = "none"; y.globalAlpha = 1; fn(y);
    x.save(); x.setTransform(1, 0, 0, 1, 0, 0); const s = Math.hypot(m.a, m.b); x.filter = blur >= 0.35 ? `blur(${(blur * s).toFixed(2)}px)` : "none"; x.globalAlpha *= alpha; x.globalCompositeOperation = op; x.drawImage(c as CanvasImageSource, 0, 0); x.restore();
  } finally { depth--; }
}

export interface Film {
  DW: number; DH: number;                       // the design frame (the film is drawn in these units, fitted to cover the clip)
  scene: (x: CanvasRenderingContext2D, t: number, tf: number) => void;   // tf: the frame's own moment (for things that step: typing, counters)
  shift?: (t: number, dt: number) => number;    // how far things move in dt (design px) — sets the motion blur
  cuts?: number[];                              // hard cuts: the motion blur never mixes two shots
  contain?: string;                             // fit inside the clip on this colour (a wide film in a tall frame, with bands)
}
/** draws the film at `t` into a W×H canvas: fitted to cover, with motion blur where the picture moves fast */
export function play(x: CanvasRenderingContext2D, W: number, H: number, t: number, fps: number, f: Film, blur = true) {
  const s = f.contain ? Math.min(W / f.DW, H / f.DH) : Math.max(W / f.DW, H / f.DH), ox = (W - f.DW * s) / 2, oy = (H - f.DH * s) / 2, shutter = 0.5 / fps;
  if (f.contain) { x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = f.contain; x.fillRect(0, 0, W, H); x.restore(); }
  const d = blur && f.shift ? f.shift(t, shutter) * s : 0, n = d > 2.2 ? Math.min(16, Math.max(6, Math.ceil(d / 1.6) + 1)) : 1;
  const one = (y: CanvasRenderingContext2D, tt: number) => { y.save(); y.translate(ox, oy); y.scale(s, s); f.scene(y, tt, t); y.restore(); };
  if (n <= 1) { x.save(); x.beginPath(); if (f.contain) x.rect(ox, oy, f.DW * s, f.DH * s); else x.rect(0, 0, W, H); x.clip(); one(x, t); x.restore(); return; }
  const acc = cv(W, H, 0), a = acc.getContext("2d") as CanvasRenderingContext2D, tmp = cv(W, H, 1), b = tmp.getContext("2d") as CanvasRenderingContext2D;
  a.setTransform(1, 0, 0, 1, 0, 0); a.globalCompositeOperation = "source-over"; a.globalAlpha = 1; a.clearRect(0, 0, W, H);
  let lo = -1e9, hi = 1e9; for (const c of f.cuts || []) { if (c <= t) lo = Math.max(lo, c); else hi = Math.min(hi, c - 1e-4); }
  for (let i = 0; i < n; i++) { const tt = C(t + (i / (n - 1) - 0.5) * shutter, lo, hi); b.setTransform(1, 0, 0, 1, 0, 0); b.clearRect(0, 0, W, H); one(b, tt);
    a.globalCompositeOperation = "source-over"; a.globalAlpha = 1 / (i + 1); a.drawImage(tmp as CanvasImageSource, 0, 0); }   // a running average ("lighter" with alpha saturates in Chromium)
  x.save(); x.setTransform(1, 0, 0, 1, 0, 0); if (f.contain) { x.beginPath(); x.rect(ox, oy, f.DW * s, f.DH * s); x.clip(); } x.drawImage(acc as CanvasImageSource, 0, 0); x.restore();
}

// ---- text
export const SANS = '"Inter","IBM Plex Sans Arabic","Cairo",system-ui,sans-serif';
export function fnt(x: CanvasRenderingContext2D, px: number, w = 600, fam = SANS) { x.font = `${w} ${px}px ${fam}`; }
export function tx(x: CanvasRenderingContext2D, s: string, X: number, Y: number, px: number, o: { w?: number; c?: string; al?: CanvasTextAlign; ls?: number; fam?: string; base?: CanvasTextBaseline } = {}) {
  fnt(x, px, o.w ?? 600, o.fam); x.fillStyle = o.c ?? "#fff"; x.textAlign = o.al ?? "left"; x.textBaseline = o.base ?? "middle";
  const xx = x as CanvasRenderingContext2D & { letterSpacing?: string }; if ("letterSpacing" in xx) xx.letterSpacing = (o.ls ?? 0) + "px";
  x.fillText(s, X, Y); const w = x.measureText(s).width; if ("letterSpacing" in xx) xx.letterSpacing = "0px"; return w;
}
export function tw(x: CanvasRenderingContext2D, s: string, px: number, w = 600, ls = 0, fam = SANS) {
  fnt(x, px, w, fam); const xx = x as CanvasRenderingContext2D & { letterSpacing?: string }; if ("letterSpacing" in xx) xx.letterSpacing = ls + "px";
  const r = x.measureText(s).width; if ("letterSpacing" in xx) xx.letterSpacing = "0px"; return r;
}
/** one kinetic word: fades in, letters close from wide tracking, blur → sharp, rises a touch */
export interface Word { s: string; t0: number; c?: string; draw?: (x: CanvasRenderingContext2D, X: number, Y: number, k: number) => void; w?: number }
export function kinetic(x: CanvasRenderingContext2D, words: Word[], t: number, CX: number, CY: number, px: number, o: { w?: number; gap?: number; dur?: number; spread?: number; out?: [number, number] } = {}) {
  const dur = o.dur ?? 0.45, gap = o.gap ?? px * 0.28, spread = o.spread ?? 0.42, wt = o.w ?? 600;
  const ks = words.map((wd) => C((t - wd.t0) / dur)), ws = words.map((wd, i) => (wd.w ?? tw(x, wd.s, px, wt)) + (i ? gap : 0));
  const total = ws.reduce((a, w, i) => a + w * eo(ks[i] * 1.3), 0); let X = CX - total / 2;
  const outK = o.out ? win(t, o.out[0], o.out[1], ei) : 0;
  words.forEach((wd, i) => { const k = ks[i]; if (k <= 0) return; const w = ws[i] - (i ? gap : 0), e = eo(k), ls = px * spread * (1 - e);
    const x0 = X + (i ? gap * eo(k * 1.3) : 0);
    layer(x, (1 - e) * px * 0.22 + outK * px * 0.35, C(k * 2.4) * (1 - outK), (y) => {
      if (wd.draw) wd.draw(y, x0, CY + (1 - e) * px * 0.15, e); else tx(y, wd.s, x0 + 0, CY + (1 - e) * px * 0.15, px, { w: wt, c: wd.c ?? (e < 0.98 ? `rgb(${Math.round(lerp(190, 255, e))},${Math.round(lerp(236, 255, e))},${Math.round(lerp(196, 255, e))})` : "#fff"), ls });
    });
    X += ws[i] * eo(k * 1.3); });
}

// ---- drawn UI parts
export function rr(x: CanvasRenderingContext2D, X: number, Y: number, w: number, h: number, r: number) { x.beginPath(); x.roundRect(X, Y, Math.max(0, w), Math.max(0, h), Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2))); }
export function shadow(x: CanvasRenderingContext2D, blur: number, oy: number, c = "rgba(0,0,0,.45)") { x.shadowColor = c; x.shadowBlur = blur; x.shadowOffsetY = oy; x.shadowOffsetX = 0; }
export const noShadow = (x: CanvasRenderingContext2D) => { x.shadowColor = "transparent"; x.shadowBlur = 0; x.shadowOffsetY = 0; };
export function hexA(hex: string, a: number) { const h = hex.replace("#", ""), n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h.slice(0, 6), 16) || 0; return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; }
/** a person drawn as an avatar (background colour, shoulders, head, hair) — our own simple portraits */
const FACES: [string, string, string, string, number][] = [   // background, shirt, skin, hair, hair style
  ["#2d6cdf", "#16203a", "#c8946b", "#1b1410", 0], ["#e86f2c", "#2b1a12", "#8a5a3c", "#120c09", 1], ["#efefef", "#1d1d1d", "#f0c9a8", "#2a211c", 2], ["#7f5af0", "#25183f", "#e2b18d", "#6b3b1c", 3],
  ["#14b88a", "#0e2a22", "#b9805a", "#0d0a08", 0], ["#f2b705", "#3a2c05", "#f3d2b3", "#a8642b", 3], ["#e0456b", "#2c0f18", "#9c6646", "#1a100c", 1], ["#5c6b7a", "#121820", "#d9a988", "#3b2a20", 2]];
export function face(x: CanvasRenderingContext2D, cx: number, cy: number, r: number, i: number, ring?: string, dot?: string) {
  const [bg, shirt, skin, hair, hs] = FACES[((i % FACES.length) + FACES.length) % FACES.length];
  x.save(); x.beginPath(); x.arc(cx, cy, r, 0, 7); x.clip(); x.fillStyle = bg; x.fillRect(cx - r, cy - r, r * 2, r * 2);
  const g = x.createRadialGradient(cx - r * 0.4, cy - r * 0.5, 0, cx, cy, r * 1.2); g.addColorStop(0, "rgba(255,255,255,.28)"); g.addColorStop(1, "rgba(0,0,0,.18)"); x.fillStyle = g; x.fillRect(cx - r, cy - r, r * 2, r * 2);
  x.fillStyle = shirt; x.beginPath(); x.ellipse(cx, cy + r * 1.05, r * 0.82, r * 0.62, 0, 0, 7); x.fill();
  x.fillStyle = skin; x.fillRect(cx - r * 0.14, cy + r * 0.12, r * 0.28, r * 0.3); x.beginPath(); x.ellipse(cx, cy - r * 0.08, r * 0.34, r * 0.4, 0, 0, 7); x.fill();
  x.fillStyle = hair; x.beginPath();
  if (hs === 0) { x.ellipse(cx, cy - r * 0.32, r * 0.37, r * 0.2, 0, Math.PI, 0); x.fill(); }
  else if (hs === 1) { x.arc(cx, cy - r * 0.18, r * 0.4, Math.PI * 1.02, Math.PI * 1.98); x.fill(); x.beginPath(); x.arc(cx, cy - r * 0.42, r * 0.22, 0, 7); x.fill(); }
  else if (hs === 2) { x.ellipse(cx, cy - r * 0.28, r * 0.38, r * 0.24, 0, Math.PI * 0.95, Math.PI * 2.05); x.fill(); }
  else { x.ellipse(cx, cy - r * 0.2, r * 0.42, r * 0.34, 0, Math.PI, 0); x.fill(); x.fillRect(cx - r * 0.42, cy - r * 0.2, r * 0.14, r * 0.55); x.fillRect(cx + r * 0.28, cy - r * 0.2, r * 0.14, r * 0.55); }
  x.restore();
  if (ring) { x.strokeStyle = ring; x.lineWidth = r * 0.12; x.beginPath(); x.arc(cx, cy, r * 1.04, 0, 7); x.stroke(); }
  if (dot) { x.fillStyle = "#0b0d0b"; x.beginPath(); x.arc(cx + r * 0.72, cy + r * 0.72, r * 0.3, 0, 7); x.fill(); x.fillStyle = dot; x.beginPath(); x.arc(cx + r * 0.72, cy + r * 0.72, r * 0.2, 0, 7); x.fill(); }
}
/** a small picture (a video's thumbnail) drawn as a scene: sky, sun, hills — in a given palette */
const THUMBS: [string, string, string, string][] = [["#ff9a5a", "#ffd27a", "#3b1d4a", "#7a2f2f"], ["#0d1b4c", "#ff3df0", "#2a0f40", "#00e5ff"], ["#8fd3ff", "#fff3b0", "#2f6b3a", "#55a34a"], ["#2b1a12", "#ffcf8a", "#6b3b1c", "#c07a3a"], ["#1e1e2e", "#c1ff72", "#0c0c14", "#3a3a5a"], ["#ffb3c7", "#fff", "#c0567a", "#ff7aa0"]];
export function thumb(x: CanvasRenderingContext2D, X: number, Y: number, w: number, h: number, i: number, r = 4) {
  const [a, b, c, d] = THUMBS[i % THUMBS.length]; x.save(); rr(x, X, Y, w, h, r); x.clip();
  const g = x.createLinearGradient(X, Y, X, Y + h); g.addColorStop(0, a); g.addColorStop(1, b); x.fillStyle = g; x.fillRect(X, Y, w, h);
  x.fillStyle = hexA(b, 0.9); x.beginPath(); x.arc(X + w * 0.68, Y + h * 0.42, Math.min(w, h) * 0.14, 0, 7); x.fill();
  x.fillStyle = c; x.beginPath(); x.moveTo(X, Y + h); x.lineTo(X, Y + h * 0.66); x.lineTo(X + w * 0.35, Y + h * 0.48); x.lineTo(X + w * 0.7, Y + h * 0.7); x.lineTo(X + w, Y + h * 0.56); x.lineTo(X + w, Y + h); x.fill();
  x.fillStyle = d; x.beginPath(); x.moveTo(X, Y + h); x.lineTo(X + w * 0.2, Y + h * 0.8); x.lineTo(X + w * 0.55, Y + h * 0.88); x.lineTo(X + w, Y + h * 0.78); x.lineTo(X + w, Y + h); x.fill(); x.restore();
}
export function chevron(x: CanvasRenderingContext2D, cx: number, cy: number, s: number, up: number, c: string, lw = 2) {
  x.save(); x.strokeStyle = c; x.lineWidth = lw; x.lineCap = "round"; x.lineJoin = "round"; const k = (up * 2 - 1) * -1; x.beginPath(); x.moveTo(cx - s, cy - s * 0.5 * k); x.lineTo(cx, cy + s * 0.5 * k); x.lineTo(cx + s, cy - s * 0.5 * k); x.stroke(); x.restore();
}
export function heart(x: CanvasRenderingContext2D, cx: number, cy: number, s: number, c: string) { x.save(); x.fillStyle = c; x.beginPath(); x.moveTo(cx, cy + s * 0.75); x.bezierCurveTo(cx - s * 1.2, cy - s * 0.1, cx - s * 0.6, cy - s * 0.95, cx, cy - s * 0.35); x.bezierCurveTo(cx + s * 0.6, cy - s * 0.95, cx + s * 1.2, cy - s * 0.1, cx, cy + s * 0.75); x.fill(); x.restore(); }
export function flame(x: CanvasRenderingContext2D, cx: number, cy: number, s: number) { x.save(); const g = x.createLinearGradient(cx, cy + s, cx, cy - s); g.addColorStop(0, "#ff3b1f"); g.addColorStop(1, "#ffc23d"); x.fillStyle = g; x.beginPath(); x.moveTo(cx, cy + s); x.bezierCurveTo(cx - s * 0.9, cy + s, cx - s * 0.8, cy, cx - s * 0.1, cy - s); x.bezierCurveTo(cx + s * 0.1, cy - s * 0.3, cx + s * 0.9, cy + s * 0.1, cx, cy + s); x.fill(); x.restore(); }
export function bookmark(x: CanvasRenderingContext2D, cx: number, cy: number, s: number, c: string) { x.save(); x.fillStyle = c; x.beginPath(); x.moveTo(cx - s * 0.6, cy - s); x.lineTo(cx + s * 0.6, cy - s); x.lineTo(cx + s * 0.6, cy + s); x.lineTo(cx, cy + s * 0.5); x.lineTo(cx - s * 0.6, cy + s); x.closePath(); x.fill(); x.restore(); }
/** the send arrow (a paper-plane triangle pointing up) */
export function sendArrow(x: CanvasRenderingContext2D, cx: number, cy: number, s: number, c: string) { x.save(); x.fillStyle = c; x.beginPath(); x.moveTo(cx, cy - s); x.lineTo(cx + s * 0.78, cy + s * 0.85); x.lineTo(cx, cy + s * 0.45); x.lineTo(cx - s * 0.78, cy + s * 0.85); x.closePath(); x.fill(); x.restore(); }
/** the nooi mark: one lime wave (the owner's logo), drawn on from start to end with `k` */
export const NOOI_P = "M205 1367V861A200.5 200.5 0 0 1 606 861V1138A199 199 0 0 0 1004 1138V1056A197.5 197.5 0 0 1 1399 1056V1114A198.5 198.5 0 0 0 1796 1114V889";
let NP: Path2D | null = null;
export function nooiMark(x: CanvasRenderingContext2D, cx: number, cy: number, w: number, c = "#C1FF72", k = 1) {
  if (!NP) NP = new Path2D(NOOI_P); const s = w / 1760; x.save(); x.translate(cx - (120 + 880) * s, cy - (576 + 424) * s); x.scale(s, s);
  x.strokeStyle = c; x.lineWidth = 153; x.lineCap = "butt"; x.lineJoin = "round"; if (k < 1) { x.setLineDash([3700 * C(k), 4000]); } x.stroke(NP); x.restore();
}
/** a typing cursor that blinks */
export const blink = (t: number) => Math.floor(t * 2.2) % 2 === 0;

/** draws `fn` (laid out flat, w×h at 0,0) tilted back by `ang` radians about its bottom edge, seen in perspective (strip by strip) */
export function tilt(x: CanvasRenderingContext2D, X: number, Y: number, w: number, h: number, ang: number, fn: (y: CanvasRenderingContext2D) => void, D = 1400) {
  const S = 2, c = cv(Math.ceil(w * S), Math.ceil(h * S), 30), y = c.getContext("2d") as CanvasRenderingContext2D; y.setTransform(1, 0, 0, 1, 0, 0); y.clearRect(0, 0, c.width, c.height); y.setTransform(S, 0, 0, S, 0, 0); fn(y);
  const N = 70, cs = Math.cos(ang), sn = Math.sin(ang);
  for (let i = 0; i < N; i++) { const a = i / N, b = (i + 1) / N, ya = (1 - a) * h, yb = (1 - b) * h;   // heights above the bottom edge (row a is near the top)
    const pa = D / (D + ya * sn), pb = D / (D + yb * sn), Ya = Y + h - ya * cs * pa, Yb = Y + h - yb * cs * pb, sc = (pa + pb) / 2, wd = w * sc;
    x.drawImage(c as CanvasImageSource, 0, a * c.height, c.width, c.height / N + 0.5, X + (w - wd) / 2, Ya, wd, Yb - Ya + 0.6); }
}
/** a four-point sparkle; `g` true paints it in nooi's lime gradient */
export function sparkle(x: CanvasRenderingContext2D, cx: number, cy: number, r: number, c: string | true = true) {
  x.save(); x.translate(cx, cy); x.beginPath(); x.moveTo(0, -r); x.quadraticCurveTo(r * 0.12, -r * 0.12, r, 0); x.quadraticCurveTo(r * 0.12, r * 0.12, 0, r); x.quadraticCurveTo(-r * 0.12, r * 0.12, -r, 0); x.quadraticCurveTo(-r * 0.12, -r * 0.12, 0, -r); x.closePath();
  if (c === true) { const g = x.createLinearGradient(-r, -r, r, r); g.addColorStop(0, "#3c9a2c"); g.addColorStop(0.5, "#8fd640"); g.addColorStop(1, "#d2e33c"); x.fillStyle = g; } else x.fillStyle = c; x.fill(); x.restore();
}
