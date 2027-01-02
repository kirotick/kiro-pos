# Table calls (034v, 1 Jan 2027): guest taps Call waiter / Bill / Water on the QR page; staff devices ring; "I'm going" then "Done".
# Headless Chromium with a stand-in server (window.__kiroTqrRpc). Run: python3 source/tests/test_table_calls.py app/index.html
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
STUB = """(()=>{window.__calls=[];window.__srv={calls:[],ack:{},missing:false,waiters:{canEdit:true,tables:[],people:[{userId:'u-ravi',name:'Ravi Kumar',role:'waiter'},{userId:'u-mani',name:'Mani',role:'manager'}]}};
window.__kiroTqrRpc((name,args)=>{window.__calls.push({name,args:JSON.parse(JSON.stringify(args))});const s=window.__srv;
 if(s.missing&&name.indexOf('qr_call')===0)return Promise.reject(new Error('Could not find the function public.qr_calls(p_company) in the schema cache'));
 if(name==='qr_inbox')return Promise.resolve([]);
 if(name==='qr_waiters')return Promise.resolve(JSON.parse(JSON.stringify(s.waiters)));
 if(name==='qr_waiter_set'){if(args.p_user==='u-bad')return Promise.reject(new Error('invalid_input: pick a waiter, captain or manager who has a login'));s.waiters.tables=s.waiters.tables.filter(r=>r.tableId!==args.p_table_id);if(args.p_user)s.waiters.tables.push({tableId:args.p_table_id,userId:args.p_user});return Promise.resolve({ok:true});}
 if(name==='qr_calls')return Promise.resolve(JSON.parse(JSON.stringify(s.calls)));
 if(name==='qr_call_ack'){const r=s.ack[args.p_id]||{ok:true,id:args.p_id,status:'coming',ackName:'Ravi Kumar'};if(r.ok)s.calls.forEach(c=>{if(c.id===args.p_id){c.status='coming';c.ackName=r.ackName;}});return Promise.resolve(r);}
 if(name==='qr_call_done'){s.calls=s.calls.filter(c=>c.id!==args.p_id);return Promise.resolve({ok:true,id:args.p_id});}
 return Promise.reject(new Error('unexpected '+name));});})()"""
def call(cid, table, kind, status='open', name=None, mins=1):
    import datetime
    at = (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(minutes=mins)).strftime('%Y-%m-%dT%H:%M:%SZ')
    return {'id': cid, 'tableId': 't' + table, 'tableName': table, 'kind': kind, 'status': status, 'ackName': name, 'createdAt': at}
