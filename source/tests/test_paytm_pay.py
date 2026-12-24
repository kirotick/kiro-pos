# Online bill payments with Paytm Dynamic QR (24 Dec 2026), adapted from test_phonepe_pay.py. The app runs against a fake Supabase sign-in library and a fake KIRO
# payment server "paytm" that answers like the real Edge Function (kiro-database 0017).
# Run: python3 tests/test_paytm_pay.py $PWD/../app/index.html
import sys, os, json
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kiro_setup import link_as_owner, setup_shop
F = 'file://' + (sys.argv[1] if len(sys.argv) > 1 else 'app/index.html')
K = 'window.__kiro'; ok = bad = 0
# Made-up test values, built at run time (not secrets; this keeps the secret scanner quiet).
SECRET = 'k' * 8 + 'K' * 8; HOOKPW = 'unused-' + 'y' * 6
CID = 'aaaaaaaa-0000-0000-0000-000000000001'
def check(n, c, x=''):
    global ok, bad
    if c: ok += 1; print('PASS', n)
    else: bad += 1; print('FAIL', n, str(x)[:300])
def J(pg, c): return pg.evaluate(c)
def click(pg, sel, wait=300): pg.evaluate(f"document.querySelector({sel!r}).click()"); pg.wait_for_timeout(wait)

# A QR-linked phone already has its device sign-in (storage key kiro-device-auth): no email, no password.
FAKE_SUPABASE = """
window.__fake = { session: { access_token: 'tok-owner', user: { email: null } }, calls: [], keys: [], conn: null };
window.supabase = { createClient: function (url, key, opts) {
  var f = window.__fake; f.keys.push(opts && opts.auth && opts.auth.storageKey);
  var ok = function (d) { return Promise.resolve({ data: d, error: null }); };
  return {
    auth: { getSession: function () { return ok({ session: f.session }); }, signOut: function () { f.session = null; return ok({}); },
            signInAnonymously: function () { return ok({ session: f.session }); } },
    rpc: function (name) { f.calls.push(['rpc', name]);
      if (name === 'my_shop') return ok({ company: { id: '""" + CID + """', name: 'S', shop_no: 'KR-IN-00001' }, role: 'owner' });
      return ok(null); },
    from: function (t) { var q = { select: function () { return q; }, eq: function () { return q; }, maybeSingle: function () { return ok(f.conn); } }; return q; }
  };
} };
"""
URL = 'upi://pay?pa=paytmqr1@paytm&pn=S&am=AMT&cu=INR&tr=QR'

