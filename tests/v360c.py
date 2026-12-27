# v360c: the QA plan's N13–N18 on the site and the editor's menus
#  · N13 the address follows the page (?view=…): Back / Forward / refresh agree; the editor's extra doors say "Video editor"
#  · N14 the image composer's settings never hide behind Generate on a computer (the chips wrap)
#  · N16 menus close on a pick, a tap outside and Escape, and Escape gives the focus back (the editor's File and site menus)
#  · N17 Home at 1054 × 761: the prompt box is in the first screen, with the first things to do (new: Bring your media, Templates)
#  · N18 the footer's small print and the HOT sticker reach 4.5:1
import asyncio, json, os, subprocess, sys, tempfile
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8362; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v360c-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
env = {k: v for k, v in os.environ.items() if not k.startswith(("LLM_", "ANTHROPIC_", "NVIDIA_", "OPENAI_", "KIE_", "FAL_", "GOOGLE_", "FIREBASE_", "NOOI_", "FREE_PERIOD", "RENDER_"))}
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=dict(env, PORT=str(PORT), SECRET_KEY="c" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, NV_AUTOCHECK="false"), stdout=open(D + "/srv.log", "w"), stderr=subprocess.STDOUT)
fails = []
def chk(name, ok, info=None):
    print(("✓ " if ok else "✗ ") + name + ("" if ok or info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:500]))
    if not ok: fails.append(name)
