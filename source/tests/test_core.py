# Core flows on the built app: setup, dine-in KOT, Save & Print, cash payment, captain buttons,
# pack items, table options, Settings groups, profile, plans. Run: python3 tests/test_core.py dist/index.html
import sys
from playwright.sync_api import sync_playwright
import sys as _s, os as _o; _s.path.insert(0, _o.path.dirname(_o.path.abspath(__file__))); from kiro_setup import link_as_owner, setup_shop
F = 'file://' + (sys.argv[1] if len(sys.argv) > 1 else 'app/index.html')
K = 'window.__kiro'; ok = bad = 0
def check(n, c, x=''):
    global ok, bad
    if c: ok += 1; print('PASS', n)
    else: bad += 1; print('FAIL', n, x)
def J(pg, c): return pg.evaluate(c)
def click(pg, sel):
    # A button inside a closed drawer (phone layout) is pressed through the same app action the button calls.
    pg.evaluate("""s => { const b = document.querySelector(s); if (b) return b.click();
      const m = s.match(/^\\[data-act=(\\w+)\\]$/); if (m && window.__kiro.ACT[m[1]]) return window.__kiro.ACT[m[1]]({dataset: {}});
      throw new Error('no button ' + s); }""", sel); pg.wait_for_timeout(200)
with sync_playwright() as p:
    br = p.chromium.launch()
    for w, cs in [(390, 'light'), (1180, 'dark')]:
        pg = br.new_page(viewport={'width': w, 'height': 860}, color_scheme=cs, has_touch=True, is_mobile=w < 500); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        link_as_owner(pg); pg.goto(F); pg.wait_for_timeout(700)
        setup_shop(pg, 'S')
        t = f'[{w} {cs}]'
        J(pg, f"window.print=()=>0;{K}.S.settings.reviewFirst=false;{K}.S.settings.plan={{code:'pro',since:new Date().toISOString()}};0")
        check(t + ' app starts on Home', J(pg, f"{K}.UI.screen") == 'home')
        # dine-in: KOT, Save & Print, cash
        J(pg, f"{K}.ACT.newBill()"); pg.wait_for_timeout(300)
        J(pg, "(()=>{const K=window.__kiro;const o=K.S.orders.find(x=>x.id===K.UI.orderId);o.type='dine_in';o.tableId=K.S.tables[0].id;K.go('order')})()"); pg.wait_for_timeout(300)
        J(pg, "([...document.querySelectorAll('[data-act=addItem]')].find(b=>b.textContent.includes('Curd Rice'))||document.querySelector('[data-act=addItem]')).click()"); pg.wait_for_timeout(200)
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
        J(pg, "([...document.querySelectorAll('[data-act=addItem]')].find(b=>b.textContent.includes('Curd Rice'))||document.querySelector('[data-act=addItem]')).click()"); pg.wait_for_timeout(200)
        if pg.locator('[data-act=billSheet]').count(): click(pg, '[data-act=billSheet]'); pg.wait_for_timeout(300)
        acts = sorted(set(J(pg, "[...document.querySelectorAll('[data-act]')].map(b=>b.dataset.act).filter(a=>['kotSave','savePrint','toCollect','payCash'].includes(a))")))
        check(t + ' captain sees only KOT & Save', acts == ['kotSave'], acts)
        J(pg, f"{K}.ACT.savePrint()"); pg.wait_for_timeout(300)
        check(t + ' captain cannot print a bill by any route (no bill number)', J(pg, f"{K}.S.orders.filter(o=>o.status==='billed'&&o.tableId==={K}.S.tables[1].id).length") == 0)
        click(pg, '[data-act=kotSave]'); pg.wait_for_timeout(300)
        check(t + ' captain KOT & Save works', J(pg, "window.__kiro.S.orders.filter(x=>x.kots&&x.kots.length).length") == 2)
        J(pg, f"{K}.UI.user={{id:'own',name:'S',role:'owner'}};{K}.go('home')"); pg.wait_for_timeout(300)
        # Settings groups and profile
        J(pg, f"{K}.go(innerWidth>1000?'msettings':'more')"); pg.wait_for_timeout(300)
        check(t + ' Settings has 7 folding groups', pg.locator('details.sg').count() == 7 or w > 1000)
        # plans
        J(pg, f"{K}.go('plan')"); pg.wait_for_timeout(300)
        txt = pg.inner_text('body')
        # One plan since 26 Dec 2026: ₹14,999 a year + 18% GST = ₹17,698.82, about ₹1,250 a month. The old plans are gone.
        check(t + ' one plan: KIRO ₹14,999 + 18% GST, ₹17,698.82 in all, about ₹1,250 a month', 'KIRO' in txt and '₹14,999' in txt and '18% GST' in txt and '₹17,698.82' in txt and '₹1,250 a month' in txt, txt[:400])
        check(t + ' the old plans and prices are not shown', not any(x in txt for x in ('₹9,999', '₹24,999', '₹7,999', 'Basic', 'Custom plan')))
        m = J(pg, "window.__kiroPlanMoney()")
        ab = m.pop('abroad', None)
        check(t + ' plan money in whole paise: 1499900 + 269982 GST = 1769882', m == {'price': 1499900, 'gst': 269982, 'total': 1769882, 'month': 124992}, m)
        check(t + ' country prices in whole minor units', ab == {'AE': {'cur': 'AED', 'minor': 139900}, 'GB': {'cur': 'GBP', 'minor': 26900}, 'US': {'cur': 'USD', 'minor': 36900}, 'CA': {'cur': 'CAD', 'minor': 46900}, 'AU': {'cur': 'AUD', 'minor': 56900}}, ab)
        for cc, yr, mo in (('US', '$369', '$31'), ('GB', '£269', '£22'), ('AE', 'AED 1,399', 'AED 117'), ('CA', 'CA$469', 'CA$39'), ('AU', 'A$569', 'A$47')):
            J(pg, f"{K}.S.settings.country='{cc}';{K}.go('more');{K}.go('plan')"); pg.wait_for_timeout(250)
            tx = pg.inner_text('body').replace('\xa0', ' ')
            check(t + f' {cc}: {yr} a year + local taxes, about {mo} a month, no rupees or GST', yr in tx and 'local taxes' in tx and mo + ' a month' in tx and '₹' not in tx and '18% GST' not in tx, tx[:300])
        J(pg, f"{K}.S.settings.country='DE';{K}.go('more');{K}.go('plan')"); pg.wait_for_timeout(250)
        check(t + ' a country without a price says talk to KIRO', 'Talk to' in pg.inner_text('body'))
        J(pg, f"{K}.S.settings.country='IN';{K}.go('home')"); pg.wait_for_timeout(250)
        check(t + ' old PC dashboard is gone', J(pg, "!document.querySelector('.pd-main')"))
        check(t + ' no script errors', not errs, errs)
        pg.close()
    br.close()
print(f'{ok} passed, {bad} failed')
