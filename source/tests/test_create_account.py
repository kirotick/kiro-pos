# Log into KIRO (mobile number, username or email) and Create new account -> email code -> plan -> pay with Razorpay
# (owner decisions 28 Dec 2026). Run: python3 tests/test_create_account.py /abs/path/app/index.html
# A stand-in Supabase and a stand-in "account" server function answer like the real ones (their rules have their own
# tests in kiro-database: A0_self_signup_tests.sql and functions/tests/account.test.ts).
import sys, json
from playwright.sync_api import sync_playwright
F = 'file://' + sys.argv[1]; K = 'window.__kiro'; ok = bad = 0
def check(n, c, x=''):
    global ok, bad
    if c: ok += 1; print('PASS', n)
    else: bad += 1; print('FAIL', n, x)
def J(pg, c): return pg.evaluate(c)
CO = 'bbbbbbbb-0000-0000-0000-000000000001'
FAKE = r"""
window.__calls = []; window.__st = window.__st || { company_id: null };
window.__paid = window.__paid || false; window.__checks = 0;
(function () {
  var c = function (n, a) { window.__calls.push([n, a === undefined ? null : JSON.parse(JSON.stringify(a))]); };
  var ok = function (d) { return Promise.resolve({ data: d, error: null }); };
  var Q = { base_paise: 1499900, gst_paise: 269982, total_paise: 1769882 };
  var client = {
    auth: {
      signUp: function (a) { c('signUp', { email: a.email, len: a.password.length, name: a.options && a.options.data && a.options.data.name });
        if (a.email === 'taken@shop.in') return ok({ user: { identities: [] } }); return ok({ user: { identities: [{}] } }); },
      signInWithOtp: function (a) { c('otp', a); return ok({}); },
      verifyOtp: function (a) { c('verify', a); return Promise.resolve(a.token === '55667788' ? { data: { session: {} }, error: null } : { data: {}, error: { message: 'Token has expired or is invalid' } }); },
      resend: function (a) { c('resend', a); return ok({}); },
      signInWithPassword: function (a) { c('signIn', a.email); return Promise.resolve(a.password === 'Right-pass9' ? { data: { session: {} }, error: null } : { data: {}, error: { message: 'Invalid login credentials' } }); },
      setSession: function (a) { c('setSession', a); return ok({ session: {} }); },
      signOut: function () { c('signOut'); return ok({}); },
      getSession: function () { return ok({ session: { access_token: 'user-tok', user: {} } }); },
      onAuthStateChange: function () { return { data: { subscription: { unsubscribe: function () {} } } }; },
      resetPasswordForEmail: function () { return ok({}); }
    },
    rpc: function (n, a) {
      c(n, a);
      if (n === 'signup_create_shop') { window.__st = { company_id: '""" + CO + r"""', shop_no: 'KR-IN-00077', shop_name: a.p.shop_name, status: 'incomplete', active: false, quote: Q }; return ok({ company_id: '""" + CO + r"""', shop_no: 'KR-IN-00077' }); }
      if (n === 'signup_status') return ok(Object.assign({ quote: Q }, window.__st, window.__paid ? { status: 'active', active: true } : {}));
      if (n === 'my_shop') return ok(window.__st.company_id ? { company: { id: window.__st.company_id, name: window.__st.shop_name, shop_no: window.__st.shop_no }, role: 'owner' } : null);
      if (n === 'pos_pull') return ok({ rows: [], next: null, more: false });
      return ok(null);
    },
    from: function () { var q = { select: function () { return q; }, eq: function () { return q; }, single: function () { return ok({ name: 'Meera Bakes', country_code: 'IN', outlet_type: 'bakery', shop_no: 'KR-IN-00077' }); } }; return q; }
  };
  window.supabase = { createClient: function () { return client; } };
  window.__kiroOpen = function (u) { c('open', u); };
  window.__kiroAccountFn = function (b, tok) {
    c('account', { body: b, tok: tok || null });
    if (b.action === 'mobile_login') {
      if (b.mobile === '9876543210' && b.password === 'Right-pass9') return Promise.resolve({ status: 200, json: { ok: true, access_token: 'acc-1', refresh_token: 'ref-1' } });
      return Promise.resolve({ status: 401, json: { error: 'The mobile number or password is wrong.' } });
    }
    if (b.action === 'pay_start') return Promise.resolve({ status: 200, json: { short_url: 'https://rzp.io/i/kiro77', amount_paise: 1769882 } });
    if (b.action === 'pay_check') { window.__checks++; if (window.__rzPaid) window.__paid = true; return Promise.resolve({ status: 200, json: { status: window.__paid ? 'paid' : 'waiting' } }); }
    return Promise.resolve({ status: 400, json: { error: 'Request is not valid.' } });
  };
})();
"""
def fresh(br, vp, st=None, paid=False, url=F, rz=False):
    ctx = br.new_context(**vp); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script('window.__st=' + json.dumps(st or {'company_id': None}) + ';window.__paid=' + ('true' if paid else 'false') + ';window.__rzPaid=' + ('true' if rz else 'false') + ';' + FAKE)
    pg.goto(url); pg.wait_for_timeout(900)
    return ctx, pg, errs
