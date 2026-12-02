// nooi Motion templates, tenth set (v325): "Motion design" — the kinds of film people make by describing motion to an AI (the
// categories of the Prompt Motion library the owner pointed at: product UI, phone, charts, diagrams, kinetic type, particles, photos,
// code). Studied from their public descriptions only; every move here is our own code on nooi Motion's maths. Each one is a pure
// function of time (springs in closed form, a spring per change summed), so the preview, the tile and the export always agree, and
// each plays on its own background or over the video, in English or Arabic, wide or tall.
import { Motion as M } from "@nooi/editor-core";
import { AR, BG, FAM, T, cl, ease, measure, rrect, text, type MCtx, type Template } from "./kit";
import { picIm320 } from "./pics";

const items = (s: unknown) => String(s || "").split("|").map((x) => x.trim()).filter(Boolean);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const hexA = (hex: string, a: number) => { const h = String(hex || "#ffffff").replace("#", ""); const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h.slice(0, 6), 16) || 0; return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };
const THEME = (def = "dark") => T("theme", "select", "Background", "الخلفية", def, { options: [["dark", "Dark", "داكنة"], ["light", "Light", "فاتحة"], ["none", "Over the video", "فوق الفيديو"]] });
const dark = (m: MCtx) => m.p.theme !== "light";
const ink = (m: MCtx) => (dark(m) ? "#f4f3ef" : "#121316");
const sub = (m: MCtx) => (dark(m) ? "rgba(244,243,239,.55)" : "rgba(18,19,22,.5)");
const panel = (m: MCtx) => (dark(m) ? "#17191d" : "#ffffff");
/** a spring that starts at second t0 (0 before) — closed form, so a frame never depends on the frame before */
const at = (m: MCtx, t0: number, cfg: M.SpringConfig = { damping: 18, stiffness: 170 }) => M.spring({ frame: (m.t - t0) * m.fps, fps: m.fps, config: cfg });
const seg = (m: MCtx, a: number, b: number) => cl((m.t - a) / Math.max(1e-6, b - a));
const fade = (m: MCtx, inS = 0.35, outS = 0.45) => Math.min(cl(m.t / inS), cl((m.dur - m.t) / outS));
/** the soft background: a deep or paper-light field with two slow colour glows (nothing over the video) */
function bg(m: MCtx, a: string) {
  if (m.p.theme === "none") return; const x = m.ctx, W = m.W, H = m.H, d = dark(m);
  x.fillStyle = d ? "#08090b" : "#f2f0eb"; x.fillRect(0, 0, W, H);
  for (const [bx, by, r, c] of [[0.2 + 0.05 * Math.sin(m.t * 0.4), 0.25, 0.7, a], [0.85, 0.85 + 0.04 * Math.cos(m.t * 0.35), 0.6, d ? "#3a2bff" : "#ffb3c7"]] as [number, number, number, string][]) {
    const R = Math.max(W, H) * r, g = x.createRadialGradient(bx * W, by * H, 0, bx * W, by * H, R); g.addColorStop(0, hexA(c, d ? 0.22 : 0.3)); g.addColorStop(1, hexA(c, 0)); x.fillStyle = g; x.fillRect(0, 0, W, H); }
}
function shadowCard(m: MCtx, X: number, Y: number, w: number, h: number, r: number, fill: string, lift = 1) {
  const x = m.ctx; x.save(); x.shadowColor = dark(m) || m.p.theme === "none" ? "rgba(0,0,0,.6)" : "rgba(30,30,60,.2)"; x.shadowBlur = m.u * 0.045 * lift; x.shadowOffsetY = m.u * 0.016 * lift;
  rrect(x, X, Y, w, h, r); x.fillStyle = fill; x.fill(); x.restore();
}
function pointer(m: MCtx, X: number, Y: number, press = 0) {
  const x = m.ctx, s = m.u * 0.05 * (1 - press * 0.2); x.save(); x.translate(X, Y); x.scale(s / 24, s / 24);
  x.shadowColor = "rgba(0,0,0,.4)"; x.shadowBlur = 6; x.shadowOffsetY = 3;
  x.beginPath(); x.moveTo(0, 0); x.lineTo(0, 22); x.lineTo(6, 16.5); x.lineTo(10.5, 26); x.lineTo(14.5, 24.2); x.lineTo(10.2, 15); x.lineTo(17.5, 15); x.closePath();
  x.fillStyle = "#fff"; x.fill(); x.shadowColor = "transparent"; x.lineWidth = 1.6; x.strokeStyle = "#111"; x.lineJoin = "round"; x.stroke(); x.restore();
}
function ring(m: MCtx, X: number, Y: number, k: number, c: string) { if (k <= 0 || k >= 1) return; const x = m.ctx; x.save(); x.globalAlpha = 1 - k; x.strokeStyle = c; x.lineWidth = m.u * 0.005; x.beginPath(); x.arc(X, Y, m.u * (0.015 + 0.08 * ease.easeOut(k)), 0, 7); x.stroke(); x.restore(); }
const rnd = (i: number, s = 1) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };

// ---------------------------------------------------------------- one shape through UI states
// A single rounded shape never cut: each state is a target size / radius / colour; every value is the sum of one spring per change,
// so it is a pure function of time and the leading and trailing edges of the tab indicator can ride different springs.
interface St { k: string; w: number; h: number; r: number; dark?: boolean }
const STATES: St[] = [
  { k: "button", w: 0.42, h: 0.12, r: 0.06 }, { k: "loader", w: 0.12, h: 0.12, r: 0.06 }, { k: "check", w: 0.12, h: 0.12, r: 0.06 },
  { k: "island", w: 0.5, h: 0.1, r: 0.05, dark: true }, { k: "player", w: 0.62, h: 0.3, r: 0.06, dark: true }, { k: "slider", w: 0.66, h: 0.1, r: 0.05 },
  { k: "toggle", w: 0.22, h: 0.12, r: 0.06 }, { k: "tabs", w: 0.66, h: 0.12, r: 0.06 }, { k: "chart", w: 0.66, h: 0.42, r: 0.05 },
  { k: "cmdk", w: 0.7, h: 0.13, r: 0.035 }, { k: "toast", w: 0.46, h: 0.11, r: 0.055, dark: true }, { k: "button", w: 0.42, h: 0.12, r: 0.06 }];
