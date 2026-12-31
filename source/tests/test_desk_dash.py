# Computer dashboard Home (owner request 15 Dec 2026): shows on a wide screen with a mouse, matches the day's figures,
# and phones and iPads keep the classic Home. Run: python3 tests/test_desk_dash.py dist/index.html
import sys, re
from playwright.sync_api import sync_playwright
import sys as _s, os as _o; _s.path.insert(0, _o.path.dirname(_o.path.abspath(__file__))); from kiro_setup import link_as_owner, setup_shop
F = 'file://' + (sys.argv[1] if len(sys.argv) > 1 else '/home/claude/kiro/dist/index.html')
K = 'window.__kiro'; ok = bad = 0
def check(n, c, x=''):
    global ok, bad
    if c: ok += 1; print('PASS', n)
    else: bad += 1; print('FAIL', n, x)
def J(pg, c): return pg.evaluate(c)
def setup(pg):
    link_as_owner(pg); pg.goto(F); pg.wait_for_timeout(700)
    setup_shop(pg, 'Kiro Cafe')
    J(pg, f"window.print=()=>0;{K}.S.settings.reviewFirst=false;{K}.S.settings.plan={{code:'pro',since:new Date().toISOString()}};0")
def bill(pg, table_idx, dish, method, pay=True):
    J(pg, f"{K}.ACT.newBill()"); pg.wait_for_timeout(200)
    J(pg, f"(()=>{{const K=window.__kiro;const o=K.S.orders.find(x=>x.id===K.UI.orderId);o.type='dine_in';o.tableId=K.S.tables[{table_idx}].id;K.go('order')}})()"); pg.wait_for_timeout(200)
    J(pg, f"([...document.querySelectorAll('[data-act=addItem]')].find(b=>b.textContent.includes({dish!r}))||document.querySelector('[data-act=addItem]')).click()"); pg.wait_for_timeout(120)
    J(pg, f"([...document.querySelectorAll('[data-act=addItem]')].find(b=>b.textContent.includes({dish!r}))||document.querySelector('[data-act=addItem]')).click()"); pg.wait_for_timeout(120)
    if pay is None: J(pg, f"{K}.ACT.kotSave()"); pg.wait_for_timeout(300); return
    J(pg, f"{K}.ACT.savePrint()"); pg.wait_for_timeout(400)
    if not pay: return
    oid = J(pg, f"{K}.UI.orderId")
    J(pg, f"{K}.UI.payMethod='{method}';{K}.go('collect')"); pg.wait_for_timeout(250)
    if method == 'cash': J(pg, "document.querySelector('[data-act=cashQuick]').click()"); pg.wait_for_timeout(150); J(pg, "document.querySelector('[data-act=payCash]').click()")
    else:
        J(pg, f"{K}.S.settings.pay.upiId='kirocafe@okaxis';{K}.UI.payMethod='upi';{K}.go('collect')"); pg.wait_for_timeout(250)
        J(pg, "(()=>{const i=document.querySelector('#upi-ref');i.value='123456789012';})()")
        J(pg, f"{K}.ACT.payUpi()")
    pg.wait_for_timeout(400)
