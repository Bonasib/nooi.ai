// Titles drawn with the browser's own text engine (correct Arabic shaping, right-to-left, mixed scripts), one canvas per text clip.
import { revealAt, revealUnits } from "@nooi/editor-core";
import type { Reveal360 } from "@nooi/editor-core";
import type { TextClip } from "@nooi/editor-core";
import { FONTS } from "@nooi/editor-core";

/** is the first letter with a direction (Latin, Greek, Cyrillic … or Hebrew, Arabic, Syriac, Thaana, N'Ko) a right-to-left one? */
export function firstStrongRtl(t: string): boolean { const m = /[A-Za-z\u00C0-\u024F\u0370-\u03FF\u0400-\u04FF\u0900-\u0DFF\u0E00-\u0E7F\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]|[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/.exec(t); return !!m && /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/.test(m[0]); }
const AR = /[֐-ࣿיִ-﷿ﹰ-﻿]/;
const FALLBACK = '"IBM Plex Sans Arabic","Noto Sans Arabic","Geist",system-ui,sans-serif';
export interface TextLook { opacity: number; dx: number; dy: number; scale: number; blur: number; chars: number; rot: number; track: number; words?: number; write?: number }   // (v359) write: the hand-writing reveal (0 → 1)   // (v334) track: extra letter spacing (em); words: the words-rise progress

// how the in / out animations change the text at `local` seconds
export function textLook(c: TextClip, local: number): TextLook {
  const L: TextLook = { opacity: 1, dx: 0, dy: 0, scale: 1, blur: 0, chars: Infinity, rot: 0, track: 0 };
  const kin = c.animIn.dur > 0 ? Math.min(1, Math.max(0, local / c.animIn.dur)) : 1;
  const kout = c.animOut.dur > 0 ? Math.min(1, Math.max(0, (c.dur - local) / c.animOut.dur)) : 1;
  const ease = (k: number) => 1 - Math.pow(1 - k, 3);
  const apply = (type: string, k: number, out: boolean) => {
    const e = ease(k);
    switch (type) {
      case "fade": L.opacity *= e; break;
      case "pop": L.scale *= 0.6 + 0.4 * e + (out ? 0 : Math.sin(e * Math.PI) * 0.08); L.opacity *= Math.min(1, k * 3); break;
      case "slideUp": L.dy += (1 - e) * (out ? -0.08 : 0.08); L.opacity *= e; break;
      case "slideDown": L.dy += (1 - e) * (out ? 0.08 : -0.08); L.opacity *= e; break;
      case "slideL": L.dx += (1 - e) * (out ? -0.15 : 0.15); L.opacity *= e; break;
      case "zoom": L.scale *= out ? 1 + (1 - e) * 0.4 : 0.3 + 0.7 * e; L.opacity *= e; break;
      case "blur": L.blur = Math.max(L.blur, (1 - e) * 0.02); L.opacity *= e; break;
      case "bounce": { const b = out ? e : 1 - Math.abs(Math.cos(k * Math.PI * 2.5)) * (1 - k); L.dy += (1 - b) * 0.06; L.opacity *= Math.min(1, k * 4); break; }
      case "typewriter": if (!out) L.chars = Math.floor(k * [...c.text].length); else L.opacity *= e; break;
      // (v278)
      case "rotateIn": L.rot += (1 - e) * (out ? 25 : -25); L.scale *= 0.7 + 0.3 * e; L.opacity *= e; break;
      case "dropIn": { const b = 1 - Math.abs(Math.cos(k * Math.PI * 2)) * (1 - k); L.dy += (1 - (out ? e : b)) * -0.25; L.opacity *= Math.min(1, k * 3); break; }
      case "riseUp": L.dy += (1 - e) * 0.2; L.opacity *= e; L.blur = Math.max(L.blur, (1 - e) * 0.008); break;
      case "swing": L.rot += Math.sin(k * Math.PI * 3) * (1 - k) * 18; L.opacity *= Math.min(1, k * 3); break;
      case "elastic": { const el = k === 0 ? 0 : k === 1 ? 1 : Math.pow(2, -10 * k) * Math.sin((k * 10 - 0.75) * (2 * Math.PI / 3)) + 1; L.scale *= out ? 0.4 + 0.6 * e : Math.max(0.01, el); L.opacity *= Math.min(1, k * 4); break; }
      case "shrink": L.scale *= 1 + (1 - e) * 0.8; L.opacity *= e; break;
      case "glitchIn": { const f = Math.floor(local * 24); const r = (Math.sin(f * 12.9898) * 43758.5453) % 1; L.dx += (1 - k) * (r - 0.5) * 0.08; L.opacity *= k < 0.6 ? (r > 0 ? 1 : 0.2) : 1; break; }
      case "wordByWord": if (!out) { const words = c.text.split(/(\s+)/); const n = Math.ceil(k * words.filter((w) => w.trim()).length); let seen = 0, cut = 0; for (const w of words) { if (w.trim()) { if (seen >= n) break; seen++; } cut += [...w].length; } L.chars = k >= 1 ? Infinity : cut; } else L.opacity *= e; break;
      case "flicker": { const f = Math.floor(local * 20); L.opacity *= k >= 0.9 ? 1 : ((f * 7919) % 5 > 1 ? 1 : 0.15) * Math.max(0.3, k); break; }
      case "slideR": L.dx += (1 - e) * (out ? 0.15 : -0.15); L.opacity *= e; break;
      // (v334) letters close in from wide apart, blurred to sharp (Arabic letters stay joined: it grows in instead of spreading)
      case "trackIn": if (AR.test(c.text)) L.scale *= 1 + (1 - e) * (out ? 0.15 : 0.3); else L.track += (1 - e) * (out ? 0.5 : 0.85); L.opacity *= Math.min(1, k * 2.2); L.blur = Math.max(L.blur, (1 - e) * 0.009); break;
      // (v334) each word in turn rises from below the line, small and faded, and grows into its place
      case "wordRise": if (!out) L.words = k; else { L.opacity *= e; L.dy += (1 - e) * -0.03; } break;
      // (v359) written by hand: a pen runs along each line in turn (the ink follows it, softly); out = written away backwards
      case "handwrite": L.write = out ? e : k; break;
      default: break;
    }
  };
  if (kin < 1) apply(c.animIn.type, kin, false);
  if (kout < 1) apply(c.animOut.type, kout, true);
  return L;
}

const cache = new Map<string, { cv: HTMLCanvasElement | OffscreenCanvas; key: string }>();
const mk = (w: number, h: number) => (typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(w, h) : Object.assign(document.createElement("canvas"), { width: w, height: h }));

// the text clip drawn at the frame's size (the compositor then moves/scales/turns it like any layer)
export function textCanvas(c: TextClip, local: number, W: number, H: number, fps = 30): { cv: HTMLCanvasElement | OffscreenCanvas; look: TextLook; changed: boolean } {
  const look = textLook(c, local);
  // (v360) reveal per letter / word in frames: how far each unit has come in at this frame (part of the cache key)
  const rv = (c as TextClip & { reveal360?: Reveal360 }).reveal360; const units = rv ? revealUnits(c.text.replace(/\*/g, "").replace(/\n/g, " "), rv.unit) : null;
  const rk = rv && units ? revealAt(rv, units.length, Math.floor(local * fps + 1e-3)) : null;
  const chars = look.chars === Infinity ? -1 : look.chars;
  const font = fontFor292(c.style.font, c.text, c.style.weight);
  const key = [c.text, JSON.stringify(c.style), W, H, chars, Math.round(look.blur * 1000), font, fontV292, Math.round(look.track * 400), look.words == null ? -1 : Math.round(look.words * 300), look.write == null ? -1 : Math.round(look.write * 600), rk ? rk.map((k) => Math.round(k * 200)).join(",") + JSON.stringify(rv) : ""].join("|");
  let e = cache.get(c.id);
  if (e && e.key === key) return { cv: e.cv, look, changed: false };
  if (!e || e.cv.width !== W || e.cv.height !== H) { e = { cv: mk(W, H), key: "" }; cache.set(c.id, e); }
  e.key = key;
  const ctx = e.cv.getContext("2d") as CanvasRenderingContext2D; ctx.clearRect(0, 0, W, H);
  const s = c.style; let px = Math.max(4, s.size * H);
  const text = chars >= 0 ? [...c.text].slice(0, chars).join("") : c.text;
  const arabic = AR.test(c.text);
  // (v294) "auto" follows the first strong letter (Unicode's rule, as dir="auto" does on a page): "Day 1 · اليوم الأول" starts in
  // English and reads left to right — it was drawn right to left (Arabic first) because it contained any Arabic at all
  const rtl = s.dir === "rtl" || (s.dir === "auto" && arabic && firstStrongRtl(c.text));
  let trk = 0;   // (v334) the tracking-in's extra spacing — left out while the size is fitted, so the title doesn't shrink as it closes in
  const setFont = () => {
    ctx.font = `${s.italic ? "italic " : ""}${s.weight} ${px}px "${font}",${FALLBACK}`;
    // (v292) letter spacing pulls joined Arabic letters apart — none for Arabic-script text
    try { (ctx as unknown as { letterSpacing: string }).letterSpacing = (arabic ? 0 : (s.letterSpacing + trk) * px) + "px"; } catch { /* older browsers */ }
  };
  setFont();
  (ctx as CanvasRenderingContext2D & { direction: CanvasDirection }).direction = rtl ? "rtl" : "ltr";
  ctx.textBaseline = "middle";
  const lines = text.split("\n");
  // (v332) accent words: *word* drawn in the accent colour; widths and the fitting below use the text without the stars
  const mk332 = !!s.accent && /\*[^*\n]+\*/.test(c.text);
  const plain = (l: string) => (mk332 ? l.replace(/\*/g, "") : l);
  // (v359) accent words in their own font (an italic script beside a bold title): each run is measured and drawn in its font
  const accF = mk332 && s.accentFont ? fontFor292(s.accentFont, c.text, 400) : "";
  const fontOf = (acc: boolean) => (acc && accF ? `italic 400 ${px * 1.08}px "${accF}",${FALLBACK}` : `${s.italic ? "italic " : ""}${s.weight} ${px}px "${font}",${FALLBACK}`);
  const mw = (t: string, acc: boolean) => { if (!accF) return ctx.measureText(t).width; const f0 = ctx.font; ctx.font = fontOf(acc); const w = ctx.measureText(t).width; ctx.font = f0; return w; };
  // (v292) a title never runs past the frame: the full text's widest line (measured once, not the typing-in part) must fit
  // 90 % of the width with its box — a tall 9:16 frame made sizes chosen on 16:9 overflow
  { const pad = s.box ? s.box.pad * 2 : 0, full = c.text.split("\n").map(plain), wid = Math.max(1, ...full.map((l) => ctx.measureText(l).width)) + pad * px;
    // (v380) edge to edge: the line takes exactly this share of the width, bigger or smaller
    const one = Math.max(1, ...full.map((l) => l.split(/\s+/).filter(Boolean).length)), sp380 = s.spread && one > 1;
    if (s.fitW && !sp380) { px = Math.max(4, (px * W * Math.max(0.2, Math.min(1, s.fitW))) / wid); setFont(); }
    else if (wid > W * 0.9) { px = Math.max(4, px * (W * 0.9) / wid); setFont(); } }
  const st380 = Math.max(0.3, Math.min(4, s.stretch || 1)), tall380 = Math.abs(st380 - 1) > 0.01;
  if (look.track > 0 && !arabic) { trk = look.track; setFont(); }
  const lh = px * s.lineHeight;
  const widths = lines.map((l) => ctx.measureText(plain(l)).width), maxW = Math.max(1, ...widths);
  // (v332) anchored by its start / end edge: the block moves so that edge (with its box) sits on the clip's place, kept on the canvas
  let mid = W / 2; const pad0 = s.box ? s.box.pad * px : 0;
  if (s.anchor === "start" || s.anchor === "end") { const atLeft = (s.anchor === "start") !== rtl, half = maxW / 2 + pad0;
    mid = atLeft ? Math.min(W / 2 + half, W - half) : Math.max(W / 2 - half, half); }
  const top = H / 2 - (lines.length * lh) / 2 + lh / 2, left = mid - maxW / 2, right = mid + maxW / 2;
  const startIsLeft = !rtl; const al = s.align;
  ctx.textAlign = al === "center" ? "center" : ((al === "start") === startIsLeft ? "left" : "right");
  const xFor = () => (al === "center" ? mid : ctx.textAlign === "left" ? left : right);
  if (look.blur > 0) ctx.filter = `blur(${look.blur * H}px)`;
  if (tall380) { ctx.save(); ctx.translate(0, H / 2); ctx.scale(1, st380); ctx.translate(0, -H / 2); }   // (v380) taller letters, about the frame's middle
  lines.forEach((l, i) => {
    const y = top + i * lh, x = xFor(), w = widths[i];
    // (v332) the line as runs of plain / accent words, drawn one after another from the line's start edge (the right edge in RTL)
    const segs = mk332 && l.includes("*") ? l.split("*").map((t, k) => ({ t, acc: k % 2 === 1 })).filter((q) => q.t) : null;
    const runs = (fn: (t: string, xx: number, acc: boolean) => void) => {
      // (v334) words rise: the line drawn word by word from its start edge, each with its own rise, size and fade
      // (v380) words apart: the line's words set evenly across this share of the frame, each coming in after the one before
      const apart = s.spread && !segs ? plain(l).split(/\s+/).filter(Boolean) : [];
      if (apart.length > 1) {
        const al0 = ctx.textAlign, ga = ctx.globalAlpha, ws = apart.map((q) => ctx.measureText(q).width), sum = ws.reduce((a, b) => a + b, 0), room = Math.max(sum + px * 0.3 * (apart.length - 1), W * Math.min(0.95, s.spread!)), gap = (room - sum) / (apart.length - 1); let cur = rtl ? mid + room / 2 : mid - room / 2; ctx.textAlign = rtl ? "right" : "left";
        apart.forEach((q, wi) => { const kw = look.words == null ? 1 : Math.min(1, Math.max(0, look.words * apart.length - wi)); if (kw > 0) { ctx.globalAlpha = ga * kw; fn(q, cur, false); } cur += (rtl ? -1 : 1) * (ws[wi] + gap); });
        ctx.globalAlpha = ga; ctx.textAlign = al0; return;
      }
      if (look.words != null && !segs && look.words < 1) {
        const toks = plain(l).split(/(\s+)/).filter((q) => q.length), n = Math.max(1, toks.filter((q) => q.trim()).length), al0 = ctx.textAlign, tw = ctx.measureText(plain(l)).width, ga = ctx.globalAlpha;
        let cur = rtl ? (al0 === "center" ? x + tw / 2 : al0 === "left" ? x + tw : x) : (al0 === "center" ? x - tw / 2 : al0 === "left" ? x : x - tw), wi = 0;
        ctx.textAlign = rtl ? "right" : "left";
        for (const q of toks) { const ww = ctx.measureText(q).width;
          if (q.trim()) { const kw = Math.min(1, Math.max(0, (look.words - (wi / n) * 0.62) / 0.38)), e = 1 - Math.pow(1 - kw, 3), sc = 0.5 + 0.5 * e;
            if (kw > 0) { ctx.save(); ctx.globalAlpha = ga * Math.min(1, kw * 1.7); ctx.translate(cur, y + (1 - e) * 0.5 * px); ctx.scale(sc, sc); ctx.translate(-cur, -y); fn(q, cur, false); ctx.restore(); }
            wi++; }
          cur += (rtl ? -1 : 1) * ww; }
        ctx.textAlign = al0; return;
      }
      if (!segs) { fn(plain(l), x, false); return; }
      const al0 = ctx.textAlign, tw = segs.reduce((a, q) => a + mw(q.t, q.acc), 0), f0 = ctx.font;
      let cur = rtl ? (al0 === "center" ? x + tw / 2 : al0 === "left" ? x + tw : x) : (al0 === "center" ? x - tw / 2 : al0 === "left" ? x : x - tw);
      ctx.textAlign = rtl ? "right" : "left";
      for (const q of segs) { const ww = mw(q.t, q.acc); if (accF) ctx.font = fontOf(q.acc); fn(q.t, cur, q.acc); ctx.font = f0; cur += (rtl ? -1 : 1) * ww; }
      ctx.textAlign = al0;
    };
    if (s.box) {
      const pad = s.box.pad * px, bx = ctx.textAlign === "center" ? x - w / 2 - pad : ctx.textAlign === "left" ? x - pad : x - w - pad;
      ctx.save(); ctx.globalAlpha = s.box.opacity; ctx.fillStyle = s.box.color; ctx.beginPath();
      const rr = Math.min(s.box.radius * px, lh / 2); (ctx as CanvasRenderingContext2D).roundRect ? ctx.roundRect(bx, y - lh / 2, w + pad * 2, lh, rr) : ctx.rect(bx, y - lh / 2, w + pad * 2, lh); ctx.fill(); ctx.restore();
    }
    ctx.lineJoin = "round";
    // (v226) a glow under everything, a 3D extrusion behind the letters, a second outline outside the first
    if (s.glow && s.glow.blur > 0) { ctx.save(); ctx.shadowColor = s.glow.color; ctx.shadowBlur = s.glow.blur * H; ctx.fillStyle = s.glow.color; runs((t, xx) => { ctx.fillText(t, xx, y); ctx.fillText(t, xx, y); }); ctx.restore(); }
    if (s.extrude && s.extrude.depth > 0) { const steps = Math.max(1, Math.min(24, Math.round(s.extrude.depth * 40))), d = (s.extrude.depth * px) / steps; ctx.save(); ctx.fillStyle = s.extrude.color; if (s.stroke) { ctx.strokeStyle = s.extrude.color; ctx.lineWidth = s.stroke.width * H * 2; }
      for (let k = steps; k >= 1; k--) runs((t, xx) => { if (s.stroke) ctx.strokeText(t, xx + k * d, y + k * d); ctx.fillText(t, xx + k * d, y + k * d); }); ctx.restore(); }
    if (s.shadow) { ctx.shadowColor = s.shadow.color; ctx.shadowBlur = s.shadow.blur * H; ctx.shadowOffsetX = s.shadow.x * H; ctx.shadowOffsetY = s.shadow.y * H; }
    if (s.outline2 && s.outline2.width > 0) { ctx.strokeStyle = s.outline2.color; ctx.lineWidth = ((s.stroke?.width || 0) + s.outline2.width) * H * 2; runs((t, xx) => ctx.strokeText(t, xx, y)); ctx.shadowColor = "transparent"; }
    if (s.stroke && s.stroke.width > 0) { ctx.strokeStyle = s.stroke.color; ctx.lineWidth = s.stroke.width * H * 2; runs((t, xx) => ctx.strokeText(t, xx, y)); ctx.shadowColor = "transparent"; }
    if (s.gradient) { const g = ctx.createLinearGradient(0, y - px * 0.55, 0, y + px * 0.55); g.addColorStop(0, s.gradient[0]); g.addColorStop(1, s.gradient[1]); ctx.fillStyle = g; } else ctx.fillStyle = s.color;
    const fill0 = ctx.fillStyle; runs((t, xx, acc) => { ctx.fillStyle = acc ? s.accent! : fill0; ctx.fillText(t, xx, y); }); ctx.shadowColor = "transparent";
  });
  if (tall380) ctx.restore();
  ctx.filter = "none";
  if (rv && rk && units) reveal360(ctx, e.cv, lines.map(plain), rv, units, rk, { top: H / 2 + (top - H / 2) * st380, lh: lh * st380, px, rtl, xFor, widths, W, H });
  // (v359) written by hand: what the pen hasn't reached yet is taken away — line after line, from the line's start edge — with a
  // soft front (the ink still flowing) and a small dot of ink at the pen
  if (look.write != null && look.write < 1) {
    const n = lines.length, k = Math.max(0, look.write) * n, soft = px * 0.5;
    ctx.save(); ctx.globalCompositeOperation = "destination-out";
    lines.forEach((l, i) => {
      const y = top + i * lh, w = widths[i] + px * 0.3, pi = Math.max(0, Math.min(1, k - i)), x0 = ctx.textAlign === "center" ? xFor() - w / 2 : ctx.textAlign === "left" ? xFor() - px * 0.15 : xFor() - w + px * 0.15;
      const y0 = y - lh * 0.75, hh = lh * 1.5;
      if (pi <= 0) { ctx.fillStyle = "#000"; ctx.fillRect(x0 - px, y0, w + px * 2, hh); return; }
      if (pi >= 1) return;
      const pen = rtl ? x0 + w * (1 - pi) : x0 + w * pi;
      const g = ctx.createLinearGradient(pen - (rtl ? -soft : soft) * 0, y, pen + (rtl ? -soft : soft), y); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "#000");
      ctx.fillStyle = g; if (rtl) ctx.fillRect(pen - soft, y0, soft, hh); else ctx.fillRect(pen, y0, soft, hh);
      ctx.fillStyle = "#000"; if (rtl) ctx.fillRect(x0 - px, y0, pen - soft - x0 + px, hh); else ctx.fillRect(pen + soft, y0, x0 + w + px - pen - soft, hh);
      ctx.globalCompositeOperation = "source-over"; ctx.fillStyle = s.accent || s.color; ctx.globalAlpha = 0.85; ctx.beginPath(); ctx.arc(pen, y + Math.sin(pi * 40) * px * 0.12, px * 0.045, 0, 7); ctx.fill();
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = "destination-out";
    });
    ctx.restore();
  }
  // (v335) arched text: the finished line is cut into thin upright strips laid along an arc (its length kept) — every script works,
  // Arabic letters stay joined because the words are shaped before they bend
  if (s.arc && Math.abs(s.arc) > 0.01) arc335(e.cv, ctx, Math.max(-1, Math.min(1, s.arc)), mid, H / 2, maxW + 2 * pad0 + px * 0.6, lines.length * lh + px);
  return { cv: e.cv, look, changed: true };
}
export function forgetText(id: string) { cache.delete(id); }

