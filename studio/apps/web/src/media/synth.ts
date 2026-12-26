// (v245) The synthesizers that play a score written in code (editor-core compose): a soft pad, a bass, a lead and a pluck, a kick,
// a snare and a hi-hat — all made from the browser's own oscillators and noise, mixed offline, so the same score always sounds the
// same. Free; nothing downloaded.
import { hz } from "@nooi/editor-core";
export { compose } from "@nooi/editor-core";   // (v357) for tests: the score and its render together
import type { Note } from "@nooi/editor-core";

export async function renderScore(notes: Note[], dur: number, rate = 44100): Promise<AudioBuffer> {
  const len = Math.ceil((dur + 0.6) * rate), ctx = new OfflineAudioContext(2, len, rate);
  const master = ctx.createGain(); master.gain.value = 0.8; const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; master.connect(comp).connect(ctx.destination);
  master.gain.setValueAtTime(0.8, Math.max(0, dur - 1.6)); master.gain.linearRampToValueAtTime(0.0001, dur + 0.4);   // the end fades out
  const noise = ctx.createBuffer(1, rate, rate), nd = noise.getChannelData(0); let s = 12345; for (let i = 0; i < nd.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; nd[i] = (s / 0x7fffffff) * 2 - 1; }
  const pan = (v: number) => { const p = ctx.createStereoPanner(); p.pan.value = v; p.connect(master); return p; };
  const busPad = ctx.createBiquadFilter(); busPad.type = "lowpass"; busPad.frequency.value = 1400; busPad.connect(pan(0));
  const env = (g: GainNode, t: number, a: number, d: number, peak: number, rel: number) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setValueAtTime(peak, t + Math.max(a, d - rel)); g.gain.exponentialRampToValueAtTime(0.0001, t + d + rel); };
  // (v357) a hall for the piano and the violin: a short stereo impulse (decaying noise) — they sound in a room, not in a box
  let hall: ConvolverNode | null = null, dry: GainNode | null = null;
  if (notes.some((n) => ["piano", "violin", "strings"].includes(n.inst))) {
    const L = Math.floor(rate * 2.4), ir = ctx.createBuffer(2, L, rate); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let z = 77 + ch * 991; for (let i = 0; i < L; i++) { z = (z * 1103515245 + 12345) & 0x7fffffff; d[i] = ((z / 0x7fffffff) * 2 - 1) * Math.pow(1 - i / L, 3.2) * (i < rate * 0.012 ? i / (rate * 0.012) : 1); } }
    hall = ctx.createConvolver(); hall.buffer = ir; const wet = ctx.createGain(); wet.gain.value = 0.32; hall.connect(wet).connect(master); dry = ctx.createGain(); dry.gain.value = 0.85; dry.connect(master);
  }
  for (const n of notes) {
    const t = Math.max(0, n.t), f = hz(n.midi);   // (v357) a note a hair before 0 (a human touch) would stop the whole render
    if ((n.inst === "piano" || n.inst === "violin") && hall && dry) { (n.inst === "piano" ? piano357 : violin357)(ctx, n, f, t, [hall, dry], noise); continue; }
    if (FILM372.has(n.inst)) { film372(ctx, n, f, t, { master, hall, dry, noise, pan }); continue; }
    if (n.inst === "pad") { for (const det of [-7, 7]) { const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = f; o.detune.value = det; const g = ctx.createGain(); env(g, t, 0.35, n.d, 0.035 * n.v, 0.4); o.connect(g).connect(busPad); o.start(t); o.stop(t + n.d + 0.5); } }
    else if (n.inst === "bass") { const o = ctx.createOscillator(); o.type = "triangle"; o.frequency.value = f; const o2 = ctx.createOscillator(); o2.type = "square"; o2.frequency.value = f; const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 380;
      const g = ctx.createGain(), g2 = ctx.createGain(); g2.gain.value = 0.25; env(g, t, 0.01, n.d, 0.32 * n.v, 0.06); o.connect(g); o2.connect(g2).connect(g); g.connect(lp).connect(pan(0)); o.start(t); o2.start(t); o.stop(t + n.d + 0.1); o2.stop(t + n.d + 0.1); }
    else if (n.inst === "lead" || n.inst === "pluck") { const o = ctx.createOscillator(); o.type = n.inst === "lead" ? "square" : "triangle"; o.frequency.value = f; const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = n.inst === "lead" ? 2600 : 3800;
      const g = ctx.createGain(); if (n.inst === "pluck") { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.2 * n.v, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(0.6, n.d + 0.3)); } else env(g, t, 0.02, n.d, 0.09 * n.v, 0.08);
      o.connect(lp).connect(g).connect(pan(n.inst === "lead" ? -0.18 : 0.22)); o.start(t); o.stop(t + n.d + 0.6); }
    else if (n.inst === "kick") { const o = ctx.createOscillator(); o.type = "sine"; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12); const g = ctx.createGain(); g.gain.setValueAtTime(0.9 * n.v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3); o.connect(g).connect(pan(0)); o.start(t); o.stop(t + 0.32); }
    else if (n.inst === "snare" || n.inst === "hat") { const src = ctx.createBufferSource(); src.buffer = noise; const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = n.inst === "hat" ? 7000 : 1600; const g = ctx.createGain(), dd = n.inst === "hat" ? 0.05 : 0.16;
      g.gain.setValueAtTime(n.inst === "hat" ? 0.18 * n.v : 0.5 * n.v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dd); src.connect(hp).connect(g).connect(pan(n.inst === "hat" ? 0.3 : 0)); src.start(t, (n.t * 7.31) % 0.5); src.stop(t + dd + 0.02);
      if (n.inst === "snare") { const o = ctx.createOscillator(); o.frequency.value = 185; const g2 = ctx.createGain(); g2.gain.setValueAtTime(0.25 * n.v, t); g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.1); o.connect(g2).connect(pan(0)); o.start(t); o.stop(t + 0.12); } }
  }
  return ctx.startRendering();
}

