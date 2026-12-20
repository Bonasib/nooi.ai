#!/usr/bin/env python3
"""v339: @ locations & props — save a place or a thing with its picture, pick it with @ in a prompt, and its picture goes with
the job (picture reference / # reference / read into the words). Port 8840."""
import io, os, sys, subprocess, tempfile, time, urllib.request
from PIL import Image
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8840; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v339-"); os.makedirs(D + "/data"); os.makedirs(D + "/media"); os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
fails = []
def ok(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
buf = io.BytesIO(); Image.new("RGB", (900, 600), (40, 120, 200)).save(buf, "PNG"); PNG = buf.getvalue()
env = dict(os.environ, PORT=str(PORT), SECRET_KEY="v" * 40, FIREBASE_PROJECT_ID="", AGENTS_AUTO_LEARN="false", MIRROR_MEDIA="false", NV_AUTOCHECK="false")
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
CAP = """()=>{window.__cap=[];serverSubmit=function(j,kind,payload){const sl={};(SLOTS_FOR[kind]||[]).forEach(s=>{if(M[s])sl[s]=M[s].remote||M[s].url||'file'});window.__cap.push({kind,model:payload.model,prompt:payload.prompt,meta:payload.meta,sl});return Promise.resolve()}}"""
try:
    for _ in range(80):
        try: urllib.request.urlopen(B + "/v1/health", timeout=1); break
        except Exception: time.sleep(0.25)
    with sync_playwright() as p:
        b = p.chromium.launch()
        for w, lang in [(1440, "en"), (390, "ar")]:
            pg = b.new_page(viewport={"width": w, "height": 900 if w > 800 else 844}); errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
            pg.goto(B + "/"); pg.wait_for_function("typeof API!=='undefined'&&API.mode==='server'", timeout=30000)
            pg.evaluate("l=>{QK361.pin=true;S.langAsked=true;S.user={name:'T',method:'google'};AU.showAuth=false;setUILang(l);document.getElementById('modalRoot').innerHTML='';S.chars=[];S.el339=[];S.hf.tab='video';go('home')}", lang); pg.wait_for_timeout(1200)
            pre = f"{w}/{lang}: "
            # the Characters chip → Locations → add a place
            pg.evaluate("document.querySelector('.hfbox [data-act=\"ch87-open\"]').click()"); pg.wait_for_timeout(400)
            pg.click("[data-act='el339-tab'][data-v='loc']"); pg.wait_for_timeout(300)
            r = pg.evaluate("()=>({tabs:document.querySelectorAll('.el339tabs [role=tab]').length,form:!!document.querySelector('.elf339'),dis:document.querySelector('[data-act=\"el339-add\"]').disabled})")
            ok(r["tabs"] == 3 and r["form"] and r["dis"], pre + f"sheet has Characters · Locations · Props and an add form {r}")
            pg.set_input_files("input[data-el339file]", files=[{"name": "rooftop.png", "mimeType": "image/png", "buffer": PNG}]); pg.wait_for_timeout(800)
            pg.fill("#el339n", "Rooftop Cafe"); pg.fill("#el339d", "a terrace with string lights over the city")
            pg.click("[data-act='el339-add']"); pg.wait_for_timeout(1500)
            r = pg.evaluate("()=>({n:S.el339.length,k:S.el339[0]&&S.el339[0].k,u:S.el339[0]&&S.el339[0].url,tile:!!document.querySelector('.el339g .chpick87')})")
            ok(r["n"] == 1 and r["k"] == "loc" and str(r["u"]).startswith("/media/") and r["tile"], pre + f"saved, uploaded and shown {str(r)[:160]}")
            pg.evaluate("()=>{S.el339.push({id:'pb1',k:'prop',name:'Blue Bottle',d:'',url:S.el339[0].url,at:Date.now()});persist()}")
            pg.click("[data-act='el339-put']"); pg.wait_for_timeout(300)
            v = pg.evaluate("document.getElementById('hfq').value")
            ok("@Rooftop Cafe" in v, pre + f"a tap puts @name in the prompt ({v!r})")
            # the @ list
            pg.evaluate("()=>{const t=document.getElementById('hfq');t.value='';t.focus()}"); pg.type("#hfq", "a toast at @Blu"); pg.wait_for_timeout(400)
            r = pg.evaluate("()=>({n:document.querySelectorAll('.at87 button').length,e:document.querySelectorAll('.at87 .e339').length,t:(document.querySelector('.at87 .e339')||{}).textContent})")
            ok(r["n"] >= 1 and r["e"] >= 1, pre + f"@ lists places and things with no characters {r}")
            pg.keyboard.press("Enter"); pg.wait_for_timeout(200)
            v = pg.evaluate("document.getElementById('hfq').value")
            ok("@Blue Bottle" in v, pre + f"Enter picks it ({v!r})")
            pg.evaluate(CAP)
            # a picture: the element pictures as references after the faces
            pg.evaluate("()=>addJob({kind:'image',model:'nano',prompt:'a cup at @Rooftop Cafe next to @Blue Bottle',cost:0,aspect:'1:1'})")
            c = pg.evaluate("window.__cap.pop()")
            ok(c and "Rooftop Cafe is reference picture" in c["prompt"] and "@" not in c["prompt"] and len([k for k in c["sl"] if k.startswith("iRef")]) == 2 and c["meta"].get("el339"), pre + f"picture job carries both pictures {c and (c['prompt'][-160:], c['sl'])}")
            # a video on an engine that takes references → # pictures
            pg.evaluate("()=>addJob({kind:'video',model:'seedance20',prompt:'slow pan across @Rooftop Cafe',cost:0,dur:5})")
            c = pg.evaluate("window.__cap.pop()")
            rf = (c or {}).get("meta", {}).get("refs130") or []
            ok(c and "#Rooftop_Cafe" in c["prompt"] and any(x["tag"] == "Rooftop_Cafe" for x in rf) and any(x["slot"] in c["sl"] for x in rf) and "string lights" in c["prompt"], pre + f"video on Seedance: a # reference {c and (c['prompt'][-140:], rf)}")
            # a video on an engine that starts from one picture → read into the words on the server
            pg.evaluate("()=>addJob({kind:'video',model:'kling30',prompt:'@Blue Bottle on a marble table',cost:0,dur:5})")
            c = pg.evaluate("window.__cap.pop()")
            rd = (c or {}).get("meta", {}).get("read178") or []
            ok(c and rd and rd[0]["tag"] == "Blue_Bottle" and rd[0]["slot"] in c["sl"] and not c["meta"].get("refs130"), pre + f"video on Kling 3.0: read into the words {c and rd}")
            ok(pg.evaluate("Object.keys(M).filter(k=>/^vRef|^iRef/.test(k)&&M[k]).length") == 0, pre + "the slots are put back after")
            # delete + undo
            pg.evaluate("()=>{EL339.tab='prop';sheet87('hfq')}"); pg.wait_for_timeout(300)
            pg.click("[data-act='el339-del']"); pg.wait_for_timeout(300)
            ok(pg.evaluate("S.el339.length") == 1, pre + "deleted")
            pg.evaluate("()=>{const b=document.querySelector('#toast button.act,#toast [data-act],#toast button');b&&b.click()}"); pg.wait_for_timeout(300)
            ok(pg.evaluate("S.el339.length") == 2, pre + "Undo brings it back")
            ov = pg.evaluate("Math.max(document.documentElement.scrollWidth-innerWidth,(()=>{const s=document.querySelector('#modalRoot .sheet');return s?s.scrollWidth-s.clientWidth:0})())")
            ok(ov <= 1, pre + f"nothing sideways ({ov})")
            pg.evaluate("()=>{document.getElementById('modalRoot').innerHTML='';go('chars')}"); pg.wait_for_timeout(800)
            ok(pg.evaluate("!!document.querySelector('.el339door [data-act=\"el339-open\"]')"), pre + "the Characters page has the door")
            ok(not errs, pre + f"no page errors {errs}")
            pg.close()
        b.close()
finally:
    srv.terminate()
print("v339:", "OK" if not fails else f"{len(fails)} FAILED"); sys.exit(1 if fails else 0)
