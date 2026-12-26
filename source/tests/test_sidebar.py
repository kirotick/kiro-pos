# Left list (owner 26 Dec 2026): button at the top; with a mouse it opens on hover over the page (no page jump),
# folds when the pointer leaves or a page is chosen; the button keeps it open (page makes room) or folds it;
# touch screens and billing screens open it with the button, a tap outside or Esc closes it.
# Run: python3 tests/test_sidebar.py /abs/path/app/index.html
import sys
from playwright.sync_api import sync_playwright
import os as _o; sys.path.insert(0, _o.path.dirname(_o.path.abspath(__file__))); from kiro_setup import link_as_owner, setup_shop
F = 'file://' + sys.argv[1]; K = 'window.__kiro'; ok = bad = 0
def check(n, c, x=''):
    global ok, bad
    if c: ok += 1; print('PASS', n)
    else: bad += 1; print('FAIL', n, x)
def J(pg, c): return pg.evaluate(c)
def sw(pg): return J(pg, "Math.round(document.getElementById('erp-side').getBoundingClientRect().width)")
def px(pg): return J(pg, "Math.round(document.querySelector('.kd-page').getBoundingClientRect().left)")
def labels(pg): return J(pg, "[...document.querySelectorAll('#erp-side .erp-nl')].filter(e=>e.getBoundingClientRect().width>5).length")
def hscroll(pg): return J(pg, "document.documentElement.scrollWidth > window.innerWidth + 1")
with sync_playwright() as p:
    br = p.chromium.launch()
    # ---------- computer with a mouse ----------
    pg = br.new_page(viewport={'width': 1440, 'height': 900}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    link_as_owner(pg); pg.goto(F); pg.wait_for_timeout(700); setup_shop(pg, 'Srujan Cafe')
    J(pg, f"{K}.go('menu')"); pg.wait_for_timeout(400)
    t = '[mouse]'
    tog = pg.locator('#erp-side .erp-tog')
    check(t + ' the button is at the top of the list', tog.count() == 1 and J(pg, "document.querySelector('#erp-side').firstElementChild.classList.contains('erp-top')"))
    check(t + ' starts folded: icons only, about 68 px', sw(pg) <= 72 and labels(pg) == 0, (sw(pg), labels(pg)))
    check(t + ' folded button shows the menu (three lines) icon', J(pg, "document.querySelector('.erp-tog path').getAttribute('d')").startswith('M4 6h16'))
    check(t + ' folded icons have tooltips', J(pg, "[...document.querySelectorAll('#erp-side .erp-nav')].every(b=>b.dataset.tip)"))
    left0 = px(pg)
    box = pg.locator('#erp-side').bounding_box()
    pg.mouse.move(box['x'] + 30, box['y'] + 200); pg.wait_for_timeout(450)
    check(t + ' pointer over the list opens it with names', sw(pg) >= 220 and labels(pg) >= 8, (sw(pg), labels(pg)))
    check(t + ' opening on hover does not move the page', px(pg) == left0, (left0, px(pg)))
    check(t + ' no sideways scroll while open', not hscroll(pg))
    pg.mouse.move(900, 500); pg.wait_for_timeout(450)
    check(t + ' pointer leaves: it folds', sw(pg) <= 72, sw(pg))
    pg.mouse.move(box['x'] + 30, box['y'] + 200); pg.wait_for_timeout(80); pg.mouse.move(900, 500); pg.wait_for_timeout(400)
    check(t + ' quickly passing over does not open it (no flicker)', sw(pg) <= 72, sw(pg))
    pg.mouse.move(box['x'] + 30, box['y'] + 200); pg.wait_for_timeout(450)
    pg.locator('#erp-side [data-act=nav][data-arg=bills]').click(); pg.wait_for_timeout(450)
    check(t + ' choosing a page goes there', J(pg, f"{K}.UI.screen") == 'bills')
    check(t + ' choosing a page folds the list, though the pointer is still on it', sw(pg) <= 72, sw(pg))
    pg.mouse.move(900, 500); pg.wait_for_timeout(300); pg.mouse.move(box['x'] + 30, box['y'] + 250); pg.wait_for_timeout(450)
    check(t + ' pointer comes back: it opens again', sw(pg) >= 220, sw(pg))
    pg.locator('#erp-side .erp-tog').click(); pg.wait_for_timeout(600)
    check(t + ' the top button keeps it open (pinned)', sw(pg) >= 220 and J(pg, "localStorage.getItem('kiro-side')") == 'open')
    check(t + ' pinned: the page makes room (moves right)', px(pg) > left0 + 100, (left0, px(pg)))
    check(t + ' pinned button shows the fold icon', J(pg, "document.querySelector('.erp-tog').getAttribute('aria-expanded')") == 'true')
    pg.mouse.move(900, 500); pg.wait_for_timeout(450)
    check(t + ' pinned: stays open when the pointer leaves', sw(pg) >= 220)
    pg.locator('#erp-side [data-act=nav][data-arg=reports]').click(); pg.wait_for_timeout(400)
    check(t + ' pinned: stays open after choosing a page', sw(pg) >= 220 and J(pg, f"{K}.UI.screen") == 'reports')
    J(pg, f"{K}.go('home')"); pg.wait_for_timeout(300); J(pg, f"{K}.go('menu')"); pg.wait_for_timeout(300)
    check(t + ' pinned is kept on this device across screens', sw(pg) >= 220 and J(pg, "localStorage.getItem('kiro-side')") == 'open', sw(pg))
    pg.locator('#erp-side .erp-tog').click(); pg.wait_for_timeout(600)
    check(t + ' the top button folds it again', sw(pg) <= 72 and J(pg, "localStorage.getItem('kiro-side')") is None, sw(pg))
    check(t + ' after folding with the pointer on it, it stays folded until the pointer leaves', sw(pg) <= 72)
    pg.mouse.move(900, 500); pg.wait_for_timeout(300)
    # billing screen: always folded; the button opens it over the page
    J(pg, f"{K}.ACT.newBill()"); pg.wait_for_timeout(400)
    check(t + ' New bill: folded so dishes get the room', sw(pg) <= 72)
    pg.locator('#erp-side .erp-tog').click(); pg.wait_for_timeout(400)
    check(t + ' New bill: the button opens it over the page', sw(pg) >= 220 and pg.locator('#erp-scrim').count() == 1)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(400)
    check(t + ' Esc closes it', sw(pg) <= 72 and pg.locator('#erp-scrim').count() == 0, sw(pg))
    check(t + ' the button can be reached with the keyboard', J(pg, "document.querySelector('.erp-tog').tabIndex") >= 0)
    check(t + ' all menu pages still there', J(pg, "[...document.querySelectorAll('#erp-side [data-act=nav] .erp-nl')].map(e=>e.textContent).join(',')") == 'Tables,Reservations,Orders,Kitchen,Bills,Reports,Accounts,Settings')
    check(t + ' no script errors', not errs, errs[:2])
    pg.close()
    # ---------- iPad (touch) ----------
    ipad = dict(p.devices['iPad Pro 11']); ipad.pop('default_browser_type', None)
    for name, vp in [('iPad sideways', {'width': 1194, 'height': 834}), ('iPad upright', {'width': 834, 'height': 1194})]:
        c = br.new_context(**dict(ipad, viewport=vp)); pg = c.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        link_as_owner(pg); pg.goto(F); pg.wait_for_timeout(700); setup_shop(pg, 'Srujan Cafe')
        J(pg, f"{K}.go('menu')"); pg.wait_for_timeout(400)
        t = f'[{name}]'; left0 = px(pg)
        check(t + ' starts folded', sw(pg) <= 72)
        pg.locator('#erp-side .erp-tog').tap(); pg.wait_for_timeout(400)
        check(t + ' tap the button: opens over the page with names', sw(pg) >= 220 and labels(pg) >= 8 and px(pg) == left0, (sw(pg), labels(pg)))
        pg.locator('#erp-scrim').tap(position={'x': vp['width'] - 40, 'y': vp['height'] - 40}); pg.wait_for_timeout(400)
        check(t + ' tap outside: it closes', sw(pg) <= 72 and pg.locator('#erp-scrim').count() == 0, sw(pg))
        pg.locator('#erp-side .erp-tog').tap(); pg.wait_for_timeout(400)
        pg.locator('#erp-side [data-act=nav][data-arg=kitchen]').tap(); pg.wait_for_timeout(400)
        check(t + ' tap a page: goes there and closes', J(pg, f"{K}.UI.screen") == 'kitchen' and sw(pg) <= 72 and pg.locator('#erp-scrim').count() == 0, (J(pg, f"{K}.UI.screen"), sw(pg)))
        pg.locator('#erp-side .erp-tog').tap(); pg.wait_for_timeout(400); pg.locator('#erp-side .erp-tog').tap(); pg.wait_for_timeout(400)
        check(t + ' tap the button again: closes', sw(pg) <= 72)
        check(t + ' no sideways scroll', not hscroll(pg))
        check(t + ' no script errors', not errs, errs[:2])
        c.close()
    # ---------- phone: no left list (bottom bar stays) ----------
    iph = dict(p.devices['iPhone 13']); iph.pop('default_browser_type', None)
    c = br.new_context(**iph); pg = c.new_page(); link_as_owner(pg); pg.goto(F); pg.wait_for_timeout(700); setup_shop(pg, 'Srujan Cafe')
    check('[iPhone] phone keeps its bottom bar, no left list', pg.locator('#erp-side').count() == 0 and pg.locator('nav.pnav:visible').count() == 1)
    c.close(); br.close()
print(f'{ok} passed, {bad} failed')