const MORPH: M.SpringConfig = { damping: 20, stiffness: 210, mass: 0.9 };
function springSum(m: MCtx, times: number[], vals: number[], cfg = MORPH) { let v = vals[0]; for (let i = 1; i < vals.length; i++) v += (vals[i] - vals[i - 1]) * at(m, times[i], cfg); return v; }
const morphUI: Template = { id: "pm-morph", en: "One shape, many UI states", ar: "شكل واحد يتحول بين الواجهات", group: "design", dur: 12,
  fields: [T("label", "text", "Button words", "كلمات الزر", ["Get started", "ابدأ الآن"]), T("search", "text", "Typed in the search", "ما يُكتب في البحث", ["Export video", "تصدير الفيديو"]),
    T("toast", "text", "Toast words", "كلمات الإشعار", ["Saved to your library", "حُفظ في مكتبتك"]), BG({ def: "#c1ff72" }), THEME("light")],
  draw(m) {
    const a = String(m.p.accent || "#c1ff72"); bg(m, a); const x = m.ctx, W = m.W, H = m.H, u = m.u, n = STATES.length, beat = m.dur / n;
    const times = STATES.map((_, i) => i * beat), idx = Math.min(n - 1, Math.floor(m.t / beat)), st = STATES[idx], lt = m.t - times[idx];
    const sw = springSum(m, times, STATES.map((s) => s.w)) * u * 1.25, sh = springSum(m, times, STATES.map((s) => s.h)) * u * 1.25, sr = springSum(m, times, STATES.map((s) => s.r)) * u * 1.25;
    const dk = springSum(m, times, STATES.map((s) => (s.dark ? 1 : 0)));
    const cx = W / 2, cy = H / 2, zoom = cl(Math.min((W * 0.62) / Math.max(1, sw), (H * 0.5) / Math.max(1, sh)), 1, 2.2) * (1 + 0.03 * Math.sin((m.t / m.dur) * Math.PI));   // the camera keeps each state large
    x.save(); x.globalAlpha = fade(m, 0.2, 0.3); x.translate(cx, cy); x.scale(zoom, zoom); x.translate(-cx, -cy);
    // the shape
    const fillL = dark(m) ? "#1d2024" : "#ffffff", fillD = "#0d0e10", fill = dk > 0.5 ? fillD : fillL;
    x.save(); x.shadowColor = "rgba(0,0,0,.22)"; x.shadowBlur = u * 0.05; x.shadowOffsetY = u * 0.018; rrect(x, cx - sw / 2, cy - sh / 2, sw, sh, sr); x.fillStyle = fill; x.fill(); x.restore();
    if (st.k === "button" && idx === 0) { rrect(x, cx - sw / 2, cy - sh / 2, sw, sh, sr); x.fillStyle = a; x.fill(); }
    const fg = dk > 0.5 ? "#ffffff" : "#111214", inK = ease.easeOut(cl(lt / 0.22)), outK = ease.easeIn(cl((lt - beat + 0.16) / 0.16)), vis = inK * (1 - outK);
    x.save(); rrect(x, cx - sw / 2, cy - sh / 2, sw, sh, sr); x.clip(); x.globalAlpha *= vis; x.translate(0, (1 - inK) * u * 0.02);
    const lab = (s: string, px = u * 0.045, col = fg) => text(m, s, cx, cy, { px, weight: 700, color: col, align: "center", maxW: sw * 0.84 });
    switch (st.k) {
      case "button": { if (idx > 0) { rrect(x, cx - sw / 2, cy - sh / 2, sw, sh, sr); x.fillStyle = a; x.fill(); } lab(String(m.p.label), u * 0.048, "#111214"); break; }
      case "loader": { x.strokeStyle = fg; x.lineWidth = u * 0.012; x.lineCap = "round"; const r0 = sh * 0.26, sp0 = m.t * 7; x.beginPath(); x.arc(cx, cy, r0, sp0, sp0 + 4.2); x.stroke(); break; }
      case "check": { const k = ease.easeInOut(cl(lt / 0.35)); x.strokeStyle = "#1bb55c"; x.lineWidth = u * 0.014; x.lineCap = "round"; x.lineJoin = "round"; const r0 = sh * 0.22;
        x.beginPath(); const p0: [number, number] = [cx - r0, cy], p1: [number, number] = [cx - r0 * 0.25, cy + r0 * 0.7], p2: [number, number] = [cx + r0, cy - r0 * 0.6]; const k1 = cl(k * 2), k2 = cl(k * 2 - 1);
        x.moveTo(...p0); x.lineTo(mix(p0[0], p1[0], k1), mix(p0[1], p1[1], k1)); if (k2 > 0) x.lineTo(mix(p1[0], p2[0], k2), mix(p1[1], p2[1], k2)); x.stroke(); break; }
      case "island": { x.fillStyle = "#3ee07a"; x.beginPath(); x.arc(cx - sw * 0.36, cy, sh * 0.16 * (0.85 + 0.15 * Math.sin(m.t * 8)), 0, 7); x.fill(); text(m, AR.test(String(m.p.label)) ? "جارٍ التسجيل · 0:0" + Math.floor(lt * 2) : "Recording · 0:0" + Math.floor(lt * 2), cx + sw * 0.04, cy, { px: u * 0.034, weight: 600, color: "#fff", align: "center" }); break; }
      case "player": { const pk = cl((lt - 0.5) / 0.3), r0 = sh * 0.14, py = cy - sh * 0.1; x.fillStyle = "#fff";
        // play ▶ morphs into pause ❚❚ (the two halves of the triangle become bars)
        const l = cx - r0 * 0.7; x.beginPath(); x.moveTo(l, py - r0); x.lineTo(mix(l + r0 * 1.6, l + r0 * 0.55, pk), mix(py, py - r0, pk)); x.lineTo(mix(l + r0 * 1.6, l + r0 * 0.55, pk), mix(py, py + r0, pk)); x.lineTo(l, py + r0); x.fill();
        if (pk > 0) { x.globalAlpha *= pk; x.fillRect(l + r0 * 0.95, py - r0, r0 * 0.55, r0 * 2); x.globalAlpha /= pk || 1; }
        const by = cy + sh * 0.26, bw = sw * 0.78, bk = cl((lt - 0.6) / (beat - 0.8)); x.fillStyle = "rgba(255,255,255,.25)"; rrect(x, cx - bw / 2, by - u * 0.006, bw, u * 0.012, u * 0.006); x.fill();
        x.fillStyle = a; rrect(x, cx - bw / 2, by - u * 0.006, bw * (0.15 + 0.6 * bk), u * 0.012, u * 0.006); x.fill(); x.beginPath(); x.arc(cx - bw / 2 + bw * (0.15 + 0.6 * bk), by, u * 0.014, 0, 7); x.fillStyle = "#fff"; x.fill(); break; }
      case "slider": { const k = ease.easeInOut(cl((lt - 0.15) / (beat * 0.6))), over = Math.max(0, k - 0.85) * 2.2, bw = sw * 0.8; x.fillStyle = dark(m) ? "rgba(255,255,255,.15)" : "rgba(0,0,0,.08)"; rrect(x, cx - bw / 2, cy - u * 0.012, bw, u * 0.024, u * 0.012); x.fill();
        x.fillStyle = a; rrect(x, cx - bw / 2, cy - u * 0.012 * (1 - over * 0.3), bw * Math.min(1, k) * (1 + over * 0.05), u * 0.024 * (1 - over * 0.3), u * 0.012); x.fill(); break; }
      case "toggle": { const k = at(m, times[idx] + beat * 0.35, { damping: 15, stiffness: 260 }), lead = at(m, times[idx] + beat * 0.35, { damping: 13, stiffness: 420 });
        rrect(x, cx - sw / 2, cy - sh / 2, sw, sh, sr); x.fillStyle = k > 0.5 ? a : (dark(m) ? "#2a2d33" : "#e7e6e1"); x.fill();
        const r0 = sh * 0.38, x0 = cx - sw / 2 + sh / 2, x1 = cx + sw / 2 - sh / 2, kl = mix(x0, x1, lead), kt = mix(x0, x1, k); x.fillStyle = "#fff"; rrect(x, Math.min(kl, kt) - r0, cy - r0, Math.abs(kl - kt) + r0 * 2, r0 * 2, r0); x.fill(); break; }
      case "tabs": { const labels = AR.test(String(m.p.label)) ? ["الكل", "الفيديو", "الصور"] : ["All", "Video", "Photos"], tw = sw / 3, tgt = lt < beat * 0.45 ? 0 : 1;
        const t1 = times[idx] + beat * 0.45, lead = mix(0, 1, at(m, t1, { damping: 14, stiffness: 380 })) * tgt, trail = mix(0, 1, at(m, t1, { damping: 18, stiffness: 160 })) * tgt;
        const L = cx - sw / 2 + Math.min(lead, trail) * tw, R = cx - sw / 2 + tw + Math.max(lead, trail) * tw; x.fillStyle = a; rrect(x, L + sh * 0.12, cy - sh * 0.38, R - L - sh * 0.24, sh * 0.76, sh * 0.38); x.fill();
        labels.forEach((s, i) => text(m, s, cx - sw / 2 + tw * (i + 0.5), cy, { px: u * 0.034, weight: 700, color: "#111214", align: "center" })); break; }
      case "chart": { const vals = [0.45, 0.7, 0.55, 0.9, 0.65, 0.8], bw = sw * 0.11, gap = (sw * 0.84 - bw * vals.length) / (vals.length - 1), base = cy + sh * 0.34;
        vals.forEach((v, i) => { const k = ease.easeOut(cl((lt - 0.1 - i * 0.06) / 0.5)), h = sh * 0.6 * v * k, X = cx - sw * 0.42 + i * (bw + gap); x.fillStyle = i === 3 ? a : (dark(m) ? "rgba(255,255,255,.18)" : "rgba(0,0,0,.1)"); rrect(x, X, base - h, bw, h, bw * 0.25); x.fill(); });
        const tk = cl((lt - 0.9) / 0.25); if (tk > 0) { const X = cx - sw * 0.42 + 3 * (bw + gap) + bw / 2, Y = base - sh * 0.6 * 0.9 - u * 0.05; x.globalAlpha *= tk; x.fillStyle = "#111214"; rrect(x, X - u * 0.06, Y - u * 0.025, u * 0.12, u * 0.05, u * 0.012); x.fill(); text(m, "+24%", X, Y, { px: u * 0.03, weight: 800, color: "#fff", align: "center" }); } break; }
      case "cmdk": { const q = String(m.p.search), n0 = Math.floor(cl((lt - 0.25) / (beat * 0.55)) * [...q].length); const shown = [...q].slice(0, n0).join(""); const rtl = AR.test(q);
        text(m, "⌘K", rtl ? cx - sw / 2 + u * 0.05 : cx + sw / 2 - u * 0.05, cy, { px: u * 0.03, weight: 700, color: sub(m), align: "center" });
        const tw0 = measure(m, shown, u * 0.04, 600), sx = rtl ? cx + sw / 2 - u * 0.04 : cx - sw / 2 + u * 0.04; text(m, shown, sx, cy, { px: u * 0.04, weight: 600, color: fg, align: rtl ? "right" : "left" });
        if (Math.floor(m.t * 3) % 2 === 0) { x.fillStyle = a; x.fillRect(rtl ? sx - tw0 - u * 0.006 : sx + tw0 + u * 0.004, cy - u * 0.024, u * 0.004, u * 0.048); } break; }
      case "toast": { x.fillStyle = "#1bb55c"; x.beginPath(); x.arc(cx - sw * 0.38, cy, sh * 0.24, 0, 7); x.fill(); x.strokeStyle = "#fff"; x.lineWidth = u * 0.007; x.lineCap = "round"; x.beginPath(); x.moveTo(cx - sw * 0.38 - sh * 0.1, cy); x.lineTo(cx - sw * 0.38 - sh * 0.02, cy + sh * 0.08); x.lineTo(cx - sw * 0.38 + sh * 0.11, cy - sh * 0.08); x.stroke();
        text(m, String(m.p.toast), cx + sw * 0.06, cy, { px: u * 0.034, weight: 600, color: "#fff", align: "center", maxW: sw * 0.68 }); break; }
    }
    x.restore();
    // the cursor: comes in before each change and presses on it (no cursor while it loads / plays by itself)
    const nextT = times[Math.min(n - 1, idx + 1)], toNext = nextT - m.t, press = idx < n - 1 && toNext < 0.14 ? Math.sin((1 - toNext / 0.14) * Math.PI) : 0;
    const goal: [number, number] = st.k === "slider" ? [cx - sw * 0.4 + sw * 0.8 * Math.min(1, ease.easeInOut(cl((lt - 0.15) / (beat * 0.6)))), cy] : st.k === "toggle" ? [cx + sw * 0.25, cy] : st.k === "tabs" ? [cx, cy] : [cx + sw * 0.18, cy + sh * 0.1];
    if (!["loader", "check", "island"].includes(st.k)) { const k = ease.easeInOut(cl(lt / (beat * 0.5))); pointer(m, mix(W * 0.82, goal[0], k), mix(H * 0.82, goal[1], k) + u * 0.01, press); }
    ring(m, cx, cy, cl((m.t - (nextT - 0.05)) / 0.4), a);
    x.restore();
  } };

