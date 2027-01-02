#!/usr/bin/env python3
"""v425: what the QA report of v424 found in the motion studio (port 8425, no server needed).
A style can be taken off, and is for one film only · "Fix it" says what it costs in time · another project opens at once while the last one is still being sent."""
import functools, http.server, os, sys, threading, time
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8425; BAD = []
def ok(c, what, more=""):
    print(("✓ " if c else "✗ ") + what + ("" if c else f"  {more}"))
    if not c: BAD.append(what)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(H, directory=ROOT + "/public")); threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f"http://127.0.0.1:{PORT}/forge/index.html"
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]); errs = []
    def page(w, h, q):
        c = b.new_context(viewport={"width": w, "height": h}, has_touch=w < 500, is_mobile=w < 500); g = c.new_page(); g.on("pageerror", lambda e: errs.append(str(e))); g.goto(URL + q); return g
    styled = "()=>JSON.parse(localStorage.getItem('forge.play')||'{}').styled"
    for w, lang in ((1054, "ar"), (390, "ar"), (1440, "en")):
        g = page(w, 761, f"?lang={lang}"); g.wait_for_selector("[data-testid=stage]"); ok(g.get_by_test_id("style-off").count() == 0, f"{w} {lang}: no style is on at first")
        g.get_by_test_id("wear-paper").scroll_into_view_if_needed(); g.get_by_test_id("wear-paper").click(); g.wait_for_timeout(400); g.reload(); g.wait_for_selector("[data-testid=stage]"); x = g.get_by_test_id("style-off"); ok(x.count() == 1, f"{w} {lang}: after loading the page again the style can still be taken off")
        r = x.bounding_box(); ok(r["x"] >= 0 and r["x"] + r["width"] <= w and g.evaluate("document.documentElement.scrollWidth") <= w, f"{w} {lang}: its button is inside the screen", r); x.click(); g.wait_for_timeout(300); ok(g.evaluate(styled) is False and g.get_by_test_id("style-off").count() == 0, f"{w} {lang}: one tap takes it off")
        if w == 1054:
            g.get_by_test_id("wear-paper").click(); g.locator(".np textarea").first.fill("مقهى جديد في الرياض"); g.get_by_test_id("home-make").click(); g.wait_for_timeout(1200); ok(g.evaluate(styled) is False, "a style is for the film it was chosen for, not for the next one")
        g.context.close()
    g = page(1054, 761, "?lang=ar&edit&shell=1"); g.wait_for_function("window.__forge")
    # what putting the reading time right costs, said before
    g.evaluate("""()=>__forge.editTimeline(t=>{const c=t.comps[0];c.durationFrames=90;c.layers=[0,1,2].map(i=>({...JSON.parse(JSON.stringify(c.layers[0]??{})),id:'h'+i,name:'h',type:'text',text:'هذه جملة طويلة لا يستطيع أحد أن يقرأها في ثانية واحدة '+i,size:60,inFrame:i*30,outFrame:i*30+30,start:i*30}))})""")
    g.get_by_test_id("add-check").click(); g.get_by_test_id("checkup").wait_for(); k = g.get_by_test_id("ck-fix-read")
    ok(k.count() == 1 and "ث" in k.inner_text() and "+" in k.inner_text(), "«أصلحه» says how much longer the film will be", k.inner_text() if k.count() else "no button")
    if k.count(): k.click(); g.wait_for_timeout(500); ok(g.get_by_test_id("ck-read").get_attribute("data-ok") == "true", "one tap puts all of it right")
    # the server takes its time: nobody waits for it
    g.evaluate("()=>{const f=window.fetch;window.__sent=0;window.fetch=(u,o)=>/forge-api/.test(String(u?.url??u))?(window.__sent++,new Promise(k=>setTimeout(()=>k(new Response('{}',{status:200,headers:{'content-type':'application/json'}})),9000))):f(u,o)}"); mine = g.evaluate("()=>__forge.get().id"); g.evaluate("()=>{__forge.set({server:{ok:true,ai:{}}});__forge.editTimeline(t=>{t.comps[0].layers[0].text='آخر تعديل'})}")
    g.get_by_test_id("home").click(); g.wait_for_selector(".np"); t0 = time.time(); g.get_by_test_id("wear-orbit").scroll_into_view_if_needed(); g.get_by_test_id("open-orbit").click(); g.wait_for_function("id=>__forge.get().id!==id", arg=mine, timeout=20000); took = time.time() - t0; ok(took < 3.5 and g.evaluate("window.__sent") > 0, "another project opens at once while the last one is still on its way to the server", [round(took, 1), g.evaluate("window.__sent")])
    kept = g.evaluate("""id=>new Promise(ok=>{const r=indexedDB.open('scene-forge');r.onsuccess=()=>{const q=r.result.transaction('doc').objectStore('doc').get('p:'+id);q.onsuccess=()=>ok(q.result?.timeline.comps[0].layers[0].text)}})""", mine); ok(kept == "آخر تعديل", "and its last change is kept on the device", kept)
    ok(not errs, "no errors on the page", errs[:3]); b.close()
print("PASS" if not BAD else f"FAIL: {len(BAD)}"); sys.exit(1 if BAD else 0)
