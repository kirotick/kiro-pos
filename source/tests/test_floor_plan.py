# Tables floor plan on computers and tablets (owner 26 Dec 2026). Run: python3 tests/test_floor_plan.py /abs/path/app/index.html
import sys
from playwright.sync_api import sync_playwright
import os as _o; sys.path.insert(0, _o.path.dirname(_o.path.abspath(__file__))); from kiro_setup import link_as_owner, setup_shop
F = 'file://' + sys.argv[1]; K = 'window.__kiro'; ok = bad = 0
def check(n, c, x=''):
    global ok, bad
    if c: ok += 1; print('PASS', n)
    else: bad += 1; print('FAIL', n, x)
def J(pg, c): return pg.evaluate(c)
def run_table(pg, tid):
    J(pg, f"{K}.go('tables')"); pg.wait_for_timeout(200)
    pg.click(f'[data-act=tableTap][data-arg={tid}]'); pg.wait_for_timeout(300)
    J(pg, "document.querySelector('[data-act=addItem]').click()"); pg.wait_for_timeout(150)
    J(pg, f"{K}.ACT.kotSave()"); pg.wait_for_timeout(300)
with sync_playwright() as p:
    br = p.chromium.launch()
    for vp, tag, touch in [({'width': 1440, 'height': 900}, 'computer', False), ({'width': 1024, 'height': 768}, 'ipad', True), ({'width': 390, 'height': 844}, 'phone', True)]:
        pg = br.new_page(viewport=vp, is_mobile=tag == 'phone', has_touch=touch, timezone_id='Asia/Kolkata'); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.clock.install(time="2026-12-26T19:00:00+05:30")
        link_as_owner(pg); pg.goto(F); pg.wait_for_timeout(700); setup_shop(pg, 'Srujan Cafe')
        t = f'[{tag}]'
        J(pg, f"""(()=>{{const R={K};R.S.reservations.push({{id:'r1',at:'',by:'S',branchId:null,name:'Ravi',phone:'9876543210',date:'2026-12-26',time:'20:30',people:2,tableIds:['tb-h7'],notes:'',status:'booked'}});}})()""")
        run_table(pg, 'tb-h2')
        J(pg, f"{K}.go('tables')"); pg.wait_for_timeout(300)
        n = pg.locator('.ttile.fp').count()
        if tag == 'phone':
            check(t + ' phone keeps the simple tiles', n == 0, n)
            check(t + ' no errors', not errs, errs); pg.close(); continue
        check(t + ' tables drawn as a floor plan', n == J(pg, f"{K}.S.tables.filter(x=>x.areaId==='ar-hall').length") and n > 0, n)
        chairs = J(pg, "[...document.querySelectorAll('.ttile.fp')].map(b=>b.querySelectorAll('.fp-ch i').length)")
        seats = J(pg, f"{K}.S.tables.filter(x=>x.areaId==='ar-hall').map(x=>Math.min(12,x.seats))")
        check(t + ' one chair for each seat', chairs == seats, (chairs, seats))
        check(t + ' tables of 6 or more are long', J(pg, f"[...document.querySelectorAll('.ttile.fp')].every(b=>b.classList.contains('fp-wide')==({K}.S.tables.find(x=>x.id===b.dataset.arg).seats>=6))"))
        run = pg.locator('.ttile.fp.run[data-arg=tb-h2]')
        check(t + ' eating table shows amount', run.count() == 1 and '₹' in run.inner_text())
        bg = J(pg, "getComputedStyle(document.querySelector('.ttile.fp.run .fp-top')).backgroundColor")
        fbg = J(pg, "getComputedStyle(document.querySelector('.ttile.fp.free .fp-top')).backgroundColor")
        check(t + ' eating and free look different', bg != fbg, (bg, fbg))
        bk = pg.locator('.ttile.fp[data-arg=tb-h7] .fp-bk')
        check(t + ' booked table shows the time', bk.count() == 1 and '8:30' in bk.inner_text(), bk.count())
        check(t + ' booking is read out', 'booked at' in (pg.get_attribute('.ttile.fp[data-arg=tb-h7]', 'aria-label') or ''))
        tabs = J(pg, "(()=>{const e=document.querySelector('.fp-on .tp-tabs, .fp-on .seg.apill');if(!e)return null;const r=e.getBoundingClientRect();return [r.bottom, innerHeight]})()")
        check(t + ' floor tabs at the bottom', tabs and tabs[1] - tabs[0] < 60, tabs)
        btns = J(pg, "[...document.querySelectorAll('.ttile.fp')].map(b=>b.getBoundingClientRect()).map(r=>[r.width,r.height])")
        check(t + ' tables big enough to tap', all(w >= 120 and h >= 100 for w, h in btns), btns[:3])
        over = J(pg, "document.documentElement.scrollWidth - innerWidth")
        check(t + ' nothing spills sideways', over <= 0, over)
        pg.click('.ttile.fp[data-arg=tb-h3]'); pg.wait_for_timeout(300)
        check(t + ' tapping a free table opens it', J(pg, f"{K}.UI.screen") == 'order', J(pg, f"{K}.UI.screen"))
        J(pg, f"{K}.go('tables')"); pg.wait_for_timeout(250)
        J(pg, "document.querySelector('[data-act=joinStart]').click()"); pg.wait_for_timeout(200)
        check(t + ' join still works', pg.locator('.ttile.fp[data-act=joinToggle]').count() > 0)
        J(pg, "document.querySelector('[data-act=joinToggle]').click()"); pg.wait_for_timeout(200)
        check(t + ' picked table is marked', pg.locator('.ttile.fp.jsel').count() == 1)
        J(pg, f"{K}.UI.joinPick=null; {K}.go('tables')"); pg.wait_for_timeout(200)
        J(pg, "document.documentElement.setAttribute('data-kiro-theme','dark')"); pg.wait_for_timeout(100)
        check(t + ' dark mode keeps names readable', J(pg, "getComputedStyle(document.querySelector('.ttile.fp.free .tn')).color") != J(pg, "getComputedStyle(document.querySelector('.ttile.fp.free .fp-top')).backgroundColor"))
        check(t + ' no errors', not errs, errs)
        pg.close()
    br.close()
print(f'\n{ok} passed, {bad} failed'); sys.exit(1 if bad else 0)
