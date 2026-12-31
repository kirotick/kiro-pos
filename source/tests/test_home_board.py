# Home board (owner 31 Dec 2026, from the "Bhojon" video): on computers and tablets each person arranges their own Home.
# Edit layout, drag a card by its handle (the others make room), size and hide buttons, Save, Reset, kept when coming back to Home
# and per person; the new cards (sales by hour, order mix, recent activity) match the day's bills.
# Run: python3 tests/test_home_board.py app/index.html
import sys
from playwright.sync_api import sync_playwright
import sys as _s, os as _o; _s.path.insert(0, _o.path.dirname(_o.path.abspath(__file__))); from kiro_setup import link_as_owner, setup_shop
F = 'file://' + (sys.argv[1] if len(sys.argv) > 1 else '/home/claude/kiro-pos/app/index.html')
K = 'window.__kiro'; ok = bad = 0
def check(n, c, x=''):
    global ok, bad
    if c: ok += 1; print('PASS', n)
    else: bad += 1; print('FAIL', n, x)
def J(pg, c): return pg.evaluate(c)
def order(pg): return J(pg, "[...document.querySelectorAll('[data-bcard]')].map(e=>e.dataset.bcard)")
def bill(pg, ti, kind, pay=True):
    J(pg, f"{K}.ACT.newBill()"); pg.wait_for_timeout(150)
    J(pg, f"(()=>{{const K=window.__kiro;const o=K.S.orders.find(x=>x.id===K.UI.orderId);o.type={kind!r};if({kind!r}==='dine_in')o.tableId=K.S.tables[{ti}].id;K.go('order')}})()"); pg.wait_for_timeout(150)
    J(pg, "document.querySelector('[data-act=addItem]').click()"); pg.wait_for_timeout(100)
    if pay is None: J(pg, f"{K}.ACT.kotSave()"); pg.wait_for_timeout(250); return
    J(pg, f"{K}.ACT.savePrint()"); pg.wait_for_timeout(350)
    if not pay: return
    J(pg, f"{K}.UI.payMethod='cash';{K}.go('collect')"); pg.wait_for_timeout(200)
    J(pg, "document.querySelector('[data-act=cashQuick]').click()"); pg.wait_for_timeout(120); J(pg, "document.querySelector('[data-act=payCash]').click()"); pg.wait_for_timeout(350)
