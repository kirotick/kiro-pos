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
STUB = """(()=>{window.__calls=[];window.__srv={calls:[],ack:{},missing:false};
window.__kiroTqrRpc((name,args)=>{window.__calls.push({name,args:JSON.parse(JSON.stringify(args))});const s=window.__srv;
 if(s.missing&&name.indexOf('qr_call')===0)return Promise.reject(new Error('Could not find the function public.qr_calls(p_company) in the schema cache'));
 if(name==='qr_inbox')return Promise.resolve([]);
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
    check('toast names the table and the ask', 'Table 4' in J(pg, "document.getElementById('toast').innerText") and 'calling a waiter' in J(pg, "document.getElementById('toast').innerText").lower(), J(pg, "document.getElementById('toast').innerText"))
    check('card shows Table 4 calling a waiter', 'Table 4' in body and 'Calling a waiter' in body)
    check('open card has I\u2019m going', pg.locator('[data-act=tcAck][data-arg=c1]').count() == 1)
    check('open card is highlighted', pg.locator('.tc-card.open').count() == 1)
    # Same call again does not ring twice.
    J(pg, "document.getElementById('toast').className=''"); J(pg, "window.__kiroTc.poll()"); pg.wait_for_timeout(300)
    check('same call does not ring again', 'show' not in J(pg, "document.getElementById('toast').className"))
    # ---- bill and water ----
    J(pg, "window.__srv.calls.push(%s, %s)" % (json.dumps(call('c2', '7', 'bill')), json.dumps(call('c3', '2', 'water', mins=0))))
    J(pg, "window.__kiroTc.poll()"); pg.wait_for_timeout(300)
    body = pg.inner_text('body')
    check('bill call shows', 'Asks for the bill' in body and 'Table 7' in body)
    check('water call shows', 'Asks for water' in body and 'just now' in body)
    # ---- I'm going ----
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
    check('server without calls: no error and no calls section', J(pg, "window.__kiroTc.state.missing") and pg.locator('.tc-wrap').count() == 0 and pg.locator('.err').count() == 0)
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
    # ---- desk width ----
    pg.set_viewport_size({'width': 1280, 'height': 800}); J(pg, "window.__srv.missing=false;window.__kiroTc.state.missing=false")
    J(pg, f"{K}.go('tqrInbox')"); J(pg, "window.__kiroTc.poll()"); pg.wait_for_timeout(400)
    w = J(pg, "(()=>{const b=document.querySelector('.tc-b');return b?b.getBoundingClientRect().height:0})()")
    check('buttons are at least 44 px tall', w >= 44, w)
    check('no page errors', not errs, errs[:3])
    br.close()
print(f'{ok} passed, {bad} failed'); sys.exit(1 if bad else 0)
