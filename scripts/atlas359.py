#!/usr/bin/env python3
"""v359: every example picture of nooi Studio's box packed into ONE sheet (public/atlas359/pictures.webp).
Each cell is 240x180 (4:3, cover-cropped); the page cuts the cell it needs (index = position in KEYS).
Run from the repo root: python3 scripts/atlas359.py  -> writes the sheet and prints the KEYS list for the page."""
import glob, json, os
from PIL import Image
CW, CH, COLS = 240, 180, 14
files = sorted(glob.glob("public/ex357/*.webp")) + sorted(glob.glob("public/ex356/*.webp")) + \
    sorted(glob.glob("public/style353/*.webp")) + sorted(glob.glob("public/cine284/g_*.webp")) + sorted(glob.glob("public/cine284/m_*.webp"))
keys = [f[len("public/"):-len(".webp")] for f in files]
rows = (len(keys) + COLS - 1) // COLS
sheet = Image.new("RGB", (COLS * CW, rows * CH), "black")
for i, f in enumerate(files):
    p = Image.open(f).convert("RGB"); s = max(CW / p.width, CH / p.height)
    p = p.resize((max(CW, round(p.width * s)), max(CH, round(p.height * s))), Image.LANCZOS)
    x, y = (p.width - CW) // 2, (p.height - CH) // 2
    sheet.paste(p.crop((x, y, x + CW, y + CH)), ((i % COLS) * CW, (i // COLS) * CH))
os.makedirs("public/atlas359", exist_ok=True)
sheet.save("public/atlas359/pictures.webp", quality=74, method=6)
json.dump({"cw": CW, "ch": CH, "cols": COLS, "keys": keys}, open("public/atlas359/pictures.json", "w"), separators=(",", ":"))
print(len(keys), sheet.size, os.path.getsize("public/atlas359/pictures.webp"))
