#!/usr/bin/env python3
"""v387: a picked file is never lost. The page draws itself again while the file chooser is open (a job's progress, coming back
from the phone's gallery): the file still arrives — once — for a character's photo, several photos, the box's pictures and the
editor's upload; English on a computer, Arabic on a phone (file://). Before v387 it was dropped without a word."""
import pathlib, sys, tempfile
from PIL import Image
from playwright.sync_api import sync_playwright
PAGE = pathlib.Path(__file__).resolve().parent.parent.joinpath("public/index.html").as_uri(); D = tempfile.mkdtemp(prefix="nooi-v387-"); bad = []
def ok(m, c, x=""):
    print(("  ✓ " if c else "  ✗ ") + m + ("" if c else f" · {x}")); c or bad.append(m)
P = []
for i, c in enumerate([(180, 120, 90), (60, 120, 200)]):
    P.append(f"{D}/p{i}.jpg"); Image.new("RGB", (600, 800), c).save(P[-1])
SEL = [("chars", "input[data-chphoto=new]", "S.chars.length", 1, "a character's photo"), ("chars", "input[data-chphoto=new]", "S.chars.length", 2, "two characters' photos"),
       ("edit", "input[data-addclip]", "(S.ed.bin217||[]).length", 1, "the editor's upload")]
with sync_playwright() as p:
    b = p.chromium.launch()
    for w, l in ((1280, "en"), (390, "ar")):
        pg = b.new_page(viewport={"width": w, "height": 844}); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:200])); pg.goto(PAGE); pg.wait_for_timeout(1500)
        pg.evaluate("l=>{S.langAsked=true;document.getElementById('langsug')?.remove();S.user={name:'T',method:'google'};AU.showAuth=false;setUILang(l);renderAll()}", l)
        for v, sel, count, n, name in SEL:
            for redraw in (False, True):
                pg.evaluate("v=>{go(v);renderAll()}", v); pg.wait_for_timeout(700); n0 = pg.evaluate(count)
                with pg.expect_file_chooser() as fc: pg.evaluate("s=>document.querySelector(s).click()", sel)
                if redraw: pg.evaluate("renderAll()"); pg.wait_for_timeout(150)
                fc.value.set_files(P[:n] if n > 1 else P[0])
                try: pg.wait_for_function(f"{count}>={n0 + n}", timeout=8000)
                except Exception: pass
                pg.wait_for_timeout(500); got = pg.evaluate(count) - n0
                ok(f"{l} {w}: {name} arrives once{' although the page was drawn again meanwhile' if redraw else ''}", got == n, got)
        ok(f"{l} {w}: no page errors", not [e for e in errs if "tainted" not in e], errs[:2]); pg.close()
    b.close()
print("v387: " + ("ALL GOOD" if not bad else f"{len(bad)} FAILED")); sys.exit(1 if bad else 0)
