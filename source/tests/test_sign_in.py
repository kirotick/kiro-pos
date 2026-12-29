# One sign-in screen, staff logins and new devices (owner decisions 27 Dec 2026).
# Run: python3 tests/test_sign_in.py /abs/path/app/index.html
# A stand-in Supabase (window.supabase) and staff function answer like the real ones (their rules have their own
# database tests: kiro-database 0025 and functions/tests/staff.test.ts).
import sys, json
from playwright.sync_api import sync_playwright
import os as _o; sys.path.insert(0, _o.path.dirname(_o.path.abspath(__file__))); from kiro_setup import link_as_owner, setup_shop
F = 'file://' + sys.argv[1]; K = 'window.__kiro'; ok = bad = 0
def check(n, c, x=''):
    global ok, bad
    if c: ok += 1; print('PASS', n)
    else: bad += 1; print('FAIL', n, x)
def J(pg, c): return pg.evaluate(c)
CO = 'aaaaaaaa-0000-0000-0000-000000000001'
FAKE = r"""
window.__calls = []; window.__rows = window.__rows || []; window.__shop = window.__shop || null;
(function () {
  var c = function (n, a) { window.__calls.push([n, a === undefined ? null : JSON.parse(JSON.stringify(a))]); };
  var ok = function (d) { return Promise.resolve({ data: d, error: null }); };
  var client = {
    auth: {
      signInWithPassword: function (a) { c('signIn', a.email); return Promise.resolve(a.password === 'Right-pass9' || a.password === 'DEMO-PASS-WORD' || a.password === 'New-pass-2027' ? { data: { session: {} }, error: null } : { data: {}, error: { message: 'Invalid login credentials' } }); },
      verifyOtp: function (a) { c('verify', a); return Promise.resolve(a.token_hash === 'tok-1' || a.token === '48291357' ? { data: { session: {} }, error: null } : { data: {}, error: { message: 'Token has expired or is invalid' } }); },
      resetPasswordForEmail: function (e) { c('reset', e); return ok({}); },
      updateUser: function (a) { c('updateUser', a.password.length); return ok({}); },
      signOut: function () { c('signOut'); return ok({}); },
      getSession: function () { return ok({ session: { user: {} } }); },
      onAuthStateChange: function () { return { data: { subscription: { unsubscribe: function () {} } } }; },
      signInAnonymously: function () { return ok({}); }
    },
    rpc: function (n, a) {
      c(n, a);
      if (n === 'my_shop') return ok(window.__shop);
      if (n === 'my_login_status') return ok({ kind: 'demo', ended: false, expires_at: '2027-01-10T00:00:00Z' });
      if (n === 'pos_pull') return ok({ rows: window.__rows, next: '2026-12-27T00:00:01Z', more: false });
      if (n === 'pos_push') return ok({ applied: (a.p_changes || []).map(function (x) { return { kind: x.kind, id: x.id, version: 1 }; }), conflicts: [], refused: [] });
      if (n === 'staff_logins') return ok(window.__logins || []);
      if (n === 'staff_make_login') { window.__logins = [{ app_id: a.p_app_id, username: 'meena1', role: a.p_role, active: true, locked_until: null }]; return ok({ staff_id: 's1', username: 'meena1', passcode: '384920' }); }
      if (n === 'staff_login_action') { if (a.p_action === 'end') window.__logins = []; else window.__logins = (window.__logins || []).map(function (x) { x.locked_until = null; return x; }); return ok({ ok: true }); }
      return ok(null);
    },
    from: function () { var q = { select: function () { return q; }, eq: function () { return q; }, single: function () { return ok({ name: 'Srujan Cafe', country_code: 'IN', outlet_type: 'restaurant', shop_no: 'KR-IN-00001' }); } }; return q; }
  };
  window.supabase = { createClient: function () { return client; } };
  window.__kiroStaffFn = function (b) {
    c('staffFn', b);
    if (b.username === 'meena1' && b.passcode === '384920') return Promise.resolve({ status: 200, json: { ok: true, token_hash: 'tok-1', company_id: '""" + CO + r"""', shop_no: 'KR-IN-00001', role: 'cashier', name: 'Meena Rao', app_id: 'st-meena', shop_active: true } });
    if (b.username === 'lock1') return Promise.resolve({ status: 423, json: { error: 'Too many wrong passcodes. This login is locked for 15 minutes, or ask the owner to unlock it.' } });
    return Promise.resolve({ status: 401, json: { error: 'The username or passcode is wrong.' } });
  };
})();
"""
def fresh(br, vp, rows=None, shop=None):
    ctx = br.new_context(viewport=vp); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script('window.__rows=' + json.dumps(rows or []) + ';window.__shop=' + json.dumps(shop) + ';' + FAKE)
    pg.goto(F); pg.wait_for_timeout(900)
    return ctx, pg, errs
