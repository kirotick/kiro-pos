# UPI QR on printed bills, the shop's choice (owner 16 Dec 2026). Run: python3 tests/test_qr_print.py /path/dist/index.html
import sys
from playwright.sync_api import sync_playwright
import sys as _s, os as _o; _s.path.insert(0, _o.path.dirname(_o.path.abspath(__file__))); from kiro_setup import link_as_owner, setup_shop
F = 'file://' + (sys.argv[1] if len(sys.argv) > 1 else '/home/claude/kiro/dist/index.html')
K = 'window.__kiro'; ok = bad = 0
def check(n, c, x=''):
    global ok, bad
    if c: ok += 1; print('PASS', n)
    else: bad += 1; print('FAIL', n, x)
def J(pg, c): return pg.evaluate(c)
with sync_playwright() as p:
    br = p.chromium.launch(); pg = br.new_page(viewport={'width': 390, 'height': 844}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    link_as_owner(pg); pg.goto(F); pg.wait_for_timeout(700)
    setup_shop(pg, 'Shop')
    J(pg, f"window.print=()=>0;{K}.S.settings.reviewFirst=false;{K}.S.settings.plan={{code:'pro',since:new Date().toISOString()}};{K}.S.settings.pay.upiId='kirocafe@okaxis';0")
    # an unpaid bill and a paid bill
    for paid in (False, True):
        J(pg, f"{K}.ACT.newBill()"); pg.wait_for_timeout(200)
        J(pg, f"(()=>{{const K=window.__kiro;const o=K.S.orders.find(x=>x.id===K.UI.orderId);o.type='takeaway';K.go('order')}})()"); pg.wait_for_timeout(200)
        J(pg, "([...document.querySelectorAll('[data-act=addItem]')].find(b=>b.textContent.includes('Curd Rice'))||document.querySelector('[data-act=addItem]')).click()"); pg.wait_for_timeout(150)
        J(pg, f"{K}.ACT.savePrint()"); pg.wait_for_timeout(300)
        if paid:
            J(pg, f"{K}.UI.payMethod='cash';{K}.go('collect')"); pg.wait_for_timeout(200)
            J(pg, "document.querySelector('[data-act=cashQuick]').click()"); pg.wait_for_timeout(100); J(pg, "document.querySelector('[data-act=payCash]').click()"); pg.wait_for_timeout(300)
    unpaid = f"{K}.S.orders.find(o=>o.status==='billed')"; paidO = f"{K}.S.orders.find(o=>o.status==='paid')"
    def r(sel): return J(pg, f"{K}.receipt({sel})")
    for mode, want_unpaid, want_paid in [('owed', True, False), ('every', True, True), ('never', False, False)]:
        J(pg, f"{K}.S.settings.pay.qrPrint='{mode}';0")
        u, pd = r(unpaid), r(paidO)
        check(f'[{mode}] unpaid bill {"has" if want_unpaid else "has no"} a pay QR', ('Scan to pay' in u and 'r-qrimg' in u) == want_unpaid)
        check(f'[{mode}] paid bill {"has" if want_paid else "has no"} a QR', ('r-qrimg' in pd) == want_paid)
        # Since 18 Dec 2026 a paid bill's QR opens the shop's contact card, never a UPI payment.
        if want_paid: check(f'[{mode}] paid bill QR asks for no money', 'Bill paid in full' in pd and 'Scan to pay ₹' not in pd and 'am=' not in pd and 'upi://' not in pd)
    J(pg, f"{K}.S.settings.pay.qrPrint='owed';{K}.go('upi')"); pg.wait_for_timeout(300)
    # Three switches since 18 Dec 2026: pay QR on unpaid bills, shop QR on paid bills, tip QR.
    J(pg, "(()=>{const c=document.querySelector('#upi-shopqr'); if(c.checked) c.click(); c.click();})()")
    pg.locator('[data-submit=upi] button[type=submit]').click(); pg.wait_for_timeout(300)
    check('Payments screen saves "Shop QR on paid bills"', J(pg, f"{K}.S.settings.pay.shopQr") is True)
    check('no script errors', not errs, errs)
    br.close()
print(f'{ok} passed, {bad} failed')
