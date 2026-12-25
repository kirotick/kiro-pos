# Phase 1 in the app (26 Dec 2026): accountant, auditor and inventory roles, the auditor's view-only sign-in,
# and Settings → Security → Devices with a stand-in server. Run: python3 source/tests/test_phase1_app.py app/index.html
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
DEVICES = {'devices': [
    {'staff_id': 's-own', 'name': 'S', 'role': 'owner', 'last_seen_at': '2026-12-26T06:00:00Z', 'device_name': 'Owner phone', 'app_version': 'iphone', 'this_device': True},
    {'staff_id': 's-cash', 'name': 'Ravi', 'role': 'cashier', 'last_seen_at': '2026-12-20T06:00:00Z', 'device_name': 'Counter', 'app_version': 'android', 'this_device': False}],
    'history': [{'at': '2026-12-24T10:00:00Z', 'detail': 'Ravi: device linked'}]}
STUB = """(()=>{window.__calls=[];window.__kiroTqrRpc((name,args)=>{window.__calls.push({name,args});
 if(name==='shop_devices')return Promise.resolve(%s);
 if(name==='owner_unlink_device')return Promise.resolve({ok:true});
 if(name==='device_seen')return Promise.resolve(null);
 if(name==='plan_limits')return window.__srvPlan?Promise.resolve(window.__srvPlan):Promise.reject(new TypeError('offline'));
 return Promise.reject(new Error('unexpected '+name));});})()""" % json.dumps(DEVICES)
def as_role(pg, role, name):
    J(pg, f"(()=>{{const K={K};if(!K.S.staff.some(s=>s.id==='own'))K.S.staff.push({{id:'own',name:'S',role:'owner',salt:'s',hash:'h'}});K.S.staff.push({{id:'x-{role}',name:{json.dumps(name)},role:'{role}',salt:'s',hash:'h'}});K.UI.user={{id:'x-{role}',name:{json.dumps(name)},role:'{role}'}};}})()")