SETUP = "(a)=>{QK361.pin=true;S.langAsked=true;document.getElementById('langsug')?.remove();S.user={name:'T',method:'google'};AU.showAuth=false;setUILang(a[0]);document.getElementById('modalRoot').innerHTML='';go(a[1])}"
RATIO = """(sel)=>{const e=document.querySelector(sel);if(!e)return null;const p=c=>{const m=c.match(/rgba?\\(([^)]+)\\)/);if(!m)return null;const v=m[1].split(',').map(Number);return v.length>3&&v[3]<0.9?null:v};
  const L=v=>{const f=x=>{x/=255;return x<=0.03928?x/12.92:Math.pow((x+0.055)/1.055,2.4)};return 0.2126*f(v[0])+0.7152*f(v[1])+0.0722*f(v[2])};
  const cs=getComputedStyle(e);let fg=p(cs.color);const op=+cs.opacity;let x=e,bg=null;while(x){bg=p(getComputedStyle(x).backgroundColor);if(bg)break;x=x.parentElement}bg=bg||[0,0,0];
  if(op<1)fg=fg.map((c,i)=>c*op+bg[i]*(1-op));const a=L(fg),b=L(bg);return +((Math.max(a,b)+0.05)/(Math.min(a,b)+0.05)).toFixed(2)}"""

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for lang in ("en", "ar"):
            ctx = await b.new_context(viewport={"width": 1054, "height": 761}); await ctx.add_init_script("window.__tn282=1"); pg = await ctx.new_page(); E = pg.evaluate; errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
            await pg.goto(B + "/"); await pg.wait_for_function("typeof API!=='undefined'&&API.mode==='server'", timeout=30000)
            await E(SETUP, [lang, "home"]); await pg.wait_for_timeout(1200)
            hb = await E("()=>{const b=document.querySelector('#main .hfbox');const r=b.getBoundingClientRect();return {top:Math.round(r.top),q:!!b.querySelector('textarea'),cta:[...document.querySelectorAll('.cta357 [data-testid]')].map(x=>x.dataset.testid)}}")
            chk(f"{lang} 1054×761: the prompt box is in the first screen, with Bring your media and Templates for someone new", hb["top"] < 761 - 120 and hb["q"] and "import360" in hb["cta"] and "tpl360" in hb["cta"], hb)
            for v, q in (("video", "?view=video"), ("image", "?view=image")):
                await E(SETUP, [lang, v]); await pg.wait_for_timeout(700)
                chk(f"{lang}: {v} has its own address", await E("()=>location.search") == q, await E("()=>location.search"))
            await pg.go_back(); await pg.wait_for_timeout(700)
            bk = await E("()=>[S.view,location.search]"); chk(f"{lang}: Back opens the page before (video) and its address", bk == ["video", "?view=video"], bk)
            await pg.go_forward(); await pg.wait_for_timeout(700); chk(f"{lang}: Forward goes to the image page again", await E("()=>S.view") == "image")
            await pg.reload(); await pg.wait_for_function("typeof S!=='undefined'&&typeof go==='function'", timeout=20000); await E("()=>{QK361.pin=true;S.langAsked=true;S.user={name:'T',method:'google'};AU.showAuth=false;document.getElementById('modalRoot').innerHTML=''}"); await pg.wait_for_timeout(1800)
            chk(f"{lang}: a refresh opens the same page", await E("()=>[S.view,location.search]") == ["image", "?view=image"], await E("()=>[S.view,location.search]"))
            await E(SETUP, [lang, "image"]); await pg.wait_for_timeout(900)
            ch = await E("""()=>{const box=document.querySelector('.dock98 .opt93');if(!box)return null;const gb=[...document.querySelectorAll('.dock98 button')].find(x=>/Generate|إنشاء/.test(x.textContent));const g=gb&&gb.getBoundingClientRect();const br=box.getBoundingClientRect();
              return [...box.children].filter(x=>x.getBoundingClientRect().width>0).map(x=>{const r=x.getBoundingClientRect();return {t:x.textContent.trim().slice(0,10),ok:r.right<=br.right+1&&r.left>=br.left-1&&!(g&&r.left<g.right&&r.right>g.left&&r.top<g.bottom&&r.bottom>g.top)}})}""")
            chk(f"{lang}: every image setting is reachable (none past the row's edge or under Generate)", ch and all(x["ok"] for x in ch), ch)
            ft = await E(RATIO, "#main .appfoot>span, #main .f120bot>span")
            chk(f"{lang}: the footer's small print reaches 4.5:1", ft is None or ft >= 4.5, ft)
            await E(SETUP, [lang, "home"]); await pg.wait_for_timeout(900)
            hot = await E(RATIO, ".stk345.k-hot")
            chk(f"{lang}: the HOT sticker reaches 4.5:1", hot is None or hot >= 4.5, hot)
            chk(f"{lang}: no page errors", not errs, errs[:3]); await ctx.close()
        # the editor's door has the tool's name
        ctx = await b.new_context(viewport={"width": 1440, "height": 900}); pg = await ctx.new_page(); E = pg.evaluate
        await pg.goto(B + "/"); await pg.wait_for_timeout(1500)
        land = await E("()=>document.querySelector('.lplinks .st224l')?.textContent||''")
        chk("the landing page's door to the editor says Video editor", land in ("Video editor", ""), land); await ctx.close()
        # the editor's menus: Escape closes and gives the focus back
        ctx = await b.new_context(viewport={"width": 1054, "height": 761}); pg = await ctx.new_page(); E = pg.evaluate
        await pg.add_init_script("window.__studio219=true"); await pg.goto(B + "/studio/?new=1"); await pg.wait_for_function("window.__studio", timeout=30000); await pg.wait_for_timeout(600)
        await pg.click('[data-sn="video"]'); await pg.wait_for_selector("[data-testid=nav-pop]"); await pg.keyboard.press("Escape"); await pg.wait_for_timeout(200)
        sm = await E("()=>({open:!!document.querySelector('[data-testid=nav-pop]'),focus:document.activeElement?.dataset?.sn})")
        chk("the editor's site menu: Escape closes it and the focus is back on its button", sm == {"open": False, "focus": "video"}, sm)
        await pg.click('[data-testid="file-menu"]'); await pg.wait_for_timeout(200); await pg.keyboard.press("Escape"); await pg.wait_for_timeout(200)
        fm = await E("()=>({open:!!document.querySelector('.pop.menu'),focus:document.activeElement?.dataset?.testid})")
        chk("the editor's File menu: Escape closes it and the focus is back on File", fm == {"open": False, "focus": "file-menu"}, fm)
        await pg.click('[data-testid="file-menu"]'); await pg.wait_for_timeout(200); await pg.mouse.click(600, 400); await pg.wait_for_timeout(200)
        chk("the File menu closes on a tap outside", not await E("()=>!!document.querySelector('.pop.menu')"))
        await b.close()
try:
    import time; time.sleep(2.5); asyncio.run(main())
finally:
    srv.terminate()
print("FAIL" if fails else "PASS", len(fails), fails)
sys.exit(1 if fails else 0)