with sync_playwright() as p:
    br = p.chromium.launch()
    for cs in ['light', 'dark']:
        pg = br.new_page(viewport={'width': 1440, 'height': 900}, color_scheme=cs); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        setup(pg); t = f'[1440 mouse {cs}]'
        bill(pg, 0, 'Curd Rice', 'cash'); bill(pg, 1, 'Curd Rice', 'upi'); bill(pg, 2, 'Curd Rice', 'upi')
        bill(pg, 3, 'Curd Rice', 'cash', pay=False); bill(pg, 4, 'Curd Rice', 'cash', pay=None)
        J(pg, f"{K}.go('home')"); pg.wait_for_timeout(400)
        # Computer Home is the workspace (033l) since Dec 2026: four figures, then the work sections. Money must match the bills.
        # Wait until the four figure cards are fully drawn (each has a name, a number and a line), then read them.
        try: pg.wait_for_function("[...document.querySelectorAll('.erp-num')].slice(0,4).filter(e=>e.innerText.split('\\n').length>=2).length===4", timeout=5000)
        except Exception: pass
        nums = pg.locator('.erp-num').all_inner_texts()
        check(t + ' Home leads with sales, bills paid, to collect, average bill', len(nums) >= 4 and nums[0].startswith('Today') and 'Bills paid' in nums[1] and 'To collect' in nums[2] and 'Average' in nums[3], nums)
        paid = J(pg, f"{K}.S.orders.filter(o=>o.status==='paid').reduce((s,o)=>s+o.snapshot.total,0)")
        owed = J(pg, f"{K}.S.orders.filter(o=>o.status==='billed').reduce((s,o)=>s+o.snapshot.total,0)")
        fmt = lambda v: J(pg, f"{K}.E.formatINR({v})").split('.')[0]
        check(t + ' Today’s sales equals the paid bills (' + fmt(paid) + ')', fmt(paid) in nums[0].replace('\n', ' '), (fmt(paid), nums[0]))
        check(t + ' Bills paid shows 3', nums[1].split('\n')[1].strip() == '3', nums[1])
        check(t + ' To collect shows the 1 printed, unpaid bill and its amount', fmt(owed) in nums[2] and '1 bill' in nums[2], (fmt(owed), nums[2]))
        check(t + ' Average bill = sales / 3', fmt(paid // 3) in nums[3] or fmt(round(paid / 3)) in nums[3], (fmt(paid // 3), nums[3]))
        side = pg.locator('.erp-nav .erp-nl').all_inner_texts()
        # Owner 27 Dec 2026: one list in plain sections (Operations, Accounts, Team & shop), each page once, no welcome.
        # Owner 31 Dec 2026: Home, then five groups that fold out, each with its pages.
        check(t + ' side panel: Home first, then the five groups', side[0] == 'Home' and J(pg, "[...document.querySelectorAll('#erp-side [data-act=sideGroup] .erp-nl')].map(e=>e.textContent).join(',')") == 'Serving Station,Kitchen Station,Liquor Station,Office,Settings', side)
        check(t + ' the groups hold the pages', all(x in J(pg, "[...document.querySelectorAll('#erp-side [data-act=nav] .erp-nl')].map(e=>e.textContent)") for x in ['New bill', 'Tables', 'Orders', 'Reservations', 'Bills', 'Kitchen screen', 'Menu', 'Stock', 'Reports', 'Accounts', 'Close day', 'Staff', 'All settings']), side)
        check(t + ' no welcome in the list', pg.locator('#erp-side .erp-hello').count() == 0 and 'Good morning' not in pg.inner_text('#erp-side'))
        check(t + ' the sidebar button says what it does', J(pg, "document.querySelector('.erp-tog').getAttribute('aria-label')") in ('Show sidebar', 'Hide sidebar', 'Keep sidebar open'))
        over = J(pg, "[...document.querySelectorAll('.erp *')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.right>innerWidth+1}).length")
        check(t + ' nothing spills off the side', over == 0, over)
        check(t + ' no script errors', not errs, errs)
        pg.close()
    # Phones keep the classic Home; tablets (touch, 600 px and wider) get the computer layout since 26 Dec 2026
    for w, h, touch in [(390, 844, True), (1180, 820, True)]:
        pg = br.new_page(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=w < 500); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        setup(pg)
        if w < 500:
            check(f'[{w} touch] phone keeps the classic Home', pg.locator('.kd').count() == 0 and pg.locator('.kd-shell').count() == 0 and J(pg, f"{K}.UI.screen") == 'home')
        else:  # owner 26 Dec 2026: tablets get the computer layout (left list, top bar), never the phone one
            check(f'[{w} touch] tablet gets the computer layout', J(pg, "window.__kiroLayout.family()") == 'desk' and pg.locator('.kd-shell .erp-side').count() == 1 and J(pg, f"{K}.UI.screen") == 'home')
        check(f'[{w} touch] no script errors', not errs, errs)
        pg.close()
    br.close()
print(f'{ok} passed, {bad} failed')
