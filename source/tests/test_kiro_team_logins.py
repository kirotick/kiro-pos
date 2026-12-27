# KIRO team inside the app: demo logins and team logins with a username and one password (owner 28 Dec 2026).
# Run: python3 tests/test_kiro_team_logins.py /abs/path/app/index.html
# A stand-in Supabase answers like the real server (the "team" function and admin_* rules have their own tests in
# kiro-database: functions/tests/handout.test.ts and 97/0023 SQL tests).
import sys, json
from playwright.sync_api import sync_playwright
F = 'file://' + sys.argv[1]; ok = bad = 0
def check(n, c, x=''):
    global ok, bad
    if c: ok += 1; print('PASS', n)
    else: bad += 1; print('FAIL', n, x)
def J(pg, c): return pg.evaluate(c)
FAKE = r"""
window.__calls = []; window.__role = window.__role || 'founder';
(function () {
  var c = function (n, a) { window.__calls.push([n, a === undefined ? null : JSON.parse(JSON.stringify(a))]); };
  var ok = function (d) { return Promise.resolve({ data: d, error: null }); };
  var demos = [{ company_id: 'd1', username: 'demo4821', shop_name: 'Demo Cafe', shop_no: 'KR-IN-00041', note: 'Ravi from Vistara', expires_at: '2027-01-04T00:00:00Z', ended: false, last_seen_at: null },
               { company_id: 'd2', username: 'demo1111', shop_name: 'Old demo', shop_no: 'KR-IN-00009', note: '', expires_at: '2026-12-20T00:00:00Z', ended: true, last_seen_at: '2026-12-19T10:00:00Z' }];
  var team = [{ user_id: 'u1', email: 'kirotick@gmail.com', name: 'Founder', role: 'founder', last_sign_in_at: '2026-12-28T00:00:00Z', username: null },
              { user_id: 'u2', email: 'asha.cmo@team.kirobill.com', name: 'Asha', role: 'cmo', last_sign_in_at: null, username: 'asha.cmo' }];
  var client = {
    auth: {
      signInWithPassword: function (a) { c('signIn', a.email); return ok({ session: {} }); },
      mfa: { listFactors: function () { return ok({ totp: [{ id: 'f1', status: 'verified' }] }); },
             challengeAndVerify: function (a) { c('mfa', a.code); return ok({}); } },
      signOut: function () { return ok({}); }, getSession: function () { return ok({ session: null }); },
      onAuthStateChange: function () { return { data: { subscription: { unsubscribe: function () {} } } }; }
    },
    rpc: function (n, a) {
      c(n, a);
      if (n === 'admin_me') return ok({ role: window.__role, name: 'Founder', email: 'kirotick@gmail.com' });
      if (n === 'admin_list_shops') return ok([]);
      if (n === 'admin_team') return ok(team);
      if (n === 'admin_demos') return ok(demos);
      if (n === 'admin_end_demo') { demos[0].ended = true; return ok({ ok: true }); }
      return ok(null);
    },
    functions: { invoke: function (name, o) {
      c('fn:' + name, o.body); var b = o.body;
      if (b.action === 'demo_create') { demos.unshift({ company_id: 'd3', username: 'demo5481', shop_name: b.shop || 'KIRO Demo Cafe', shop_no: 'KR-IN-00050', note: b.note, expires_at: '2027-01-04T00:00:00Z', ended: false, last_seen_at: null }); return ok({ username: 'demo5481', password: 'fake-demo-pass', expires_at: '2027-01-04T00:00:00Z' }); }
      if (b.action === 'demo_reset') return ok({ username: 'demo4821', password: 'fake-reset-pass' });
      if (b.action === 'team_login') { if (b.username === 'taken.one') return Promise.resolve({ data: null, error: { message: 'x', context: { json: function () { return Promise.resolve({ error: 'This username is taken.' }); } } } });
        team.push({ user_id: 'u3', email: b.username + '@team.kirobill.com', name: b.name, role: b.role, username: b.username }); return ok({ username: b.username, password: 'fake-team-pass' }); }
      if (b.action === 'team_reset') return ok({ username: 'asha.cmo', password: 'fake-new-pass' });
      return ok(null);
    } },
    from: function () { var q = { select: function () { return q; }, eq: function () { return q; }, single: function () { return ok({}); } }; return q; }
  };
  window.supabase = { createClient: function () { return client; } };
})();
"""
def calls(pg, n): return [x for x in J(pg, 'window.__calls') if x[0] == n]
def open_team(br, vp, role='founder'):
    ctx = br.new_context(viewport=vp); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script("window.__role=" + json.dumps(role) + ";" + FAKE)
    pg.goto(F); pg.wait_for_timeout(900)
    pg.locator('[data-act=ktOpen]').first.click(); pg.wait_for_timeout(300)
    pg.fill('#kt-email', 'kirotick@gmail.com'); pg.fill('#kt-pass', 'secret-pass-1'); pg.locator('form[data-submit=ktLogin] [type=submit]').click(); pg.wait_for_timeout(500)
    pg.fill('#kt-code', '123456'); pg.locator('form[data-submit=ktCode] [type=submit]').click(); pg.wait_for_timeout(700)
    return ctx, pg, errs
