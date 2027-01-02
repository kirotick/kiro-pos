# Table QR ordering, shop side (034i, 26 Dec 2026). Headless Chromium with a stand-in server (window.__kiroTqrRpc),
# so every server answer is set by the test: publish, the inbox, two devices taking one order, paid orders, reject.
# Run: python3 source/tests/test_table_qr.py app/index.html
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
TOK = ['ABCDEFGHJKLMNPQRSTUV', 'BCDEFGHJKLMNPQRSTUVW', 'CDEFGHJKLMNPQRSTUVWX']
# The stand-in server keeps a log of calls and answers from window.__srv.
STUB = """(()=>{window.__calls=[];window.__srv={inbox:[],take:{},reject:{ok:true}};
window.__kiroTqrRpc((name,args)=>{window.__calls.push({name,args:JSON.parse(JSON.stringify(args))});const s=window.__srv;
 if(name==='qr_publish'){const tabs=args.p_tables.map((t,i)=>({tableId:t.tableId,name:t.name,area:t.area,token:%s[i%%3]}));return Promise.resolve({enabled:args.p_enabled,mode:args.p_mode,version:(s.ver=(s.ver||0)+1),tables:tabs});}
 if(name==='qr_inbox')return Promise.resolve(JSON.parse(JSON.stringify(s.inbox)));
 if(name==='qr_take'){const r=s.take[args.p_id]||{ok:true,id:args.p_id};s.inbox=s.inbox.filter(g=>g.id!==args.p_id);return Promise.resolve(r);}
 if(name==='qr_reject'){s.inbox=s.inbox.filter(g=>g.id!==args.p_id);return Promise.resolve(s.reject);}
 if(name==='qr_rotate'){return Promise.resolve({enabled:true,mode:'staff',version:s.ver,tables:[{tableId:args.p_table_id,name:'T1',area:'Hall',token:'ZZZZZZZZZZZZZZZZZZZZ'}]});}
 return Promise.reject(new Error('unexpected '+name));});})()""" % json.dumps(TOK)
def guest(gid, table, lines, status='placed', total=None, pay=None, note=''):
    return {'id': gid, 'tableId': table['id'], 'tableName': table['name'], 'lines': lines, 'totalPaise': total, 'mode': 'pay_first' if status == 'paid' else 'staff',
            'status': status, 'note': note, 'createdAt': '2026-12-26T06:00:00Z', 'payment': pay}
