#!/usr/bin/env python3
"""v345: the home box in the reference structure (+ beside the words, quick chips, a tall Generate), banner cards with
stickers, stickers on the agents' stage, and avatars that talk (their example video, or their voice with the face moving).
Port 8846. Voice samples and examples are stood in by page routes."""
import os, sys, json, subprocess, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8846; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v345-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
fails = []
def ok(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "sine=f=220:d=2", "-c:a", "libmp3lame", "-b:a", "64k", D + "/media/hi.mp3"], check=True, timeout=60, stdin=subprocess.DEVNULL)
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=180x320:d=2", "-f", "lavfi", "-i", "sine=f=330:d=2", "-c:v", "libvpx-vp9", "-c:a", "libopus", "-shortest", D + "/media/ex.webm"], check=True, timeout=120, stdin=subprocess.DEVNULL)
env = dict(os.environ, PORT=str(PORT), SECRET_KEY="v" * 40, FIREBASE_PROJECT_ID="", AGENTS_AUTO_LEARN="false", MIRROR_MEDIA="false", NV_AUTOCHECK="false", FREE_PERIOD="false")
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    for _ in range(80):
        try: urllib.request.urlopen(B + "/v1/health", timeout=1); break
        except Exception: time.sleep(0.25)
    # The Gatos have example videos too (made from Admin with the cast examples)
    sc = json.loads(urllib.request.urlopen(B + "/v1/showcase").read())
    cd = [s for s in sc.get("items", []) if s.get("cat") == "castdemo"]
    ok(len(cd) == 40 and {"cast-grumpo", "cast-rosa", "cast-blu"} <= {s["cast"] for s in cd}, f"40 cast examples, The Gatos included ({len(cd)})")
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
        for w, lang in [(1440, "en"), (390, "ar")]:
            ctx = b.new_context(viewport={"width": w, "height": 900 if w > 800 else 844}); pg = ctx.new_page(); errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
            samples = []
            def vs(route):
                samples.append(json.loads(route.request.post_data or "{}")); return route.fulfill(status=200, content_type="application/json", body=json.dumps({"url": "/media/hi.mp3", "cost": 0}))
            pg.route("**/v1/voice/sample", vs)
            pg.goto(B + "/"); pg.wait_for_function("typeof API!=='undefined'&&API.mode==='server'", timeout=30000)
            pg.evaluate("l=>{QK361.pin=true;S.langAsked=true;setUILang(l);S.user={name:'T',method:'google'};AU.showAuth=false;document.getElementById('modalRoot').innerHTML='';Object.assign(S.hf,{tab:'video',vModel:'kling30',bots:false,dur:5,aspect:'16:9',sound:true});persist();go('home')}", lang); pg.wait_for_timeout(1800)
            pre = f"{w}/{lang}: "
            # ---- the box
            r = pg.evaluate("""()=>{const box=document.querySelector('.hfbox.hf345'),w=box&&box.querySelector('.hf345w'),go=w&&w.querySelector(':scope>.hf187go'),t=box&&box.querySelector('.hf345t'),row=box&&box.querySelector('.hf187row');
              const R=e=>e.getBoundingClientRect();return {box:!!box,go:!!go,plus:!!(t&&t.querySelector('.hf187plus')),q:!!(t&&t.querySelector('#hfq')),chips:[...(row?row.querySelectorAll('.q345'):[])].map(x=>x.dataset.k),
              tall:go?R(go).height:0,side:go&&row?(innerWidth>640?R(go).top<=R(row).top+2:R(go).top>=R(row).bottom-2):false,out:!!go&&(innerWidth>640?R(go).left>=R(box).right-1||R(go).right<=R(box).left+1:R(go).top>=R(box).bottom-1)&&R(go).left>=-1&&R(go).right<=innerWidth+1,inside:[...box.querySelectorAll('.hf345w *')].filter(e=>!go||!go.contains(e)).every(e=>{const r=R(e),bb=R(box);return !r.width||(r.left>=bb.left-1&&r.right<=bb.right+1)}),
              wide:document.documentElement.scrollWidth-innerWidth}}""")
            ok(r["box"] and r["go"] and r["plus"] and r["q"] and r["chips"] == ["dur", "ar", "res", "snd"], pre + f"the box: + beside the words, chips length · format · quality · sound, Generate beside {r}")
            ok((r["tall"] >= 90 if w > 640 else r["tall"] >= 44) and r["side"] and r["out"] and r["inside"] and r["wide"] <= 1, pre + f"Generate a block beside the box (v391: outside it; under it on a phone), nothing else outside the box {r}")
            pg.click(".q345[data-k=dur]"); pg.wait_for_timeout(200)
            r = pg.evaluate("()=>{const p=document.getElementById('pop345');if(!p)return null;const b=p.getBoundingClientRect();return {n:p.querySelectorAll('button').length,sel:(p.querySelector('[aria-selected=true]')||{}).dataset?.v,in:b.left>=0&&b.right<=innerWidth&&b.top>=0&&b.bottom<=innerHeight}}")
            ok(r and r["n"] >= 2 and r["sel"] == "5" and r["in"], pre + f"the length chip opens its list in place, 5 s chosen, on the screen {r}")
            pg.click("#pop345 [data-v='10']"); pg.wait_for_timeout(300)
            ok(pg.evaluate("S.hf.dur") == 10 and "10" in pg.evaluate("document.querySelector('.q345[data-k=dur]').textContent") and not pg.evaluate("!!document.getElementById('pop345')"), pre + "picking 10 s sets the length and closes the list")
            pg.click(".q345[data-k=ar]"); pg.click("#pop345 [data-v='9:16']"); pg.wait_for_timeout(300)
            ok(pg.evaluate("S.hf.aspect") == "9:16", pre + "the format chip sets 9:16")
            s0 = pg.evaluate("snd187()"); pg.click(".q345[data-k=snd]"); pg.wait_for_timeout(300)
            ok(pg.evaluate("snd187()") != s0 and pg.evaluate("document.querySelector('.q345[data-k=snd]').getAttribute('aria-checked')") == str(not s0).lower(), pre + "Sound turns off and on at once")
            pg.click(".q345[data-k=res]"); pg.wait_for_timeout(150); pg.keyboard.press("Escape"); pg.wait_for_timeout(150)
            ok(not pg.evaluate("!!document.getElementById('pop345')"), pre + "Escape closes a chip's list")
            cost = pg.evaluate("hfCost()")
            ok(str(cost) in pg.evaluate("document.querySelector('.hf345w>.hf187go').textContent"), pre + f"the price on Generate follows the choices ({cost})")
            pg.evaluate("()=>{S.hf.tab='image';renderView()}"); pg.wait_for_timeout(300)
            ok(pg.evaluate("[...document.querySelectorAll('.hf187row .q345')].map(x=>x.dataset.k)") == ["ar", "res", "n"], pre + "pictures: format · quality · how many")
            pg.evaluate("()=>{S.hf.tab='video';renderView()}"); pg.wait_for_timeout(300)
            # ---- stickers
            r = pg.evaluate("()=>({stage:document.querySelectorAll('.st285 .stk345w').length,vis:[...document.querySelectorAll('.st285 .stk345w')].filter(e=>e.offsetParent&&e.querySelector('.stk345').offsetWidth>0).length,cards:document.querySelectorAll('.bn345 .bnc345').length,stk:document.querySelectorAll('.bn345 .bnc345 .stk345').length})")
            ok(r["stage"] == 3 and r["vis"] >= 2 and r["cards"] == 6 and r["stk"] == 6, pre + f"stickers on the stage, 6 banner cards each with a sticker {r}")
            r = pg.evaluate("()=>[...document.querySelectorAll('.bnc345 img')].filter(i=>!i.complete||!i.naturalWidth).map(i=>i.getAttribute('src'))")
            pg.evaluate("()=>document.querySelectorAll('.bnc345 img').forEach(i=>i.loading='eager')"); pg.wait_for_timeout(1500)
            bad = pg.evaluate("()=>[...document.querySelectorAll('.bnc345 img')].filter(i=>!i.complete||!i.naturalWidth).map(i=>i.getAttribute('src'))")
            ok(not bad, pre + f"every banner picture loads {bad}")
            pg.click(".bnc345[data-v=relight344]"); pg.wait_for_timeout(600)
            ok(pg.evaluate("S.view") == "relight344", pre + "a banner opens its tool")
            pg.evaluate("()=>go('home')"); pg.wait_for_timeout(800)
            pg.click(".st285 .stk345w[data-v=avatars]"); pg.wait_for_timeout(1500)
            ok(pg.evaluate("S.view") == "avatars348", pre + "the stage's 'Avatars that talk' sticker opens the avatars (v348: the AI avatars page)")
            pg.evaluate("()=>{S.hf=S.hf||{};S.hf.tab='avatar';go('home')}"); pg.wait_for_timeout(1200)
            # ---- avatars that talk
            pg.wait_for_function("document.querySelectorAll('.hfav[data-v^=cast-] .avp345').length>=30", timeout=20000)
            pg.click(".hfav[data-v='cast-grumpo'] .avp345"); pg.wait_for_timeout(1500)
            r = pg.evaluate("()=>({sheet:!!document.querySelector('#modalRoot .sh345'),face:!!document.querySelector('#av345f img'),talk:document.querySelector('#av345f')?.classList.contains('talk345'),playing:!!(AVS345.au&&!AVS345.au.paused),pick:(AV.items||[]).length})")
            ok(r["sheet"] and r["face"] and (r["talk"] or r["playing"]) and samples and samples[-1].get("cast") == "cast-grumpo", pre + f"no example yet: the avatar's own voice plays and the face moves {r} {samples[-1:] }")
            pg.click("[data-act=av345-use]"); pg.wait_for_timeout(500)
            ok(pg.evaluate("!document.querySelector('#modalRoot .sh345')") and pg.evaluate("(M.hfRef&&M.hfRef.av)") == "cast-grumpo" and pg.evaluate("!AVS345.au"), pre + "Use this avatar picks it, closes the sheet and stops the voice")
            pg.evaluate("()=>{const d=SC.items.find(s=>s.cat==='castdemo'&&s.cast==='cast-rosa');d.url='/media/ex.webm';document.querySelectorAll('.avp345').forEach(e=>e.remove());renderView()}"); pg.wait_for_timeout(500)
            ok(pg.evaluate("document.querySelector(\".hfav[data-v='cast-rosa'] .avp345\").classList.contains('vid')"), pre + "a made example marks the face")
            pg.click(".hfav[data-v='cast-rosa'] .avp345"); pg.wait_for_timeout(1500)
            r = pg.evaluate("()=>{const v=document.querySelector('.sh345 video');return v?{src:v.getAttribute('src'),muted:v.muted,t:v.currentTime}:null}")
            ok(r and r["src"].endswith("ex.webm") and r["muted"] is False and r["t"] > 0, pre + f"a made example plays with its sound {r}")
            pg.keyboard.press("Escape"); pg.evaluate("()=>closeSheet()")
            ok(pg.evaluate("document.documentElement.scrollWidth-innerWidth") <= 1, pre + "nothing sideways")
            ok(not errs, pre + f"no page errors {errs}")
            if os.environ.get("SHOTS"): pg.screenshot(path=f"{os.environ['SHOTS']}/v345-{w}.png", full_page=True)
            ctx.close()
        b.close()
finally:
    srv.terminate()
print("v345:", "PASS" if not fails else "FAIL (%d)" % len(fails))
sys.exit(1 if fails else 0)
