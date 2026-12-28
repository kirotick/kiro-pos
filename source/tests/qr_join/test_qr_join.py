# Scan KIRO QR sign-in (v3.2.0): headless Chromium, stand-in database (mock.js). Run: python3 source/tests/qr_join/test_qr_join.py
import os, http.server, threading, functools
HERE=os.path.dirname(os.path.abspath(__file__))
from playwright.sync_api import sync_playwright
srv=http.server.ThreadingHTTPServer(('127.0.0.1',5197),functools.partial(http.server.SimpleHTTPRequestHandler,directory=os.path.join(HERE,'..','..','..','app')))
srv.RequestHandlerClass.log_message=lambda *a:None
threading.Thread(target=srv.serve_forever,daemon=True).start()
MOCK=open(os.path.join(HERE,'mock.js')).read()
res=[]
def ok(n,c,i=''): res.append((n,bool(c),i))
GOOD='KIRO1:KR-IN-00007:AbCdEfGhIjKlMnOpQrStUvWxYz012345'
with sync_playwright() as p:
  b=p.chromium.launch()
  def page(url, w=390):
    ctx=b.new_context(viewport={'width':w,'height':844}); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.route('https://cdn.jsdelivr.net/**',lambda r:r.fulfill(status=200,content_type='text/javascript',body=MOCK))
    pg.add_init_script("try{localStorage.setItem('kiro-layout','phone')}catch(e){}")
    pg.goto(url); pg.wait_for_timeout(2500)
    return ctx,pg,errs
  # 1. welcome
  ctx,pg,errs=page('http://127.0.0.1:5197/')
  t=pg.locator('body').inner_text()
  # 27 Dec 2026: the first screen is Sign in only. A KIRO QR still works when opened from the phone's camera.
  ok('welcome is Log into KIRO, without Scan KIRO QR', 'Log into KIRO' in t and pg.locator('[data-act="welcomeNew"]').count()==0, t[:300])
  ok('welcome has no "Create a new business"', 'Create a new business' not in t)
  pg.evaluate('window.__kiro.ACT.welcomeNew()'); pg.wait_for_timeout(500)
  t=pg.locator('body').inner_text()
  ok('without a QR, the button opens the scan screen, not setup', 'Scan KIRO QR' in t and pg.locator('#setup-name').count()==0, t[:200])
  ok('scan screen tells phones to use the Camera app', 'Camera' in t)
  pg.screenshot(path='/tmp/qrjoin-scan.png')
  pg.fill('#jq-code','KIRO1:KR-IN-1'); pg.locator('form[data-submit=joinCode] button[type=submit]').click(); pg.wait_for_timeout(300)
  ok('a broken typed code is refused on screen', 'not complete' in pg.locator('body').inner_text())
  pg.fill('#jq-code','KIRO1:KR-IN-00007:ZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZ'); pg.locator('form[data-submit=joinCode] button[type=submit]').click(); pg.wait_for_timeout(800)
  ok('a wrong or used QR shows a plain message', 'expired or was already used' in pg.locator('body').inner_text(), pg.locator('body').inner_text()[:300])
  ok('no page errors (welcome, scan)', not errs, errs); ctx.close()
  # 2. owner opens the link from the phone camera
  ctx,pg,errs=page('http://127.0.0.1:5197/#join='+GOOD)
  pg.wait_for_timeout(800)
  calls=pg.evaluate('window.__calls')
  ok('the link signs in anonymously, then claims with the exact code', ['anon'] in calls and ['claim_device_invite',{'p_qr':GOOD}] in calls, calls)
  ok('the secret is wiped from the address bar', '#join' not in pg.url and 'AbCd' not in pg.url, pg.url)
  ok('owner lands on setup with the shop name from KIRO', pg.locator('#setup-name').count()==1 and pg.locator('#setup-name').input_value()=='Dosa Point', pg.locator('#setup-name').input_value() if pg.locator('#setup-name').count() else 'no setup')
  ok('owner name filled from KIRO', pg.locator('#setup-owner').input_value()=='Meena')
  ok('type filled from KIRO (Café)', pg.locator('#setup-type').input_value()=='Café', pg.locator('#setup-type').input_value())
  ok('link saved on the device with the shop number', (pg.evaluate("JSON.parse(localStorage.getItem('kiro-link')||'{}').shopNo"))=='KR-IN-00007')
  ok('no page errors (owner join)', not errs, errs)
  pg.screenshot(path='/tmp/qrjoin-setup.png'); ctx.close()
  # 3. kitchen tablet
  ctx,pg,errs=page('http://127.0.0.1:5197/#join=KIRO1:KR-IN-00007:KitchenKitchenKitchenKitchen1234'); pg.wait_for_timeout(800)
  t=pg.locator('body').inner_text()
  ok('kitchen tablet: linked screen with shop and role', 'is linked' in t and 'KR-IN-00007' in t and 'Kitchen' in t, t[:300])
  ok('kitchen tablet: honest note about sync', 'when KIRO switches on sync' in t)
  ok('kitchen tablet: no setup offered', pg.locator('#setup-name').count()==0)
  ok('no page errors (kitchen)', not errs, errs)
  pg.screenshot(path='/tmp/qrjoin-kitchen.png'); ctx.close()
  b.close()
srv.shutdown()
for n,c,i in res: print(('PASS ' if c else 'FAIL ')+n+('' if c else f'  ({i})'))
print(sum(c for _,c,_ in res),'passed,',sum(not c for _,c,_ in res),'failed')

import sys
sys.exit(1 if any(not c for _,c,_ in res) else 0)
