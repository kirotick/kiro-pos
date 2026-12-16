# Delivery apps and scan-and-pay follow the shop's country (owner 16 Dec 2026). Run: python3 tests/test_country_apps.py /path/dist/index.html
import sys
from playwright.sync_api import sync_playwright
F = 'file://' + (sys.argv[1] if len(sys.argv) > 1 else '/home/claude/kiro/dist/index.html')
K = 'window.__kiro'; ok = bad = 0
def check(n, c, x=''):
    global ok, bad
    if c: ok += 1; print('PASS', n)
    else: bad += 1; print('FAIL', n, x)
def J(pg, c): return pg.evaluate(c)
EXPECT = {'IN': ['Zomato', 'Swiggy'], 'AE': ['Talabat', 'Careem', 'Deliveroo', 'Noon Food'], 'GB': ['Deliveroo', 'Just Eat', 'Uber Eats'],
          'US': ['DoorDash', 'Uber Eats'], 'CA': ['Uber Eats', 'DoorDash'], 'AU': ['Uber Eats', 'DoorDash']}
with sync_playwright() as p:
    br = p.chromium.launch(); pg = br.new_page(viewport={'width': 390, 'height': 844}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(F); pg.wait_for_timeout(700)
    if pg.locator('[data-act=welcomeNew]').count(): pg.locator('[data-act=welcomeNew]').click()
    pg.fill('#setup-name', 'Shop'); pg.fill('#setup-owner', 'Ravi'); pg.fill('#setup-pin', '2580'); pg.fill('#setup-pin2', '2580'); pg.locator('#setup-name').press('Enter'); pg.wait_for_timeout(1500)
    J(pg, f"{K}.S.settings.plan={{code:'pro',since:new Date().toISOString()}};window.__opened=[];window.open=(u)=>{{window.__opened.push(u);return null}};0")
    for cc, names in EXPECT.items():
        J(pg, f"{K}.S.settings.country='{cc}';{K}.go('online')"); pg.wait_for_timeout(300)
        txt = pg.inner_text('body')
        check(f'[{cc}] Online orders lists ' + ', '.join(names), all(n in txt for n in names), txt[:300])
        other = [n for c2, ns in EXPECT.items() if c2 != cc for n in ns if n not in names]
        check(f'[{cc}] no other country’s apps', not any(n in txt for n in set(other)), [n for n in set(other) if n in txt])
        J(pg, f"{K}.go('orders')"); pg.wait_for_timeout(250)
        tabs = J(pg, "[...document.querySelectorAll('.ord-tabs button')].map(b=>b.textContent.replace(/\\d+$/,'').trim())")
        check(f'[{cc}] order tabs show {names[0]} and {names[1]}', names[0] in ' '.join(tabs) and names[1] in ' '.join(tabs), tabs)
    J(pg, f"{K}.S.settings.country='AE';{K}.go('upi')"); pg.wait_for_timeout(300)
    check('[AE] Payments has scan and tap payments for the UAE', 'Network International' in pg.inner_text('body') and 'UPI QR' not in pg.inner_text('body'))
    pg.locator('[data-act=kiroAsk][data-arg=pay]').click(); pg.wait_for_timeout(300)
    pg.locator('input[name=want][value=stripe]').check(); pg.locator('[data-submit=kiroAsk] button[type=submit]').click(); pg.wait_for_timeout(400)
    opened = J(pg, "window.__opened")
    check('request opens WhatsApp to KIRO with the choice', opened and 'wa.me/919948966018' in opened[-1] and 'Stripe' in opened[-1], opened)
    check('request is saved on the shop', J(pg, f"{K}.S.settings.requests.pay.ids") == ['stripe'])
    J(pg, f"{K}.S.settings.country='IN';{K}.go('online')"); pg.wait_for_timeout(300)
    pg.locator('[data-act=kiroAsk][data-arg=apps]').click(); pg.wait_for_timeout(300)
    check('[IN] asking for apps offers Zomato and Swiggy', pg.locator('input[name=want]').count() == 2)
    pg.locator('[data-submit=kiroAsk] button[type=submit]').click(); pg.wait_for_timeout(200)
    check('[IN] nothing ticked shows a plain error', 'Tick at least one' in pg.inner_text('#sheet-err'))
    check('no script errors', not errs, errs)
    br.close()
print(f'{ok} passed, {bad} failed')
