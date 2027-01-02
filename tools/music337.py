# v337: the music beds for the three ad films, made here (our own synthesis — no samples): a soft pulse for the dark social film,
# a warm groove for the build film, an airy pad for the light assistant film. Writes 48 kHz stereo WAVs.
import sys, wave
import numpy as np
SR = 48000
def note(n): return 440 * 2 ** ((n - 69) / 12)
def adsr(n, a, d, s, r):
    e = np.ones(n) * s; A = int(a * SR); D = int(d * SR); R = int(r * SR)
    e[:A] = np.linspace(0, 1, max(1, A)); e[A:A + D] = np.linspace(1, s, max(1, len(e[A:A + D]))); e[max(0, n - R):] *= np.linspace(1, 0, len(e[max(0, n - R):])); return e
def pad(freqs, dur, bright=0.35, det=0.004):
    t = np.arange(int(dur * SR)) / SR; out = np.zeros((len(t), 2))
    for f in freqs:
        for k, (dt, pan) in enumerate([(-det, 0.2), (det, 0.8), (0, 0.5)]):
            ph = 2 * np.pi * f * (1 + dt) * t + k
            w = np.sin(ph) + bright * np.sin(2 * ph) / 2 + bright * 0.5 * np.sin(3 * ph) / 3
            out[:, 0] += w * (1 - pan); out[:, 1] += w * pan
    return out / (len(freqs) * 3) * adsr(len(t), 0.6, 0.4, 0.85, 0.8)[:, None]
def kick(dur=0.35):
    t = np.arange(int(dur * SR)) / SR; f = 120 * np.exp(-t * 28) + 42; return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 9)
def hat(dur=0.06, seed=0):
    r = np.random.default_rng(seed); n = int(dur * SR); x = r.standard_normal(n); x = np.diff(np.concatenate([[0], x])); return x * np.exp(-np.arange(n) / SR * 70) * 0.25
def pluck(f, dur=0.5):
    t = np.arange(int(dur * SR)) / SR; return (np.sin(2 * np.pi * f * t) + 0.3 * np.sin(4 * np.pi * f * t)) * np.exp(-t * 6)
def place(buf, x, at, gain=1.0, pan=0.5):
    i = int(at * SR); j = min(len(buf), i + len(x)); 
    if i >= len(buf): return
    if x.ndim == 1: buf[i:j, 0] += x[:j - i] * gain * (1 - pan) * 2 ** 0.5 * 0.7; buf[i:j, 1] += x[:j - i] * gain * pan * 2 ** 0.5 * 0.7
    else: buf[i:j] += x[:j - i] * gain
def lowpass(x, fc):
    a = np.exp(-2 * np.pi * fc / SR); y = np.zeros_like(x); s = np.zeros(x.shape[1])
    for i in range(len(x)): s = (1 - a) * x[i] + a * s; y[i] = s
    return y
def fade(buf, a=0.25, b=0.9):
    n = len(buf); A = int(a * SR); B = int(b * SR); buf[:A] *= np.linspace(0, 1, A)[:, None]; buf[n - B:] *= np.linspace(1, 0, B)[:, None]; return buf
def master(buf, peak=0.8): return buf / max(1e-9, np.abs(buf).max()) * peak
def write(path, buf):
    b = (np.clip(buf, -1, 1) * 32767).astype(np.int16); w = wave.open(path, "wb"); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(b.tobytes()); w.close()

def friends(dur=11.3):   # dark, modern: Am–F–C–G pads, a soft pulse at 118 BPM, plucks; quiet over the words
    buf = np.zeros((int(dur * SR), 2)); bpm = 118; beat = 60 / bpm
    chords = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]
    for i in range(int(dur / (beat * 4)) + 1): place(buf, pad([note(n) for n in chords[i % 4]], beat * 4 + 0.6, 0.25), i * beat * 4, 0.9)
    for k in range(int(dur / beat)):
        tt = k * beat
        if tt < 5.9 or tt > 9.9: place(buf, kick(), tt, 0.55 if tt < 5.9 else 0.4)
        place(buf, hat(seed=k), tt + beat / 2, 0.5 if tt < 5.9 else 0.25)
        if k % 2 == 0 and tt < 5.9: place(buf, pluck(note([69, 72, 76, 74][k // 2 % 4])), tt, 0.22, 0.3 + 0.4 * (k % 3) / 2)
    return fade(master(lowpass(buf, 5200)), 0.3, 0.8)
def build(dur=14.9):     # warm groove: Dmaj7–Bm7–Gmaj7–A, 104 BPM, a light shaker and Rhodes-like plucks
    buf = np.zeros((int(dur * SR), 2)); bpm = 104; beat = 60 / bpm
    chords = [[62, 66, 69, 73], [59, 62, 66, 69], [55, 59, 62, 66], [57, 61, 64, 67]]
    for i in range(int(dur / (beat * 4)) + 1): place(buf, pad([note(n) for n in chords[i % 4]], beat * 4 + 0.6, 0.45, 0.006), i * beat * 4, 0.9)
    for k in range(int(dur / beat)):
        tt = k * beat
        if tt > 1.3: place(buf, kick(), tt, 0.45 if k % 2 == 0 else 0.25)
        place(buf, hat(0.08, k), tt + beat / 2, 0.45); place(buf, hat(0.03, k + 99), tt + beat * 0.75, 0.25)
        place(buf, pluck(note(chords[(k // 4) % 4][k % 4] + 12), 0.6), tt + (beat / 2 if k % 2 else 0), 0.16, 0.25 + 0.5 * (k % 2))
    return fade(master(lowpass(buf, 6500)), 0.2, 1.0)
def meet(dur=20.7):      # airy and light: Cmaj9–Am9–Fmaj7–G6 pads with a slow shimmer, a soft heartbeat pulse in the middle
    buf = np.zeros((int(dur * SR), 2)); bar = 2.6
    chords = [[60, 64, 67, 71, 74], [57, 60, 64, 67, 71], [53, 57, 60, 64, 69], [55, 59, 62, 64, 67]]
    for i in range(int(dur / bar) + 1): place(buf, pad([note(n) for n in chords[i % 4]], bar + 0.9, 0.18, 0.003), i * bar, 0.85)
    for k in range(int(dur / 0.325)):
        tt = k * 0.325
        if 3.3 < tt < 15.0: place(buf, pluck(note([84, 88, 91, 86, 83][k % 5]), 0.4), tt, 0.07, (k % 4) / 3)
        if 9.0 < tt < 15.0 and k % 2 == 0: place(buf, kick(0.25), tt, 0.18)
    return fade(master(lowpass(buf, 7500), 0.7), 0.6, 1.2)
if __name__ == "__main__":
    out = sys.argv[1] if len(sys.argv) > 1 else "."
    for n, f in [("friends", friends), ("build", build), ("meet", meet)]: write(f"{out}/music-{n}.wav", f()); print("wrote", n)
