// Sound effects made on the device (Web Audio, no recordings, no licences): each is a few oscillators and filtered noise rendered
// offline into a WAV file — then it is an ordinary sound in the library and on the timeline.
import { encodeWav } from "../engine/wav";

type Make = (c: OfflineAudioContext, out: AudioNode) => void;
const RATE = 44100;
const noise = (c: OfflineAudioContext, sec: number) => { const b = c.createBuffer(1, Math.ceil(sec * RATE), RATE), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = c.createBufferSource(); s.buffer = b; return s; };
const env = (c: OfflineAudioContext, pts: [number, number][], kind: "lin" | "exp" = "lin") => { const g = c.createGain(); g.gain.setValueAtTime(pts[0][1], pts[0][0]); for (const [t, v] of pts.slice(1)) kind === "exp" ? g.gain.exponentialRampToValueAtTime(Math.max(1e-4, v), t) : g.gain.linearRampToValueAtTime(v, t); return g; };
const tone = (c: OfflineAudioContext, type: OscillatorType, f: [number, number][], out: AudioNode, t0 = 0, t1 = 1) => { const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f[0][1], f[0][0]); for (const [t, v] of f.slice(1)) o.frequency.exponentialRampToValueAtTime(v, t); o.connect(out); o.start(t0); o.stop(t1); };

