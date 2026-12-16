# Computer dashboard Home (owner request 15 Dec 2026): shows on a wide screen with a mouse, matches the day's figures,
# and phones and iPads keep the classic Home. Run: python3 tests/test_desk_dash.py dist/index.html
import sys, re
from playwright.sync_api import sync_playwright
F = 'file://' + (sys.argv[1] if len(sys.argv) > 1 else '/home/claude/kiro/dist/index.html')
K = 'window.__kiro'; ok = bad = 0
def check(n, c, x=''):
    global ok, bad
    if c: ok += 1; print('PASS', n)
    else: bad += 1; print('FAIL', n, x)
def J(pg, c): return pg.evaluate(c)
def setup(pg):
    pg.goto(F); pg.wait_for_timeout(700)
    if pg.locator('[data-act=welcomeNew]').count(): pg.locator('[data-act=welcomeNew]').click()
    if pg.locator('#setup-sample').count() and not pg.is_checked('#setup-sample'): pg.check('#setup-sample')
    pg.fill('#setup-name', 'Kiro Cafe'); pg.fill('#setup-owner', 'Ravi Kumar'); pg.fill('#setup-pin', '2580'); pg.fill('#setup-pin2', '2580'); pg.locator('#setup-name').press('Enter'); pg.wait_for_timeout(1500)
    J(pg, f"window.print=()=>0;{K}.S.settings.reviewFirst=false;{K}.S.settings.plan={{code:'pro',since:new Date().toISOString()}};0")
def bill(pg, table_idx, dish, method, pay=True):
    J(pg, f"{K}.ACT.newBill()"); pg.wait_for_timeout(200)
    J(pg, f"(()=>{{const K=window.__kiro;const o=K.S.orders.find(x=>x.id===K.UI.orderId);o.type='dine_in';o.tableId=K.S.tables[{table_idx}].id;K.go('order')}})()"); pg.wait_for_timeout(200)
    J(pg, f"[...document.querySelectorAll('[data-act=addItem]')].find(b=>b.textContent.includes({dish!r})).click()"); pg.wait_for_timeout(120)
    J(pg, f"[...document.querySelectorAll('[data-act=addItem]')].find(b=>b.textContent.includes({dish!r})).click()"); pg.wait_for_timeout(120)
    if pay is None: J(pg, f"document.querySelector('[data-act=kotSave]').click()"); pg.wait_for_timeout(300); return
    J(pg, f"{K}.ACT.savePrint()"); pg.wait_for_timeout(400)
    if not pay: return
    oid = J(pg, f"{K}.UI.orderId")
    J(pg, f"{K}.UI.payMethod='{method}';{K}.go('collect')"); pg.wait_for_timeout(250)
    if method == 'cash': J(pg, "document.querySelector('[data-act=cashQuick]').click()"); pg.wait_for_timeout(150); J(pg, "document.querySelector('[data-act=payCash]').click()")
    else:
        J(pg, f"{K}.S.settings.pay.upiId='kirocafe@okaxis';{K}.UI.payMethod='upi';{K}.go('collect')"); pg.wait_for_timeout(250)
        J(pg, "(()=>{const i=document.querySelector('#upi-ref');i.value='123456789012';})()")
        J(pg, f"{K}.ACT.payUpi()")
    pg.wait_for_timeout(400)
