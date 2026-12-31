# Computer Home "All screens" as picture cards (owner 31 Dec 2026, from two reference designs): four cards, white text
# on a dark picture, every page reachable, the number chips match the day, the main button opens the first page.
# Run: python3 tests/test_home_cards.py app/index.html
import sys
from playwright.sync_api import sync_playwright
import sys as _s, os as _o; _s.path.insert(0, _o.path.dirname(_o.path.abspath(__file__))); from kiro_setup import link_as_owner, setup_shop
F = 'file://' + (sys.argv[1] if len(sys.argv) > 1 else '/home/claude/kiro-pos/app/index.html')
K = 'window.__kiro'; ok = bad = 0
def check(n, c, x=''):
    global ok, bad
    if c: ok += 1; print('PASS', n)
    else: bad += 1; print('FAIL', n, x)
def J(pg, c): return pg.evaluate(c)
with sync_playwright() as p:
    br = p.chromium.launch()
    for cs in ['light', 'dark']:
        pg = br.new_page(viewport={'width': 1440, 'height': 900}, color_scheme=cs); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        link_as_owner(pg); pg.goto(F); pg.wait_for_timeout(700); setup_shop(pg, 'Kiro Cafe')
        J(pg, f"{K}.go('home')"); pg.wait_for_timeout(400); t = f'[{cs}]'
        names = J(pg, "[...document.querySelectorAll('.erp-hero .erp-ht')].map(e=>e.textContent)")
        check(t + ' four picture cards: Selling, Stock, Accounting, People', names == ['Selling', 'Stock', 'Accounting', 'People'], names)
        check(t + ' the old plain list cards are gone from Home', pg.locator('.erp-heroes .erp-lc').count() == 0)
        white = J(pg, "[...document.querySelectorAll('.erp-hero .erp-ht, .erp-hero .erp-hpill, .erp-hero .erp-hchip')].every(e=>getComputedStyle(e).color==='rgb(255, 255, 255)')")
        check(t + ' titles, chips and page buttons are white on the picture', white)
        icon = J(pg, "getComputedStyle(document.querySelector('.erp-hero .erp-hic svg')).stroke")
        check(t + ' the big icon is white', icon == 'rgb(255, 255, 255)', icon)
        go = J(pg, "getComputedStyle(document.querySelector('.erp-hero .erp-hgo')).color")
        check(t + ' the main button has dark text on white', go == 'rgb(30, 26, 22)', go)
        args = J(pg, "[...document.querySelectorAll('.erp-hero [data-arg]')].map(b=>b.dataset.arg)")
        need = ['newBill', 'tables', 'resv', 'bills', 'online', 'menu', 'stock', 'stockCount', 'reports', 'expenses', 'closeday', 'accounts', 'staff', 'attendance', 'roster', 'payroll']
        check(t + ' every page is on a card', all(a in args for a in need), [a for a in need if a not in args])
        small = J(pg, "[...document.querySelectorAll('.erp-hero button')].filter(b=>b.getBoundingClientRect().height<40).length")
        check(t + ' every button is at least 40 px tall', small == 0, small)
        spill = J(pg, "[...document.querySelectorAll('.erp-hero .erp-hbody *')].filter(e=>{const r=e.getBoundingClientRect(),c=e.closest('.erp-hero').getBoundingClientRect();return r.width>0&&(r.right>c.right+1||r.left<c.left-1)}).length")
        check(t + ' no text or button spills out of a card (the glow is clipped on purpose)', spill == 0, spill)
        chip = J(pg, "document.querySelector('.erp-hero-sell .erp-hchip').textContent")
        check(t + ' Selling chip shows today’s sales', chip.endswith(' today') and '₹' in chip, chip)
        J(pg, "document.querySelector('.erp-hero-stock [data-arg=stockCount]').click()"); pg.wait_for_timeout(300)
        check(t + ' a page chip opens its page (Count stock)', J(pg, f"{K}.UI.screen") == 'stockCount', J(pg, f"{K}.UI.screen"))
        J(pg, f"{K}.go('home')"); pg.wait_for_timeout(300)
        J(pg, "document.querySelector('.erp-hero-team .erp-hgo').click()"); pg.wait_for_timeout(300)
        check(t + ' the white button opens the first page (Staff)', J(pg, f"{K}.UI.screen") == 'staff', J(pg, f"{K}.UI.screen"))
        J(pg, f"{K}.go('home')"); pg.wait_for_timeout(300)
        check(t + ' no page errors', not errs, errs)
        pg.close()
    br.close()
print(f'\n{ok} passed, {bad} failed'); sys.exit(1 if bad else 0)
