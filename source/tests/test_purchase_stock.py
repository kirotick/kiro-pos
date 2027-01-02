# Office stage 1 (2 Jan 2027): a purchase entered as an expense adds stock in. Run: python3 source/tests/test_purchase_stock.py app/index.html
import sys, os, json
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
def item(pg, i): return J(pg, f"{K}.S.stock.find(x=>x.id==='{i}')")
def open_form(pg):
    J(pg, f"{K}.ACT.expenseAdd()"); pg.wait_for_timeout(400)
def save(pg): pg.click('.exp-save'); pg.wait_for_timeout(400)
def err(pg): return J(pg, "(document.getElementById('sheet-err')||{textContent:''}).textContent")
with sync_playwright() as p:
    br = p.chromium.launch(); pg = br.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True).new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    link_as_owner(pg); pg.goto(F); pg.wait_for_timeout(700); setup_shop(pg, 'Buy Cafe')
    # Rice 2 kg at Rs 50/kg, Oil 1 l at Rs 180/l (qty in thousandths, prices in paise per unit)
    J(pg, f"(()=>{{const S={K}.S;S.stock=S.stock||[];S.stockMoves=S.stockMoves||[];S.stock.push({{id:'st-rice',name:'Rice',unit:'kg',qty:2000,avgCost:5000,lastCost:5000}},{{id:'st-oil',name:'Oil',unit:'l',qty:1000,avgCost:18000,lastCost:18000}});}})()")
    J(pg, f"{K}.go('expenses')"); pg.wait_for_timeout(300)
    open_form(pg)
    check('Add an expense has "Add items bought", closed at first', pg.locator('.pb-open').count() == 1 and J(pg, "document.querySelector('.pb-lines').hidden") is True)
    pg.click('.pb-open'); pg.wait_for_timeout(200)
    check('tapping it opens one line: item, how much, cost', pg.locator('.pb-row').count() == 1 and pg.locator('.pb-row select option').count() == 3)
    pg.select_option('#pb-item-0', 'st-rice'); pg.fill('#pb-qty-0', '5'); pg.fill('#pb-amt-0', '300')
    pg.click('.pb-more'); pg.wait_for_timeout(200)
    pg.select_option('#pb-item-1', 'st-oil'); pg.fill('#pb-qty-1', '2'); pg.fill('#pb-amt-1', '360')
    check('it shows the running total', 'Rs' in pg.inner_text('.pb-sum') or '660' in pg.inner_text('.pb-sum'), pg.inner_text('.pb-sum'))
    pg.fill('#exp-amt', '500'); save(pg)
    check('items that do not add up to the amount are refused in plain words', 'add up to' in err(pg) and len(J(pg, f"{K}.S.expenses")) == 0, err(pg))
    pg.fill('#exp-amt', ''); J(pg, f"{K}.render()"); pg.wait_for_timeout(200)
    check('a background refresh keeps the typed lines', pg.input_value('#pb-qty-1') == '2')
    save(pg)
    e = J(pg, f"{K}.S.expenses.slice(-1)[0]")
    check('empty amount is filled with the items total (Rs 660) and the expense is saved', e and e['amountPaise'] == 66000, e)
    check('the expense keeps its items and a note listing them', e and len(e.get('items', [])) == 2 and 'Rice 5 kg' in (e.get('note') or ''), e)
    r, o = item(pg, 'st-rice'), item(pg, 'st-oil')
    check('Rice goes from 2 kg to 7 kg', r['qty'] == 7000, r)
    check('Rice average price is weighted: (Rs 100 + Rs 300) / 7 kg = Rs 57.14/kg', r['avgCost'] == 5714 and r['lastCost'] == 6000, r)
    check('Oil goes from 1 l to 3 l', o['qty'] == 3000, o)
    mv = J(pg, f"{K}.S.stockMoves.filter(m=>m.expId==='{e['id']}')")
    check('one stock-in line per item, tied to the expense, with its cost', len(mv) == 2 and all(m['kind'] == 'in' for m in mv) and sorted(m['valuePaise'] for m in mv) == [30000, 36000], mv)
    check('the purchase is in the activity log', J(pg, f"{K}.S.audit.some(a=>a.action==='Purchase added to stock')"))
    # wrong lines
    open_form(pg); pg.click('.pb-open'); pg.select_option('#pb-item-0', 'st-rice'); pg.fill('#pb-amt-0', '100'); save(pg)
    check('a line without a quantity is refused', 'how much' in err(pg), err(pg))
    pg.fill('#pb-qty-0', '1'); pg.click('.pb-more'); pg.select_option('#pb-item-1', 'st-rice'); pg.fill('#pb-qty-1', '1'); pg.fill('#pb-amt-1', '100'); save(pg)
    check('the same item twice is refused', 'twice' in err(pg), err(pg))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    # a normal expense is untouched
    n0 = len(J(pg, f"{K}.S.stockMoves"))
    open_form(pg); pg.fill('#exp-amt', '250'); save(pg)
    check('a normal expense (items not opened) adds no stock', len(J(pg, f"{K}.S.stockMoves")) == n0 and J(pg, f"{K}.S.expenses.length") == 2)
    # Stock: a line of the purchase cannot be deleted alone
    mid = mv[0]['id']
    J(pg, f"{K}.ACT.delAsk({{dataset:{{kind:'stockMove',arg:'{mid}'}}}})"); pg.wait_for_timeout(300)
    check('Stock: a line of the purchase cannot be deleted on its own', 'Delete that purchase there' in J(pg, "document.getElementById('toast').innerText"))
    # Delete the purchase in Expenses: matching out lines, stock back, average back
    J(pg, f"{K}.ACT.delAsk({{dataset:{{kind:'expense',arg:'{e['id']}'}}}})"); pg.wait_for_timeout(500)
    if pg.locator('[data-act=delDo]').count() == 0:
        J(pg, f"{K}.UI.sheet=null"); J(pg, f"{K}.openSheet && {K}.openSheet('delConfirm',{{kind:'expense',id:'{e['id']}'}})"); pg.wait_for_timeout(300)
    txt = pg.inner_text('.sheet') if pg.locator('.sheet').count() else ''
    check('the delete screen says stock goes down', 'Stock goes down' in txt and 'Rice 5 kg' in txt, txt[:300])
    if pg.locator('[data-act=delDo]').count(): pg.click('[data-act=delDo]'); pg.wait_for_timeout(400)
    r = item(pg, 'st-rice')
    check('Rice is back to 2 kg and exactly Rs 50/kg (Rs 50 last price)', r['qty'] == 2000 and r['avgCost'] == 5000 and r['lastCost'] == 5000, r)
    rv = J(pg, f"{K}.S.stockMoves.filter(m=>m.why==='reversed')")
    check('a "Purchase deleted" out line per item; nothing erased', len(rv) == 2 and len(J(pg, f"{K}.S.stockMoves.filter(m=>m.expId==='{e['id']}')")) == 2, rv)
    check('the expense is gone', not J(pg, f"{K}.S.expenses.some(x=>x.id==='{e['id']}')"))
    # Partly used: cannot delete
    open_form(pg); pg.click('.pb-open'); pg.select_option('#pb-item-0', 'st-oil'); pg.fill('#pb-qty-0', '1'); pg.fill('#pb-amt-0', '180'); save(pg)
    e2 = J(pg, f"{K}.S.expenses.slice(-1)[0]")
    J(pg, f"(()=>{{const x={K}.S.stock.find(y=>y.id==='st-oil');x.qty=500;}})()")
    J(pg, f"{K}.ACT.delAsk({{dataset:{{kind:'expense',arg:'{e2['id']}'}}}})"); pg.wait_for_timeout(300)
    check('a purchase already partly used cannot be deleted (use Count)', 'already used' in J(pg, "document.getElementById('toast').innerText"))
    # Who sees it
    J(pg, f"{K}.UI.user && ({K}.UI.user.role='cashier')"); open_form(pg)
    check('someone who cannot change stock does not see Add items bought', pg.locator('.pb-open').count() == 0)
    check('no page errors', not errs, errs[:3])
    br.close()
print(f'{ok} passed, {bad} failed')
raise SystemExit(1 if bad else 0)
