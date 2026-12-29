#!/usr/bin/env python3
"""v350: the whole-site audit — every page (and every Admin tab) on the real server, English on a computer and Arabic
on a phone. On each page every control is tapped (no cap) and every option inside a sheet it opens is tapped too; after
each page: script errors (with the control that caused them), the page wider than the screen, things off the screen,
broken pictures, "undefined / NaN / [object Object]" shown, buttons with no name, text in the other language.
Jobs and payments are stood in; nothing is deleted. Port 8850. AUDIT_VIEWS="a b" limits the pages, AUDIT_DEV=en|ar one device, AUDIT_PART=i/n one slice of the pages.
Prints a JSON report; exits 1 when anything is found."""
import os, sys, json, subprocess, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8850; B = f"http://localhost:{PORT}"
D = tempfile.mkdtemp(prefix="nooi-v350-"); os.makedirs(D + "/data"); os.makedirs(D + "/media")
os.symlink(ROOT + "/public", D + "/public"); os.symlink(ROOT + "/node_modules", D + "/node_modules")
env = dict(os.environ, PORT=str(PORT), SECRET_KEY="v" * 40, FIREBASE_PROJECT_ID="", AGENTS_AUTO_LEARN="false", MIRROR_MEDIA="false", NV_AUTOCHECK="false", FREE_PERIOD="false")
srv = subprocess.Popen(["node", ROOT + "/server.js"], cwd=D, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

# the page-side auditor: taps every control of a page and every option of the sheets they open, then looks at the page
JS = r"""
async ({v, tab, skip, deep, lang}) => {
  const W = ms => new Promise(r => setTimeout(r, ms));
  if (typeof forge392 === 'function') forge392 = () => {};   // (leaves for the motion studio: v392 has its own test)
  const R = window.__aud = window.__aud || {errs: []};
  const clean = () => { document.getElementById('modalRoot').innerHTML = ''; document.querySelectorAll('#pop336,#pop345,#tnp279,.at87,#xpf200,#st204').forEach(e => e.remove()); };
  const home = () => { clean(); if (S.lang !== lang) setUILang(lang); if (tab) S.adminTab = tab; if (S.view !== v) { S.view = v; } try { renderAll() } catch (e) { R.errs.push([v + ':render', String(e).slice(0, 200)]) } };
  const SEL = '[data-act],[data-set],[data-toggle],[data-go],[data-arr],[data-tab],[data-pick],[role=tab],button';
  const vis = el => { if (!el.isConnected) return false; const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false; const s = getComputedStyle(el); return s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.02 };
  const risky = el => { const a = (el.dataset.act || '') + ' ' + (el.getAttribute('aria-label') || '') + ' ' + (el.title || '') + ' ' + (el.textContent || '').slice(0, 40);
    return el.matches('.langpick,.thtoggle,[data-act=theme-toggle],[data-act=lang-pick],[data-act=ui-lang],[data-act^=setlang]') || skip.some(k => (el.dataset.act || '') === k) || /delete|remove|sign out|log ?out|حذف|احذف|تسجيل الخروج|clear|امسح|pay|buy|checkout|ادفع|اشتر|download|تنزيل|print|طباعة|export|تصدير|record|سجّل|camera|الكاميرا|microphone|share|مشاركة|copy|نسخ|full ?screen/i.test(a) || el.closest('a[href^="http"],a[download]') || el.matches('input[type=file],label:has(input[type=file])') };
  const key = el => (el.dataset.act || el.dataset.set || el.dataset.go || el.dataset.toggle || el.dataset.tab || el.getAttribute('aria-label') || el.textContent.trim().slice(0, 24) || el.tagName) + (el.dataset.v ? '=' + el.dataset.v : '');
  let clicks = 0; const seen = new Set();
  const tap = async (el, where) => { window.__cur = where; try { el.click() } catch (e) { R.errs.push([where, String(e).slice(0, 200)]) } clicks++; await W(25); if (S.lang !== lang) { setUILang(lang); await W(30) } if (S.theme && R.theme0 && S.theme !== R.theme0) { S.theme = R.theme0; try { applyTheme() } catch (e) {} } };
  R.theme0 = R.theme0 || S.theme; home(); await W(250);
  const firstLook = look();
  const N = document.querySelectorAll('#main ' + SEL.split(',').join(',#main ')).length;
  for (let i = 0; i < 400; i++) {
    if (S.view !== v || (tab && S.adminTab !== tab)) home();
    const els = [...document.querySelectorAll('#main ' + SEL.split(',').join(',#main '))].filter(vis);
    const el = els[i]; if (!el) break;
    if (el.disabled || risky(el)) continue;
    const k = key(el); const where = v + (tab ? '/' + tab : '') + ':' + k;
    await tap(el, where);
    const m = document.getElementById('modalRoot');
    if (deep && m && m.children.length && !seen.has(k)) {
      seen.add(k);
      // a sheet opened — tap every option inside it once
      for (let j = 0; j < 60; j++) {
        if (!m.children.length) { await tap(el.isConnected ? el : document.body, where); if (!m.children.length) break; }
        const ins = [...m.querySelectorAll(SEL)].filter(vis); const e2 = ins[j]; if (!e2) break;
        if (e2.disabled || risky(e2) || /close-sheet|sheet-x|^x$/.test(e2.dataset.act || '')) continue;
        await tap(e2, where + ' › ' + key(e2));
      }
    }
    clean();
  }
  home(); await W(300);
  return {n: N, clicks, before: firstLook, after: look()};

  function look() {
    const vw = innerWidth, out = {};
    const se = document.scrollingElement, main = document.getElementById('main');
    out.wide = Math.max(se.scrollWidth - vw, main ? main.scrollWidth - main.clientWidth : 0);
    const scroller = el => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p); if (/auto|scroll|hidden|clip/.test(s.overflowX)) return true; if (s.position === 'fixed') return false } return false };
    out.off = [...document.querySelectorAll('#main *')].filter(e => { if (!vis(e) || e.closest('svg') || !e.textContent.trim() && !e.matches('img,button,input,select,textarea')) return false; const r = e.getBoundingClientRect(); return (r.right > vw + 2 || r.left < -2) && !scroller(e) }).slice(0, 4).map(e => (e.className && String(e.className).slice(0, 40) || e.tagName) + ' ' + e.textContent.trim().slice(0, 30));
    out.img = [...document.querySelectorAll('#main img')].filter(i => i.complete && i.getAttribute('src') && i.naturalWidth === 0 && vis(i) && !/^\/v1\/(poster|small)\//.test(i.getAttribute('src')))   /* (the site's own films aren't on this empty server) */.map(i => i.getAttribute('src').slice(0, 80)).slice(0, 4);
    const LN = new Set([...(typeof UI_LANGS!=='undefined'?UI_LANGS:[]), ...(typeof LANGS!=='undefined'?LANGS:[])].flatMap(x => x && typeof x === 'object' ? Object.values(x) : [x]).filter(x => typeof x === 'string').concat(['العربية','عربي']));
    const tw = document.createTreeWalker(main, NodeFilter.SHOW_TEXT); const bad = [], wrong = []; const ar = document.documentElement.lang === 'ar' || S.lang === 'ar';
    for (let n; n = tw.nextNode();) { const t = n.nodeValue.trim(); if (!t || !n.parentElement || !vis(n.parentElement) || n.parentElement.closest('script,style,code,pre,textarea,[translate=no],.mono,kbd,.cast-name')) continue;
      if (/\bundefined\b|\bNaN\b|\[object Object\]|^null$|\bnull\b(?! *\))/.test(t)) bad.push(t.slice(0, 60));
      if (ar) { const words = t.match(/[A-Za-z]{3,}/g) || []; if (words.length >= 3 && !/[؀-ۿ]/.test(t) && !/^[A-Z0-9 .,:·\-+×/()%]+$/.test(t)) wrong.push(t.slice(0, 60)); }
      else if (/[؀-ۿ]{2,}/.test(t) && !LN.has(t) && !n.parentElement.closest('[lang=ar],[dir=rtl],select,option')) wrong.push(t.slice(0, 60)); }
    out.bad = [...new Set(bad)].slice(0, 5); out.wrong = [...new Set(wrong)].slice(0, 8);
    out.noname = [...document.querySelectorAll('#main button,#main [role=button],#main [data-act]')].filter(e => vis(e) && !(e.matches('input,select,textarea') && (e.closest('label') || e.labels && e.labels.length || e.placeholder)) && !e.textContent.trim() && !e.getAttribute('aria-label') && !e.title && !e.querySelector('img[alt]:not([alt=""]),[aria-label],title')).slice(0, 6).map(e => (e.dataset.act || e.className || e.tagName).toString().slice(0, 40));
    out.h1 = (document.querySelector('#main h1') || {}).textContent || '';
    return out;
  }
}
"""
SKIP = ["signout", "adm-rm", "adm-suspend", "adm-send", "buy", "reset", "del-char", "post-del", "ed-del", "slot-clear", "auth-oauth", "to-auth", "view-landing", "close-sheet", "forge392"]   # (forge392 leaves for the motion studio: its own test is v392)

def main():
    rep = {}; fails = 0
    try:
        for _ in range(80):
            try: urllib.request.urlopen(B + "/v1/health", timeout=1); break
            except Exception: time.sleep(0.25)
        only = (os.environ.get("AUDIT_VIEWS") or "").split()
        devs = [d for d in [(1440, "en"), (390, "ar")] if os.environ.get("AUDIT_DEV") in (None, "", d[1])]
        with sync_playwright() as p:
            b = p.chromium.launch()
            for w, lang in devs:
                ctx = b.new_context(viewport={"width": w, "height": 900 if w > 800 else 844}, has_touch=w < 800, accept_downloads=False)
                pg = ctx.new_page()
                def jobs(route):
                    r = route.request
                    if r.method == "POST" and r.url.split("?")[0].endswith("/v1/jobs"):
                        return route.fulfill(status=200, content_type="application/json", body=json.dumps({"id": "j%d" % int(time.time() * 1000), "status": "rendering", "progress": .2}))
                    return route.continue_()
                pg.route("**/v1/jobs**", jobs)
                pg.route("**/v1/{me/delete,billing/checkout,gifts/redeem,payments/**}", lambda r: r.fulfill(status=403, content_type="application/json", body="{}"))
                pg.route(lambda u: not u.startswith(B) and not u.startswith("data:") and not u.startswith("blob:"), lambda r: r.abort())
                pg.on("pageerror", lambda e: pg.evaluate("e=>{(window.__aud=window.__aud||{errs:[]}).errs.push([window.__cur||'?',e])}", str(e)[:220]))
                pg.on("console", lambda m: m.type == "error" and not any(x in m.text for x in ("Failed to load resource", "net::", "ERR_", "favicon", "404", "403", "401")) and pg.evaluate("e=>{(window.__aud=window.__aud||{errs:[]}).errs.push([window.__cur||'?','console: '+e])}", m.text[:220]))
                pg.on("dialog", lambda d: d.dismiss())
                pg.on("popup", lambda pp: pp.close())
                pg.goto(B + "/"); pg.wait_for_function("typeof API!=='undefined'&&API.mode==='server'", timeout=30000)
                pg.evaluate("l=>{S.langAsked=true;S.user={name:'Audit',method:'google',email:'a@b.c'};AU.showAuth=false;setUILang(l);S.credits=50000;persist()}", lang)
                pg.wait_for_timeout(800)
                # every link a tap might follow stays on this page
                pg.evaluate("document.addEventListener('click',e=>{const a=e.target.closest('a[href]');if(a&&!/^#/.test(a.getAttribute('href')))e.preventDefault()},true);window.open=()=>null;go=(o=>function(v,...a){return v==='editroom'?undefined:o(v,...a)})(go)/* (Edit Room is another page: tests/v380.py) */;HTMLMediaElement.prototype.play=function(){return Promise.resolve()};")
                views = pg.evaluate("Object.keys(VIEWS)")
                tabs = pg.evaluate("(typeof ATABS!=='undefined'?ATABS:[]).map(t=>Array.isArray(t)?t[0]:(t.id||t.k||t)).filter(x=>typeof x==='string')")
                todo = []
                for v in views:
                    if only and v not in only: continue
                    if v == "admin": todo += [(v, t) for t in tabs]
                    else: todo.append((v, None))
                part = os.environ.get("AUDIT_PART")   # "i/n": only that slice of the pages (the nightly suite runs 3 slices × 2 devices)
                if part:
                    i, n = [int(x) for x in part.split("/")]; todo = todo[(i - 1) * len(todo) // n: i * len(todo) // n]
                for v, t in todo:
                    name = f"{lang}:{v}" + (f"/{t}" if t else "")
                    try:
                        r = pg.evaluate(JS, {"v": v, "tab": t, "skip": SKIP, "deep": True, "lang": lang})
                    except Exception as e:
                        r = {"crash": str(e)[:300]}
                        try: pg.goto(B + "/"); pg.wait_for_function("typeof API!=='undefined'&&API.mode==='server'", timeout=30000); pg.evaluate("document.addEventListener('click',e=>{const a=e.target.closest('a[href]');if(a&&!/^#/.test(a.getAttribute('href')))e.preventDefault()},true);window.open=()=>null;go=(o=>function(v,...a){return v==='editroom'?undefined:o(v,...a)})(go)/* (Edit Room is another page: tests/v380.py) */")
                        except Exception: pass
                    errs = pg.evaluate("()=>{const a=(window.__aud||{errs:[]}).errs.splice(0);return a}")
                    if errs: r["errs"] = errs[:8]
                    found = {}
                    if r.get("crash"): found["crash"] = r["crash"]
                    if errs: found["errs"] = errs[:8]
                    for when in ("before", "after"):
                        L = r.get(when) or {}
                        for k in ("off", "img", "bad", "wrong", "noname"):
                            if L.get(k): found.setdefault(k, list(dict.fromkeys(found.get(k, []) + L[k])))
                        if (L.get("wide") or 0) > 1: found["wide"] = max(found.get("wide", 0), L["wide"])
                    rep[name] = {"controls": r.get("n"), "clicks": r.get("clicks"), "h1": (r.get("before") or {}).get("h1", "")[:40], **found}
                    if set(found) - {"wrong"}: fails += 1   # text in the other language is a list to review (engine and people names stay in Latin letters), not a failure
                    print(("  ✗ " if set(found) - {"wrong"} else "  · " if found else "  ✓ ") + name + "  " + (json.dumps(found, ensure_ascii=False)[:600] if found else f"({r.get('clicks')} taps)"), flush=True)
                ctx.close()
            b.close()
    finally:
        srv.terminate()
    print(json.dumps({"pages": len(rep), "with_findings": fails}, ensure_ascii=False))
    json.dump(rep, open("/tmp/v350_audit.json", "w"), ensure_ascii=False, indent=1)
    sys.exit(1 if fails else 0)
main()