// (v357) a piano note: struck strings — partials slightly sharper than whole multiples (stiff strings), two strings a hair apart in
// tune, higher partials fading sooner, a soft felt-hammer knock at the start. Each pitch is written once into a sample (plain maths,
// cached per render) and played as a buffer — thousands of oscillators made the render take minutes; the damper closes at the end.
const PIANO357 = new WeakMap<OfflineAudioContext, Map<number, AudioBuffer>>();
function pianoSample357(ctx: OfflineAudioContext, midi: number): AudioBuffer {
  let m = PIANO357.get(ctx); if (!m) { m = new Map(); PIANO357.set(ctx, m); } const got = m.get(midi); if (got) return got;
  const rate = ctx.sampleRate, f = 440 * Math.pow(2, (midi - 69) / 12), T0 = Math.max(0.9, 4.2 - (midi - 40) * 0.05), len = Math.ceil(rate * Math.min(5, T0 * 1.6 + 0.3)), B = 0.00035;
  const buf = ctx.createBuffer(1, len, rate), d = buf.getChannelData(0);
  for (let k = 1; k <= 9; k++) { const fk = k * f * Math.sqrt(1 + B * k * k); if (fk > 9000) break; const amp = 0.16 * Math.pow(k, -1.25), tk = T0 / (1 + 0.45 * (k - 1)) / 3;
    for (const det of [0.9993, 1.0007]) { const w = (2 * Math.PI * fk * det) / rate, dec = Math.exp(-1 / (tk * rate)); let e = amp / 2, ph = k * 0.7;
      for (let n = 0; n < len; n++) { d[n] += e * Math.sin(ph); ph += w; e *= dec; } } }
  let z = midi * 7919; const hk = Math.floor(rate * 0.03); for (let n = 0; n < hk; n++) { z = (z * 1103515245 + 12345) & 0x7fffffff; d[n] += ((z / 0x7fffffff) * 2 - 1) * 0.04 * (1 - n / hk); }   // the hammer
  for (let n = 0; n < Math.min(len, 132); n++) d[n] *= n / 132;   // a 3 ms attack
  m.set(midi, buf); return buf;
}
function piano357(ctx: OfflineAudioContext, n: Note, f: number, t: number, outs: AudioNode[], _noise: AudioBuffer) {
  void f; const src = ctx.createBufferSource(); src.buffer = pianoSample357(ctx, n.midi); const g = ctx.createGain(); for (const o of outs) g.connect(o);
  const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2500 + 6000 * n.v;   // softer notes are darker
  g.gain.setValueAtTime(n.v, t); g.gain.setValueAtTime(n.v, t + n.d); g.gain.setTargetAtTime(0.0001, t + n.d, 0.08);
  src.connect(lp).connect(g); src.start(t); src.stop(t + n.d + 0.6);
}
// a violin note: a bowed string (a bright saw) shaped by the violin's body (a few resonances), the bow's hiss, a slow swell at the
// start, vibrato that grows in after a moment and a short release when the bow lifts
function violin357(ctx: OfflineAudioContext, n: Note, f: number, t: number, outs: AudioNode[], noise: AudioBuffer) {
  const end = t + n.d, o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = f;
  const vib = ctx.createOscillator(); vib.frequency.value = 5.6; const vd = ctx.createGain(); vd.gain.setValueAtTime(0, t); vd.gain.linearRampToValueAtTime(0, t + 0.22); vd.gain.linearRampToValueAtTime(f * 0.011, t + 0.6); vib.connect(vd).connect(o.frequency);
  const body = ctx.createGain(); let node: AudioNode = o;
  for (const [fr, q, gdb] of [[290, 4, 9], [480, 3, 6], [1000, 2.5, 3], [2700, 2, 5], [3700, 3, 3]] as [number, number, number][]) { const pk = ctx.createBiquadFilter(); pk.type = "peaking"; pk.frequency.value = fr; pk.Q.value = q; pk.gain.value = gdb; node.connect(pk); node = pk; }
  const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 6500; const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 180; node.connect(lp).connect(hp).connect(body);
  const a = ctx.createGain(), pk = 0.075 * n.v; a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(pk * 0.75, t + 0.12); a.gain.linearRampToValueAtTime(pk, t + Math.min(0.5, n.d * 0.6));
  a.gain.setValueAtTime(pk, Math.max(t + 0.13, end - 0.06)); a.gain.linearRampToValueAtTime(0.0001, end + 0.22); body.connect(a); for (const x of outs) a.connect(x);
  const bow = ctx.createBufferSource(); bow.buffer = noise; bow.loop = true; const bb = ctx.createBiquadFilter(); bb.type = "bandpass"; bb.frequency.value = 3200; bb.Q.value = 0.7; const bg = ctx.createGain(); bg.gain.value = 0.05; bow.connect(bb).connect(bg).connect(a);
  o.start(t); vib.start(t); bow.start(t); o.stop(end + 0.3); vib.stop(end + 0.3); bow.stop(end + 0.3);
}

