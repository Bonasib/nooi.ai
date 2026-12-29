// Sound analysis on plain sample arrays (works in the browser, in a worker and in tests): waveform peaks, beats, speech spans for ducking.

// peaks: `n` values 0..1 (the loudest sample in each slice)
export function peaks(samples: Float32Array, n: number): number[] {
  const out = new Array(n).fill(0); if (!samples.length || n <= 0) return out;
  const step = samples.length / n;
  for (let i = 0; i < n; i++) { let m = 0; const a = Math.floor(i * step), b = Math.min(samples.length, Math.floor((i + 1) * step)); for (let j = a; j < b; j++) { const v = Math.abs(samples[j]); if (v > m) m = v; } out[i] = Math.round(Math.min(1, m) * 1000) / 1000; }
  return out;
}

// beats: onsets of energy rises (a moving-average threshold on the energy flux); returns seconds
export function beats(samples: Float32Array, rate: number, opts: { minGap?: number; sensitivity?: number } = {}): number[] {
  const hop = Math.round(rate / 100), win = hop * 2; const E: number[] = [];
  for (let i = 0; i + win <= samples.length; i += hop) { let s = 0; for (let j = i; j < i + win; j++) s += samples[j] * samples[j]; E.push(s / win); }
  const flux = E.map((e, i) => (i ? Math.max(0, e - E[i - 1]) : 0));
  const out: number[] = []; const gap = opts.minGap ?? 0.25, k = opts.sensitivity ?? 1.5, W = 50;
  let last = -Infinity;
  for (let i = 1; i < flux.length - 1; i++) {
    let avg = 0, c = 0; for (let j = Math.max(0, i - W); j < Math.min(flux.length, i + W); j++) { avg += flux[j]; c++; } avg /= c || 1;
    const t = (i * hop) / rate;
    if (flux[i] > avg * k && flux[i] >= flux[i - 1] && flux[i] >= flux[i + 1] && flux[i] > 1e-6 && t - last >= gap) { out.push(Math.round(t * 1000) / 1000); last = t; }
  }
  return out;
}