// ---------------------------------------------------------------- kinetic type
const KT_BG = ["#0b0b0c", "#c1ff72", "#f4f2ee", "#ff4f2b", "#0b0b0c", "#3a2bff"], KT_FG = ["#f4f2ee", "#0b0b0c", "#0b0b0c", "#0b0b0c", "#c1ff72", "#f4f2ee"];
const kinetic: Template = { id: "pm-kinetic", en: "Kinetic type showreel", ar: "عرض الطباعة الحركية", group: "design", dur: 6,
  fields: [T("words", "text", "Words (one per beat, | between)", "الكلمات (واحدة لكل نبضة، افصل بـ |)", ["Make | it | MOVE | Bold | Fast | nooi", "اصنع | الحركة | بجرأة | بسرعة | بإتقان | نوي"]), BG({ def: "#c1ff72" }),
    T("bpm", "number", "Beats a minute", "نبضات في الدقيقة", 120, { min: 60, max: 180, step: 1 })],
  draw(m) {
    const x = m.ctx, W = m.W, H = m.H, ws = items(m.p.words).length ? items(m.p.words) : ["nooi"], beat = 60 / Math.max(60, +m.p.bpm || 120), i = Math.floor(m.t / beat), lt = m.t - i * beat, w = ws[i % ws.length], st = i % 6;
    const bgs = KT_BG.map((c, j) => (j === 1 ? String(m.p.accent || c) : c)); x.fillStyle = bgs[i > 0 ? (i - 1) % 6 : st]; x.fillRect(0, 0, W, H);
    // the incoming colour field wipes across from the side (the next word's colour), 15 % of the beat
    const fg = KT_FG[st], rtl = AR.test(w), px0 = Math.min(H * 0.34, (W * 0.84) / Math.max(1.2, [...w].length * 0.56));
    const kIn = at(m, i * beat, { damping: 13, stiffness: 240 }), wipe = ease.easeInOut(cl(lt / (beat * 0.18)));
    x.save(); x.beginPath(); x.rect(rtl ? W * (1 - wipe) : 0, 0, W * wipe, H); x.clip(); x.fillStyle = bgs[st]; x.fillRect(0, 0, W, H);
    const cx = W / 2, cy = H / 2;
    if (st === 0) {   // slam from big with two ghost copies (a motion trail)
      for (let g = 2; g >= 0; g--) { const sg = mix(2.4, 1, cl(kIn - g * 0.12)); x.save(); x.globalAlpha = g ? 0.18 : 1; x.translate(cx, cy); x.scale(sg, sg); text(m, w, 0, 0, { px: px0, weight: 900, color: fg, align: "center" }); x.restore(); }
    } else if (st === 1) {   // a mask that slides up, the word rising inside it
      const k = ease.easeOut(cl(lt / (beat * 0.55))); x.save(); x.beginPath(); x.rect(0, cy - px0 * 0.62, W, px0 * 1.24); x.clip(); text(m, w, cx, cy + (1 - k) * px0 * 1.2, { px: px0, weight: 900, color: fg, align: "center" }); x.restore();
      x.fillStyle = fg; x.fillRect(cx - W * 0.3 * k, cy + px0 * 0.66, W * 0.6 * k, px0 * 0.05);
    } else if (st === 2) {   // squash and stretch: wide, then it springs to its size
      x.save(); x.translate(cx, cy); x.scale(mix(1.9, 1, kIn), mix(0.3, 1, kIn)); text(m, w, 0, 0, { px: px0, weight: 900, color: fg, align: "center" }); x.restore();
    } else if (st === 3) {   // outline draws, then it fills
      x.font = `900 ${px0}px ${FAM}`; x.textAlign = "center"; x.textBaseline = "middle"; x.direction = rtl ? "rtl" : "ltr"; x.lineWidth = Math.max(2, px0 * 0.03); x.strokeStyle = fg;
      const k = cl(lt / (beat * 0.45)); x.setLineDash([px0 * 6 * k, px0 * 6]); x.strokeText(w, cx, cy); x.setLineDash([]);
      const f = cl((lt - beat * 0.4) / (beat * 0.3)); if (f > 0) { x.globalAlpha = f; x.fillStyle = fg; x.fillText(w, cx, cy); }
    } else if (st === 4) {   // split: the top half and the bottom half slide apart, then meet
      const k = 1 - kIn; for (const [y0, dir] of [[0, -1], [cy, 1]] as [number, number][]) { x.save(); x.beginPath(); x.rect(0, y0, W, cy); x.clip(); text(m, w, cx + dir * k * W * 0.3, cy, { px: px0, weight: 900, color: fg, align: "center" }); x.restore(); }
    } else {   // letters drop in one after another (each its own spring)
      const ls = [...w]; if (rtl) { text(m, w, cx, cy - (1 - kIn) * H * 0.3, { px: px0, weight: 900, color: fg, align: "center" }); }
      else { x.font = `900 ${px0}px ${FAM}`; const tw = x.measureText(w).width; let X = cx - tw / 2;
        ls.forEach((ch, j) => { const k = at(m, i * beat + j * 0.035, { damping: 11, stiffness: 260 }), cw = x.measureText(ch).width; text(m, ch, X + cw / 2, cy - (1 - k) * H * 0.45, { px: px0, weight: 900, color: fg, align: "center" }); X += cw; }); }
    }
    x.restore();
    // a thin beat counter in the corner (the reel's rhythm)
    x.fillStyle = hexA(fg === "#0b0b0c" ? "#000000" : "#ffffff", 0.5); for (let b = 0; b < 4; b++) { x.globalAlpha = b === i % 4 ? 1 : 0.35; x.fillRect(W * 0.05 + b * m.u * 0.03, H * 0.93, m.u * 0.02, m.u * 0.006); } x.globalAlpha = 1;
  } };

