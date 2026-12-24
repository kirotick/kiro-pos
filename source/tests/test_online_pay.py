# Online payments with Razorpay (15 Dec 2026). The app is tested against a fake Supabase sign-in library and a fake
# KIRO payment server that answers like the real Edge Function. Run: python3 tests/test_online_pay.py $PWD/dist/index.html
import sys, json
from playwright.sync_api import sync_playwright
import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kiro_setup import link_as_owner, setup_shop
F = 'file://' + (sys.argv[1] if len(sys.argv) > 1 else 'app/index.html')
K = 'window.__kiro'; ok = bad = 0
SECRET = 'abcdefghijklmnopqrstuvwx'
def check(n, c, x=''):
    global ok, bad
    if c: ok += 1; print('PASS', n)
    else: bad += 1; print('FAIL', n, str(x)[:300])
def J(pg, c): return pg.evaluate(c)
def click(pg, sel, wait=300): pg.evaluate(f"document.querySelector({sel!r}).click()"); pg.wait_for_timeout(wait)

FAKE_SUPABASE = """
window.__fake = { session: null, hasShop: false, calls: [] };
window.supabase = { createClient: function (url, key, opts) {
  var f = window.__fake;
  var ok = function (d) { return Promise.resolve({ data: d, error: null }); };
  return {
    auth: {
      getSession: function () { return ok({ session: f.session }); },
      signInWithPassword: function (c) { f.calls.push(['signIn', c.email]);
        if (c.password !== 'goodpass123') return Promise.resolve({ data: {}, error: { message: 'Invalid login credentials' } });
        f.session = { access_token: 'tok-owner', user: { email: c.email } }; return ok({ session: f.session }); },
      signUp: function (c) { return ok({ session: null }); },
      signOut: function () { f.session = null; return ok({}); }
    },
    rpc: function (name, args) { f.calls.push(['rpc', name]);
      if (name === 'claim_staff') return ok(0);
      if (name === 'my_shop' || name === 'my_account') return ok(f.hasShop ? { company: { id: 'aaaaaaaa-0000-0000-0000-000000000001', name: 'S' }, role: 'owner', plan: 'pro', status: 'trial' } : null);
      if (name === 'create_company_v2') { f.hasShop = true; f.calls.push(['shop', JSON.stringify(args)]); return ok({ company_id: 'aaaaaaaa-0000-0000-0000-000000000001' }); }
      return ok(null); },
    from: function (t) { var q = { select: function () { return q; }, eq: function () { return q; },
      maybeSingle: function () { return ok(f.connected ? { key_id: 'rzp_test_ABCDEFGHIJKLMN', mode: 'test', connected_at: '2026-12-15' } : null); } }; return q; }
  };
} };
"""