export const SFX: { id: string; en: string; ar: string; sec: number; make: Make }[] = [
  { id: "whoosh", en: "Whoosh", ar: "حفيف", sec: 0.9, make: (c, out) => { const n = noise(c, 0.9), f = c.createBiquadFilter(); f.type = "bandpass"; f.Q.value = 1.2; f.frequency.setValueAtTime(250, 0); f.frequency.exponentialRampToValueAtTime(3200, 0.55); f.frequency.exponentialRampToValueAtTime(900, 0.9); const g = env(c, [[0, 0], [0.45, 0.9], [0.9, 0]]); n.connect(f).connect(g).connect(out); n.start(); } },
  { id: "swoosh", en: "Swoosh", ar: "سووش", sec: 0.45, make: (c, out) => { const n = noise(c, 0.45), f = c.createBiquadFilter(); f.type = "bandpass"; f.Q.value = 2; f.frequency.setValueAtTime(5000, 0); f.frequency.exponentialRampToValueAtTime(600, 0.45); const g = env(c, [[0, 0], [0.08, 0.8], [0.45, 0]]); n.connect(f).connect(g).connect(out); n.start(); } },
  { id: "pop", en: "Pop", ar: "فرقعة", sec: 0.2, make: (c, out) => { const g = env(c, [[0, 0.9], [0.18, 0.001]], "exp"); g.connect(out); tone(c, "sine", [[0, 700], [0.12, 140]], g, 0, 0.2); } },
  { id: "click", en: "Click", ar: "نقرة", sec: 0.06, make: (c, out) => { const n = noise(c, 0.06), f = c.createBiquadFilter(); f.type = "highpass"; f.frequency.value = 2500; const g = env(c, [[0, 0.9], [0.03, 0.001]], "exp"); n.connect(f).connect(g).connect(out); n.start(); } },
  { id: "ding", en: "Ding", ar: "رنين", sec: 1.4, make: (c, out) => { const g = env(c, [[0, 0.6], [1.4, 0.001]], "exp"); g.connect(out); tone(c, "sine", [[0, 1320]], g, 0, 1.4); const g2 = env(c, [[0, 0.25], [0.8, 0.001]], "exp"); g2.connect(out); tone(c, "sine", [[0, 2640]], g2, 0, 1.4); } },
  { id: "riser", en: "Riser", ar: "تصاعد", sec: 2.2, make: (c, out) => { const g = env(c, [[0, 0.02], [2.1, 0.5], [2.2, 0]]); g.connect(out); tone(c, "sawtooth", [[0, 180], [2.2, 1400]], g, 0, 2.2); const n = noise(c, 2.2), f = c.createBiquadFilter(); f.type = "highpass"; f.frequency.setValueAtTime(400, 0); f.frequency.exponentialRampToValueAtTime(6000, 2.2); const gn = env(c, [[0, 0], [2.1, 0.35], [2.2, 0]]); n.connect(f).connect(gn).connect(out); n.start(); } },
  { id: "impact", en: "Impact", ar: "ارتطام", sec: 1.5, make: (c, out) => { const g = env(c, [[0, 1], [1.4, 0.001]], "exp"); g.connect(out); tone(c, "sine", [[0, 140], [0.6, 38]], g, 0, 1.5); const n = noise(c, 0.5), f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 900; const gn = env(c, [[0, 0.8], [0.4, 0.001]], "exp"); n.connect(f).connect(gn).connect(out); n.start(); } },
  { id: "glitch", en: "Glitch", ar: "تشويش", sec: 0.5, make: (c, out) => { const g = c.createGain(); g.gain.value = 0.35; g.connect(out); for (let i = 0; i < 10; i++) { const t = i * 0.05, o = c.createOscillator(); o.type = "square"; o.frequency.value = 120 + Math.random() * 1600; o.connect(g); o.start(t); o.stop(t + 0.035); } } },
  { id: "beep", en: "Censor beep", ar: "صفارة حذف", sec: 0.6, make: (c, out) => { const g = env(c, [[0, 0], [0.01, 0.5], [0.58, 0.5], [0.6, 0]]); g.connect(out); tone(c, "sine", [[0, 1000]], g, 0, 0.6); } },
  { id: "shutter", en: "Camera shutter", ar: "غالق الكاميرا", sec: 0.3, make: (c, out) => { for (const t of [0, 0.11]) { const n = noise(c, 0.08), f = c.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 3200; const g = env(c, [[t, 0.9], [t + 0.07, 0.001]], "exp"); n.connect(f).connect(g).connect(out); n.start(t); } } },
  { id: "typing", en: "Typing", ar: "كتابة", sec: 1.4, make: (c, out) => { let t = 0.02; while (t < 1.3) { const n = noise(c, 0.04), f = c.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 2000 + Math.random() * 1500; const g = env(c, [[t, 0.7], [t + 0.03, 0.001]], "exp"); n.connect(f).connect(g).connect(out); n.start(t); t += 0.07 + Math.random() * 0.12; } } },
  { id: "coin", en: "Coin", ar: "عملة", sec: 0.5, make: (c, out) => { const g = env(c, [[0, 0.35], [0.5, 0.001]], "exp"); g.connect(out); const o = c.createOscillator(); o.type = "square"; o.frequency.setValueAtTime(988, 0); o.frequency.setValueAtTime(1319, 0.08); o.connect(g); o.start(0); o.stop(0.5); } },
  { id: "success", en: "Success", ar: "نجاح", sec: 0.9, make: (c, out) => { [523, 659, 784, 1047].forEach((f, i) => { const t = i * 0.11, g = env(c, [[t, 0.0001], [t + 0.02, 0.35], [t + 0.5, 0.001]], "exp"); g.connect(out); tone(c, "triangle", [[t, f]], g, t, t + 0.55); }); } },
  { id: "error", en: "Error", ar: "خطأ", sec: 0.6, make: (c, out) => { [330, 247].forEach((f, i) => { const t = i * 0.18, g = env(c, [[t, 0.4], [t + 0.3, 0.001]], "exp"); g.connect(out); tone(c, "square", [[t, f]], g, t, t + 0.32); }); } },
  { id: "heartbeat", en: "Heartbeat", ar: "نبض القلب", sec: 1.6, make: (c, out) => { for (const t of [0, 0.22, 0.8, 1.02]) { const g = env(c, [[t, 0.9], [t + 0.18, 0.001]], "exp"); g.connect(out); tone(c, "sine", [[t, 70], [t + 0.15, 45]], g, t, t + 0.2); } } },
  // (v313) a cartoon laugh: six falling "ha"s — a buzzy voice through two vowel formants, with breath
  { id: "laugh", en: "Laugh", ar: "ضحكة", sec: 1.3, make: (c, out) => { for (let i = 0; i < 6; i++) { const t = i * 0.19, f0 = 290 - i * 18, g = env(c, [[t, 0.0001], [t + 0.02, 0.6], [t + 0.12, 0.25], [t + 0.16, 0.0001]], "exp");
    for (const [ff, q, gn] of [[800, 6, 1], [1250, 8, 0.6]] as [number, number, number][]) { const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = ff; bp.Q.value = q; const gg = c.createGain(); gg.gain.value = gn; bp.connect(gg).connect(g); tone(c, "sawtooth", [[t, f0], [t + 0.16, f0 * 0.85]], bp, t, t + 0.17); }
    const n = noise(c, 0.17), bn = c.createBiquadFilter(); bn.type = "bandpass"; bn.frequency.value = 1500; bn.Q.value = 1; const gb = c.createGain(); gb.gain.value = 0.18; n.connect(bn).connect(gb).connect(g); n.start(t); g.connect(out); } } },
  // (v317) a record scratch: the needle dragged back and forth over the groove — filtered noise sweeping up and down, with a buzz
  { id: "scratch", en: "Record scratch", ar: "خدش أسطوانة", sec: 0.7, make: (c, out) => { for (const [t0, a, b] of [[0, 400, 2600], [0.22, 2600, 300], [0.42, 300, 1800]] as [number, number, number][]) { const n = noise(c, 0.24), f = c.createBiquadFilter(); f.type = "bandpass"; f.Q.value = 4; f.frequency.setValueAtTime(a, t0); f.frequency.exponentialRampToValueAtTime(b, t0 + 0.2); const g = env(c, [[t0, 0.0001], [t0 + 0.02, 0.9], [t0 + 0.2, 0.0001]], "exp"); n.connect(f).connect(g).connect(out); n.start(t0);
    const gb = env(c, [[t0, 0.0001], [t0 + 0.02, 0.25], [t0 + 0.2, 0.0001]], "exp"); gb.connect(out); tone(c, "sawtooth", [[t0, a / 6], [t0 + 0.2, b / 6]], gb, t0, t0 + 0.21); } } },
  // (v317) a tape rewind: a fast warbling chirp rising, with hiss — for the rewind trend
  { id: "rewind", en: "Rewind", ar: "ترجيع", sec: 1.2, make: (c, out) => { const g = env(c, [[0, 0.0001], [0.08, 0.35], [1.05, 0.3], [1.2, 0.0001]], "exp"); g.connect(out); const o = c.createOscillator(); o.type = "square"; o.frequency.setValueAtTime(300, 0); o.frequency.exponentialRampToValueAtTime(2400, 1.2);
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 28; lg.gain.value = 180; lfo.connect(lg).connect(o.frequency); const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 3000; o.connect(f).connect(g); o.start(0); o.stop(1.2); lfo.start(0); lfo.stop(1.2);
    const n = noise(c, 1.2), hf = c.createBiquadFilter(); hf.type = "highpass"; hf.frequency.value = 3000; const gn = env(c, [[0, 0.0001], [0.1, 0.15], [1.2, 0.0001]], "exp"); n.connect(hf).connect(gn).connect(out); n.start(); } },
  { id: "applause", en: "Applause", ar: "تصفيق", sec: 2.5, make: (c, out) => { for (let i = 0; i < 160; i++) { const t = Math.random() * 2.3, n = noise(c, 0.03), f = c.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 1200 + Math.random() * 2500; f.Q.value = 1.5; const v = 0.25 * Math.sin(Math.PI * Math.min(1, t / 2.4)); const g = env(c, [[t, v + 0.02], [t + 0.025, 0.001]], "exp"); n.connect(f).connect(g).connect(out); n.start(t); } } },
  // (v357) a crowd murmuring: 16 voices, each a buzzing voice (a saw at its own pitch, a little jitter) through two vowel filters that
  // change every syllable, spoken in bursts with breaths between, spread left to right, softened as if heard across a street
  { id: "crowd", en: "Crowd murmur", ar: "همهمة حشد", sec: 6, make: (c, out) => {
    const room = c.createBiquadFilter(); room.type = "lowpass"; room.frequency.value = 3200; const lvl = c.createGain(); lvl.gain.value = 1.5; room.connect(lvl).connect(out);
    const F: [number, number][] = [[730, 1090], [570, 840], [300, 2290], [440, 1020], [520, 1190], [490, 1350], [400, 2000], [660, 1700]];
    for (let v = 0; v < 16; v++) {
      const f0 = (v % 2 ? 110 : 200) * (0.85 + Math.random() * 0.35), o = c.createOscillator(); o.type = "sawtooth"; o.frequency.value = f0;
      const pan = c.createStereoPanner(); pan.pan.value = Math.random() * 1.6 - 0.8; const g = c.createGain(); g.gain.value = 0;
      const b1 = c.createBiquadFilter(), b2 = c.createBiquadFilter(); b1.type = b2.type = "bandpass"; b1.Q.value = 6; b2.Q.value = 9;
      o.connect(b1); o.connect(b2); b1.connect(g); b2.connect(g); g.connect(pan).connect(room);
      let t = Math.random() * 0.6;
      while (t < 5.9) {
        const n = 2 + Math.floor(Math.random() * 6);   // a phrase of a few syllables, then a pause
        for (let k = 0; k < n && t < 5.9; k++) { const d = 0.09 + Math.random() * 0.16, [a, b] = F[Math.floor(Math.random() * F.length)], pk = 0.05 + Math.random() * 0.05;
          b1.frequency.setTargetAtTime(a, t, 0.02); b2.frequency.setTargetAtTime(b, t, 0.02); o.frequency.setTargetAtTime(f0 * (0.9 + Math.random() * 0.25), t, 0.05);
          g.gain.setTargetAtTime(pk, t, 0.015); g.gain.setTargetAtTime(0.0001, t + d * 0.7, 0.03); t += d; }
        t += 0.2 + Math.random() * 0.7;
      }
      o.start(0); o.stop(6);
    }
    const n = noise(c, 6), hp = c.createBiquadFilter(); hp.type = "bandpass"; hp.frequency.value = 900; hp.Q.value = 0.4; const ng = c.createGain(); ng.gain.value = 0.025; n.connect(hp).connect(ng).connect(out); n.start(0);   // the street's air
  } },
  // (v318) an explainer's paper desk: paper rustling, a marker scribbling, a slide projector, a soft thud, vinyl crackle and radio
  // static, room tone, a sub drop — all made here from noise and tones
  { id: "paper", en: "Paper rustle", ar: "حفيف ورق", sec: 0.8, make: (c, out) => { for (const [t, d, f0] of [[0, 0.32, 2400], [0.22, 0.28, 3800], [0.45, 0.33, 1800]] as [number, number, number][]) { const n = noise(c, d), f = c.createBiquadFilter(); f.type = "bandpass"; f.Q.value = 0.8; f.frequency.setValueAtTime(f0, t); f.frequency.linearRampToValueAtTime(f0 * 1.6, t + d);
    const g = c.createGain(); g.gain.setValueAtTime(0, t); for (let k = 0; k < 9; k++) g.gain.linearRampToValueAtTime(0.25 + 0.6 * Math.random(), t + (k + 0.5) * d / 9); g.gain.linearRampToValueAtTime(0, t + d); n.connect(f).connect(g).connect(out); n.start(t); } } },
  { id: "scribble", en: "Marker scribble", ar: "خربشة قلم", sec: 0.9, make: (c, out) => { const n = noise(c, 0.9), f = c.createBiquadFilter(); f.type = "bandpass"; f.Q.value = 2.5; f.frequency.value = 3000; const g = c.createGain(); g.gain.setValueAtTime(0, 0);
    for (let k = 0; k < 7; k++) { const t = k * 0.12; g.gain.linearRampToValueAtTime(0.55, t + 0.03); g.gain.linearRampToValueAtTime(0.12, t + 0.1); } g.gain.linearRampToValueAtTime(0, 0.9); const lf = c.createOscillator(); lf.frequency.value = 9; const lg = c.createGain(); lg.gain.value = 900; lf.connect(lg).connect(f.frequency); lf.start(); lf.stop(0.9); n.connect(f).connect(g).connect(out); n.start(); } },
  { id: "projector", en: "Slide projector", ar: "آلة عرض", sec: 4, make: (c, out) => { for (let t = 0.02; t < 3.9; t += 0.083) { const n = noise(c, 0.02), f = c.createBiquadFilter(); f.type = "highpass"; f.frequency.value = 1800; const g = env(c, [[t, 0.25 + 0.1 * Math.random()], [t + 0.018, 0.001]], "exp"); n.connect(f).connect(g).connect(out); n.start(t); }
    const h = c.createOscillator(); h.type = "sine"; h.frequency.value = 120; const hg = c.createGain(); hg.gain.value = 0.04; h.connect(hg).connect(out); h.start(); h.stop(4); } },
  { id: "thud", en: "Soft thud", ar: "ضربة مكتومة", sec: 0.6, make: (c, out) => { const g = env(c, [[0, 0.9], [0.5, 0.001]], "exp"); g.connect(out); tone(c, "sine", [[0, 110], [0.25, 55]], g, 0, 0.6); const n = noise(c, 0.12), f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 500; const gn = env(c, [[0, 0.5], [0.1, 0.001]], "exp"); n.connect(f).connect(gn).connect(out); n.start(); } },
  { id: "crackle", en: "Vinyl crackle", ar: "خشخشة أسطوانة", sec: 4, make: (c, out) => { const n = noise(c, 4), f = c.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 1200; f.Q.value = 0.5; const hiss = c.createGain(); hiss.gain.value = 0.05; n.connect(f).connect(hiss).connect(out); n.start();
    for (let t = 0.01; t < 3.95; t += 0.01 + Math.random() * 0.09) { const k = noise(c, 0.006), g = env(c, [[t, 0.2 + Math.random() * 0.6], [t + 0.005, 0.001]], "exp"); k.connect(g).connect(out); k.start(t); } } },
  { id: "static", en: "Radio static", ar: "تشويش راديو", sec: 2, make: (c, out) => { const n = noise(c, 2), f = c.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 2200; f.Q.value = 0.6; const g = c.createGain(); g.gain.setValueAtTime(0.18, 0);
    for (let k = 0; k < 16; k++) g.gain.linearRampToValueAtTime(0.08 + Math.random() * 0.3, (k + 1) * 0.12); g.gain.linearRampToValueAtTime(0, 2); n.connect(f).connect(g).connect(out); n.start(); } },
  { id: "roomtone", en: "Room tone", ar: "هدوء الغرفة", sec: 4, make: (c, out) => { const n = noise(c, 4), f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 600; const g = env(c, [[0, 0], [0.4, 0.12], [3.6, 0.12], [4, 0]]); n.connect(f).connect(g).connect(out); n.start(); } },
  { id: "subdrop", en: "Sub drop", ar: "ضربة عميقة", sec: 1.6, make: (c, out) => { const g = env(c, [[0, 1], [1.5, 0.001]], "exp"); g.connect(out); tone(c, "sine", [[0, 90], [1.2, 28]], g, 0, 1.6); } },
  // (v331) cinematic beds and hits: wind high in the sky (gusts, a hiss on top), a deep brass hit, a reversed swell into a cut
  { id: "wind", en: "Wind in the sky", ar: "رياح في السماء", sec: 6, make: (c, out) => { const n = noise(c, 6), f = c.createBiquadFilter(); f.type = "lowpass"; f.Q.value = 0.8; f.frequency.setValueAtTime(380, 0);
      for (let t = 0.6; t < 6; t += 0.9 + Math.random() * 0.7) f.frequency.linearRampToValueAtTime(320 + Math.random() * 900, t);
      const g = c.createGain(); g.gain.setValueAtTime(0, 0); g.gain.linearRampToValueAtTime(0.55, 0.8); for (let t = 1.2; t < 5.2; t += 0.8) g.gain.linearRampToValueAtTime(0.32 + Math.random() * 0.3, t); g.gain.linearRampToValueAtTime(0, 6);
      n.connect(f).connect(g).connect(out); n.start(); const h = noise(c, 6), hf = c.createBiquadFilter(); hf.type = "bandpass"; hf.frequency.value = 4200; hf.Q.value = 0.7; const hg = env(c, [[0, 0], [1, 0.05], [5, 0.06], [6, 0]]); h.connect(hf).connect(hg).connect(out); h.start(); } },
  { id: "braam", en: "Cinematic hit", ar: "ضربة سينمائية", sec: 3, make: (c, out) => { const g = env(c, [[0, 0.0001], [0.06, 0.7], [2.9, 0.001]], "exp"), lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.setValueAtTime(2400, 0); lp.frequency.exponentialRampToValueAtTime(260, 2.6); g.connect(lp).connect(out);
      for (const [fr, w] of [[55, "sawtooth"], [55.6, "sawtooth"], [110.3, "square"], [82.4, "sawtooth"]] as [number, OscillatorType][]) tone(c, w, [[0, fr]], g, 0, 3);
      const sg = env(c, [[0, 0.9], [1.6, 0.001]], "exp"); sg.connect(out); tone(c, "sine", [[0, 60], [1.2, 34]], sg, 0, 1.8); } },
  { id: "swell", en: "Reverse swell", ar: "تصاعد معكوس", sec: 1.6, make: (c, out) => { const n = noise(c, 1.6), f = c.createBiquadFilter(); f.type = "highpass"; f.frequency.setValueAtTime(1500, 0); f.frequency.exponentialRampToValueAtTime(5000, 1.55);
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, 0); g.gain.exponentialRampToValueAtTime(0.7, 1.55); g.gain.linearRampToValueAtTime(0, 1.6); n.connect(f).connect(g).connect(out); n.start(); } },
  // (v334) the sounds the owner's reference ads put on their cuts and UI moves — each transition has one (TRANS_SFX)
  { id: "tick", en: "UI tick", ar: "نقرة واجهة", sec: 0.09, make: (c, out) => { const g = env(c, [[0, 0.45], [0.05, 0.001]], "exp"); g.connect(out); tone(c, "sine", [[0, 3400], [0.04, 2600]], g, 0, 0.06);
      const n = noise(c, 0.02), f = c.createBiquadFilter(); f.type = "highpass"; f.frequency.value = 5000; const gn = env(c, [[0, 0.35], [0.012, 0.001]], "exp"); n.connect(f).connect(gn).connect(out); n.start(); } },
  { id: "swish", en: "Soft swish", ar: "حفيف ناعم", sec: 0.4, make: (c, out) => { const n = noise(c, 0.4), f = c.createBiquadFilter(); f.type = "bandpass"; f.Q.value = 0.9; f.frequency.setValueAtTime(1400, 0); f.frequency.exponentialRampToValueAtTime(4200, 0.2); f.frequency.exponentialRampToValueAtTime(1800, 0.4);
      const g = env(c, [[0, 0], [0.2, 0.55], [0.4, 0]]); n.connect(f).connect(g).connect(out); n.start(); } },
  { id: "suck", en: "Reverse whoosh", ar: "سحب معكوس", sec: 0.62, make: (c, out) => { const n = noise(c, 0.62), f = c.createBiquadFilter(); f.type = "bandpass"; f.Q.value = 1.1; f.frequency.setValueAtTime(380, 0); f.frequency.exponentialRampToValueAtTime(3600, 0.58);
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, 0); g.gain.exponentialRampToValueAtTime(0.85, 0.57); g.gain.linearRampToValueAtTime(0, 0.62); n.connect(f).connect(g).connect(out); n.start(); } },
  { id: "flashPop", en: "Flash pop", ar: "ومضة كاميرا", sec: 0.7, make: (c, out) => { const n = noise(c, 0.4), f = c.createBiquadFilter(); f.type = "highpass"; f.frequency.value = 3800; const g = env(c, [[0, 0.95], [0.3, 0.001]], "exp"); n.connect(f).connect(g).connect(out); n.start();
      const z = env(c, [[0, 0.0001], [0.015, 0.3], [0.2, 0.001]], "exp"); z.connect(out); tone(c, "sine", [[0, 1800], [0.18, 7200]], z, 0, 0.22);
      const th = env(c, [[0, 0.7], [0.25, 0.001]], "exp"); th.connect(out); tone(c, "sine", [[0, 160], [0.2, 60]], th, 0, 0.3);
      const w = env(c, [[0.05, 0.0001], [0.12, 0.05], [0.7, 0.001]], "exp"); w.connect(out); tone(c, "sine", [[0, 8800]], w, 0.05, 0.7); } },
  { id: "shimmer", en: "Shimmer", ar: "لمعان", sec: 1.6, make: (c, out) => { const dl = c.createDelay(1), fb = c.createGain(), wet = c.createGain(); dl.delayTime.value = 0.13; fb.gain.value = 0.42; wet.gain.value = 0.5; dl.connect(fb).connect(dl); dl.connect(wet).connect(out);
      const notes = [1568, 1760, 2093, 2349, 2637, 3136, 3520, 4186]; let t = 0;
      for (let i = 0; i < 18; i++) { const fr = notes[Math.floor(Math.random() * notes.length)] * (i > 9 ? 1.5 : 1), g = env(c, [[t, 0.0001], [t + 0.006, 0.22], [t + 0.5, 0.001]], "exp"); g.connect(out); g.connect(dl); tone(c, "sine", [[t, fr]], g, t, t + 0.55); t += 0.09 - i * 0.003; }
      const n = noise(c, 1.2), hf = c.createBiquadFilter(); hf.type = "highpass"; hf.frequency.value = 7000; const gn = env(c, [[0, 0], [0.9, 0.08], [1.2, 0]]); n.connect(hf).connect(gn).connect(out); n.start(); } },
  { id: "chime", en: "Glass chime", ar: "رنين زجاجي", sec: 2.2, make: (c, out) => { for (const [fr, v, d] of [[1568, 0.3, 2.1], [2352, 0.2, 1.6], [3136, 0.16, 1.2], [4704, 0.09, 0.8], [1571, 0.18, 2.1]] as [number, number, number][]) {
      const g = env(c, [[0, 0.0001], [0.004, v], [d, 0.001]], "exp"); g.connect(out); tone(c, "sine", [[0, fr]], g, 0, d + 0.05); } } },
  { id: "tapeStop", en: "Tape stop", ar: "توقف الشريط", sec: 1.0, make: (c, out) => { const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.setValueAtTime(5000, 0); lp.frequency.exponentialRampToValueAtTime(220, 0.95);
      const g = env(c, [[0, 0.4], [0.7, 0.3], [1.0, 0.0001]], "exp"); g.connect(lp).connect(out); for (const fr of [110, 138.6, 164.8, 220]) tone(c, "sawtooth", [[0, fr], [0.95, fr * 0.12]], g, 0, 1.0); } },
  { id: "coinSpin", en: "Coin spin", ar: "دوران عملة", sec: 1.2, make: (c, out) => { const am = c.createGain(); am.gain.value = 0.45; const lfo = c.createOscillator(); lfo.frequency.setValueAtTime(5, 0); lfo.frequency.exponentialRampToValueAtTime(42, 0.95);
      const lg = c.createGain(); lg.gain.value = 0.4; lfo.connect(lg).connect(am.gain); lfo.start(0); lfo.stop(1.0); const g = env(c, [[0, 0.0001], [0.05, 0.5], [0.95, 0.3], [1.0, 0.0001]], "exp"); am.connect(g).connect(out);
      for (const fr of [2380, 3570, 5200]) tone(c, "sine", [[0, fr]], am, 0, 1.0); const k = env(c, [[1.0, 0.4], [1.2, 0.001]], "exp"); k.connect(out); tone(c, "triangle", [[1.0, 4200]], k, 1.0, 1.2); } },
  { id: "smokePuff", en: "Smoke puff", ar: "نفثة دخان", sec: 1.1, make: (c, out) => { const n = noise(c, 1.1), f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.setValueAtTime(900, 0); f.frequency.exponentialRampToValueAtTime(160, 1.0);
      const g = env(c, [[0, 0.0001], [0.06, 0.95], [1.05, 0.001]], "exp"); n.connect(f).connect(g).connect(out); n.start(); const h = noise(c, 0.6), hf = c.createBiquadFilter(); hf.type = "bandpass"; hf.frequency.value = 2200; hf.Q.value = 0.5;
      const hg = env(c, [[0, 0.0001], [0.08, 0.18], [0.6, 0.001]], "exp"); h.connect(hf).connect(hg).connect(out); h.start(); } },
  { id: "pageFlip", en: "Page turn", ar: "تقليب صفحة", sec: 0.5, make: (c, out) => { const n = noise(c, 0.32), f = c.createBiquadFilter(); f.type = "bandpass"; f.Q.value = 0.7; f.frequency.setValueAtTime(1800, 0); f.frequency.linearRampToValueAtTime(3800, 0.3);
      const g = c.createGain(); g.gain.setValueAtTime(0, 0); for (let t = 0, i = 0; t < 0.3; t += 0.028, i++) g.gain.linearRampToValueAtTime((i % 2 ? 0.25 : 0.6) * Math.sin(Math.PI * t / 0.3), t); g.gain.linearRampToValueAtTime(0, 0.32);
      n.connect(f).connect(g).connect(out); n.start(); const s2 = noise(c, 0.1), f2 = c.createBiquadFilter(); f2.type = "lowpass"; f2.frequency.value = 1600; const g2 = env(c, [[0.33, 0.7], [0.45, 0.001]], "exp"); s2.connect(f2).connect(g2).connect(out); s2.start(0.33); } },
];
export async function sfxBuffer(id: string): Promise<AudioBuffer | null> {
  const s = SFX.find((x) => x.id === id); if (!s) return null;
  const c = new OfflineAudioContext(2, Math.ceil(s.sec * RATE), RATE); const master = c.createDynamicsCompressor(); master.connect(c.destination);
  s.make(c, master); return await c.startRendering();
}
// (v368) these were imitated with a synthesizer; now a real recording of the same length is used, the made one only when it can't be fetched
const REAL368: Record<string, string> = { typing: "typing", crowd: "restaurant", applause: "applause", laugh: "laugh", heartbeat: "heartbeat", wind: "wind", shutter: "camera", paper: "paper-flutter", pageFlip: "page", scribble: "marker", crackle: "vinyl", roomtone: "fan", coin: "coins", coinSpin: "coin-spin" };
export async function sfxFile(id: string): Promise<File | null> {
  if (REAL368[id]) { const { loadLib, libFile } = await import("./lib368"); if ((await loadLib()).length) { const f = await libFile(REAL368[id], SFX.find((x) => x.id === id)!.sec, "sfx-" + id); if (f) return f; } }
  const ab = await sfxBuffer(id); if (!ab) return null;
  return new File([encodeWav(ab)], "sfx-" + id + ".wav", { type: "audio/wav" });
}
// a short listen before adding (no file made)
let ctx: AudioContext | null = null;
export async function playSfx(id: string) { const ab = await sfxBuffer(id); if (!ab) return; ctx = ctx || new AudioContext(); const s = ctx.createBufferSource(); s.buffer = ab; s.connect(ctx.destination); s.start(); }