// ---------------------------------------------------------------- phone app demo
const phone: Template = { id: "pm-phone", en: "Phone app demo", ar: "عرض تطبيق على الهاتف", group: "design", dur: 8,
  fields: [T("app", "text", "App name", "اسم التطبيق", ["nooi", "نوي"]), T("items", "text", "Feed cards (| between)", "بطاقات الصفحة (افصل بـ |)", ["Make a video | Remove the background | Add captions | Export in 4K", "اصنع فيديو | أزل الخلفية | أضف الترجمة | صدّر بدقة 4K"]),
    T("notify", "text", "Notification", "الإشعار", ["Your video is ready", "الفيديو جاهز"]), T("pics", "pics", "Pictures on the cards (up to 4)", "صور البطاقات (حتى 4)", null, { max: 4 }), BG({ def: "#c1ff72" }), THEME("dark")],
  draw(m) {
    const a = String(m.p.accent || "#c1ff72"); bg(m, a); const x = m.ctx, W = m.W, H = m.H, u = m.u, its = items(m.p.items).length ? items(m.p.items) : ["nooi"], ps = Array.isArray(m.p.pics) ? m.p.pics : [], rtl = AR.test(its.join(""));
    const ph = Math.min(H * 0.86, W * 0.9 * 2.05), pw = ph / 2.05, k = at(m, 0, { damping: 17, stiffness: 120 }), X = W / 2 - pw / 2, Y = H / 2 - ph / 2 + (1 - k) * H * 0.4, r = pw * 0.14;
    x.save(); x.globalAlpha = fade(m, 0.3, 0.4); x.translate(W / 2, H / 2); x.rotate((1 - k) * 0.12 + Math.sin(m.t * 0.6) * 0.008); x.translate(-W / 2, -H / 2);
    shadowCard(m, X - pw * 0.035, Y - pw * 0.035, pw * 1.07, ph + pw * 0.07, r * 1.15, "#111214", 1.6); rrect(x, X, Y, pw, ph, r); x.fillStyle = dark(m) ? "#0f1013" : "#f7f6f3"; x.fill();
    x.save(); rrect(x, X, Y, pw, ph, r); x.clip();
    const tapT = m.dur * 0.42, back = m.dur * 0.8, push = ease.easeInOut(cl((m.t - tapT - 0.15) / 0.45)) * (1 - ease.easeInOut(cl((m.t - back) / 0.45)));
    const scroll = ease.easeInOut(cl((m.t - 0.8) / (tapT - 1.1))) * ph * 0.22, cardH = ph * 0.2, top = Y + ph * 0.17;
    // the feed (pushed aside when a card opens)
    x.save(); x.beginPath(); x.rect(X, Y + ph * 0.055, pw, ph * 0.945); x.clip(); x.translate((rtl ? 1 : -1) * push * pw * 0.3, 0); x.globalAlpha *= 1 - push * 0.5;   // under the status bar
    text(m, String(m.p.app), rtl ? X + pw * 0.92 : X + pw * 0.08, Y + ph * 0.11 - scroll, { px: pw * 0.085, weight: 800, color: ink(m), align: rtl ? "right" : "left" });
    for (let i = 0; i < Math.max(4, its.length); i++) { const cy = top + i * (cardH + ph * 0.025) - scroll; if (cy > Y + ph || cy + cardH < Y) continue; const ki = at(m, 0.25 + i * 0.09, { damping: 16, stiffness: 150 });
      x.save(); x.globalAlpha *= ki; x.translate(0, (1 - ki) * ph * 0.06); rrect(x, X + pw * 0.06, cy, pw * 0.88, cardH, pw * 0.05); x.fillStyle = panel(m); x.fill();
      const im = picIm320(ps[i]); const iw = cardH * 0.78, ix = rtl ? X + pw * 0.94 - pw * 0.04 - iw : X + pw * 0.1, iy = cy + cardH * 0.11;
      x.save(); rrect(x, ix, iy, iw, iw, pw * 0.035); x.clip(); if (im) { const s = Math.max(iw / im.naturalWidth, iw / im.naturalHeight); x.drawImage(im, ix + iw / 2 - (im.naturalWidth * s) / 2, iy + iw / 2 - (im.naturalHeight * s) / 2, im.naturalWidth * s, im.naturalHeight * s); }
      else { const g = x.createLinearGradient(ix, iy, ix + iw, iy + iw); g.addColorStop(0, hexA(a, 0.9)); g.addColorStop(1, hexA(i % 2 ? "#3a2bff" : "#ff4f8b", 0.9)); x.fillStyle = g; x.fillRect(ix, iy, iw, iw); } x.restore();
      const tx = rtl ? ix - pw * 0.04 : ix + iw + pw * 0.04; text(m, its[i % its.length], tx, cy + cardH * 0.36, { px: pw * 0.05, weight: 700, color: ink(m), align: rtl ? "right" : "left", maxW: pw * 0.52 });
      x.fillStyle = dark(m) ? "rgba(255,255,255,.14)" : "rgba(0,0,0,.08)"; rrect(x, rtl ? tx - pw * 0.4 : tx, cy + cardH * 0.58, pw * 0.4, cardH * 0.1, cardH * 0.05); x.fill(); x.restore(); }
    x.restore();
    // the opened card (detail screen) slides in
    if (push > 0) { const dx = (rtl ? -1 : 1) * (1 - push) * pw; x.save(); x.translate(dx, 0); x.fillStyle = dark(m) ? "#0f1013" : "#f7f6f3"; x.fillRect(X, Y, pw, ph);
      const im = picIm320(ps[1]); const hh = ph * 0.42; if (im) { const s = Math.max(pw / im.naturalWidth, hh / im.naturalHeight); x.save(); x.beginPath(); x.rect(X, Y, pw, hh); x.clip(); x.drawImage(im, X + pw / 2 - (im.naturalWidth * s) / 2, Y + hh / 2 - (im.naturalHeight * s) / 2, im.naturalWidth * s, im.naturalHeight * s); x.restore(); }
      else { const g = x.createLinearGradient(X, Y, X + pw, Y + hh); g.addColorStop(0, a); g.addColorStop(1, "#3a2bff"); x.fillStyle = g; x.fillRect(X, Y, pw, hh); }
      text(m, its[1 % its.length], rtl ? X + pw * 0.92 : X + pw * 0.08, Y + hh + ph * 0.07, { px: pw * 0.075, weight: 800, color: ink(m), align: rtl ? "right" : "left", maxW: pw * 0.84 });
      for (let j = 0; j < 4; j++) { x.fillStyle = dark(m) ? "rgba(255,255,255,.12)" : "rgba(0,0,0,.07)"; rrect(x, X + pw * 0.08, Y + hh + ph * (0.12 + j * 0.045), pw * (0.84 - (j % 2) * 0.2), ph * 0.022, ph * 0.011); x.fill(); }
      x.fillStyle = a; rrect(x, X + pw * 0.08, Y + ph * 0.86, pw * 0.84, ph * 0.075, ph * 0.0375); x.fill(); text(m, rtl ? "ابدأ" : "Start", X + pw / 2, Y + ph * 0.8975, { px: pw * 0.055, weight: 800, color: "#111214", align: "center" }); x.restore(); }
    // the notification drops from the top
    const nk = at(m, m.dur * 0.6, { damping: 15, stiffness: 170 }) * (1 - ease.easeIn(cl((m.t - m.dur * 0.6 - 1.6) / 0.35)));
    if (nk > 0.001) { const ny = Y + ph * 0.035 + (nk - 1) * ph * 0.14; x.save(); x.shadowColor = "rgba(0,0,0,.35)"; x.shadowBlur = pw * 0.06; rrect(x, X + pw * 0.04, ny, pw * 0.92, ph * 0.085, ph * 0.03); x.fillStyle = dark(m) ? "rgba(40,42,48,.96)" : "rgba(255,255,255,.98)"; x.fill(); x.restore();
      x.fillStyle = a; rrect(x, rtl ? X + pw * 0.84 : X + pw * 0.07, ny + ph * 0.017, ph * 0.05, ph * 0.05, ph * 0.012); x.fill();
      text(m, String(m.p.notify), rtl ? X + pw * 0.81 : X + pw * 0.07 + ph * 0.065, ny + ph * 0.0425, { px: pw * 0.045, weight: 600, color: ink(m), align: rtl ? "right" : "left", maxW: pw * 0.7 }); }
    // the dynamic island and the home bar
    x.fillStyle = "#000"; rrect(x, X + pw * 0.36, Y + ph * 0.015, pw * 0.28, ph * 0.03, ph * 0.015); x.fill(); x.fillStyle = dark(m) ? "rgba(255,255,255,.5)" : "rgba(0,0,0,.35)"; rrect(x, X + pw * 0.34, Y + ph * 0.975, pw * 0.32, ph * 0.007, ph * 0.0035); x.fill();
    x.restore();
    // the finger's tap on the second card
    const fy = top + 1 * (cardH + ph * 0.025) - ph * 0.22 + cardH / 2, fx = X + pw * 0.6, tk = cl((m.t - tapT) / 0.5); if (tk > 0 && tk < 1) { x.fillStyle = hexA("#ffffff", 0.35 * (1 - tk)); x.beginPath(); x.arc(fx, fy, pw * (0.05 + 0.12 * tk), 0, 7); x.fill(); }
    if (m.t > tapT - 0.4 && m.t < tapT + 0.3) { x.fillStyle = "rgba(255,255,255,.55)"; x.beginPath(); x.arc(fx, fy, pw * 0.045, 0, 7); x.fill(); }
    x.restore();
  } };

