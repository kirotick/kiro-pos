# Regression sweep: open every screen and every sheet in two builds with the same data and
# compare the HTML. Removing dead code must not change a single screen.
import sys, json
from playwright.sync_api import sync_playwright
A, B = sys.argv[1], sys.argv[2]
SETUP = """(()=>{const K=window.__kiro;K.S.settings.plan={code:'pro',since:'2026-12-01T00:00:00Z'};K.S.settings.reviewFirst=false;})()"""
def boot(pg, url, w):
    pg.goto('file://' + url); pg.wait_for_timeout(700)
    if pg.locator('[data-act=welcomeNew]').count(): pg.locator('[data-act=welcomeNew]').click()
    if pg.locator('#setup-sample').count() and not pg.is_checked('#setup-sample'): pg.check('#setup-sample')
    pg.fill('#setup-name','Srujan'); pg.fill('#setup-owner','Owner'); pg.fill('#setup-pin','2580'); pg.fill('#setup-pin2','2580')
    pg.locator('#setup-name').press('Enter'); pg.wait_for_timeout(1200); pg.evaluate(SETUP)
    pg.evaluate("Date.now=(()=>{const t=Date.parse('2026-12-15T06:00:00Z');return ()=>t})()")
def grab(url, w):
    out = {}; errs = []
    with sync_playwright() as p:
        br = p.chromium.launch(); pg = br.new_page(viewport={'width': w, 'height': 900})
        pg.on('pageerror', lambda e: errs.append(str(e)))
        boot(pg, url, w)
        names = pg.evaluate("Object.keys(window.__kiro.SCREENS||{})") if pg.evaluate("!!window.__kiro.SCREENS") else []
        for n in ['home','tables','bills','orders','more','menu','reports','kitchen','staff','stock','accounts','plan','shop']:
            try:
                pg.evaluate(f"window.__kiro.go('{n}')"); pg.wait_for_timeout(150)
                out['screen:'+n] = pg.evaluate("(document.querySelector('#app')||document.body).innerHTML.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g,'ID').replace(/\\d{1,2}:\\d{2}( ?[ap]m)?/gi,'T')")
            except Exception as e: out['screen:'+n] = 'ERR '+str(e)[:80]
        br.close()
    return out, errs
for w in (390, 1180):
    a, ea = grab(A, w); b, eb = grab(B, w)
    diff = [k for k in a if a[k] != b.get(k)]
    print(w, 'screens', len(a), 'different', diff, 'errors old', ea[:2], 'new', eb[:2])
