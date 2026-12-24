# App Store / Google Play readiness (24 Dec 2026): Privacy policy and Delete account in Settings, store-app mode with no
# plan prices or outside buying, review shop skips the setup questions. Fake Supabase + fake server.
# Run: python3 tests/test_store_ready.py $PWD/../app/index.html
import sys, os, json, re
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kiro_setup import link_as_owner, setup_shop, LINK
F = 'file://' + (sys.argv[1] if len(sys.argv) > 1 else 'app/index.html')
K = 'window.__kiro'; ok = bad = 0
def check(n, c, x=''):
    global ok, bad
    if c: ok += 1; print('PASS', n)
    else: bad += 1; print('FAIL', n, str(x)[:300])
def J(pg, c): return pg.evaluate(c)
def click(pg, sel, wait=300): pg.evaluate(f"document.querySelector({sel!r}).click()"); pg.wait_for_timeout(wait)
FAKE = """
window.__fake = { session: { access_token: 'tok-owner', user: {} }, calls: [], fail: false };
window.supabase = { createClient: function () { var f = window.__fake;
  var ok = function (d) { return Promise.resolve({ data: d, error: null }); };
  return { auth: { getSession: function () { return ok({ session: f.session }); }, signOut: function () { return ok({}); }, signInAnonymously: function () { return ok({ session: f.session }); } },
    rpc: function (name, args) { f.calls.push(name);
      if (name === 'request_account_deletion') return f.fail ? Promise.reject(new TypeError('Failed to fetch')) : ok({ id: 'x', scope: 'shop', status: 'received', due_by: '2027-01-23T10:00:00Z' });
      if (name === 'my_shop') return ok({ company: { id: 'aaaaaaaa-0000-0000-0000-000000000001', name: 'S' }, role: 'owner' });
      return ok(null); },
    from: function () { var q = { select: function () { return q; }, eq: function () { return q; }, maybeSingle: function () { return ok(null); }, single: function () { return ok({}); } }; return q; } }; } };
"""
PRICE = re.compile(r'₹\s?[0-9]|9,999|24,999|7,999')
with sync_playwright() as p:
    br = p.chromium.launch()
    # ---------- 1. Store app (Android or iPhone): no prices, no buying, Privacy + Delete account
    for w, src in ((390, 'android-store'), (1180, 'ios-store')):
        t = f'[{w} {src}]'
        pg = br.new_page(viewport={'width': w, 'height': 860}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.add_init_script(FAKE); link_as_owner(pg)
        pg.goto(F + '?src=' + src); pg.wait_for_timeout(700)
        check(t + ' store app recognised', J(pg, "document.documentElement.classList.contains('kiro-store')"))
        J(pg, "window.__kiro.ACT.wcPop({dataset:{arg:'about'}})"); pg.wait_for_timeout(200)
        body = pg.inner_text('.wc-pop')
        check(t + ' welcome About: no "Plans and prices" or Install, has Privacy policy', 'Plans and prices' not in body and 'Install KIRO' not in body and 'Privacy policy' in body and not PRICE.search(body), body)
        J(pg, "window.__kiro.ACT.wcPop({dataset:{arg:''}})"); pg.wait_for_timeout(200)
        setup_shop(pg)
        J(pg, f"window.print=()=>0;{K}.S.settings.reviewFirst=false;0")
        J(pg, f"{K}.go('msettings')"); pg.wait_for_timeout(400)
        check(t + ' Settings has Privacy policy and Delete account', pg.locator('[data-act=privacyOpen]').count() == 1 and pg.locator('[data-act=deleteAccount]').count() == 1)
        check(t + ' no "Install KIRO app" inside the store app', pg.locator('[data-act=installApp]').count() == 0)
        J(pg, f"{K}.go('plan')"); pg.wait_for_timeout(300)
        body = pg.inner_text('main, body')
        check(t + ' Plan page: status only, no prices, no WhatsApp/buy links', not PRICE.search(body) and 'managed by the KIRO team' in body and pg.locator('a[href*="wa.me"]').count() == 0, body[:300])
        J(pg, f"{K}.S.settings.trial={{from:'2026-01-01',at:'2026-01-01T00:00:00Z'}};{K}.ACT.payWall()"); pg.wait_for_timeout(400)
        sh = pg.inner_text('.sheet')
        check(t + ' trial ended card: no prices, no "Continue with", no WhatsApp', 'trial has ended' in sh and not PRICE.search(sh) and 'Continue with' not in sh and pg.locator('.sheet a[href*="wa.me"]').count() == 0, sh[:300])
        check(t + ' trial ended card still offers a backup', pg.locator('.sheet [data-act=backup]').count() == 1)
        J(pg, "(document.querySelector('[data-act=closeSheet]')||{click(){}}).click()"); J(pg, f"{K}.S.settings.trial={{from:'2026-12-24',at:new Date().toISOString()}};0")
        J(pg, f"{K}.openSheet('planLock',{{key:'stock'}})"); pg.wait_for_timeout(300)
        sh = pg.inner_text('.sheet')
        check(t + ' feature lock: no price, no "See plans"', not PRICE.search(sh) and pg.locator('.sheet [data-act=planFromSheet]').count() == 0, sh)
        J(pg, "(document.querySelector('[data-act=closeSheet]')||{click(){}}).click()")
        check(t + ' no script errors', not errs, errs)
        pg.close()

    # ---------- 2. Browser (not a store app): prices still shown as before
    pg = br.new_page(viewport={'width': 390, 'height': 860}); pg.add_init_script(FAKE); link_as_owner(pg)
    pg.goto(F); pg.wait_for_timeout(700)
    check('[web] not a store app', not J(pg, "document.documentElement.classList.contains('kiro-store')"))
    J(pg, "window.__kiro.ACT.wcPop({dataset:{arg:'about'}})"); pg.wait_for_timeout(200)
    check('[web] welcome still has Plans and prices', 'Plans and prices' in pg.inner_text('body'))
    pg.close()

    # ---------- 3. Delete account (owner, linked shop)
    for w in (390, 1180):
        t = f'[{w}]'
        pg = br.new_page(viewport={'width': w, 'height': 860}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.add_init_script(FAKE); link_as_owner(pg)
        pg.goto(F + '?src=android-store'); pg.wait_for_timeout(700)
        setup_shop(pg)
        J(pg, f"{K}.go('msettings')"); pg.wait_for_timeout(300)
        click(pg, '[data-act=deleteAccount]', 400)
        check(t + ' owner must type the Manager PIN first', pg.locator('#pin-in').count() == 1)
        J(pg, "(()=>{const i=document.querySelector('#pin-in');i.value='2580';i.form.requestSubmit()})()"); pg.wait_for_timeout(1500)
        sh = pg.inner_text('.sheet') if pg.locator('.sheet').count() else ''
        check(t + ' delete sheet explains device now + server within 30 days', 'within 30 days' in sh and 'KR-IN-00001' in sh and 'DELETE' in sh, sh[:300])
        pg.fill('#da-word', 'nope'); click(pg, '.sheet form[data-submit=deleteAccount] button[type=submit]', 400)
        check(t + ' MUST REFUSE: without typing DELETE (nothing sent, nothing deleted)', 'request_account_deletion' not in J(pg, "window.__fake.calls") and J(pg, f"!!{K}.S.settings"))
        J(pg, "window.__fake.fail = true")
        pg.fill('#da-word', 'delete'); click(pg, '.sheet form[data-submit=deleteAccount] button[type=submit]', 700)
        check(t + ' MUST REFUSE: server unreachable means nothing deleted on the device', J(pg, f"!!{K}.S.settings && {K}.S.items.length > 0") and 'nothing was deleted' in pg.inner_text('.sheet'))
        J(pg, "window.__fake.fail = false")
        pg.fill('#da-word', 'DELETE'); click(pg, '.sheet form[data-submit=deleteAccount] button[type=submit]', 1200)
        check(t + ' server asked once to delete the account', J(pg, "window.__fake.calls.filter(c => c === 'request_account_deletion').length") >= 1)
        check(t + ' device emptied and back to Welcome', J(pg, f"{K}.S.settings === null && {K}.S.items.length === 0 && {K}.UI.screen") == 'welcome')
        check(t + ' link and sign-ins forgotten', J(pg, "localStorage.getItem('kiro-link') === null"))
        check(t + ' says when the server deletes the shop', '23 January 2027' in pg.inner_text('body'))
        check(t + ' no script errors', not errs, errs)
        pg.close()

    # ---------- 4. Review shop: straight to Home after sign-up steps
    pg = br.new_page(viewport={'width': 390, 'height': 860}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script(FAKE); link_as_owner(pg, dict(LINK, review=True, shopNo='KR-IN-00099'))
    pg.goto(F + '?src=ios-store'); pg.wait_for_timeout(700)
    setup_shop(pg)
    check('[review] reviewer lands on Home without the setup questions', J(pg, f"{K}.UI.screen") == 'home' and J(pg, f"{K}.S.settings.onboard.finished") is True)
    check('[review] no script errors', not errs, errs)
    pg.close()
    br.close()
print(f'{ok} passed, {bad} failed')
