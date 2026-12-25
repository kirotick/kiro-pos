# Bill QR with tips (25 Dec 2026). The app against a fake Supabase client and a fake KIRO payment server that answers
# like the razorpay Edge Function's bill_qr actions (kiro-database 0021). Run: python3 source/tests/test_bill_qr.py $PWD/app/index.html
import sys, os, json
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
FAKE = """window.supabase = { createClient: function () { var ok = function (d) { return Promise.resolve({ data: d, error: null }); };
  return { auth: { getSession: function () { return ok({ session: { access_token: 'tok-owner', user: {} } }); }, signOut: function () { return ok({}); } },
    rpc: function () { return ok(null); }, from: function () { var q = { select: function () { return q; }, eq: function () { return q; }, maybeSingle: function () { return ok(null); } }; return q; } }; } };
window.print = function () { window.__slips = (window.__slips || []).concat([document.getElementById('print-area').innerHTML]); };"""
PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
with sync_playwright() as p:
    br = p.chromium.launch()
    for w in (390, 1180):
        t = f'[{w}]'
        srv = {'qr': None, 'pays': [], 'calls': []}
        pg = br.new_page(viewport={'width': w, 'height': 860}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.add_init_script(FAKE); link_as_owner(pg)
        def view():
            q = srv['qr']; paid = sum(x['amountPaise'] for x in srv['pays']); bill = q['billPaise']
            st = 'paid' if paid >= bill else 'partly_paid' if paid > 0 else 'open'
            q.update({'paidPaise': paid, 'duePaise': max(0, bill - paid), 'tipPaise': max(0, paid - bill), 'status': q.get('forced') or st, 'payments': list(srv['pays']), 'updatedAt': '2026-12-25T20:00:00Z'})
            return q
        def fn(route, request):
            b = json.loads(request.post_data or '{}'); srv['calls'].append(b)
            send = lambda st, j: route.fulfill(status=st, content_type='application/json', body=json.dumps(j))
            a = b.get('action')
            if a == 'bill_qr':
                srv['qr'] = {'id': '11111111-2222-3333-4444-555555555555', 'billRef': b['bill_ref'], 'invoiceNo': b['invoice_no'], 'table': b['table'], 'captain': b['captain_name'], 'captainId': b['captain_id'],
                             'billPaise': b['amount_paise'], 'mode': 'test', 'imageUrl': 'https://rzp.io/i/x1', 'createdAt': '2026-12-25T20:00:00Z'}
                return send(200, {**view(), 'imageData': PNG})
            if a == 'bill_qr_monitor':
                tips = [] if not srv['qr'] or view()['tipPaise'] == 0 or view()['status'] != 'paid' else [{'captain': srv['qr']['captain'], 'tipPaise': view()['tipPaise'], 'table': srv['qr']['table']}]
                return send(200, {'qrs': [view()] if srv['qr'] else [], 'tips': tips})
            if a == 'bill_qr_close': srv['qr']['forced'] = 'closed'; srv['qr']['closeReason'] = b['reason']; return send(200, view())
            return send(400, {'error': 'unknown'})
        pg.route('**/functions/v1/razorpay', fn)
        pg.goto(F); pg.wait_for_timeout(1500); setup_shop(pg)
        J(pg, f"{K}.S.settings.plan = {{code:'pro',since:new Date().toISOString()}}")   # Bill QR with tips is a Pro feature (0022)
        J(pg, f"{K}.S.settings.onlinePay = {{ connected: true, companyId: 'aaaaaaaa-0000-0000-0000-000000000001', provider: 'razorpay', mode: 'test', keyId: 'rzp_test_ABCDEFGHIJKLMN' }}")
        J(pg, f"{K}.UI.moreGroup='shop';{K}.go('moreGroup')"); pg.wait_for_timeout(300)
        check(t + ' Razorpay connected: More → Shop shows "Bill QR with tips: Off"', 'Bill QR with tips' in pg.inner_text('body'))
        J(pg, f"{K}.go('msettings')"); pg.wait_for_timeout(300)
        check(t + ' Settings → Business lists "Bill QR with tips" too', pg.locator('[data-act=bqSetup]').count() >= 1)
        J(pg, f"{K}.ACT.bqSetup()"); pg.wait_for_timeout(300)
        check(t + ' setup says to ask Razorpay Support for QR Codes', 'Razorpay Support' in pg.inner_text('.sheet'))
        pg.locator('label:has(#bq-on)').click(); J(pg, "document.querySelector('.sheet form').requestSubmit()"); pg.wait_for_timeout(400)
        check(t + ' turned on and logged', J(pg, f"{K}.S.settings.billQr.on") is True and J(pg, f"{K}.S.audit.some(a=>a.action==='Bill QR with tips turned on')"))
        # a dine-in bill, printed
        J(pg, f"{K}.ACT.newBill()"); pg.wait_for_timeout(300)
        J(pg, "(()=>{const K=window.__kiro;const o=K.S.orders.find(x=>x.id===K.UI.orderId);o.type='dine_in';o.tableId=K.S.tables[3].id;K.go('order')})()"); pg.wait_for_timeout(300)
        for i in range(2): J(pg, f"[...document.querySelectorAll('[data-act=addItem]')][{i}].click()"); pg.wait_for_timeout(300)
        oid = J(pg, f"{K}.UI.orderId"); O = f"{K}.S.orders.find(x=>x.id==='{oid}')"
        J(pg, "window.__slips = []"); J(pg, f"{K}.UI.orderId='{oid}';{K}.ACT.savePrint()"); pg.wait_for_timeout(1200)
        total = J(pg, f"{K}.billOf({O}).total")
        slips = J(pg, "window.__slips || []")
        bi = next((i for i, x in enumerate(slips) if 'r-shop' in x), -1); qi = next((i for i, x in enumerate(slips) if 'Scan to pay' in x), -1)
        check(t + ' bill printed, then the "Scan to pay" slip with the QR right under it', bi >= 0 and qi == bi + 1 and 'data:image/png' in slips[qi] and 'tip' in slips[qi], [x[:60] for x in slips])
        req = [c for c in srv['calls'] if c.get('action') == 'bill_qr'][0]
        check(t + ' QR asked for the bill total, bill number, table and captain', req['amount_paise'] == total and req['bill_ref'] == oid and req['invoice_no'] == J(pg, f"{O}.invoiceNo") and req['table'] and req['captain_name'], req)
        # short payment
        short = total - 5000
        srv['pays'].append({'id': 'pay_Q0000000001', 'amountPaise': short, 'method': 'upi', 'at': '2026-12-25T20:01:00Z'})
        J(pg, "window.__kiroBqPoll()"); pg.wait_for_timeout(900)
        check(t + ' short payment put on the bill; bill NOT paid; table still busy', J(pg, f"{O}.payments.length") == 1 and J(pg, f"{O}.payments[0].amountPaise") == short and J(pg, f"{O}.status") == 'billed')
        check(t + ' alert: "STILL DUE" shown at once', 'STILL DUE' in J(pg, "document.getElementById('toast').textContent"), J(pg, "document.getElementById('toast').textContent"))
        J(pg, f"{K}.go('billPays')"); pg.wait_for_timeout(600)
        body = pg.inner_text('body')
        check(t + ' captain screen: red card "Paid ₹… | ₹50.00 STILL DUE"', pg.locator('.bq-c-short').count() == 1 and 'STILL DUE' in body and '50' in body, body[:400])
        pg.screenshot(path=f'/tmp/bq-short-{w}.png')
        # rest + tip: customer pays ₹100 more on the same QR (₹50 due + ₹50 tip)
        srv['pays'].append({'id': 'pay_Q0000000002', 'amountPaise': 10000, 'method': 'upi', 'at': '2026-12-25T20:03:00Z'})
        J(pg, "window.__kiroBqPoll()"); pg.wait_for_timeout(900)
        check(t + ' now PAID; second payment put on the bill as only the ₹50 due', J(pg, f"{O}.status") == 'paid' and J(pg, f"{O}.payments.length") == 2 and J(pg, f"{O}.payments[1].amountPaise") == 5000)
        check(t + ' payments equal the bill exactly (tip not in sales)', J(pg, f"{O}.payments.reduce((s,p)=>s+p.amountPaise,0)") == total)
        check(t + ' ₹50 tip saved for the captain and logged', J(pg, f"{O}.tipPaise") == 5000 and J(pg, f"{K}.S.audit.some(a=>a.action==='Tip received')"))
        check(t + ' payments carry Razorpay ids', J(pg, f"{O}.payments.every(p=>p.gateway==='razorpay'&&/^pay_/.test(p.gatewayId))"))
        J(pg, f"{K}.go('billPays')"); pg.wait_for_timeout(500)
        check(t + ' green card with "+₹50.00 tip" badge', pg.locator('.bq-c-paid').count() == 1 and '+' in pg.inner_text('.bq-tip') and pg.locator('.bq-c-short').count() == 0)
        pg.locator('.bq-tips summary').click(); pg.wait_for_timeout(200)
        check(t + ' tips drawer shows the captain\'s ₹50', '50' in pg.inner_text('.bq-tips') and req['captain_name'] in pg.inner_text('.bq-tips'))
        pg.screenshot(path=f'/tmp/bq-paid-{w}.png')
        J(pg, "window.__kiroBqPoll()"); pg.wait_for_timeout(700)
        check(t + ' checking again adds nothing (each payment once)', J(pg, f"{O}.payments.length") == 2)
        # paid another way needs the PIN
        J(pg, f"{K}.ACT.newBill()"); pg.wait_for_timeout(300)
        J(pg, "(()=>{const K=window.__kiro;const o=K.S.orders.find(x=>x.id===K.UI.orderId);o.type='dine_in';o.tableId=K.S.tables[4].id;K.go('order')})()"); pg.wait_for_timeout(300)
        J(pg, "[...document.querySelectorAll('[data-act=addItem]')][0].click()"); pg.wait_for_timeout(300)
        o2 = J(pg, f"{K}.UI.orderId"); srv['pays'] = []
        J(pg, f"{K}.UI.orderId='{o2}';{K}.ACT.savePrint()"); pg.wait_for_timeout(1200)
        J(pg, "window.__kiroBqPoll()"); pg.wait_for_timeout(500); J(pg, f"{K}.go('billPays')"); pg.wait_for_timeout(400)
        check(t + ' new bill: amber "Waiting" card', pg.locator('.bq-c-wait').count() == 1)
        click(pg, '[data-act=bqCloseAsk]', 400)
        check(t + ' "Paid another way" asks for the Manager PIN', pg.locator('#pin-in').count() == 1)
        pg.fill('#pin-in', '1111'); J(pg, "document.querySelector('#pin-in').form.requestSubmit()"); pg.wait_for_timeout(500)
        check(t + ' MUST REFUSE: wrong PIN does not close the QR', not [c for c in srv['calls'] if c.get('action') == 'bill_qr_close'])
        check(t + ' no page errors', not errs, errs)
        pg.close()
    br.close()
print(ok, 'passed,', bad, 'failed'); sys.exit(1 if bad else 0)
