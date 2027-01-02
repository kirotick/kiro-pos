# Bill and tax settings live in Taxes, under Office (owner 2 Jan 2027, moved from Business profile).
# Run: python3 source/tests/test_taxes_office.py app/index.html
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kiro_setup import link_as_owner, setup_shop
from playwright.sync_api import sync_playwright
F = 'file://' + os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'app/index.html')
K = 'window.__kiro'; ok = bad = 0
def check(n, c, x=''):
    global ok, bad
    if c: ok += 1; print('PASS', n)
    else: bad += 1; print('FAIL', n, x)
def J(pg, c): return pg.evaluate(c)
with sync_playwright() as p:
    br = p.chromium.launch(); pg = br.new_page(viewport={'width': 390, 'height': 844}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    link_as_owner(pg); pg.goto(F); pg.wait_for_timeout(700); setup_shop(pg, 'Tax Cafe')
    # Business profile: the fields are gone, a button opens Taxes
    J(pg, f"{K}.go('shop')"); pg.wait_for_timeout(300)
    check('Business profile no longer has the bill and tax fields', pg.locator('#sh-sc, #sh-limit, #sh-lg, #sh-footer, #sh-incl, #sh-round').count() == 0)
    check('Business profile has a button to Taxes', pg.locator('form [data-act=goto][data-arg=taxes]').count() == 1)
    t0 = J(pg, f"JSON.stringify({K}.S.settings.tax)")
    pg.fill('#sh-name', 'Tax Cafe 2'); pg.click('form[data-submit=shop] button[type=submit]'); pg.wait_for_timeout(300)
    check('saving Business profile leaves the tax settings as they were', J(pg, f"JSON.stringify({K}.S.settings.tax)") == t0 and J(pg, f"{K}.S.settings.shop.name") == 'Tax Cafe 2')
    # Taxes: every field, filled with the current values
    pg.click('form [data-act=goto][data-arg=taxes]'); pg.wait_for_timeout(300)
    check('the button opens Taxes', J(pg, f"{K}.UI.screen") == 'taxes')
    check('Taxes has GST type, prices include, round-off, service charge, discount limit, fee, last line', all(pg.locator(s).count() == 1 for s in ['input[name=tx-regime][value=composition]', '#tx-incl', '#tx-round', '#tx-sc', '#tx-limit', '#tx-lg', '#tx-lgabove', '#tx-footer']))
    check('Bill design is reachable from Taxes', pg.locator('[data-act=billDesign]').count() >= 1)
    pg.fill('#tx-sc', '30'); pg.click('form[data-submit=taxMain] button'); pg.wait_for_timeout(300)
    check('a wrong service charge (30%) is refused in plain words and nothing changes', 'from 0 to 25' in pg.inner_text('#tx-err') and J(pg, f"JSON.stringify({K}.S.settings.tax)") == t0)
    pg.fill('#tx-sc', '5'); pg.fill('#tx-limit', '10'); pg.fill('#tx-lg', '0.4'); pg.fill('#tx-lgabove', '2500'); pg.fill('#tx-footer', 'Come again!')
    pg.check('input[name=tx-regime][value=composition]'); pg.set_checked('#tx-round', True); pg.set_checked('#tx-incl', True)
    pg.click('form[data-submit=taxMain] button'); pg.wait_for_timeout(400)
    t = J(pg, f"{K}.S.settings.tax")
    check('Save stores every value (paise and basis points)', t['serviceChargeBp'] == 500 and t['cashierDiscountLimitBp'] == 1000 and t['largeBillBp'] == 40 and t['largeBillAbovePaise'] == 250000 and t['regime'] == 'composition' and t['roundToRupee'] is True and t['pricesIncludeTax'] is True, t)
    check('the last line on the bill is saved', J(pg, f"{K}.S.settings.print.footer") == 'Come again!')
    check('the change is in the activity log', J(pg, f"{K}.S.audit.some(a=>a.action==='Tax settings changed'&&/service charge 5%/.test(a.detail||''))"))
    # Where Taxes sits: phone Settings > Business, computer sidebar > Office
    J(pg, f"{K}.go('msettings')"); pg.wait_for_timeout(300)
    check('phone Settings lists Taxes', pg.locator('[data-arg=taxes]').count() >= 1)
    pg.set_viewport_size({'width': 1366, 'height': 800}); J(pg, f"{K}.go('home')"); pg.wait_for_timeout(500)
    check('computer sidebar: Taxes is in Office', J(pg, "(()=>{const b=document.querySelector('#erp-side [data-arg=taxes]');if(!b)return false;const g=b.closest('[data-grp],[class*=grp],section,li,div');return /Office/.test((b.closest('.erp-g,.erp-grp,section')||document.body).innerText)})()"))
    # A waiter cannot change tax
    J(pg, f"{K}.UI.user && ({K}.UI.user.role='waiter')"); J(pg, f"{K}.go('taxes')"); pg.wait_for_timeout(300)
    check('someone without settings cannot change the bill settings', pg.locator('#tx-sc[disabled]').count() == 1 or J(pg, f"{K}.UI.screen") != 'taxes')
    check('no page errors', not errs, errs[:3])
    br.close()
print(f'{ok} passed, {bad} failed')
raise SystemExit(1 if bad else 0)
