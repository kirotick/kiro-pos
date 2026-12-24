# Online bill payments with PhonePe (24 Dec 2026). The app runs against a fake Supabase sign-in library and a fake KIRO
# payment server "phonepe" that answers like the real Edge Function (kiro-database 0015).
# Run: python3 tests/test_phonepe_pay.py $PWD/../app/index.html
import sys, os, json
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kiro_setup import link_as_owner, setup_shop
F = 'file://' + (sys.argv[1] if len(sys.argv) > 1 else 'app/index.html')
K = 'window.__kiro'; ok = bad = 0
# Made-up test values, built at run time (not secrets; this keeps the secret scanner quiet).
SECRET = 'pp-test-' + 'x' * 12; HOOKPW = 'hook-' + 'y' * 10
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
URL = 'https://mercury-uat.phonepe.com/transact/uat_v2?token=' + 'T' * 40 + '_'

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
                if body.get('client_secret') != SECRET: return send(400, {'error': 'PhonePe did not accept these keys. Check the Client ID, Client Version, Client Secret and Test/Live.'})
                pg.evaluate("window.__fake.conn = { provider: 'phonepe', key_id: 'TESTCLIENT_KIRO', mode: 'test', client_version: 1, connected_at: '2026-12-24' }")
                return send(200, {'provider': 'phonepe', 'client_id': body['client_id'], 'mode': 'test', 'webhook_url': 'x'})
            if a == 'create':
                server['n'] += 1; pid = f'00000000-0000-4000-8000-00000000000{server["n"]}'
                server['pays'][pid] = {'amount': body['amount_paise'], 'status': 'created'}
                return send(200, {'id': pid, 'provider': 'phonepe', 'status': 'created', 'amount_paise': body['amount_paise'], 'short_url': URL + str(server['n']), 'mode': 'test', 'expires_at': '2026-12-24T10:15:00Z'})
            if a in ('status', 'cancel'):
                l = server['pays'][body['id']]
                if a == 'status' and l['status'] == 'created': l['status'] = server['next']
                r = {'id': body['id'], 'provider': 'phonepe', 'status': l['status'], 'amount_paise': l['amount'], 'mode': 'test'}
                if a == 'cancel' and l['status'] == 'created': r['cannot_cancel'] = True
                if l['status'] == 'paid': r.update(payment_id='OM2412241000000' + str(server['n']), method='upi')
                return send(200, r)
            return send(400, {'error': 'Unknown action.'})
        pg.route('**/functions/v1/phonepe', fn)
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
        check(t + ' owner chooses Razorpay or PhonePe', pg.locator('[data-act=olpPick][data-arg=phonepe]').count() == 1 and pg.locator('[data-act=olpPick][data-arg=razorpay]').count() == 1)
        click(pg, '[data-act=olpPick][data-arg=phonepe]')
        check(t + ' PhonePe form: Client ID, Version, Secret (hidden), Test/Live, webhook user + password (hidden)',
              all(pg.locator('#' + i).count() == 1 for i in ('olp-pp-id', 'olp-pp-ver', 'olp-pp-secret', 'olp-pp-mode', 'olp-pp-wu', 'olp-pp-wp'))
              and pg.locator('#olp-pp-secret').get_attribute('type') == 'password' and pg.locator('#olp-pp-wp').get_attribute('type') == 'password')
        check(t + ' starts on Test (UAT)', pg.input_value('#olp-pp-mode') == 'test')
        sub = '.sheet form[data-submit=olpConnectPP] button[type=submit]'
        before = len(server['calls'])
        pg.fill('#olp-pp-id', 'a b'); click(pg, sub)
        check(t + ' MUST REFUSE: bad Client ID (never sent)', len(server['calls']) == before and 'Client ID' in pg.inner_text('.sheet'))
        pg.fill('#olp-pp-id', 'TESTCLIENT_KIRO'); pg.fill('#olp-pp-secret', SECRET); pg.fill('#olp-pp-wu', 'kirohook'); pg.fill('#olp-pp-wp', 'short'); click(pg, sub)
        check(t + ' MUST REFUSE: weak webhook password (never sent)', len(server['calls']) == before and 'at least 10' in pg.inner_text('.sheet'))
        pg.fill('#olp-pp-wp', HOOKPW); pg.fill('#olp-pp-secret', 'wrong-secret-0000'); click(pg, sub, 600)
        check(t + ' MUST REFUSE: keys PhonePe rejects, plain words', 'did not accept these keys' in pg.inner_text('.sheet'))
        check(t + ' after a wrong key the typed Client ID and webhook username stay; secrets are cleared', pg.input_value('#olp-pp-id') == 'TESTCLIENT_KIRO'
              and pg.input_value('#olp-pp-wu') == 'kirohook' and pg.input_value('#olp-pp-secret') == '' and pg.input_value('#olp-pp-wp') == '')
        pg.fill('#olp-pp-secret', SECRET); pg.fill('#olp-pp-wp', HOOKPW); click(pg, sub, 800)
        sent = server['calls'][-1][0]
        check(t + ' connect sends whole-number Client Version and Test mode', sent.get('client_version') == 1 and sent.get('mode') == 'test' and sent.get('webhook_username') == 'kirohook', sent)
        pg.wait_for_timeout(500); sheet = pg.inner_text('.sheet') if pg.locator('.sheet').count() else '(no sheet) ' + J(pg, f"{K}.UI.screen") + ' ' + pg.inner_text('body')[:200]
        check(t + ' connected: "PhonePe connected · Test mode"', 'PhonePe connected · Test mode' in sheet, sheet[:300])
        check(t + ' shows the webhook URL to paste in PhonePe, with the events to tick', pg.input_value('#olp-hook').endswith('/functions/v1/phonepe?webhook=' + CID)
              and 'checkout.order.completed' in sheet and 'checkout.order.failed' in sheet)
        pg.screenshot(path=f'/tmp/pp-connected-{w}.png', full_page=False)
        check(t + ' QR-linked phone has no Sign out here (it would unlink the phone)', pg.locator('.sheet [data-act=olpSignOut]').count() == 0)
        cfg = J(pg, f"{K}.S.settings.onlinePay")
        check(t + ' this phone remembers PhonePe + shop, not the secret', cfg and cfg.get('provider') == 'phonepe' and cfg.get('connected'))
        st = J(pg, f"JSON.stringify({K}.S)") + J(pg, "JSON.stringify(localStorage)")
        check(t + ' Client Secret and webhook password are not kept on the phone', SECRET not in st and HOOKPW not in st)
        J(pg, f"{K}.closeSheet ? {K}.closeSheet() : document.querySelector('[data-act=closeSheet]').click()"); pg.wait_for_timeout(200)

        # ----- a bill paid with PhonePe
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
        check(t + ' Collect → Online says PhonePe', 'PhonePe' in pg.inner_text('main, body'))
        click(pg, '[data-act=olpCreate]', 700)
        sent = server['calls'][-1][0]
        check(t + ' request goes to the PhonePe server: this bill, whole paise', sent.get('action') == 'create' and sent.get('bill_ref') == oid and isinstance(sent.get('amount_paise'), int), sent)
        check(t + ' nothing sent to the Razorpay server', not server['rz'])
        pg.screenshot(path=f'/tmp/pp-qr-{w}.png')
        qr = J(pg, "(()=>{const s=document.querySelector('#olp-qr svg');return s?s.getAttribute('data-qr'):''})()")
        check(t + ' QR is PhonePe\'s payment page, exactly as given', qr == URL + '1', qr)
        check(t + ' no Cancel button (PhonePe cannot cancel); says when it closes', pg.locator('[data-act=olpCancel]').count() == 0 and 'cannot be cancelled' in pg.inner_text('body'))
        check(t + ' pending QR saved on the bill as PhonePe', J(pg, f"{K}.S.orders.find(x=>x.id==='{oid}').olp.gw") == 'phonepe')
        server['next'] = 'created'; click(pg, '[data-act=olpCheck]', 700)
        check(t + ' MUST REFUSE: PENDING is not paid', J(pg, f"{K}.S.orders.find(x=>x.id==='{oid}').status") != 'paid' and 'Waiting' in pg.inner_text('#olp-status'))
        server['next'] = 'paid'; pg.wait_for_timeout(5500)
        o = J(pg, f"{K}.S.orders.find(x=>x.id==='{oid}')")
        pay = o['payments'][0] if o['payments'] else {}
        check(t + ' customer paid: bill closes by itself', o['status'] == 'paid' and not o.get('olp'), o['status'])
        check(t + ' payment saved as PhonePe-checked UPI with PhonePe transaction id', pay.get('gateway') == 'phonepe' and pay.get('method') == 'upi' and pay.get('verified') is True and pay.get('ref', '').startswith('OM'), pay)
        check(t + ' every server call carried the device sign-in token', all(h == 'Bearer tok-owner' for _, h in server['calls']))
        # failed payment
        oid2 = bill(); click(pg, '[data-act=payMethod][data-arg=online]'); click(pg, '[data-act=olpCreate]', 700)
        server['next'] = 'failed'; click(pg, '[data-act=olpCheck]', 700)
        o2 = J(pg, f"{K}.S.orders.find(x=>x.id==='{oid2}')")
        check(t + ' FAILED: QR gone, bill still to collect, plain message', o2['status'] != 'paid' and not o2.get('olp') and not o2['payments'] and 'did not go through' in pg.inner_text('body'))
        pg.screenshot(path=f'/tmp/pp-collect-{w}.png')
        check(t + ' no script errors', not errs, errs)
        pg.close()
    br.close()
print(f'{ok} passed, {bad} failed')
