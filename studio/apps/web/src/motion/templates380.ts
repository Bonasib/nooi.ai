// (v380) From the owner's twelve reference videos, drawn here (our own code — no frames or artwork copied): a magnifier that shows a
// detail beside the picture, a laptop drawn under a video, one flat colour, a wall of cut-out poses that multiplies and changes colour,
// and an outfit with its word at every beat over a turning clock dial.
import { Motion as M, applyH, homography, SCREEN380 } from "@nooi/editor-core";
import type { Quad } from "@nooi/editor-core";
import { AR, T, cl, ease, font, labels, outK, rrect, text, type MCtx, type Template } from "./kit";
import { picIm320 } from "./pics";

const HEAVY = '"Archivo Black","Lalezar","Cairo",sans-serif', COLS = ["#c8102e", "#f2b01e", "#e0218a", "#25b7c4", "#1c4fd8", "#1f9d55"];
const ids = (m: MCtx) => (Array.isArray(m.p.pics) ? (m.p.pics as string[]) : []);
/** a picture standing on a line: its height is h, its feet at Y */
function stand(m: MCtx, im: HTMLImageElement | null, X: number, Y: number, h: number, o: { turn?: number; hue?: number; blur?: number; a?: number; maxW?: number } = {}) {
  const x = m.ctx, k = im ? im.naturalWidth / im.naturalHeight : 0.42; let H = h, w = h * k; if (o.maxW && w > o.maxW) { H *= o.maxW / w; w = o.maxW; } const t = o.turn ?? 1; x.save(); x.globalAlpha *= o.a ?? 1; x.translate(X, Y); x.scale(Math.abs(t) < 0.04 ? 0.04 : t, 1);
  const f: string[] = []; if (o.hue) f.push(`hue-rotate(${o.hue}deg)`); if (o.blur && o.blur > 0.4) f.push(`blur(${o.blur}px)`); if (f.length) x.filter = f.join(" ");
  if (im) x.drawImage(im, -w / 2, -H, w, H);
  else { x.fillStyle = "#9aa3ad"; x.beginPath(); x.arc(0, -H * 0.86, H * 0.09, 0, 7); x.fill(); rrect(x, -w * 0.34, -H * 0.75, w * 0.68, H * 0.42, w * 0.2); x.fill(); rrect(x, -w * 0.28, -H * 0.38, w * 0.22, H * 0.38, w * 0.08); x.fill(); rrect(x, w * 0.06, -H * 0.38, w * 0.22, H * 0.38, w * 0.08); x.fill(); }
  x.restore();
}

const loupe: Template = { id: "co-loupe", en: "Magnifier", ar: "عدسة مكبّرة", group: "callouts", dur: 4,
  fields: [T("x1", "number", "Point across", "النقطة أفقياً", 42, { min: 0, max: 100 }), T("y1", "number", "Point down", "النقطة عمودياً", 45, { min: 0, max: 100 }), T("r1", "number", "Small ring", "الحلقة الصغيرة", 6, { min: 1, max: 30, step: 0.5 }),
    T("x2", "number", "Lens across", "العدسة أفقياً", 76, { min: 0, max: 100 }), T("y2", "number", "Lens down", "العدسة عمودياً", 45, { min: 0, max: 100 }), T("r2", "number", "Lens size", "حجم العدسة", 15, { min: 4, max: 45, step: 0.5 }), T("color", "color", "Colour", "اللون", "#D9F43B")],
  draw(m) { const x = m.ctx, W = m.W, k = ease.easeOut(cl(m.t / 0.35)) * (1 - outK(m, 0.25)), P = (n: string, d: number) => +(m.p[n] ?? d) / 100, X1 = P("x1", 42) * W, Y1 = P("y1", 45) * m.H, X2 = P("x2", 76) * W, Y2 = P("y2", 45) * m.H, r1 = P("r1", 6) * W, r2 = P("r2", 15) * W, a = Math.atan2(Y2 - Y1, X2 - X1);
    x.save(); x.globalAlpha = k; x.strokeStyle = String(m.p.color || "#D9F43B"); x.lineWidth = Math.max(1.5, m.u * 0.0045); x.beginPath(); x.arc(X1, Y1, r1, 0, 7); x.stroke();
    const xa = X1 + Math.cos(a) * r1, ya = Y1 + Math.sin(a) * r1, xb = X2 - Math.cos(a) * r2, yb = Y2 - Math.sin(a) * r2; if (Math.hypot(X2 - X1, Y2 - Y1) > r1 + r2) { x.beginPath(); x.moveTo(xa, ya); x.lineTo(xa + (xb - xa) * k, ya + (yb - ya) * k); x.stroke(); }
    x.lineWidth *= 1.6; x.beginPath(); x.arc(X2, Y2, r2 * (0.9 + 0.1 * k), 0, 7); x.stroke(); x.restore(); } };

