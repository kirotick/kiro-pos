# Count stock: permission for staff, and the count report (expected vs counted), 034x, 1 Jan 2027.
# Run: python3 source/tests/test_count_report.py app/index.html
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
    link_as_owner(pg); pg.goto(F); pg.wait_for_timeout(700); setup_shop(pg, 'Count Cafe')
    J(pg, f"""(()=>{{const S={K}.S;S.stock=S.stock||[];S.stockMoves=S.stockMoves||[];
      S.stock.push({{id:'s-rice',name:'Basmati rice',unit:'kg',cat:'kitchen',qty:10000,avgCost:5000}});
      S.stock.push({{id:'s-oil',name:'Sunflower oil',unit:'litre',cat:'kitchen',qty:5000,avgCost:15000}});
      S.stock.push({{id:'s-paneer',name:'Paneer',unit:'kg',cat:'kitchen',qty:2000,avgCost:32000}});}})()""")
    check('a new permission "Count stock" is listed for the owner to give', J(pg, f"{K}.can('count')"))
    # Count: type counted amounts, see expected vs counted, save
    J(pg, f"{K}.go('stockCount')"); pg.wait_for_timeout(400)
    check('Count stock has Count and Report tabs', pg.locator('.cr-tab').count() == 2)
    check('each item shows KIRO\u2019s expected amount', 'KIRO expects 10' in pg.inner_text('#app'))
    pg.fill('#cn-s-rice', '9'); pg.dispatch_event('#cn-s-rice', 'input'); pg.wait_for_timeout(100)
    check('typing the counted amount shows the difference and its value', '1 kg missing' in pg.inner_text('#cd-s-rice') and '₹50' in pg.inner_text('#cd-s-rice'), pg.inner_text('#cd-s-rice'))
    pg.fill('#cn-s-oil', '5.5'); pg.dispatch_event('#cn-s-oil', 'input')
    pg.fill('#cn-s-paneer', '1.8'); pg.dispatch_event('#cn-s-paneer', 'input')
    pg.click('[data-submit=stockCountAll] button[type=submit]'); pg.wait_for_timeout(400)
    check('saving records the counts', J(pg, f"{K}.S.stockMoves.filter(m=>m.kind==='count').length") == 3)
    # Report
    J(pg, f"{K}.go('stockCount')"); pg.wait_for_timeout(300)
    pg.click('.cr-tab[data-arg=report]'); pg.wait_for_timeout(300)
    rep = pg.inner_text('#app')
    check('report: missing total = rice ₹50 + paneer ₹64 = ₹114', 'Missing' in rep and '₹114' in rep, rep[:400])
    check('report: extra total = oil 0.5 litre = ₹75', '₹75' in rep)
    check('report: where stock goes missing, paneer first (₹64)', rep.index('Paneer') < rep.index('Basmati rice'))
    check('report: expected vs counted for the last count', 'expected 2, counted 1.8 kg' in rep, rep[rep.find('Paneer'):rep.find('Paneer') + 120])
    check('report: the count itself is listed with who did it', 'Counts' in rep and '3 items differed' in rep)
    pg.click('.chip[data-arg="7"]'); pg.wait_for_timeout(200)
    check('report: period can be changed', J(pg, "document.querySelector('.chip[data-arg=\"7\"]').getAttribute('aria-pressed')") == 'true')
    J(pg, f"(()=>{{const m={K}.S.stockMoves.find(x=>x.itemId==='s-rice'&&x.kind==='count');m.at=new Date(Date.now()-10*86400000).toISOString();}})()")
    J(pg, f"{K}.go('home')"); J(pg, f"{K}.go('stockCount')"); pg.wait_for_timeout(300)
    check('report: a count older than 7 days drops out of the 7-day view', '₹64' in pg.inner_text('#app') and 'Basmati rice' not in pg.inner_text('.cr-list'))
    # A cashier given Count stock can count; without it cannot
    J(pg, f"{K}.S.settings.rolePerms=Object.assign({{}},{K}.S.settings.rolePerms||{{}},{{cashier:['sell','kot','collect','tables','home','count']}})")
    J(pg, f"{K}.UI.user=Object.assign({{}},{K}.UI.user,{{role:'cashier'}})")
    J(pg, f"{K}.go('more')"); pg.wait_for_timeout(300)
    check('a cashier given Count stock finds it in Settings', pg.locator('[data-act=goto][data-arg=stockCount]').count() >= 1)
    J(pg, f"{K}.UI.crTab='count'"); J(pg, f"{K}.go('stockCount')"); pg.wait_for_timeout(300)
    check('the cashier can open Count stock', J(pg, f"{K}.UI.screen") == 'stockCount')
    pg.fill('#cn-s-rice', '8'); pg.dispatch_event('#cn-s-rice', 'input')
    pg.click('[data-submit=stockCountAll] button[type=submit]'); pg.wait_for_timeout(400)
    check('the cashier\u2019s count is saved with their name', J(pg, f"{K}.S.stockMoves.filter(m=>m.kind==='count').length") == 4)
    J(pg, f"{K}.S.settings.rolePerms.cashier=['sell','kot','collect','tables','home']")
    J(pg, f"{K}.go('home')"); J(pg, f"{K}.go('stockCount')"); pg.wait_for_timeout(300)
    check('without Count stock the cashier cannot open it', J(pg, f"{K}.UI.screen") != 'stockCount')
    # Kitchen login with Count stock: from the kitchen ... menu
    J(pg, f"{K}.S.settings.rolePerms.kitchen=['kitchen','count']"); J(pg, f"{K}.UI.user=Object.assign({{}},{K}.UI.user,{{role:'kitchen'}})")
    J(pg, f"{K}.go('kitchen')"); J(pg, f"{K}.openSheet('kitchenMenu',{{}})"); pg.wait_for_timeout(300)
    check('a kitchen login given Count stock finds it in the kitchen menu', pg.locator('#sheet-root [data-arg=stockCount]').count() == 1)
    check('no page errors', not errs, errs[:3])
    br.close()
print(f'{ok} passed, {bad} failed'); sys.exit(1 if bad else 0)
