#!/usr/bin/env python3
"""v368: makes public/sfx368 from list.txt — python3 scripts/sounds368/build.py <work folder>
The work folder keeps the downloads. Every source is CC0 / public domain (the table is written to public/sfx368/SOURCES.md).
Each sound: silence trimmed, evened in loudness, at most 45 s (beds loop with a crossfade), mp3; index.json holds its length, when it hits, and whether it loops."""
import sys, os, re, json, subprocess, urllib.parse, urllib.request, fnmatch, hashlib
import numpy as np
W = sys.argv[1]; H = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(H, "../../public/sfx368"); os.makedirs(W, exist_ok=True); os.makedirs(OUT, exist_ok=True); SR = 44100
LAV = "sounds/lavender-cc0-sounds/"
REPO = {"F": ("EternityForest/Free-SFX", ""), "A": ("novincode/atomcut-library", "packs/"), "L": ("Robj1925/free-sfx-library", LAV), "K": ("Robj1925/free-sfx-library", LAV + "kenney_rpgaudio/Audio/"), "I": ("Robj1925/free-sfx-library", LAV + "kenney_impactsounds/Audio/"),
        "C": ("Robj1925/free-sfx-library", LAV + "kenney_casinoaudio/Audio/"), "J": ("Robj1925/free-sfx-library", "sounds/jinglescript-sfx/"), "X": ("Robj1925/free-sfx-library", ""), "B": ("rafaelmardojai/blanket", "data/resources/sounds/"), "W": ("wyzowl/sfx-kit", "sounds/")}
BY = {"F": "EternityForest/Free-SFX", "A": "OpenGameArt / Kenney packs, collected by novincode/atomcut-library", "L": "CC0 Public Domain Sounds (lavenderdotpet)", "K": "Kenney · RPG Audio", "I": "Kenney · Impact Sounds", "C": "Kenney · Casino Audio", "J": "Kenney and others, in receptron/jinglescript", "X": "Red Eclipse ambience", "B": "Freesound / SoundBible recordings used by Blanket", "W": "Wyzowl · SFX Kit (made by code)"}
ALL = {}
def names(repo):   # every file of the repository (a tree-only clone)
    if repo not in ALL:
        d = os.path.join(W, "t_" + repo.replace("/", "_"))
        if not os.path.isdir(d): subprocess.run(["git", "clone", "-q", "--depth", "1", "--filter=blob:none", "--no-checkout", "https://github.com/" + repo, d], check=True)
        ALL[repo] = subprocess.run(["git", "-C", d, "-c", "core.quotepath=off", "ls-tree", "-r", "--name-only", "HEAD"], capture_output=True, text=True, check=True).stdout.splitlines()
    return ALL[repo]
AUD = re.compile(r"\.(wav|ogg|mp3|opus|m4a|flac)$", re.I)
def find(k, p):
    repo, pre = REPO[k]; n = [x for x in names(repo) if AUD.search(x)]
    if k == "W": r = [x for x in n if os.path.splitext(os.path.basename(x))[0] == p]
    elif "*" in p: q = (pre + p); r = [x for x in n if fnmatch.fnmatch(os.path.splitext(x)[0], q) or fnmatch.fnmatch(x, q)]
    else: r = [x for x in n if x == pre + p or os.path.splitext(x)[0] == pre + p]
    if not r: raise SystemExit(f"not found: {k}:{p}")
    return [(repo, x) for x in sorted(r)]
def get(repo, x):
    f = os.path.join(W, hashlib.md5((repo + x).encode()).hexdigest() + os.path.splitext(x)[1])
    if not os.path.exists(f) or os.path.getsize(f) < 200:
        br = "master" if repo == "rafaelmardojai/blanket" else "main"
        subprocess.run(["curl", "-sfL", "--retry", "3", "-m", "90", "-o", f, f"https://raw.githubusercontent.com/{repo}/{br}/" + urllib.parse.quote(x)], check=True)
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", f, "-t", "75", "-ac", "2", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True)
    return np.frombuffer(r.stdout, np.float32).reshape(-1, 2).copy()
