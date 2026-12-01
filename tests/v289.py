# v289 — the reliability pass: what an error on a visitor's screen leaves behind, and the gates before anything goes live.
#  · an error thrown in the page and an unhandled promise are reported once each, grouped by kind (numbers in the message don't
#    make a new kind), with the page they happened on and the browser family — no account, no address
#  · network failures, server answers (they have a status), browser add-ons and "Script error." are not reported
#  · 20 reports per address in 10 minutes, then 429; a report over 4 KB is refused
#  · Admin → Security shows the rows (what, where, how many, pages), Refresh and Clear; customers can't read them
#  · scripts/check.mjs passes on the code as it is (the gate the Deploy workflow runs)
# Run: python3 tests/v289.py
import asyncio, json, os, subprocess, sys, tempfile, time, urllib.request
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = 8289; B = f"http://127.0.0.1:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v289-"); os.makedirs(D + "/data"); os.makedirs(D + "/media")
for d in ("public", "node_modules"): os.symlink(ROOT + "/" + d, D + "/" + d)
env = dict(os.environ, PORT=str(PORT), SECRET_KEY="v" * 40, FIREBASE_PROJECT_ID="", PUBLIC_BASE_URL=B, AGENTS_AUTO_LEARN="false", NV_AUTOCHECK="false", NOOI_LAUNCH="open")
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=env, stdout=subprocess.DEVNULL, stderr=open(D + "/srv.log", "w"))
fails = []
def chk(n, ok, info=None):
    if not ok: fails.append(n + ("" if info is None else " · " + json.dumps(info, ensure_ascii=False, default=str)[:500]))
def http(path, method="GET", body=None, headers=None):
    r = urllib.request.Request(B + path, method=method, data=None if body is None else (body if isinstance(body, bytes) else json.dumps(body).encode()), headers={"content-type": "application/json", **(headers or {})})
    try:
        with urllib.request.urlopen(r, timeout=20) as x: return x.status, x.read().decode()
    except urllib.error.HTTPError as e: return e.code, e.read().decode()

