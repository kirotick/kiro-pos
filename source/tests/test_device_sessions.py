# One log-in for everyone, device limits, passcode every time (owner decisions 29 Dec 2026).
# Run: python3 tests/test_device_sessions.py /abs/path/app/index.html
# The server rules (owner 3 devices, staff 1, owner every 30 days) have their own database tests: kiro-database 0029.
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
      if (n === 'session_claim') { var m = window.__ds || 'ok';
        if (m === 'old') return Promise.resolve({ data: null, error: { code: 'PGRST202', message: 'Could not find the function public.session_claim' } });
        if (m === 'full') return ok({ ok: false, reason: 'too_many', limit: 3, role: 'owner', devices: [
          { device_name: 'Counter iPad', last_seen_at: new Date().toISOString() }, { device_name: 'Home laptop', last_seen_at: new Date(Date.now() - 3 * 86400000).toISOString() },
          { device_name: 'Old phone', last_seen_at: new Date(Date.now() - 20 * 86400000).toISOString() }] });
        if (m === 'pick' && !a.p_replace) return ok({ ok: false, reason: 'pick', limit: 3, devices: [
          { session_id: '11111111-1111-1111-1111-111111111111', device_name: 'Counter iPad', last_seen_at: new Date().toISOString() },
          { session_id: '22222222-2222-2222-2222-222222222222', device_name: 'Home laptop', last_seen_at: new Date(Date.now() - 3 * 86400000).toISOString() },
          { session_id: '33333333-3333-3333-3333-333333333333', device_name: 'Old phone', last_seen_at: new Date(Date.now() - 20 * 86400000).toISOString() }] });
        return ok({ ok: true, role: 'x', limited: true, renew_at: window.__renew || null, ended: m === 'ended' ? ['44444444-4444-4444-4444-444444444444'] : [] }); }
      if (n === 'session_state') return ok(window.__state || { ok: true, claimed: true });
      if (n === 'session_sign_out') return ok({ ok: true });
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
PHONE = None
def fresh(br, vp, rows=None, shop=None):
    ctx = br.new_context(**PHONE) if vp is None else br.new_context(viewport=vp); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script('window.__rows=' + json.dumps(rows or []) + ';window.__shop=' + json.dumps(shop) + ';' + FAKE)
    pg.goto(F); pg.wait_for_timeout(900)
    return ctx, pg, errs
def sign_in(pg, who, pw):
    pg.fill('#si-who', who); pg.fill('#si-pass', pw); pg.locator('form[data-submit=siLogin] button[type=submit]').click(); pg.wait_for_timeout(900)
def err(pg): return pg.inner_text('#si-err') if pg.locator('#si-err').count() else ''
def calls(pg, n): return [x for x in J(pg, 'window.__calls') if x[0] == n]


def shop_rows(br):
    octx = br.new_context(viewport={'width': 1440, 'height': 900}); opg = octx.new_page()
    link_as_owner(opg); opg.goto(F); opg.wait_for_timeout(700); setup_shop(opg, 'Srujan Cafe')
    R = J(opg, f"""(()=>{{const S={K}.S, R=[];
      const st=JSON.parse(JSON.stringify(S.settings)); delete st.device; delete st.pin; delete st.theme; delete st.print;
      R.push({{kind:'settings',id:'_',data:{{v:st}},version:1,deleted:false}});
      ['items','categories','tables','areas','taxRates'].forEach(k=>(S[k]||[]).forEach(e=>R.push({{kind:k,id:e.id,data:e,version:1,deleted:false}})));
      R.push({{kind:'counters',id:'_',data:S.counters,version:1,deleted:false}});
      return R;}})()""")
    octx.close(); return R
OWNER = {'company': {'id': CO, 'name': 'Srujan Cafe', 'shop_no': 'KR-IN-00001'}, 'role': 'owner'}
def reload(pg): pg.reload(); pg.wait_for_timeout(1200)
def pin_err(pg): return pg.inner_text('#ds-err') if pg.locator('#ds-err').count() else ''
def unlock(pg, pin): pg.fill('#ds-pin', pin); pg.locator('form[data-submit=dsUnlock] button[type=submit]').click(); pg.wait_for_timeout(900)

