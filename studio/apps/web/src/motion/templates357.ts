// (v357) Motion lines — the owner asked for "lines behind the person and lines that move with the car" and the studio had none:
// streaks and light lines drawn frame by frame (the same on every device and in every export), each on a see-through canvas so it
// sits between a clip and its cut-out ("behind the person") or follows a tracked clip ("with the car": Inspector → Tracking →
// follow). All sizes are shares of the frame's shorter side; the moving parts are seeded, so a frame is the same every time.
import { Motion as M } from "@nooi/editor-core";
import { T, cl, ease, outK, type MCtx, type Template } from "./kit";

const inK = (m: MCtx, s = 0.5) => ease.easeOut(cl(m.t / s));
const vis = (m: MCtx) => inK(m) * (1 - outK(m));
const rad = (d: number) => (d * Math.PI) / 180;
function glowLine(m: MCtx, x0: number, y0: number, x1: number, y1: number, w: number, c: string, a: number, glow: boolean) {
  const x = m.ctx; const g = x.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(1, c);
  x.globalAlpha = a; x.strokeStyle = g; x.lineWidth = w; x.lineCap = "round";
  if (glow) { x.shadowColor = c; x.shadowBlur = w * 4; }
  x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke(); x.shadowBlur = 0;
}

// radial speed lines rushing out from (or into) a point — behind a person, the comic / anime "action" look
const speed: Template = { id: "ln-speed", en: "Speed lines", ar: "خطوط السرعة", group: "lines", dur: 4,
  fields: [T("color", "color", "Colour", "اللون", "#ffffff"), T("count", "number", "Lines", "الخطوط", 70, { min: 10, max: 200, step: 5 }), T("width", "number", "Thickness", "السماكة", 0.6, { min: 0.1, max: 3, step: 0.1 }),
    T("cx", "number", "Centre across", "المركز أفقياً", 0.5, { min: 0, max: 1, step: 0.01 }), T("cy", "number", "Centre down", "المركز عمودياً", 0.45, { min: 0, max: 1, step: 0.01 }),
    T("hole", "number", "Clear middle", "وسط فارغ", 0.22, { min: 0, max: 0.6, step: 0.01 }), T("inward", "bool", "Rush inward", "نحو الداخل", false), T("glow", "bool", "Glow", "توهج", false)],
  draw(m) {
    const x = m.ctx, u = m.u, n = Math.round(m.p.count as number), cx = (m.p.cx as number) * m.W, cy = (m.p.cy as number) * m.H, R = Math.hypot(m.W, m.H), hole = (m.p.hole as number) * u, k = vis(m);
    for (let i = 0; i < n; i++) {
      const r = (s: string) => M.random("sp" + s + i), ang = r("a") * Math.PI * 2, sp = 0.9 + r("v") * 1.4, life = M.loop(m.t * sp + r("p"), 1);
      const ph = m.p.inward ? 1 - life : life, a0 = hole + ph * (R - hole) * 0.85, len = (0.12 + r("l") * 0.3) * R * (0.4 + ph);
      const a1 = Math.min(R, a0 + len), cs = Math.cos(ang), sn = Math.sin(ang), w = u * 0.004 * (m.p.width as number) * (0.4 + r("w") * 1.6);
      const fade = Math.sin(Math.PI * life) * k; if (fade <= 0.01) continue;
      glowLine(m, cx + cs * a0, cy + sn * a0, cx + cs * a1, cy + sn * a1, w, m.p.color as string, fade, !!m.p.glow);
    }
    x.globalAlpha = 1;
  } };

// light trails streaming behind something moving (a car, a runner): parallel streaks with bright heads, pointing the way it goes.
// Put it on the car and turn on Follow (Inspector → Tracking) — the trails stay with the car.
const trail: Template = { id: "ln-trail", en: "Light trails", ar: "خطوط ضوئية خلف المتحرك", group: "lines", dur: 4,
  fields: [T("color", "color", "Colour", "اللون", "#ffd23f"), T("color2", "color", "Second colour", "اللون الثاني", "#ff3d3d"), T("count", "number", "Lines", "الخطوط", 9, { min: 2, max: 40, step: 1 }),
    T("angle", "number", "Direction (°)", "الاتجاه (°)", 0, { min: -180, max: 180, step: 5 }), T("length", "number", "Length", "الطول", 0.55, { min: 0.1, max: 1.5, step: 0.05 }),
    T("spread", "number", "Spread", "الانتشار", 0.12, { min: 0.02, max: 0.6, step: 0.01 }), T("width", "number", "Thickness", "السماكة", 1, { min: 0.2, max: 4, step: 0.1 }), T("glow", "bool", "Glow", "توهج", true)],
  draw(m) {
    const x = m.ctx, u = m.u, n = Math.round(m.p.count as number), a = rad(m.p.angle as number), dx = Math.cos(a), dy = Math.sin(a), px = -dy, py = dx, k = vis(m);
    const cx = m.W / 2, cy = m.H / 2, L = (m.p.length as number) * u, S = (m.p.spread as number) * u;
    for (let i = 0; i < n; i++) {
      const r = (s: string) => M.random("tr" + s + i), off = (i / Math.max(1, n - 1) - 0.5) * 2 * S + (r("o") - 0.5) * S * 0.25;
      const flow = M.loop(m.t * (1.2 + r("v") * 1.6) + r("p"), 1), len = L * (0.45 + r("l") * 0.55) * (0.7 + 0.3 * Math.sin(m.t * 3 + i));
      const hx = cx + px * off - dx * flow * L * 0.25, hy = cy + py * off - dy * flow * L * 0.25;   // the head runs a little back and forth, the tail stretches behind
      const c = r("c") < 0.5 ? (m.p.color as string) : (m.p.color2 as string), w = u * 0.004 * (m.p.width as number) * (0.6 + r("w") * 1.2);
      glowLine(m, hx - dx * len, hy - dy * len, hx, hy, w, c, k * (0.55 + 0.45 * r("a")), !!m.p.glow);
      if (m.p.glow) { x.globalAlpha = k; x.fillStyle = "#ffffff"; x.shadowColor = c; x.shadowBlur = w * 6; x.beginPath(); x.arc(hx, hy, w * 0.9, 0, 7); x.fill(); x.shadowBlur = 0; }
    }
    x.globalAlpha = 1;
  } };

