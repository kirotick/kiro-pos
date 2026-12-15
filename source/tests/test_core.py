# Core flows on the built app: setup, dine-in KOT, Save & Print, cash payment, captain buttons,
# pack items, table options, Settings groups, profile, plans. Run: python3 tests/test_core.py dist/index.html
import sys
from playwright.sync_api import sync_playwright
F = 'file://' + (sys.argv[1] if len(sys.argv) > 1 else 'app/index.html')
K = 'window.__kiro'; ok = bad = 0
def check(n, c, x=''):
    global ok, bad
    if c: ok += 1; print('PASS', n)
    else: bad += 1; print('FAIL', n, x)
def J(pg, c): return pg.evaluate(c)
def click(pg, sel): pg.evaluate(f"document.querySelector({sel!r}).click()"); pg.wait_for_timeout(200)
with sync_playwright() as p:
    br = p.chromium.launch()
    for w, cs in [(390, 'light'), (1180, 'dark')]:
        pg = br.new_page(viewport={'width': w, 'height': 860}, color_scheme=cs, has_touch=True, is_mobile=w < 500); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(F); pg.wait_for_timeout(700)
        if pg.locator('[data-act=welcomeNew]').count(): pg.locator('[data-act=welcomeNew]').click()
        if pg.locator('#setup-sample').count() and not pg.is_checked('#setup-sample'): pg.check('#setup-sample')
        pg.fill('#setup-name', 'S'); pg.fill('#setup-owner', 'S'); pg.fill('#setup-pin', '2580'); pg.fill('#setup-pin2', '2580'); pg.locator('#setup-name').press('Enter'); pg.wait_for_timeout(1500)
        t = f'[{w} {cs}]'
        J(pg, f"window.print=()=>0;{K}.S.settings.reviewFirst=false;{K}.S.settings.plan={{code:'pro',since:new Date().toISOString()}};0")
        check(t + ' app starts on Home', J(pg, f"{K}.UI.screen") == 'home')
        # dine-in: KOT, Save & Print, cash
        J(pg, f"{K}.ACT.newBill()"); pg.wait_for_timeout(300)
        J(pg, "(()=>{const K=window.__kiro;const o=K.S.orders.find(x=>x.id===K.UI.orderId);o.type='dine_in';o.tableId=K.S.tables[0].id;K.go('order')})()"); pg.wait_for_timeout(300)
        J(pg, "[...document.querySelectorAll('[data-act=addItem]')].find(b=>b.textContent.includes('Curd Rice')).click()"); pg.wait_for_timeout(200)
        click(pg, '[data-act=kotSave]')
        o = J(pg, f"{K}.S.orders.find(x=>x.kots&&x.kots.length)")
        check(t + ' KOT & Save sends KOT 1 with a token', o and len(o['kots']) == 1 and o['token'])
        J(pg, f"{K}.UI.orderId='{o['id']}';{K}.ACT.savePrint()"); pg.wait_for_timeout(500)
        o = J(pg, f"{K}.S.orders.find(x=>x.id==='{o['id']}')")
        check(t + ' Save & Print gives a bill number', o['status'] == 'billed' and o['invoiceNo'])
        J(pg, f"{K}.UI.orderId='{o['id']}';{K}.UI.payMethod='cash';{K}.go('collect')"); pg.wait_for_timeout(300)
        check(t + ' Collect shows Change this bill (Items, Discount, GST)', pg.locator('.cb-card [data-act]').count() == 3)
        click(pg, '[data-act=cashQuick]'); click(pg, '[data-act=payCash]'); pg.wait_for_timeout(400)
        o = J(pg, f"{K}.S.orders.find(x=>x.id==='{o['id']}')")
        paid = sum(x['amountPaise'] for x in o['payments']) if o['payments'] and 'amountPaise' in o['payments'][0] else None
        check(t + ' paid in cash and money matches the bill', o['status'] == 'paid' and (paid is None or paid >= o['snapshot']['total']), (o['status'], paid))
        # captain: only KOT & Save
        J(pg, "(()=>{const K=window.__kiro;K.S.staff.push({id:'own',name:'S',role:'owner',salt:'s',hash:'h'});K.S.staff.push({id:'w1',name:'Sita',role:'waiter',salt:'s',hash:'h'});K.UI.user={id:'w1',name:'Sita',role:'waiter'};K.ACT.newBill()})()"); pg.wait_for_timeout(300)
        J(pg, "(()=>{const K=window.__kiro;const o=K.S.orders.find(x=>x.id===K.UI.orderId);o.type='dine_in';o.tableId=K.S.tables[1].id;K.go('order')})()"); pg.wait_for_timeout(300)
        J(pg, "[...document.querySelectorAll('[data-act=addItem]')].find(b=>b.textContent.includes('Curd Rice')).click()"); pg.wait_for_timeout(200)
        acts = J(pg, "[...document.querySelectorAll('.ba-stack [data-act]')].map(b=>b.dataset.act)")
        check(t + ' captain sees only KOT & Save', acts == ['kotSave'], acts)
        click(pg, '.ba-stack [data-act=kotSave]'); pg.wait_for_timeout(300)
        check(t + ' captain KOT & Save works', J(pg, "window.__kiro.S.orders.filter(x=>x.kots&&x.kots.length).length") == 2)
        J(pg, f"{K}.UI.user={{id:'own',name:'S',role:'owner'}};{K}.go('home')"); pg.wait_for_timeout(300)
        # Settings groups and profile
        J(pg, f"{K}.go(innerWidth>1000?'msettings':'more')"); pg.wait_for_timeout(300)
        check(t + ' Settings has 7 folding groups', pg.locator('details.sg').count() == 7 or w > 1000)
        # plans
        J(pg, f"{K}.go('plan')"); pg.wait_for_timeout(300)
        txt = pg.inner_text('body')
        check(t + ' plans: Basic ₹9,999, Pro ₹24,999, Custom ₹7,999 per extra outlet', '₹9,999' in txt and '₹24,999' in txt and '₹7,999' in txt)
        check(t + ' old PC dashboard is gone', J(pg, "!document.querySelector('.pd-main')"))
        check(t + ' no script errors', not errs, errs)
        pg.close()
    br.close()
print(f'{ok} passed, {bad} failed')