with sync_playwright() as p:
    br = p.chromium.launch(); shop = shop_rows(br); PHONE = p.devices['iPhone 13']
    for vp, tag in [(None, 'phone'), ({'width': 1440, 'height': 900}, 'computer')]:
        t = f'[{tag}]'
        # ---------- staff logs in once, then the passcode every time ----------
        ctx, pg, errs = fresh(br, vp, shop)
        check(t + ' one log-in screen: no Owner / Staff buttons', pg.locator('form[data-submit=siLogin]').count() == 1 and pg.locator('[data-act=signinWho]').count() == 0)
        sign_in(pg, 'meena1', '384920'); pg.wait_for_timeout(1200)
        cl = calls(pg, 'session_claim')
        check(t + ' the log-in is claimed for this device (server counts devices)', len(cl) == 1 and cl[0][1]['p_company'] == CO and len(cl[0][1]['p_device_id']) >= 8, cl)
        check(t + ' staff is in', J(pg, f"{K}.UI.user&&{K}.UI.user.name") == 'Meena Rao')
        did = cl[0][1]['p_device_id']
        J(pg, f"{K}.ACT.signOut()"); pg.wait_for_timeout(500)
        if J(pg, f"{K}.UI.sheet&&{K}.UI.sheet.name"): J(pg, "document.querySelector('.sheet .btn-primary, .sheet .btn-danger').click()"); pg.wait_for_timeout(500)
        check(t + ' after Sign out: only "Enter your passcode", no list of names', pg.locator('form[data-submit=dsUnlock]').count() == 1 and pg.locator('[data-act=staffPick], [data-act=signinWho], .who-list, .ks-people').count() == 0 and 'Meena' not in pg.inner_text('#si-card'), pg.inner_text('body')[:300])
        pg.screenshot(path=f'/tmp/shots/ds-pass-{tag}.png', full_page=False)
        unlock(pg, '111111')
        check(t + ' wrong passcode: plain words', 'wrong' in pin_err(pg) and not J(pg, f"{K}.UI.user"), pin_err(pg))
        unlock(pg, '12')
        check(t + ' too short: says how many numbers', '4 to 6' in pin_err(pg))
        unlock(pg, '384920')
        check(t + ' the passcode alone says who it is: Meena is in (or, with the attendance lock on, told to get marked present)',
              J(pg, f"{K}.UI.user&&{K}.UI.user.name") == 'Meena Rao' or ('attendance' in pin_err(pg) and J(pg, f"{K}.UI.gateWho&&{K}.UI.gateWho.id") == 'st-meena'), (J(pg, f"{K}.UI.user"), pin_err(pg)))
        reload(pg)
        check(t + ' reopening the app: passcode screen again', pg.locator('form[data-submit=dsUnlock]').count() == 1)
        check(t + ' the device id stays the same after reopening', J(pg, "localStorage.getItem('kiro-device-id')") == did)
        for _ in range(5): unlock(pg, '000000')
        check(t + ' 5 wrong passcodes: wait 30 seconds', 'Wait' in pin_err(pg) and pg.locator('form[data-submit=dsUnlock] button[type=submit]').is_disabled(), pin_err(pg))
        # ---------- the same staff logged in on another device ----------
        J(pg, "window.__state={ok:false,claimed:true,reason:'signed_in_elsewhere'}"); J(pg, "window.__kiroDsCheck(true)"); pg.wait_for_timeout(900)
        check(t + ' signed in elsewhere: this device goes to the log-in screen', pg.locator('form[data-submit=siLogin]').count() == 1 and pg.locator('form[data-submit=dsUnlock]').count() == 0)
        check(t + ' and says why, in plain words', 'another device' in pg.inner_text('#si-card'), pg.inner_text('#si-card')[:300])
        check(t + ' the shop\'s bills stay on the device', J(pg, f"{K}.S.settings.shop.name") == 'Srujan Cafe')
        reload(pg)
        check(t + ' still the log-in screen after reopening (the passcode cannot get past it)', pg.locator('form[data-submit=siLogin]').count() == 1 and pg.locator('form[data-submit=dsUnlock]').count() == 0)
        J(pg, "window.__state={ok:true,claimed:true}")
        sign_in(pg, 'meena1', '384920'); pg.wait_for_timeout(1200)
        check(t + ' logging in again works, and claims again', J(pg, f"{K}.UI.user&&{K}.UI.user.name") == 'Meena Rao' and len(calls(pg, 'session_claim')) >= 1 and not J(pg, "localStorage.getItem('kiro-relogin')"))
        check(t + ' no errors (staff)', not errs, errs[:2]); ctx.close()

        # ---------- 31 Dec 2026 (server 0033): owner, manager, cashier on 3 devices; a 4th is refused ----------
        ctx, pg, errs = fresh(br, vp, shop, OWNER)
        J(pg, "window.__ds='full'")
        sign_in(pg, 'owner@cafe.in', 'Right-pass9'); pg.wait_for_timeout(1200)
        body = pg.inner_text('body')
        check(t + ' 4th device refused: says the login is in use on 3 devices, and names them', 'already in use on 3 devices' in body and 'Counter iPad' in body and 'Old phone' in body, body[:400])
        check(t + ' 4th device refused: says how to free a place', 'Log out of this device' in body)
        check(t + ' 4th device refused: the shop is not opened', not J(pg, f"{K}.S.settings") and not J(pg, f"{K}.UI.user"))
        check(t + ' 4th device refused: no pick list (refuse, not pick)', pg.locator('[data-act=dsPickOne]').count() == 0)
        ctx.close()
        # ---------- owner: 3 devices already, picks one to sign out ----------
        ctx, pg, errs = fresh(br, vp, shop, OWNER)
        J(pg, "window.__ds='pick'")
        sign_in(pg, 'owner@cafe.in', 'Right-pass9'); pg.wait_for_timeout(1200)
        check(t + ' owner 4th device: asked to pick one of 3 to sign out', J(pg, f"{K}.UI.sheet&&{K}.UI.sheet.name") == 'dsPick' and pg.locator('[data-act=dsPickOne]').count() == 3, J(pg, f"{K}.UI.sheet&&{K}.UI.sheet.name"))
        txt = pg.inner_text('.sheet')
        check(t + ' each device shows its name and when it was used', 'Counter iPad' in txt and 'in use now' in txt and '20 days ago' in txt, txt[:300])
        check(t + ' the shop is not opened before a pick', not J(pg, f"{K}.S.settings"))
        pg.screenshot(path=f'/tmp/shots/ds-pick-{tag}.png')
        pg.locator('[data-act=dsPickOne]').nth(2).click(); pg.wait_for_timeout(1500)
        last = calls(pg, 'session_claim')[-1][1]
        check(t + ' the picked device is sent to the server to sign out', last.get('p_replace') == '33333333-3333-3333-3333-333333333333', last)
        check(t + ' then the shop opens as owner', J(pg, f"{K}.S.settings&&{K}.S.settings.shop.name") == 'Srujan Cafe' and J(pg, f"{K}.UI.user&&{K}.UI.user.role") == 'owner')
        # owner sets a passcode, then the monthly check
        if J(pg, f"{K}.UI.sheet&&{K}.UI.sheet.name") == 'quickPin':
            pg.fill('#qp-pin', '2468'); J(pg, "document.querySelector('form[data-submit=quickPin]').requestSubmit()"); pg.wait_for_timeout(700)
        check(t + ' owner passcode saved', J(pg, f"!!{K}.S.staff.find(x=>x.role==='owner'&&x.hash)"))
        J(pg, f"{K}.ACT.signOut()"); pg.wait_for_timeout(500)
        if J(pg, f"{K}.UI.sheet&&{K}.UI.sheet.name"): J(pg, "document.querySelector('.sheet .btn-primary, .sheet .btn-danger').click()"); pg.wait_for_timeout(500)
        unlock(pg, '2468')
        check(t + ' owner unlocks with the passcode within 30 days', J(pg, f"{K}.UI.user&&{K}.UI.user.role") == 'owner', pin_err(pg))
        J(pg, f"{K}.ACT.signOut()"); pg.wait_for_timeout(500)
        if J(pg, f"{K}.UI.sheet&&{K}.UI.sheet.name"): J(pg, "document.querySelector('.sheet .btn-primary, .sheet .btn-danger').click()"); pg.wait_for_timeout(500)
        J(pg, "localStorage.setItem('kiro-renew-at', new Date(Date.now()-60000).toISOString())")
        unlock(pg, '2468')
        check(t + ' after 30 days the passcode still works: no monthly password (30 Dec 2026)', J(pg, f"{K}.UI.user&&{K}.UI.user.role") == 'owner', pin_err(pg))
        # stay logged in: reopening goes straight in
        reload(pg)
        check(t + ' reopening the app: straight back in as the owner, no passcode', J(pg, f"{K}.UI.user&&{K}.UI.user.role") == 'owner' and pg.locator('form[data-submit=dsUnlock]').count() == 0, pg.inner_text('body')[:200])
        J(pg, f"{K}.ACT.signOut()"); pg.wait_for_timeout(500)
        if J(pg, f"{K}.UI.sheet&&{K}.UI.sheet.name"): J(pg, "document.querySelector('.sheet .btn-primary, .sheet .btn-danger').click()"); pg.wait_for_timeout(500)
        reload(pg)
        check(t + ' after "Sign out" (to switch person), reopening shows the passcode screen', pg.locator('form[data-submit=dsUnlock]').count() == 1 and not J(pg, f"{K}.UI.user"))
        unlock(pg, '2468')
        # two people, one passcode
        J(pg, f"(()=>{{const o={K}.S.staff.find(x=>x.role==='owner');{K}.S.staff.push({{id:'st-x',name:'Twin',role:'cashier',salt:o.salt,hash:o.hash,joinedOn:'2026-12-29'}})}})()")
        J(pg, f"{K}.ACT.signOut()"); pg.wait_for_timeout(500)
        if J(pg, f"{K}.UI.sheet&&{K}.UI.sheet.name"): J(pg, "document.querySelector('.sheet .btn-primary, .sheet .btn-danger').click()"); pg.wait_for_timeout(500)
        unlock(pg, '2468')
        check(t + ' MUST REFUSE: two people with one passcode never sign in the wrong person', not J(pg, f"{K}.UI.user") and 'Two people' in pin_err(pg), pin_err(pg))
        J(pg, f"{K}.S.staff=({K}.S.staff.filter(x=>x.id!=='st-x'));0")
        unlock(pg, '2468')
        # log out of this device
        J(pg, f"{K}.go('more')"); pg.wait_for_timeout(500)
        check(t + ' More has "Log out of this device"', pg.locator('[data-act=dsLogout]').count() == 1)
        J(pg, "document.querySelector('[data-act=dsLogout]').click()"); pg.wait_for_timeout(400)
        J(pg, "document.querySelector('.sheet .btn-primary, .sheet .btn-danger').click()"); pg.wait_for_timeout(900)
        check(t + ' log out tells the server and goes to the log-in screen', len(calls(pg, 'session_sign_out')) == 1 and pg.locator('form[data-submit=siLogin]').count() == 1 and 'logged out' in pg.inner_text('#si-card'))
        check(t + ' no errors (owner)', not errs, errs[:2]); ctx.close()

        # ---------- a server without the new rules yet: nobody is blocked ----------
        ctx, pg, errs = fresh(br, vp, shop)
        J(pg, "window.__ds='old'")
        sign_in(pg, 'meena1', '384920'); pg.wait_for_timeout(1200)
        check(t + ' database not updated yet: log-in still works', J(pg, f"{K}.UI.user&&{K}.UI.user.name") == 'Meena Rao')
        check(t + ' no errors (old server)', not errs, errs[:2]); ctx.close()
    br.close()
print(f'{ok} passed, {bad} failed')
sys.exit(1 if bad else 0)