// soft flowing neon lines (a background behind a cut-out, or over a dark sky)
const flow: Template = { id: "ln-flow", en: "Flowing neon lines", ar: "خطوط نيون منسابة", group: "lines", dur: 6,
  fields: [T("color", "color", "Colour", "اللون", "#00F0FF"), T("color2", "color", "Second colour", "اللون الثاني", "#7B61FF"), T("count", "number", "Lines", "الخطوط", 7, { min: 1, max: 20, step: 1 }),
    T("width", "number", "Thickness", "السماكة", 1, { min: 0.2, max: 4, step: 0.1 }), T("glow", "bool", "Glow", "توهج", true)],
  draw(m) {
    const x = m.ctx, u = m.u, n = Math.round(m.p.count as number), k = vis(m), steps = 48;
    for (let i = 0; i < n; i++) {
      const c = i % 2 ? (m.p.color2 as string) : (m.p.color as string), y0 = m.H * (0.15 + 0.7 * (i + 0.5) / n), amp = u * (0.05 + 0.08 * M.random("fa" + i)), fr = 1.5 + 2 * M.random("ff" + i), ph = M.random("fp" + i) * 6;
      const draw = ease.easeInOut(cl((m.t - i * 0.08) / 1.2));   // each line draws itself across, then flows
      x.globalAlpha = k * 0.85; x.strokeStyle = c; x.lineWidth = u * 0.003 * (m.p.width as number); x.lineCap = "round"; if (m.p.glow) { x.shadowColor = c; x.shadowBlur = u * 0.02; }
      x.beginPath(); for (let s = 0; s <= steps * draw; s++) { const f = s / steps, X = f * m.W, Y = y0 + Math.sin(f * fr * Math.PI * 2 + m.t * 1.3 + ph) * amp + M.noise2("fl" + i, f * 3, m.t * 0.4) * amp * 0.6; s ? x.lineTo(X, Y) : x.moveTo(X, Y); }
      x.stroke(); x.shadowBlur = 0;
    }
    x.globalAlpha = 1;
  } };

// rings of light turning around a point — energy around a person
const orbit: Template = { id: "ln-orbit", en: "Energy rings", ar: "حلقات طاقة", group: "lines", dur: 5,
  fields: [T("color", "color", "Colour", "اللون", "#D9F43B"), T("rings", "number", "Rings", "الحلقات", 3, { min: 1, max: 8, step: 1 }), T("size", "number", "Size", "الحجم", 0.42, { min: 0.1, max: 1.2, step: 0.01 }),
    T("cx", "number", "Centre across", "المركز أفقياً", 0.5, { min: 0, max: 1, step: 0.01 }), T("cy", "number", "Centre down", "المركز عمودياً", 0.5, { min: 0, max: 1, step: 0.01 }), T("glow", "bool", "Glow", "توهج", true)],
  draw(m) {
    const x = m.ctx, u = m.u, n = Math.round(m.p.rings as number), k = vis(m), cx = (m.p.cx as number) * m.W, cy = (m.p.cy as number) * m.H, c = m.p.color as string;
    for (let i = 0; i < n; i++) {
      const R = u * (m.p.size as number) * (0.7 + 0.3 * i / Math.max(1, n - 1)), tilt = 0.32 + 0.12 * i, rot = m.t * (0.9 + 0.35 * i) * (i % 2 ? -1 : 1) + i, arc = Math.PI * (0.9 + 0.5 * Math.sin(m.t + i));
      x.save(); x.translate(cx, cy); x.rotate(-0.25 + 0.18 * i); x.scale(1, tilt); x.globalAlpha = k; x.strokeStyle = c; x.lineWidth = u * 0.005 / tilt; x.lineCap = "round";
      if (m.p.glow) { x.shadowColor = c; x.shadowBlur = u * 0.03; } x.beginPath(); x.arc(0, 0, R, rot, rot + arc); x.stroke(); x.restore();
    }
    x.globalAlpha = 1;
  } };

export const LINES357: Template[] = [speed, trail, flow, orbit];
