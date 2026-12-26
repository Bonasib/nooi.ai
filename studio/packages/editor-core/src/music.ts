// (v245) Music made in code: a mood picks the tempo, the key, the chords, the drum and bass patterns and how busy the tune is; the
// score is written from a seed (the same seed always writes the same music) and the browser plays it with its own synthesizers —
// free, no file to license, any length (whole bars). Our own composer: plain music theory, nothing sampled.
export type Inst = "pad" | "bass" | "lead" | "pluck" | "kick" | "snare" | "hat" | "piano" | "violin" | "tick" | "sub" | "pulse" | "strings" | "boom" | "riser" | "air";
export interface Note { t: number; d: number; midi: number; v: number; inst: Inst }
export interface Mood { id: string; en: string; ar: string; bpm: number; root: number; scale: number[]; prog: number[]; kick: string; snare: string; hat: string; bass: string; lead: number; lead2?: Inst; pad: number; swing?: number; chamber?: boolean; film?: boolean }
const MAJ = [0, 2, 4, 5, 7, 9, 11], MIN = [0, 2, 3, 5, 7, 8, 10], DOR = [0, 2, 3, 5, 7, 9, 10];
// 16 steps a bar ("x" hit, "." rest); bass: "r" root, "f" fifth, "o" octave
export const MOODS: Mood[] = [
  { id: "calm", en: "Calm", ar: "هادئ", bpm: 76, root: 57, scale: MAJ, prog: [0, 4, 5, 3], kick: "x.......x.......", snare: "................", hat: "..x...x...x...x.", bass: "r.......f.......", lead: 0.25, lead2: "pluck", pad: 1 },
  { id: "upbeat", en: "Upbeat", ar: "حماسي", bpm: 120, root: 60, scale: MAJ, prog: [0, 5, 3, 4], kick: "x...x...x...x...", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x.", bass: "r.r.o.r.r.r.o.f.", lead: 0.55, pad: 0.6 },
  { id: "epic", en: "Epic", ar: "ملحمي", bpm: 92, root: 50, scale: MIN, prog: [0, 5, 2, 6], kick: "x..x..x.x..x..x.", snare: "....x.......x..x", hat: "x...x...x...x...", bass: "r..r..r.r..r..o.", lead: 0.4, pad: 1 },
  { id: "lofi", en: "Lo-fi", ar: "لو-فاي", bpm: 82, root: 53, scale: DOR, prog: [1, 4, 0, 5], kick: "x......x..x.....", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x.", bass: "r......f..r.....", lead: 0.3, lead2: "pluck", pad: 0.8, swing: 0.18 },
  { id: "corporate", en: "Corporate", ar: "شركات", bpm: 110, root: 62, scale: MAJ, prog: [0, 4, 5, 3], kick: "x.......x.......", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x.", bass: "r.r.r.r.f.f.f.f.", lead: 0.35, lead2: "pluck", pad: 0.7 },
  { id: "tension", en: "Tension", ar: "تشويق", bpm: 100, root: 45, scale: MIN, prog: [0, 0, 5, 4], kick: "x.....x.x.......", snare: "............x...", hat: "x.xxx.xxx.xxx.xx", bass: "rrrrrrrrrrrrrrrr", lead: 0.15, pad: 0.9 },
  { id: "happy", en: "Happy", ar: "مبهج", bpm: 128, root: 65, scale: MAJ, prog: [0, 3, 4, 0], kick: "x...x...x...x...", snare: "....x.......x...", hat: "..x...x...x...x.", bass: "r...o...r...o...", lead: 0.6, lead2: "pluck", pad: 0.5 },
  // (v357) a piano and a violin: broken chords on the piano, a long singing line on the violin above them — no drums
  { id: "pianoviolin", en: "Piano & violin", ar: "بيانو وكمان", bpm: 72, root: 57, scale: MIN, prog: [0, 5, 2, 6, 0, 3, 4, 4], kick: "", snare: "", hat: "", bass: "", lead: 0, pad: 0, chamber: true },
  // (v372) a product film: a clock ticks over a deep note, a pulse and strings gather, the drums come in, everything stops, comes back larger and lands
  { id: "luxury", en: "Luxury film", ar: "فيلم فاخر", bpm: 120, root: 50, scale: MIN, prog: [0, 5, 2, 6], kick: "x...x...x...x...", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x.", bass: "r.r.r.r.r.r.r.r.", lead: 0, pad: 0, film: true },
  { id: "cinematic", en: "Cinematic", ar: "سينمائي", bpm: 70, root: 48, scale: MIN, prog: [0, 5, 3, 4], kick: "x...............", snare: "................", hat: "................", bass: "r...............", lead: 0.2, pad: 1 },
];
// a seeded random (the same seed, the same music)
const rng = (seed: number) => { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };
const degree = (m: Mood, d: number, oct = 0) => { const n = m.scale.length; const o = Math.floor(d / n), i = ((d % n) + n) % n; return m.root + m.scale[i] + 12 * (o + oct); };
/** the music for a mood, `secs` long at least (whole bars): its notes, its tempo, its beats (seconds) */
export function compose(moodId: string, secs: number, seed = 1): { mood: Mood; bpm: number; dur: number; notes: Note[]; beats: number[] } {
  const m = MOODS.find((x) => x.id === moodId) || MOODS[0]; const R = rng(seed * 7919 + moodId.length); const beat = 60 / m.bpm, bar = beat * 4, step = beat / 4;
  if (m.chamber) return chamber357(m, secs, R); if (m.film) return film372(m, secs, R);
  const bars = Math.max(2, Math.ceil(secs / bar)), notes: Note[] = []; const sw = (i: number) => (i % 2 ? (m.swing || 0) * step : 0);
  let lead = 2;   // the tune's place on the scale (a walk)
  for (let b = 0; b < bars; b++) {
    const t0 = b * bar, ch = m.prog[b % m.prog.length], intro = b === 0, last = b === bars - 1, lvl = intro ? 0.6 : last ? 0.8 : 1;
    if (m.pad) for (const k of [0, 2, 4]) notes.push({ t: t0, d: bar, midi: degree(m, ch + k), v: 0.5 * m.pad * lvl, inst: "pad" });
    for (let i = 0; i < 16; i++) {
      const t = t0 + i * step + sw(i);
      if (!intro && m.kick[i] === "x") notes.push({ t, d: 0.2, midi: 36, v: 0.9 * lvl, inst: "kick" });
      if (!intro && m.snare[i] === "x") notes.push({ t, d: 0.15, midi: 38, v: 0.6 * lvl, inst: "snare" });
      if (m.hat[i] === "x" && (!intro || i % 4 === 2)) notes.push({ t, d: 0.05, midi: 42, v: (i % 4 === 0 ? 0.35 : 0.25) * lvl, inst: "hat" });
      const bs = m.bass[i]; if (bs && bs !== ".") { let len = 1; while (i + len < 16 && m.bass[i + len] === ".") len++; notes.push({ t, d: Math.min(len, 4) * step * 0.95, midi: degree(m, ch + (bs === "f" ? 4 : 0), bs === "o" ? -1 : -2), v: 0.7 * lvl, inst: "bass" }); }
      if (!intro && i % 2 === 0 && R() < m.lead) {   // the tune: steps on the scale, mostly near, landing on the chord at the bar's start
        lead += i === 0 ? Math.round((ch + [0, 2, 4][Math.floor(R() * 3)] - lead) * 0.6) : [-2, -1, -1, 1, 1, 2, 0][Math.floor(R() * 7)]; lead = Math.max(-2, Math.min(11, lead));
        notes.push({ t, d: step * (R() < 0.3 ? 4 : 2) * 0.9, midi: degree(m, lead, 1), v: 0.45 * lvl, inst: m.lead2 && R() < 0.5 ? m.lead2 : "lead" });
      }
    }
  }
  const dur = bars * bar; return { mood: m, bpm: m.bpm, dur: Math.round(dur * 1000) / 1000, notes: notes.sort((a, b) => a.t - b.t), beats: Array.from({ length: bars * 4 }, (_, i) => Math.round(i * beat * 1000) / 1000) };
}
export const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

// (v357) chamber music: the piano's left hand rolls the chord in eighths (root low, fifth, octave, third), its right hand holds the
// chord on beats 1 and 3; the violin sings a line of long notes that moves by steps and lands on a chord note at each bar; the first
// bar is the piano alone, the last ends on the root, held
function chamber357(m: Mood, secs: number, R: () => number): { mood: Mood; bpm: number; dur: number; notes: Note[]; beats: number[] } {
  const beat = 60 / m.bpm, bar = beat * 4, bars = Math.max(2, Math.ceil(secs / bar)), notes: Note[] = []; let line = 7;
  for (let b = 0; b < bars; b++) {
    const t0 = b * bar, ch = m.prog[b % m.prog.length], last = b === bars - 1, lvl = b === 0 ? 0.75 : last ? 0.85 : 1;
    const roll = [degree(m, ch, -2), degree(m, ch + 4, -2), degree(m, ch, -1), degree(m, ch + 2, -1)];
    for (let i = 0; i < 8; i++) { if (last && i > 0) break; notes.push({ t: Math.max(0, t0 + i * beat / 2 + (R() - 0.5) * 0.012), d: last ? bar : beat * 0.95, midi: roll[i % 4], v: (i % 4 === 0 ? 0.62 : 0.42) * lvl, inst: "piano" }); }
    for (const k of last ? [0] : [0, 2]) for (const d of [0, 2, 4]) notes.push({ t: t0 + k * beat + d * 0.012, d: last ? bar : beat * 1.9, midi: degree(m, ch + d), v: 0.34 * lvl, inst: "piano" });
    if (b === 0) continue;
    if (last) { notes.push({ t: t0, d: bar * 1.1, midi: degree(m, ch, 1), v: 0.55, inst: "violin" }); continue; }
    const shape = R() < 0.5 ? [2, 2] : R() < 0.5 ? [3, 1] : [1, 1, 2];
    let at = 0; for (const n of shape) { const on = at === 0;
      line += on ? Math.round((ch + [0, 2, 4][Math.floor(R() * 3)] + 7 - line) * 0.7) : [-1, 1, -2, 2, 1][Math.floor(R() * 5)]; line = Math.max(4, Math.min(13, line));
      notes.push({ t: t0 + at * beat, d: n * beat * 1.02, midi: degree(m, line), v: (on ? 0.6 : 0.5) * lvl, inst: "violin" }); at += n; }
  }
  const dur = bars * bar;
  return { mood: m, bpm: m.bpm, dur: Math.round(dur * 1000) / 1000, notes: notes.sort((a, b) => a.t - b.t), beats: Array.from({ length: bars * 4 }, (_, i) => Math.round(i * beat * 1000) / 1000) };
}

// (v372) the score of a product film, laid over the length asked for: the opening (a clock, one deep note, a few piano notes), the
// build (an eighth-note pulse, strings a third apart), the drive (drums), one bar of nothing but the clock and a rising sound, the
// peak (strings an octave up, the piano's motif in full), then the landing — a last deep hit and a chord that rings
function film372(m: Mood, secs: number, R: () => number): { mood: Mood; bpm: number; dur: number; notes: Note[]; beats: number[] } {
  const beat = 60 / m.bpm, bar = beat * 4, bars = Math.max(6, Math.ceil(secs / bar)), notes: Note[] = [], put = (inst: Inst, t: number, d: number, midi: number, v: number) => notes.push({ t: Math.max(0, t), d, midi, v, inst });
  const build = Math.max(1, Math.round(bars * 0.14)), drive = Math.max(build + 1, Math.round(bars * 0.3)), stop = Math.max(drive + 1, Math.round(bars * 0.54)), peak = stop + 1, land = Math.max(peak + 1, bars - Math.max(1, Math.round(bars * 0.16)));
  const motif = [[0, 7], [1.5, 9], [2, 8], [3, 4]], alt = [[0, 7], [1.5, 6], [2.5, 4], [3, 2]];
  for (let b = 0; b < bars; b++) {
    const t0 = b * bar, last = b === bars - 1, ch = last ? 0 : m.prog[b % 4], hush = b === stop, part = b < build ? 0 : b < drive ? 1 : b < stop ? 2 : hush ? 3 : b < land ? 4 : 5;
    for (let i = 0; i < 8; i++) if (!last) put("tick", t0 + (i * beat) / 2, 0.03, i % 2 ? 91 : 98, (i % 4 === 0 ? 0.5 : 0.28) * (part === 3 ? 1.3 : part === 4 ? 0.7 : 1));
    if (b === 0 || b === drive || b === peak || last) put("boom", t0, 3.2, 26, last || b === peak ? 1 : 0.75);
    // the deep note: held from bar to bar without a gap; under the drums it breathes — away for each hit, back after it
    if (part !== 3) { const low = degree(m, ch, -2) < 34 ? degree(m, ch, -1) : degree(m, ch, -2); if (part === 2 || part === 4) for (let i = 0; i < 4; i++) put("sub", t0 + i * beat + 0.09, beat - 0.05, low, 0.8); else put("sub", t0, bar * (last ? 1 : 1.03), low, part === 1 ? 0.5 + 0.2 * ((b - build + 1) / Math.max(1, drive - build)) : 0.42); }
    if (part === 1 || part === 2 || part === 4) for (let i = 0; i < 16; i++) { if (part === 1 && i % 2) continue; const acc = i % 8 === 0 || i % 8 === 3 || i % 8 === 6; put("pulse", t0 + (i * beat) / 4, beat / 4.4, degree(m, ch + (i % 8 === 6 ? 4 : 0), -1), (acc ? 0.62 : 0.34) * (part === 1 ? 0.55 + 0.45 * ((b - build) / Math.max(1, drive - build)) : 1)); }
    if (part === 2 || part === 4) { for (let i = 0; i < 4; i++) put("kick", t0 + i * beat, 0.2, 36, part === 4 ? 0.82 : 0.62); if (part === 4) for (const i of [1, 3]) put("snare", t0 + i * beat, 0.14, 38, 0.32); for (let i = 0; i < 8; i++) if (i % 2) put("hat", t0 + (i * beat) / 2, 0.05, 42, 0.26); }
    if (part === 1 || part === 2) for (const k of [0, 2, 4]) put("strings", t0, bar * 1.02, degree(m, ch + k), 0.36 + 0.14 * part);
    if (part === 4 || part === 5) { for (const k of [0, 2, 4]) put("strings", t0, last ? bar * 1.3 : bar * 1.02, degree(m, ch + k), part === 4 ? 0.6 : 0.4); put("strings", t0, last ? bar * 1.3 : bar * 1.02, degree(m, ch + 4, 1), part === 4 ? 0.5 : 0.3); }
    if (part === 0 || part === 5 || part === 4 || (part === 2 && b % 2 === 0)) { const use = b % 2 ? alt : motif; if (last) for (const k of [0, 2, 4, 7]) put("piano", t0 + k * 0.02, bar * 1.2, degree(m, k), 0.6); else for (const [q, d] of use) { if (part === 0 && q > 2 && R() < 0.4) continue; put("piano", t0 + q * beat, beat * 1.6, degree(m, ch + d - 7 + (part === 4 ? 7 : 0), 1), part === 4 ? 0.85 : 0.68); if (part === 4) put("piano", t0 + q * beat, beat * 1.6, degree(m, ch + d - 7), 0.55); } }
    if (hush || b === drive - 1) put("riser", t0 + (hush ? 0 : beat * 2), hush ? bar : beat * 2, 60, hush ? 0.6 : 0.32);
  }
  put("air", 0, bars * bar, 60, 0.3); const dur = bars * bar;
  return { mood: m, bpm: m.bpm, dur: Math.round(dur * 1000) / 1000, notes: notes.sort((a, b) => a.t - b.t), beats: Array.from({ length: bars * 4 }, (_, i) => Math.round(i * beat * 1000) / 1000) };
}