// ================= (v294) a real beat tracker: the music's tempo, then one beat every period, placed on the onsets.
// `beats()` above returns onsets (every rise in energy) — on a 128 BPM track it gave 309 uneven "beats" (snares, hi-hats, the
// melody) where there are 264 evenly spaced ones, so cuts on its grid drifted off the music. This follows Ellis 2007:
// an onset-strength envelope (log-energy flux, 100 per second, the low end weighted for the kick) → its autocorrelation over
// 60–200 BPM with a preference for ~120 BPM (the octave errors of autocorrelation) → dynamic programming that picks onsets
// one period apart, allowing a little drift (live music), traced back from the strongest end.
export interface BeatTrack { bpm: number; beats: number[]; strength: number[]; /** more than one when the tempo changes */ tempos?: { at: number; bpm: number }[] }
const ENV_RATE = 100;
function onsetEnvelope(samples: Float32Array, rate: number, bassOnly = false): Float32Array {
  const hop = Math.max(1, Math.round(rate / ENV_RATE)), win = hop * 2, n = Math.max(0, Math.floor((samples.length - win) / hop) + 1);
  // a one-pole low-pass (~150 Hz) for the kick and bass, beside the full band
  const a = Math.exp((-2 * Math.PI * 150) / rate); let lp = 0; const low = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i++) { lp = (1 - a) * samples[i] + a * lp; low[i] = lp; }
  const full = new Float32Array(n), bass = new Float32Array(n);
  for (let k = 0; k < n; k++) { let s = 0, b = 0; const i0 = k * hop; for (let j = i0; j < i0 + win; j++) { s += samples[j] * samples[j]; b += low[j] * low[j]; } full[k] = Math.log(1e-9 + s / win); bass[k] = Math.log(1e-9 + b / win); }
  const env = new Float32Array(n);
  for (let k = 1; k < n; k++) env[k] = (bassOnly ? 0 : Math.max(0, full[k] - full[k - 1])) + 1.5 * Math.max(0, bass[k] - bass[k - 1]);
  // take away the slow trend (a 1 s moving mean) and smooth a little (3 frames)
  const out = new Float32Array(n), W = ENV_RATE / 2; let acc = 0;
  const pre = new Float32Array(n + 1); for (let k = 0; k < n; k++) pre[k + 1] = pre[k] + env[k];
  for (let k = 0; k < n; k++) { const lo = Math.max(0, k - W), hi = Math.min(n, k + W); acc = (pre[hi] - pre[lo]) / (hi - lo); out[k] = Math.max(0, env[k] - acc); }
  const sm = new Float32Array(n); for (let k = 0; k < n; k++) sm[k] = (out[Math.max(0, k - 1)] + 2 * out[k] + out[Math.min(n - 1, k + 1)]) / 4;
  let sd = 0; for (let k = 0; k < n; k++) sd += sm[k] * sm[k]; sd = Math.sqrt(sd / Math.max(1, n)) || 1;
  for (let k = 0; k < n; k++) sm[k] /= sd;
  return sm;
}
/** the tempo in beats per minute (60–200), from the onset envelope's autocorrelation with a soft preference for ~120 BPM */
export function tempoOf(env: Float32Array, envRate = ENV_RATE): number {
  const n = env.length; if (n < envRate * 2) return 120;
  const lagLo = Math.floor((60 * envRate) / 200), lagHi = Math.min(n - 1, Math.ceil((60 * envRate) / 60));
  const acN = Math.min(n - 1, lagHi * 4 + 2), ac = new Float32Array(acN + 2);   // up to 4× the longest lag: every candidate gets its whole comb
  for (let L = 1; L <= acN; L++) { let s = 0; for (let i = L; i < n; i++) s += env[i] * env[i - L]; ac[L] = s / (n - L); }
  const at = (x: number) => { const i = Math.floor(x), f = x - i; return i + 1 < ac.length ? ac[i] * (1 - f) + ac[i + 1] * f : 0; };
  let best = 0, bestL = (60 * envRate) / 120;
  for (let L = lagLo; L <= lagHi; L++) {
    // the lag and its multiples agree (a comb), weighted by a log-normal prior centred on 120 BPM (one octave wide)
    let s = 0; for (let m = 1; m <= 4 && L * m <= acN; m++) s += at(L * m) / m;
    const bpm = (60 * envRate) / L, w = Math.exp(-0.5 * Math.pow(Math.log2(bpm / 120) / 0.9, 2));
    if (s * w > best) { best = s * w; bestL = L; }
  }
  // refine between whole lags (parabola through the neighbours) for a tempo better than ±1 BPM
  const y0 = at(bestL - 1), y1 = at(bestL), y2 = at(bestL + 1), den = y0 - 2 * y1 + y2;
  const Lf = den < 0 ? bestL + Math.max(-0.5, Math.min(0.5, (0.5 * (y0 - y2)) / den)) : bestL;
  return Math.round(((60 * envRate) / Lf) * 100) / 100;
}
/** beats one period apart, placed on the onsets (dynamic programming; `tight` is how strongly the period is kept) */
export function beatTrack(samples: Float32Array, rate: number, opts: { bpm?: number; tight?: number } = {}): BeatTrack {
  const one = track1(samples, rate, opts); if (opts.bpm || !one.bpm) return one;
  // (v388) a song whose tempo changes: each stretch gets its own beats, and the change lands where the new beats begin
  const cuts = tempoChanges(samples, rate); if (!cuts.length) return one;
  const out: BeatTrack = { bpm: 0, beats: [], strength: [], tempos: [] }; let long = 0;
  for (let i = 0; i <= cuts.length; i++) { const a = i ? cuts[i - 1].at : 0, b = i < cuts.length ? cuts[i].at : samples.length / rate, bpm = i ? cuts[i - 1].bpm : cuts[0].from;
    const r = track1(samples.subarray(Math.round(a * rate), Math.round(b * rate)), rate, { ...opts, bpm }); out.tempos!.push({ at: Math.round(a * 1000) / 1000, bpm: r.bpm });
    r.beats.forEach((x, k) => { const v = Math.round((x + a) * 1000) / 1000, last = out.beats[out.beats.length - 1]; if (last != null && v - last < 30 / Math.max(bpm, r.bpm || bpm)) return; out.beats.push(v); out.strength.push(r.strength[k]); });
    if (b - a > long) { long = b - a; out.bpm = r.bpm; } }
  return out;
}
/** where the tempo changes for good (≥ 6 s on each side, by more than 4 %; a doubled or halved reading is the same tempo) */
function tempoChanges(x: Float32Array, rate: number): { at: number; from: number; bpm: number }[] {
  const secs = x.length / rate, W = 8, H = 2; if (secs < 14) return [];
  const w: { t: number; bpm: number }[] = [], base = tempoOf(onsetEnvelope(x, rate, true));
  for (let t = 0; t + W <= secs + 0.5; t += H) { const s = x.subarray(Math.round(t * rate), Math.round((t + W) * rate)), e = onsetEnvelope(s, rate, true); let m = 0; for (let i = 0; i < e.length; i++) m = Math.max(m, e[i]); if (m < 1e-3) continue; let bpm = tempoOf(e); const prev = w.length ? w[w.length - 1].bpm : base; for (const k of [0.5, 2]) if (Math.abs(bpm * k - prev) / prev < 0.04) bpm *= k; w.push({ t: t + W / 2, bpm }); }
  const med = (a: { bpm: number }[]) => a.map((q) => q.bpm).sort((p, q) => p - q)[Math.floor(a.length / 2)], runs: { from: number; to: number; bpm: number }[] = [];
  for (let i = 0; i < w.length; ) { let j = i + 1; while (j < w.length && Math.abs(w[j].bpm - med(w.slice(i, j))) / w[j].bpm < 0.04) j++; if (j - i >= 2) { const bpm = med(w.slice(i, j)), last = runs[runs.length - 1]; if (last && Math.abs(last.bpm - bpm) / bpm < 0.04) last.to = w[j - 1].t; else runs.push({ from: w[i].t, to: w[j - 1].t, bpm }); } i = j; }
  if (runs.length < 2 || runs.length > 8) return [];
  const env = onsetEnvelope(x, rate, true), out: { at: number; from: number; bpm: number }[] = [], at = (t: number) => { const k = Math.round((t * rate) / Math.max(1, Math.round(rate / ENV_RATE))) - 1; let m = 0; for (let j = Math.max(0, k - 3); j <= Math.min(env.length - 1, k + 3); j++) m = Math.max(m, env[j]); return Math.min(m, 3); };
  for (let i = 1; i < runs.length; i++) { const A = runs[i - 1], B = runs[i], a0 = Math.max(0, A.to - W / 2), b1 = Math.min(secs, B.from + W / 2), off = Math.max(0, A.from - W / 2), far = Math.min(secs, B.to + W / 2), la = track1(x.subarray(Math.round(off * rate), Math.round(A.to * rate)), rate, { bpm: A.bpm }).beats.map((v) => v + off), rb = track1(x.subarray(Math.round(B.from * rate), Math.round(far * rate)), rate, { bpm: B.bpm }).beats.map((v) => v + B.from);
    if (!la.length || !rb.length) continue; // each side's own beat as a straight line through its steady part (the two beats beside the change are not trusted)
    const line = (q: number[], d: number, end: boolean) => { const m = q.length < 7 ? q : end ? q.slice(-18, -2) : q.slice(2, 18), n = m.length, mi = (n - 1) / 2, mt = m.reduce((s, v) => s + v, 0) / n; let a = 0, b = 0; m.forEach((v, k) => { a += (k - mi) * (v - mt); b += (k - mi) ** 2; }); const p = b ? a / b : d; const P = Math.abs(p - d) / d < 0.04 ? p : d; return { p: P, t: mt + (mi % 1) * P }; }, la0 = line(la, 60 / A.bpm, true), rb0 = line(rb, 60 / B.bpm, false), pa = la0.p, pb = rb0.p; let best = -Infinity, cut = 0; const hits = [...la, ...rb].map(at).sort((p, q) => p - q), need = (hits[Math.floor(hits.length / 2)] || 1) * 0.68;
    // both beats are carried into the stretch between them; the change is where the old ones stop landing on kicks and the new ones start
    const L: number[] = [], R: number[] = []; for (let t = la0.t; t < b1; t += pa) if (t >= a0) L.push(t); for (let t = rb0.t; t > a0; t -= pb) if (t <= b1) R.unshift(t);
    for (const c of R) { let s = 0, n = 0; for (const t of L) if (t < c - 0.05) { s += at(t); n++; } for (const t of R) if (t >= c) { s += at(t); n++; } const v = s - n * need; if (v > best + 1e-6) { best = v; cut = c; } }
    out.push({ at: Math.max(0, cut - 0.06), from: A.bpm, bpm: B.bpm }); }
  return out.filter((c, i) => c.at > (i ? out[i - 1].at : 0) + 3 && secs - c.at > 3);
}
function track1(samples: Float32Array, rate: number, opts: { bpm?: number; tight?: number } = {}): BeatTrack {
  let ms = 0; for (let i = 0; i < samples.length; i += 7) ms += samples[i] * samples[i]; ms /= Math.max(1, samples.length / 7);
  if (Math.sqrt(ms) < 1e-4) return { bpm: 0, beats: [], strength: [] };   // silence
  const env = onsetEnvelope(samples, rate), n = env.length; if (n < ENV_RATE) return { bpm: 0, beats: [], strength: [] };
  // the tempo from the low end (the kick and the bass keep the beat; hi-hats on the 8ths double it), checked against the full band
  const tb = tempoOf(onsetEnvelope(samples, rate, true)), tf = tempoOf(env);
  const bpm = opts.bpm || (Math.abs(tb - tf) / tf < 0.04 || Math.abs(tb * 2 - tf) / tf < 0.04 || Math.abs(tb / 2 - tf) / tf < 0.04 ? tb : tf);
  const P = (60 * ENV_RATE) / bpm, tight = opts.tight ?? 100;
  const score = new Float64Array(n), from = new Int32Array(n).fill(-1);
  const lo = Math.round(P / 2), hi = Math.round(P * 2);
  for (let t = 0; t < n; t++) {
    let bestS = 0, bestJ = -1;
    for (let d = lo; d <= hi && d <= t; d++) { const j = t - d, pen = -tight * Math.pow(Math.log(d / P), 2), s = score[j] + pen; if (bestJ < 0 || s > bestS) { bestS = s; bestJ = j; } }
    score[t] = env[t] + (bestJ >= 0 && bestS > 0 ? bestS : 0); from[t] = bestJ >= 0 && bestS > 0 ? bestJ : -1;
  }
  // end on the best-scoring frame within the last period, then follow the chain back
  let end = n - 1, top = -Infinity; for (let t = Math.max(0, n - Math.ceil(P)); t < n; t++) if (score[t] > top) { top = score[t]; end = t; }
  const idx: number[] = []; for (let t = end; t >= 0; t = from[t]) { idx.push(t); if (from[t] < 0) break; }
  idx.reverse();
  // each beat between frames: the onset peak's own position (a parabola through it and its neighbours)
  let pos = idx.map((k) => { const y0 = env[Math.max(0, k - 1)], y1 = env[k], y2 = env[Math.min(n - 1, k + 1)], d = y0 - 2 * y1 + y2; return d < 0 ? k + Math.max(-0.5, Math.min(0.5, (0.5 * (y0 - y2)) / d)) : k; });
  // evenly spaced like the music: each beat moved onto a straight line fitted through its neighbours (±4 beats) — the tempo may
  // still drift slowly, but no beat jumps a frame early or late
  pos = pos.map((_, i) => { const a = Math.max(0, i - 4), b = Math.min(pos.length - 1, i + 4); let sx = 0, sy = 0, sxx = 0, sxy = 0, m = 0;
    for (let j = a; j <= b; j++) { sx += j; sy += pos[j]; sxx += j * j; sxy += j * pos[j]; m++; } const den = m * sxx - sx * sx; if (m < 3 || !den) return pos[i];
    const k = (m * sxy - sx * sy) / den, c = (sy - k * sx) / m; return k * i + c; });
  // the chain may start late (a quiet intro) or stop early: extend it one period at a time while it stays inside the music
  const step = pos.length > 1 ? (pos[pos.length - 1] - pos[0]) / (pos.length - 1) : P;
  while (pos.length && pos[0] - step >= 0) pos.unshift(pos[0] - step);
  while (pos.length && pos[pos.length - 1] + step <= n - 1) pos.push(pos[pos.length - 1] + step);
  const hop = Math.max(1, Math.round(rate / ENV_RATE)), sec = hop / rate;
  const beats = pos.map((k) => Math.round((k * sec + sec) * 1000) / 1000);   // + one hop: the flux is measured at the end of its window
  const strength = pos.map((x) => { const k = Math.round(x); let m = 0; for (let j = Math.max(0, k - 2); j <= Math.min(n - 1, k + 2); j++) m = Math.max(m, env[j]); return Math.round(m * 1000) / 1000; });
  return { bpm: Math.round((60 / (step * sec)) * 10) / 10, beats, strength };
}

