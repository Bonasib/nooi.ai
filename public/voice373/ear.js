// v373: listening to a recording on the visitor's own device: is it clean enough to clone, where the voice starts and stops, and the
// takes put together into one file. Plain numbers on the samples — nothing is sent anywhere.
const db = (x) => 20 * Math.log10(Math.max(1e-6, x));
/** loudness every 10 ms */
export function levels(a, rate) { const h = Math.max(1, Math.round(rate * 0.01)), n = Math.floor(a.length / h), o = new Float32Array(n); for (let i = 0; i < n; i++) { let s = 0; for (let k = i * h, e = k + h; k < e; k++) s += a[k] * a[k]; o[i] = Math.sqrt(s / h); } return o; }
const pct = (v, p) => { const s = Float32Array.from(v).sort(); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : 0; };
/** one take → its numbers and what is wrong with it. `chars` = letters of the line (how long it should take) */
export function analyse(a, rate, chars = 0) {
  const L = levels(a, rate), loud = pct(L, 0.92), quiet = pct(L, 0.06), th = Math.max(quiet * 3.2, loud * 0.06, 0.0012); let clip = 0, peak = 0;
  for (let i = 0; i < a.length; i++) { const v = Math.abs(a[i]); if (v > peak) peak = v; if (v > 0.985) clip++; }
  const on = Array.from(L, (x) => x > th); let i0 = 0, i1 = L.length - 1; const run = (i, d) => { for (let k = 0; k < 4; k++) if (!on[i + d * k]) return false; return true; };
  while (i0 < L.length && !run(i0, 1)) i0++; while (i1 > i0 && !run(i1, -1)) i1--;
  const heard = i0 < L.length - 4 && i1 - i0 > 20, start = Math.max(0, i0 * 0.01 - 0.12), end = Math.min(a.length / rate, i1 * 0.01 + 0.2), said = heard ? (i1 - i0) * 0.01 : 0;
  // the room: noise = the quiet between words; echo = how slowly the voice dies away after it stops
  const inside = heard ? Array.from(L.slice(i0, i1 + 1)) : [], voice = pct(inside.filter((x) => x > th), 0.5), noise = Math.max(quiet, 1e-5), snr = db(voice / noise);
  const tails = []; if (heard && snr > 24) { const hi = voice * 0.5, lo = Math.max(voice * 0.056, noise * 1.8); let last = -1; for (let i = i0; i < L.length; i++) { if (L[i] > hi) { last = i; continue; } if (last >= 0 && L[i] < lo) { if (i - last < 90) tails.push((i - last) * 0.01); last = -1; } } }   /* from the last loud moment of a phrase to 25 dB lower */
  const echo = tails.length ? tails[tails.length - 1] : 0, speed = said && chars ? chars / said : 0, bad = [];
  if (!heard || db(voice) < -52) bad.push("silent"); else {
    if (clip / a.length > 0.0004) bad.push("clip"); if (db(voice) < -38) bad.push("low"); if (snr < 18) bad.push("noise"); if (echo > 0.34) bad.push("echo");
    if (chars && said < chars / 26) bad.push("short"); else if (speed && speed < 4.5 && said > 4) bad.push("slow"); }
  return { ok: !bad.some((x) => ["silent", "clip", "noise", "short"].includes(x)), bad, start: +start.toFixed(3), end: +end.toFixed(3), said: +said.toFixed(2), level: +db(voice).toFixed(1), peak: +db(peak).toFixed(1), snr: +snr.toFixed(1), echo: +echo.toFixed(2), clip };
}
/** 0–100 for the whole recording: clean room, good level, no broken peaks */
export function grade(reports) { if (!reports.length) return 0; const av = (f) => reports.reduce((s, r) => s + f(r), 0) / reports.length, c = (x) => Math.max(0, Math.min(1, x)); return Math.round(100 * (0.5 * av((r) => c((r.snr - 12) / 30)) + 0.2 * av((r) => c((r.level + 45) / 18)) + 0.15 * av((r) => (r.clip ? 0 : 1)) + 0.15 * av((r) => c((0.5 - r.echo) / 0.25)))); }
export function resample(a, from, to) { if (from === to) return a; const n = Math.floor((a.length * to) / from), o = new Float32Array(n), k = from / to; for (let i = 0; i < n; i++) { const p = i * k, j = Math.floor(p), f = p - j; o[i] = (a[j] || 0) * (1 - f) + (a[j + 1] || 0) * f; } return o; }
/** takes [{a, rate, start, end, level}] → one 44.1 kHz recording: silences cut, each take at the same loudness, a breath between them */
export function assemble(takes, { rate = 44100, gap = 0.38, max = 285, target = -23 } = {}) {
  const parts = []; let len = 0; for (const t of takes) { const b = resample(t.a.subarray(Math.floor(t.start * t.rate), Math.ceil(t.end * t.rate)), t.rate, rate), g = Math.pow(10, Math.max(-12, Math.min(18, target - t.level)) / 20); let pk = 0; for (const v of b) pk = Math.max(pk, Math.abs(v)); const k = Math.min(g, 0.93 / Math.max(1e-4, pk)), f = Math.round(rate * 0.012); const o = new Float32Array(b.length); for (let i = 0; i < b.length; i++) o[i] = b[i] * k * Math.min(1, i / f, (b.length - i) / f); if ((len + o.length) / rate > max) break; parts.push(o); len += o.length + Math.round(gap * rate); }
  const out = new Float32Array(Math.max(1, len)), at = []; let p = 0; for (const o of parts) { out.set(o, p); at.push([p / rate, (p + o.length) / rate]); p += o.length + Math.round(gap * rate); } return { a: out, rate, at };
}
export function wav(a, rate) { const b = new DataView(new ArrayBuffer(44 + a.length * 2)), s = (o, t) => { for (let i = 0; i < t.length; i++) b.setUint8(o + i, t.charCodeAt(i)); }; s(0, "RIFF"); b.setUint32(4, 36 + a.length * 2, true); s(8, "WAVEfmt "); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, rate, true); b.setUint32(28, rate * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); s(36, "data"); b.setUint32(40, a.length * 2, true); for (let i = 0; i < a.length; i++) b.setInt16(44 + i * 2, Math.max(-1, Math.min(1, a[i])) * 32767, true); return new Blob([b.buffer], { type: "audio/wav" }); }