with sync_playwright() as p:
    br = p.chromium.launch(); pg = br.new_page(viewport={'width': 390, 'height': 844}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    link_as_owner(pg); pg.goto(F); pg.wait_for_timeout(700); setup_shop(pg, 'Roles Cafe')
    J(pg, f"window.print=()=>0;{K}.S.settings.plan={{code:'pro',since:new Date().toISOString()}};0"); J(pg, STUB)
    # ---- the owner can give the new roles ----
    labels = J(pg, f"{K}.ROLE_LABEL || null")
    J(pg, f"{K}.UI.user=null;0")
    J(pg, f"(()=>{{const K={K};K.S.staff.push({{id:'own',name:'S',role:'owner',salt:'s',hash:'h'}});K.UI.user={{id:'own',name:'S',role:'owner'}};}})()")
    J(pg, f"{K}.go('staff')"); pg.wait_for_timeout(300)
    J(pg, f"{K}.ACT.staffAdd && {K}.ACT.staffAdd({{dataset:{{}}}})"); pg.wait_for_timeout(400)
    opts = J(pg, "[...document.querySelectorAll('input[name=sp-role]')].map(i=>i.value)")
    words = J(pg, "document.querySelector('.sheet') ? document.querySelector('.sheet').textContent : ''")
    check('the owner can pick Accountant, Auditor and Inventory manager for a new person', all(r in opts for r in ('accountant', 'auditor', 'inventory')) and all(w in words for w in ('Accountant', 'Auditor', 'Inventory manager')), opts)
    check('each new role says what it can and cannot do', 'Cannot change anything' in words and 'No billing or payments' in words)
    J(pg, "document.querySelector('[data-act=closeSheet]') && document.querySelector('[data-act=closeSheet]').click()")
    can = lambda p: J(pg, f"{K}.can ? {K}.can('{p}') : null")
    # ---- accountant ----
    as_role(pg, 'accountant', 'Anu')
    check('accountant sees reports, expenses and the credit book', can('reports') and can('expenses') and can('credit'))
    check('MUST REFUSE: accountant takes orders or payment', not can('sell') and not can('collect') and not can('kot'))
    J(pg, f"{K}.go('order')"); pg.wait_for_timeout(200)
    check('MUST REFUSE: accountant opens the billing screen', J(pg, f"{K}.UI.screen") != 'order', J(pg, f"{K}.UI.screen"))
    # ---- inventory manager ----
    as_role(pg, 'inventory', 'Iqbal')
    check('inventory manager can change dishes and stock', can('menu'))
    check('MUST REFUSE: inventory manager bills or sees reports', not can('sell') and not can('collect') and not can('reports'))
    # ---- auditor: view only ----
    as_role(pg, 'auditor', 'Arti')
    check('auditor sees bills and reports', can('bills') and can('reports'))
    check('MUST REFUSE: auditor takes orders, payment, discounts or settings', not any(can(x) for x in ('sell', 'collect', 'discount', 'void', 'settings', 'menu', 'staff')))
    name_before = J(pg, f"{K}.S.settings.shop.name")
    J(pg, f"(()=>{{const K={K};K.S.settings.shop.name='Changed by auditor';window.__kiroStore.persist([window.__kiroStore.kvOp('settings')])}})()"); pg.wait_for_timeout(800)
    check('MUST REFUSE: an auditor change is not saved and the screen goes back', J(pg, f"{K}.S.settings.shop.name") == name_before, J(pg, f"{K}.S.settings.shop.name"))
    check('the auditor is told nothing was saved', 'Nothing was saved' in pg.inner_text('body'))
    J(pg, f"location.reload()"); pg.wait_for_timeout(1500)
    check('after a reload the shop name is still the real one', J(pg, f"{K}.S.settings.shop.name") == name_before)
    J(pg, STUB)
    J(pg, f"(()=>{{const K={K};K.UI.user={{id:'x-auditor',name:'Arti',role:'auditor'}};}})()")
    r = J(pg, f"(()=>{{const K={K};const o=K.S.orders[0];return o?'has':'none'}})()")
    J(pg, f"(()=>{{const K={K};K.S.audit.length; return window.__kiroStore.persist([window.__kiroStore.auditOp('Auditor looked at the day report','')])}})()"); pg.wait_for_timeout(400)
    check('the auditor''s own activity is still written to the log', J(pg, f"{K}.S.audit.some(a=>a.action==='Auditor looked at the day report')"))
    # ---- devices ----
    J(pg, f"{K}.UI.user={{id:'own',name:'S',role:'owner'}};{K}.go('msettings')"); pg.wait_for_timeout(300)
    check('Settings → Security lists Devices', pg.locator('[data-arg=devices]').count() >= 1)
    J(pg, f"{K}.go('devices')"); pg.wait_for_timeout(600)
    txt = pg.inner_text('body')
    check('Devices lists each linked device with role, app and last seen', 'Ravi' in txt and 'Cashier' in txt and 'Android app' in txt and 'Counter' in txt and 'This device' in txt)
    check('Devices shows the link history', 'Ravi: device linked' in txt)
    check('your own device has no Unlink button', pg.locator('[data-act=devUnlink]').count() == 1 and pg.locator('[data-act=devUnlink]').get_attribute('data-arg') == 's-cash')
    J(pg, "document.querySelector('[data-act=devUnlink]').click()"); pg.wait_for_timeout(300)
    check('Unlink asks for the Manager PIN first', pg.locator('#pin-in').count() == 1)
    pg.fill('#pin-in', '1111'); pg.locator('#pin-in').press('Enter'); pg.wait_for_timeout(400)
    check('MUST REFUSE: a wrong PIN unlinks nothing', not J(pg, "window.__calls.some(c=>c.name==='owner_unlink_device')"))
    pg.fill('#pin-in', '2580'); pg.locator('#pin-in').press('Enter'); pg.wait_for_timeout(400)
    pg.locator('.rs-chip').first.click(); pg.locator('[data-submit=reason] button[type=submit]').click(); pg.wait_for_timeout(600)
    c = J(pg, "window.__calls.filter(c=>c.name==='owner_unlink_device').pop()")
    check('the right PIN and a reason unlink that device on the server', c and c['args']['p_staff'] == 's-cash' and c['args']['p_reason'] == 'Phone lost', c)
    check('the unlink is in this device''s activity log', J(pg, f"{K}.S.audit.some(a=>a.action==='Device unlinked'&&/Phone lost/.test(a.detail))"))
    # a cashier cannot open Devices
    as_role(pg, 'cashier', 'Ravi'); J(pg, f"{K}.go('devices')"); pg.wait_for_timeout(300)
    check('MUST REFUSE: a cashier opens Devices', J(pg, f"{K}.UI.screen") != 'devices')
    # last seen
    J(pg, "window.__calls=[]"); J(pg, "window.__kiroDevSeen()"); pg.wait_for_timeout(300)
    seen = J(pg, "window.__calls.find(c=>c.name==='device_seen')")
    check('a linked device tells the server it is here, with its platform', seen and seen['args']['p_app'] in ('web', 'iphone', 'android', 'desktop'), seen)
    # ---- plan features from the server ----
    J(pg, f"{K}.UI.user={{id:'own',name:'S',role:'owner'}};{K}.S.settings.plan={{code:'standard',since:new Date().toISOString()}};{K}.S.settings.trialEnds=null;0")
    J(pg, f"{K}.UI.srvPlan=null;{K}.ACT.tqrOpen()"); pg.wait_for_timeout(300)
    basic_locked = J(pg, f"{K}.UI.screen") != 'tableQr' and 'Pro' in pg.inner_text('body')
    check('offline on Basic: Table QR shows it is part of Pro', basic_locked, J(pg, f"{K}.UI.screen"))
    J(pg, "document.querySelector('[data-act=closeSheet]')&&document.querySelector('[data-act=closeSheet]').click()")
    J(pg, "window.__srvPlan={plan:'basic',features:['table_qr'],max_logins:3,logins_used:1}"); J(pg, "window.__kiroPlanLoad()"); pg.wait_for_timeout(300)
    J(pg, f"{K}.ACT.tqrOpen()"); pg.wait_for_timeout(300)
    check('the server moves Table QR to Basic: it opens with no app release', J(pg, f"{K}.UI.screen") == 'tableQr')
    J(pg, f"{K}.S.settings.plan={{code:'pro',since:new Date().toISOString()}};window.__srvPlan={{plan:'pro',features:[],max_logins:8,logins_used:1}}"); J(pg, "window.__kiroPlanLoad()"); pg.wait_for_timeout(300)
    J(pg, f"{K}.go('home');{K}.ACT.tqrOpen()"); pg.wait_for_timeout(300)
    check('MUST REFUSE: the server takes Table QR out of the plan, the app follows', J(pg, f"{K}.UI.screen") != 'tableQr')
    J(pg, "document.querySelector('[data-act=closeSheet]')&&document.querySelector('[data-act=closeSheet]').click()")
    J(pg, f"{K}.ACT.bqSetup()"); pg.wait_for_timeout(300)
    check('MUST REFUSE: Bill QR with tips when the server plan lacks it', 'Pro' in pg.inner_text('body') and pg.locator('#bq-on').count() == 0)
    check('no script errors', not errs, errs)
    br.close()
print(f'{ok} passed, {bad} failed')