// loud spans (speech) — for ducking music under a voice, and later for cutting silences
export function loudSpans(samples: Float32Array, rate: number, opts: { threshold?: number; minSilence?: number; pad?: number } = {}): [number, number][] {
  const th = opts.threshold ?? 0.02, minSil = opts.minSilence ?? 0.35, pad = opts.pad ?? 0.08, hop = Math.round(rate / 50);
  const spans: [number, number][] = []; let on = -1, quiet = 0;
  for (let i = 0; i < samples.length; i += hop) {
    let s = 0; const e = Math.min(samples.length, i + hop); for (let j = i; j < e; j++) s += samples[j] * samples[j];
    const rms = Math.sqrt(s / Math.max(1, e - i)), t = i / rate;
    if (rms >= th) { if (on < 0) on = t; quiet = 0; } else if (on >= 0) { quiet += hop / rate; if (quiet >= minSil) { spans.push([Math.max(0, on - pad), t - quiet + pad]); on = -1; quiet = 0; } }
  }
  if (on >= 0) spans.push([Math.max(0, on - pad), samples.length / rate]);
  return spans.map(([a, b]) => [Math.round(a * 1000) / 1000, Math.round(b * 1000) / 1000]);
}

// the ducking gain at time t: `amount` lower while any span is speaking, with short ramps
export function duckGain(spans: [number, number][], t: number, amount: number, ramp = 0.15): number {
  let g = 1;
  for (const [a, b] of spans) {
    if (t >= a - ramp && t <= b + ramp) {
      const k = t < a ? (t - (a - ramp)) / ramp : t > b ? 1 - (t - b) / ramp : 1;
      g = Math.min(g, 1 - amount * Math.max(0, Math.min(1, k)));
    }
  }
  return g;
}