with sync_playwright() as p:
    br = p.chromium.launch()
    for w in (390, 1180):
        t = f'[{w}]'
        server = {'links': {}, 'next': 'created', 'calls': [], 'n': 0, 'createFail': False}
        pg = br.new_page(viewport={'width': w, 'height': 860}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.add_init_script(FAKE_SUPABASE)
        link_as_owner(pg)   # only the KIRO team creates shops (0014): this phone was linked as the owner by the KIRO QR
        def fn(route, request):
            body = json.loads(request.post_data or '{}'); server['calls'].append((body, request.headers.get('authorization')))
            def send(st, j): route.fulfill(status=st, content_type='application/json', body=json.dumps(j))
            a = body.get('action')
            if request.headers.get('authorization') != 'Bearer tok-owner': return send(401, {'error': 'Sign in again'})
            if a == 'connect':
                if body.get('key_secret') != SECRET: return send(400, {'error': 'Razorpay did not accept these keys. Check the Key ID and Key Secret.'})
                pg.evaluate("window.__fake.connected = true"); return send(200, {'key_id': body['key_id'], 'mode': 'test'})
            if a == 'create':
                if server['createFail']: return send(409, {'error': 'Razorpay is not connected for this shop.'})
                server['n'] += 1; pid = f'00000000-0000-4000-8000-00000000000{server["n"]}'
                server['links'][pid] = {'amount': body['amount_paise'], 'status': 'created'}
                return send(200, {'id': pid, 'status': 'created', 'amount_paise': body['amount_paise'], 'short_url': f'https://rzp.io/i/test{server["n"]}', 'mode': 'test'})
            if a in ('status', 'cancel'):
                l = server['links'][body['id']]
                if a == 'cancel' and l['status'] == 'created': l['status'] = 'cancelled'
                elif a == 'status' and l['status'] == 'created': l['status'] = server['next']
                r = {'id': body['id'], 'status': l['status'], 'amount_paise': l['amount'], 'mode': 'test'}
                if l['status'] == 'paid': r.update(payment_id='pay_TEST00000' + str(server['n']), method='upi')
                return send(200, r)
            return send(400, {'error': 'Unknown action.'})
        pg.route('**/functions/v1/razorpay', fn)
        pg.goto(F); pg.wait_for_timeout(700)
        setup_shop(pg)
        J(pg, f"window.print=()=>0;{K}.S.settings.reviewFirst=false;{K}.S.settings.pay.upiId='shop@okaxis';{K}.S.settings.plan={{code:'pro',since:new Date().toISOString()}};0")

        # ----- Settings
        J(pg, f"{K}.go('msettings')"); pg.wait_for_timeout(400)
        lab = J(pg, "(()=>{const b=document.querySelector('[data-act=onlinePay]');return b?b.textContent:''})()").replace('\n', ' ')
        check(t + ' Settings has "Online payments"' + (' shown Off' if w < 700 else ''), ('Online' in lab) and (w >= 700 or 'Off' in lab), lab)
        check(t + ' not connected yet on a new device', not J(pg, f"{K}.S.settings.onlinePay"))
        click(pg, '[data-act=onlinePay]', 500)
        check(t + ' opens on sign-in (email + password)', pg.locator('#olp-email').count() == 1 and pg.locator('#olp-pass').count() == 1)
        pg.fill('#olp-email', 'owner@shop.in'); pg.fill('#olp-pass', 'wrongpass99'); click(pg, '.sheet form[data-submit=olpSignIn] button[type=submit]', 500)
        check(t + ' MUST REFUSE: wrong password, plain words', 'Email or password is wrong' in pg.inner_text('.sheet'))
        pg.fill('#olp-email', 'owner@shop.in'); pg.fill('#olp-pass', 'goodpass123'); click(pg, '.sheet form[data-submit=olpSignIn] button[type=submit]', 600)
        check(t + ' signed in, shop not linked yet: points to the KIRO QR (only the KIRO team creates shops)', 'Scan KIRO QR' in pg.inner_text('.sheet') and pg.locator('[data-act=olpJoin]').count() == 1)
        check(t + ' MUST REFUSE: the app never creates a shop itself', not any(c[0] == 'shop' or c[1:] == ['create_company_v2'] for c in J(pg, "window.__fake.calls")))
        J(pg, "window.__fake.hasShop = true"); J(pg, f"{K}.ACT.olpRetry()"); pg.wait_for_timeout(600)
        click(pg, '[data-act=olpPick][data-arg=razorpay]', 200)
        check(t + ' owner sees the Connect Razorpay form', pg.locator('#olp-key').count() == 1 and pg.locator('#olp-secret').get_attribute('type') == 'password')
        before = len(server['calls'])
        pg.fill('#olp-key', 'sk_live_123'); pg.fill('#olp-secret', SECRET); click(pg, '.sheet form[data-submit=olpConnect] button[type=submit]')
        check(t + ' MUST REFUSE: malformed Key ID (never sent)', len(server['calls']) == before and 'rzp_test_' in pg.inner_text('.sheet'))
        pg.fill('#olp-key', 'rzp_test_ABCDEFGHIJKLMN'); pg.fill('#olp-secret', 'wrongwrongwrongwrong'); click(pg, '.sheet form[data-submit=olpConnect] button[type=submit]', 500)
        check(t + ' MUST REFUSE: keys Razorpay rejects, plain words', 'did not accept these keys' in pg.inner_text('.sheet'))
        pg.fill('#olp-key', 'rzp_test_ABCDEFGHIJKLMN'); pg.fill('#olp-secret', SECRET); click(pg, '.sheet form[data-submit=olpConnect] button[type=submit]', 700)
        check(t + ' connected in Test mode', 'Razorpay connected · Test mode' in pg.inner_text('.sheet'), pg.inner_text('.sheet')[:200])
        cfg = J(pg, f"{K}.S.settings.onlinePay")
        check(t + ' this phone remembers connected + shop, not the secret', cfg and cfg.get('connected') and cfg.get('mode') == 'test' and SECRET not in json.dumps(J(pg, f"{K}.S")))
        check(t + ' secret not in browser storage', SECRET not in J(pg, "JSON.stringify(localStorage)"))
        J(pg, f"{K}.closeSheet ? {K}.closeSheet() : document.querySelector('[data-act=closeSheet]').click()"); pg.wait_for_timeout(200)

        # ----- a bill paid online
        def bill():
            J(pg, f"{K}.ACT.newBill()"); pg.wait_for_timeout(300)
            J(pg, "(()=>{const K=window.__kiro;const o=K.S.orders.find(x=>x.id===K.UI.orderId);o.type='takeaway';K.go('order')})()"); pg.wait_for_timeout(300)
            J(pg, "[...document.querySelectorAll('[data-act=addItem]')].find(b=>b.textContent.includes('Curd Rice')).click()"); pg.wait_for_timeout(200)
            oid = J(pg, f"{K}.UI.orderId")
            J(pg, f"{K}.ACT.savePrint()"); pg.wait_for_timeout(400)
            J(pg, f"{K}.UI.orderId='{oid}';{K}.UI.payMethod='upi';{K}.go('collect')"); pg.wait_for_timeout(300)
            return oid
        oid = bill()
        check(t + ' Collect shows the Online button', pg.locator('[data-act=payMethod][data-arg=online]').count() == 1)
        click(pg, '[data-act=payMethod][data-arg=online]')
        due = J(pg, f"(()=>{{const K={K};const o=K.S.orders.find(x=>x.id==='{oid}');return o.snapshot?o.snapshot.total:null}})()")
        click(pg, '[data-act=olpCreate]', 700)
        sent = server['calls'][-1][0]
        check(t + ' QR request: whole paise, this bill, integer amount', sent.get('action') == 'create' and sent.get('bill_ref') == oid and isinstance(sent.get('amount_paise'), int) and sent['amount_paise'] > 0, sent)
        check(t + ' QR shown for the Razorpay link', J(pg, "(()=>{const s=document.querySelector('#olp-qr svg');return s?s.getAttribute('data-qr'):''})()").startswith('https://rzp.io/i/test'))
        check(t + ' pending QR saved on the bill (survives a restart)', bool(J(pg, f"{K}.S.orders.find(x=>x.id==='{oid}').olp")))
        click(pg, '[data-act=payMethod][data-arg=cash]')
        check(t + ' MUST REFUSE: switching to Cash while the QR is out (stays on Online)', pg.locator('#olp-qr').count() == 1 and pg.locator('#cash-in').count() == 0)
        check(t + ' Change this bill is hidden while the QR is out', pg.locator('[data-act=editBillDisc]').count() == 0)
        server['next'] = 'created'; click(pg, '[data-act=olpCheck]', 700)
        check(t + ' MUST REFUSE: not paid yet means not paid', J(pg, f"{K}.S.orders.find(x=>x.id==='{oid}').status") != 'paid' and 'Waiting' in pg.inner_text('#olp-status'))
        server['next'] = 'paid'; pg.wait_for_timeout(5500)
        o = J(pg, f"{K}.S.orders.find(x=>x.id==='{oid}')")
        pay = o['payments'][0] if o['payments'] else {}
        check(t + ' customer paid: bill closes by itself within a few seconds', o['status'] == 'paid' and not o.get('olp'), o['status'])
        check(t + ' payment saved as Razorpay-checked UPI with Razorpay id', pay.get('method') == 'upi' and pay.get('gateway') == 'razorpay' and pay.get('verified') is True and pay.get('ref', '').startswith('pay_') and pay.get('amountPaise') == due, pay)
        check(t + ' Paid screen shown', J(pg, f"{K}.UI.screen") == 'paid')

        # ----- cancel
        oid2 = bill(); click(pg, '[data-act=payMethod][data-arg=online]'); click(pg, '[data-act=olpCreate]', 700)
        server['next'] = 'created'; click(pg, '[data-act=olpCancel]', 700)
        o2 = J(pg, f"{K}.S.orders.find(x=>x.id==='{oid2}')")
        check(t + ' Cancel QR: nothing charged, bill still to collect, QR gone', o2['status'] != 'paid' and not o2.get('olp') and not o2['payments'] and 'Nothing was charged' in pg.inner_text('body'))
        # ----- server refuses
        server['createFail'] = True; click(pg, '[data-act=olpCreate]', 700)
        check(t + ' server refuses: plain message, no QR', not J(pg, f"{K}.S.orders.find(x=>x.id==='{oid2}').olp") and 'not connected' in pg.inner_text('body'))
        server['createFail'] = False
        check(t + ' every server call carried the sign-in token', all(h == 'Bearer tok-owner' for _, h in server['calls']))

        # ----- close day treats Razorpay UPI as already checked
        J(pg, f"{K}.go('closeday')"); pg.wait_for_timeout(300)
        rows = J(pg, "[...document.querySelectorAll('#upi-check .sumrow')].map(r=>r.innerText.replace(/\\s+/g,' '))")
        check(t + ' Close day: Razorpay UPI is not in "UPI to check with your bank" (0 payments)', 'UPI payments 0' in rows, rows)
        check(t + ' no script errors', not errs, errs)
        pg.close()
    br.close()
print(f'{ok} passed, {bad} failed')
