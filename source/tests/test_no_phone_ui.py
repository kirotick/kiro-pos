# Computers and tablets never show the phone layout (owner 26 Dec 2026: "in laptop, desktop and iPad view the mobile
# view must never come"). Checks a laptop, a big desktop, and an iPad held both ways: computer layout (left list, top
# bar), no phone bottom bar, buttons sized to their words, Add a person not stuck to the bottom, number boxes side by side.
# Run: python3 tests/test_no_phone_ui.py /abs/path/app/index.html
import sys
from playwright.sync_api import sync_playwright
import os as _o; sys.path.insert(0, _o.path.dirname(_o.path.abspath(__file__))); from kiro_setup import link_as_owner, setup_shop
F = 'file://' + sys.argv[1]; K = 'window.__kiro'; ok = bad = 0
def check(n, c, x=''):
    global ok, bad
    if c: ok += 1; print('PASS', n)
    else: bad += 1; print('FAIL', n, x)
def J(pg, c): return pg.evaluate(c)
SCREENS = ['home', 'tables', 'orders', 'kitchen', 'bills', 'reports', 'accounts', 'msettings', 'menu', 'stock', 'expenses', 'credit',
           'staff', 'attendance', 'payroll', 'closeday', 'printers', 'taxes', 'plan', 'devices', 'shop', 'upi', 'channels', 'branches', 'activity']
with sync_playwright() as p:
    br = p.chromium.launch()
    ipad = dict(p.devices['iPad Pro 11']); ipad.pop('default_browser_type', None)
    for name, ctx in [('laptop 1366', {'viewport': {'width': 1366, 'height': 768}}), ('desktop 1920', {'viewport': {'width': 1920, 'height': 1080}}),
                      ('iPad sideways', dict(ipad, viewport={'width': 1194, 'height': 834})), ('iPad upright', dict(ipad, viewport={'width': 834, 'height': 1194}))]:
        c = br.new_context(**ctx); pg = c.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        link_as_owner(pg); pg.goto(F); pg.wait_for_timeout(700); setup_shop(pg, 'Srujan Cafe')
        t = f'[{name}]'
        check(t + ' computer layout chosen for this device', J(pg, "window.__kiroLayout.family()") == 'desk', J(pg, "window.__kiroLayout.family()"))
        check(t + ' page not shrunk (no zoom)', J(pg, "document.documentElement.style.zoom") in ('', '1'), J(pg, "document.documentElement.style.zoom"))
        phone = []
        for s in SCREENS:
            J(pg, f"{K}.UI.sheet=null;{K}.go('{s}')"); pg.wait_for_timeout(200)
            if pg.locator('.kd-shell .erp-side').count() != 1 or pg.locator('nav.pnav:visible').count() > 0: phone.append(s)
        check(t + f' all {len(SCREENS)} screens use the left list and no phone bottom bar', not phone, phone)
        J(pg, f"{K}.ACT.newBill()"); pg.wait_for_timeout(300)
        check(t + ' New bill: computer layout, no phone bottom bar', pg.locator('.kd-shell').count() == 1 and pg.locator('nav.pnav:visible').count() == 0)
        J(pg, f"{K}.go('expenses')"); pg.wait_for_timeout(250)
        bw = J(pg, "(()=>{const b=[...document.querySelectorAll('.kd-page button')].find(x=>x.textContent.includes('Add an expense'));return b?Math.round(b.getBoundingClientRect().width):-1})()")
        pw = J(pg, "Math.round(document.querySelector('.kd-page').getBoundingClientRect().width)")
        check(t + f' Add an expense is sized to its words ({bw} of {pw} px)', 0 < bw < pw * 0.5, (bw, pw))
        J(pg, f"{K}.go('staff')"); pg.wait_for_timeout(250)
        check(t + ' Staff: Add a person is not stuck to the bottom of the screen', J(pg, "getComputedStyle(document.querySelector('.sf-addbar')).position") != 'fixed')
        J(pg, f"{K}.go('credit')"); pg.wait_for_timeout(250)
        tops = J(pg, "[...document.querySelectorAll('.kd-page .stat-row > *')].map(e=>Math.round(e.getBoundingClientRect().top))")
        check(t + ' Credit book: number boxes side by side', len(tops) >= 2 and len(set(tops)) == 1, tops)
        if 'iPad' in name:
            check(t + ' touch: left list rows at least 44 px tall', J(pg, "Math.min(...[...document.querySelectorAll('.erp-side .erp-nav')].map(e=>e.getBoundingClientRect().height).filter(h=>h>0))") >= 44)
        if name == 'iPad upright':
            check(t + ' upright: the left list folds to icons', pg.locator('.erp-side.mini, .erp-frame.erp-mini').count() >= 1)
        check(t + ' no script errors', not errs, errs[:2])
        c.close()
    # A phone still gets the phone layout
    iph = dict(p.devices['iPhone 13']); iph.pop('default_browser_type', None)
    c = br.new_context(**iph); pg = c.new_page(); link_as_owner(pg); pg.goto(F); pg.wait_for_timeout(700); setup_shop(pg, 'Srujan Cafe')
    check('[iPhone] phone keeps the phone layout', J(pg, "window.__kiroLayout.family()") == 'phone' and pg.locator('.kd-shell').count() == 0)
    c.close(); br.close()
print(f'{ok} passed, {bad} failed')