def sheet_text(pg): return J(pg, "(document.querySelector('.sheet')||document.body).innerText")

with sync_playwright() as p:
    br = p.chromium.launch()
    for vp, tag in [({'width': 390, 'height': 844}, 'phone'), ({'width': 1440, 'height': 900}, 'computer')]:
        t = f'[{tag}]'
        ctx, pg, errs = open_team(br, vp)
        tabs = J(pg, "[...document.querySelectorAll('.kt-tabs [role=tab]')].map(b=>b.textContent)")
        check(t + ' founder sees Shops, Demos and Team', tabs == ['Shops', 'Demos', 'Team'], tabs)
        # ---------- demos ----------
        pg.locator('.kt-tabs [data-arg=demos]').click(); pg.wait_for_timeout(500)
        body = pg.inner_text('.kt-wrap')
        check(t + ' Demos: the list with live and ended demos', 'demo4821' in body and 'Ravi from Vistara' in body and 'Live' in body and 'Ended' in body, body[:300])
        pg.fill('#kt-dshop', 'Srujan Test Cafe'); pg.select_option('#kt-dtype', 'cafe'); pg.select_option('#kt-ddays', '3'); pg.fill('#kt-dnote', 'For Kiran')
        pg.locator('form[data-submit=ktMakeDemo] [type=submit]').click(); pg.wait_for_timeout(700)
        sent = calls(pg, 'fn:team')[-1][1]
        check(t + ' Make demo login sends the same request as the portal', sent == {'action': 'demo_create', 'shop': 'Srujan Test Cafe', 'country': 'IN', 'type': 'cafe', 'days': 3, 'note': 'For Kiran'}, sent)
        st = sheet_text(pg)
        check(t + ' the username and password are shown once, with how to use them', 'demo5481' in st and 'fake-demo-pass' in st and 'tap Sign in' in st, st[:200])
        wa = pg.get_attribute('a[href*="wa.me"]', 'href') or ''
        check(t + ' Send on WhatsApp carries username and password', 'demo5481' in wa and 'fake-demo-pass' in wa.replace('%2D', '-'), wa[:80])
        J(pg, "document.querySelector('[data-act=closeSheet]').click()"); pg.wait_for_timeout(400)
        check(t + ' the new demo is in the list, the password is not kept on screen', 'demo5481' in pg.inner_text('.kt-wrap') and 'fake-demo-pass' not in J(pg, 'document.body.innerText'))
        pg.locator('[data-act=ktDemo][data-arg=d1]').click(); pg.wait_for_timeout(300)
        pg.locator('[data-act=ktDemoReset]').click(); pg.wait_for_timeout(600)
        check(t + ' New password for a demo', calls(pg, 'fn:team')[-1][1] == {'action': 'demo_reset', 'company_id': 'd1'} and 'fake-reset-pass' in sheet_text(pg))
        J(pg, "document.querySelector('[data-act=closeSheet]').click()"); pg.wait_for_timeout(300)
        pg.locator('[data-act=ktDemo][data-arg=d1]').click(); pg.wait_for_timeout(300)
        pg.locator('[data-act=ktDemoEnd]').click(); pg.wait_for_timeout(300)
        check(t + ' End now asks first', 'stops working at once' in sheet_text(pg))
        pg.locator('[data-act=confirmYes]').click(); pg.wait_for_timeout(700)
        check(t + ' End now ends it', calls(pg, 'admin_end_demo')[-1][1] == {'p_company': 'd1'})
        check(t + ' an ended demo has no New password or End now', (pg.locator('[data-act=ktDemo][data-arg=d2]').click(), pg.wait_for_timeout(300), pg.locator('[data-act=ktDemoReset], [data-act=ktDemoEnd]').count() == 0)[2])
        J(pg, "document.querySelector('[data-act=closeSheet]').click()"); pg.wait_for_timeout(300)
        # ---------- team logins ----------
        pg.locator('.kt-tabs [data-arg=team]').click(); pg.wait_for_timeout(500)
        body = pg.inner_text('.kt-wrap')
        check(t + ' Team: no more "create your own login first"', 'Create your login' not in body and pg.locator('form[data-submit=ktMakeLogin]').count() == 1)
        check(t + ' Team list shows usernames, not the internal team email', 'username asha.cmo' in body and '@team.kirobill.com' not in body, body[:300])
        pg.fill('#kt-tuser', 'Ravi Sales'); pg.fill('#kt-tname', 'Ravi'); pg.select_option('#kt-trole', 'team')
        pg.locator('form[data-submit=ktMakeLogin] [type=submit]').click(); pg.wait_for_timeout(300)
        check(t + ' MUST REFUSE: a username with a space', '3 to 30 small letters' in pg.inner_text('#kt-terr') and not [x for x in calls(pg, 'fn:team') if x[1].get('action') == 'team_login'])
        pg.fill('#kt-tuser', 'taken.one'); pg.locator('form[data-submit=ktMakeLogin] [type=submit]').click(); pg.wait_for_timeout(600)
        check(t + ' a server refusal is shown in plain words', 'taken' in pg.inner_text('#kt-terr'), pg.inner_text('#kt-terr'))
        pg.fill('#kt-tuser', 'ravi.sales'); pg.fill('#kt-tname', 'Ravi'); pg.select_option('#kt-trole', 'team')
        pg.locator('form[data-submit=ktMakeLogin] [type=submit]').click(); pg.wait_for_timeout(700)
        sent = calls(pg, 'fn:team')[-1][1]
        check(t + ' Make login sends username, name and role (same as the portal)', sent == {'action': 'team_login', 'username': 'ravi.sales', 'name': 'Ravi', 'role': 'team'}, sent)
        st = sheet_text(pg)
        check(t + ' the login is shown once, with where to sign in', 'ravi.sales' in st and 'fake-team-pass' in st and 'kirobill.com/admin' in st, st[:200])
        J(pg, "document.querySelector('[data-act=closeSheet]').click()"); pg.wait_for_timeout(500)
        check(t + ' Ravi is in the team list', 'Ravi' in pg.inner_text('.kt-wrap'))
        pg.locator('[data-act=ktMember][data-arg=u2]').click(); pg.wait_for_timeout(300)
        check(t + ' a team login has New password', pg.locator('[data-act=ktTeamReset]').count() == 1)
        pg.locator('[data-act=ktTeamReset]').click(); pg.wait_for_timeout(300)
        pg.locator('[data-act=confirmYes]').click(); pg.wait_for_timeout(700)
        check(t + ' New password for a team login', calls(pg, 'fn:team')[-1][1] == {'action': 'team_reset', 'user_id': 'u2'} and 'fake-new-pass' in sheet_text(pg))
        check(t + ' no errors', not errs, errs[:2])
        ctx.close()
        # ---------- a CMO: Demos yes, Team no ----------
        ctx, pg, errs = open_team(br, vp, 'cmo')
        tabs = J(pg, "[...document.querySelectorAll('.kt-tabs [role=tab]')].map(b=>b.textContent)")
        check(t + ' CMO sees Shops and Demos, not Team', tabs == ['Shops', 'Demos'], tabs)
        check(t + ' no errors (CMO)', not errs, errs[:2]); ctx.close()
    br.close()
print(f'\n{ok} passed, {bad} failed'); sys.exit(1 if bad else 0)