// ================= (v278) noise removal for the export: a spectral gate. The noise's level per frequency is measured on the quietest
// tenth of the clip; each moment's frequencies under it (×1.6) are turned down (never below 15 %), smoothed over time and frequency.
function fft(re: Float32Array, im: Float32Array, inv: boolean) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (2 * Math.PI / len) * (inv ? 1 : -1), wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) { const u = i + k, v = u + len / 2, tr = re[v] * cr - im[v] * ci, ti = re[v] * ci + im[v] * cr;
        re[v] = re[u] - tr; im[v] = im[u] - ti; re[u] += tr; im[u] += ti; const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr; } }
  }
  if (inv) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}
export function denoise278(x: Float32Array, N = 1024): Float32Array {
  const H = N / 2, bins = H + 1, win = new Float32Array(N); for (let i = 0; i < N; i++) win[i] = Math.sqrt(0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
  const frames = Math.max(1, Math.ceil(x.length / H) + 1), mags: Float32Array[] = [], energy: number[] = [];
  const re = new Float32Array(N), im = new Float32Array(N);
  for (let f = 0; f < frames; f++) { const s = f * H - H; re.fill(0); im.fill(0); for (let i = 0; i < N; i++) { const j = s + i; re[i] = j >= 0 && j < x.length ? x[j] * win[i] : 0; }
    fft(re, im, false); const m = new Float32Array(bins); let e = 0; for (let k = 0; k < bins; k++) { m[k] = Math.hypot(re[k], im[k]); e += m[k] * m[k]; } mags.push(m); energy.push(e); }
  const order = energy.map((e, i) => [e, i]).sort((a, b) => a[0] - b[0]); const quiet = order.slice(0, Math.max(1, Math.round(frames * 0.1))).map((q) => q[1]);
  const noise = new Float32Array(bins); for (const i of quiet) for (let k = 0; k < bins; k++) noise[k] += mags[i][k] / quiet.length;
  const out = new Float32Array(x.length); let prev = new Float32Array(bins).fill(1);
  for (let f = 0; f < frames; f++) {
    const s = f * H - H; re.fill(0); im.fill(0); for (let i = 0; i < N; i++) { const j = s + i; re[i] = j >= 0 && j < x.length ? x[j] * win[i] : 0; }
    fft(re, im, false); const g = new Float32Array(bins);
    for (let k = 0; k < bins; k++) { const m = mags[f][k], t = noise[k] * 1.6; const raw = m <= 1e-9 ? 0.15 : Math.max(0.15, Math.min(1, (m - t) / m + 0.15)); g[k] = Math.max(raw, prev[k] * 0.6); }
    const gs = new Float32Array(bins); for (let k = 0; k < bins; k++) gs[k] = (g[Math.max(0, k - 1)] + g[k] + g[Math.min(bins - 1, k + 1)]) / 3; prev = gs;
    for (let k = 0; k < bins; k++) { re[k] *= gs[k]; im[k] *= gs[k]; if (k > 0 && k < H) { re[N - k] *= gs[k]; im[N - k] *= gs[k]; } }
    fft(re, im, true); for (let i = 0; i < N; i++) { const j = s + i; if (j >= 0 && j < x.length) out[j] += re[i] * win[i]; }
  }
  return out;
}
/** (v278) how far a track is lowered under the voices: its own amount, else the project's; voice tracks are never lowered */
export function duckOf(p: { ducking: { amount: number; voiceTracks: string[] } }, tr: { id: string; duck?: number | null }): number {
  if (p.ducking.voiceTracks.includes(tr.id)) return 0; return tr.duck == null ? p.ducking.amount : Math.max(0, Math.min(1, tr.duck));
}