// (v292) Arabic words in a Latin-only font (a template's Anton or Montserrat) fell back to whatever the device had: the title is
// drawn with a matching Arabic font instead — a display face for display templates, else Tajawal — loaded on first use
const AR_FONTS = new Set(FONTS.filter((f) => f.ar).map((f) => f.name));
const DISPLAY292 = /anton|bebas|oswald|bangers|bungee|archivo black|black ops|alfa slab|abril|righteous|luckiest|titan|lilita|passion|fredoka|monoton|russo|staatliches/i;
let fontV292 = 0;
export function fontFor292(font: string, text: string, weight = 700): string {
  let f = font;
  if (AR.test(text) && !AR_FONTS.has(font)) f = DISPLAY292.test(font) ? "Lalezar" : weight >= 600 ? "Tajawal" : "IBM Plex Sans Arabic";
  if (!loaded.has(f + "|" + text)) void loadFont(f, text).then((late) => { if (!late) return; fontV292++; if (typeof window !== "undefined") window.dispatchEvent(new Event("nooi-font")); });
  return f;
}
// load a Google font by name (for the preview and the export); resolves when ready or after 6 s
// (v333) it waited for the 700 weight only: a font with one weight (Great Vibes, Pacifico, Lobster…) resolved before its face had
// arrived, the title was drawn in the fallback font, cached under that key — and stayed so in the preview and in the export.
// Now the stylesheet is waited for (the plain request when the weights request is refused), then the faces that exist.
// (v371) a font comes in pieces, one per script, and asking for it without the words brought the Latin piece only: Arabic in Cairo was
// drawn with the device's font first (and kept so in a still or at the start of an export). Now the words themselves are asked for.
const arriving = new Map<string, Promise<void>>();
/** (v372) for an export: waits for the font itself, up to 25 s — an export must not start in a stand-in font */
export async function fontReady(name: string, text?: string) { await loadFont(name, text); await Promise.race([arriving.get(name + "|" + (text ?? "Aa أب")), new Promise((r) => setTimeout(r, 19000))]); }
const loaded = new Map<string, Promise<boolean>>(), sheets = new Map<string, Promise<unknown>>();
const sheet333 = (href: string) => new Promise<boolean>((res) => { const l = document.createElement("link"); l.rel = "stylesheet"; l.href = href; l.onload = () => res(true); l.onerror = () => res(false); document.head.appendChild(l); });
/** resolves when the font can draw these words (6 s at most) — true when something was still missing before */
export function loadFont(name: string, text = "Aa أب"): Promise<boolean> {
  const key = name + "|" + text; if (typeof document === "undefined") return Promise.resolve(false); const was = loaded.get(key); if (was) return was;
  const fam = encodeURIComponent(name).replace(/%20/g, "+"), fresh = !sheets.has(name);
  // (v226) Google refuses the whole request when a font lacks one of these weights (Pacifico, Lobster…): then it is asked for as it is
  if (fresh) sheets.set(name, (async () => { if (!(await sheet333("https://fonts.googleapis.com/css2?family=" + fam + ":wght@400;700;900&display=swap"))) await sheet333("https://fonts.googleapis.com/css2?family=" + fam + "&display=swap"); })());
  const ready = (async () => {
    await sheets.get(name); const w = [400, 700, 900], miss = w.some((x) => { try { return !document.fonts.check(`${x} 32px "${name}"`, text); } catch { return true; } });
    if (miss) await Promise.all(w.map((x) => document.fonts.load(`${x} 32px "${name}"`, text).catch(() => []))); return miss || fresh;
  })();
  // (v372) a font that took longer than the 6 s kept its stand-in for good (the title was cached): when it does arrive, titles are drawn again
  let gave = false; arriving.set(key, ready.then(() => { if (gave) { fontV292++; if (typeof window !== "undefined") window.dispatchEvent(new Event("nooi-font")); } }, () => undefined));
  const p = Promise.race([ready, new Promise<boolean>((r) => setTimeout(() => { gave = true; r(true); }, 6000))]).catch(() => true); loaded.set(key, p); return p;
}