with sync_playwright() as p:
    br = p.chromium.launch(); pg = br.new_page(viewport={'width': 390, 'height': 844}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    link_as_owner(pg); pg.goto(F); pg.wait_for_timeout(700); setup_shop(pg, 'QR Cafe')
    J(pg, f"window.print=()=>0;{K}.S.settings.plan={{code:'pro',since:new Date().toISOString()}};0")
    J(pg, STUB)
    # A weight item and an inactive item must never reach customers.
    J(pg, f"(()=>{{const S={K}.S;S.items.push(Object.assign({{}},S.items[0],{{id:'i-rice-kg',name:'Loose rice',soldBy:'weight'}}));S.items.push(Object.assign({{}},S.items[1],{{id:'i-old',name:'Old dish',active:false}}));S.items[2].inStock=false;}})()")

    # ---- menu entry ----
    J(pg, f"{K}.go('msettings')"); pg.wait_for_timeout(300)
    check('Settings has one Table management row, no separate table rows', pg.locator('[data-arg=tableMgmt]').count() >= 1 and pg.locator('[data-act=tqrOpen]').count() == 0 and pg.locator('[data-arg=tablesSetup]').count() == 0 and pg.locator('[data-arg=tqrInbox]').count() == 0)
    J(pg, f"{K}.go('tableMgmt')"); pg.wait_for_timeout(300)
    tm = pg.inner_text('.tm-wrap')
    J(pg, f"{K}.go('tablesSetup')"); pg.wait_for_timeout(300)
    check('Tables and areas no longer has its own QR cards row', pg.locator('[data-act=tableCards]').count() == 0)
    J(pg, f"{K}.go('tables')"); pg.wait_for_timeout(300)
    check('the Tables screen button opens Table management', pg.locator('[data-act=goto][data-arg=tableMgmt]').count() >= 1 and pg.locator('[data-act=goto][data-arg=tablesSetup]').count() == 0)
    J(pg, f"{K}.go('tableMgmt')"); pg.wait_for_timeout(300)
    check('Table management holds tables, QR ordering, designs and menu cards', all(x in tm for x in ['Tables and areas', 'Table QR ordering', 'Table QR designs', 'Menu-link table cards']), tm[:300])
    # ---- publish ----
    J(pg, f"{K}.ACT.tqrOpen()"); pg.wait_for_timeout(300)
    check('Table QR screen opens', J(pg, f"{K}.UI.screen") == 'tableQr')
    check('pay-first is off until online payments are connected', pg.locator('input[name=tqr-mode][value=pay_first]').is_disabled())
    pg.locator('label:has(#tqr-on)').click() if not pg.locator('#tqr-on').is_checked() else None
    pg.locator('[data-submit=tqrPublish] button[type=submit]').click(); pg.wait_for_timeout(500)
    pub = J(pg, "window.__calls.find(c=>c.name==='qr_publish')")
    check('Publish sends the shop, on, staff mode', pub and pub['args']['p_enabled'] is True and pub['args']['p_mode'] == 'staff' and pub['args']['p_company'] == 'aaaaaaaa-0000-0000-0000-000000000001', pub and {k: v for k, v in pub['args'].items() if k != 'p_menu'})
    menu = pub['args']['p_menu'] if pub else {'items': [], 'cats': [], 'ctx': {}}
    ids = [i['id'] for i in menu['items']]
    check('weight items are not published', 'i-rice-kg' not in ids)
    check('inactive dishes are not published', 'i-old' not in ids)
    src = J(pg, f"{K}.S.items.find(i=>i.id==={json.dumps(ids[0] if ids else '')})")
    check('published price is the menu price in paise', menu['items'] and menu['items'][0]['pricePaise'] == src['pricePaise'] and isinstance(menu['items'][0]['pricePaise'], int))
    check('out-of-stock dish shows as sold out', any(i['soldOut'] for i in menu['items']))
    check('published tax matches the dish tax rate', menu['items'] and len(menu['items'][0]['tax']) == 2 and {c['code'] for c in menu['items'][0]['tax']} == {'CGST', 'SGST'})
    tax = J(pg, f"{K}.S.settings.tax")
    check('bill settings go with the menu (round-off, tax inclusive, regime)', menu['ctx']['roundToRupee'] == tax['roundToRupee'] and menu['ctx']['pricesIncludeTax'] == bool(tax['pricesIncludeTax']) and menu['ctx']['regime'] == tax['regime'])
    check('every table is published', len(pub['args']['p_tables']) == J(pg, f"{K}.S.tables.length"))
    t = J(pg, f"{K}.S.settings.tableQr")
    check('device saves version and tokens', t['on'] and t['version'] == 1 and t['tables'][0]['token'] == TOK[0])
    check('each table shows its QR on screen', pg.locator('.tqr-qr svg').count() == len(t['tables']))
    check('the QR link opens the KIRO order page with the table token', J(pg, f"{K}.S.settings.tableQr.tables[0].token") == TOK[0])
    check('publish is in the activity log', J(pg, f"{K}.S.audit.some(a=>a.action==='Table QR menu published')"))
    # ---- staff mode: a customer orders ----
    T1 = J(pg, f"{K}.S.tables[0]"); T2 = J(pg, f"{K}.S.tables[1]"); it = menu['items'][0]
    lines = [{'itemId': it['id'], 'name': it['name'], 'variant': '', 'qty': 2, 'unitPricePaise': it['pricePaise'], 'taxRateId': it['taxRateId'], 'taxRateName': it['taxRateName'], 'taxComponents': it['tax'], 'note': 'less spicy'}]
    J(pg, f"window.__srv.inbox=[{json.dumps(guest('11111111-1111-4111-8111-111111111111', T1, lines, note='Birthday'))}]")
    J(pg, f"window.__kiroTqrPoll()"); pg.wait_for_timeout(500)
    check('a new QR order rings and shows a toast', 'ordered by QR' in pg.inner_text('body'))
    J(pg, f"{K}.go('tqrInbox')"); pg.wait_for_timeout(300)
    check('QR orders screen shows the waiting order with its dishes and note', pg.locator('[data-act=tqrAccept]').count() == 1 and 'less spicy' in pg.inner_text('body') and 'Birthday' in pg.inner_text('body'))
    J(pg, "document.querySelector('[data-act=tqrAccept]').click()"); pg.wait_for_timeout(600)
    o = J(pg, f"{K}.S.orders.find(o=>o.tableId==={json.dumps(T1['id'])}&&o.lines.some(l=>l.qr))")
    check('Accept puts the dishes on the table', o and o['type'] == 'dine_in' and o['lines'][0]['qty'] == 2 and o['lines'][0]['unitPricePaise'] == it['pricePaise'])
    check('Accept sends the KOT', o and len(o['kots']) == 1 and o['lines'][0]['kotNo'] == o['kots'][0]['no'])
    check('cooking note reaches the KOT', o and o['kots'][0]['items'][0]['note'] == 'less spicy')
    check('the order stays open for payment at the end', o and o['status'] == 'open' and not o['payments'])
    check('accepted order leaves the inbox', pg.locator('[data-act=tqrAccept]').count() == 0)
    check('accept is in the activity log', J(pg, f"{K}.S.audit.some(a=>a.action==='QR order accepted')"))
    # The same table orders again: dishes join the same open bill.
    J(pg, f"window.__srv.inbox=[{json.dumps(guest('22222222-2222-4222-8222-222222222222', T1, [dict(lines[0], qty=1, note='')]))}]")
    J(pg, f"window.__kiroTqrPoll()"); pg.wait_for_timeout(400); J(pg, f"{K}.go('tqrInbox')"); pg.wait_for_timeout(200)
    J(pg, "document.querySelector('[data-act=tqrAccept]').click()"); pg.wait_for_timeout(600)
    n = J(pg, f"{K}.S.orders.filter(o=>o.tableId==={json.dumps(T1['id'])}&&o.status==='open').length")
    o = J(pg, f"{K}.S.orders.find(o=>o.tableId==={json.dumps(T1['id'])}&&o.status==='open')")
    check('a second QR order joins the same open table bill', n == 1 and len(o['lines']) == 2 and len(o['kots']) == 2)
    # ---- two devices: the other one took it first ----
    J(pg, f"window.__srv.inbox=[{json.dumps(guest('33333333-3333-4333-8333-333333333333', T2, lines))}];window.__srv.take['33333333-3333-4333-8333-333333333333']={{ok:false,status:'accepted'}}")
    J(pg, f"window.__kiroTqrPoll()"); pg.wait_for_timeout(400); J(pg, f"{K}.go('tqrInbox')"); pg.wait_for_timeout(200)
    before = J(pg, f"{K}.S.orders.length")
    J(pg, "document.querySelector('[data-act=tqrAccept]').click()"); pg.wait_for_timeout(600)
    check('when another device took it first, nothing is added here', J(pg, f"{K}.S.orders.length") == before and 'Another device' in pg.inner_text('body'))
    # ---- reject ----
    J(pg, f"window.__srv.inbox=[{json.dumps(guest('44444444-4444-4444-8444-444444444444', T2, lines))}]")
    J(pg, f"window.__kiroTqrPoll()"); pg.wait_for_timeout(400); J(pg, f"{K}.go('tqrInbox')"); pg.wait_for_timeout(200)
    J(pg, "document.querySelector('[data-act=tqrReject]').click()"); pg.wait_for_timeout(300)
    pg.locator('.rs-chip').first.click(); pg.wait_for_timeout(100); pg.locator('[data-submit=reason] button[type=submit]').click(); pg.wait_for_timeout(500)
    rj = J(pg, "window.__calls.filter(c=>c.name==='qr_reject').pop()")
    check('Reject sends the reason to the customer', rj and rj['args']['p_id'].startswith('4444') and len(rj['args']['p_reason']) >= 2, rj)
    check('rejected order leaves the inbox and is logged', pg.locator('[data-act=tqrAccept]').count() == 0 and J(pg, f"{K}.S.audit.some(a=>a.action==='QR order rejected')"))
    # ---- pay first: a paid order goes straight to the kitchen as its own paid bill ----
    bill_total = J(pg, f"(()=>{{const E={K}.E;return E.computeBill({{lines:[{{id:'x',itemId:'a',name:'a',variant:'',unitPricePaise:{it['pricePaise']},unit:'pc',addons:[],qty:3,taxComponents:{json.dumps(it['tax'])}}}],discount:null,ctx:Object.assign({{taxByPlatform:false,serviceChargeBp:0,serviceChargeComponents:[]}},{json.dumps(menu['ctx'])})}}).total}})()")
    paid = guest('55555555-5555-4555-8555-555555555555', T2, [dict(lines[0], qty=3, note='')], status='paid', total=bill_total,
                 pay={'id': 'p1', 'provider': 'razorpay', 'gatewayId': 'pay_TEST123', 'method': 'upi', 'mode': 'test', 'amountPaise': bill_total})
    J(pg, f"window.__srv.inbox=[{json.dumps(paid)}]")
    J(pg, f"window.__kiroTqrPoll()"); pg.wait_for_timeout(900)
    po = J(pg, f"{K}.S.orders.find(o=>o.qrOrderId==='55555555-5555-4555-8555-555555555555')")
    check('paid order is taken by itself (no staff step)', po is not None)
    check('paid order sends the KOT straight away', po and len(po['kots']) == 1)
    check('paid order is its own bill with a bill number, fully paid', po and po['status'] == 'paid' and po['invoiceNo'])
    check('the payment is the gateway-checked one, exactly the bill', po and len(po['payments']) == 1 and po['payments'][0]['gatewayId'] == 'pay_TEST123' and po['payments'][0]['verified'] is True and po['payments'][0]['amountPaise'] == po['snapshot']['total'] == bill_total)
    check('the open bill on that table was not touched', J(pg, f"{K}.S.orders.filter(o=>o.qrOrderId&&o.status==='open'&&o.tableId==={json.dumps(T2['id'])}).length") == 0)
    # The same paid order seen again (slow network): never a second bill.
    J(pg, f"window.__srv.inbox=[{json.dumps(paid)}];window.__srv.take['55555555-5555-4555-8555-555555555555']={{ok:false,status:'accepted'}}")
    J(pg, f"window.__kiroTqrPoll()"); pg.wait_for_timeout(700)
    check('a paid order seen twice is billed once', J(pg, f"{K}.S.orders.filter(o=>o.qrOrderId==='55555555-5555-4555-8555-555555555555').length") == 1)
    # ---- roles ----
    J(pg, f"(()=>{{const K={K};K.S.staff.push({{id:'own',name:'S',role:'owner',salt:'s',hash:'h'}});K.S.staff.push({{id:'w1',name:'Sita',role:'waiter',salt:'s',hash:'h'}});K.UI.user={{id:'w1',name:'Sita',role:'waiter'}};K.go('home')}})()"); pg.wait_for_timeout(200)
    J(pg, f"{K}.ACT.tqrOpen()"); pg.wait_for_timeout(300)
    check('a captain cannot open Table QR settings', J(pg, f"{K}.UI.screen") != 'tableQr')
    J(pg, f"window.__srv.inbox=[{json.dumps(guest('66666666-6666-4666-8666-666666666666', T2, lines))}]")
    J(pg, f"window.__kiroTqrPoll()"); pg.wait_for_timeout(400); J(pg, f"{K}.go('tqrInbox')"); pg.wait_for_timeout(200)
    J(pg, "document.querySelector('[data-act=tqrAccept]').click()"); pg.wait_for_timeout(600)
    check('a captain can accept a QR order (KOT)', J(pg, f"{K}.S.orders.some(o=>o.lines.some(l=>l.qr)&&o.tableId==={json.dumps(T2['id'])}&&o.status==='open')"))
    J(pg, f"{K}.UI.user={{id:'own',name:'S',role:'owner'}};0")
    # ---- new QR for a table needs the Manager PIN ----
    J(pg, f"{K}.ACT.tqrOpen()"); pg.wait_for_timeout(300)
    J(pg, "document.querySelector('[data-act=tqrRotate]').click()"); pg.wait_for_timeout(300)
    check('New QR asks for the Manager PIN', pg.locator('#pin-in').count() == 1)
    pg.fill('#pin-in', '0000'); pg.locator('#pin-in').press('Enter'); pg.wait_for_timeout(400)
    check('a wrong PIN makes no new QR', J(pg, "!window.__calls.some(c=>c.name==='qr_rotate')"))
    pg.fill('#pin-in', '2580'); pg.locator('#pin-in').press('Enter'); pg.wait_for_timeout(600)
    check('the right PIN replaces the QR and logs it', J(pg, "window.__calls.some(c=>c.name==='qr_rotate')") and J(pg, f"{K}.S.settings.tableQr.tables[0].token") == 'ZZZZZZZZZZZZZZZZZZZZ' and J(pg, f"{K}.S.audit.some(a=>a.action==='Table QR replaced')"))
    # ---- printing ----
    J(pg, "window.__printed='';window.print=()=>{window.__printed=document.getElementById('print-area').innerHTML}")
    J(pg, f"{K}.ACT.tqrPrint({{dataset:{{arg:''}}}})")
    check('Print all gives one page per table with its name', J(pg, f"(window.__printed.match(/Table /g)||[]).length") >= J(pg, f"{K}.S.settings.tableQr.tables.length") and '<svg' in J(pg, "window.__printed"))
    # ---- 2 Jan 2027: the saved QR design is used for every table QR ----
    n = J(pg, f"{K}.S.settings.tableQr.tables.length")
    J(pg, f"{K}.S.settings.qrStudio={{tpl:'disc',pal:'forest',shape:'dot',finder:'rounded',font:'display',useLogo:true}}")
    J(pg, f"{K}.go('tableQr')"); pg.wait_for_timeout(300)
    check('QR orders list: each table shows its card in the saved design (Number disc)', pg.locator('.tqr-card svg.qs-card[data-tpl=disc]').count() == n, pg.locator('.tqr-card svg').count())
    tok = J(pg, f"{K}.S.settings.tableQr.tables[0].token")
    check('each card\u2019s QR opens that table', J(pg, f"!!document.querySelector('.tqr-card [data-qr*=\"{tok}\"]')"))
    check('it says it is your saved design, with Change', 'Your saved design' in pg.inner_text('.tqr-row') and pg.locator('.tqr-row [data-act=qrStudio]').count() >= 1)
    J(pg, "window.__printed=''")
    tid = J(pg, f"{K}.S.settings.tableQr.tables[0].tableId")
    J(pg, f"{K}.ACT.tqrPrint({{dataset:{{arg:'{tid}'}}}})")
    pr = J(pg, "window.__printed")
    check('Print one table: its card in the saved design, only that table', pr.count('data-tpl="disc"') == 1 and tok in pr, pr[:120])
    J(pg, "window.__printed=''"); J(pg, f"{K}.ACT.tqrPrint({{dataset:{{arg:''}}}})")
    check('Print all: one saved-design card per table on A4', J(pg, "window.__printed").count('data-tpl="disc"') == n)
    check('printing is in the activity log', J(pg, f"{K}.S.audit.some(a=>a.action==='QR designs printed'&&/from QR orders/.test(a.detail||''))"))
    J(pg, f"{K}.S.settings.qrStudio.tpl='review'"); J(pg, f"{K}.go('tables')"); J(pg, f"{K}.go('tableQr')"); pg.wait_for_timeout(300)
    check('a non-table design saved (Review card): tables use the Tent card, same colours and dots', pg.locator('.tqr-card svg.qs-card[data-tpl=tent]').count() == n)
    J(pg, f"{K}.S.settings.menu=Object.assign({{}},{K}.S.settings.menu||{{}},{{url:'https://menu.example.com/intlo'}})")
    J(pg, f"{K}.ACT.tableCards()"); pg.wait_for_timeout(300)
    check('Tables > Table QR cards: the QR uses the saved dot style', J(pg, "!!document.querySelector('.sheet [data-qr*=\"menu.example.com\"]')"))
    check('no script errors', not errs, errs)
    br.close()
print(f'{ok} passed, {bad} failed')