with sync_playwright() as p:
    br = p.chromium.launch()
    for w in (390, 1180):
        t = f'[{w}]'
        server = {'pays': {}, 'next': 'created', 'calls': [], 'rz': [], 'n': 0}
        pg = br.new_page(viewport={'width': w, 'height': 860}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.add_init_script(FAKE_SUPABASE); link_as_owner(pg)
        def fn(route, request):
            body = json.loads(request.post_data or '{}'); server['calls'].append((body, request.headers.get('authorization')))
            def send(st, j): route.fulfill(status=st, content_type='application/json', body=json.dumps(j))
            a = body.get('action')
            if request.headers.get('authorization') != 'Bearer tok-owner': return send(401, {'error': 'Sign in again'})
            if a == 'connect':
                if body.get('merchant_key') != SECRET: return send(400, {'error': 'Paytm did not accept these keys. Check the MID, Merchant Key and Test/Live.'})
                pg.evaluate("window.__fake.conn = { provider: 'paytm', key_id: 'KIROTEST12345678', mode: 'test', client_version: null, connected_at: '2026-12-24' }")
                return send(200, {'provider': 'paytm', 'mid': body['mid'], 'mode': 'test', 'webhook_url': 'x'})
            if a == 'create':
                server['n'] += 1; pid = f'00000000-0000-4000-8000-00000000000{server["n"]}'
                server['pays'][pid] = {'amount': body['amount_paise'], 'status': 'created'}
                return send(200, {'id': pid, 'provider': 'paytm', 'status': 'created', 'amount_paise': body['amount_paise'], 'short_url': URL.replace('AMT', '%d.%02d' % (body['amount_paise'] // 100, body['amount_paise'] % 100)) + str(server['n']), 'mode': 'test', 'expires_at': '2026-12-24T10:10:00Z'})
            if a in ('status', 'cancel'):
                l = server['pays'][body['id']]
                if a == 'status' and l['status'] == 'created': l['status'] = server['next']
                r = {'id': body['id'], 'provider': 'paytm', 'status': l['status'], 'amount_paise': l['amount'], 'mode': 'test'}
                if a == 'cancel' and l['status'] == 'created': r['cannot_cancel'] = True
                if l['status'] == 'paid': r.update(payment_id='2026122410000000' + str(server['n']), method='upi')
                return send(200, r)
            return send(400, {'error': 'Unknown action.'})
        pg.route('**/functions/v1/paytm', fn)
        pg.route('**/functions/v1/razorpay', lambda route, req: (server['rz'].append(1), route.fulfill(status=500, body='{}')))
        pg.goto(F); pg.wait_for_timeout(700)
        setup_shop(pg)
        J(pg, f"window.print=()=>0;{K}.S.settings.reviewFirst=false;{K}.S.settings.pay.upiId='shop@okaxis';{K}.S.settings.plan={{code:'pro',since:new Date().toISOString()}};0")

        # ----- Settings → Online payments on a QR-linked phone
        J(pg, f"{K}.go('msettings')"); pg.wait_for_timeout(400)
        click(pg, '[data-act=onlinePay]', 600)
        sheet = pg.inner_text('.sheet')
        check(t + ' QR-linked phone: no email or password asked', pg.locator('#olp-email').count() == 0 and pg.locator('#olp-pass').count() == 0, sheet[:200])
        check(t + ' uses the device sign-in from the KIRO QR', 'kiro-device-auth' in J(pg, "window.__fake.keys"))
        check(t + ' reads the shop with my_shop (no claim_staff, no create_company_v2)', ['rpc', 'my_shop'] in J(pg, "window.__fake.calls")
              and not any(c[1] in ('claim_staff', 'create_company_v2') for c in J(pg, "window.__fake.calls")))
        check(t + ' owner sees Razorpay and PhonePe too', pg.locator('[data-act=olpPick][data-arg=phonepe]').count() == 1 and pg.locator('[data-act=olpPick][data-arg=razorpay]').count() == 1)
        check(t + ' Paytm is the third choice', pg.locator('[data-act=olpPick][data-arg=paytm]').count() == 1)
        click(pg, '[data-act=olpPick][data-arg=paytm]')
        check(t + ' Paytm form: MID, Merchant Key (hidden), Test/Production', all(pg.locator('#' + i).count() == 1 for i in ('olp-pt-mid', 'olp-pt-key', 'olp-pt-mode')) and pg.locator('#olp-pt-key').get_attribute('type') == 'password')
        sub = '.sheet form[data-submit=olpConnectPT] button[type=submit]'
        before = len(server['calls'])
        pg.fill('#olp-pt-mid', 'bad mid!'); click(pg, sub)
        check(t + ' MUST REFUSE: bad MID (never sent)', len(server['calls']) == before and 'MID' in pg.inner_text('.sheet'))
        pg.fill('#olp-pt-mid', 'KIROTEST12345678'); pg.fill('#olp-pt-key', 'short'); click(pg, sub)
        check(t + ' MUST REFUSE: key not 16 characters (never sent)', len(server['calls']) == before and '16 characters' in pg.inner_text('.sheet'))
        pg.fill('#olp-pt-key', 'w' * 16); click(pg, sub, 600)
        check(t + ' MUST REFUSE: keys Paytm rejects, plain words', 'did not accept these keys' in pg.inner_text('.sheet'))
        check(t + ' after a wrong key the MID stays, the key is cleared', pg.input_value('#olp-pt-mid') == 'KIROTEST12345678' and pg.input_value('#olp-pt-key') == '')
        pg.fill('#olp-pt-key', SECRET); click(pg, sub, 800)
        sent = server['calls'][-1][0]
        check(t + ' connect sends MID, key and Test mode to the Paytm server', sent.get('mid') == 'KIROTEST12345678' and sent.get('mode') == 'test', sent)
        pg.wait_for_timeout(500); sheet = pg.inner_text('.sheet')
        check(t + ' connected: "Paytm connected · Test mode"', 'Paytm connected · Test mode' in sheet, sheet[:300])
        check(t + ' shows the Paytm webhook URL and where to paste it', pg.input_value('#olp-hook').endswith('/functions/v1/paytm?webhook=' + CID) and 'Payment Status' in sheet)
        pg.screenshot(path=f'/tmp/pt-connected-{w}.png', full_page=False)
        check(t + ' QR-linked phone has no Sign out here (it would unlink the phone)', pg.locator('.sheet [data-act=olpSignOut]').count() == 0)
        cfg = J(pg, f"{K}.S.settings.onlinePay")
        check(t + ' this phone remembers Paytm + shop, not the key', cfg and cfg.get('provider') == 'paytm' and cfg.get('connected'))
        st = J(pg, f"JSON.stringify({K}.S)") + J(pg, "JSON.stringify(localStorage)")
        check(t + ' Merchant Key is not kept on the phone', SECRET not in st)
        J(pg, f"{K}.closeSheet ? {K}.closeSheet() : document.querySelector('[data-act=closeSheet]').click()"); pg.wait_for_timeout(200)

        # ----- a bill paid with Paytm
        def bill():
            J(pg, f"{K}.ACT.newBill()"); pg.wait_for_timeout(300)
            J(pg, "(()=>{const K=window.__kiro;const o=K.S.orders.find(x=>x.id===K.UI.orderId);o.type='takeaway';K.go('order')})()"); pg.wait_for_timeout(300)
            J(pg, "[...document.querySelectorAll('[data-act=addItem]')].find(b=>b.textContent.includes('Curd Rice')).click()"); pg.wait_for_timeout(200)
            oid = J(pg, f"{K}.UI.orderId")
            J(pg, f"{K}.ACT.savePrint()"); pg.wait_for_timeout(400)
            J(pg, f"{K}.UI.orderId='{oid}';{K}.UI.payMethod='upi';{K}.go('collect')"); pg.wait_for_timeout(300)
            return oid
        oid = bill()
        click(pg, '[data-act=payMethod][data-arg=online]')
        check(t + ' Collect → Online says any UPI app and Paytm', 'Any UPI app' in pg.inner_text('body') and 'Paytm' in pg.inner_text('body'))
        click(pg, '[data-act=olpCreate]', 700)
        sent = server['calls'][-1][0]
        check(t + ' request goes to the Paytm server: this bill, whole paise', sent.get('action') == 'create' and sent.get('bill_ref') == oid and isinstance(sent.get('amount_paise'), int), sent)
        check(t + ' nothing sent to the Razorpay server', not server['rz'])
        pg.screenshot(path=f'/tmp/pt-qr-{w}.png')
        qr = J(pg, "(()=>{const s=document.querySelector('#olp-qr svg');return s?s.getAttribute('data-qr'):''})()")
        check(t + ' QR is the UPI QR text from Paytm, for this bill amount', qr.startswith('upi://pay?') and ('am=%d.%02d' % (sent['amount_paise'] // 100, sent['amount_paise'] % 100)) in qr, qr)
        check(t + ' no "Send link on WhatsApp" for a UPI QR', pg.locator('a[href*="wa.me"]').count() == 0)
        check(t + ' no Cancel button (Paytm QR cannot be cancelled); says when it closes', pg.locator('[data-act=olpCancel]').count() == 0 and 'cannot be cancelled' in pg.inner_text('body') and 'Paytm payment' in pg.inner_text('body'))
        check(t + ' pending QR saved on the bill as Paytm', J(pg, f"{K}.S.orders.find(x=>x.id==='{oid}').olp.gw") == 'paytm')
        server['next'] = 'created'; click(pg, '[data-act=olpCheck]', 700)
        check(t + ' MUST REFUSE: PENDING is not paid', J(pg, f"{K}.S.orders.find(x=>x.id==='{oid}').status") != 'paid' and 'Waiting' in pg.inner_text('#olp-status'))
        server['next'] = 'paid'; pg.wait_for_timeout(5500)
        o = J(pg, f"{K}.S.orders.find(x=>x.id==='{oid}')")
        pay = o['payments'][0] if o['payments'] else {}
        check(t + ' customer paid: bill closes by itself', o['status'] == 'paid' and not o.get('olp'), o['status'])
        check(t + ' payment saved as Paytm-checked UPI with Paytm transaction id', pay.get('gateway') == 'paytm' and pay.get('method') == 'upi' and pay.get('verified') is True and pay.get('ref', '').startswith('2026122410'), pay)
        check(t + ' every server call carried the device sign-in token', all(h == 'Bearer tok-owner' for _, h in server['calls']))
        # failed payment
        oid2 = bill(); click(pg, '[data-act=payMethod][data-arg=online]'); click(pg, '[data-act=olpCreate]', 700)
        server['next'] = 'failed'; click(pg, '[data-act=olpCheck]', 700)
        o2 = J(pg, f"{K}.S.orders.find(x=>x.id==='{oid2}')")
        check(t + ' FAILED: QR gone, bill still to collect, plain message', o2['status'] != 'paid' and not o2.get('olp') and not o2['payments'] and 'did not go through' in pg.inner_text('body'))
        pg.screenshot(path=f'/tmp/pt-collect-{w}.png')
        check(t + ' no script errors', not errs, errs)
        pg.close()
    br.close()
print(f'{ok} passed, {bad} failed')