def env(a, w=.01): n = int(SR * w); m = np.abs(a).max(1); m = m[:len(m) // n * n].reshape(-1, n); return np.sqrt((m ** 2).mean(1)), n
def trim(a, bed):
    e, n = env(a); hi = e > max(e.max() * (.004 if bed else .012), 1e-5); i = np.flatnonzero(hi)
    return a if not len(i) else a[max(0, i[0] * n - int(.012 * SR)):min(len(a), (i[-1] + 1) * n + int((.02 if bed else .12) * SR))]
def fade(a, i, o): i, o = min(len(a) // 2, int(i * SR)), min(len(a) // 2, int(o * SR)); a = a.copy(); a[:i] *= np.linspace(0, 1, i)[:, None] ** .5 if i else 1; a[len(a) - o:] *= np.linspace(1, 0, o)[:, None] if o else 1; return a
BEDS = set("rain rain-light wind wind-storm stream creek waterfall birds crickets night-farm boat fireplace earthquake highway construction restaurant engine-idle fan ac fridge microwave vinyl boiling kettle clock stopwatch cicada heartbeat tap".split())
def walk(files, n, ms, rnd):   # one real recording per step, never the same twice in a row, the pace and the weight a little uneven as people walk
    st = [trim(get(*f), False) for f in files][:12]; pk = np.median([np.abs(s).max() for s in st]); st = [s * (pk / max(np.abs(s).max(), 1e-4)) for s in st]; out = np.zeros((int(SR * (n * ms / 1000 + 1.4)), 2), np.float32); t = .02; last = -1
    for i in range(n):
        k = rnd.integers(len(st)); k = (k + 1) % len(st) if k == last and len(st) > 1 else k; last = k; s = st[k] * rnd.uniform(.78, 1.0) * (1 if i % 2 else .92); a = int(t * SR); m = min(len(s), len(out) - a); out[a:a + m] += s[:m]; t += ms / 1000 * rnd.uniform(.94, 1.06)
    return trim(out, False)
idx, src = [], []
for line in open(os.path.join(H, "list.txt"), encoding="utf8"):
    line = line.strip()
    if not line or line[0] == "#": continue
    sid, g, en, ar, s, tags = line.split("|"); rnd = np.random.default_rng(int(hashlib.md5(sid.encode()).hexdigest()[:8], 16)); bed = sid in BEDS
    m = re.match(r"M:walk:(\w):(.+)\*(\d+)@(\d+)$", s)
    if m: k = m[1]; files = find(k, m[2] + "*"); a = walk(files, int(m[3]), int(m[4]), rnd)
    else: k, p = s.split(":", 1); files = find(k, p)[:1]; a = trim(get(*files[0]), bed)
    if bed and len(a) > 6 * SR:   # a loop: its end melts into its beginning
        a = a[int(.3 * SR):]; a = a[:45 * SR]; x = int(min(1.5, len(a) / SR / 5) * SR); h, r = a[:x], np.linspace(0, 1, x)[:, None]; a = np.concatenate([a[len(a) - x:] * np.sqrt(1 - r) + h * np.sqrt(r), a[x:len(a) - x]]); loop = True
    else: a = fade(a[:20 * SR], .002, .08 if len(a) < SR else .25); loop = bed
    # loudness: beds at about -26 LUFS-like RMS, one-shots by their loudest 0.2 s, never over -1 dB
    e, n = env(a, .05); lv = np.sqrt(np.mean(e ** 2)) if bed else np.sort(e)[-4:].mean(); a = a * ((.07 if bed else .2) / max(lv, 1e-5)); a = a * min(1, .89 / np.abs(a).max())
    mono = np.abs(a[:, 0] - a[:, 1]).max() < .004; e, n = env(a, .005); hit = 0 if bed else round(float(np.argmax(e > e.max() * (.7 if len(a) < 2.5 * SR else .3)) * n / SR), 3)   # a long one: where it starts to be heard
    f = os.path.join(OUT, sid + ".mp3"); b = a[:, :1] if mono else a
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", str(b.shape[1]), "-i", "-", "-c:a", "libmp3lame", "-q:a", "4" if not bed else "5", f], input=b.astype(np.float32).tobytes(), check=True)
    idx.append({"id": sid, "g": g, "en": en, "ar": ar, "d": round(len(a) / SR, 2), **({"h": hit} if hit > .02 else {}), **({"loop": 1} if loop else {}), "t": tags, **({"syn": 1} if k == "W" else {})}); src.append((sid, en, BY[k], f"https://github.com/{files[0][0]}", os.path.basename(files[0][1]) + (f" (+{len(files) - 1})" if len(files) > 1 else "")))
json.dump(idx, open(os.path.join(OUT, "index.json"), "w", encoding="utf8"), ensure_ascii=False, separators=(",", ":"))
with open(os.path.join(OUT, "SOURCES.md"), "w", encoding="utf8") as f:
    f.write("# Where nooi's sounds come from\n\nEvery sound here is CC0 1.0 or public domain: free in any video, commercial or not, with no credit line. Trimmed, evened in loudness and re-encoded by `scripts/sounds368/build.py`; the walks are built from single recorded steps.\n\n| Sound | Name | From | Collection | File |\n|---|---|---|---|---|\n" + "".join(f"| {a} | {b} | {c} | {d} | {e} |\n" for a, b, c, d, e in src))
print(len(idx), "sounds", round(sum(os.path.getsize(os.path.join(OUT, x)) for x in os.listdir(OUT)) / 1e6, 1), "MB")