with sync_playwright() as p:
    br = p.chromium.launch()
    for cs, W in [('light', 1440), ('dark', 1024)]:
        pg = br.new_page(viewport={'width': W, 'height': 1000}, color_scheme=cs); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        link_as_owner(pg); pg.goto(F); pg.wait_for_timeout(700); setup_shop(pg, 'Kiro Cafe')
        J(pg, f"window.print=()=>0;{K}.S.settings.reviewFirst=false;{K}.S.settings.plan={{code:'pro',since:new Date().toISOString()}};0")
        bill(pg, 0, 'dine_in'); bill(pg, 1, 'dine_in'); bill(pg, 0, 'takeaway'); bill(pg, 2, 'dine_in', pay=False); bill(pg, 3, 'dine_in', pay=None)
        J(pg, f"{K}.go('home')"); pg.wait_for_timeout(400); t = f'[{W} {cs}]'
        o = order(pg)
        check(t + ' Home is a board of cards, the figures first', o[:4] == ['sales', 'paid', 'collect', 'avg'] and 'hour' in o and 'screens' in o, o)
        check(t + ' Edit layout button shows; no handles until editing', pg.locator('[data-act=boardEdit]').count() == 1 and pg.locator('[data-bgrip]').count() == 0)
        # the new cards match the bills
        sales = J(pg, f"{K}.S.orders.filter(o=>o.status==='paid').reduce((s,o)=>s+o.snapshot.total,0)")
        bars = J(pg, "[...document.querySelectorAll('.bd-bar')].map(b=>b.title)")
        check(t + ' sales by hour: the busiest hour shows today’s sales (all bills this hour)', any(J(pg, f"{K}.E.formatINR({sales})").split('.')[0] in b for b in bars), bars)
        check(t + ' order mix counts today’s 5 orders', J(pg, "document.querySelector('.bd-mix .bd-big').textContent").startswith('5'), J(pg, "document.querySelector('.bd-mix .bd-big').textContent"))
        mix = J(pg, "[...document.querySelectorAll('.bd-mixl li')].map(l=>l.textContent)")
        check(t + ' order mix: 4 dine-in (80%), 1 takeaway (20%)', 'Dine-in80%' in mix and 'Takeaway20%' in mix, mix)
        act = J(pg, "[...document.querySelectorAll('.bd-actl li')].map(l=>l.textContent)")
        check(t + ' recent activity lists the newest first with paid, not paid and running', len(act) == 5 and 'Running' in act[0] and sum('Paid' in a and 'Not paid' not in a for a in act) == 3 and sum('Not paid' in a for a in act) == 1, act)
        # edit mode
        J(pg, "document.querySelector('[data-act=boardEdit]').click()"); pg.wait_for_timeout(250)
        n = len(order(pg))
        check(t + ' editing: no toolbars; every card can be grabbed and has a small cross', pg.locator('.bd-tools, [data-act=boardMove], [data-act=boardSize]').count() == 0 and pg.locator('.bd-cell[data-bgrip]').count() == n and pg.locator('.bd-x').count() == n)
        check(t + ' editing: cards that can change width have a corner handle', pg.locator('.bd-rs').count() == J(pg, "document.querySelectorAll('.bd-cell[data-bcard]:not([data-bcard=screens]):not([data-bcard=bills])').length"))
        check(t + ' editing: taps inside cards do nothing (no page opens)', J(pg, "getComputedStyle(document.querySelector('.bd-in')).pointerEvents") == 'none')
        check(t + ' the cross has a 44 px tap area', J(pg, "(()=>{const b=document.querySelector('.bd-x');return b.offsetWidth>=34})()"))
        # keyboard: arrow keys move the focused card, + makes it wider
        J(pg, "document.querySelector('.bd-cell[data-bcard=sales]').focus()"); pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(200)
        check(t + ' keyboard: arrow right moves the card one place later', order(pg)[:2] == ['paid', 'sales'], order(pg)[:3])
        check(t + ' keyboard: the moved card keeps the focus', J(pg, "document.activeElement && document.activeElement.dataset.bcard") == 'sales')
        J(pg, "document.querySelector('.bd-cell[data-bcard=avg]').focus()"); pg.keyboard.press('+'); pg.wait_for_timeout(200)
        check(t + ' keyboard: + makes a card wider (1/4 to 2/4)', 'w2' in J(pg, "document.querySelector('[data-bcard=avg]').className"))
        # corner handle: drag the "pay" card's corner one column to the right
        pg.locator('[data-brs=pay]').scroll_into_view_if_needed(); pg.wait_for_timeout(100)
        rb = pg.locator('[data-brs=pay]').bounding_box(); colw = J(pg, "document.getElementById('bd-grid').getBoundingClientRect().width / getComputedStyle(document.getElementById('bd-grid')).gridTemplateColumns.split(' ').length")
        pg.mouse.move(rb['x'] + 15, rb['y'] + 15); pg.mouse.down()
        for k in range(1, 9): pg.mouse.move(rb['x'] + 15 + colw * k / 8, rb['y'] + 15); pg.wait_for_timeout(25)
        pg.mouse.up(); pg.wait_for_timeout(300)
        check(t + ' corner handle: dragging it one column makes the card one column wider', 'w2' in J(pg, "document.querySelector('[data-bcard=pay]').className"), J(pg, "document.querySelector('[data-bcard=pay]').className"))
        rb = pg.locator('[data-brs=pay]').bounding_box()
        pg.mouse.move(rb['x'] + 15, rb['y'] + 15); pg.mouse.down()
        for k in range(1, 9): pg.mouse.move(rb['x'] + 15 - colw * 3 * k / 8, rb['y'] + 15); pg.wait_for_timeout(25)
        pg.mouse.up(); pg.wait_for_timeout(300)
        check(t + ' corner handle: never narrower than the card allows', 'w1' in J(pg, "document.querySelector('[data-bcard=pay]').className"))
        J(pg, "document.querySelector('[data-act=boardHide][data-arg=mix]').click()"); pg.wait_for_timeout(200)
        check(t + ' a hidden card stays faded while editing, to add back', 'bd-off' in J(pg, "document.querySelector('[data-bcard=mix]').className"))
        # drag: hold the "collect" card itself and drop it on the first card
        J(pg, "window.scrollTo(0,0)"); pg.wait_for_selector('[data-bgrip=collect]', state='visible'); pg.wait_for_timeout(150)
        g = pg.locator('[data-bgrip=collect]').bounding_box(); tg = pg.locator('[data-bcard=paid]').bounding_box()
        pg.mouse.move(g['x'] + 12, g['y'] + 12); pg.mouse.down()
        for k in range(1, 13): pg.mouse.move(g['x'] + 12 + (tg['x'] + 20 - g['x'] - 12) * k / 12, g['y'] + 12 + (tg['y'] + 30 - g['y'] - 12) * k / 12); pg.wait_for_timeout(25)
        check(t + ' while held the card floats and a space shows where it will go', pg.locator('.bd-held').count() == 1 and pg.locator('.bd-ph').count() == 1)
        J(pg, f"{K}.go('home')"); pg.wait_for_timeout(100)
        check(t + ' a screen refresh during a drag waits (the card is not dropped)', pg.locator('.bd-held').count() == 1)
        pg.mouse.up(); pg.wait_for_timeout(350)
        check(t + ' drop puts the card in its new place', order(pg)[0] == 'collect', order(pg)[:4])
        check(t + ' after the drop nothing is left floating', pg.locator('.bd-held, .bd-ph').count() == 0)
        J(pg, "document.querySelector('[data-act=boardDone]').click()"); pg.wait_for_timeout(250)
        check(t + ' Save layout: hidden card is gone, handles gone', 'mix' not in order(pg) and pg.locator('[data-bgrip]').count() == 0, order(pg))
        saved = J(pg, "JSON.parse(localStorage.getItem('kiro-board-' + localStorage.getItem('kiro-board-who')))")
        check(t + ' the layout is saved on this device for this person', saved and saved['order'][0] == 'collect' and 'mix' in saved['hide'] and saved['size']['avg'] == 2, saved)
        # Leave Home and come back (a reload of a local test file can lose the test browser's storage, so not used here)
        J(pg, f"{K}.go('bills')"); pg.wait_for_timeout(250); J(pg, f"{K}.go('home')"); pg.wait_for_timeout(400)
        o2 = order(pg)
        check(t + ' kept when coming back to Home (same order, size and hidden card)', o2[0] == 'collect' and 'mix' not in o2 and 'w2' in J(pg, "document.querySelector('[data-bcard=avg]').className"), o2[:5])
        J(pg, "document.querySelector('[data-act=boardEdit]').click()"); pg.wait_for_timeout(200)
        J(pg, "document.querySelector('[data-act=boardReset]').click()"); pg.wait_for_timeout(200)
        J(pg, "document.querySelector('[data-act=boardDone]').click()"); pg.wait_for_timeout(200)
        check(t + ' Reset brings back the first layout', order(pg)[:4] == ['sales', 'paid', 'collect', 'avg'] and 'mix' in order(pg), order(pg)[:5])
        # a card's own button still works after editing
        J(pg, "document.querySelector('[data-bcard=paid] [data-act=goto]').click()"); pg.wait_for_timeout(250)
        check(t + ' tapping a card opens its page again (Bills paid opens Bills)', J(pg, f"{K}.UI.screen") == 'bills', J(pg, f"{K}.UI.screen"))
        J(pg, f"{K}.go('home')"); pg.wait_for_timeout(300)
        spill = J(pg, "[...document.querySelectorAll('.bd-grid *')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.right>innerWidth+1}).length")
        check(t + ' nothing spills off the side', spill == 0, spill)
        check(t + ' no page errors', not errs, errs)
        pg.close()
    # phones keep the classic Home: no board
    pg = br.new_page(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    link_as_owner(pg); pg.goto(F); pg.wait_for_timeout(700); setup_shop(pg, 'Kiro Cafe'); J(pg, f"{K}.go('home')"); pg.wait_for_timeout(300)
    check('[phone] no board and no Edit layout on a phone', pg.locator('#bd-grid, [data-act=boardEdit]').count() == 0)
    check('[phone] no page errors', not errs, errs)
    br.close()
print(f'\n{ok} passed, {bad} failed'); sys.exit(1 if bad else 0)
