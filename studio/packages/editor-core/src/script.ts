// (v300) captions from words we already know — an AI voice-over's own script — timed to where the voice speaks.
// No speech-to-text: the script is cut into short phrases, the voice's loud stretches are found (20 ms frames), and the
// phrases are spread over the spoken time by their length; a phrase edge near a pause lands on that pause.
export interface CapLine { s: number; e: number; text: string }

const SENT = /([.!?؟。…\n]+|[,،;؛:]+)/;
/** a script → short caption phrases (≤ maxWords words and ≤ maxChars characters, cut at punctuation first) */
export function phrasesOf(text: string, maxWords = 6, maxChars = 38): string[] {
  const parts: string[] = []; let cur = "";
  for (const bit of String(text || "").replace(/\s+/g, " ").split(SENT)) { if (!bit) continue;
    if (SENT.test(bit) && !/^\s+$/.test(bit)) { cur += bit.replace(/\n/g, ""); parts.push(cur.trim()); cur = ""; } else cur += bit; }
  if (cur.trim()) parts.push(cur.trim());
  const out: string[] = [];
  for (const p of parts) { const w = p.split(" ").filter(Boolean); if (!w.length) continue;
    const n = Math.max(Math.ceil(w.length / maxWords), Math.ceil(p.length / maxChars)), per = Math.ceil(w.length / n);
    for (let i = 0; i < w.length; i += per) out.push(w.slice(i, i + per).join(" ")); }
  return out.filter((x) => /[\p{L}\p{N}]/u.test(x));
}

/** where a voice speaks: [start, end] seconds, short gaps (< bridge) joined */
export function voicedRanges(samples: Float32Array, rate: number, bridge = 0.15): [number, number][] {
  const hop = Math.max(1, Math.round(rate * 0.02)), n = Math.floor(samples.length / hop), rms = new Float32Array(n); let peak = 0;
  for (let f = 0; f < n; f++) { let s = 0; for (let i = f * hop; i < (f + 1) * hop; i++) s += samples[i] * samples[i]; rms[f] = Math.sqrt(s / hop); if (rms[f] > peak) peak = rms[f]; }
  const thr = Math.max(peak * 0.08, 0.004), out: [number, number][] = []; let a = -1;
  for (let f = 0; f <= n; f++) { const on = f < n && rms[f] > thr;
    if (on && a < 0) a = f; else if (!on && a >= 0) { const s = a * 0.02, e = f * 0.02; const last = out[out.length - 1];
      if (last && s - last[1] < bridge) last[1] = e; else out.push([s, e]); a = -1; } }
  return out.filter(([s, e]) => e - s >= 0.06);
}

/** the script's phrases placed on the voice: [{s, e, text}] in seconds from the file's start */
export function scriptCaptions(text: string, samples: Float32Array, rate: number, o: { maxWords?: number; maxChars?: number } = {}): CapLine[] {
  const ph = phrasesOf(text, o.maxWords, o.maxChars); if (!ph.length) return [];
  const dur = samples.length / rate; let rg = voicedRanges(samples, rate); if (!rg.length) rg = [[0, dur]];
  const total = rg.reduce((s, [a, b]) => s + b - a, 0), cum: number[] = [0]; for (const [a, b] of rg) cum.push(cum[cum.length - 1] + b - a);
  // a voiced position → seconds (at a range's end: `late` picks the next range's start, for a phrase that begins there)
  const at = (v: number, late: boolean) => { for (let i = 0; i < rg.length; i++) { if (v < cum[i + 1] - 1e-6 || (!late && v <= cum[i + 1] + 1e-6)) return rg[i][0] + Math.max(0, v - cum[i]); } return rg[rg.length - 1][1]; };
  const w = ph.map((p) => p.replace(/\s/g, "").length + 2), W = w.reduce((s, x) => s + x, 0);
  const edge: number[] = [0]; for (const x of w) edge.push(edge[edge.length - 1] + (x / W) * total);
  // a phrase edge within 0.35 s (spoken time) of a pause moves onto it
  for (let k = 1; k < edge.length - 1; k++) { let best = -1, bd = 0.35; for (let i = 1; i < cum.length - 1; i++) { const d = Math.abs(cum[i] - edge[k]); if (d < bd && cum[i] > edge[k - 1] && cum[i] < edge[k + 1]) { bd = d; best = cum[i]; } } if (best >= 0) edge[k] = best; }
  const out: CapLine[] = ph.map((text, k) => ({ text, s: at(edge[k], true), e: at(edge[k + 1], false) }));
  for (let k = 0; k < out.length; k++) { const nx = out[k + 1]?.s ?? dur; out[k].e = Math.min(nx, Math.max(out[k].e + 0.15, out[k].s + 0.4)); out[k].s = +out[k].s.toFixed(3); out[k].e = +out[k].e.toFixed(3); }
  return out;
}
