# Audit batch 1 (25 Dec 2026): complimentary (NC) items with Manager PIN + reason + audit; course hold and fire;
# "KOTs not printed" list with reprint. Run: python3 source/tests/test_audit_batch1.py $PWD/app/index.html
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
def click(pg, sel, wait=300): pg.evaluate(f"document.querySelector({sel!r}).click()"); pg.wait_for_timeout(wait)
def pin(pg, code='2580'):
    pg.wait_for_timeout(200); pg.fill('#pin-in', code); pg.evaluate("document.querySelector('#pin-in').form.requestSubmit()"); pg.wait_for_timeout(600)
def reason(pg, text):
    pg.wait_for_timeout(200)
    inp = pg.locator('.sheet input, .sheet textarea').first; inp.fill(text)
    pg.evaluate("document.querySelector('.sheet form').requestSubmit()"); pg.wait_for_timeout(500)

with sync_playwright() as p:
    br = p.chromium.launch()
    for w in (390, 1180):
        t = f'[{w}]'
        pg = br.new_page(viewport={'width': w, 'height': 860}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.add_init_script("window.print = function () { window.__printed = (window.__printed || 0) + 1; if (window.__printFail) throw new Error('no printer'); };")
        link_as_owner(pg); pg.goto(F); pg.wait_for_timeout(1500); setup_shop(pg)
        J(pg, f"{K}.ACT.newBill()"); pg.wait_for_timeout(300)
        J(pg, "(()=>{const K=window.__kiro;const o=K.S.orders.find(x=>x.id===K.UI.orderId);o.type='takeaway';K.go('order')})()"); pg.wait_for_timeout(300)
        names = J(pg, "[...document.querySelectorAll('[data-act=addItem]')].slice(0,3).map(b=>b.textContent)")
        for i in range(3): J(pg, f"[...document.querySelectorAll('[data-act=addItem]')][{i}].click()"); pg.wait_for_timeout(350)
        oid = J(pg, f"{K}.UI.orderId")
        O = f"{K}.S.orders.find(x=>x.id==='{oid}')"
        check(t + ' three dishes on the order', J(pg, f"{O}.lines.length") == 3, names)

        # ---- hold and fire
        J(pg, f"{K}.openSheet('bill')"); pg.wait_for_timeout(300)
        l3 = J(pg, f"{O}.lines[2].id")
        check(t + ' each unsent dish has Hold', pg.locator('[data-act=lineHold]').count() == 3)
        click(pg, f'[data-act=lineHold][data-arg="{l3}"]')
        check(t + ' held dish shows "Held: fire later"', 'Held: fire later' in pg.inner_text('.sheet') and J(pg, f"{O}.lines[2].hold") is True)
        check(t + ' "Send held items to the kitchen (1)" appears', pg.locator('[data-act=fireHeld]').count() == 1 and '(1)' in pg.inner_text('[data-act=fireHeld]'))
        J(pg, f"{K}.ACT.sendKot()"); pg.wait_for_timeout(600)
        k1 = J(pg, f"{O}.kots[0]")
        check(t + ' first KOT has the 2 starters, not the held dish', len(k1['items']) == 2 and all(i['lineId'] != l3 for i in k1['items']), k1)
        check(t + ' held dish not sent yet', not J(pg, f"{O}.lines[2].kotNo"))
        J(pg, f"{K}.openSheet('bill')"); pg.wait_for_timeout(300)
        J(pg, f"{K}.ACT.sendKot()"); pg.wait_for_timeout(300)
        check(t + ' Send KOT with only held left: explains, sends nothing', len(J(pg, f"{O}.kots")) == 1 and 'held' in J(pg, "document.getElementById('toast').textContent").lower())
        J(pg, f"{K}.openSheet('bill')"); pg.wait_for_timeout(300)
        click(pg, '[data-act=fireHeld]', 700)
        k2 = J(pg, f"{O}.kots[1]")
        check(t + ' fire: second KOT with only the held dish, marked fire', k2 and len(k2['items']) == 1 and k2['items'][0]['lineId'] == l3 and k2.get('fire') is True, k2)
        check(t + ' fire is in the audit log', J(pg, f"{K}.S.audit.some(a=>a.action==='Held items sent to the kitchen')"))

        # ---- NC (complimentary)
        before = J(pg, f"{K}.billOf({O}).total")
        l1 = J(pg, f"{O}.lines[0].id"); v1 = J(pg, f"{O}.lines[0].unitPricePaise*{O}.lines[0].qty")
        J(pg, f"{K}.openSheet('bill')"); pg.wait_for_timeout(300)
        click(pg, f'[data-act=lineNc][data-arg="{l1}"]', 400)
        check(t + ' NC asks for the Manager PIN', pg.locator('#pin-in').count() == 1)
        pin(pg, '1111')
        check(t + ' MUST REFUSE: wrong PIN does not make it free', J(pg, f"!{O}.lines[0].nc") and J(pg, f"{O}.lines[0].unitPricePaise") > 0)
        J(pg, f"{K}.closeSheet && {K}.closeSheet()"); pg.wait_for_timeout(200)
        J(pg, f"{K}.openSheet('bill')"); pg.wait_for_timeout(300)
        click(pg, f'[data-act=lineNc][data-arg="{l1}"]', 400); pin(pg)
        check(t + ' after PIN: asks why', 'Why is' in pg.inner_text('.sheet'), pg.inner_text('.sheet')[:200])
        reason(pg, 'Guest complaint')
        after = J(pg, f"{K}.billOf({O}).total")
        nc = J(pg, f"{O}.lines[0].nc")
        check(t + ' line is free: price 0, old price kept, reason and approval saved', J(pg, f"{O}.lines[0].unitPricePaise") == 0 and nc and nc['unitPricePaise'] > 0 and nc['reason'] == 'Guest complaint' and nc['approved'] == 'Manager PIN', nc)
        check(t + ' bill total went down', after < before, (before, after))
        check(t + ' NC tag on the bill', 'NC' in pg.inner_text('.sheet'))
        aud = J(pg, f"{K}.S.audit.filter(a=>a.action==='Item made free (NC)').map(a=>a.detail)")
        check(t + ' audit log: what, worth, why, PIN', len(aud) == 1 and 'Guest complaint' in aud[0] and 'Manager PIN' in aud[0] and 'worth' in aud[0], aud)
        check(t + ' free value counted for reports', J(pg, f"window.__kiroNcTotal([{O}])") == v1, (J(pg, f"window.__kiroNcTotal([{O}])"), v1))
        click(pg, f'[data-act=lineNcUndo][data-arg="{l1}"]', 400); pin(pg)
        check(t + ' "Charge again" with PIN restores the price and logs it', J(pg, f"{O}.lines[0].unitPricePaise") == nc['unitPricePaise'] and not J(pg, f"{O}.lines[0].nc")
              and J(pg, f"{K}.S.audit.some(a=>a.action==='Free item charged again')") and J(pg, f"{K}.billOf({O}).total") == before)

        # ---- KOTs not printed
        check(t + ' auto-printed KOTs are recorded as printed', J(pg, f"{O}.kots.every(k=>k.printOk===true)"), J(pg, f"{O}.kots.map(k=>k.printOk)"))
        check(t + ' nothing listed as not printed', J(pg, "window.__kiroKotsNotPrinted().length") == 0)
        J(pg, "window.__printFail = true")
        J(pg, f"{K}.addLine({O}, {K}.S.items.find(i=>i.active&&i.soldBy!=='weight'&&!i.pack), {{qty:1}})"); pg.wait_for_timeout(100)
        J(pg, f"{K}.UI.orderId='{oid}'; {K}.ACT.sendKot()"); pg.wait_for_timeout(900)
        check(t + ' printer fails: KOT listed as not printed', J(pg, "window.__kiroKotsNotPrinted().length") == 1)
        J(pg, f"{K}.go('home')"); pg.wait_for_timeout(400)
        check(t + ' red "KOT did not print" strip on Home', pg.locator('#kot-np-bar').count() == 1 and 'did not print' in pg.inner_text('#kot-np-bar'))
        click(pg, '#kot-np-bar', 400)
        check(t + ' strip opens the list with Reprint', 'KOTs not printed' in pg.inner_text('.sheet') and pg.locator('[data-act=kotRetry]').count() == 1)
        J(pg, "window.__printFail = false"); click(pg, '[data-act=kotRetry]', 600)
        check(t + ' reprint works: list empty, strip gone', J(pg, "window.__kiroKotsNotPrinted().length") == 0)
        J(pg, f"{K}.go('home')"); pg.wait_for_timeout(400)
        check(t + ' strip gone after reprint', pg.locator('#kot-np-bar').count() == 0)
        check(t + ' no page errors', not errs, errs)
        pg.close()
    br.close()
print(ok, 'passed,', bad, 'failed'); sys.exit(1 if bad else 0)