async def main():
    for _ in range(80):
        try:
            if http("/v1/health")[0] == 200: break
        except Exception: pass
        time.sleep(0.25)
    # ---- the server's side, straight
    st, _ = http("/v1/client-errors", "POST", {"m": "x", "s": "chrome-extension://abc/content.js", "l": 1})
    chk("a browser add-on's error is taken and dropped (204)", st == 204, st)
    http("/v1/client-errors", "POST", {"m": "Script error.", "s": "", "l": 0})
    st, _ = http("/v1/client-errors", "POST", {"m": "y" * 5000})
    chk("a report over 4 KB is refused (413)", st == 413, st)
    st, body = http("/v1/admin/client-errors"); d = json.loads(body)
    chk("add-ons and 'Script error.' leave no row", st == 200 and d["items"] == [], d)
    sts = [http("/v1/client-errors", "POST", {"m": f"rate test {i}", "s": "/x.js", "l": i})[0] for i in range(22)]
    chk("20 reports per address in 10 minutes, then 429", sts[:18].count(204) >= 17 and sts[-1] == 429, sts)
    http("/v1/admin/client-errors", "DELETE")

    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await b.new_context(viewport={"width": 1280, "height": 860}, extra_http_headers={"x-forwarded-for": "10.9.9.9"})
        pg = await ctx.new_page(); E = pg.evaluate; perr = []
        pg.on("pageerror", lambda e: perr.append(str(e)[:200]))
        await pg.goto(B + "/"); await pg.wait_for_function("typeof S!=='undefined'&&typeof renderView==='function'", timeout=30000); await pg.wait_for_timeout(800)
        await E("()=>{go('image')}"); await pg.wait_for_timeout(400)
        await E("""()=>{const f=n=>()=>{throw new Error('boom289 at step '+n)};setTimeout(f(42),0);setTimeout(f(43),5);
          Promise.reject(new Error('lost promise 289'));
          Promise.reject(Object.assign(new Error('Not allowed'),{status:403}));
          Promise.reject(new TypeError('Failed to fetch'));}""")
        await pg.wait_for_timeout(1500)
        st, body = http("/v1/admin/client-errors"); d = json.loads(body); items = d.get("items", [])
        boom = [x for x in items if "boom289" in x["m"]]; lost = [x for x in items if "lost promise 289" in x["m"]]
        chk("an error thrown in the page is reported, grouped by kind (two numbers → one row, ×2)", len(boom) == 1 and boom[0]["n"] == 2 and boom[0]["kind"] == "error", items)
        chk("it says where (file:line) and on which page", boom and ":" in (boom[0].get("w") or "") and "image" in (boom[0].get("views") or {}), boom)
        chk("the browser family is kept, not the address", boom and any("Chrome" in k or "other" in k for k in boom[0]["browsers"]) and "10.9.9.9" not in body, boom and boom[0]["browsers"])
        chk("an unhandled promise is reported once", len(lost) == 1 and lost[0]["kind"] == "rejection", items)
        chk("server answers and network failures are not reported", not any(x["m"] in ("Not allowed", "Failed to fetch") for x in items), [x["m"] for x in items])
        chk("counts for the last hour / 24 h", d.get("last1h", 0) >= 3 and d.get("last24h", 0) >= 3, d)
        # ---- Admin → Security
        await E("()=>{S.lang='en';document.documentElement.dir='ltr';S.user=S.user||{name:'Owner',method:'email',contact:'owner@nooi.ai'};S.admTab='security200';persist();go('admin')}"); await pg.wait_for_selector(".ce289 .ce289r", timeout=15000)
        r = await E("()=>({rows:document.querySelectorAll('.ce289 .ce289r').length,title:document.querySelector('.ce289 h2').textContent,first:document.querySelector('.ce289 .ce289r summary b').textContent,over:document.documentElement.scrollWidth-innerWidth})")
        chk("Admin → Security lists the rows, newest first", r["rows"] >= 2 and "Errors on visitors" in r["title"] and "289" in r["first"] and r["over"] <= 1, r)
        await pg.click(".ce289 .ce289r summary"); await pg.wait_for_timeout(200)
        chk("a row opens with its pages, browsers and stack", await E("()=>!!document.querySelector('.ce289r[open] pre')&&/Pages/.test(document.querySelector('.ce289r[open]').textContent)"))
        await pg.click("[data-act=ce289-clear]"); await pg.wait_for_selector(".ce289 .ok289", timeout=8000)
        chk("Clear empties the list", json.loads(http("/v1/admin/client-errors")[1])["items"] == [])
        # ---- Arabic, phone
        await pg.set_viewport_size({"width": 390, "height": 844}); await E("()=>{S.lang='ar';document.documentElement.dir='rtl';renderView()}"); await pg.wait_for_timeout(500)
        r = await E("()=>({t:document.querySelector('.ce289 h2').textContent,over:document.documentElement.scrollWidth-innerWidth})")
        chk("Arabic on a phone: the panel's title, nothing wider than the screen", "أخطاء على شاشات الزوّار" in r["t"] and r["over"] <= 1, r)
        chk("no page errors other than the ones thrown on purpose", all("289" in e or "Not allowed" in e or "Failed to fetch" in e for e in perr), perr)
        await b.close()
    # the reporter is also in the studio's page
    st, html = http("/studio/"); chk("/studio/ carries the same reporter", st == 200 and "/v1/client-errors" in html)
    # the gate the Deploy workflow runs
    r = subprocess.run(["node", ROOT + "/scripts/check.mjs", "--no-boot"], capture_output=True, text=True, timeout=180)
    chk("scripts/check.mjs passes", r.returncode == 0, r.stdout[-600:])

try: asyncio.run(main())
except Exception as e: fails.append("crashed: " + repr(e)[:400])
finally: srv.terminate()
print(json.dumps({"fails": fails}, ensure_ascii=False, indent=1))
sys.exit(1 if fails else 0)