const solid: Template = { id: "bg-solid", en: "One colour", ar: "لون واحد", group: "backgrounds", dur: 10, fields: [T("color", "color", "Colour", "اللون", "#3a0206"), T("edge", "number", "Darker edges", "حواف أغمق", 0.25, { min: 0, max: 1, step: 0.05 })],
  draw(m) { const x = m.ctx; x.fillStyle = String(m.p.color || "#3a0206"); x.fillRect(0, 0, m.W, m.H); const g = x.createRadialGradient(m.W / 2, m.H / 2, m.u * 0.2, m.W / 2, m.H / 2, Math.hypot(m.W, m.H) * 0.6); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, `rgba(0,0,0,${cl(+m.p.edge || 0)})`); x.fillStyle = g; x.fillRect(0, 0, m.W, m.H); } };

// the deck of keys lies on the plane that meets the screen's lower edge; every key is a small quad on it
const laptop: Template = { id: "dv-laptop", en: "Laptop under the video", ar: "لابتوب تحت الفيديو", group: "backgrounds", dur: 8, fields: [T("glow", "number", "Light from the screen", "ضوء الشاشة", 0.6, { min: 0, max: 1, step: 0.05 }), T("tint", "color", "Its colour", "لونه", "#8fb4ff")],
  draw(m) { const x = m.ctx, W = m.W, H = m.H, q = SCREEN380(H > W).map(([a, b]) => [a * W, b * H]) as unknown as Quad, P = (Q: Quad, u: number, v: number) => applyH(homography([[0, 0], [1, 0], [1, 1], [0, 1]] as Quad, Q), u, v), path = (pts: number[][]) => { x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.closePath(); };
    x.fillStyle = "#050506"; x.fillRect(0, 0, W, H); const bz = m.u * 0.022, c = [(q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2], big = q.map(([a, b]) => [a + Math.sign(a - c[0]) * bz, b + Math.sign(b - c[1]) * bz]);
    const [, , br, bl] = big, dx = br[0] - bl[0], dy = br[1] - bl[1], dp = Math.hypot(dx, dy) * 0.62, deck = [bl, br, [br[0] + dx * 0.16 + dp * 0.12, br[1] + dp + dy * 0.2], [bl[0] + dx * 0.13 + dp * 0.12, bl[1] + dp * 1.12]] as unknown as Quad;
    const g = x.createLinearGradient(0, bl[1], 0, deck[3][1]); g.addColorStop(0, "#1c1d21"); g.addColorStop(1, "#0a0a0c"); x.fillStyle = g; path(deck as unknown as number[][]); x.fill();
    const lit = cl(+(m.p.glow ?? 0.6)); x.save(); path(deck as unknown as number[][]); x.clip(); const gl = x.createLinearGradient(0, bl[1], 0, bl[1] + dp * 0.9); gl.addColorStop(0, String(m.p.tint || "#8fb4ff")); gl.addColorStop(1, "rgba(0,0,0,0)"); x.globalAlpha = 0.16 * lit; x.fillStyle = gl; x.fillRect(0, 0, W, H); x.restore();
    const rows = [14, 14, 13, 12, 12]; rows.forEach((n, r) => { for (let i = 0; i < n; i++) { const u0 = 0.05 + (0.9 * i) / n, u1 = u0 + (0.9 / n) * 0.86, v0 = 0.07 + r * 0.105, v1 = v0 + 0.088; const L = 34 - r * 4; x.fillStyle = `rgb(${L},${L + 1},${L + 5})`; path([P(deck, u0, v0), P(deck, u1, v0), P(deck, u1, v1), P(deck, u0, v1)] as number[][]); x.fill(); } });
    x.fillStyle = "#17181c"; path([P(deck, 0.32, 0.66), P(deck, 0.7, 0.66), P(deck, 0.7, 0.96), P(deck, 0.32, 0.96)] as number[][]); x.fill();
    x.fillStyle = "#0c0c0f"; x.strokeStyle = "#2a2b30"; x.lineWidth = Math.max(1, m.u * 0.002); path(big); x.fill(); x.stroke(); } };

const wall: Template = { id: "fs-wall", en: "Wall of poses", ar: "جدار الوضعيات", group: "collage", dur: 8,
  fields: [T("pics", "pics", "Cut-out poses", "وضعيات مفرّغة", [], { max: 16 }), T("bg", "color", "Background", "الخلفية", "#ffffff"), T("pace", "number", "Seconds per step", "ثوانٍ لكل نقلة", 0.5, { min: 0.2, max: 2, step: 0.05 }), T("hues", "bool", "Clothes change colour", "تتغير ألوان الملابس", true)],
  draw(m) { const x = m.ctx, W = m.W, H = m.H, L = ids(m), ims = L.map((i) => picIm320(i)), n = Math.max(1, L.length); x.fillStyle = String(m.p.bg || "#fff"); x.fillRect(0, 0, W, H);
    const pace = Math.max(0.2, +m.p.pace || 0.5), G = [1, 2, 4, 6, 4, 2, 1, 3], step = Math.floor(m.t / pace), lt = m.t - step * pace, k = ease.easeOut(cl(lt / (pace * 0.55))), g = G[step % G.length], prev = G[(step + G.length - 1) % G.length];
    // each step changes how many stand in the frame: the camera pulls back (more) or rushes in (fewer), blurred while it moves
    const z = step ? M.interpolate(k, [0, 1], [cl(g / prev, 0.45, 2.2), 1]) : 1, bl = step ? (1 - k) * m.u * 0.02 : 0, cols = W < H ? g : Math.max(1, Math.round(g * 1.8)), cw = W / cols, rowsN = Math.max(1, Math.round(H / (cw * (g === 1 ? H / W : 1.7)))), ch = H / rowsN;
    x.save(); x.translate(W / 2, H / 2); x.scale(z, z); x.translate(-W / 2, -H / 2);
    for (let r = -1; r <= rowsN; r++) for (let c = -1; c <= cols; c++) { const i = r * 7 + c * 3 + step * 5 + 70, im = ims.length ? ims[i % n] : null, pop = 1 + Math.sin(Math.PI * cl((lt - (Math.abs(c) + Math.abs(r)) * 0.025) / 0.18)) * 0.06, hue = m.p.hues !== false && step % 4 >= 2 && g <= 3 ? ((i * 67) % 6) * 60 : 0;
      stand(m, im, (c + 0.5) * cw, (r + 1) * ch - ch * 0.04, ch * (g === 1 ? 0.9 : 0.92) * pop, { hue, blur: bl, turn: (i * 13) % 5 === 0 ? -1 : 1, maxW: cw * 1.25 }); }
    x.restore(); } };

function dial(m: MCtx, rot: number, blur: number, color: string) { const x = m.ctx, R = m.W < m.H ? m.W * 0.38 : m.H * 0.4, X = m.W / 2, Y = m.H * 1.0; x.save(); x.translate(X, Y); if (blur > 0.4) x.filter = `blur(${blur}px)`; x.rotate(rot); x.fillStyle = color; x.strokeStyle = color;
  for (let i = 0; i < 60; i++) { const a = (i / 60) * Math.PI * 2; x.save(); x.rotate(a); if (i % 5) { x.beginPath(); x.arc(0, -R, R * 0.013, 0, 7); x.fill(); } else { x.beginPath(); x.moveTo(-R * 0.018, -R * 0.94); x.lineTo(R * 0.018, -R * 0.94); x.lineTo(0, -R * 1.08); x.closePath(); x.fill(); font(x, R * 0.12, 700); x.textAlign = "center"; x.textBaseline = "middle"; x.save(); x.translate(0, -R * 0.82); x.fillText(String(i / 5 || 12), 0, 0); x.restore(); } x.restore(); }
  x.restore(); x.save(); x.translate(X, Y); x.strokeStyle = color; x.fillStyle = color; x.lineCap = "round"; x.lineWidth = R * 0.018; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -R * 0.62); x.stroke(); x.rotate(rot * 0.35 + 0.6); x.lineWidth = R * 0.028; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -R * 0.42); x.stroke(); x.restore(); }