def err(pg): return pg.inner_text('#si-err') if pg.locator('#si-err').count() else ''
def calls(pg, n): return [x for x in J(pg, 'window.__calls') if x[0] == n]
def acct(pg, action): return [x[1] for x in calls(pg, 'account') if x[1]['body'].get('action') == action]
def sub(pg, name): pg.locator(f'form[data-submit={name}] button[type=submit]').click(); pg.wait_for_timeout(700)
def fill_new(pg, name='Meera', shop='Meera Bakes', mobile='+91 98765 43210', email='Meera@Shop.in', pw='Bakes2027x', typ='bakery'):
    pg.fill('#nw-name', name); pg.fill('#nw-shop', shop); pg.select_option('#nw-type', typ); pg.fill('#nw-mobile', mobile); pg.fill('#nw-email', email); pg.fill('#nw-pass', pw)
SHOP_ST = {'company_id': CO, 'shop_no': 'KR-IN-00077', 'shop_name': 'Meera Bakes', 'status': 'incomplete', 'active': False}

with sync_playwright() as p:
    br = p.chromium.launch()
    for vp, t in [(p.devices['iPhone 13'], '[phone]'), ({'viewport': {'width': 1440, 'height': 900}}, '[computer]')]:
        # ---------- the screen ----------
        ctx, pg, errs = fresh(br, vp)
        check(t + ' Log into KIRO: one box, password, Log in, Forgot password, Create new account',
              'Welcome back' in pg.inner_text('#si-card h1') and pg.get_attribute('#si-who', 'placeholder') == 'Enter mobile, email or username'
              and pg.get_attribute('#si-pass', 'placeholder') == 'Enter password' and pg.locator('[data-act=siForgotOpen]').count() == 1 and pg.locator('[data-act=siCreateOpen]').count() == 1)
        check(t + ' follows the device theme (light here), no colour dots', J(pg, "document.documentElement.getAttribute('data-login-look')") == 'light' and pg.locator('.si-look').count() == 0)
        check(t + ' every field has a visible label', pg.locator('label[for=si-who]').inner_text() == 'Mobile, email or username' and pg.locator('label[for=si-pass]').inner_text() == 'Password')
        pg.click('[data-act=siShowPw]'); pg.wait_for_timeout(100)
        check(t + ' Show shows the password, and says Hide', pg.get_attribute('#si-pass', 'type') == 'text' and pg.inner_text('.si-show') == 'Hide')
        pg.click('[data-act=siShowPw]')
        check(t + ' the page does not scroll sideways', J(pg, 'document.documentElement.scrollWidth <= innerWidth'))
        # ---------- mobile number + password ----------
        pg.fill('#si-who', '12345'); pg.fill('#si-pass', 'x'); sub(pg, 'siLogin')
        check(t + ' MUST REFUSE: a short number asks for 10 digits (nothing sent)', '10-digit' in err(pg) and not acct(pg, 'mobile_login'), err(pg))
        check(t + ' the message is under the mobile field, which is marked wrong', pg.get_attribute('#si-who', 'aria-invalid') == 'true' and pg.locator('.si-ic.bad #si-who').count() == 1)
        pg.fill('#si-who', '+91 98765 43210'); pg.fill('#si-pass', 'nope'); sub(pg, 'siLogin')
        check(t + ' wrong password: the server\'s plain words', 'mobile number or password is wrong' in err(pg) and acct(pg, 'mobile_login')[-1]['body'] == {'action': 'mobile_login', 'mobile': '9876543210', 'password': 'nope'}, err(pg))
        check(t + ' no session is used after a wrong password', not calls(pg, 'setSession'))
        check(t + ' wrong password: both fields red and the Login failed box', pg.locator('.si-ic.bad').count() == 2 and 'Login failed' in pg.inner_text('.si-banner'))
        # ---------- OTP ----------
        pg.click('[data-act=siMode][data-arg=otp]'); pg.wait_for_timeout(200)
        check(t + ' OTP tab: Send OTP, no boxes until sent', pg.locator('[data-act=siOtpSend]').count() == 1 and pg.locator('#si-otp').count() == 0)
        pg.fill('#si-who', '9876543210'); pg.click('[data-act=siOtpSend]'); pg.wait_for_timeout(300)
        check(t + ' OTP to a mobile: says SMS is coming soon (nothing sent)', 'SMS is coming soon' in err(pg) and not calls(pg, 'otp'), err(pg))
        pg.fill('#si-who', 'Meera@Shop.in'); pg.click('[data-act=siOtpSend]'); pg.wait_for_timeout(500)
        check(t + ' OTP to an email: sent, never makes a new account', calls(pg, 'otp')[-1][1] == {'email': 'meera@shop.in', 'options': {'shouldCreateUser': False}}, calls(pg, 'otp')[-1:])
        check(t + ' 6 boxes and a 1-minute wait before Resend', pg.locator('.si-box').count() == 6 and '1:00' in pg.inner_text('#si-otp-st') and pg.locator('[data-act=siOtpSend][disabled]').count() == 1)
        pg.locator('#si-otp').type('1234'); pg.locator('form[data-submit=siOtpVerify] button[type=submit]').click(); pg.wait_for_timeout(300)
        check(t + ' MUST REFUSE: a short OTP', '6-digit' in err(pg) and not calls(pg, 'verify'))
        pg.locator('#si-otp').fill('998877'); pg.wait_for_timeout(100)
        check(t + ' the boxes show the typed digits', pg.locator('.si-box').nth(5).inner_text() == '7')
        pg.locator('form[data-submit=siOtpVerify] button[type=submit]').click(); pg.wait_for_timeout(500)
        check(t + ' Verify checks the email OTP', calls(pg, 'verify')[-1][1] == {'email': 'meera@shop.in', 'token': '998877', 'type': 'email'})
        check(t + ' no errors', not errs, errs[:2]); ctx.close()

        ctx, pg, errs = fresh(br, vp, {'company_id': CO, 'shop_no': 'KR-IN-00077', 'shop_name': 'Meera Bakes', 'status': 'active', 'active': True})
        pg.fill('#si-who', '098765 43210'); pg.fill('#si-pass', 'Right-pass9'); sub(pg, 'siLogin'); pg.wait_for_timeout(600)
        check(t + ' mobile + right password: the session from the server is used', calls(pg, 'setSession') and calls(pg, 'setSession')[-1][1] == {'access_token': 'acc-1', 'refresh_token': 'ref-1'})
        check(t + ' a paid shop opens as usual (owner sets it up here)', J(pg, f"{K}.UI.screen") in ('setup', 'signup'), J(pg, f"{K}.UI.screen"))
        check(t + ' no errors (mobile)', not errs, errs[:2]); ctx.close()
        dctx = br.new_context(**vp, color_scheme='dark'); dpg = dctx.new_page(); dpg.goto(F); dpg.wait_for_timeout(900)
        check(t + ' a device in dark mode gets the dark log-in', J(dpg, "document.documentElement.getAttribute('data-login-look')") == 'dark'); dctx.close()

        # ---------- Create new account ----------
        ctx, pg, errs = fresh(br, vp)
        pg.locator('[data-act=siCreateOpen]').click(); pg.wait_for_timeout(300)
        check(t + ' Create new account asks name, shop, type, mobile, email, password', all(pg.locator('#' + i).count() == 1 for i in ('nw-name', 'nw-shop', 'nw-type', 'nw-mobile', 'nw-email', 'nw-pass')))
        sub(pg, 'siCreate')
        check(t + ' MUST REFUSE: empty: asks for the name first', 'Type your name' in err(pg) and not calls(pg, 'signUp'))
        fill_new(pg, mobile='5555'); sub(pg, 'siCreate')
        check(t + ' MUST REFUSE: a mobile that is not 10 digits', '10-digit' in err(pg) and not calls(pg, 'signUp'))
        fill_new(pg, pw='short'); sub(pg, 'siCreate')
        check(t + ' MUST REFUSE: a weak password', '8 characters' in err(pg) and not calls(pg, 'signUp'))
        fill_new(pg, email='taken@shop.in'); sub(pg, 'siCreate')
        check(t + ' an email that already has an account: says Log in or Forgot password', 'already has a KIRO account' in err(pg), err(pg))
        fill_new(pg); sub(pg, 'siCreate')
        check(t + ' the account is made with the email in small letters (password never kept)', calls(pg, 'signUp')[-1][1] == {'email': 'meera@shop.in', 'len': 10, 'name': 'Meera'} and 'Bakes2027x' not in json.dumps(J(pg, 'window.__calls')), calls(pg, 'signUp')[-1:])
        check(t + ' next: the 8-digit code from the email', pg.locator('form[data-submit=siConfirm]').count() == 1 and 'meera@shop.in' in pg.inner_text('#si-card'))
        pg.locator('[data-act=siResendSignup]').click(); pg.wait_for_timeout(300)
        check(t + ' Send a new code', calls(pg, 'resend')[-1][1] == {'type': 'signup', 'email': 'meera@shop.in'})
        pg.fill('#si-code', '11112222'); sub(pg, 'siConfirm')
        check(t + ' MUST REFUSE: a wrong code, plain words', 'wrong or has expired' in err(pg) and not calls(pg, 'signup_create_shop'))
        pg.fill('#si-code', '5566 7788'); sub(pg, 'siConfirm')
        check(t + ' right code: confirmed as a sign-up code', calls(pg, 'verify')[-1][1] == {'email': 'meera@shop.in', 'token': '55667788', 'type': 'signup'})
        check(t + ' the shop is saved with the typed details (mobile cleaned)', calls(pg, 'signup_create_shop')[-1][1] == {'p': {'owner_name': 'Meera', 'shop_name': 'Meera Bakes', 'mobile': '9876543210', 'outlet_type': 'bakery'}}, calls(pg, 'signup_create_shop')[-1:])
        card = pg.inner_text('#si-card')
        check(t + ' the plan: 14,999 + GST 2,699.82 = 17,698.82', '\u20b914,999.00' in card and '\u20b92,699.82' in card and '\u20b917,698.82' in card and 'KR-IN-00077' in card, card[:300])
        check(t + ' the shop is NOT open before paying', J(pg, f"{K}.UI.screen") == 'welcome' and not J(pg, f"!!{K}.S.settings"))
        pg.locator('[data-act=siPay]').click(); pg.wait_for_timeout(500)
        check(t + ' Pay: asks the server with the owner\'s own sign-in, opens Razorpay', acct(pg, 'pay_start')[-1] == {'body': {'action': 'pay_start'}, 'tok': 'user-tok'} and calls(pg, 'open')[-1][1] == 'https://rzp.io/i/kiro77')
        check(t + ' I have paid appears', pg.locator('[data-act=siPaid]').count() == 1)
        pg.locator('[data-act=siPaid]').click(); pg.wait_for_timeout(500)
        check(t + ' not confirmed yet: says wait, shop still closed', 'not confirmed' in err(pg) and not J(pg, f"!!{K}.S.settings"), err(pg))
        J(pg, 'window.__paid = true'); pg.locator('[data-act=siPaid]').click(); pg.wait_for_timeout(1200)
        check(t + ' paid: the shop opens (owner sets it up)', J(pg, f"{K}.UI.screen") in ('setup', 'signup'), J(pg, f"{K}.UI.screen"))
        check(t + ' no errors (create)', not errs, errs[:2]); ctx.close()

        # ---------- an unpaid owner logs in later ----------
        ctx, pg, errs = fresh(br, vp, SHOP_ST)
        pg.fill('#si-who', 'meera@shop.in'); pg.fill('#si-pass', 'Right-pass9'); sub(pg, 'siLogin')
        check(t + ' MUST REFUSE: an unpaid shop shows the plan, never the shop', pg.locator('[data-act=siPay]').count() == 1 and not J(pg, f"!!{K}.S.settings"))
        # a discount from the KIRO team: the normal total crossed out and the saving, all from the server
        J(pg, "window.__st.quote = {base_paise: 1199920, gst_paise: 215986, total_paise: 1415906, list_paise: 1499900, list_total_paise: 1769882, discount_paise: 299980, offer: {kind: 'percent', value: 20, ends_at: '2027-01-28T00:00:00Z'}}")
        pg.locator('[data-act=siLogout]').click(); pg.wait_for_timeout(300)
        pg.fill('#si-who', 'meera@shop.in'); pg.fill('#si-pass', 'Right-pass9'); sub(pg, 'siLogin'); pg.wait_for_timeout(300)
        card = pg.inner_text('#si-card')
        check(t + ' discount: normal total crossed out, the saving, the new total and the end date', '\u20b917,698.82' in card and 'You save \u20b93,539.76' in card and '\u20b914,159.06' in card and 'offer till' in card, card[:600].replace(chr(10),' | '))
        pg.locator('[data-act=siLogout]').click(); pg.wait_for_timeout(400)
        check(t + ' Log out goes back to the log-in box', calls(pg, 'signOut') and pg.locator('form[data-submit=siLogin]').count() == 1)
        check(t + ' no errors (unpaid)', not errs, errs[:2]); ctx.close()

        # ---------- a confirmed account whose shop was never saved ----------
        ctx, pg, errs = fresh(br, vp, {'company_id': None})
        pg.fill('#si-who', 'meera@shop.in'); pg.fill('#si-pass', 'Right-pass9'); sub(pg, 'siLogin')
        check(t + ' account with no shop yet: asks for the shop (no email or password again)', pg.locator('form[data-submit=siShop]').count() == 1 and pg.locator('#nw-email').count() == 0)
        pg.fill('#nw-name', 'Meera'); pg.fill('#nw-shop', 'Meera Bakes'); pg.fill('#nw-mobile', '9876543210'); sub(pg, 'siShop')
        check(t + ' then the plan', calls(pg, 'signup_create_shop') and pg.locator('[data-act=siPay]').count() == 1)
        check(t + ' no errors (shop later)', not errs, errs[:2]); ctx.close()

        # ---------- back from Razorpay ----------
        ctx, pg, errs = fresh(br, vp, SHOP_ST, paid=True, url=F + '?kiropay=done'); pg.wait_for_timeout(1500)
        check(t + ' back from Razorpay, webhook already in: the shop opens', J(pg, f"{K}.UI.screen") in ('setup', 'signup'), J(pg, f"{K}.UI.screen"))
        ctx.close()
        ctx, pg, errs = fresh(br, vp, SHOP_ST, rz=True, url=F + '?kiropay=done'); pg.wait_for_timeout(1800)
        check(t + ' back from Razorpay, webhook late: the app asks Razorpay itself, then the shop opens', acct(pg, 'pay_check') and J(pg, f"{K}.UI.screen") in ('setup', 'signup'), (acct(pg, 'pay_check'), J(pg, f"{K}.UI.screen")))
        check(t + ' the address is cleaned (no ?kiropay left)', 'kiropay' not in pg.url)
        check(t + ' no errors (return)', not errs, errs[:2]); ctx.close()
    br.close()
print(f'\n{ok} passed, {bad} failed'); sys.exit(1 if bad else 0)