// ---------------------------------------------------------------- bar chart race
function parseRace(s: unknown): { name: string; v: number[] }[] { return items(s).map((it) => { const ns = it.match(/-?\d+(?:[.,]\d+)?/g) || []; const name = it.replace(/-?\d+(?:[.,]\d+)?/g, "").replace(/[:،,]+/g, " ").trim(); return { name: name || "—", v: ns.map((n) => +n.replace(",", ".")) }; }).filter((r) => r.v.length); }
const race: Template = { id: "pm-race", en: "Bar chart race", ar: "سباق الأعمدة البيانية", group: "design", dur: 9,
  fields: [T("title", "text", "Title", "العنوان", ["Views by city", "المشاهدات حسب المدينة"]), T("items", "text", "Rows: name and values (| between rows)", "الصفوف: الاسم والقيم (افصل بـ |)", ["Riyadh 40 90 160 240 | Dubai 60 110 150 200 | Cairo 30 85 170 210 | Doha 50 70 120 150 | Amman 20 60 90 180", "الرياض 40 90 160 240 | دبي 60 110 150 200 | القاهرة 30 85 170 210 | الدوحة 50 70 120 150 | عمّان 20 60 90 180"]),
    T("periods", "text", "Periods (| between)", "الفترات (افصل بـ |)", "2023 | 2024 | 2025 | 2026"), BG({ def: "#c1ff72" }), THEME("dark")],
  draw(m) {
    const a = String(m.p.accent || "#c1ff72"); bg(m, a); const x = m.ctx, W = m.W, H = m.H, u = m.u, rows = parseRace(m.p.items), per = items(m.p.periods); if (!rows.length) return;
    const nP = Math.max(...rows.map((r) => r.v.length)), run = cl((m.t - 0.6) / (m.dur - 1.6)) * (nP - 1), p0 = Math.floor(run), f = ease.easeInOut(run - p0);
    const val = (r: { v: number[] }) => { const A = r.v[Math.min(p0, r.v.length - 1)], B = r.v[Math.min(p0 + 1, r.v.length - 1)]; return mix(A, B, f); };
    const now = rows.map((r, i) => ({ r, i, v: val(r) })); const order = [...now].sort((p, q) => q.v - p.v); const max = Math.max(1e-6, order[0].v);
    // the place is a soft rank of the values right now (a smooth step per row above it), so rows swap as they overtake, never overlap for long
    const eps = max * 0.025, place = now.map((a0) => now.reduce((s, b0) => s + (b0.i === a0.i ? 0 : 1 / (1 + Math.exp(-(b0.v - a0.v + (b0.i < a0.i ? 1e-6 : -1e-6)) / Math.max(1e-6, eps)))), 0)); const rtl = AR.test(String(m.p.title) + rows.map((r) => r.name).join(""));
    const L = W * 0.08, R = W * 0.92, top = H * 0.2, rowH = Math.min(u * 0.14, (H * 0.66) / rows.length), lw = Math.min(W * 0.24, u * 0.34);
    x.save(); x.globalAlpha = fade(m);
    text(m, String(m.p.title), rtl ? R : L, H * 0.1, { px: u * 0.06, weight: 800, color: ink(m), align: rtl ? "right" : "left", maxW: W * 0.6 });
    const yr = per[Math.min(per.length - 1, Math.round(run))] || String(Math.round(run) + 1); text(m, yr, rtl ? L : R, H * 0.88, { px: u * 0.13, weight: 900, color: hexA(dark(m) ? "#ffffff" : "#000000", 0.14), align: rtl ? "left" : "right" });
    const grow = ease.easeOut(cl(m.t / 0.8));
    now.forEach(({ r, i, v }) => { const Y = top + place[i] * rowH, bw = (R - L - lw) * (v / max) * grow, col = [a, "#7c6cff", "#ff7a59", "#46c2ff", "#ffcb47", "#ff5c8a", "#5be3a1"][i % 7];
      if (rtl) { text(m, r.name, R, Y + rowH * 0.42, { px: rowH * 0.34, weight: 700, color: ink(m), align: "right", maxW: lw - u * 0.02 }); rrect(x, R - lw - bw, Y + rowH * 0.12, bw, rowH * 0.62, rowH * 0.12); x.fillStyle = col; x.fill();
        text(m, Math.round(v).toLocaleString("ar-EG"), R - lw - bw - u * 0.015, Y + rowH * 0.43, { px: rowH * 0.3, weight: 800, color: ink(m), align: "right" }); }
      else { text(m, r.name, L, Y + rowH * 0.42, { px: rowH * 0.34, weight: 700, color: ink(m), align: "left", maxW: lw - u * 0.02 }); rrect(x, L + lw, Y + rowH * 0.12, bw, rowH * 0.62, rowH * 0.12); x.fillStyle = col; x.fill();
        text(m, Math.round(v).toLocaleString("en-US"), L + lw + bw + u * 0.015, Y + rowH * 0.43, { px: rowH * 0.3, weight: 800, color: ink(m), align: "left" }); } });
    x.restore();
  } };

