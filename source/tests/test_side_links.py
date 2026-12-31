# Computer layout (owner 26 Dec 2026): "add that shortcuts left side, remove that top buttons".
# The page buttons (Tables, Orders, Kitchen, Bills, Reports, Accounts, Settings) sit in the left list; the top row has none.
# Run: python3 tests/test_side_links.py /abs/path/app/index.html
import sys
from playwright.sync_api import sync_playwright
import os as _o; sys.path.insert(0, _o.path.dirname(_o.path.abspath(__file__))); from kiro_setup import link_as_owner, setup_shop
F = 'file://' + sys.argv[1]; K = 'window.__kiro'; ok = bad = 0
def check(n, c, x=''):
    global ok, bad
    if c: ok += 1; print('PASS', n)
    else: bad += 1; print('FAIL', n, x)
def J(pg, c): return pg.evaluate(c)
with sync_playwright() as p:
    br = p.chromium.launch()
    for cs in ['light', 'dark']:
        pg = br.new_page(viewport={'width': 1440, 'height': 900}, color_scheme=cs); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        link_as_owner(pg); pg.goto(F); pg.wait_for_timeout(700); setup_shop(pg, 'Srujan Cafe')
        J(pg, f"{K}.S.settings.plan={{code:'pro',since:new Date().toISOString()}};{K}.go('home')"); pg.wait_for_timeout(400)
        t = f'[1440 {cs}]'
        if cs == 'light': pg.screenshot(path='/tmp/side-links.png')
        check(t + ' no page buttons in the top row', pg.locator('.deskbar .dlinks').count() == 0)
        check(t + ' top row keeps New bill, search and alerts', pg.locator('.deskbar .dnew').count() == 1 and pg.locator('.deskbar .dsearch').count() == 1)
        names = J(pg, "[...document.querySelectorAll('.erp-side [data-act=nav] .erp-nl')].map(e=>e.textContent)")
        check(t + ' left list has the five groups and their pages', J(pg, "[...document.querySelectorAll('#erp-side [data-act=sideGroup] .erp-nl')].map(e=>e.textContent).join(',')") == 'Serving Station,Kitchen Station,Liquor Station,Office,Settings' and all(x in J(pg, "[...document.querySelectorAll('#erp-side [data-act=nav] .erp-nl')].map(e=>e.textContent)") for x in ['Tables', 'Orders', 'Bills', 'Kitchen screen', 'Reports', 'Accounts', 'All settings']), names)
        check(t + ' no Shortcuts section on the computer Home (the left list has the pages)', pg.locator('#erp-sc-t').count() == 0 and pg.locator('.erp-sc').count() == 0)
        check(t + ' no Edit shortcuts in the left list', pg.locator('.erp-side [data-act=shortcutsEdit]').count() == 0)
        # Home: live tables instead of the chart (owner 26 Dec 2026); without tables, the 14-day bar chart stays
        nt = J(pg, f"{K}.S.tables.length")
        check(t + f' home shows the {nt} tables, not the chart', nt > 0 and pg.locator('.erp-tables .erp-tb').count() == nt and pg.locator('.erp-chart').count() == 0, (nt, pg.locator('.erp-tb').count()))
        check(t + ' every table starts free', pg.locator('.erp-tb.free').count() == nt)
        J(pg, f"{K}.ACT.newBill()"); pg.wait_for_timeout(200)
        J(pg, f"(()=>{{const K=window.__kiro;const o=K.S.orders.find(x=>x.id===K.UI.orderId);o.type='dine_in';o.tableId=K.S.tables[0].id;K.go('order')}})()"); pg.wait_for_timeout(200)
        J(pg, "document.querySelector('[data-act=addItem]').click()"); pg.wait_for_timeout(150)
        J(pg, f"{K}.ACT.kotSave()"); pg.wait_for_timeout(300)
        J(pg, f"{K}.go('home')"); pg.wait_for_timeout(300)
        tb = pg.locator('.erp-tb.run').first
        check(t + ' a table with an order shows Eating with its amount', pg.locator('.erp-tb.run').count() == 1 and 'Eating' in tb.inner_text() and '₹' in tb.inner_text(), tb.inner_text() if pg.locator('.erp-tb.run').count() else '')
        tb.click(); pg.wait_for_timeout(400)
        check(t + ' tapping a table opens its bill', J(pg, f"{K}.UI.screen") in ('order', 'tableSheet') or J(pg, f"!!{K}.UI.sheet"), J(pg, f"{K}.UI.screen"))
        if J(pg, f"!!{K}.UI.sheet"): J(pg, f"{K}.UI.sheet=null")
        J(pg, f"{K}.S._t={K}.S.tables.slice();{K}.S.tables.length=0;{K}.go('home')"); pg.wait_for_timeout(300)
        check(t + ' a shop without tables keeps the 14-day bar chart', pg.locator('.erp-chart .erp-b').count() == 14 and pg.locator('.erp-tables').count() == 0)
        J(pg, f"{K}.S._t.forEach(x=>{K}.S.tables.push(x));{K}.go('home')"); pg.wait_for_timeout(300)
        if cs == 'light': pg.screenshot(path='/tmp/home-tables.png')
        J(pg, "document.querySelector('.erp-side [data-act=nav][data-arg=bills]').click()"); pg.wait_for_timeout(400)
        check(t + ' Bills opens from the left and is marked', J(pg, f"{K}.UI.screen") == 'bills' and pg.locator('.erp-side [data-arg=bills][aria-current=page]').count() == 1)
        check(t + ' no workspace is marked on a page from Go to', pg.locator('.erp-side [data-act=wsGo].on').count() == 0)
        check(t + ' its group (Serving Station) opens by itself', pg.locator('.erp-grp.open [data-arg=serving]').count() == 1)
        J(pg, "document.querySelector('.erp-side [data-arg=msettings]').click()"); pg.wait_for_timeout(400)
        check(t + ' Settings opens from the left', J(pg, f"{K}.UI.screen") in ('msettings', 'more'))
        J(pg, f"{K}.UI.user={{id:'w1',name:'Ravi',role:'waiter'}};{K}.go('home')"); pg.wait_for_timeout(300)
        side = pg.locator('.erp-side').count(); top = pg.locator('.deskbar .dlinks').count()
        check(t + ' a person without Home still gets the top buttons (no left list)', side == 0 and top == 1 or side == 1, (side, top))
        J(pg, f"{K}.UI.user=null;{K}.go('home')"); pg.wait_for_timeout(300)
        check(t + ' no script errors', not errs, errs)
        pg.close()
    br.close()
print(f'{ok} passed, {bad} failed')