// (v372) the voices of a product film: a watch's tick, a deep sine that ducks for the drum, a filtered pulse, a string section
// (six bows a hair apart, slow to speak), a low hit with a tail, a rising wash of noise, and the room's air
const FILM372 = new Set(["tick", "sub", "pulse", "strings", "boom", "riser", "air"]);
function film372(ctx: OfflineAudioContext, n: Note, f: number, t: number, o: { master: GainNode; hall: ConvolverNode | null; dry: GainNode | null; noise: AudioBuffer; pan: (v: number) => AudioNode }) {
  const g = ctx.createGain(), end = t + n.d, osc = (type: OscillatorType, fr: number, det = 0) => { const q = ctx.createOscillator(); q.type = type; q.frequency.value = fr; q.detune.value = det; return q; }, wash = () => { const s = ctx.createBufferSource(); s.buffer = o.noise; s.loop = true; return s; }, filt = (type: BiquadFilterType, fr: number, q = 0.7) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = fr; b.Q.value = q; return b; };
  if (n.inst === "tick") { const s = wash(), b = filt("bandpass", f * 2.1, 9), b2 = filt("highpass", 1800); g.gain.setValueAtTime(0.9 * n.v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.035); s.connect(b).connect(b2).connect(g); const w = ctx.createGain(); w.gain.value = 0.5; g.connect(o.pan(n.midi > 94 ? -0.22 : 0.22)); if (o.hall) g.connect(w).connect(o.hall); s.start(t, (t * 3.7) % 0.7); s.stop(t + 0.05); }
  else if (n.inst === "sub") { const a = osc("sine", f), b = osc("triangle", f * 2), bg = ctx.createGain(), lp = filt("lowpass", 300); bg.gain.value = 0.12; g.gain.setValueAtTime(0.0001, t); const pk = 0.14 * n.v, up = Math.min(0.16, n.d * 0.35); g.gain.linearRampToValueAtTime(pk, t + up); g.gain.linearRampToValueAtTime(pk * 0.8, Math.max(t + up + 0.01, end - 0.12)); g.gain.linearRampToValueAtTime(0.0001, end); a.connect(g); b.connect(bg).connect(g); g.connect(lp).connect(o.master); a.start(t); b.start(t); a.stop(end); b.stop(end); }
  else if (n.inst === "pulse") { const a = osc("sawtooth", f, -6), b = osc("sawtooth", f, 7), lp = filt("lowpass", 300, 3); lp.frequency.setValueAtTime(420 + 1500 * n.v, t); lp.frequency.exponentialRampToValueAtTime(260, t + 0.13); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.27 * n.v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + n.d + 0.09); a.connect(lp); b.connect(lp); lp.connect(g).connect(o.master); if (o.hall) { const w = ctx.createGain(); w.gain.value = 0.25; g.connect(w).connect(o.hall); } a.start(t); b.start(t); a.stop(end + 0.12); b.stop(end + 0.12); }
  else if (n.inst === "strings") { const lp = filt("lowpass", 900 + 1900 * n.v), bd = filt("peaking", 620, 1.2), hp = filt("highpass", 170); bd.gain.value = 3; for (let i = 0; i < 6; i++) { const a = osc("sawtooth", f, (i - 2.5) * 4.2), v = osc("sine", 4.6 + i * 0.23), vg = ctx.createGain(); vg.gain.value = f * 0.0035; v.connect(vg).connect(a.frequency); a.connect(lp); a.start(t); v.start(t); a.stop(end + 0.5); v.stop(end + 0.5); } const pk = 0.044 * n.v; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(pk * 0.55, t + 0.22); g.gain.linearRampToValueAtTime(pk, t + n.d * 0.7); g.gain.setValueAtTime(pk, end - 0.05); g.gain.linearRampToValueAtTime(0.0001, end + 0.4); lp.connect(bd).connect(hp).connect(g); if (o.hall) g.connect(o.hall); g.connect(o.dry || o.master); }
  else if (n.inst === "boom") { const a = osc("sine", 95); a.frequency.setValueAtTime(110, t); a.frequency.exponentialRampToValueAtTime(31, t + 0.35); g.gain.setValueAtTime(0.5 * n.v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4); a.connect(g).connect(o.master); const s = wash(), lp = filt("lowpass", 240), sg = ctx.createGain(); sg.gain.setValueAtTime(0.5 * n.v, t); sg.gain.exponentialRampToValueAtTime(0.0001, t + 1.1); s.connect(lp).connect(sg).connect(o.hall || o.master); a.start(t); s.start(t); a.stop(t + 2.5); s.stop(t + 1.2); }
  else if (n.inst === "riser") { const s = wash(), b = filt("bandpass", 400, 1.4); b.frequency.setValueAtTime(300, t); b.frequency.exponentialRampToValueAtTime(6500, end); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16 * n.v, end - 0.03); g.gain.linearRampToValueAtTime(0.0001, end); const a = osc("sawtooth", 110), ag = ctx.createGain(), al = filt("lowpass", 900); a.frequency.exponentialRampToValueAtTime(440, end); ag.gain.value = 0.16; s.connect(b).connect(g); a.connect(al).connect(ag).connect(g); g.connect(o.master); if (o.hall) g.connect(o.hall); s.start(t); a.start(t); s.stop(end); a.stop(end); }
  else { const s = wash(), lp = filt("lowpass", 520), hp = filt("highpass", 120); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.018 * n.v, t + 1.5); g.gain.setValueAtTime(0.018 * n.v, Math.max(t + 1.6, end - 1.5)); g.gain.linearRampToValueAtTime(0.0001, end); s.connect(lp).connect(hp).connect(g).connect(o.master); s.start(t); s.stop(end); }
}