// ---------------------------------------------------------------- a diagram that builds itself
const flow: Template = { id: "pm-flow", en: "Diagram that builds itself", ar: "مخطط يبني نفسه", group: "design", dur: 7,
  fields: [T("title", "text", "Title", "العنوان", ["How it works", "كيف يعمل"]), T("items", "text", "Steps (| between)", "الخطوات (افصل بـ |)", ["Idea | Script | Shoot | Edit | Publish", "الفكرة | النص | التصوير | المونتاج | النشر"]), BG({ def: "#c1ff72" }), THEME("dark")],
  draw(m) {
    const a = String(m.p.accent || "#c1ff72"); bg(m, a); const x = m.ctx, W = m.W, H = m.H, u = m.u, its = items(m.p.items).slice(0, 8), n = Math.max(1, its.length), rtl = AR.test(its.join("") + m.p.title), tall = H > W * 1.1;
    // places: a snake of two rows (wide frames) or a zig-zag column (tall frames)
    const pts: [number, number][] = its.map((_, i) => { if (tall) { const k = n > 1 ? i / (n - 1) : 0.5; return [W * (i % 2 ? 0.68 : 0.32), H * (0.24 + k * 0.62)]; }
      const per = Math.ceil(n / 2), row = i < per ? 0 : 1, j = row ? n - 1 - i : i, cols = row ? n - per : per, k = cols > 1 ? j / (cols - 1) : 0.5; let X = W * (0.16 + k * 0.68); if (rtl) X = W - X; return [X, H * (row ? 0.7 : 0.4)]; });
    const step = (m.dur - 1.5) / n, nodeR = Math.min(u * 0.075, (tall ? H : W) / (n * 3.2));
    x.save(); x.globalAlpha = fade(m);
    text(m, String(m.p.title), W / 2, H * 0.12, { px: u * 0.06, weight: 800, color: ink(m), align: "center", maxW: W * 0.86 });
    // connectors: a line that draws from one node to the next, then dots that keep running along it
    for (let i = 0; i < n - 1; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], k = ease.easeInOut(cl((m.t - 0.4 - i * step - step * 0.45) / (step * 0.6))); if (k <= 0) continue;
      const mx2 = (x0 + x1) / 2, my2 = (y0 + y1) / 2 + (y0 === y1 ? -u * 0.06 : 0); const P = (q: number): [number, number] => [(1 - q) * (1 - q) * x0 + 2 * (1 - q) * q * mx2 + q * q * x1, (1 - q) * (1 - q) * y0 + 2 * (1 - q) * q * my2 + q * q * y1];
      x.strokeStyle = hexA(a, 0.55); x.lineWidth = u * 0.006; x.setLineDash([u * 0.014, u * 0.012]); x.lineDashOffset = -m.t * u * 0.08; x.beginPath(); x.moveTo(x0, y0); for (let q = 0.02; q <= k + 1e-6; q += 0.02) x.lineTo(...P(Math.min(q, k))); x.stroke(); x.setLineDash([]);
      if (k >= 1) for (let d = 0; d < 2; d++) { const q = ((m.t * 0.45 + d * 0.5 + i * 0.13) % 1); const [px, py] = P(q); x.fillStyle = a; x.beginPath(); x.arc(px, py, u * 0.008, 0, 7); x.fill(); }
      else { const [px, py] = P(k); x.fillStyle = a; x.beginPath(); x.arc(px, py, u * 0.011, 0, 7); x.fill(); } }
    // nodes: pop in on a spring with their number, a pulse goes round once all are in
    const all = 0.4 + n * step, pulse = m.t > all ? Math.floor((m.t - all) / 0.4) % n : -1;
    its.forEach((s, i) => { const [X, Y] = pts[i], k = at(m, 0.4 + i * step, { damping: 12, stiffness: 190 }); if (k <= 0.001) return; const hot = i === pulse;
      x.save(); x.translate(X, Y); x.scale(k, k); x.shadowColor = hexA(a, hot ? 0.8 : 0.35); x.shadowBlur = u * (hot ? 0.06 : 0.03); x.beginPath(); x.arc(0, 0, nodeR, 0, 7); x.fillStyle = panel(m); x.fill(); x.shadowColor = "transparent";
      x.lineWidth = u * 0.006; x.strokeStyle = a; x.stroke(); text(m, String(i + 1), 0, 0, { px: nodeR * 0.8, weight: 900, color: a, align: "center" }); x.restore();
      const lk = cl((m.t - 0.55 - i * step) / 0.35); x.globalAlpha = fade(m) * lk; text(m, s, X, Y + nodeR + u * 0.045 + (1 - lk) * u * 0.02, { px: u * 0.038, weight: 700, color: ink(m), align: "center", maxW: tall ? W * 0.5 : (W * 0.8) / Math.ceil(n / 2) }); x.globalAlpha = fade(m); });
    x.restore();
  } };

