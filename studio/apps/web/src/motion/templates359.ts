// (v359) Two looks from the owner's reference videos, drawn here (our own code — no frames or artwork copied):
//  • "Mask slide" — strips of other faces slide in over a face, each showing the same part of its own picture (eyes over the eyes,
//    the mouth over the mouth), with hand-written words appearing between them; on a soft green-grey tint or in natural colour.
//    With no base picture it sits over the video, so the strips slide over the clip's own face.
//  • "AI edit in action" — an editing timeline under the picture: the playhead runs, an AI card rises with the change being typed,
//    the pointer presses Generate, the card turns into a glowing block that lands on the track as a new layer, and the picture
//    flashes where the change begins. For showing an AI edit (location, outfit, light, a new view, a camera move) as it happens.
import { Motion as M } from "@nooi/editor-core";
import { T, cl, ease, rrect, sp, text, type MCtx, type Template } from "./kit";
import { picIm320 } from "./pics";
import { K9 } from "./templates9";

const W8 = (s: unknown) => String(s || "").split(/[,،|]/).map((x) => x.trim()).filter(Boolean);
const SCRIPT = '"Caveat","Great Vibes","Aref Ruqaa",cursive';
/** a picture drawn to cover the frame (the same mapping for every picture, so the same part of each lines up) */
function coverRect(im: HTMLImageElement, W: number, H: number) { const k = Math.max(W / im.naturalWidth, H / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k; return { X: (W - w) / 2, Y: (H - h) / 2, w, h }; }
const TINT: Record<string, string> = { mono: "grayscale(1) sepia(.25) hue-rotate(95deg) saturate(.55) contrast(1.08)", natural: "none", bw: "grayscale(1) contrast(1.12)" };

/** hand-written words: the pen runs along the word (a soft front), as the text titles' "Written by hand" */
function written(m: MCtx, s: string, X0: number, Y: number, px0: number, k: number, color: string) {
  const x = m.ctx; if (k <= 0) return; x.save(); x.font = `400 ${px0}px ${SCRIPT}`; let w = x.measureText(s).width, px = px0; const rtl = /[؀-ۿ]/.test(s);
  // (v359) the word stays inside the frame: smaller when it is wider than 86 % of it, moved in from an edge
  if (w > m.W * 0.86) { px = px0 * (m.W * 0.86) / w; x.font = `400 ${px}px ${SCRIPT}`; w = x.measureText(s).width; }
  const X = Math.max(w / 2 + m.W * 0.05, Math.min(m.W - w / 2 - m.W * 0.05, X0));
  x.beginPath(); const cut = w * cl(k); if (rtl) x.rect(X + w / 2 - cut, Y - px, cut + 2, px * 2); else x.rect(X - w / 2 - 2, Y - px, cut + 2, px * 2); x.clip();
  x.fillStyle = color; x.textAlign = "center"; x.textBaseline = "middle"; x.direction = rtl ? "rtl" : "ltr"; x.fillText(s, X, Y); x.restore();
}

const maskSlide: Template = { id: "mk-slide", en: "Mask slide (faces in strips)", ar: "قناع منزلق (وجوه في شرائح)", group: "collage", dur: 6,
  fields: [T("pics", "pics", "Faces (the first is the base; empty = over the video)", "الوجوه (الأولى هي الأساس؛ فارغ = فوق الفيديو)", []),
    T("tint", "select", "Colour", "اللون", "mono", { options: [["mono", "Soft green-grey", "رمادي مخضر ناعم"], ["natural", "Natural", "طبيعي"], ["bw", "Black & white", "أبيض وأسود"]] }),
    T("count", "number", "Strips at once", "الشرائح معاً", 3, { min: 1, max: 6, step: 1 }), T("pace", "number", "Pace (s per strip)", "الإيقاع (ث لكل شريحة)", 0.45, { min: 0.15, max: 2, step: 0.05 }),
    T("cx", "number", "Face across", "الوجه أفقياً", 0.5, { min: 0, max: 1, step: 0.01 }), T("cy", "number", "Face down", "الوجه عمودياً", 0.45, { min: 0, max: 1, step: 0.01 }),
    T("words", "text", "Hand-written words (comma between)", "كلمات بخط اليد (بينها فاصلة)", ["parallel lives, another life, one take", "حياة موازية، حياة أخرى، لقطة واحدة"]), T("ink", "color", "Words colour", "لون الكلمات", "#111111")],
  draw(m) {
    const x = m.ctx, W = m.W, H = m.H, u = m.u, ids = Array.isArray(m.p.pics) ? (m.p.pics as string[]) : [], ims = ids.map((id) => picIm320(id)), base = ims[0], others = ims.slice(base ? 1 : 0).filter(Boolean) as HTMLImageElement[];
    const tint = TINT[String(m.p.tint)] || "none", k0 = cl(m.t / 0.35) * cl((m.dur - m.t) / 0.35);
    if (base) { const r = coverRect(base, W, H); x.save(); x.globalAlpha = k0; x.filter = tint; x.drawImage(base, r.X, r.Y, r.w, r.h); x.restore(); }
    const pace = Math.max(0.15, +m.p.pace || 0.45), n = Math.max(1, Math.round(+m.p.count || 3)), cx = (+m.p.cx || 0.5) * W, cy = (+m.p.cy || 0.45) * H, life = pace * n * 1.6;
    const first = Math.max(0, Math.floor((m.t - life) / pace)), last = Math.floor(m.t / pace);
    for (let i = first; i <= last; i++) {
      const t0 = i * pace, lt = m.t - t0; if (lt < 0 || lt > life || t0 > m.dur - 0.2) continue;
      const r = (s: string) => M.random("mk" + s + i), horiz = r("o") < 0.72, fromL = r("d") < 0.5;
      const bw = horiz ? W * (0.32 + r("w") * 0.5) : W * (0.12 + r("w") * 0.16), bh = horiz ? H * (0.07 + r("h") * 0.11) : H * (0.35 + r("h") * 0.4);
      const bx = cx + (r("x") - 0.5) * W * 0.36 - bw / 2, by = cy + (r("y") - 0.5) * H * 0.55 - bh / 2;
      const kin = ease.easeOut(cl(lt / 0.22)), kout = ease.easeIn(cl((lt - (life - 0.22)) / 0.22)), dx = (1 - kin) * (fromL ? -1 : 1) * W * 0.35 + kout * (fromL ? 1 : -1) * W * 0.35;
      const vis = Math.min(1, lt / 0.06) * (1 - kout * 0.2);
      x.save(); x.globalAlpha = vis * Math.min(1, k0 * 2 + 0.2); x.beginPath(); x.rect(bx, by, bw, bh); x.clip(); x.translate(dx, 0);
      const im = others.length ? others[i % others.length] : null;
      if (im) { const rc = coverRect(im, W, H); x.filter = tint; x.drawImage(im, rc.X, rc.Y, rc.w, rc.h); x.filter = "none"; }
      else { const g = x.createLinearGradient(bx, by, bx + bw, by + bh); g.addColorStop(0, "rgba(220,228,222,.9)"); g.addColorStop(1, "rgba(150,165,158,.85)"); x.fillStyle = g; x.fillRect(bx, by, bw, bh); }
      x.restore();
      x.save(); x.globalAlpha = vis * 0.85; x.strokeStyle = "rgba(255,255,255,.9)"; x.lineWidth = Math.max(1, u * 0.0025); x.strokeRect(bx + dx, by, bw, bh); x.restore();
    }
    const ws = W8(m.p.words);
    if (ws.length) { const slot = Math.max(1.1, m.dur / ws.length), j = Math.min(ws.length - 1, Math.floor(m.t / slot)), lt = m.t - j * slot, r = (s: string) => M.random("mkw" + s + j);
      const X = W * (0.18 + r("x") * 0.64), Y = H * (0.2 + r("y") * 0.65), fade = cl((slot - lt) / 0.25);
      x.save(); x.globalAlpha = fade * k0; written(m, ws[j], X, Y, u * 0.075, cl(lt / 0.7), String(m.p.ink || "#111")); x.restore(); }
  } };

const aiEdit: Template = { id: "pr-aiedit", en: "AI edit in action (timeline)", ar: "تعديل بالذكاء أثناء العمل (خط زمني)", group: "promo", dur: 4.5,
  fields: [T("title", "text", "The tool", "الأداة", ["Change location", "تغيير المكان"]), T("prompt", "text", "The change", "التغيير", ["A Paris apartment with the Eiffel Tower in the window", "شقة في باريس وبرج إيفل في النافذة"]),
    T("button", "text", "Button", "الزر", ["Generate", "إنشاء"]), T("pics", "pics", "Clip frames on the track", "إطارات المقطع على المسار", []), T("accent", "color", "Accent", "اللون المميز", "#d9f43b"),
    T("flash", "bool", "Flash where the change begins", "وميض عند بداية التغيير", true), T("top", "number", "Timeline starts at (share of the height)", "يبدأ الخط الزمني عند (من الارتفاع)", 0.62, { min: 0.35, max: 0.85, step: 0.01 })],
  draw(m) {
    const x = m.ctx, W = m.W, H = m.H, u = m.u, a = String(m.p.accent || "#d9f43b"), rtl = K9.isAr(m.p.title, m.p.prompt), top = H * cl(+m.p.top || 0.62, 0.3, 0.9), k = K9.life9(m, 0.3, 0.3);
    const ids = Array.isArray(m.p.pics) ? (m.p.pics as string[]) : [];
    // the timeline panel
    x.save(); x.globalAlpha = k; x.fillStyle = "rgba(8,9,11,.94)"; x.fillRect(0, top, W, H - top);
    const pad = W * 0.04, rows = 3, rh = (H - top) * 0.13, gap = rh * 0.45, y0 = top + (H - top) * 0.24;
    const ph = pad + (W - pad * 2) * (0.35 + 0.25 * cl(m.t / m.dur));
    for (let r = 0; r < rows; r++) { const y = y0 + r * (rh + gap); x.fillStyle = "rgba(255,255,255,.05)"; rrect(x, pad, y, W - pad * 2, rh, rh * 0.25); x.fill(); }
    // the clip strip (bottom row): frames from your pictures, or soft blocks
    const sy = y0 + 2 * (rh + gap), fw = rh * 1.6, nf = Math.ceil((W - pad * 2) / fw);
    for (let i = 0; i < nf; i++) { const fx = pad + i * fw; if (ids.length) K9.pic(m, ids[i % ids.length], fx + 1, sy + 1, fw - 2, rh - 2, rh * 0.12, i); else { x.fillStyle = i % 2 ? "rgba(120,120,128,.55)" : "rgba(95,95,104,.55)"; rrect(x, fx + 1, sy + 1, fw - 2, rh - 2, rh * 0.12); x.fill(); } }
    // the time pill and the playhead
    const secs = Math.floor(8 + m.t * 2), pill = `00:${String(secs).padStart(2, "0")}`; x.fillStyle = "#f2f2ef"; rrect(x, ph - u * 0.045, top + (H - top) * 0.06, u * 0.09, u * 0.035, u * 0.017); x.fill();
    text(m, pill, ph, top + (H - top) * 0.06 + u * 0.0175, { px: u * 0.022, weight: 700, color: "#111", align: "center" });
    x.fillStyle = "#f2f2ef"; x.fillRect(ph - 1, top + (H - top) * 0.06 + u * 0.035, 2, H - top);
    // the AI card
    const cin = sp(m, Math.round(m.fps * 0.35), { damping: 15, stiffness: 150 }), clickT = 2.35, land = cl((m.t - clickT - 0.2) / 0.55), cw = Math.min(W * 0.62, u * 0.95), chh = u * 0.32;
    const cX = rtl ? W - pad - cw : pad + W * 0.08, cY = top - chh * 0.55 + (1 - cin) * u * 0.2;
    if (m.t > 0.35 && land < 1) {
      const shrink = ease.easeInOut(land), w2 = cw * (1 - shrink * 0.72), h2 = chh * (1 - shrink * 0.75), tx = ph - w2 / 2, ty = y0 - rh * 0.2;
      const X = cX + (tx - cX) * shrink, Y = cY + (ty - cY) * shrink;
      x.save(); x.globalAlpha = k * cl(cin * 1.5);
      if (shrink > 0) { x.shadowColor = a; x.shadowBlur = u * 0.08 * shrink; }
      K9.card(m, X, Y, w2, h2, u * 0.03, shrink > 0.15 ? a : "rgba(24,26,30,.97)"); x.restore();
      if (shrink < 0.15) {
        x.save(); x.globalAlpha = k * cl(cin * 1.5) * (1 - shrink / 0.15);
        const ix = rtl ? X + cw - u * 0.05 : X + u * 0.05, al = rtl ? "right" : "left";
        text(m, String(m.p.title || ""), ix, Y + chh * 0.15, { px: u * 0.032, weight: 700, color: "#f5f5f2", align: al as CanvasTextAlign, maxW: cw * 0.7 });
        const sw = rtl ? X + u * 0.05 : X + cw - u * 0.11; x.fillStyle = a; rrect(x, sw, Y + chh * 0.1, u * 0.06, u * 0.032, u * 0.016); x.fill(); x.fillStyle = "#111"; x.beginPath(); x.arc(sw + u * 0.044, Y + chh * 0.1 + u * 0.016, u * 0.012, 0, 7); x.fill();
        const pr = String(m.p.prompt || ""), nch = Math.round(cl((m.t - 0.7) / 1.1) * [...pr].length);
        text(m, [...pr].slice(0, nch).join(""), ix, Y + chh * 0.42, { px: u * 0.026, weight: 500, color: "rgba(245,245,242,.75)", align: al as CanvasTextAlign, maxW: cw - u * 0.1 });
        const press = cl(1 - Math.abs(m.t - clickT) / 0.12), bY = Y + chh * 0.62, bH = chh * 0.28, glowB = 0.5 + 0.5 * Math.sin(m.t * 5);
        x.save(); x.shadowColor = a; x.shadowBlur = u * (0.02 + 0.03 * glowB); x.fillStyle = a; rrect(x, X + u * 0.04 + press * u * 0.006, bY + press * u * 0.004, cw - u * 0.08 - press * u * 0.012, bH - press * u * 0.008, u * 0.02); x.fill(); x.restore();
        text(m, String(m.p.button || "Generate") + " ✦", X + cw / 2, bY + bH / 2, { px: u * 0.03, weight: 800, color: "#111", align: "center" });
        // the pointer glides to the button and presses it
        const pt = K9.glide(cl((m.t - 1.3) / 0.95), [W * 0.86, H * 0.97], [X + cw * 0.62, bY + bH * 0.55]); K9.pointer(m, pt[0], pt[1], press);
        K9.ripple(m, X + cw * 0.62, bY + bH * 0.55, cl((m.t - clickT) / 0.5), a);
        x.restore();
      }
    }
    // the new layer on the top track, with its label
    if (land >= 1) { const lw = (W - pad * 2) * 0.42, lx = ph - lw * 0.1; x.save(); x.globalAlpha = k; x.fillStyle = "#f2f2ef"; rrect(x, lx, y0, lw, rh, rh * 0.25); x.fill();
      text(m, "✦ " + String(m.p.title || ""), lx + u * 0.02, y0 + rh / 2, { px: rh * 0.45, weight: 700, color: "#111", align: "left", maxW: lw - u * 0.04 }); x.restore(); }
    x.restore();
    // the flash where the change begins (over the picture only)
    if (m.p.flash) { const f = cl(1 - Math.abs(m.t - (clickT + 0.75)) / 0.18); if (f > 0) { x.save(); x.globalAlpha = f * 0.8 * k; const g = x.createLinearGradient(0, 0, 0, top); g.addColorStop(0, "rgba(255,255,255,.9)"); g.addColorStop(1, "rgba(255,255,255,.4)"); x.fillStyle = g; x.fillRect(0, 0, W, top); x.restore(); } }
  } };

export const EDIT359: Template[] = [maskSlide, aiEdit];
