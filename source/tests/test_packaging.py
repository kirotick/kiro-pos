# Packaging charge (audit batch 2, 25 Dec 2026). Run: python3 source/tests/test_packaging.py $PWD/app/index.html
import sys, os
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kiro_setup import link_as_owner, setup_shop
F = 'file://' + (sys.argv[1] if len(sys.argv) > 1 else 'app/index.html')
K = 'window.__kiro'; ok = bad = 0
def check(n, c, x=''):
    global ok, bad
    if c: ok += 1; print('PASS', n)
    else: bad += 1; print('FAIL', n, str(x)[:300])
def J(pg, c): return pg.evaluate(c)
def submit(pg, wait=500): pg.evaluate("document.querySelector('.sheet form').requestSubmit()"); pg.wait_for_timeout(wait)
with sync_playwright() as p:
    br = p.chromium.launch()
    for w in (390, 1180):
        t = f'[{w}]'
        pg = br.new_page(viewport={'width': w, 'height': 860}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.add_init_script("window.print = function () {};")
        link_as_owner(pg); pg.goto(F); pg.wait_for_timeout(1500); setup_shop(pg)
        J(pg, f"{K}.UI.moreGroup='shop';{K}.go('moreGroup')"); pg.wait_for_timeout(300)
        check(t + ' More → Shop has "Packaging charge: Off"', 'Packaging charge' in pg.inner_text('body'))
        J(pg, f"{K}.ACT.pkgSetup()"); pg.wait_for_timeout(300)
        pg.locator('label:has(#pkg-on)').click(); pg.fill('#pkg-amt', '0'); submit(pg)
        check(t + ' zero charge refused', 'rupees' in pg.inner_text('.sheet'))
        pg.fill('#pkg-amt', '10'); pg.select_option('#pkg-rate', 'gst18'); submit(pg)
        check(t + ' saved: ₹10 at GST 18% on takeaway and delivery', J(pg, f"JSON.stringify({K}.S.settings.packaging)") == '{"on":true,"pricePaise":1000,"taxRateId":"gst18","types":["takeaway","delivery"]}', J(pg, f"JSON.stringify({K}.S.settings.packaging)"))
        check(t + ' change is in the audit log', J(pg, f"{K}.S.audit.some(a=>a.action==='Packaging charge changed')"))
        def order(kind):
            J(pg, f"{K}.ACT.newBill()"); pg.wait_for_timeout(300)
            J(pg, f"(()=>{{const K=window.__kiro;const o=K.S.orders.find(x=>x.id===K.UI.orderId);o.type='{kind}';if('{kind}'==='dine_in'){{o.tableId=K.S.tables[0].id}};K.go('order')}})()"); pg.wait_for_timeout(300)
            J(pg, "[...document.querySelectorAll('[data-act=addItem]')][0].click()"); pg.wait_for_timeout(300)
            return J(pg, f"{K}.UI.orderId")
        oid = order('takeaway'); O = f"{K}.S.orders.find(x=>x.id==='{oid}')"
        food = J(pg, f"{K}.billOf({O}).total")
        J(pg, f"{K}.openSheet('bill')"); pg.wait_for_timeout(300)
        check(t + ' bill tells the cashier packaging will be added', 'Packaging charge' in pg.inner_text('.sheet') and 'added when the bill is printed' in pg.inner_text('.sheet'))
        J(pg, f"{K}.closeSheet&&{K}.closeSheet()"); J(pg, f"{K}.UI.orderId='{oid}';{K}.ACT.savePrint()"); pg.wait_for_timeout(600)
        pl = J(pg, f"{O}.lines.find(l=>l.charge==='packaging')")
        check(t + ' printed bill has a "Packaging charge" line, ₹10 at 18%', pl and pl['unitPricePaise'] == 1000 and pl['taxRateId'] == 'gst18' and sum(c['bp'] for c in pl['taxComponents']) == 1800, pl)
        b = J(pg, f"{K}.billOf({O})")
        rows = {(r['code'], r['bp']) for r in b['taxRows']}
        check(t + ' GST shown per rate: food 5% and packaging 18% separately', ('CGST', 900) in rows and ('CGST', 250) in rows, b['taxRows'])
        g18 = {r['code']: r['paise'] for r in b['taxRows'] if r['bp'] == 900}
        pg_line = [x for x in b['lines'] if x['id'] == pl['id']][0]
        check(t + ' packaging GST is exactly ₹0.90 CGST + ₹0.90 SGST on ₹10', g18 == {'CGST': 90, 'SGST': 90} and pg_line['gross'] == 1000 and pg_line['tax'] == 180, (g18, pg_line))
        check(t + ' packaging never goes to the kitchen', J(pg, f"{O}.kots.every(k=>k.items.every(i=>i.name!=='Packaging charge'))") and not pl.get('kotNo'))
        check(t + ' bill number given (packaging is on the GST invoice)', bool(J(pg, f"{O}.invoiceNo")))
        J(pg, f"{K}.UI.orderId='{oid}';{K}.ACT.savePrint()"); pg.wait_for_timeout(500)
        check(t + ' printing again does not add it twice', J(pg, f"{O}.lines.filter(l=>l.charge==='packaging').length") == 1)
        did = order('dine_in'); D = f"{K}.S.orders.find(x=>x.id==='{did}')"
        J(pg, f"{K}.UI.orderId='{did}';{K}.ACT.savePrint()"); pg.wait_for_timeout(500)
        check(t + ' dine-in: no packaging', J(pg, f"{D}.lines.every(l=>!l.charge)"))
        pid = order('takeaway'); P = f"{K}.S.orders.find(x=>x.id==='{pid}')"
        J(pg, f"{P}.platform='zomato'")
        check(t + ' Zomato/Swiggy orders: no packaging (the app charges it)', not J(pg, f"window.__kiroPkgEligible({P})"))
        check(t + ' no page errors', not errs, errs)
        pg.close()
    br.close()
print(ok, 'passed,', bad, 'failed'); sys.exit(1 if bad else 0)
