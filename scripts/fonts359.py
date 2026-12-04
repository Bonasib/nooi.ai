#!/usr/bin/env python3
"""v359: one picture for the font list — every font's sample written in its own font (white on transparent, used as a mask
so it takes the theme's colour). Needs the fonts from npm (@fontsource/<name>) in FS (default /tmp/fs/node_modules/@fontsource)
and the FONTS / FSAMPLE lists read from the page. Writes public/atlas359/fonts.webp and fonts.json {name: [x, y, w, h]} (2x pixels)."""
import json, os, re, sys, io
from playwright.sync_api import sync_playwright
from PIL import Image
FS = os.environ.get("FS", "/tmp/fs/node_modules/@fontsource")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page()
    pg.route("**/*", lambda r: r.abort() if r.request.url.startswith("http") else r.continue_())
    pg.goto("file://" + ROOT + "/public/index.html"); pg.wait_for_timeout(2500)
    d = pg.evaluate("({F:FONTS,S:FSAMPLE})"); pg.close()
    css = []
    for f in d["F"]:
        slug = re.sub(r"[^a-z0-9]+", "-", f[0].lower()).strip("-"); dd = os.path.join(FS, slug)
        w = next((x for x in ["400", str(min(f[3]))] if os.path.exists(os.path.join(dd, x + ".css"))), None)
        if w: css.append('<link rel="stylesheet" href="file://' + dd + "/" + w + '.css">')
    hp = "/tmp/fonts359.html"; open(hp, "w").write("<html><head>" + "".join(css) + "</head><body></body></html>")
    pg = b.new_page(); pg.goto("file://" + hp); pg.wait_for_timeout(800)
    out = pg.evaluate("""async ({F,S})=>{const PX=38,H=52,MAXW=340,SW=2048;const c=document.createElement('canvas');c.width=SW;c.height=4096;const x=c.getContext('2d');
      const m={};let cx=0,cy=0;
      for(const f of F){const t=S[f[1]]||'Aa';try{await document.fonts.load(PX+'px "'+f[0]+'"',t)}catch(e){}
        const ok=[...document.fonts].some(ff=>ff.family.replace(/["']/g,'')===f[0]&&ff.status==='loaded');x.font=PX+'px "'+f[0]+'", sans-serif';x.direction=/[\\u0590-\\u08FF]/.test(t)?'rtl':'ltr';
        const w=Math.min(MAXW,Math.ceil(x.measureText(t).width)+6);if(cx+w>SW){cx=0;cy+=H}
        x.save();x.beginPath();x.rect(cx,cy,w,H);x.clip();x.fillStyle='#fff';x.textBaseline='middle';x.textAlign=x.direction==='rtl'?'right':'left';
        x.fillText(t,x.direction==='rtl'?cx+w-3:cx+3,cy+H/2+1);x.restore();m[f[0]]=[cx,cy,w,H,ok?1:0];cx+=w}
      const h=cy+H,o=document.createElement('canvas');o.width=SW;o.height=h;o.getContext('2d').drawImage(c,0,0);return {m,png:o.toDataURL('image/png')}}""", d)
    b.close()
import base64
im = Image.open(io.BytesIO(base64.b64decode(out["png"].split(",")[1])))
os.makedirs(ROOT + "/public/atlas359", exist_ok=True)
im.save(ROOT + "/public/atlas359/fonts.webp", quality=88, method=6)
miss = [k for k, v in out["m"].items() if not v[4]]
json.dump({k: v[:4] for k, v in out["m"].items() if v[4]}, open(ROOT + "/public/atlas359/fonts.json", "w"), separators=(",", ":"), ensure_ascii=False)
print(len(out["m"]), im.size, os.path.getsize(ROOT + "/public/atlas359/fonts.webp"), "not loaded:", miss)