const outfit: Template = { id: "fs-outfit", en: "Outfit every beat", ar: "إطلالة مع كل نبضة", group: "collage", dur: 8,
  fields: [T("pics", "pics", "Cut-out people", "أشخاص مفرّغون", [], { max: 12 }), T("words", "list", "A word for each", "كلمة لكل إطلالة", ["TODAY, GOLD HOUR, PINK, REPLAY, NIGHT", "اليوم، ذهبي، وردي، من جديد، سهرة"]), T("pace", "number", "Seconds each", "ثوانٍ لكل واحدة", 1.6, { min: 0.5, max: 5, step: 0.1 }), T("dial", "bool", "Clock dial", "قرص الساعة", true), T("bg", "color", "Background", "الخلفية", "#ffffff")],
  draw(m) { const x = m.ctx, W = m.W, H = m.H, L = ids(m), pace = Math.max(0.5, +m.p.pace || 1.6), wds = labels(m.p.words), n = Math.max(1, L.length || wds.length), step = Math.floor(m.t / pace), lt = m.t - step * pace, i = step % n; x.fillStyle = String(m.p.bg || "#fff"); x.fillRect(0, 0, W, H);
    const spin = 0.32, near = cl((lt - (pace - spin / 2)) / (spin / 2)), into = step ? cl(1 - lt / (spin / 2)) : 0, tn = Math.max(near, into), turn = Math.cos((tn * Math.PI) / 2), blur = tn * m.u * 0.012, col = COLS[i % COLS.length], w = wds[i % Math.max(1, wds.length)] || "", feet = m.p.dial !== false ? H * (W < H ? 0.8 : 0.93) : H * 0.95, hh = H * (W < H ? 0.62 : 0.84);
    // the word stands behind the person, as wide as the frame allows
    if (w) { const s = AR.test(w) ? [w] : w.split(/\s+/), k = ease.easeOut(cl(lt / 0.3)); let px = H * 0.2; for (const q of s) { font(x, px, 900, HEAVY); const ww = x.measureText(q).width; if (ww > W * 0.94) px *= (W * 0.94) / ww; else if (AR.test(q) && s.length === 1) px = Math.min((px * W * 0.8) / ww, H * 0.44); } x.save(); x.globalAlpha = (1 - tn) * k; s.forEach((q, j) => text(m, q, W / 2, feet - hh * 0.98 + px * (0.55 + j * 0.92) + (1 - k) * px * 0.3, { px, weight: 900, color: col, align: "center", fam: HEAVY })); x.restore(); }
    const g = x.createRadialGradient(W / 2, feet, 0, W / 2, feet, W * 0.3); g.addColorStop(0, "rgba(0,0,0,.28)"); g.addColorStop(1, "rgba(0,0,0,0)"); x.save(); x.translate(0, feet * 0.86); x.scale(1, 0.14); x.fillStyle = g; x.beginPath(); x.arc(W / 2, feet, W * 0.3, 0, 7); x.fill(); x.restore();
    stand(m, L.length ? picIm320(L[i]) : null, W / 2, feet, hh * (1 + 0.015 * Math.sin(lt * 2)), { turn: turn * (step % 2 && tn > 0.99 ? -1 : 1), blur, maxW: W * 0.92 });
    if (m.p.dial !== false) { const a = (step - 0.5 * into + 0.5 * near) * 1.1; dial(m, -a, blur * 0.9, "#111"); } } };
/** the fonts these graphics draw with: loaded before they are drawn (preview) and before an export */
export const MFONTS380: Record<string, string[]> = { "fs-outfit": ["Archivo Black", "Lalezar"], "mk-slide": ["Caveat", "Aref Ruqaa"] };
export const REF380: Template[] = [loupe, solid, laptop, wall, outfit];