def sign_in(pg, who, pw):
    pg.fill('#si-who', who); pg.fill('#si-pass', pw); pg.locator('form[data-submit=siLogin] button[type=submit]').click(); pg.wait_for_timeout(900)
def err(pg): return pg.inner_text('#si-err') if pg.locator('#si-err').count() else ''
def calls(pg, n): return [x for x in J(pg, 'window.__calls') if x[0] == n]

with sync_playwright() as p:
    br = p.chromium.launch()
    # ---------- the owner's device: a real shop, turned into the online copy ----------
    octx = br.new_context(viewport={'width': 1440, 'height': 900}); opg = octx.new_page()
    link_as_owner(opg); opg.goto(F); opg.wait_for_timeout(700); setup_shop(opg, 'Srujan Cafe')
    J(opg, f"{K}.S.counters.invoice['A1|2627']=7;0")
    shop = J(opg, f"""(()=>{{const S={K}.S, R=[];let v=1;
      const st=JSON.parse(JSON.stringify(S.settings)); delete st.device; delete st.pin; delete st.theme; delete st.print;
      R.push({{kind:'settings',id:'_',data:{{v:st}},version:1,deleted:false}});
      ['items','categories','tables','areas','taxRates'].forEach(k=>(S[k]||[]).forEach(e=>R.push({{kind:k,id:e.id,data:e,version:1,deleted:false}})));
      R.push({{kind:'counters',id:'_',data:S.counters,version:1,deleted:false}});
      R.push({{kind:'items',id:'gone',data:{{id:'gone',name:'Old dish'}},version:2,deleted:true}});
      return R;}})()""")
    nitems = J(opg, f"{K}.S.items.length")
    octx.close()

    for vp, tag in [({'width': 390, 'height': 844}, 'phone'), ({'width': 1440, 'height': 900}, 'computer')]:
        t = f'[{tag}]'
        ctx, pg, errs = fresh(br, vp, shop)
        # ---------- the first screen ----------
        check(t + ' first screen is Welcome back', pg.locator('form[data-submit=siLogin]').count() == 1 and 'Welcome back' in pg.inner_text('.si-card h1'))
        check(t + ' no Scan KIRO QR, no "I already have an account", no separate demo button', all(pg.locator(f'[data-act={a}]').count() == 0 for a in ('welcomeNew', 'welcomeHave', 'demoOpen')))
        check(t + ' Create new account is under the log-in box (owner 28 Dec 2026)', pg.locator('.si-new-ph [data-act=siCreateOpen]').count() == 1)
        check(t + ' one box for mobile number, username or email', pg.get_attribute('#si-who', 'placeholder') == 'Enter mobile, email or username')
        check(t + ' Forgot password is there', pg.locator('[data-act=siForgotOpen]').count() == 1)
        check(t + ' help and KIRO team stay', pg.locator('[data-act=ktOpen]').count() == 1)
        # ---------- mistakes ----------
        pg.locator('form[data-submit=siLogin] button[type=submit]').click(); pg.wait_for_timeout(200)
        check(t + ' empty: asks for the mobile, email or username', 'email or username' in err(pg))
        sign_in(pg, 'meena1', '12a4')
        check(t + ' staff passcode must be 6 numbers', '6 numbers' in err(pg) and not calls(pg, 'staffFn'))
        sign_in(pg, 'meena1', '111111')
        check(t + ' wrong passcode: plain words from the server', 'wrong' in err(pg) and len(calls(pg, 'staffFn')) == 1, err(pg))
        sign_in(pg, 'lock1', '222222')
        check(t + ' locked login: says so and who can unlock', 'locked for 15 minutes' in err(pg) and 'owner' in err(pg))
        check(t + ' the username stays typed after a mistake', pg.input_value('#si-who') == 'lock1')
        sign_in(pg, 'x', '123456')
        check(t + ' a username that is not one', 'looks like ravi12' in err(pg))
        # ---------- staff on a new device ----------
        sign_in(pg, ' Meena1 ', '384 920'); pg.wait_for_timeout(1200)
        check(t + ' staff sign-in sends username and passcode to the staff function', calls(pg, 'staffFn')[-1][1] == {'username': 'meena1', 'passcode': '384920'}, calls(pg, 'staffFn')[-1:])
        check(t + ' the one-time token becomes a session', any(x[1] == {'token_hash': 'tok-1', 'type': 'magiclink'} for x in calls(pg, 'verify')))
        check(t + ' the shop comes from the online copy', J(pg, f"{K}.S.settings&&{K}.S.settings.shop.name") == 'Srujan Cafe' and J(pg, f"{K}.S.items.length") == nitems, J(pg, f"{K}.S.items.length"))
        check(t + ' a dish deleted online is not brought in', J(pg, f"{K}.S.items.every(i=>i.id!=='gone')"))
        check(t + ' this device gets its own bill series (A1 is taken)', J(pg, f"{K}.S.settings.device.series") == 'A2', J(pg, f"{K}.S.settings.device"))
        check(t + ' bill counters came too, so numbers never repeat', J(pg, f"{K}.S.counters.invoice['A1|2627']") == 7)
        check(t + ' signed in as Meena, cashier', J(pg, f"{K}.UI.user") == {'id': 'st-meena', 'name': 'Meena Rao', 'role': 'cashier'}, J(pg, f"{K}.UI.user"))
        check(t + ' her passcode also unlocks this device (kept as a PIN fingerprint, not as typed)', J(pg, f"(()=>{{const s={K}.S.staff.find(x=>x.id==='st-meena');return !!s&&!!s.hash&&s.hash!=='384920'&&s.loginUser==='meena1'}})()"))
        check(t + ' the device remembers its shop', J(pg, "JSON.parse(localStorage.getItem('kiro-link')).companyId") == CO)
        check(t + ' the screen left Sign in', J(pg, f"{K}.UI.screen") not in ('welcome',), J(pg, f"{K}.UI.screen"))
        check(t + ' no PIN or owner settings were brought in', J(pg, f"{K}.S.settings.pin.hash") is None)
        # ---------- sync now runs on a linked device (fixed 27 Dec 2026) ----------
        J(pg, "window.__kiroSync.reset()"); J(pg, "window.__kiroSync.run()"); pg.wait_for_timeout(1500)
        check(t + ' sync runs with the device\'s own sign-in (pulls the shop)', len(calls(pg, 'pos_pull')) >= 2, len(calls(pg, 'pos_pull')))
        check(t + ' no errors', not errs, errs[:2])
        ctx.close()

        # ---------- owner with email and password, nothing online yet ----------
        ctx, pg, errs = fresh(br, vp, [], {'company': {'id': CO, 'name': 'Srujan Cafe', 'shop_no': 'KR-IN-00001'}, 'role': 'owner'})
        sign_in(pg, 'owner@cafe.in', 'wrong-pass1')
        check(t + ' owner: wrong password points to Forgot password', 'Forgot password' in err(pg))
        sign_in(pg, 'Owner@Cafe.in', 'Right-pass9'); pg.wait_for_timeout(800)
        check(t + ' owner signs in with email (lower case)', calls(pg, 'signIn')[-1][1] == 'owner@cafe.in')
        check(t + ' nothing online yet: the owner sets up the shop here', J(pg, f"{K}.UI.screen") in ('setup', 'signup'), J(pg, f"{K}.UI.screen"))
        check(t + ' no errors (owner)', not errs, errs[:2]); ctx.close()

        # ---------- owner on a second device: the shop comes from online ----------
        ctx, pg, errs = fresh(br, vp, shop, {'company': {'id': CO, 'name': 'Srujan Cafe', 'shop_no': 'KR-IN-00001'}, 'role': 'owner'})
        sign_in(pg, 'owner@cafe.in', 'Right-pass9'); pg.wait_for_timeout(1200)
        check(t + ' owner on a second device: the shop comes from online, signed in as owner', J(pg, f"{K}.S.settings&&{K}.S.settings.shop.name") == 'Srujan Cafe' and J(pg, f"{K}.UI.user.role") == 'owner')
        # ---------- owner report 28 Dec 2026: after signing out, the sign-in screen was empty on this phone ----------
        check(t + ' second device: asks for a PIN right after signing in', J(pg, f"{K}.UI.sheet&&{K}.UI.sheet.name") == 'quickPin', J(pg, f"{K}.UI.sheet&&{K}.UI.sheet.name"))
        J(pg, "document.querySelector('[data-act=closeSheet]').click()"); pg.wait_for_timeout(300)
        J(pg, f"{K}.ACT.signOut()"); pg.wait_for_timeout(600)
        if J(pg, f"{K}.UI.sheet&&{K}.UI.sheet.name"): J(pg, "document.querySelector('.sheet [data-act=confirmYes], .sheet .btn-danger, .sheet .btn-primary').click()"); pg.wait_for_timeout(600)
        check(t + ' signed out with no PIN set: the screen is the Sign in box, never an empty list', J(pg, f"{K}.UI.screen") == 'signin' and pg.locator('form[data-submit=siLogin]').count() == 1 and pg.locator('[data-act=staffPick]').count() == 0, (J(pg, f"{K}.UI.screen"), pg.inner_text('body')[:200]))
        check(t + ' it names the shop, and has Forgot password', 'Srujan Cafe' in pg.inner_text('.si-card') and pg.locator('[data-act=siForgotOpen]').count() == 1)
        check(t + ' no "Back to names" when there are no names', pg.locator('[data-act=siLocal]').count() == 0)
        sign_in(pg, 'owner@cafe.in', 'Right-pass9'); pg.wait_for_timeout(1000)
        check(t + ' the owner signs in again with email, same shop (not mixed)', J(pg, f"{K}.UI.user.role") == 'owner' and J(pg, f"{K}.S.settings.shop.name") == 'Srujan Cafe' and J(pg, f"{K}.UI.screen") != 'signin')
        check(t + ' and is asked for a PIN again', J(pg, f"{K}.UI.sheet&&{K}.UI.sheet.name") == 'quickPin')
        pg.fill('#qp-pin', '4826'); pg.locator('form[data-submit=quickPin] [type=submit]').click(); pg.wait_for_timeout(700)
        check(t + ' the PIN is saved for the owner on this device', J(pg, f"!!{K}.S.staff.find(x=>x.role==='owner').hash"))
        J(pg, f"{K}.ACT.signOut()"); pg.wait_for_timeout(600)
        if J(pg, f"{K}.UI.sheet&&{K}.UI.sheet.name"): J(pg, "document.querySelector('.sheet [data-act=confirmYes], .sheet .btn-danger, .sheet .btn-primary').click()"); pg.wait_for_timeout(600)
        body = pg.inner_text('body')
        check(t + ' with a PIN: the usual sign-in screen, not the online box', pg.locator('form[data-submit=siLogin]').count() == 0 and J(pg, f"{K}.UI.screen") == 'signin', body[:200])
        check(t + ' it is the passcode screen (29 Dec 2026), with "Log in with password"', pg.locator('form[data-submit=dsUnlock]').count() == 1 and pg.locator('[data-act=dsOther]').count() == 1)
        pg.locator('[data-act=dsOther]').first.click(); pg.wait_for_timeout(300)
        check(t + ' that opens the Sign in box with a way back', pg.locator('form[data-submit=siLogin]').count() == 1 and pg.locator('[data-act=siLocal]').count() == 1)
        pg.locator('[data-act=siLocal]').click(); pg.wait_for_timeout(300)
        check(t + ' Back returns to the passcode screen', pg.locator('form[data-submit=siLogin]').count() == 0 and pg.locator('form[data-submit=dsUnlock]').count() == 1)
        check(t + ' no errors (second device)', not errs, errs[:2]); ctx.close()

        # ---------- a login with no shop ----------
        ctx, pg, errs = fresh(br, vp, [], None)
        sign_in(pg, 'new@cafe.in', 'Right-pass9')
        check(t + ' a login with no shop: says Create new account, and signs out', 'Create new account' in err(pg) and calls(pg, 'signOut'))
        ctx.close()

        # ---------- forgot password ----------
        ctx, pg, errs = fresh(br, vp, [], {'company': {'id': CO, 'name': 'Srujan Cafe', 'shop_no': 'KR-IN-00001'}, 'role': 'owner'})
        pg.fill('#si-who', 'owner@cafe.in'); pg.click('[data-act=siForgotOpen]'); pg.wait_for_timeout(200)
        check(t + ' forgot: the email is filled in, staff are told to ask the owner', pg.input_value('#si-email') == 'owner@cafe.in' and 'ask the owner' in pg.inner_text('.si-card'))
        pg.locator('form[data-submit=siForgot] button[type=submit]').click(); pg.wait_for_timeout(500)
        check(t + ' forgot: the 6-digit code is emailed', calls(pg, 'reset')[-1][1] == 'owner@cafe.in' and '6-digit code' in pg.inner_text('.si-card'))
        pg.fill('#si-code', '48291357'); pg.fill('#si-new', 'short'); pg.fill('#si-new2', 'short'); pg.locator('form[data-submit=siReset] button[type=submit]').click(); pg.wait_for_timeout(200)
        check(t + ' forgot: a weak new password is refused', '8 characters' in err(pg), err(pg))
        check(t + ' forgot: the typed code is kept after a mistake', pg.input_value('#si-code') == '48291357')
        pg.fill('#si-new', 'New-pass-2027'); pg.fill('#si-new2', 'New-pass-2028'); pg.locator('form[data-submit=siReset] button[type=submit]').click(); pg.wait_for_timeout(200)
        check(t + ' forgot: two different passwords are refused', 'not the same' in err(pg))
        pg.fill('#si-code', '11111111'); pg.fill('#si-new', 'New-pass-2027'); pg.fill('#si-new2', 'New-pass-2027'); pg.locator('form[data-submit=siReset] button[type=submit]').click(); pg.wait_for_timeout(500)
        check(t + ' forgot: a wrong code is refused and the password is not changed', 'wrong, used or expired' in err(pg) and not calls(pg, 'updateUser'))
        pg.click('[data-act=siResend]'); pg.wait_for_timeout(300)
        check(t + ' forgot: Send a new code', len(calls(pg, 'reset')) == 2 and 'new code' in pg.inner_text('.si-card'))
        pg.fill('#si-code', '4829 1357'); pg.fill('#si-new', 'New-pass-2027'); pg.fill('#si-new2', 'New-pass-2027'); pg.locator('form[data-submit=siReset] button[type=submit]').click(); pg.wait_for_timeout(900)
        check(t + ' forgot: the right 8-digit code sets the password and signs in', any(x[1] == {'email': 'owner@cafe.in', 'token': '48291357', 'type': 'recovery'} for x in calls(pg, 'verify')) and calls(pg, 'updateUser') and J(pg, f"{K}.UI.screen") != 'welcome', J(pg, f"{K}.UI.screen"))
        check(t + ' no errors (forgot)', not errs, errs[:2]); ctx.close()

        # ---------- demo in the same box ----------
        ctx, pg, errs = fresh(br, vp, [], {'company': {'id': CO, 'name': 'KIRO Demo Cafe', 'shop_no': 'KR-IN-00009'}, 'role': 'owner'})
        sign_in(pg, 'demo4821', 'demo-pass-word'); pg.wait_for_timeout(600)
        check(t + ' demo username signs in to the demo (password in capitals)', calls(pg, 'signIn') and calls(pg, 'signIn')[-1][1] == 'demo4821@demo.kirobill.com' and calls(pg, 'my_login_status'))
        ctx.close()

    # ---------- the owner makes a staff login ----------
    for vp, tag in [({'width': 390, 'height': 844}, 'phone'), ({'width': 1440, 'height': 900}, 'computer')]:
        t = f'[{tag} staff page]'
        ctx = br.new_context(viewport=vp); pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.add_init_script('window.__rows=[];window.__shop=null;' + FAKE)
        link_as_owner(pg); pg.goto(F); pg.wait_for_timeout(700); setup_shop(pg, 'Srujan Cafe')
        J(pg, f"(()=>{{const S={K}.S;S.staff.push({{id:'st-meena',name:'Meena Rao',role:'cashier',salt:'x',hash:'y',joinedOn:'2026-12-01',createdAt:new Date().toISOString()}});{K}.UI.personId='st-meena';{K}.UI.personTab='profile';{K}.go('person')}})()"); pg.wait_for_timeout(600)
        check(t + ' Staff login card with Make login', pg.locator('.sl-card').count() == 1 and pg.locator('[data-act=slMake]').count() == 1, pg.locator('.sl-card').count())
        pg.click('[data-act=slMake]'); pg.wait_for_timeout(600)
        mk = calls(pg, 'staff_make_login')
        check(t + ' Make login asks the server for this person', mk and mk[-1][1] == {'p_company': CO, 'p_app_id': 'st-meena', 'p_name': 'Meena Rao', 'p_role': 'cashier'}, mk)
        check(t + ' username and passcode shown once, big', 'meena1' in pg.inner_text('body') and '384 920' in pg.inner_text('body'))
        check(t + ' Send on WhatsApp carries both', 'Passcode%3A%20384920' in (pg.get_attribute('.sheet a[href*="wa.me"], a[href*="wa.me"]', 'href') or ''))
        check(t + ' the passcode is never saved on the device', '384920' not in J(pg, f"JSON.stringify({K}.S)"))
        check(t + ' the activity log says a login was made', J(pg, f"{K}.S.audit.some(a=>a.action==='Staff login made')"))
        J(pg, "document.querySelector('[data-act=closeSheet]').click()"); pg.wait_for_timeout(300)
        J(pg, f"window.__kiroSignIn.sl.list=null;window.__kiroSignIn.sl.at=0;window.__logins[0].locked_until=new Date(Date.now()+600000).toISOString();{K}.go('person')"); pg.wait_for_timeout(700)
        check(t + ' card shows the username and that it is locked', 'meena1' in pg.inner_text('.sl-card') and 'Locked until' in pg.inner_text('.sl-card'), pg.inner_text('.sl-card') if pg.locator('.sl-card').count() else '')
        pg.click('[data-act=slUnlock]'); pg.wait_for_timeout(600)
        check(t + ' Unlock', calls(pg, 'staff_login_action')[-1][1]['p_action'] == 'unlock' and 'Locked' not in pg.inner_text('.sl-card'))
        pg.click('[data-act=slMake]'); pg.wait_for_timeout(300)
        check(t + ' New passcode asks first (the old one stops working)', 'stops working' in pg.inner_text('body'))
        J(pg, "document.querySelector('[data-act=closeSheet]').click()"); pg.wait_for_timeout(300)
        pg.click('[data-act=slEnd]'); pg.wait_for_timeout(300); J(pg, "document.querySelector('[data-act=confirmYes]').click()"); pg.wait_for_timeout(700)
        check(t + ' End login', calls(pg, 'staff_login_action')[-1][1]['p_action'] == 'end' and pg.locator('[data-act=slMake]').count() == 1 and 'Make login' in pg.inner_text('.sl-card'))
        J(pg, f"{K}.UI.user={{id:'c1',name:'Cash',role:'cashier'}};{K}.go('person')"); pg.wait_for_timeout(300)
        check(t + ' a cashier does not see the login card', pg.locator('.sl-card').count() == 0)
        J(pg, f"{K}.UI.user={{id:'own',name:'Owner',role:'owner'}};{K}.S.staff.push({{id:'own2',name:'Co Owner',role:'owner'}});{K}.UI.personId='own2';{K}.go('person')"); pg.wait_for_timeout(300)
        check(t + ' no staff login for an owner (owners use email)', pg.locator('.sl-card').count() == 0)
        # ---------- a device with a shop never joins another shop (owner report 27 Dec 2026) ----------
        r = J(pg, f"""(async()=>{{const c=window.supabase.createClient();try{{await window.__kiroSignIn.openShop(c,{{company_id:'bbbbbbbb-0000-0000-0000-000000000009',shop_no:'KR-IN-00009',role:'owner',name:'Demo owner',staff_id:null}});return 'opened'}}catch(e){{return e.message}}}})()""")
        check(t + ' MUST REFUSE: a demo (another shop) on a device that has a shop', 'already has' in r and 'private browser window' in r, r)
        check(t + ' the device keeps its own shop link', J(pg, "JSON.parse(localStorage.getItem('kiro-link')).companyId") == CO)
        check(t + ' and signs the other login out', bool(calls(pg, 'signOut')))
        # the monthly owner check explains a demo username instead of saying wrong
        J(pg, f"{K}.UI.user=null;{K}.UI.dsClassic=true;{K}.UI.signinWho='owner';{K}.UI.ownerPwForce=true;{K}.go('signin')"); pg.wait_for_timeout(300)
        if pg.locator('#ow-id').count():
            pg.fill('#ow-id', 'demo5481'); pg.fill('#ow-pass', 'NT9X-FAGK-K6H3'); pg.locator('form[data-submit=ownerSignIn] [type=submit]').click(); pg.wait_for_timeout(300)
        msg = pg.inner_text('#pw-err') if pg.locator('#pw-err').count() else ''
        check(t + ' owner check: a demo username says where to open the demo', 'demo login' in msg and 'private browser window' in msg, msg or pg.inner_text('body')[:200])
        check(t + ' no errors', not errs, errs[:2])
        ctx.close()
    br.close()
print(f'\n{ok} passed, {bad} failed'); sys.exit(1 if bad else 0)
