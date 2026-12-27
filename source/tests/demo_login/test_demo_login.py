# "Try a demo" (26 Dec 2026). Headless Chromium, stand-in Supabase (mock.js).
# Run: python3 source/tests/demo_login/test_demo_login.py
import os, http.server, threading, functools, json
HERE = os.path.dirname(os.path.abspath(__file__))
from playwright.sync_api import sync_playwright
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 5195), functools.partial(http.server.SimpleHTTPRequestHandler, directory=os.path.join(HERE, '..', '..', '..', 'app')))
srv.RequestHandlerClass.log_message = lambda *a: None
threading.Thread(target=srv.serve_forever, daemon=True).start()
MOCK = open(os.path.join(HERE, 'mock.js')).read()
res = []
def ok(n, c, i=''): res.append((n, bool(c), i))
with sync_playwright() as p:
    b = p.chromium.launch()
    def page(q='', w=390):
        ctx = b.new_context(viewport={'width': w, 'height': 844}); pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.route('https://cdn.jsdelivr.net/**', lambda r: r.fulfill(status=200, content_type='text/javascript', body=MOCK))
        pg.goto('http://127.0.0.1:5195/' + q); pg.wait_for_timeout(2500)
        return ctx, pg, errs
    calls = lambda pg: pg.evaluate('window.__calls || []')
    ctx, pg, errs = page()
    # 27 Dec 2026: demos sign in from the one Sign in box; this older demo screen is still in the app for links.
    ok('Welcome has one Sign in box (no separate "Try a demo")', pg.locator('[data-act=demoOpen]').count() == 0 and pg.locator('form[data-submit=siLogin]').count() == 1)
    pg.evaluate('window.__kiro.ACT.demoOpen()'); pg.wait_for_timeout(300)
    ok('demo screen asks for the demo username and password', pg.locator('#demo-user').count() == 1 and pg.locator('#demo-pass').count() == 1)
    pg.fill('#demo-user', 'ravi'); pg.fill('#demo-pass', 'x'); pg.locator('form[data-submit=demoLogin] button[type=submit]').click(); pg.wait_for_timeout(300)
    ok('MUST REFUSE: a username that is not a demo username (nothing sent)', 'demo1234' in pg.inner_text('#demo-err') and not [c for c in calls(pg) if c[0] == 'signin'])
    pg.fill('#demo-user', 'Demo 4821'); pg.fill('#demo-pass', 'wrong-pass'); pg.locator('form[data-submit=demoLogin] button[type=submit]').click(); pg.wait_for_timeout(600)
    ok('wrong password: plain words, still on the demo screen', 'wrong' in pg.inner_text('#demo-err') and pg.evaluate('window.__kiro.UI.screen') == 'demoLogin')
    ok('the username stays typed after a mistake', pg.input_value('#demo-user') == 'Demo 4821')
    pg.fill('#demo-pass', 'k7qx-m2pa-9rtd'); pg.locator('form[data-submit=demoLogin] button[type=submit]').click(); pg.wait_for_timeout(3000)
    si = [c for c in calls(pg) if c[0] == 'signin'][-1]
    ok('signs in as demo4821@demo.kirobill.com, password in capitals', si[1] == {'email': 'demo4821@demo.kirobill.com', 'password': 'K7QX-M2PA-9RTD'}, si)
    names = [c[0] for c in calls(pg)]
    ok('asks the server it is a live demo before opening the shop', names.index('my_login_status') < names.index('my_shop'))
    link = json.loads(pg.evaluate("localStorage.getItem('kiro-link')") or '{}')
    ok('the device is linked to the demo shop as owner', link.get('companyId') == 'd1' and link.get('shopNo') == 'KR-IN-00042' and link.get('role') == 'owner', link)
    ok('setup opens with the demo shop name filled in', pg.evaluate('window.__kiro.UI.screen') == 'setup' and pg.input_value('#setup-name') == 'Meena Tiffins')
    pg.wait_for_timeout(1200)
    ok('it says it is a demo, until when', 'demo until' in pg.inner_text('body'))
    ok('no page errors', not errs, errs); ctx.close()
    ctx, pg, errs = page('?ended')
    pg.evaluate('window.__kiro.ACT.demoOpen()'); pg.wait_for_timeout(200)
    pg.fill('#demo-user', 'demo4821'); pg.fill('#demo-pass', 'K7QX-M2PA-9RTD'); pg.locator('form[data-submit=demoLogin] button[type=submit]').click(); pg.wait_for_timeout(1200)
    ok('MUST REFUSE: an ended demo does not open, and signs out', 'ended' in pg.inner_text('#demo-err') and ['signout'] in calls(pg) and not pg.evaluate("localStorage.getItem('kiro-link')"))
    ctx.close()
    ctx, pg, errs = page('?notdemo')
    pg.evaluate('window.__kiro.ACT.demoOpen()'); pg.wait_for_timeout(200)
    pg.fill('#demo-user', 'demo4821'); pg.fill('#demo-pass', 'K7QX-M2PA-9RTD'); pg.locator('form[data-submit=demoLogin] button[type=submit]').click(); pg.wait_for_timeout(1200)
    ok('MUST REFUSE: a login that is not a demo does not open a shop here', 'not a demo' in pg.inner_text('#demo-err') and not pg.evaluate("localStorage.getItem('kiro-link')"))
    ctx.close()
    b.close()
srv.shutdown()
for n, c, i in res: print(('PASS ' if c else 'FAIL ') + n + ('' if c else f'  ({i})'))
print(sum(c for _, c, _ in res), 'passed,', sum(not c for _, c, _ in res), 'failed')
