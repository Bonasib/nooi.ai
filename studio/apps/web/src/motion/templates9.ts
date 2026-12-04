// nooi Motion templates, ninth set (v320): "Product promo" — the moves of the SaaS / app launch videos the owner sent as
// references (an AI prompt that types itself and a cursor that sends it, "Building…" steps that tick, a button the cursor clicks
// that changes, a rolling word list, chapter tabs along the bottom, a success toast, UI cards floating in 3D, a laptop with your
// picture, raw vs edited, a gradient blob mascot with feelings, a live dashboard, words with a picture between them, a numbered
// listicle with a running clock, a glowing orb with tags around it). All drawn here (our own code); each plays on its own soft
// background or over the video, in English or Arabic.
import { AR, BG, FAM, T, cl, ease, measure, rrect, sp, text, type MCtx, type Template } from "./kit";
import { picIm320 } from "./pics";

const items = (s: unknown) => String(s || "").split("|").map((x) => x.trim()).filter(Boolean);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const smooth = (k: number) => ease.easeInOut(cl(k));
const hexA = (hex: string, a: number) => { const h = String(hex || "#ffffff").replace("#", ""); const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h.slice(0, 6), 16) || 0; return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };
const dark = (m: MCtx) => m.p.theme === "dark";
const BGF = () => T("theme", "select", "Background", "الخلفية", "light", { options: [["light", "Soft light", "فاتحة ناعمة"], ["dark", "Dark glow", "داكنة متوهجة"], ["none", "Over the video", "فوق الفيديو"]] });
/** a soft background: two or three big colour glows drifting slowly (light or dark), or nothing over the video */
function glow(m: MCtx) {
  if (m.p.theme === "none") return; const x = m.ctx, W = m.W, H = m.H, t = m.t, a = String(m.p.accent || "#c1ff72"), d = dark(m);
  x.fillStyle = d ? "#07090b" : "#f3f2ef"; x.fillRect(0, 0, W, H);
  const blobs: [number, number, number, string][] = [[0.22 + 0.06 * Math.sin(t * 0.5), 0.3 + 0.05 * Math.cos(t * 0.4), 0.75, a], [0.82 + 0.05 * Math.cos(t * 0.45), 0.78 + 0.05 * Math.sin(t * 0.35), 0.65, d ? "#1b3cff" : "#ff8fb1"], [0.6, 0.15 + 0.04 * Math.sin(t * 0.3), 0.45, d ? "#5b2bff" : "#9fd4ff"]];
  for (const [bx, by, r, c] of blobs) { const R = Math.max(W, H) * r, g = x.createRadialGradient(bx * W, by * H, 0, bx * W, by * H, R); g.addColorStop(0, hexA(c, d ? 0.35 : 0.42)); g.addColorStop(1, hexA(c, 0)); x.fillStyle = g; x.fillRect(0, 0, W, H); }
}
const ink = (m: MCtx) => (dark(m) || m.p.theme === "none" ? "#f5f5f2" : "#111214");
const sub = (m: MCtx) => (dark(m) || m.p.theme === "none" ? "rgba(245,245,242,.55)" : "rgba(17,18,20,.45)");
const panel = (m: MCtx) => (dark(m) || m.p.theme === "none" ? "rgba(22,24,28,.92)" : "rgba(255,255,255,.96)");
/** a card with a soft shadow */
function card(m: MCtx, X: number, Y: number, w: number, h: number, r: number, fill = panel(m), lift = 1) {
  const x = m.ctx; x.save(); x.shadowColor = dark(m) || m.p.theme === "none" ? "rgba(0,0,0,.55)" : "rgba(30,30,60,.18)"; x.shadowBlur = m.u * 0.05 * lift; x.shadowOffsetY = m.u * 0.018 * lift;
  rrect(x, X, Y, w, h, r); x.fillStyle = fill; x.fill(); x.restore();
}
/** the mouse pointer (a white arrow with a dark edge); `press` 0..1 squeezes it */
function pointer(m: MCtx, X: number, Y: number, press = 0) {
  const x = m.ctx, s = m.u * 0.055 * (1 - press * 0.18); x.save(); x.translate(X, Y); x.scale(s / 24, s / 24);
  x.shadowColor = "rgba(0,0,0,.35)"; x.shadowBlur = 6; x.shadowOffsetY = 3;
  x.beginPath(); x.moveTo(0, 0); x.lineTo(0, 22); x.lineTo(6, 16.5); x.lineTo(10.5, 26); x.lineTo(14.5, 24.2); x.lineTo(10.2, 15); x.lineTo(17.5, 15); x.closePath();
  x.fillStyle = "#fff"; x.fill(); x.shadowColor = "transparent"; x.lineWidth = 1.6; x.strokeStyle = "#111"; x.lineJoin = "round"; x.stroke(); x.restore();
}
/** a ring that spreads from a click */
function ripple(m: MCtx, X: number, Y: number, k: number, c: string) { if (k <= 0 || k >= 1) return; const x = m.ctx; x.save(); x.globalAlpha = 1 - k; x.strokeStyle = c; x.lineWidth = m.u * 0.006; x.beginPath(); x.arc(X, Y, m.u * (0.02 + 0.09 * ease.easeOut(k)), 0, 7); x.stroke(); x.restore(); }
/** a path through points, eased */
const glide = (k: number, a: [number, number], b: [number, number], bend = 0.18): [number, number] => { const e = ease.easeInOut(cl(k)), cx = (a[0] + b[0]) / 2 + (b[1] - a[1]) * bend, cy = (a[1] + b[1]) / 2 - (b[0] - a[0]) * bend;
  return [(1 - e) ** 2 * a[0] + 2 * (1 - e) * e * cx + e * e * b[0], (1 - e) ** 2 * a[1] + 2 * (1 - e) * e * cy + e * e * b[1]]; };
const tick = (m: MCtx, X: number, Y: number, s: number, k: number, c: string) => { const x = m.ctx; x.save(); x.strokeStyle = c; x.lineWidth = s * 0.18; x.lineCap = "round"; x.lineJoin = "round"; const P: [number, number][] = [[X - s * 0.45, Y], [X - s * 0.1, Y + s * 0.35], [X + s * 0.5, Y - s * 0.35]];
  const L1 = Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1]), L2 = Math.hypot(P[2][0] - P[1][0], P[2][1] - P[1][1]), d = (L1 + L2) * cl(k); x.beginPath(); x.moveTo(P[0][0], P[0][1]);
  if (d <= L1) x.lineTo(mix(P[0][0], P[1][0], d / L1), mix(P[0][1], P[1][1], d / L1)); else { x.lineTo(P[1][0], P[1][1]); x.lineTo(mix(P[1][0], P[2][0], (d - L1) / L2), mix(P[1][1], P[2][1], (d - L1) / L2)); } x.stroke(); x.restore(); };