// ---------------------------------------------------------------- particles that form a word
const SAMPLES = new Map<string, Float32Array>();
function targets(s: string, W: number, H: number, n: number): Float32Array {
  const key = s + "|" + Math.round(W) + "|" + Math.round(H) + "|" + n; const hit = SAMPLES.get(key); if (hit) return hit;
  const w = 320, h = Math.max(40, Math.round((w * H) / W)), cv = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(w, h) : Object.assign(document.createElement("canvas"), { width: w, height: h });
  const g = (cv as OffscreenCanvas).getContext("2d") as OffscreenCanvasRenderingContext2D; let px = Math.min(h * 0.42, (w * 0.86) / Math.max(1.5, [...s].length * 0.6));
  g.font = `900 ${px}px ${FAM}`; const tw = g.measureText(s).width; if (tw > w * 0.9) { px *= (w * 0.9) / tw; g.font = `900 ${px}px ${FAM}`; }
  g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle"; g.direction = AR.test(s) ? "rtl" : "ltr"; g.fillText(s, w / 2, h / 2);
  const d = g.getImageData(0, 0, w, h).data, on: number[] = []; for (let y = 0; y < h; y += 2) for (let xx = 0; xx < w; xx += 2) if (d[(y * w + xx) * 4 + 3] > 128) on.push(xx / w, y / h);
  const out = new Float32Array(n * 2); const m0 = on.length / 2 || 1; for (let i = 0; i < n; i++) { const j = Math.floor(rnd(i, 7) * m0) * 2; out[i * 2] = on[j] ?? 0.5; out[i * 2 + 1] = on[j + 1] ?? 0.5; }
  if (SAMPLES.size > 24) SAMPLES.clear(); SAMPLES.set(key, out); return out;
}
const particles: Template = { id: "pm-particles", en: "Particles form your word", ar: "جزيئات تشكّل كلمتك", group: "design", dur: 6,
  fields: [T("text", "text", "Word", "الكلمة", ["nooi", "نوي"]), BG({ def: "#c1ff72" }), T("accent2", "color", "Second colour", "اللون الثاني", "#5b6bff"), THEME("dark")],
  draw(m) {
    const a = String(m.p.accent || "#c1ff72"), b = String(m.p.accent2 || "#5b6bff"); bg(m, a); const x = m.ctx, W = m.W, H = m.H, u = m.u, N = 900, tg = targets(String(m.p.text || "nooi"), W, H, N);
    const form = ease.easeInOut(cl((m.t - 0.4) / 1.8)), burst = ease.easeIn(cl((m.t - (m.dur - 1.3)) / 1.1)), r0 = Math.max(1, u * 0.0042);
    x.save(); x.globalCompositeOperation = dark(m) || m.p.theme === "none" ? "lighter" : "source-over";
    for (let i = 0; i < N; i++) {
      const sx = rnd(i, 1) * W, sy = rnd(i, 2) * H, sw = m.t * (0.25 + rnd(i, 3) * 0.6) + rnd(i, 4) * 6.28, swr = u * (0.05 + rnd(i, 5) * 0.12);
      const fx = sx + Math.cos(sw) * swr, fy = sy + Math.sin(sw * 1.3) * swr;   // drifting, before
      const tx = tg[i * 2] * W + Math.sin(m.t * 3 + i) * u * 0.002, ty = tg[i * 2 + 1] * H + Math.cos(m.t * 2.6 + i) * u * 0.002;   // in the word, shimmering
      const ki = cl(form * 1.25 - rnd(i, 6) * 0.25), ang = rnd(i, 8) * 6.28, far = burst * u * (0.4 + rnd(i, 9) * 0.9);
      const X = mix(fx, tx, ki) + Math.cos(ang) * far, Y = mix(fy, ty, ki) + Math.sin(ang) * far;
      x.globalAlpha = (0.35 + 0.65 * ki) * (1 - burst * 0.9) * cl(m.t / 0.4); x.fillStyle = rnd(i, 10) < 0.5 ? a : b; x.beginPath(); x.arc(X, Y, r0 * (0.6 + rnd(i, 11)), 0, 6.283); x.fill();
    }
    x.restore();
  } };

// ---------------------------------------------------------------- photos thrown onto a stack
const photos: Template = { id: "pm-photos", en: "Photos land on a stack", ar: "صور تهبط على كومة", group: "design", dur: 6,
  fields: [T("pics", "pics", "Pictures (up to 6)", "الصور (حتى 6)", null, { max: 6 }), T("caption", "text", "Caption", "التعليق", ["Summer 2026", "صيف 2026"]), BG({ def: "#c1ff72" }), THEME("light")],
  draw(m) {
    const a = String(m.p.accent || "#c1ff72"); bg(m, a); const x = m.ctx, W = m.W, H = m.H, u = m.u, ps = Array.isArray(m.p.pics) && m.p.pics.length ? m.p.pics : [null, null, null, null, null], n = Math.min(6, ps.length);
    const pw = Math.min(W * 0.62, u * 0.62, (H * 0.74) / 1.18), phh = pw * 1.18, step = Math.min(0.55, (m.dur - 2.4) / n), zoom = ease.easeInOut(cl((m.t - (m.dur - 1.6)) / 1.1));
    x.save(); x.globalAlpha = fade(m, 0.2, 0.35);
    for (let i = 0; i < n; i++) { const t0 = 0.2 + i * step, k = at(m, t0, { damping: 16, stiffness: 130 }); if (k <= 0.001) continue;
      const fromL = i % 2 === 0, sx = fromL ? -W * 0.6 : W * 1.6, sy = H * (0.2 + rnd(i, 3) * 0.6), ex = W / 2 + (rnd(i, 1) - 0.5) * u * 0.08, ey = H / 2 + (rnd(i, 2) - 0.5) * u * 0.06;
      const rot = mix(fromL ? -0.9 : 0.9, (rnd(i, 4) - 0.5) * 0.22, k), top = i === n - 1, zk = top ? zoom : 0;
      const X = mix(sx, ex, k), Y = mix(sy, ey, k), S = 1 + 0.15 * (1 - k) + zk * (Math.max(W / pw, H / phh) * 1.05 - 1);
      x.save(); x.translate(mix(X, W / 2, zk), mix(Y, H / 2, zk)); x.rotate(rot * (1 - zk)); x.scale(S, S);
      const bw2 = pw * 0.05 * (1 - zk); x.shadowColor = "rgba(0,0,0,.35)"; x.shadowBlur = u * 0.04 * (1 - zk); x.shadowOffsetY = u * 0.015; x.fillStyle = "#fbfaf7"; x.fillRect(-pw / 2, -phh / 2, pw, phh); x.shadowColor = "transparent";
      const iw = pw - bw2 * 2, ih = phh - bw2 - pw * 0.2 * (1 - zk), ix = -pw / 2 + bw2, iy = -phh / 2 + bw2, im = picIm320(ps[i]);
      x.save(); x.beginPath(); x.rect(ix, iy, iw, ih); x.clip(); if (im) { const s = Math.max(iw / im.naturalWidth, ih / im.naturalHeight); x.drawImage(im, ix + iw / 2 - (im.naturalWidth * s) / 2, iy + ih / 2 - (im.naturalHeight * s) / 2, im.naturalWidth * s, im.naturalHeight * s); }
      else { const g = x.createLinearGradient(ix, iy, ix + iw, iy + ih); g.addColorStop(0, ["#ffb46b", "#7cc6ff", "#c1ff72", "#ff8fb1", "#b49bff", "#ffd86b"][i % 6]); g.addColorStop(1, ["#ff5c8a", "#3a2bff", "#18a058", "#ff6a00", "#3a2bff", "#ff4f2b"][i % 6]); x.fillStyle = g; x.fillRect(ix, iy, iw, ih); } x.restore();
      if (top && zk < 0.5) text(m, String(m.p.caption), 0, phh / 2 - pw * 0.11, { px: pw * 0.075, weight: 700, color: "#222", align: "center", fam: '"Caveat","Segoe Print","Cairo",cursive', maxW: pw * 0.86 });
      x.restore(); }
    x.restore();
  } };

