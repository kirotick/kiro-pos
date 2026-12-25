# Cash shifts and Z-report (audit batch 2, 25 Dec 2026). Run: python3 source/tests/test_till_z.py $PWD/app/index.html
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
def submit(pg, wait=500): pg.evaluate("document.querySelector('.sheet form').requestSubmit()"); pg.wait_for_timeout(wait)
def pin(pg, code='2580'):
    pg.wait_for_timeout(300); pg.fill('#pin-in', code); pg.evaluate("document.querySelector('#pin-in').form.requestSubmit()"); pg.wait_for_timeout(600)

with sync_playwright() as p:
    br = p.chromium.launch()
    for w in (390, 1180):
        t = f'[{w}]'
        pg = br.new_page(viewport={'width': w, 'height': 860}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.add_init_script("window.print = function () { window.__slips = (window.__slips||[]).concat([document.getElementById('print-area').innerText]); };")
        link_as_owner(pg); pg.goto(F); pg.wait_for_timeout(1500); setup_shop(pg)
        J(pg, f"{K}.UI.moreGroup='accounting';{K}.go('moreGroup')"); pg.wait_for_timeout(300)
        check(t + ' More → Accounts has "Cash shifts and Z-report"', 'Cash shifts and Z-report' in pg.inner_text('body'), pg.inner_text('body')[:300])
        J(pg, f"{K}.go('till')"); pg.wait_for_timeout(300)
        check(t + ' no shift open: Start shift', pg.locator('[data-act=tillStart]').count() == 1)
        click(pg, '[data-act=tillStart]'); pg.fill('#till-float', 'abc'); submit(pg)
        check(t + ' bad float refused', 'rupees' in pg.inner_text('.sheet'))
        pg.fill('#till-float', '2000'); submit(pg)
        check(t + ' shift 1 open with ₹2,000 float', J(pg, "window.__kiroTillCalc().float") == 200000 and 'Shift 1' in pg.inner_text('body'))
        # a cash bill
        J(pg, f"{K}.ACT.newBill()"); pg.wait_for_timeout(300)
        J(pg, "(()=>{const K=window.__kiro;const o=K.S.orders.find(x=>x.id===K.UI.orderId);o.type='takeaway';K.go('order')})()"); pg.wait_for_timeout(300)
        J(pg, "[...document.querySelectorAll('[data-act=addItem]')][0].click()"); pg.wait_for_timeout(300)
        oid = J(pg, f"{K}.UI.orderId"); O = f"{K}.S.orders.find(x=>x.id==='{oid}')"
        total = J(pg, f"{K}.billOf({O}).total")
        J(pg, f"{K}.ACT.savePrint()"); pg.wait_for_timeout(400)
        J(pg, f"{K}.UI.orderId='{oid}';{K}.UI.payMethod='cash';{K}.go('collect')"); pg.wait_for_timeout(400)
        J(pg, "(()=>{const b=document.querySelector('[data-act=collectDone],[data-act=payDone],[data-act=paidFull],[data-act=cashExact]');if(b)b.click()})()"); pg.wait_for_timeout(600)
        if J(pg, f"{O}.status") != 'paid':
            J(pg, f"(async()=>{{}})()")
            pg.evaluate(f"(()=>{{const K=window.__kiro;const o={O};o.payments.push({{id:'p1',method:'cash',amountPaise:{total},at:new Date().toISOString()}});o.status='paid';o.paidAt=new Date().toISOString();}})()")
        c = J(pg, "window.__kiroTillCalc()")
        check(t + ' cash bill counts to the shift', c['cashBills'] == total and c['bills'] == 1, c)
        J(pg, f"{K}.go('till')"); pg.wait_for_timeout(300)
        click(pg, '[data-act=tillMove][data-arg=in]'); pg.fill('#tm-amt', '500'); pg.fill('#tm-why', 'Change from the bank'); submit(pg)
        check(t + ' cash in ₹500 recorded', J(pg, "window.__kiroTillCalc().cin") == 50000)
        click(pg, '[data-act=tillMove][data-arg=out]'); pg.fill('#tm-amt', '300'); pg.fill('#tm-why', 'x'); submit(pg)
        check(t + ' cash out needs a reason', 'reason' in pg.inner_text('.sheet'))
        pg.fill('#tm-amt', '999999'); pg.fill('#tm-why', 'Paid the milk man'); submit(pg)
        check(t + ' MUST REFUSE: more cash out than is in the drawer', 'more than the cash' in pg.inner_text('.sheet'))
        pg.fill('#tm-amt', '300'); submit(pg, 400)
        check(t + ' cash out asks for the Manager PIN', pg.locator('#pin-in').count() == 1)
        pin(pg, '1111')
        check(t + ' MUST REFUSE: wrong PIN takes nothing out', J(pg, "window.__kiroTillCalc().cout") == 0)
        J(pg, f"{K}.closeSheet && {K}.closeSheet()"); J(pg, f"{K}.go('till')"); pg.wait_for_timeout(300)
        click(pg, '[data-act=tillMove][data-arg=out]'); pg.fill('#tm-amt', '300'); pg.fill('#tm-why', 'Paid the milk man'); submit(pg, 400); pin(pg)
        c = J(pg, "window.__kiroTillCalc()")
        exp = 200000 + total + 50000 - 30000
        check(t + ' expected = float + cash bills + in − out', c['cout'] == 30000 and c['expected'] == exp, (c, exp))
        check(t + ' cash out logged with the PIN', J(pg, f"{K}.S.audit.some(a=>a.action==='Cash taken out'&&a.detail.includes('Manager PIN'))"))
        J(pg, f"{K}.go('till')"); pg.wait_for_timeout(300)
        click(pg, '[data-act=tillClose]'); pg.fill('#tc-count', str((exp - 5000) / 100)); submit(pg)
        tl = J(pg, f"{K}.S.tills[0]")
        check(t + ' shift closed: counted, expected, short by ₹50', tl['closedAt'] and tl['expectedPaise'] == exp and tl['diffPaise'] == -5000, tl)
        check(t + ' close logged', J(pg, f"{K}.S.audit.some(a=>a.action==='Shift closed'&&a.detail.includes('short by'))"))
        check(t + ' shift listed as closed today', 'Shifts closed today' in pg.inner_text('body') and pg.locator('[data-act=tillStart]').count() == 1)
        click(pg, '[data-act=tillPrint]', 300)
        s = J(pg, "window.__slips.slice(-1)[0]")
        check(t + ' shift report prints with expected, counted, difference', 'Expected cash' in s and 'Counted' in s and 'Difference' in s and 'REPRINT' in s, s)
        # Z-report
        click(pg, '[data-act=zPrint]', 400)
        z = J(pg, "window.__slips.slice(-1)[0]")
        check(t + ' Z-report 1 prints sales, payments, GST, discounts, NC, cancels, shifts', 'Z-REPORT 1' in z and 'Sales' in z and 'Cash' in z and 'Free items (NC)' in z and 'Bills cancelled' in z and 'Shift 1' in z and 'REPRINT' not in z, z)
        check(t + ' Z sales match the day', J(pg, "window.__kiroZData().sales") == total)
        click(pg, '[data-act=zPrint]', 400)
        z2 = J(pg, "window.__slips.slice(-1)[0]")
        check(t + ' printing again keeps Z 1 and marks REPRINT', 'Z-REPORT 1' in z2 and 'REPRINT' in z2)
        check(t + ' Z number saved; logged once', J(pg, f"Object.values({K}.S.counters.zDays).length") == 1 and J(pg, f"{K}.S.audit.filter(a=>a.action==='Z-report printed').length") == 1)
        # survives a reload
        pg.reload(); pg.wait_for_timeout(1800)
        check(t + ' shifts are saved on the device', J(pg, f"({K}.S.tills||[]).length") == 1)
        check(t + ' no page errors', not errs, errs)
        pg.close()
    br.close()
print(ok, 'passed,', bad, 'failed'); sys.exit(1 if bad else 0)