const spinner = (m: MCtx, X: number, Y: number, r: number, c: string) => { const x = m.ctx; x.save(); x.strokeStyle = c; x.lineWidth = r * 0.28; x.lineCap = "round"; x.beginPath(); x.arc(X, Y, r, m.t * 7, m.t * 7 + 4.2); x.stroke(); x.restore(); };
/** a picture slot: your picture covered into the box, or a soft placeholder */
function pic(m: MCtx, id: unknown, X: number, Y: number, w: number, h: number, r: number, i = 0) {
  const x = m.ctx, im = picIm320(id); x.save(); rrect(x, X, Y, w, h, r); x.clip();
  if (im) { const k = Math.max(w / im.naturalWidth, h / im.naturalHeight), iw = im.naturalWidth * k, ih = im.naturalHeight * k; x.drawImage(im, X + (w - iw) / 2, Y + (h - ih) / 2, iw, ih); }
  else { const g = x.createLinearGradient(X, Y, X + w, Y + h), hs = [[200, 150], [20, 330], [140, 260], [40, 190], [280, 10], [100, 220]][i % 6]; g.addColorStop(0, `hsl(${hs[0]},70%,72%)`); g.addColorStop(1, `hsl(${hs[1]},70%,58%)`); x.fillStyle = g; x.fillRect(X, Y, w, h);
    x.fillStyle = "rgba(255,255,255,.55)"; x.beginPath(); x.arc(X + w * 0.72, Y + h * 0.32, Math.min(w, h) * 0.12, 0, 7); x.fill(); x.fillStyle = "rgba(0,0,0,.12)"; x.beginPath(); x.moveTo(X, Y + h); x.lineTo(X + w * 0.4, Y + h * 0.55); x.lineTo(X + w * 0.7, Y + h * 0.8); x.lineTo(X + w, Y + h * 0.6); x.lineTo(X + w, Y + h); x.fill(); }
  x.restore();
}
/** fake UI lines inside a card (a title bar, a few text lines, a little chart) */
function uiLines(m: MCtx, X: number, Y: number, w: number, h: number, a: string, seed = 0) {
  const x = m.ctx, l = dark(m) || m.p.theme === "none" ? "rgba(255,255,255,.14)" : "rgba(0,0,0,.08)"; x.fillStyle = a; rrect(x, X + w * 0.07, Y + h * 0.08, w * 0.08, w * 0.08, w * 0.02); x.fill();
  x.fillStyle = l; for (let i = 0; i < 4; i++) { rrect(x, X + w * 0.07, Y + h * (0.28 + i * 0.1), w * (0.86 - ((i + seed) % 3) * 0.18), h * 0.04, h * 0.02); x.fill(); }
  for (let i = 0; i < 7; i++) { const bh = h * (0.08 + 0.14 * Math.abs(Math.sin(i * 1.7 + seed))); rrect(x, X + w * (0.08 + i * 0.12), Y + h * 0.9 - bh, w * 0.07, bh, w * 0.015); x.fillStyle = i === 4 ? a : l; x.fill(); }
}
const life9 = (m: MCtx, a = 0.35, b = 0.35) => Math.min(cl(m.t / a), cl((m.dur - m.t) / b));
const isAr = (...s: unknown[]) => AR.test(s.map(String).join(" "));

