# A form being filled in survives background refreshes (owner video 2 Jan 2027: Add an expense reset the amount to 0
# and the ledger to the first one after a sync/table-call refresh). Run: python3 source/tests/test_sheet_keep.py app/index.html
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
REFRESH = "window.__kiro.render()"   # what a sync or a table-call poll does: draw the screen again
with sync_playwright() as p:
    br = p.chromium.launch(); pg = br.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True).new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    link_as_owner(pg); pg.goto(F); pg.wait_for_timeout(700); setup_shop(pg, 'Keep Cafe')
    J(pg, f"{K}.go('expenses')"); pg.wait_for_timeout(300)
    J(pg, f"{K}.ACT.expenseAdd()"); pg.wait_for_timeout(400)
    cats = J(pg, "[...document.querySelectorAll('#exp-cat option')].map(o=>o.value)")
    pg.fill('#exp-amt', '2000'); pg.select_option('#exp-cat', cats[1]); pg.click('.exp-mc >> nth=1'); pg.fill('#exp-note', 'Cylinder')
    J(pg, "document.activeElement&&document.activeElement.blur()")
    for _ in range(3): J(pg, REFRESH); pg.wait_for_timeout(200)
    v = J(pg, "[document.getElementById('exp-amt').value,document.getElementById('exp-cat').value,document.getElementById('exp-note').value,document.getElementById('exp-method').value]")
    check('after background refreshes the amount stays 2000', v[0] == '2000', v)
    check('the picked ledger stays picked', v[1] == cats[1], v)
    check('the note and Paid by stay', v[2] == 'Cylinder' and v[3] != 'cash', v)
    # The typed form still saves the right thing
    pg.click('.exp-save'); pg.wait_for_timeout(500)
    e = J(pg, f"(({K}.S.expenses||[]).slice(-1)[0])||null")
    check('Save expense keeps what was typed (\u20b92000, the picked ledger)', bool(e) and e.get('amountPaise') == 200000 and e.get('category') == cats[1], e)
    # A new form starts clean, and a form nobody has touched still follows refreshes
    J(pg, f"{K}.ACT.expenseAdd()"); pg.wait_for_timeout(400)
    check('a new form starts empty', J(pg, "document.getElementById('exp-amt').value") == '')
    J(pg, "document.getElementById('exp-amt').setAttribute('data-mark','old')"); J(pg, REFRESH); pg.wait_for_timeout(200)
    check('an untouched form is still redrawn by a refresh', J(pg, "!document.querySelector('#exp-amt[data-mark]')"))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    check('no page errors', not errs, errs[:3])
    br.close()
print(f'{ok} passed, {bad} failed')
raise SystemExit(1 if bad else 0)