with sync_playwright() as p:
    br = p.chromium.launch()
    for cs in ['light', 'dark']:
        pg = br.new_page(viewport={'width': 1440, 'height': 900}, color_scheme=cs); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        setup(pg); t = f'[1440 mouse {cs}]'
        bill(pg, 0, 'Curd Rice', 'cash'); bill(pg, 1, 'Curd Rice', 'upi'); bill(pg, 2, 'Curd Rice', 'upi')
        bill(pg, 3, 'Curd Rice', 'cash', pay=False); bill(pg, 4, 'Curd Rice', 'cash', pay=None)
        J(pg, f"{K}.go('home')"); pg.wait_for_timeout(400)
        check(t + ' Home is the dashboard (balance, 4 figures, chart, tables, bills)', pg.locator('.kd3 .kd-bal').count() == 1 and pg.locator('.kd3 .kd-stat').count() == 4 and pg.locator('.kd3 .kd-hours2').count() == 1 and pg.locator('.kd3 .kd-bills').count() == 1)
        sc = J(pg, f"{K}.S.settings.home && {K}.S.settings.home.shortcuts || null")
        side = J(pg, "[...document.querySelectorAll('.kd-rail .kd-navs .kd-nl')].map(e=>e.textContent)")
        check(t + ' side panel lists the shortcuts in the owner order', len(side) >= 6 and side[0] == 'Kitchen', side)
        st = J(pg, f"(()=>{{const K=window.__kiro;const tk=K.todayKey?K.todayKey():null;return K.dayStats?K.dayStats(tk):null}})()")
        sales_txt = pg.locator('.kd-bal').inner_text()
        paid = J(pg, f"{K}.S.orders.filter(o=>o.status==='paid').reduce((s,o)=>s+o.snapshot.total,0)")
        fmt = J(pg, f"{K}.E.formatINR({paid})")
        check(t + ' Today’s sales card equals the paid bills (' + fmt + ')', fmt.split('.')[0] in sales_txt.replace('\n', ''), (fmt, sales_txt))
        check(t + ' Bills paid tile (red) shows 3', pg.locator('.kd-stat.hot .kd-sv').inner_text().strip() == '3', pg.locator('.kd-stat.hot').inner_text())
        check(t + ' To collect counts the printed, unpaid bill', '1' in pg.locator('.kd-stat').nth(1).inner_text() and 'bill not paid' in pg.locator('.kd-stat').nth(1).inner_text(), pg.locator('.kd-stat').nth(1).inner_text())
        tb = J(pg, "({eat:document.querySelectorAll('.kd-tb.eat').length,bill:document.querySelectorAll('.kd-tb.bill').length})")
        check(t + ' table grid: 1 eating, 1 bill printed', tb == {'eat': 1, 'bill': 1}, tb)
        minis = pg.locator('.kd-mini').all_inner_texts()
        check(t + ' money-in cards: cash ₹336 and UPI ₹672', '₹336' in minis[0] and '₹672' in minis[1], minis)
        check(t + ' recent bills table lists the 4 bills', pg.locator('.kd-table tbody tr').count() == 4)
        check(t + ' chart: this hour has a paid part and a not-paid part', J(pg, "(()=>{const b=document.querySelector('.kd-sb.now');return !!b && parseFloat(b.querySelector('.kd-p').style.height)>0 && parseFloat(b.querySelector('.kd-u').style.height)>0})()"))
        pg.fill('#kd-q', 'T3'); pg.wait_for_timeout(300)
        check(t + ' search keeps typing and finds table T3', pg.locator('.kd-table tbody tr').count() == 1 and J(pg, "document.activeElement && document.activeElement.id") == 'kd-q')
        pg.fill('#kd-q', ''); pg.select_option('#kd-f', 'billed'); pg.wait_for_timeout(300)
        check(t + ' filter Not paid shows 1 bill', pg.locator('.kd-table tbody tr').count() == 1)
        pg.select_option('#kd-f', 'all'); pg.wait_for_timeout(200)
        pg.locator('.kd-rail [data-act=theme][data-arg=dark]').click(); pg.wait_for_timeout(300)
        check(t + ' rail switches to dark colours', J(pg, "document.documentElement.getAttribute('data-kiro-theme')") == 'dark')
        J(pg, f"{K}.S.settings.theme='';{K}.applyTheme&&{K}.applyTheme();document.documentElement.removeAttribute('data-kiro-theme');{K}.go('home')"); pg.wait_for_timeout(300)
        pg.locator('.kd-tb.eat').click(); pg.wait_for_timeout(300)
        check(t + ' tapping a table opens its order', J(pg, f"{K}.UI.screen") in ('order', 'tableActions', 'tables') or pg.locator('.sheet').count() > 0, J(pg, f"{K}.UI.screen"))
        J(pg, f"{K}.go('home')"); pg.wait_for_timeout(300)
        over = J(pg, "[...document.querySelectorAll('.kd *')].filter(e=>{const r=e.getBoundingClientRect();return r.right>innerWidth+1}).length")
        check(t + ' nothing spills off the side', over == 0, over)
        pg.screenshot(path=f'/tmp/dash-{cs}.png', full_page=True)
        check(t + ' no script errors', not errs, errs)
        pg.close()
    # Phones and iPads (touch) keep the classic Home
    for w, h, touch in [(390, 844, True), (1180, 820, True)]:
        pg = br.new_page(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=w < 500); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        setup(pg)
        check(f'[{w} touch] keeps the classic Home', pg.locator('.kd').count() == 0 and J(pg, f"{K}.UI.screen") == 'home')
        check(f'[{w} touch] no script errors', not errs, errs)
        pg.close()
    br.close()
print(f'{ok} passed, {bad} failed')