let tmp335: HTMLCanvasElement | OffscreenCanvas | null = null;
function arc335(cv: HTMLCanvasElement | OffscreenCanvas, ctx: CanvasRenderingContext2D, b: number, mid: number, cy: number, tw: number, th: number) {
  const W = cv.width, H = cv.height;
  if (!tmp335 || tmp335.width !== W || tmp335.height !== H) tmp335 = mk(W, H);
  const tc = tmp335.getContext("2d") as CanvasRenderingContext2D; tc.clearRect(0, 0, W, H); tc.drawImage(cv as CanvasImageSource, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const maxA = Math.abs(b) * 1.22, R = tw / 2 / maxA, up = b > 0 ? 1 : -1, sw = 2;
  const x0 = Math.max(0, Math.floor(mid - tw / 2)), x1 = Math.min(W, Math.ceil(mid + tw / 2)), y0 = Math.max(0, Math.floor(cy - th)), hh = Math.min(H, Math.ceil(cy + th)) - y0;
  // the bend's height is shared up and down, so the arched line stays where the straight one was
  const lift = up * R * (1 - Math.cos(maxA)) * 0.5;
  for (let x = x0; x < x1; x += sw) {
    const u = x + sw / 2 - mid, th0 = u / R;
    ctx.save(); ctx.translate(mid + R * Math.sin(th0), cy + up * R * (1 - Math.cos(th0)) - lift); ctx.rotate(up * th0);
    ctx.drawImage(tmp335 as CanvasImageSource, x, y0, sw + 1, hh, -sw / 2, y0 - cy, sw + 1, hh); ctx.restore();
  }
}

// (v360) reveal per letter / word. The title is drawn whole first (so Arabic letters stay joined and grapheme clusters stay one),
// then each unit's own strip of that picture is put back with how far it has come in: its opacity, a slide in its own direction,
// and a blur along an angle that clears as it lands. Units are measured from the line's start edge (the right edge in RTL)
function reveal360(ctx: CanvasRenderingContext2D, cv: HTMLCanvasElement | OffscreenCanvas, lines: string[], rv: Reveal360, units: string[], rk: number[],
  o: { top: number; lh: number; px: number; rtl: boolean; xFor: () => number; widths: number[]; W: number; H: number }) {
  const copy = mk(o.W, o.H); const cx = copy.getContext("2d") as CanvasRenderingContext2D; cx.drawImage(cv as CanvasImageSource, 0, 0); ctx.clearRect(0, 0, o.W, o.H);
  let ui = 0; const pad = o.px * 0.35;
  lines.forEach((l, li) => {
    const y = o.top + li * o.lh, x = o.xFor(), tw = o.widths[li], al = ctx.textAlign;
    let cur = o.rtl ? (al === "center" ? x + tw / 2 : al === "left" ? x + tw : x) : (al === "center" ? x - tw / 2 : al === "left" ? x : x - tw);
    const lu = revealUnits(l, rv.unit);
    for (let k = 0; k < lu.length; k++) {
      const u = lu[k], ww = ctx.measureText(u).width, kk = rk[Math.min(rk.length - 1, ui++)] ?? 1;
      const x0 = o.rtl ? cur - ww : cur, x1 = o.rtl ? cur : cur + ww; cur += (o.rtl ? -1 : 1) * ww;
      if (kk <= 0) continue;
      const sl = (1 - kk) * o.px * 0.6, d = rv.dir || "up";
      const dx = d === "left" ? -sl : d === "right" ? sl : 0, dy = d === "up" ? sl : d === "down" ? -sl : 0;
      const sx = Math.max(0, Math.floor(x0 - pad)), sy = Math.max(0, Math.floor(y - o.lh / 2 - pad)), sw = Math.min(o.W - sx, Math.ceil(x1 - x0 + pad * 2)), sh = Math.min(o.H - sy, Math.ceil(o.lh + pad * 2));
      if (sw <= 0 || sh <= 0) continue;
      ctx.save(); ctx.globalAlpha = kk; const bl = (rv.blur || 0) * (1 - kk) * o.px;
      if (bl > 0.3) { const a = ((rv.blurAngle ?? 0) * Math.PI) / 180, n = 4; ctx.globalAlpha = kk / (n + 1);
        for (let j = -n / 2; j <= n / 2; j++) ctx.drawImage(copy as CanvasImageSource, sx, sy, sw, sh, sx + dx + Math.cos(a) * bl * j * 0.5, sy + dy + Math.sin(a) * bl * j * 0.5, sw, sh); }
      else ctx.drawImage(copy as CanvasImageSource, sx, sy, sw, sh, sx + dx, sy + dy, sw, sh);
      ctx.restore();
    }
  });
}
/** (v383) the faces the motion graphics are drawn with (Inter, Cairo, JetBrains Mono): asked for when the editor opens, waited for by an
 *  export — the page's own type is another one now, so nothing else brings them */
let base383: Promise<void> | null = null;
export function motionFonts383(): Promise<void> {
  if (base383) return base383; if (typeof document === "undefined" || !document.fonts) return Promise.resolve();
  const link = document.querySelector<HTMLLinkElement>('link[href*="family=Inter"]'), css = !link || link.sheet && link.media !== "print" ? Promise.resolve() : new Promise<void>((ok) => { link.addEventListener("load", () => ok(), { once: true }); link.addEventListener("error", () => ok(), { once: true }); setTimeout(ok, 6000); });
  base383 = css.then(() => Promise.race([Promise.allSettled(["400", "600", "700", "800", "900"].flatMap((w) => [document.fonts.load(w + ' 20px "Inter"', "Ab1"), document.fonts.load(w + ' 20px "Cairo"', "Abء")]).concat([document.fonts.load('600 20px "JetBrains Mono"', "0:1")])), new Promise((r) => setTimeout(r, 12000))])).then(() => { fontV292++; window.dispatchEvent(new Event("nooi-font")); });
  return base383;
}