// ---------------------------------------------------------------- a code editor that types, runs and answers
const KW = /^(?:const|let|var|function|return|await|async|import|from|export|if|else|for|while|new|class|def|print|true|false|null)$/;
function tokens(line: string): [string, string][] {
  const out: [string, string][] = []; const re = /(\/\/.*$|#.*$)|("[^"]*"?|'[^']*'?|`[^`]*`?)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_$][\w$]*)|(\s+)|([^\sA-Za-z_$\d"'`]+)/g; let mt: RegExpExecArray | null;
  while ((mt = re.exec(line))) { if (mt[1]) out.push([mt[1], "c"]); else if (mt[2]) out.push([mt[2], "s"]); else if (mt[3]) out.push([mt[3], "n"]); else if (mt[4]) out.push([mt[4], KW.test(mt[4]) ? "k" : line[re.lastIndex] === "(" ? "f" : "i"]); else out.push([mt[0], "p"]); }
  return out;
}
const SYN: Record<string, string> = { c: "#6b7280", s: "#c1ff72", n: "#ffb86b", k: "#ff6ac1", f: "#7cc6ff", i: "#e8e6e1", p: "#a3a7b0" };
const code: Template = { id: "pm-code", en: "Code that types and runs", ar: "كود يُكتب ويعمل", group: "design", dur: 8,
  fields: [T("file", "text", "File name", "اسم الملف", "make.js"), T("code", "text", "Code lines (| between)", "أسطر الكود (افصل بـ |)", 'import { nooi } from "nooi" | const film = await nooi.make("A launch video") | film.addMusic("upbeat") | await film.export({ res: "4K" })'),
    T("out", "text", "What it prints (| between)", "ما يطبعه (افصل بـ |)", ["Rendering 120 frames… | ✓ Ready in 3.2s", "جارٍ التصيير… | ✓ جاهز خلال 3.2 ث"]), BG({ def: "#c1ff72" }), THEME("dark")],
  draw(m) {
    const a = String(m.p.accent || "#c1ff72"); bg(m, a); const x = m.ctx, W = m.W, H = m.H, u = m.u, lines = items(m.p.code), outs = items(m.p.out);
    const ew = Math.min(W * 0.9, u * 1.5), eh = Math.min(H * 0.78, ew * 0.72), X = W / 2 - ew / 2, k0 = at(m, 0, { damping: 18, stiffness: 140 }), Y = H / 2 - eh / 2 + (1 - k0) * H * 0.15;
    x.save(); x.globalAlpha = fade(m) * k0;
    shadowCard(m, X, Y, ew, eh, u * 0.025, "#0e0f12", 1.5); x.fillStyle = "#16181c"; rrect(x, X, Y, ew, eh * 0.09, u * 0.025); x.fill(); x.fillRect(X, Y + eh * 0.05, ew, eh * 0.04);
    ["#ff5f57", "#febc2e", "#28c840"].forEach((c, i) => { x.fillStyle = c; x.beginPath(); x.arc(X + ew * 0.035 + i * ew * 0.03, Y + eh * 0.045, eh * 0.014, 0, 7); x.fill(); });
    x.fillStyle = "#0e0f12"; rrect(x, X + ew * 0.13, Y + eh * 0.018, ew * 0.2, eh * 0.072, u * 0.01); x.fill(); text(m, String(m.p.file), X + ew * 0.23, Y + eh * 0.054, { px: eh * 0.034, weight: 600, color: "#c9cbd0", align: "center", fam: "ui-monospace,Menlo,Consolas,monospace", maxW: ew * 0.18 });
    // typing: characters appear at a steady pace across the first 55 % of the film (pauses at line ends)
    const total = lines.reduce((s, l) => s + l.length + 6, 0), typed = Math.floor(cl((m.t - 0.5) / (m.dur * 0.55)) * total), lh = Math.min(eh * 0.1, (eh * 0.55) / Math.max(3, lines.length)), fs = Math.min(lh * 0.62, (ew * 0.9) / Math.max(20, ...lines.map((l) => l.length)) / 0.6), mono = "ui-monospace,SFMono-Regular,Menlo,Consolas,monospace";
    let left = typed, cy = 0, cxp = 0; x.save(); x.beginPath(); x.rect(X, Y + eh * 0.09, ew, eh * 0.91); x.clip();
    lines.forEach((ln, i) => { const Yl = Y + eh * 0.16 + i * lh; text(m, String(i + 1), X + ew * 0.045, Yl, { px: fs * 0.85, weight: 500, color: "#4b5060", align: "right", fam: mono });
      const shown = ln.slice(0, Math.max(0, Math.min(ln.length, left))); left -= ln.length + 6; let cx2 = X + ew * 0.07; x.font = `500 ${fs}px ${mono}`; x.textAlign = "left"; x.textBaseline = "middle"; x.direction = "ltr";
      for (const [tk, ty] of tokens(shown)) { x.fillStyle = SYN[ty]; x.fillText(tk, cx2, Yl); cx2 += x.measureText(tk).width; }
      if (shown.length < ln.length || (i === lines.length - 1)) { if (cy === 0 && (shown.length < ln.length || i === lines.length - 1)) { cy = Yl; cxp = cx2; } } });
    if (cy && Math.floor(m.t * 2.5) % 2 === 0 && m.t < m.dur * 0.62 + 0.5) { x.fillStyle = a; x.fillRect(cxp + 1, cy - fs * 0.6, Math.max(2, fs * 0.09), fs * 1.2); }
    x.restore();
    // run: the button is pressed, a terminal slides up with the output
    const runT = 0.5 + m.dur * 0.58, rk = cl((m.t - runT) / 0.15), bx = X + ew * 0.86, by = Y + eh * 0.045; x.fillStyle = a; rrect(x, bx - ew * 0.055, by - eh * 0.03, ew * 0.11, eh * 0.06, eh * 0.03); x.fill(); text(m, "▶ Run", bx, by, { px: eh * 0.03, weight: 800, color: "#111214", align: "center" });
    if (rk > 0 && rk < 1) ring(m, bx, by, rk, a);
    const tk2 = ease.easeOut(cl((m.t - runT - 0.15) / 0.45)); if (tk2 > 0) { const th = eh * 0.32, ty = Y + eh - th * tk2; x.fillStyle = "#0a0b0d"; x.fillRect(X, ty, ew, th); x.fillStyle = "#24272e"; x.fillRect(X, ty, ew, Math.max(1, eh * 0.004));
      text(m, "TERMINAL", X + ew * 0.035, ty + th * 0.14, { px: eh * 0.034, weight: 700, color: "#6b7280", fam: mono });
      outs.forEach((o, j) => { const ok = cl((m.t - runT - 0.6 - j * 0.6) / 0.2); if (ok <= 0) return; x.globalAlpha = fade(m) * ok; text(m, "› " + o, X + ew * 0.035, ty + th * (0.38 + j * 0.2), { px: fs * 0.95, weight: 500, color: /✓|done|ready|جاهز|تم/i.test(o) ? a : "#c9cbd0", fam: mono, maxW: ew * 0.9 }); x.globalAlpha = fade(m); }); }
    x.restore();
  } };

export const DESIGN325: Template[] = [morphUI, kinetic, phone, race, flow, particles, photos, code];
