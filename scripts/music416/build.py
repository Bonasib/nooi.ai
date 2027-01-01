#!/usr/bin/env python3
"""v416: nooi's free music — python3 scripts/music416/build.py <work folder>
Every track was given to the public domain (CC0) by its composer on FreePD.com; the site has closed and archive.org/details/freepd keeps it. Only
tracks with a named composer are taken. Those in HERE come with the site (the first 80 seconds, evened in loudness, mp3); the others are listed
and brought whole the first time somebody asks for one (lib/music416.js). Writes public/mus416/*.mp3, index.json, SOURCES.md."""
import json, os, re, subprocess, sys, urllib.parse
from concurrent.futures import ThreadPoolExecutor
W = sys.argv[1]; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../public/mus416"); os.makedirs(W, exist_ok=True); os.makedirs(OUT, exist_ok=True); AT = "https://archive.org/download/freepd/"
HERE = {  # group: [(file, Arabic name)]
 "happy": [("upbeat/City Sunshine", "شمس المدينة"), ("upbeat/Funshine", "يوم مشمس"), ("upbeat/And Just Like That", "هكذا ببساطة"), ("upbeat/Inventing Flight", "اختراع الطيران"), ("upbeat/Screen Saver", "شاشة التوقف")],
 "electronic": [("electronic/Beat One", "النبضة الأولى"), ("electronic/Hear What They Say", "اسمع ما يقولون"), ("electronic/Favorite", "المفضلة"), ("electronic/Fireworks", "ألعاب نارية"), ("electronic/Bit Bit Loop", "لعبة إلكترونية")],
 "beat": [("electronic/Hippety Hop", "هيب هوب"), ("featured/Beat Thee", "إيقاع قوي"), ("upbeat/Be Chillin", "مزاج رايق"), ("featured/Study and Relax", "دراسة واسترخاء"), ("scoring/Funky Energy Loop", "طاقة فانك"), ("electronic/Backbeat", "إيقاع خلفي")],
 "epic": [("epic/Epic Blockbuster 2", "ملحمة سينمائية"), ("epic/Emotional Blockbuster 2", "سينمائي مؤثر"), ("epic/Strength of the Titans", "قوة العمالقة"), ("epic/Honor Bound", "عهد الشرف"), ("scoring/Driving Concern", "توتر متصاعد")],
 "calm": [("romantic/Parhelion", "هالة الشمس"), ("misc/Infinite Wonder", "دهشة بلا نهاية"), ("scoring/Slice of Life", "لحظة من الحياة"), ("romantic/Piano Magic Motive", "بيانو ساحر"), ("electronic/Meditating Beat", "إيقاع للتأمل")],
 "east": [("world/The Desert", "الصحراء"), ("world/Nomadic Sunset", "غروب البدو"), ("world/Bollywood Groove", "إيقاع هندي")],
 "fun": [("comedy/Wakka Wakka", "مرح"), ("comedy/Spring Chicken", "خفيف الظل"), ("comedy/The Entertainer", "المسلّي (بيانو قديم)")]}
MAP = {"upbeat": "happy", "electronic": "electronic", "epic": "epic", "scoring": "epic", "romantic": "calm", "world": "east", "comedy": "fun", "horror": "dark", "misc": "calm"}; BY = re.compile(r"Kevin MacLeod|Bryan Teoh|Rafael Krux|Alexander Nakarada|Komiku")
meta = os.path.join(W, "freepd.json")
if not os.path.exists(meta): subprocess.run(["curl", "-sfL", "-m", "60", "-o", meta, "https://archive.org/metadata/freepd"], check=True)
F = {x["name"][:-4]: x for x in json.load(open(meta))["files"] if x["name"].endswith(".mp3") and x["name"].count("/") == 1 and not x["name"].startswith("Page2")}; sid = lambda n: re.sub(r"[^a-z0-9]+", "-", n.split("/")[1].lower()).strip("-"); by = lambda x: BY.search(x.get("artist") or x.get("creator") or "")
def one(a):
    g, n, ar = a; x = F[n]; who = by(x); assert who, n; src = os.path.join(W, sid(n) + ".src.mp3"); out = os.path.join(OUT, sid(n) + ".mp3")
    if not os.path.exists(src): subprocess.run(["curl", "-sfL", "--retry", "4", "-m", "170", "-o", src + ".part", AT + urllib.parse.quote(n + ".mp3")], check=True); os.replace(src + ".part", src)
    if not os.path.exists(out): subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", src, "-t", "80", "-vn", "-map_metadata", "-1", "-af", "silenceremove=start_periods=1:start_threshold=-50dB,loudnorm=I=-15:TP=-1.5:LRA=11" + (",afade=t=out:st=76:d=4" if float(x["length"]) > 80 else ""), "-ar", "44100", "-ac", "2", "-b:a", "112k", out], check=True)
    d = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", out], capture_output=True, text=True, check=True).stdout); return {"id": sid(n), "en": n.split("/")[1], "ar": ar, "g": g, "by": who[0], "d": round(d, 1), "here": 1}
with ThreadPoolExecutor(6) as P: L = list(P.map(one, [(g, n, ar) for g, l in HERE.items() for n, ar in l]))
have = {x["id"] for x in L}; rest = []
for n, x in F.items():
    d = float(x.get("length") or 0)
    if sid(n) in have or not by(x) or not 25 <= d <= 420 or n.split("/")[0] not in MAP: continue
    have.add(sid(n)); rest.append({"id": sid(n), "en": n.split("/")[1], "g": MAP[n.split("/")[0]], "by": by(x)[0], "d": round(d, 1), "src": n})
json.dump(L + sorted(rest, key=lambda x: (x["g"], x["en"])), open(os.path.join(OUT, "index.json"), "w"), ensure_ascii=False, separators=(",", ":"))
names = {sid(n): n for n in F}; open(os.path.join(OUT, "SOURCES.md"), "w").write("# Where nooi's free music comes from\n\nEvery track was released into the public domain (CC0 1.0) by its composer on FreePD.com (closed since; kept at https://archive.org/details/freepd): free in any video, commercial or not, no credit needed. Made by `scripts/music416/build.py`: the first 80 seconds, evened in loudness. Tracks without a named composer were left out.\n\n| Track | Composer | File |\n|---|---|---|\n" + "".join(f"| {x['en']} | {x['by']} | {names[x['id']]}.mp3 |\n" for x in L + rest)); print(len(L), len(rest), round(sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT)) / 1e6, 1), "MB")
