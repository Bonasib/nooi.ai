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
  // a piece of one or two words that doesn't end a sentence ("Firstly:", "the lights,") goes with the next one
  const ok = out.filter((x) => /[\p{L}\p{N}]/u.test(x)), res: string[] = [];
  for (let i = 0; i < ok.length; i++) { let cur = ok[i];
    while (i + 1 < ok.length && cur.split(" ").length <= 2 && !/[.!?؟。…]$/.test(cur) && (cur + " " + ok[i + 1]).split(" ").length <= maxWords && cur.length + ok[i + 1].length < maxChars) cur += " " + ok[++i];
    res.push(cur); }
  return res;
}
/** how strongly a phrase ends: 2 a sentence, 1 a comma or colon, 0 nothing */
const endOf = (p: string) => /[.!?؟。…]$/.test(p) ? 2 : /[,،;؛:：]$/.test(p) ? 1 : 0;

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
  // (v301) the phrase edges matched to the voice's pauses as a whole: each phrase should last about its share of the spoken
  // time (a voice slows down around commas, so drift piles up if edges are only snapped one by one); a phrase that ends a
  // sentence prefers a long pause. Extra pauses (a breath mid-phrase) are skipped. Fewer pauses than edges → snap one by one.
  // Only edges after punctuation are matched; an edge made only by length stays in proportion between its matched neighbours.
  const gp = cum.slice(1, -1), gl = gp.map((_, i) => rg[i + 1][0] - rg[i][1]);
  const B = [0]; for (let k = 1; k < edge.length - 1; k++) if (endOf(ph[k - 1])) B.push(k); B.push(edge.length - 1);
  const nb = B.length - 2;
  if (nb > 0 && gp.length >= nb) {
    const e0 = [...edge], len = (m: number) => e0[B[m + 1]] - e0[B[m]], bonus = (m: number, j: number) => 0.25 * endOf(ph[B[m] - 1]) * Math.min(gl[j], 0.6) / 0.6;
    const D: number[][] = [], F: number[][] = [];
    for (let m = 1; m <= nb; m++) { D[m] = []; F[m] = [];
      for (let j = 0; j < gp.length; j++) { if (j < m - 1 || gp.length - j < nb - m + 1) { D[m][j] = Infinity; continue; }
        let best = Infinity, from = -1;
        if (m === 1) best = Math.abs(gp[j] - len(0));
        else for (let i = m - 2; i < j; i++) { const c = D[m - 1][i] + Math.abs(gp[j] - gp[i] - len(m - 1)); if (c < best) { best = c; from = i; } }
        D[m][j] = best - bonus(m, j); F[m][j] = from; } }
    let j = -1, best = Infinity; for (let x = 0; x < gp.length; x++) { const c = D[nb][x] + Math.abs(total - gp[x] - len(nb)); if (c < best) { best = c; j = x; } }
    for (let m = nb; m >= 1 && j >= 0; m--) { edge[B[m]] = gp[j]; j = F[m][j]; }
    for (let m = 0; m < B.length - 1; m++) { const a0 = B[m], a1 = B[m + 1], o0 = e0[a0], o1 = e0[a1];
      for (let k = a0 + 1; k < a1; k++) { edge[k] = edge[a0] + (o1 > o0 ? (e0[k] - o0) / (o1 - o0) : 0) * (edge[a1] - edge[a0]);
        let bd = 0.35; for (const g of gp) { const d = Math.abs(g - edge[k]); if (d < bd && g > edge[k - 1] && g < edge[a1]) { bd = d; edge[k] = g; } } } }
  } else
    for (let k = 1; k < edge.length - 1; k++) { let best = -1, bd = 0.35; for (let i = 1; i < cum.length - 1; i++) { const d = Math.abs(cum[i] - edge[k]); if (d < bd && cum[i] > edge[k - 1] && cum[i] < edge[k + 1]) { bd = d; best = cum[i]; } } if (best >= 0) edge[k] = best; }
  const out: CapLine[] = ph.map((text, k) => ({ text, s: at(edge[k], true), e: at(edge[k + 1], false) }));
  for (let k = 0; k < out.length; k++) { const nx = out[k + 1]?.s ?? dur; out[k].e = Math.min(nx, Math.max(out[k].e + 0.15, out[k].s + 0.4)); out[k].s = +out[k].s.toFixed(3); out[k].e = +out[k].e.toFixed(3); }
  return out;
}

// (v302) "Firstly: …", "أولاً: …", "Step 2: …", "Note: …" are labels said aloud, not speakers' names
const LABEL = /^(first(ly)?|second(ly)?|third(ly)?|fourth(ly)?|fifth(ly)?|finally|lastly|next|then|also|step\s*\d*|tip\s*\d*|pro tip|note|warning|bonus|fact\s*\d*|question|answer|q|a|reason\s*\d*|number\s*\d+|part\s*\d+|day\s*\d+|\d+|[٠-٩]+|أول[اى]?|ثاني[اة]?|ثالث[اة]?|رابع[اة]?|خامس[اة]?|سادس[اة]?|أخير[اة]?|ختام[اة]?|وأخير[اة]?|ثم|خطوة.*|الخطوة.*|نصيحة.*|ملاحظة|تنبيه|سؤال|جواب|الجواب|معلومة|حقيقة|السبب.*|رقم.*|اليوم.*|الجزء.*)$/i;
const isLabel = (w: string) => LABEL.test(w.trim().replace(/[ًٌٍَُِّْـ]/g, "").replace(/\.$/, ""));
/** (v297/v302) "Name: words" lines → speakers in order of first appearance; plain lines are speaker 0 */
export function speakerLines(text: string) {
  const who: string[] = []; const out: { text: string; speaker: number }[] = [];
  for (const raw of text.split(/\n+/)) { const s = raw.trim(); if (!s) continue;
    const m = s.match(/^([^:：\s][^:：]{0,24})[:：]\s*(.+)$/);
    if (m && !/^https?$/i.test(m[1]) && !isLabel(m[1])) { let i = who.indexOf(m[1].trim()); if (i < 0) { who.push(m[1].trim()); i = who.length - 1; } out.push({ text: m[2], speaker: i }); }
    else out.push({ text: s, speaker: 0 }); }
  return { lines: out, who };
}

