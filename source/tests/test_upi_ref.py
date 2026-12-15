# G-01 interim: UPI needs a reference (UTR); every UPI payment is "confirmed by cashier, not verified";
# Close day lists UPI to check with the bank. Run: python3 tests/test_upi_ref.py $PWD/dist/index.html
import sys
from playwright.sync_api import sync_playwright
F = 'file://' + (sys.argv[1] if len(sys.argv) > 1 else 'app/index.html')
K = 'window.__kiro'; ok = bad = 0
def check(n, c, x=''):
    global ok, bad
    if c: ok += 1; print('PASS', n)
    else: bad += 1; print('FAIL', n, x)
def J(pg, c): return pg.evaluate(c)
def click(pg, sel): pg.evaluate(f"document.querySelector({sel!r}).click()"); pg.wait_for_timeout(250)
with sync_playwright() as p:
    br = p.chromium.launch()
    for w in (390, 1180):
        pg = br.new_page(viewport={'width': w, 'height': 860}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(F); pg.wait_for_timeout(700)
        if pg.locator('[data-act=welcomeNew]').count(): pg.locator('[data-act=welcomeNew]').click()
        if pg.locator('#setup-sample').count() and not pg.is_checked('#setup-sample'): pg.check('#setup-sample')
        pg.fill('#setup-name', 'S'); pg.fill('#setup-owner', 'S'); pg.fill('#setup-pin', '2580'); pg.fill('#setup-pin2', '2580'); pg.locator('#setup-name').press('Enter'); pg.wait_for_timeout(1500)
        t = f'[{w}]'
        J(pg, f"window.print=()=>0;{K}.S.settings.reviewFirst=false;{K}.S.settings.pay.upiId='shop@okaxis';{K}.S.settings.plan={{code:'pro',since:new Date().toISOString()}};0")
        def bill():
            J(pg, f"{K}.ACT.newBill()"); pg.wait_for_timeout(300)
            J(pg, "(()=>{const K=window.__kiro;const o=K.S.orders.find(x=>x.id===K.UI.orderId);o.type='takeaway';K.go('order')})()"); pg.wait_for_timeout(300)
            J(pg, "[...document.querySelectorAll('[data-act=addItem]')].find(b=>b.textContent.includes('Curd Rice')).click()"); pg.wait_for_timeout(200)
            oid = J(pg, f"{K}.UI.orderId")
            J(pg, f"{K}.ACT.savePrint()"); pg.wait_for_timeout(400)
            J(pg, f"{K}.UI.orderId='{oid}';{K}.UI.payMethod='upi';{K}.go('collect')"); pg.wait_for_timeout(300)
            return oid
        oid = bill()
        check(t + ' UPI screen asks for the reference (UTR), needed', 'UPI reference (UTR), needed' in pg.inner_text('body'))
        click(pg, '[data-act=payUpi]')
        st = J(pg, f"{K}.S.orders.find(x=>x.id==='{oid}').status")
        check(t + ' MUST REFUSE: Payment received without a reference', st != 'paid' and 'Type the UPI reference' in pg.inner_text('body'), st)
        pg.fill('#upi-ref', 'AB 12'); click(pg, '[data-act=payUpi]')
        check(t + ' MUST REFUSE: reference with a space or too short', J(pg, f"{K}.S.orders.find(x=>x.id==='{oid}').status") != 'paid' and '6 to 30' in pg.inner_text('body'))
        pg.fill('#upi-ref', '412345678901'); click(pg, '[data-act=payUpi]'); pg.wait_for_timeout(300)
        o = J(pg, f"{K}.S.orders.find(x=>x.id==='{oid}')")
        pay = o['payments'][0] if o['payments'] else {}
        check(t + ' paid with reference, saved as not verified, confirmed by cashier', o['status'] == 'paid' and pay.get('ref') == '412345678901' and pay.get('verified') is False and pay.get('confirmedBy') == 'cashier', pay)
        check(t + ' paid screen says "UPI (confirmed by cashier, not verified)"', 'confirmed by cashier, not verified' in pg.inner_text('body'))
        rec = J(pg, f"{K}.receipt ? {K}.receipt({K}.S.orders.find(x=>x.id==='{oid}')) : ''")
        if rec: check(t + ' printed bill shows the UPI reference', '412345678901' in rec and 'not verified' in rec)
        J(pg, f"{K}.go('closeday')"); pg.wait_for_timeout(300)
        txt = pg.inner_text('body')
        check(t + ' Close day: UPI to check with your bank, 1 payment, ₹ amount', 'UPI to check with your bank' in txt and 'UPI payments with no reference' in txt, txt[:300])
        check(t + ' no script errors', not errs, errs)
        pg.close()
    br.close()
print(f'{ok} passed, {bad} failed')