with sync_playwright() as p:
    br = p.chromium.launch(); pg = br.new_page(viewport={'width': 390, 'height': 844}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    link_as_owner(pg); pg.goto(F); pg.wait_for_timeout(700); setup_shop(pg, 'Call Cafe')
    J(pg, f"{K}.S.settings.plan={{code:'pro',since:new Date().toISOString()}};0")
    J(pg, STUB)
    live = J(pg, "typeof window.__kiroTc==='object'")
    check('calls module loaded', live)
    # Table QR must be live (published) for calls to poll; make it so the same way 034i stores it.
    J(pg, f"(()=>{{const S={K}.S;S.settings.tableQr=Object.assign({{}},S.settings.tableQr||{{}},{{on:true,version:3,mode:'staff'}});}})()")
    tqrOn = J(pg, f"(()=>{{try{{return {K}.S.settings.tableQr.on}}catch(e){{return false}}}})()")
    # Find what tqrLive reads, so the test works whatever the setting key is.
    J(pg, "window.__srv.calls=[]"); J(pg, "window.__kiroTc.state.missing=false")
    J(pg, "window.__kiroTc.poll()"); pg.wait_for_timeout(300)
    polled = J(pg, "window.__calls.some(c=>c.name==='qr_calls')")
    check('polls qr_calls when table QR is live', polled, J(pg, "JSON.stringify(window.__calls.map(c=>c.name))"))
    check('poll sends the shop id', J(pg, "(window.__calls.filter(c=>c.name==='qr_calls')[0]||{args:{}}).args.p_company!=null"))
    J(pg, f"{K}.go('tqrInbox')"); pg.wait_for_timeout(300)
    check('empty: says no table is calling', 'No table is calling' in pg.inner_text('body'))
    # ---- a new call rings ----
    J(pg, "window.__srv.calls=[%s]" % json.dumps(call('c1', '4', 'waiter')))
    J(pg, "window.__kiroTc.poll()"); pg.wait_for_timeout(400)
    body = pg.inner_text('body')
    check('a call card pops up with the table and the ask', J(pg, "document.querySelectorAll('.tc-pop').length") == 1 and '4' in J(pg, "document.querySelector('.tc-pop.n0 .tc-pop-no b').innerText") and 'calling a waiter' in J(pg, "(document.getElementById('tc-pops')||{innerText:''}).innerText").lower(), J(pg, "(document.getElementById('tc-pops')||{innerText:''}).innerText"))
    check('the card has Later and I\u2019m going', pg.locator('.tc-pop [data-act=tcPopLater]').count() == 1 and pg.locator('.tc-pop [data-act=tcPopGo]').count() == 1)
    check('the card shows a 20-second bar', J(pg, "document.querySelector('.tc-pop-bar').style.animationDuration") == '20000ms')
    check('the old small bar is not used for calls', 'show' not in J(pg, "document.getElementById('toast').className"))
    pg.click('.tc-pop [data-act=tcPopLater]'); pg.wait_for_timeout(200)
    check('Later closes the card (the call stays in the list)', J(pg, "document.querySelectorAll('.tc-pop').length") == 0 and pg.locator('[data-act=tcAck][data-arg=c1]').count() == 1)
    check('card shows Table 4 calling a waiter', 'Table 4' in body and 'Calling a waiter' in body)
    check('open card has I\u2019m going', pg.locator('[data-act=tcAck][data-arg=c1]').count() == 1)
    check('open card is highlighted', pg.locator('.tc-card.open').count() == 1)
    # Same call again does not ring twice.
    J(pg, "window.__kiroTc.poll()"); pg.wait_for_timeout(300)
    check('same call does not pop up again', J(pg, "document.querySelectorAll('.tc-pop').length") == 0)
    # ---- bill and water ----
    J(pg, "window.__srv.calls.push(%s, %s)" % (json.dumps(call('c2', '7', 'bill')), json.dumps(call('c3', '2', 'water', mins=0))))
    J(pg, "window.__kiroTc.poll()"); pg.wait_for_timeout(300)
    body = pg.inner_text('body')
    check('two new calls: two cards stacked, newest on top', J(pg, "document.querySelectorAll('.tc-pop').length") == 2 and J(pg, "document.querySelector('.tc-pop.n0 .tc-pop-no b').innerText") == '2')
    check('bill call shows', 'Asks for the bill' in body and 'Table 7' in body)
    check('water call shows', 'Asks for water' in body and 'just now' in body)
    # ---- I'm going ----
    J(pg, "document.getElementById('tc-pops').innerHTML='';"); J(pg, "window.__kiroTc.state")
    pg.click('[data-act=tcAck][data-arg=c1]'); pg.wait_for_timeout(400)
    check('ack sent for c1', J(pg, "window.__calls.some(c=>c.name==='qr_call_ack'&&c.args.p_id==='c1')"))
    check('card now has Done', pg.locator('[data-act=tcDone][data-arg=c1]').count() == 1)
    check('card says you are going', 'you are going' in pg.inner_text('body'))
    check('toast tells the guest sees the name', 'Ravi is coming' in J(pg, "document.getElementById('toast').innerText"), J(pg, "document.getElementById('toast').innerText"))
    # ---- someone else got there first ----
    J(pg, "window.__srv.ack.c2={ok:false,status:'coming',ackName:'Meena S'}")
    pg.click('[data-act=tcAck][data-arg=c2]'); pg.wait_for_timeout(400)
    check('lost race: toast names who is going', 'Meena S is already going to table 7' in J(pg, "document.getElementById('toast').innerText"), J(pg, "document.getElementById('toast').innerText"))
    check('lost race: card shows Meena is going', 'Meena is going' in pg.inner_text('body'))
    # A call another device took shows the name, with Done.
    J(pg, "window.__srv.calls.push(%s)" % json.dumps(call('c4', '9', 'waiter', 'coming', 'Arjun P')))
    J(pg, "window.__kiroTc.poll()"); pg.wait_for_timeout(300)
    check('call taken elsewhere shows Arjun is going', 'Arjun is going' in pg.inner_text('body'))
    check('open calls sort first', J(pg, "[...document.querySelectorAll('.tc-card')][0].classList.contains('open')"))
    # ---- Done ----
    pg.click('[data-act=tcDone][data-arg=c1]'); pg.wait_for_timeout(400)
    check('done sent', J(pg, "window.__calls.some(c=>c.name==='qr_call_done'&&c.args.p_id==='c1')"))
    check('done card leaves the list', pg.locator('[data-arg=c1]').count() == 0)
    # ---- QR orders inbox still there ----
    check('QR orders part still shows', 'No QR orders waiting' in pg.inner_text('body'))
    # ---- kitchen does not get calls ----
    n0 = J(pg, "window.__calls.filter(c=>c.name==='qr_calls').length")
    J(pg, f"{K}.UI.user=Object.assign({{}},{K}.UI.user,{{role:'kitchen'}})")
    J(pg, "window.__kiroTc.poll()"); pg.wait_for_timeout(300)
    check('kitchen login does not poll calls', J(pg, "window.__calls.filter(c=>c.name==='qr_calls').length") == n0)
    J(pg, f"{K}.UI.user=Object.assign({{}},{K}.UI.user,{{role:'owner'}})")
    # ---- server without 0035: stays quiet ----
    J(pg, "window.__srv.missing=true"); J(pg, "window.__kiroTc.poll()"); pg.wait_for_timeout(300)
    J(pg, f"{K}.go('tqrInbox')"); pg.wait_for_timeout(300)
    check('server without calls: no error and no calls section', J(pg, "window.__kiroTc.state.missing") and pg.locator('.tc-wrap').count() == 0 and pg.locator('.screen .err').count() == 0)
    n1 = J(pg, "window.__calls.length"); J(pg, "window.__kiroTc.poll()"); pg.wait_for_timeout(200)
    check('server without calls: stops asking', J(pg, "window.__calls.length") == n1)

    # ---- 0036: manager call, water and bill choices, Open bill ----
    J(pg, "window.__srv.missing=false;window.__kiroTc.state.missing=false")
    pg.set_viewport_size({'width': 390, 'height': 844})
    tid = J(pg, f"{K}.S.tables[0].id"); tname = J(pg, f"{K}.S.tables[0].name")
    def callT(cid, kind, detail=None, status='open'):
        c = call(cid, tname, kind, status); c['tableId'] = tid; c['detail'] = detail; return c
    J(pg, "window.__srv.calls=[%s,%s,%s]" % (json.dumps(callT('m1', 'manager')), json.dumps(callT('w1', 'water', 'bottle')), json.dumps(callT('b1', 'bill', 'card'))))
    J(pg, f"{K}.go('tqrInbox')"); J(pg, "window.__kiroTc.poll()"); pg.wait_for_timeout(400)
    body = pg.inner_text('body')
    check('manager call shows', 'Asks for the manager' in body)
    check('water choice shows: Bottled water', 'Bottled water' in body)
    check('bill choice shows: card machine reminder', 'take the card machine' in body)
    check('bill call has Open bill', pg.locator('[data-act=tcBill][data-arg=b1]').count() == 1)
    check('water call has no Open bill', pg.locator('[data-act=tcBill][data-arg=w1]').count() == 0)
    # No bill running yet: says so, stays.
    pg.click('[data-act=tcBill][data-arg=b1]'); pg.wait_for_timeout(400)
    check('Open bill with no running bill: plain message', 'has no open bill' in J(pg, "document.getElementById('toast').innerText"), J(pg, "document.getElementById('toast').innerText"))
    check('Open bill also tells the guest someone is coming', J(pg, "window.__calls.some(c=>c.name==='qr_call_ack'&&c.args.p_id==='b1')"))
    # Start a bill on that table, then Open bill goes to it.
    J(pg, f"{K}.ACT.tableTap({{dataset:{{arg:'{tid}'}}}})"); pg.wait_for_timeout(300)
    oid = J(pg, f"{K}.UI.orderId || ({K}.UI.params||{{}}).orderId || null")
    J(pg, f"(()=>{{const o={K}.S.orders.filter(o=>o.tableId==='{tid}').slice(-1)[0];{K}.addLine(o,{K}.S.items[0],{{}});o.status='billed';}})()")  # bill printed, waiting for payment
    J(pg, f"{K}.go('tqrInbox')"); J(pg, "window.__kiroTc.poll()"); pg.wait_for_timeout(400)
    pg.click('[data-act=tcBill][data-arg=b1]', timeout=3000); pg.wait_for_timeout(500)
    check('Open bill on a printed bill goes to take payment', J(pg, f"{K}.UI.screen") == 'collect', J(pg, f"{K}.UI.screen"))
    check('payment method is set to what the guest picked (card)', J(pg, f"{K}.UI.payMethod") == 'card', J(pg, f"{K}.UI.payMethod"))

    # ---- 0037: table waiters card + ringing rules ----
    J(pg, f"{K}.go('tableWaiters')"); pg.wait_for_timeout(500)
    body = pg.inner_text('body')
    check('Table waiters screen explains the 2-minute rule', '2 minutes' in body and 'manager' in body)
    check('one row per table, with a picker', pg.locator('.tw-row').count() == J(pg, f"{K}.S.tables.filter(t=>t.active!==false).length") and pg.locator('select.tw-sel').count() >= 1)
    check('picker offers Nobody plus the staff', 'Nobody (every waiter)' in pg.inner_html('select.tw-sel >> nth=0') and 'Ravi Kumar' in pg.inner_html('select.tw-sel >> nth=0'))
    pg.select_option('select.tw-sel >> nth=0', 'u-ravi'); pg.wait_for_timeout(400)
    st = J(pg, "window.__calls.filter(c=>c.name==='qr_waiter_set').slice(-1)[0]")
    check('choosing Ravi saves it', st and st['args']['p_user'] == 'u-ravi' and st['args']['p_table_id'] == tid, st)
    check('toast says Ravi looks after it', 'Ravi Kumar looks after it' in J(pg, "document.getElementById('toast').innerText"))
    check('the picker keeps Ravi after saving', pg.eval_on_selector('select.tw-sel >> nth=0', 'e=>e.value') == 'u-ravi')
    pg.select_option('select.tw-sel >> nth=0', ''); pg.wait_for_timeout(400)
    check('choosing Nobody clears it', J(pg, "window.__calls.filter(c=>c.name==='qr_waiter_set').slice(-1)[0].args.p_user") is None and 'every waiter gets its calls' in J(pg, "document.getElementById('toast').innerText"))
    J(pg, "window.__srv.waiters.canEdit=false;window.__kiroTw.state.data=null"); J(pg, f"{K}.go('tqrInbox')"); J(pg, f"{K}.go('tableWaiters')"); pg.wait_for_timeout(500)
    check('a waiter sees the card but cannot change it', pg.locator('select.tw-sel').count() == 0 and 'Only the owner or a manager' in pg.inner_text('body'))
    J(pg, "window.__srv.waiters.canEdit=true;window.__kiroTw.state.data=null")
    # Calls screen has a Table waiters button
    J(pg, f"{K}.go('tqrInbox')"); J(pg, "window.__srv.calls=[]"); J(pg, "window.__kiroTc.poll()"); pg.wait_for_timeout(300)
    check('Table waiters is not on the calls screen any more', pg.locator('.tc-tw[data-arg=tableWaiters]').count() == 0)
    J(pg, f"{K}.go('tableMgmt')"); pg.wait_for_timeout(300)
    check('Table waiters is in Table management', pg.locator('[data-arg=tableWaiters]').count() == 1)
    J(pg, f"{K}.go('tqrInbox')"); pg.wait_for_timeout(300)
    # Ringing: someone else's table, under 2 min → quiet, no ring.
    def c37(cid, **kw):
        c = callT(cid, 'waiter'); c.update(kw); return c
    J(pg, "document.getElementById('tc-pops').innerHTML=''")
    J(pg, "window.__srv.calls=[%s]" % json.dumps(c37('q1', ring=False, assignedName='Ravi Kumar', forMe=False, escalated=False)))
    J(pg, "window.__kiroTc.poll()"); pg.wait_for_timeout(400)
    check('someone else\u2019s table: shown quietly, no card', J(pg, "document.querySelectorAll('.tc-pop').length") == 0 and pg.locator('.tc-card.quiet').count() == 1 and 'waiting for them' in pg.inner_text('body'))
    # 2 minutes later the server escalates → rings with the words.
    J(pg, "window.__srv.calls=[%s]" % json.dumps(c37('q1', ring=True, assignedName='Ravi Kumar', forMe=False, escalated=True)))
    J(pg, "window.__kiroTc.poll()"); pg.wait_for_timeout(400)
    check('after 2 minutes: red card "Not taken in 2 min by Ravi"', 'Not taken in 2 min by Ravi' in J(pg, "(document.getElementById('tc-pops')||{innerText:''}).innerText") and pg.locator('.tc-pop.esc').count() == 1, J(pg, "(document.getElementById('tc-pops')||{innerText:''}).innerText"))
    check('escalated card is marked red', pg.locator('.tc-card.esc').count() == 1 and 'Ravi\u2019s table' in pg.inner_text('body'))
    J(pg, "document.getElementById('tc-pops').innerHTML=''"); J(pg, "window.__kiroTc.poll()"); pg.wait_for_timeout(300)
    check('escalation pops only once', J(pg, "document.querySelectorAll('.tc-pop').length") == 0)
    # My table → rings, says Your table.
    J(pg, "window.__srv.calls=[%s]" % json.dumps(c37('q2', ring=True, assignedName='Ravi Kumar', forMe=True, escalated=False)))
    J(pg, "window.__kiroTc.poll()"); pg.wait_for_timeout(400)
    check('my table: card pops and the list says Your table', J(pg, "document.querySelectorAll('.tc-pop').length") >= 1 and 'Your table' in pg.inner_text('body'))
    # I'm going on the card
    pg.click('.tc-pop [data-act=tcPopGo][data-arg=q2]'); pg.wait_for_timeout(400)
    check('I\u2019m going on the card answers the call and closes the card', J(pg, "window.__calls.some(c=>c.name==='qr_call_ack'&&c.args.p_id==='q2')") and pg.locator('.tc-pop [data-arg=q2]').count() == 0)
    # Card closes by itself
    J(pg, "window.__kiroTc.popMs(600)")
    J(pg, "window.__srv.calls.push(%s)" % json.dumps(c37('q3', ring=True, forMe=True, escalated=False)))
    J(pg, "window.__kiroTc.poll()"); pg.wait_for_timeout(300)
    check('new call card shows', pg.locator('.tc-pop [data-arg=q3]').count() >= 1)
    pg.wait_for_timeout(700)
    check('the card goes away by itself after its time', pg.locator('.tc-pop [data-arg=q3]').count() == 0)
    J(pg, "window.__kiroTc.popMs(20000)")
    # Note on the table tile
    J(pg, "window.__srv.calls=[%s]" % json.dumps(dict(callT('tb', 'bill', 'upi'), ring=True)))
    J(pg, "window.__kiroTc.poll()"); pg.wait_for_timeout(300); J(pg, "document.getElementById('tc-pops').innerHTML=''")
    J(pg, f"{K}.go('tables')"); pg.wait_for_timeout(400)
    tile = pg.locator('.ttile.tc-calling')
    check('the calling table\u2019s tile is marked', tile.count() == 1)
    check('the tile note says Bill · UPI', tile.count() == 1 and 'Bill · UPI' in tile.inner_text(), tile.inner_text() if tile.count() else '')
    J(pg, "window.__srv.calls[0].status='coming';window.__srv.calls[0].ackName='Ravi Kumar'"); J(pg, "window.__kiroTc.poll()"); pg.wait_for_timeout(400)
    check('after I\u2019m going the tile says who is going, no longer pulsing', pg.locator('.ttile.tc-calling').count() == 0 and 'Ravi' in pg.locator('.tc-tag.going').inner_text())
    J(pg, "window.__srv.calls=[]"); J(pg, "window.__kiroTc.poll()"); pg.wait_for_timeout(400)
    check('when the call is done the tile note goes away', pg.locator('.tc-tag').count() == 0)
    # ---- 2 Jan 2027: icons only on the tile, Alerts on the bill ----
    J(pg, "window.__srv.calls=[%s,%s]" % (json.dumps(dict(callT('a1', 'waiter'), ring=True)), json.dumps(dict(callT('a2', 'water', 'warm'), ring=True))))
    J(pg, "window.__kiroTc.poll()"); pg.wait_for_timeout(300); J(pg, "document.getElementById('tc-pops').innerHTML=''")
    J(pg, f"{K}.go('tables')"); pg.wait_for_timeout(400)
    check('tile shows one small icon per call', pg.locator('.ttile .tc-ico').count() == 2)
    check('tile icons carry the words for screen readers only', pg.locator('.ttile .tc-ico .sr-only').count() == 2 and 'Water · Warm' in J(pg, "document.querySelectorAll('.ttile .tc-ico')[1].title"))
    iw = J(pg, "(()=>{const e=document.querySelector('.ttile .tc-ico');const z=parseFloat(getComputedStyle(document.documentElement).zoom)||1;return e.getBoundingClientRect().width/z})()")
    check('tile icon is small (about 30 px), not a text chip', 24 <= iw <= 40, iw)
    J(pg, f"(()=>{{{K}.S.orders.filter(o=>o.tableId==='{tid}').forEach(o=>{{if(o.status==='billed')o.status='open'}})}})()")
    J(pg, f"{K}.ACT.tableTap({{dataset:{{arg:'{tid}'}}}})"); pg.wait_for_timeout(400)
    check('the table opens its bill', J(pg, f"{K}.UI.screen") == 'order', J(pg, f"{K}.UI.screen"))
    ab = pg.locator('.tc-al-btn')
    check('table bill has an Alerts button', ab.count() == 1 and 'Alerts' in (ab.get_attribute('aria-label') or ''))
    check('Alerts is highlighted with the count while calling', ab.count() == 1 and 'calling' in (ab.get_attribute('class') or '') and pg.locator('.tc-al-btn .tc-al-n').inner_text() == '2')
    J(pg, f"{K}.ACT.tcAlerts()"); pg.wait_for_timeout(300)
    sh = pg.inner_text('.sheet') if pg.locator('.sheet').count() else ''
    check('Alerts opens this table’s calls', 'Calling a waiter' in sh and 'Warm water' in sh, sh[:200])
    pg.click('.tc-al [data-act=tcAck][data-arg=a1]'); pg.wait_for_timeout(400)
    check('I’m going from Alerts: the sheet updates to Done', pg.locator('.tc-al [data-act=tcDone][data-arg=a1]').count() == 1)
    pg.click('.tc-al [data-act=tcDone][data-arg=a1]'); pg.wait_for_timeout(300)
    pg.click('.tc-al [data-act=tcAck][data-arg=a2]'); pg.wait_for_timeout(300)
    pg.click('.tc-al [data-act=tcDone][data-arg=a2]'); pg.wait_for_timeout(400)
    check('all done: Alerts says no calls', 'No calls from this table' in (pg.inner_text('.sheet') if pg.locator('.sheet').count() else ''))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    if pg.locator('.sheet').count(): J(pg, "document.querySelector('[data-act=closeSheet]') && document.querySelector('[data-act=closeSheet]').click()"); pg.wait_for_timeout(300)
    check('Alerts is quiet again after the calls are done', pg.locator('.tc-al-btn.calling').count() == 0 and pg.locator('.tc-al-btn .tc-al-n').count() == 0)
    J(pg, f"(()=>{{const S={K}.S;S.orders=S.orders.filter(o=>o.tableId!=='{tid}');{K}.UI.orderId=null;{K}.go('tables')}})()"); pg.wait_for_timeout(300)
    # ---- sound: rings again every 15 s (test: 0.3 s), 4 times, until I'm going or Later ----
    J(pg, "window.__kiroTc.again(300, 4)"); J(pg, "window.__srv.calls=[]"); J(pg, "window.__kiroTc.poll()"); pg.wait_for_timeout(200)
    b0 = J(pg, "window.__kiroTc.bells()")
    J(pg, "window.__srv.calls=[%s]" % json.dumps(dict(callT('s1', 'waiter'), ring=True)))
    J(pg, "window.__kiroTc.poll()"); pg.wait_for_timeout(300)
    check('a new call rings once straight away', J(pg, "window.__kiroTc.bells()") == b0 + 1, J(pg, "window.__kiroTc.bells()") - b0)
    pg.wait_for_timeout(6000)
    n = J(pg, "window.__kiroTc.bells()") - b0
    check('an unanswered call rings again, 4 more times, then stops', n == 5, n)
    J(pg, "window.__srv.calls=[%s]" % json.dumps(dict(callT('s2', 'water'), ring=True)))
    J(pg, "window.__kiroTc.poll()"); pg.wait_for_timeout(300)
    b1 = J(pg, "window.__kiroTc.bells()")
    J(pg, f"{K}.ACT.tcPopLater({{dataset:{{arg:'s2'}}}})"); pg.wait_for_timeout(1200)
    check('Later stops the ringing', J(pg, "window.__kiroTc.bells()") == b1, J(pg, "window.__kiroTc.bells()") - b1)
    J(pg, "window.__srv.calls=[%s]" % json.dumps(dict(callT('s3', 'waiter'), ring=True)))
    J(pg, "window.__kiroTc.poll()"); pg.wait_for_timeout(300)
    b2 = J(pg, "window.__kiroTc.bells()")
    J(pg, f"{K}.ACT.tcPopGo({{dataset:{{arg:'s3'}}}})"); pg.wait_for_timeout(1200)
    check('I’m going stops the ringing', J(pg, "window.__kiroTc.bells()") == b2, J(pg, "window.__kiroTc.bells()") - b2)
    check('the first touch switches the sound on', J(pg, "(()=>{const a=window.__kiro.UI.kdAudio;return !!a})()"))
    J(pg, "window.__kiroTc.again(15000, 4)"); J(pg, "window.__srv.calls=[]"); J(pg, "window.__kiroTc.poll()"); pg.wait_for_timeout(200)
    J(pg, "document.getElementById('tc-pops').innerHTML=''")
    # ---- desk width ----
    pg.set_viewport_size({'width': 1280, 'height': 800}); J(pg, "window.__srv.missing=false;window.__kiroTc.state.missing=false")
    J(pg, "window.__srv.calls=[%s]" % json.dumps(callT('dk', 'waiter')))
    J(pg, f"{K}.go('tqrInbox')"); J(pg, "window.__kiroTc.poll()"); pg.wait_for_timeout(400)
    pb = J(pg, "(()=>{const b=document.querySelector('.tc-pop .btn');return b?b.getBoundingClientRect().height:0})()")
    check('call card buttons are at least 48 px tall', pb >= 48, pb)
    w = J(pg, "(()=>{const b=document.querySelector('.tc-b');return b?b.getBoundingClientRect().height:0})()")
    check('buttons are at least 44 px tall', w >= 44, w)
    check('no page errors', not errs, errs[:3])
    br.close()
print(f'{ok} passed, {bad} failed'); sys.exit(1 if bad else 0)