export const PROMO: Template[] = [
  { id: "pr-prompt", en: "AI prompt that types itself", ar: "مربع ذكاء اصطناعي يكتب نفسه", group: "promo", dur: 5,
    fields: [T("text", "text", "What is typed", "ما يُكتب", ["Make a dynamic short ad for my product", "اصنع إعلاناً قصيراً حيوياً لمنتجي"]), T("label", "text", "Above the box", "فوق المربع", ["What are we creating?", "ماذا سنصنع اليوم؟"]),
      T("chip", "text", "Picker under the words (engine, agent…)", "قائمة تحت الكلمات (محرك، وكيل…)", ["", ""]), BG({ def: "#c1ff72" }), BGF()],
    draw(m) {
      glow(m); const x = m.ctx, u = m.u, W = m.W, H = m.H, a = String(m.p.accent), s = String(m.p.text || ""), rtl = isAr(s), k0 = sp(m, 0, { damping: 13, stiffness: 140 });
      const bw = Math.min(W * 0.86, u * 1.25), bh = u * 0.32, X = (W - bw) / 2, Y = H * 0.5 - bh / 2, typeEnd = 0.5 + s.length / 22, clickT = typeEnd + 0.9, press = cl(1 - Math.abs(m.t - clickT) / 0.12);
      x.save(); x.globalAlpha = life9(m); x.translate(W / 2, H / 2); const sc = 0.9 + 0.1 * k0 - (m.t > clickT ? 0.03 * ease.easeOut(cl((m.t - clickT) / 0.4)) : 0); x.scale(sc, sc); x.translate(-W / 2, -H / 2);
      if (m.p.label) text(m, String(m.p.label), rtl ? X + bw : X, Y - u * 0.07, { px: u * 0.055, weight: 800, color: ink(m), align: rtl ? "right" : "left", maxW: bw });
      card(m, X, Y, bw, bh, u * 0.04); x.strokeStyle = hexA(a, 0.6 + 0.4 * Math.sin(m.t * 3) ** 2); x.lineWidth = u * 0.004; rrect(x, X, Y, bw, bh, u * 0.04); x.stroke();
      const n = Math.round(cl((m.t - 0.5) / (typeEnd - 0.5)) * [...s].length), typed = [...s].slice(0, n).join(""), px = u * 0.058, tx = rtl ? X + bw - u * 0.05 : X + u * 0.05;
      const r = text(m, typed || (rtl ? "اكتب أي شيء…" : "Type anything…"), tx, Y + bh * 0.38, { px, weight: 600, color: typed ? ink(m) : sub(m), align: rtl ? "right" : "left", maxW: bw - u * 0.1 });
      if (typed && m.t < clickT && Math.floor(m.t * 2.5) % 2 === 0) { x.fillStyle = a; const cx = rtl ? tx - r.w - u * 0.006 : tx + r.w + u * 0.006; x.fillRect(cx, Y + bh * 0.38 - px * 0.6, u * 0.006, px * 1.2); }
      // the send button (bottom corner): an arrow, then a spinner after the click
      const sx = rtl ? X + u * 0.07 : X + bw - u * 0.07, sy = Y + bh - u * 0.07; x.fillStyle = a; x.beginPath(); x.arc(sx, sy, u * 0.04 * (1 - press * 0.15), 0, 7); x.fill();
      if (m.t < clickT) { x.strokeStyle = "#111"; x.lineWidth = u * 0.007; x.lineCap = "round"; x.beginPath(); x.moveTo(sx, sy + u * 0.018); x.lineTo(sx, sy - u * 0.018); x.moveTo(sx - u * 0.014, sy - u * 0.004); x.lineTo(sx, sy - u * 0.018); x.lineTo(sx + u * 0.014, sy - u * 0.004); x.stroke(); }
      else spinner(m, sx, sy, u * 0.016, "#111");
      x.fillStyle = sub(m); x.font = `600 ${u * 0.03}px ${FAM}`; x.textAlign = rtl ? "right" : "left"; x.fillText("+", rtl ? X + bw - u * 0.05 : X + u * 0.05, sy + u * 0.01);
      // (v332) a picker next to the + (the engine or agent the prompt goes to), with its arrow
      if (m.p.chip) { const cx0 = rtl ? X + bw - u * 0.1 : X + u * 0.1, r = text(m, String(m.p.chip) + "  ▾", cx0, sy, { px: u * 0.03, weight: 700, color: sub(m), align: rtl ? "right" : "left", maxW: bw * 0.5 }); void r; }
      ripple(m, sx, sy, (m.t - clickT) / 0.6, a);
      const cp = glide((m.t - typeEnd) / 0.85, [rtl ? W * 0.1 : W * 0.92, H * 0.95], [sx + u * 0.012, sy + u * 0.012]); if (m.t > typeEnd - 0.2) pointer(m, cp[0], cp[1], press);
      x.restore();
    } },
  { id: "pr-building", en: "Building… steps that tick", ar: "خطوات «جارٍ البناء» تُنجز", group: "promo", dur: 5,
    fields: [T("title", "text", "Title", "العنوان", ["Building", "جارٍ البناء"]), T("items", "text", "Steps (| between)", "الخطوات (| بينها)", ["Connecting database | Generating layouts | Writing the code | Compiling styles | Deploying to production", "ربط قاعدة البيانات | توليد التصاميم | كتابة الكود | تجهيز الأنماط | النشر للإنتاج"]), BG({ def: "#ff4d2e" }), BGF()],
    draw(m) {
      glow(m); const x = m.ctx, u = m.u, W = m.W, H = m.H, a = String(m.p.accent), L = items(m.p.items).slice(0, 7), rtl = isAr(m.p.title, m.p.items); x.save(); x.globalAlpha = life9(m);
      const lh = u * 0.115, top = H / 2 - (L.length * lh) / 2 + u * 0.06, bw0 = Math.min(W * 0.84, Math.max(...L.map((q) => measure(m, q, u * 0.058, 600))) + u * 0.1), X0 = rtl ? W / 2 + bw0 / 2 : W / 2 - bw0 / 2, step = (m.dur - 1.2) / Math.max(1, L.length);
      const dots = ".".repeat(1 + (Math.floor(m.t * 3) % 3)); const k0 = sp(m, 0); x.save(); x.translate(0, (1 - k0) * u * 0.05);
      x.fillStyle = a; x.beginPath(); x.arc(rtl ? X0 - u * 0.025 : X0 + u * 0.025, top - lh * 1.1, u * 0.025, 0, 7); x.fill(); x.fillStyle = "#fff"; x.beginPath(); x.arc(rtl ? X0 - u * 0.025 : X0 + u * 0.025, top - lh * 1.1, u * 0.011, 0, 7); x.fill();
      text(m, String(m.p.title || "") + dots, rtl ? X0 - u * 0.07 : X0 + u * 0.07, top - lh * 1.1, { px: u * 0.085, weight: 800, color: ink(m), align: rtl ? "right" : "left", maxW: W * 0.8 }); x.restore();
      L.forEach((s, i) => { const t0 = 0.5 + i * step, k = sp(m, Math.round(t0 * m.fps), { damping: 15, stiffness: 160 }); if (m.t < t0) return; const y = top + i * lh, done = m.t > t0 + step * 0.85 || i < L.length - 1 && m.t > t0 + step;
        x.save(); x.globalAlpha *= k; x.translate((1 - k) * (rtl ? -u : u) * 0.06, 0);
        const ix = rtl ? X0 - u * 0.02 : X0 + u * 0.02; x.strokeStyle = sub(m); x.lineWidth = u * 0.004; rrect(x, ix - u * 0.025, y - u * 0.025, u * 0.05, u * 0.05, u * 0.01); x.stroke();
        if (done) { x.fillStyle = a; rrect(x, ix - u * 0.025, y - u * 0.025, u * 0.05, u * 0.05, u * 0.01); x.fill(); tick(m, ix, y, u * 0.038, (m.t - t0 - step * 0.85) / 0.25, "#fff"); } else spinner(m, ix, y, u * 0.011, a);
        const r = text(m, s, rtl ? X0 - u * 0.07 : X0 + u * 0.07, y, { px: u * 0.058, weight: 600, color: done ? sub(m) : ink(m), align: rtl ? "right" : "left", maxW: bw0 - u * 0.08 });
        if (!done) { const sw = ((m.t * 1.4) % 1) * r.w; x.fillStyle = hexA(a, 0.18); x.fillRect(rtl ? X0 - u * 0.07 - r.w : X0 + u * 0.07, y - u * 0.04, sw, u * 0.08); }
        x.restore(); });
      x.restore();
    } },
  { id: "pr-click", en: "Cursor clicks a button", ar: "مؤشر يضغط زراً", group: "promo", dur: 4,
    fields: [T("label", "text", "Button", "الزر", ["Get started", "ابدأ الآن"]), T("after", "text", "After the click", "بعد الضغط", ["You're in", "تم!"]), BG({ def: "#ff4d2e" }), BGF()],
    draw(m) {
      glow(m); const x = m.ctx, u = m.u, W = m.W, H = m.H, a = String(m.p.accent), b0 = String(m.p.label || ""), b1 = String(m.p.after || b0), rtl = isAr(b0, b1);
      const clickT = 1.5, press = cl(1 - Math.abs(m.t - clickT) / 0.12), done = ease.easeInOut(cl((m.t - clickT) / 0.5)), px = u * 0.07;
      const w0 = measure(m, b0, px, 700), w1 = measure(m, b1, px, 700), bw = mix(w0, w1, done) + u * 0.28, bh = u * 0.17, X = W / 2 - bw / 2, Y = H / 2 - bh / 2, k0 = sp(m, 0, { damping: 12, stiffness: 150 });
      x.save(); x.globalAlpha = life9(m); x.translate(W / 2, H / 2); const s = (0.85 + 0.15 * k0) * (1 - press * 0.06); x.scale(s, s); x.translate(-W / 2, -H / 2);
      card(m, X, Y, bw, bh, bh / 2, "#16171a", 1.3); x.save(); rrect(x, X, Y, bw, bh, bh / 2); x.clip(); const g = x.createLinearGradient(X, 0, X + bw, 0); g.addColorStop(0, a); g.addColorStop(1, hexA(a, 0.75)); x.fillStyle = g; x.fillRect(rtl ? X + bw * (1 - done) : X, Y, bw * done, bh); x.restore();
      // the arrow chip, then the words (they slide as they change)
      const cx = rtl ? X + bw - bh / 2 : X + bh / 2; x.fillStyle = "#fff"; rrect(x, cx - bh * 0.32, Y + bh * 0.18, bh * 0.64, bh * 0.64, bh * 0.16); x.fill();
      x.strokeStyle = "#111"; x.lineWidth = u * 0.006; x.lineCap = "round"; const dir = rtl ? -1 : 1; x.beginPath(); x.moveTo(cx - dir * bh * 0.14, Y + bh / 2); x.lineTo(cx + dir * bh * 0.14, Y + bh / 2); x.moveTo(cx + dir * bh * 0.02, Y + bh * 0.36); x.lineTo(cx + dir * bh * 0.14, Y + bh / 2); x.lineTo(cx + dir * bh * 0.02, Y + bh * 0.64); x.stroke();
      const tx = rtl ? X + bw - bh - u * 0.02 : X + bh + u * 0.02; x.save(); rrect(x, X, Y, bw, bh, bh / 2); x.clip();
      const ga = x.globalAlpha; x.globalAlpha = ga * (1 - done); text(m, b0, tx, Y + bh / 2 - done * bh * 0.6, { px, weight: 700, color: "#fff", align: rtl ? "right" : "left" });
      x.globalAlpha = ga * done; text(m, b1, tx, Y + bh / 2 + (1 - done) * bh * 0.6, { px, weight: 700, color: "#111", align: rtl ? "right" : "left" }); x.restore();
      ripple(m, W / 2, H / 2, (m.t - clickT) / 0.6, a);
      const cp = glide((m.t - 0.35) / 1.05, [rtl ? W * 0.12 : W * 0.88, H * 0.92], [W / 2 + u * 0.03, H / 2 + u * 0.01]); if (m.t > 0.3) pointer(m, cp[0], cp[1], press);
      x.restore();
    } },
  { id: "pr-wordlist", en: "Rolling word list", ar: "قائمة كلمات تتدحرج", group: "promo", dur: 5,
    fields: [T("items", "text", "Words (| between)", "الكلمات (| بينها)", ["Researching trends | Analyzing competitors | Checking Google | Reading Slack | Writing the plan | Editing the docs", "يبحث في الترندات | يحلل المنافسين | يفحص جوجل | يقرأ سلاك | يكتب الخطة | يحرر المستندات"]), BG({ def: "#ff5ca8" }), BGF()],
    draw(m) {
      glow(m); const x = m.ctx, u = m.u, W = m.W, H = m.H, a = String(m.p.accent), L = items(m.p.items), n = Math.max(1, L.length), rtl = isAr(m.p.items); if (!L.length) return;
      const per = (m.dur - 0.6) / n, f = m.t / per, i0 = Math.floor(f), frac = ease.easeInOut(cl((f - i0 - 0.6) / 0.4)), pos = i0 + frac, lh = u * 0.1, X = rtl ? W * 0.82 : W * 0.18;
      x.save(); x.globalAlpha = life9(m, 0.3, 0.3);
      for (let j = -4; j <= 4; j++) { const idx = Math.round(pos) + j, s = L[((idx % n) + n) % n], y = H / 2 + (idx - pos) * lh, dist = Math.abs(idx - pos); if (y < -lh || y > H + lh) continue;
        const on = cl(1 - dist), px = u * (0.05 + 0.018 * on); x.save(); x.globalAlpha *= cl(1 - dist * 0.28) * (0.3 + 0.7 * on) + 0.15;
        text(m, s, X, y, { px, weight: on > 0.5 ? 700 : 500, color: on > 0.5 ? ink(m) : sub(m), align: rtl ? "right" : "left", maxW: W * 0.72 }); x.restore(); }
      x.fillStyle = a; x.beginPath(); x.arc(rtl ? X + u * 0.035 : X - u * 0.035, H / 2, u * 0.014 * (1 + 0.15 * Math.sin(m.t * 6)), 0, 7); x.fill();
      x.restore();
    } },
  { id: "pr-tabs", en: "Chapter tabs", ar: "تبويبات الفصول", group: "promo", dur: 8,
    fields: [T("items", "text", "Chapters (| between)", "الفصول (| بينها)", ["Intro | Problem | Use case | Call to action", "مقدمة | المشكلة | الاستخدام | الدعوة للفعل"]), BG({ def: "#9b5cff" }), T("theme", "select", "Background", "الخلفية", "none", { options: [["none", "Over the video", "فوق الفيديو"], ["light", "Soft light", "فاتحة ناعمة"], ["dark", "Dark glow", "داكنة متوهجة"]] })],
    draw(m) {
      glow(m); const x = m.ctx, u = m.u, W = m.W, H = m.H, a = String(m.p.accent), L = items(m.p.items), n = Math.max(1, L.length); if (!L.length) return; const rtl = isAr(m.p.items);
      const pad = W * 0.05, gap = u * 0.018, bw = (W - pad * 2 - gap * (n - 1)) / n, bh = u * 0.075, Y = H - u * 0.2, cur = Math.min(n - 1, Math.floor((m.t / m.dur) * n)), inK = sp(m, 0);
      x.save(); x.globalAlpha = life9(m, 0.3, 0.3); x.translate(0, (1 - inK) * u * 0.1);
      L.forEach((s, i) => { const X = rtl ? W - pad - (i + 1) * bw - i * gap : pad + i * (bw + gap), on = i === cur; card(m, X, Y, bw, bh, u * 0.016, on ? "#111214" : "rgba(255,255,255,.94)", 0.6);
        if (on) { x.save(); rrect(x, X, Y, bw, bh, u * 0.016); x.clip(); const sx = X + ((m.t * 0.9) % 1.4 - 0.2) * bw, g = x.createLinearGradient(sx - bw * 0.2, 0, sx + bw * 0.2, 0); g.addColorStop(0, hexA(a, 0)); g.addColorStop(0.5, hexA(a, 0.75)); g.addColorStop(1, hexA(a, 0)); x.fillStyle = g; x.fillRect(X, Y, bw, bh); x.restore(); }
        text(m, s, X + bw / 2, Y + bh / 2, { px: u * 0.032, weight: 600, color: on ? "#fff" : "#222", align: "center", maxW: bw * 0.86 }); });
      // a ruler of ticks under the tabs that runs with the video
      const ty = Y + bh + u * 0.045, prog = m.t / m.dur; for (let i = 0; i <= 60; i++) { const tx = pad + (i / 60) * (W - pad * 2), on = (rtl ? 1 - i / 60 : i / 60) <= prog; x.fillStyle = on ? a : "rgba(255,255,255,.45)"; x.fillRect(tx, ty - (i % 5 ? u * 0.008 : u * 0.016), Math.max(1, u * 0.0025), i % 5 ? u * 0.016 : u * 0.032); }
      x.restore();
    } },
  { id: "pr-toast", en: "Success toast", ar: "تنبيه نجاح", group: "promo", dur: 3.5,
    fields: [T("text", "text", "Message", "الرسالة", ["Transaction successful", "تمت العملية بنجاح"]), BG({ def: "#3ddc84" }), T("theme", "select", "Background", "الخلفية", "none", { options: [["none", "Over the video", "فوق الفيديو"], ["dark", "Dark glow", "داكنة متوهجة"], ["light", "Soft light", "فاتحة ناعمة"]] })],
    draw(m) {
      glow(m); const x = m.ctx, u = m.u, W = m.W, H = m.H, a = String(m.p.accent), s = String(m.p.text || ""), rtl = isAr(s), k = sp(m, 0, { damping: 11, stiffness: 170 }), out = ease.easeIn(cl((m.t - (m.dur - 0.45)) / 0.45));
      const px = u * 0.055, tw = measure(m, s, px, 700), bw = tw + u * 0.2, bh = u * 0.13, X = W / 2 - bw / 2, Y = H * 0.55 - bh / 2 + (1 - k) * u * 0.25 - out * u * 0.15;
      x.save(); x.globalAlpha = cl(k * 1.4) * (1 - out); card(m, X, Y, bw, bh, bh / 2, hexA(a, 0.95), 1.2);
      const cx = rtl ? X + bw - bh / 2 : X + bh / 2; x.fillStyle = "rgba(255,255,255,.95)"; x.beginPath(); x.arc(cx, Y + bh / 2, bh * 0.3, 0, 7); x.fill(); tick(m, cx, Y + bh / 2, bh * 0.36, (m.t - 0.35) / 0.35, a);
      text(m, s, rtl ? X + bw - bh - u * 0.01 : X + bh + u * 0.01, Y + bh / 2, { px, weight: 700, color: "#0d1f14", align: rtl ? "right" : "left" });
      x.restore();
    } },
  { id: "pr-cards", en: "UI cards floating in 3D", ar: "بطاقات واجهة تطفو ثلاثية الأبعاد", group: "promo", dur: 5,
    fields: [T("pics", "pics", "Pictures (up to 6)", "الصور (حتى 6)", null, { max: 6 }), BG({ def: "#ff6a00" }), BGF()],
    draw(m) {
      glow(m); const x = m.ctx, u = m.u, W = m.W, H = m.H, a = String(m.p.accent), ps = Array.isArray(m.p.pics) ? m.p.pics : [], n = 5;
      x.save(); x.globalAlpha = life9(m); const drift = m.t * 0.06;
      for (let i = n - 1; i >= 0; i--) { const k = sp(m, Math.round(i * 0.14 * m.fps), { damping: 16, stiffness: 110 }), z = i / (n - 1), cw = Math.min(u * 0.55, W * 0.5), ch = cw * 1.3;
        const spread = Math.min(u * 0.2, (W * 0.92 - cw) / (n - 1)), cx = W / 2 + (i - (n - 1) / 2) * spread - cw * 0.08 + (1 - k) * W * 0.6, cy = H / 2 + (i % 2 ? 1 : -1) * u * 0.04 - z * u * 0.02 + Math.sin(m.t * 1.2 + i) * u * 0.01;
        x.save(); x.translate(cx, cy); x.transform(1, -0.12, 0.38 - drift * 0.3, 0.92, 0, 0); x.scale(0.82 + 0.18 * (1 - z), 0.82 + 0.18 * (1 - z)); x.globalAlpha *= k;
        card(m, -cw / 2, -ch / 2, cw, ch, u * 0.03, panel(m), 1.4);
        if (ps[i] || i % 2 === 0) pic(m, ps[i] || null, -cw / 2 + cw * 0.06, -ch / 2 + cw * 0.06, cw * 0.88, ch * 0.5, u * 0.02, i); else uiLines(m, -cw / 2, -ch / 2, cw, ch * 0.6, a, i);
        x.fillStyle = dark(m) ? "rgba(255,255,255,.18)" : "rgba(0,0,0,.08)"; for (let j = 0; j < 3; j++) { rrect(x, -cw / 2 + cw * 0.06, ch * (0.12 + j * 0.09), cw * (0.8 - j * 0.2), ch * 0.04, ch * 0.02); x.fill(); }
        x.fillStyle = a; rrect(x, -cw / 2 + cw * 0.06, ch * 0.4, cw * 0.3, ch * 0.06, ch * 0.03); x.fill(); x.restore(); }
      x.restore();
    } },
  { id: "pr-laptop", en: "Laptop with your picture", ar: "حاسوب يعرض صورتك", group: "promo", dur: 5,
    fields: [T("pics", "pics", "Picture on the screen", "الصورة على الشاشة", null, { max: 1 }), T("text", "text", "Words on the screen", "كلمات على الشاشة", ["All day", "طوال اليوم"]), BG({ def: "#c1ff72" }), BGF()],
    draw(m) {
      glow(m); const x = m.ctx, u = m.u, W = m.W, H = m.H, a = String(m.p.accent), ps = Array.isArray(m.p.pics) ? m.p.pics : [], k = sp(m, 0, { damping: 15, stiffness: 100 }), push = 1 + 0.06 * ease.easeInOut(cl(m.t / m.dur));
      const sw = Math.min(W * 0.78, u * 1.05), sh = sw * 0.6, X = -sw / 2, Y = -sh * 0.58;
      x.save(); x.globalAlpha = life9(m); x.translate(W / 2, H / 2 + (1 - k) * u * 0.3); x.scale(push * (0.85 + 0.15 * k), push * (0.85 + 0.15 * k));
      // the lid and the screen
      card(m, X - u * 0.02, Y - u * 0.02, sw + u * 0.04, sh + u * 0.04, u * 0.03, "#1b1c1f", 1.5); pic(m, ps[0] || null, X, Y, sw, sh, u * 0.012, 2);
      if (!ps[0]) uiLines(m, X, Y, sw, sh, a, 1);
      if (m.p.text) { const on = ease.easeOut(cl((m.t - 0.9) / 0.5)); x.save(); x.globalAlpha *= on; card(m, -sw * 0.22, Y + sh * 0.42, sw * 0.44, sh * 0.16, u * 0.02, "#fff", 0.8); text(m, String(m.p.text), 0, Y + sh * 0.5, { px: u * 0.045, weight: 700, color: "#111", align: "center", maxW: sw * 0.4 }); x.restore(); }
      // the screen's sheen, the base
      const g = x.createLinearGradient(X, Y, X + sw, Y + sh); g.addColorStop(0, "rgba(255,255,255,.14)"); g.addColorStop(0.45, "rgba(255,255,255,0)"); x.fillStyle = g; rrect(x, X, Y, sw, sh, u * 0.012); x.fill();
      x.fillStyle = "#c9cbd0"; x.beginPath(); x.moveTo(X - sw * 0.08, Y + sh + u * 0.02); x.lineTo(X + sw * 1.08, Y + sh + u * 0.02); x.lineTo(X + sw * 1.02, Y + sh + u * 0.06); x.lineTo(X - sw * 0.02, Y + sh + u * 0.06); x.closePath(); x.fill();
      x.fillStyle = "#9da0a6"; rrect(x, -sw * 0.08, Y + sh + u * 0.02, sw * 0.16, u * 0.012, u * 0.006); x.fill();
      x.restore();
    } },
  { id: "pr-compare", en: "Raw vs edited", ar: "قبل وبعد التعديل", group: "promo", dur: 5,
    fields: [T("pics", "pics", "Raw, then edited (2)", "الخام ثم المعدّل (2)", null, { max: 2 }), T("a", "text", "Left tag", "الوسم الأيسر", ["RAW", "خام"]), T("b", "text", "Right tag", "الوسم الأيمن", ["EDITED", "معدّل"]), BG({ def: "#ffffff" }), T("theme", "select", "Background", "الخلفية", "dark", { options: [["dark", "Dark glow", "داكنة متوهجة"], ["light", "Soft light", "فاتحة ناعمة"], ["none", "Over the video", "فوق الفيديو"]] })],
    draw(m) {
      glow(m); const x = m.ctx, u = m.u, W = m.W, H = m.H, ps = Array.isArray(m.p.pics) ? m.p.pics : [], tall = H > W;
      const bw = tall ? W * 0.62 : u * 0.62, bh = bw * 1.42, sw = bw * 0.48, sh = sw * 1.42, k1 = sp(m, 0, { damping: 15, stiffness: 120 }), k2 = sp(m, Math.round(0.25 * m.fps), { damping: 14, stiffness: 120 });
      const BX = W / 2 - bw / 2 + sw * 0.32, BY = H / 2 - bh / 2, SX = BX - sw * 0.72, SY = H / 2 - sh / 2 + bh * 0.06;
      x.save(); x.globalAlpha = life9(m);
      x.save(); x.translate((1 - k1) * -u * 0.4, 0); x.globalAlpha *= k1; card(m, SX - u * 0.01, SY - u * 0.01, sw + u * 0.02, sh + u * 0.02, u * 0.02, "#fff", 1);
      x.filter = "saturate(0.25) contrast(0.85)"; pic(m, ps[0] || null, SX, SY, sw, sh, u * 0.015, 3); x.filter = "none";
      text(m, String(m.p.a || ""), SX + sw / 2, SY - u * 0.035, { px: u * 0.03, weight: 800, color: "#fff", align: "center" }); x.restore();
      x.save(); x.translate((1 - k2) * u * 0.4, 0); x.globalAlpha *= k2; card(m, BX - u * 0.012, BY - u * 0.012, bw + u * 0.024, bh + u * 0.024, u * 0.03, "#fff", 1.6);
      const wipe = ease.easeInOut(cl((m.t - 0.8) / 1.2)); pic(m, ps[1] || ps[0] || null, BX, BY, bw, bh, u * 0.022, 0);
      if (wipe < 1) { x.save(); rrect(x, BX + bw * wipe, BY, bw * (1 - wipe), bh, u * 0.022); x.clip(); x.filter = "saturate(0.25) contrast(0.85)"; pic(m, ps[0] || null, BX, BY, bw, bh, u * 0.022, 3); x.filter = "none"; x.restore(); x.fillStyle = "#fff"; x.fillRect(BX + bw * wipe - u * 0.003, BY, u * 0.006, bh); }
      card(m, BX + bw / 2 - u * 0.09, BY - u * 0.04, u * 0.18, u * 0.06, u * 0.015, "#111", 0.6); text(m, String(m.p.b || ""), BX + bw / 2, BY - u * 0.01, { px: u * 0.03, weight: 800, color: "#fff", align: "center", maxW: u * 0.16 }); x.restore();
      x.restore();
    } },
  { id: "pr-blob", en: "Gradient blob mascot", ar: "تميمة فقاعة متدرجة", group: "promo", dur: 4,
    fields: [T("mood", "select", "Feeling", "الشعور", "happy", { options: [["happy", "Happy", "سعيد"], ["surprised", "Surprised", "متفاجئ"], ["curious", "Curious", "فضولي"], ["sleepy", "Sleepy", "نعسان"], ["angry", "Angry", "غاضب"], ["love", "In love", "محب"]] }), T("text", "text", "Words under it", "كلمات تحته", ["", ""]), BG({ def: "#ff5c8a" }), BGF()],
    draw(m) {
      glow(m); const x = m.ctx, u = m.u, W = m.W, H = m.H, a = String(m.p.accent), mood = String(m.p.mood || "happy"), k = sp(m, 0, { damping: 8, stiffness: 160 });
      const bob = Math.sin(m.t * 3.2), sq = 1 + 0.06 * bob, R = u * 0.22, cx = W / 2, cy = H / 2 - u * 0.02 - Math.abs(bob) * u * 0.03;
      x.save(); x.globalAlpha = life9(m, 0.2, 0.3); x.translate(cx, cy); x.scale(k * (2 - sq), k * sq);
      // the body: a wobbly blob, a gradient, a soft glow under it
      const pts: [number, number][] = []; for (let i = 0; i < 48; i++) { const t = (i / 48) * Math.PI * 2, r = R * (1 + 0.07 * Math.sin(t * 3 + m.t * 2.3) + 0.04 * Math.sin(t * 5 - m.t * 3.1)); pts.push([Math.cos(t) * r, Math.sin(t) * r * 0.95]); }
      x.shadowColor = hexA(a, 0.55); x.shadowBlur = u * 0.08; const g = x.createLinearGradient(-R, -R, R, R); g.addColorStop(0, "#ffd36b"); g.addColorStop(0.5, a); g.addColorStop(1, "#7b5cff"); x.fillStyle = g;
      x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.closePath(); x.fill(); x.shadowColor = "transparent";
      x.fillStyle = "rgba(255,255,255,.35)"; x.beginPath(); x.ellipse(-R * 0.35, -R * 0.45, R * 0.28, R * 0.14, -0.5, 0, 7); x.fill();
      // the face: eyes that blink (and look around), a mouth by the feeling
      const blink = (m.t % 2.6) > 2.45 || mood === "sleepy" ? 0.12 : 1, look = Math.sin(m.t * 1.3) * R * 0.05, ey = -R * 0.05, er = R * (mood === "surprised" ? 0.17 : 0.13);
      for (const s of [-1, 1]) { x.fillStyle = "#fff"; x.beginPath(); x.ellipse(s * R * 0.3 + look, ey, er, er * blink * (mood === "angry" ? 0.75 : 1), 0, 0, 7); x.fill(); if (blink > 0.5) { x.fillStyle = "#1a1030"; x.beginPath(); x.arc(s * R * 0.3 + look * 1.6, ey + er * 0.1, er * 0.5, 0, 7); x.fill(); }
        if (mood === "angry") { x.strokeStyle = "#1a1030"; x.lineWidth = R * 0.06; x.beginPath(); x.moveTo(s * R * 0.48, ey - er * 1.4); x.lineTo(s * R * 0.14, ey - er * 0.9); x.stroke(); } }
      x.strokeStyle = "#1a1030"; x.fillStyle = "#1a1030"; x.lineWidth = R * 0.06; x.lineCap = "round"; x.beginPath();
      if (mood === "surprised") { x.ellipse(0, R * 0.32, R * 0.08, R * 0.11, 0, 0, 7); x.fill(); } else if (mood === "angry" || mood === "sleepy") { x.moveTo(-R * 0.12, R * 0.33); x.lineTo(R * 0.12, R * 0.33); x.stroke(); } else { x.arc(0, R * 0.22, R * 0.14, 0.2, Math.PI - 0.2); x.stroke(); }
      x.restore();
      // a sign of the feeling pops beside it
      const sym: Record<string, string> = { happy: "✦", surprised: "!", curious: "?", sleepy: "z", angry: "#", love: "♥" }, pk = sp(m, Math.round(0.5 * m.fps), { damping: 7, stiffness: 200 });
      x.save(); x.globalAlpha = life9(m) * pk; text(m, sym[mood] || "✦", cx + R * 1.15, cy - R * 1.05 + Math.sin(m.t * 4) * u * 0.01, { px: u * 0.09 * pk, weight: 900, color: a, align: "center", fam: FAM }); x.restore();
      if (m.p.text) { x.save(); x.globalAlpha = life9(m) * ease.easeOut(cl((m.t - 0.4) / 0.4)); text(m, String(m.p.text), W / 2, cy + R * 1.6, { px: u * 0.055, weight: 800, color: ink(m), align: "center", maxW: W * 0.85 }); x.restore(); }
    } },
  { id: "pr-dashboard", en: "Live dashboard", ar: "لوحة بيانات حية", group: "promo", dur: 5,
    fields: [T("items", "text", "Stats (name: value | …)", "الأرقام (الاسم: القيمة | …)", ["Views: 721K | Active users: 239K | Growth: +18%", "المشاهدات: 721 ألف | المستخدمون: 239 ألف | النمو: +18%"]), BG({ def: "#ff5a36" }), T("theme", "select", "Background", "الخلفية", "dark", { options: [["dark", "Dark glow", "داكنة متوهجة"], ["light", "Soft light", "فاتحة ناعمة"], ["none", "Over the video", "فوق الفيديو"]] })],
    draw(m) {
      glow(m); const x = m.ctx, u = m.u, W = m.W, H = m.H, a = String(m.p.accent), L = items(m.p.items).slice(0, 3).map((s) => { const i = s.search(/[:：]/); return i < 0 ? ["", s] : [s.slice(0, i).trim(), s.slice(i + 1).trim()]; }), rtl = isAr(m.p.items);
      const pw = Math.min(W * 0.9, u * 1.4), ph = pw * 0.62, k = sp(m, 0, { damping: 16, stiffness: 100 }), tilt = 0.08 * (1 - k) + 0.02 * Math.sin(m.t * 0.6);
      x.save(); x.globalAlpha = life9(m); x.translate(W / 2, H / 2); x.transform(1, tilt * 0.4, -tilt, 1, 0, 0); x.scale(0.8 + 0.2 * k, 0.8 + 0.2 * k);
      card(m, -pw / 2, -ph / 2, pw, ph, u * 0.03, "rgba(20,21,24,.94)", 1.6); x.strokeStyle = hexA(a, 0.35); x.lineWidth = u * 0.003; rrect(x, -pw / 2, -ph / 2, pw, ph, u * 0.03); x.stroke();
      const sw = (pw - u * 0.08 - u * 0.03 * 2) / 3;
      L.forEach(([nm, v], i) => { const X = rtl ? pw / 2 - u * 0.04 - (i + 1) * sw - i * u * 0.03 : -pw / 2 + u * 0.04 + i * (sw + u * 0.03), Y = -ph / 2 + u * 0.05, kk = sp(m, Math.round((0.3 + i * 0.15) * m.fps), { damping: 14, stiffness: 140 });
        x.save(); x.globalAlpha *= kk; card(m, X, Y, sw, ph * 0.3, u * 0.02, "rgba(40,42,48,.95)", 0.4);
        text(m, nm, rtl ? X + sw - u * 0.025 : X + u * 0.025, Y + ph * 0.08, { px: u * 0.026, weight: 600, color: "rgba(255,255,255,.6)", align: rtl ? "right" : "left", maxW: sw * 0.85 });
        // the number counts up to its value (keeping its K / % / + / words)
        const mt = /^([^\d]*)([\d.,]+)(.*)$/.exec(v); let shown = v; if (mt) { const to = parseFloat(mt[2].replace(/,/g, "")), c = to * ease.easeOut(cl((m.t - 0.4 - i * 0.15) / 1.4)); const dec = (mt[2].split(".")[1] || "").length; shown = mt[1] + (dec ? c.toFixed(dec) : to >= 1000 ? Math.round(c).toLocaleString("en") : String(Math.round(c))) + mt[3]; }
        text(m, shown, rtl ? X + sw - u * 0.025 : X + u * 0.025, Y + ph * 0.19, { px: u * 0.06, weight: 800, color: "#fff", align: rtl ? "right" : "left", maxW: sw * 0.9 }); x.restore(); });
      // the line chart draws itself; a dot rides its tip
      const cx0 = -pw / 2 + u * 0.05, cw = pw - u * 0.1, cy0 = ph / 2 - u * 0.05, chh = ph * 0.42, N = 40, kk = ease.easeInOut(cl((m.t - 0.8) / 2)), pts: [number, number][] = [];
      for (let i = 0; i <= N * kk; i++) { const t = i / N; pts.push([cx0 + t * cw, cy0 - chh * (0.25 + 0.5 * t + 0.12 * Math.sin(t * 9) + 0.06 * Math.sin(t * 23))]); }
      x.strokeStyle = "rgba(255,255,255,.08)"; x.lineWidth = 1; for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(cx0, cy0 - chh * i / 3); x.lineTo(cx0 + cw, cy0 - chh * i / 3); x.stroke(); }
      if (pts.length > 1) { const g = x.createLinearGradient(0, cy0 - chh, 0, cy0); g.addColorStop(0, hexA(a, 0.35)); g.addColorStop(1, hexA(a, 0)); x.fillStyle = g; x.beginPath(); x.moveTo(pts[0][0], cy0); pts.forEach((p) => x.lineTo(p[0], p[1])); x.lineTo(pts[pts.length - 1][0], cy0); x.fill();
        x.strokeStyle = a; x.lineWidth = u * 0.007; x.lineJoin = "round"; x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.stroke(); const tp = pts[pts.length - 1]; x.fillStyle = "#fff"; x.beginPath(); x.arc(tp[0], tp[1], u * 0.012, 0, 7); x.fill(); }
      x.restore();
    } },
  { id: "pr-inline", en: "Words with a picture between", ar: "كلمات بينها صورة", group: "promo", dur: 4,
    fields: [T("text", "text", "Words (| marks a picture)", "الكلمات (| مكان الصورة)", ["Chief | Marketing | Officer", "مدير | التسويق | الذكي"]), T("pics", "pics", "Pictures (up to 3)", "الصور (حتى 3)", null, { max: 3 }), BG({ def: "#ff5ca8" }), BGF()],
    draw(m) {
      glow(m); const x = m.ctx, u = m.u, W = m.W, H = m.H, a = String(m.p.accent), parts = items(m.p.text), ps = Array.isArray(m.p.pics) ? m.p.pics : [], rtl = isAr(m.p.text); if (!parts.length) return;
      let px = u * 0.085; const ph = px * 1.05, pw = ph * 1.45, gap = px * 0.25; let tot = parts.reduce((s, w) => s + measure(m, w, px, 800), 0) + (parts.length - 1) * (pw + gap * 2);
      if (tot > W * 0.9) { const f = (W * 0.9) / tot; px *= f; tot *= f; } const pph = px * 1.05, ppw = pph * 1.45, g2 = px * 0.25;
      let cx = rtl ? W / 2 + tot / 2 : W / 2 - tot / 2; const y = H / 2; x.save(); x.globalAlpha = life9(m, 0.2, 0.3);
      parts.forEach((w, i) => { const ww = measure(m, w, px, 800), k = ease.easeOut(cl((m.t - i * 0.35) / 0.45)); x.save(); x.globalAlpha *= k; x.filter = k < 1 ? `blur(${(1 - k) * u * 0.012}px)` : "none";
        text(m, w, rtl ? cx : cx, y + (1 - k) * u * 0.03, { px, weight: 800, color: ink(m), align: rtl ? "right" : "left" }); x.filter = "none"; x.restore(); cx += (rtl ? -1 : 1) * (ww + g2);
        if (i < parts.length - 1) { const pk = sp(m, Math.round((0.2 + i * 0.35) * m.fps), { damping: 9, stiffness: 180 }), X = rtl ? cx - ppw : cx; x.save(); x.translate(X + ppw / 2, y); x.rotate((i % 2 ? 1 : -1) * 0.12 * (1 - pk) + Math.sin(m.t * 2 + i) * 0.03); x.scale(pk, pk);
          card(m, -ppw / 2, -pph / 2, ppw, pph, pph * 0.28, "#fff", 0.6); pic(m, ps[i] || null, -ppw / 2 + pph * 0.06, -pph / 2 + pph * 0.06, ppw - pph * 0.12, pph * 0.88, pph * 0.24, i + 1); x.restore(); cx += (rtl ? -1 : 1) * (ppw + g2); } });
      x.fillStyle = a; x.globalAlpha *= 0.9; x.fillRect(W / 2 - tot / 2, y + px * 0.75, tot * ease.easeInOut(cl((m.t - parts.length * 0.35) / 0.6)), u * 0.008);
      x.restore();
    } },
  { id: "pr-listicle", en: "Numbered list with a clock", ar: "قائمة مرقمة مع ساعة", group: "promo", dur: 8,
    fields: [T("title", "text", "Title", "العنوان", ["10 animation styles", "10 أساليب للتحريك"]), T("items", "text", "List (| between)", "القائمة (| بينها)", ["Particles | Liquid | Neon | Kinetic type | Paper | Isometric | Retro | Blueprint | Halftone | Glitch", "جزيئات | سائل | نيون | طباعة حركية | ورق | متساوي القياس | ريترو | مخطط | نقاط | تشويش"]), T("pics", "pics", "A picture per item (up to 10)", "صورة لكل عنصر (حتى 10)", null, { max: 10 }), BG({ def: "#ff3b5c" }), T("theme", "select", "Background", "الخلفية", "none", { options: [["none", "Over the video", "فوق الفيديو"], ["light", "Soft light", "فاتحة ناعمة"], ["dark", "Dark glow", "داكنة متوهجة"]] })],
    draw(m) {
      glow(m); const x = m.ctx, u = m.u, W = m.W, H = m.H, a = String(m.p.accent), L = items(m.p.items).slice(0, 12), n = Math.max(1, L.length), ps = Array.isArray(m.p.pics) ? m.p.pics : [], rtl = isAr(m.p.title, m.p.items);
      const per = (m.dur - 0.4) / n, i = Math.min(n - 1, Math.floor(m.t / per)), lt = m.t - i * per; x.save(); x.globalAlpha = life9(m, 0.3, 0.3);
      const stroke = (s: string, X: number, Y: number, px: number, al: CanvasTextAlign) => { x.save(); x.lineWidth = px * 0.16; x.strokeStyle = "rgba(0,0,0,.55)"; x.lineJoin = "round"; x.font = `800 ${px}px ${FAM}`; x.textAlign = al; x.textBaseline = "middle"; x.direction = AR.test(s) ? "rtl" : "ltr"; x.strokeText(s, X, Y); x.restore(); text(m, s, X, Y, { px, weight: 800, color: "#fff", align: al }); };
      stroke(String(m.p.title || ""), W / 2, H * 0.09, Math.min(u * 0.07, (W * 0.9) / Math.max(1, String(m.p.title || "").length) * 1.8), "center");
      // the list: done ones bright, the next ones dim
      const lh = Math.min(u * 0.05, (H * 0.3) / n); L.forEach((s, j) => { x.save(); x.globalAlpha *= j <= i ? 1 : 0.35; text(m, `${j + 1}. ${s}`, rtl ? W * 0.94 : W * 0.06, H * 0.17 + j * lh, { px: lh * 0.8, weight: j === i ? 800 : 600, color: j === i ? a : "#fff", align: rtl ? "right" : "left", maxW: W * 0.44 }); x.restore(); });
      // the running clock
      const cs = m.t; const clock = `00:${String(Math.floor(cs)).padStart(2, "0")}.${String(Math.floor((cs % 1) * 100)).padStart(2, "0")}`; card(m, W * 0.06, H * 0.52, u * 0.2, u * 0.06, u * 0.03, "rgba(0,0,0,.65)", 0.4); text(m, clock, W * 0.06 + u * 0.1, H * 0.52 + u * 0.03, { px: u * 0.032, weight: 700, color: "#fff", align: "center", fam: '"JetBrains Mono",monospace' });
      // the card for this item pops in, with its number badge
      const k = sp(m, Math.round(i * per * m.fps), { damping: 12, stiffness: 190 }), cw = u * 0.38, ch = cw * 1.25, cx = W / 2, cy = H * 0.72; x.save(); x.translate(cx, cy); x.rotate((i % 2 ? 1 : -1) * 0.05 * (1 - k)); x.scale(0.7 + 0.3 * k, 0.7 + 0.3 * k);
      card(m, -cw / 2, -ch / 2, cw, ch, u * 0.03, "#fff", 1.4); pic(m, ps[i] || null, -cw / 2 + u * 0.012, -ch / 2 + u * 0.012, cw - u * 0.024, ch - u * 0.024, u * 0.024, i);
      if (!ps[i]) text(m, L[i] || "", 0, 0, { px: u * 0.045, weight: 900, color: "#fff", align: "center", maxW: cw * 0.85 });
      x.fillStyle = a; x.beginPath(); x.arc(cw / 2 - u * 0.01, -ch / 2 + u * 0.01, u * 0.03, 0, 7); x.fill(); text(m, String(i + 1), cw / 2 - u * 0.01, -ch / 2 + u * 0.01, { px: u * 0.03, weight: 800, color: "#fff", align: "center" }); x.restore();
      void lt; x.restore();
    } },
  { id: "pr-orb", en: "Glowing orb with tags", ar: "كرة متوهجة حولها وسوم", group: "promo", dur: 6,
    fields: [T("items", "text", "Tags (| between)", "الوسوم (| بينها)", ["Ads | Socials | Emails | SEO | Reports | Trends", "إعلانات | تواصل | بريد | سيو | تقارير | ترندات"]), T("text", "text", "In the middle", "في المنتصف", ["domain.com", "nooi.ai"]), BG({ def: "#ff3b8b" }), BGF()],
    draw(m) {
      glow(m); const x = m.ctx, u = m.u, W = m.W, H = m.H, a = String(m.p.accent), L = items(m.p.items), k = sp(m, 0, { damping: 13, stiffness: 90 }), R = u * 0.3 * (0.6 + 0.4 * k) * (1 + 0.02 * Math.sin(m.t * 2)), cx = W / 2, cy = H / 2;
      x.save(); x.globalAlpha = life9(m);
      // the orb: three moving colour fields inside a circle, a bright rim
      x.save(); x.beginPath(); x.arc(cx, cy, R, 0, 7); x.clip(); x.fillStyle = "#fff"; x.fillRect(cx - R, cy - R, R * 2, R * 2);
      const cols = [a, "#5b6bff", "#ff9a3c"]; cols.forEach((c, i) => { const t = m.t * 0.7 + i * 2.1, gx = cx + Math.cos(t) * R * 0.45, gy = cy + Math.sin(t * 1.3) * R * 0.45, g = x.createRadialGradient(gx, gy, 0, gx, gy, R * 1.05); g.addColorStop(0, hexA(c, 0.95)); g.addColorStop(1, hexA(c, 0)); x.fillStyle = g; x.fillRect(cx - R, cy - R, R * 2, R * 2); });
      const sh = x.createRadialGradient(cx - R * 0.35, cy - R * 0.4, 0, cx, cy, R); sh.addColorStop(0, "rgba(255,255,255,.55)"); sh.addColorStop(0.5, "rgba(255,255,255,0)"); sh.addColorStop(1, "rgba(0,0,0,.18)"); x.fillStyle = sh; x.fillRect(cx - R, cy - R, R * 2, R * 2); x.restore();
      x.save(); x.shadowColor = hexA(a, 0.6); x.shadowBlur = u * 0.08; x.strokeStyle = "rgba(255,255,255,.5)"; x.lineWidth = u * 0.003; x.beginPath(); x.arc(cx, cy, R, 0, 7); x.stroke(); x.restore();
      if (m.p.text) { card(m, cx - R * 0.75, cy - u * 0.035, R * 1.5, u * 0.07, u * 0.035, "rgba(255,255,255,.28)", 0.3); text(m, String(m.p.text), cx, cy, { px: u * 0.036, weight: 700, color: "#fff", align: "center", maxW: R * 1.3 }); }
      // the tags circle it, the ones in front bigger
      L.forEach((s, i) => { const t = m.t * 0.5 + (i / L.length) * Math.PI * 2, rx = Math.min(R * 1.75, W * 0.5 - u * 0.12), ry = R * 0.9, z = Math.sin(t), tk = sp(m, Math.round((0.3 + i * 0.12) * m.fps), { damping: 12, stiffness: 160 }), sx = cx + Math.cos(t) * rx, sy = cy + z * ry * 0.5 - Math.cos(t) * R * 0.15;
        const sc = (0.75 + 0.3 * (z + 1) / 2) * tk, px = u * 0.045 * sc, tw = measure(m, s, px, 700); x.save(); x.globalAlpha *= tk * (0.55 + 0.45 * (z + 1) / 2);
        card(m, sx - tw / 2 - px * 0.9, sy - px * 0.85, tw + px * 1.8, px * 1.7, px * 0.85, "rgba(255,255,255,.95)", 0.5); x.fillStyle = a; x.beginPath(); x.arc(sx - tw / 2 - px * 0.35, sy, px * 0.22, 0, 7); x.fill();
        text(m, s, sx + px * 0.15, sy, { px, weight: 700, color: "#111", align: "center" }); x.restore(); });
      x.restore();
    } },
  // (v335) photos burst toward the camera — the move of the AI website builder ad: your pictures fly out of the depth past the lens,
  // white-bordered cards turning a little, far ones first; the words land in the middle at the end
  { id: "pr-burst", en: "Photos burst toward the camera", ar: "صور تندفع نحو الكاميرا", group: "promo", dur: 5,
    fields: [T("pics", "pics", "Pictures (up to 12)", "الصور (حتى 12)", null, { max: 12 }), T("text", "text", "Words at the end", "كلمات في النهاية", ["Made in seconds", "تُصنع في ثوانٍ"]), BG({ def: "#c1ff72" }), BGF()],
    draw(m) {
      glow(m); const x = m.ctx, u = m.u, W = m.W, H = m.H, ps = Array.isArray(m.p.pics) ? m.p.pics : [], N = 24, life = 1.8, gap = Math.max(0.1, (m.dur * 0.72 - life * 0.5) / N);
      const cards: { d: number; X: number; Y: number; i: number; rot: number; a: number }[] = [];
      for (let i = 0; i < N; i++) { const t0 = i * gap, k = (m.t - t0) / life; if (k <= 0 || k >= 1) continue;
        const ang = i * 2.399 + 0.6, rad = 0.35 + ((i * 37) % 10) / 10 * 0.55, d = mix(7, 0.42, Math.pow(k, 1.6));
        cards.push({ d, X: W / 2 + (Math.cos(ang) * rad * u * 0.9) / d, Y: H / 2 + (Math.sin(ang) * rad * u * 0.62) / d, i, rot: Math.sin(i * 2.1) * 0.22 * (1 - k * 0.5), a: Math.min(cl(k / 0.12), cl((d - 0.42) / 0.5)) }); }
      cards.sort((p, q) => q.d - p.d);
      x.save(); x.globalAlpha = life9(m, 0.2, 0.3);
      for (const c of cards) { const cw = (u * 0.34) / c.d, ch = cw * 1.25, b = cw * 0.045; x.save(); x.globalAlpha *= c.a; x.translate(c.X, c.Y); x.rotate(c.rot);
        card(m, -cw / 2 - b, -ch / 2 - b, cw + 2 * b, ch + 2 * b, cw * 0.035, "#ffffff", Math.min(2.5, 0.6 / c.d + 0.4));
        pic(m, ps.length ? ps[c.i % ps.length] : null, -cw / 2, -ch / 2, cw, ch, cw * 0.025, c.i); x.restore(); }
      if (m.p.text) { const k = sp(m, Math.round(m.dur * 0.62 * m.fps), { damping: 13, stiffness: 120 }); if (k > 0.001) { x.save(); x.globalAlpha *= cl(k);
        x.translate(W / 2, H / 2); x.scale(0.7 + 0.3 * k, 0.7 + 0.3 * k);
        const px = Math.min(u * 0.11, (W * 0.84) / Math.max(4, String(m.p.text).length * 0.55)); const w = Math.min(W * 0.9, measure(m, String(m.p.text), px, 800) + px * 1.2);
        card(m, -w / 2, -px * 0.85, w, px * 1.7, px * 0.85, String(m.p.accent), 1.2);
        text(m, String(m.p.text), 0, 0, { px, weight: 800, color: "#111214", align: "center", maxW: W * 0.86 }); x.restore(); } }
      x.restore();
    } },
];
// (v359) the drawing helpers, for the editor templates of v359 (the AI edit in action)
export const K9 = { card, pointer, ripple, glide, hexA, pic, ink, sub, panel, isAr, life9, spinner, tick };
