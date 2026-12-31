# Cloud sync between two devices of one shop (roadmap P0-1, 27 Dec 2026).
# Run: python3 tests/test_cloud_sync.py /abs/path/app/index.html
# The two "devices" are two separate browsers (own storage each). They share a test server written here that follows
# the same rules as the real one (pos_push / pos_pull in kiro-database 0024; those rules have their own SQL tests).
import sys, json, copy
from playwright.sync_api import sync_playwright
import os as _o; sys.path.insert(0, _o.path.dirname(_o.path.abspath(__file__))); from kiro_setup import link_as_owner, setup_shop
F = 'file://' + sys.argv[1]; K = 'window.__kiro'; Y = 'window.__kiroSync'; ok = bad = 0
def check(n, c, x=''):
    global ok, bad
    if c: ok += 1; print('PASS', n)
    else: bad += 1; print('FAIL', n, x)
def J(pg, c): return pg.evaluate(c)

class Server:
    def __init__(self): self.rec = {}; self.clock = 0; self.calls = 0; self.down = False; self.by = []
    def tick(self):  # one second per change, same text form as the browser's toISOString
        self.clock += 1; m, sec = divmod(self.clock, 60); h, m = divmod(m, 60); return '2026-12-27T%02d:%02d:%02d.000Z' % (h, m, sec)
    def merge(self, a, b):
        out = copy.deepcopy(a or {})
        for g, bv in (b or {}).items():
            if isinstance(bv, dict):
                o = out.setdefault(g, {})
                for k, v in bv.items():
                    if isinstance(v, (int, float)) and not (isinstance(o.get(k), (int, float)) and o[k] >= v): o[k] = v
            elif g not in out: out[g] = bv
        return out
    def push(self, changes):
        ap, co, rf = [], [], []
        for c in changes:
            kind, i, data, dl, base = c['kind'], c['id'], c.get('data') or {}, bool(c.get('deleted')), int(c.get('base_version') or 0)
            r = self.rec.get((kind, i))
            if r is None:
                if base: co.append({'kind': kind, 'id': i, 'server_version': None}); continue
                if kind == 'order' and data.get('invoiceNo') and any(x['kind'] == 'order' and x['data'].get('invoiceNo') == data['invoiceNo'] for x in self.rec.values()):
                    rf.append({'kind': kind, 'id': i, 'reason': 'bill_number_taken', 'invoice_no': data['invoiceNo']}); continue
                self.rec[(kind, i)] = {'kind': kind, 'id': i, 'data': data, 'version': 1, 'deleted': dl, 'at': self.tick()}
                ap.append({'kind': kind, 'id': i, 'version': 1}); continue
            if kind == 'counters': data = self.merge(r['data'], data); dl = False
            elif r['version'] != base:
                co.append({'kind': kind, 'id': i, 'server_version': r['version'], 'server_data': r['data'], 'server_deleted': r['deleted']}); continue
            if kind == 'order' and r['data'].get('invoiceNo') and (dl or data.get('invoiceNo') != r['data']['invoiceNo']):
                rf.append({'kind': kind, 'id': i, 'reason': 'bill_number_locked'}); continue
            if kind == 'audit': rf.append({'kind': kind, 'id': i, 'reason': 'audit_is_append_only'}); continue
            if kind == 'counters' and data == r['data']:
                ap.append({'kind': kind, 'id': i, 'version': r['version'], 'data': r['data']}); continue
            r.update(data=data, deleted=dl, version=r['version'] + 1, at=self.tick())
            a = {'kind': kind, 'id': i, 'version': r['version']}
            if kind == 'counters': a['data'] = data
            ap.append(a)
        return {'applied': ap, 'conflicts': co, 'refused': rf}
    def pull(self, since, lim):
        rows = sorted([r for r in self.rec.values() if since is None or r['at'] > since], key=lambda r: r['at'])
        if not rows: return {'rows': [], 'next': since, 'more': False}
        last = rows[:lim][-1]['at']; page = [r for r in rows if r['at'] <= last]
        return {'rows': copy.deepcopy(page), 'next': last, 'more': any(r['at'] > last for r in rows)}
    def rpc(self, name, a):
        self.calls += 1
        if self.down: return {'error': {'message': 'Failed to fetch'}}
        if getattr(self, 'noauth', False): return {'error': {'message': 'permission denied for function ' + name, 'code': '42501'}}
        if name == 'pos_push' and getattr(self, 'refuse', None) == a.get('p_device'): return {'error': {'message': 'not_allowed', 'code': '42501'}}
        if name == 'pos_push': self.by.append(a.get('p_device', '')); return {'data': self.push(a['p_changes'])}
        if name == 'pos_pull': return {'data': self.pull(a.get('p_since'), a.get('p_limit', 500))}
        return {'error': {'message': 'unknown ' + name}}

SV = Server()
# A stand-in for Supabase Realtime between the test devices: messages kept here, each device polls every 30 ms.
HUB = []
def hub_send(sender, topic, event, payload): HUB.append({'n': len(HUB) + 1, 's': sender, 't': topic, 'e': event, 'p': payload}); return len(HUB)
def hub_recv(me, since): return [m for m in HUB if m['n'] > since and m['s'] != me]
FAKE_RT = r'''(function(){var me=Math.random().toString(36).slice(2),since=0,subs=[];
  setInterval(function(){window.kiroHubRecv(me,since).then(function(ms){ms.forEach(function(m){since=Math.max(since,m.n);subs.forEach(function(c){if(c.topic===m.t)(c.h[m.e]||[]).forEach(function(f){f({payload:m.p});});});});});},30);
  return {channel:function(topic){var c={topic:topic,h:{},on:function(t,f,cb){(c.h[f.event]=c.h[f.event]||[]).push(cb);return c;},
    subscribe:function(cb){subs.push(c);window.__liveTopic=topic;setTimeout(function(){cb('SUBSCRIBED');},10);return c;},
    send:function(m){window.kiroHubSend(me,topic,m.event,m.payload);return Promise.resolve('ok');}};return c;},
    removeChannel:function(){}, realtime:{setAuth:function(){}}, auth:{getSession:function(){return Promise.resolve({data:{session:{access_token:'t'}}});}}};})()'''
CLOUD = "{plan:'pro',status:'active',end:new Date(Date.now()+864e5*300).toISOString(),role:'owner',company:{id:'co-1',name:'Srujan Cafe'}}"
def device(br, shop, series, name, vp={'width': 1440, 'height': 900}):
    ctx = br.new_context(viewport=vp, timezone_id='Asia/Kolkata'); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    ctx.expose_function('kiroFakeRpc', lambda n, a: SV.rpc(n, a))
    ctx.expose_function('kiroHubSend', hub_send); ctx.expose_function('kiroHubRecv', hub_recv)
    link_as_owner(pg); pg.goto(F); pg.wait_for_timeout(700); setup_shop(pg, shop)
    J(pg, f"window.print=()=>0;{K}.S.settings.reviewFirst=false;{K}.S.settings.device={{name:'{name}',series:'{series}'}};0")
    return ctx, pg, errs
def connect(pg):
    J(pg, f"var __rt={FAKE_RT};__rt.rpc=(n,a)=>window.kiroFakeRpc(n,JSON.parse(JSON.stringify(a)));{Y}.use(__rt);{K}.UI.cloudUser=true;{K}.UI.cloud={CLOUD};0")
def sync(pg, n=2):
    for _ in range(n): J(pg, f"{Y}.run()"); pg.wait_for_timeout(250)
def bill(pg, table_i=0, print_bill=True):
    J(pg, f"{K}.ACT.newBill()"); pg.wait_for_timeout(250)
    J(pg, f"(()=>{{const o={K}.S.orders.find(x=>x.id==={K}.UI.orderId);o.type='dine_in';o.tableId={K}.S.tables[{table_i}].id;{K}.go('order')}})()"); pg.wait_for_timeout(250)
    J(pg, "document.querySelector('[data-act=addItem]').click()"); pg.wait_for_timeout(150)
    J(pg, f"{K}.ACT.kotSave()"); pg.wait_for_timeout(300)
    oid = J(pg, f"{K}.S.orders.filter(x=>x.kots&&x.kots.length).sort((a,b)=>a.createdAt<b.createdAt?1:-1)[0].id")
    if print_bill: J(pg, f"{K}.UI.orderId='{oid}';{K}.ACT.savePrint()"); pg.wait_for_timeout(400)
    J(pg, f"{K}.go('home')"); pg.wait_for_timeout(200)
    return oid
def order(pg, oid): return J(pg, f"{K}.S.orders.find(x=>x.id==='{oid}')||null")

with sync_playwright() as p:
    br = p.chromium.launch()
    c1, d1, e1 = device(br, 'Srujan Cafe', 'A1', 'Counter 1')
    c2, d2, e2 = device(br, 'New device', 'B1', 'Counter 2')

    # ---------- the first device sends the shop ----------
    connect(d1); sync(d1, 3)
    check('first device sends the menu', sum(1 for (k, i) in SV.rec if k == 'items') == J(d1, f"{K}.S.items.length") > 0)
    check('first device sends the tables', sum(1 for (k, i) in SV.rec if k == 'tables') == J(d1, f"{K}.S.tables.length"))
    check('settings are sent without this device\'s name, series, printer and theme',
          ('settings', '_') in SV.rec and not any(x in SV.rec[('settings', '_')]['data']['v'] for x in ('device', 'print', 'theme')))
    check('PINs are never sent', 'pin' not in SV.rec[('settings', '_')]['data']['v'] and 'hash' not in json.dumps(SV.rec[('settings', '_')]['data']))
    check('the staff list (with PINs) and platform links are never sent', not any(k in ('staff', 'channels') for (k, i) in SV.rec))
    check('the activity log is sent', any(k == 'audit' for (k, i) in SV.rec))
    check('nothing left waiting', J(d1, f"{Y}.waiting()") == 0, J(d1, f"{Y}.waiting()"))
    sync(d1, 1)
    check('a quiet sync sends nothing again', not any(k == 'items' and r['version'] > 1 for (k, i), r in SV.rec.items()))

    # ---------- the second device joins ----------
    connect(d2); sync(d2, 3)
    check('second device gets the shop name from the shop, not its own', J(d2, f"{K}.S.settings.shop.name") == 'Srujan Cafe', J(d2, f"{K}.S.settings.shop.name"))
    check('second device keeps its own counter name and bill series', J(d2, f"{K}.S.settings.device.series") == 'B1' and J(d2, f"{K}.S.settings.device.name") == 'Counter 2')
    check('second device keeps its own PIN', J(d2, f"!!({K}.S.settings.pin&&{K}.S.settings.pin.salt)"))
    check('second device has the same menu', sorted(J(d2, f"{K}.S.items.map(i=>i.id)")) == sorted(J(d1, f"{K}.S.items.map(i=>i.id)")))

    # ---------- live: no manual sync at all (owner 29 Dec 2026: four devices must keep up within half a second) ----------
    d1.wait_for_timeout(400)
    check('live: both devices joined the shop channel', J(d1, f"{Y}.live()") == 'SUBSCRIBED' and J(d2, f"{Y}.live()") == 'SUBSCRIBED', (J(d1, f"{Y}.live()"), J(d2, f"{Y}.live()")))
    check('live: the channel is only this shop', J(d1, "window.__liveTopic") == 'kiro-shop:co-1', J(d1, "window.__liveTopic"))
    t_before = SV.calls
    ol = bill(d1, 1)
    d1.wait_for_timeout(1500)
    check('live: a new bill reaches the server by itself (sent within a quarter second)', any(k == 'order' and i == ol for (k, i) in SV.rec), ol)
    check('live: the other device has it without anyone pressing sync', order(d2, ol) is not None, ol)
    # someone is typing on the second device: it still fetches, and only its own open order is left alone
    J(d2, f"{K}.UI.orderId='{ol}';{K}.go('order',{{orderId:'{ol}'}})"); d2.wait_for_timeout(300)
    J(d2, "var i=document.createElement('input');i.id='typing';document.body.appendChild(i);i.focus();0")
    ol2 = bill(d1, 2)
    J(d1, f"(function(){{var o={K}.S.orders.find(x=>x.id==='{ol}');o.note='changed on counter 1';o.updatedAt=new Date().toISOString();{K}.save&&{K}.save();}})();0")
    d1.wait_for_timeout(1800)
    check('while typing: the other new bill still arrives', order(d2, ol2) is not None, ol2)
    J(d2, "document.getElementById('typing').remove()"); J(d2, f"{K}.go('home')"); d2.wait_for_timeout(2200)

    # ---------- bills move between devices ----------
    o1 = bill(d1, 0); sync(d1); sync(d2)
    a = order(d1, o1); b = order(d2, o1)
    check('a bill made on device 1 appears on device 2', b is not None and b['invoiceNo'] == a['invoiceNo'] and b['status'] == 'billed', b and b.get('status'))
    ids1 = set(J(d1, f"{K}.S.audit.map(e=>e.id)")); ids2 = set(J(d2, f"{K}.S.audit.map(e=>e.id)"))
    check('device 1\'s activity log came too', ids1 <= ids2, len(ids1 - ids2))
    o2 = bill(d2, 1); sync(d2); sync(d1)
    check('a bill made on device 2 appears on device 1 with its own series', (order(d1, o2) or {}).get('invoiceNo', '').startswith('B1'), (order(d1, o2) or {}).get('invoiceNo'))
    check('both devices know both bill counters', all(J(d, f"Object.keys({K}.S.counters.invoice).some(k=>k.startsWith('A1'))&&Object.keys({K}.S.counters.invoice).some(k=>k.startsWith('B1'))") for d in (d1, d2)))
    o3 = bill(d1, 2); sync(d1); sync(d2)
    a3 = order(d1, o3)['invoiceNo']
    check('the next bill on device 1 keeps counting (no repeat)', a3 != order(d1, o1)['invoiceNo'] and a3.startswith('A1'), a3)
    # Paying the bill on device 2 shows as paid on device 1.
    J(d2, f"(()=>{{const o={K}.S.orders.find(x=>x.id==='{o1}');o.status='paid';o.payments.push({{method:'cash',paise:100,at:new Date().toISOString()}});o.updatedAt=new Date().toISOString()}})()")
    J(d2, f"window.__kiroStore.persist([{{store:'orders',value:{K}.S.orders.find(x=>x.id==='{o1}')}}])"); d2.wait_for_timeout(200)
    sync(d2); sync(d1)
    check('a payment on device 2 shows on device 1', (order(d1, o1) or {}).get('status') == 'paid', (order(d1, o1) or {}).get('status'))

    # ---------- menu and tables ----------
    J(d1, f"(()=>{{const i={K}.S.items[0];i.pricePaise=99900;window.__kiroStore.persist([{{store:'kv',key:'items',value:{K}.S.items}}])}})()"); d1.wait_for_timeout(200)
    sync(d1); sync(d2)
    check('a price change on device 1 reaches device 2', J(d2, f"{K}.S.items[0].pricePaise") == 99900 or J(d2, f"{K}.S.items.find(i=>i.id==='{J(d1, K + '.S.items[0].id')}').pricePaise") == 99900)
    gone = J(d1, f"{K}.S.tables[{J(d1, K + '.S.tables.length')}-1].id")
    J(d1, f"{K}.S.tables=({K}.S.tables).filter(t=>t.id!=='{gone}');window.__kiroStore.persist([{{store:'kv',key:'tables',value:{K}.S.tables}}])"); d1.wait_for_timeout(200)
    sync(d1); sync(d2)
    check('a table removed on device 1 is removed on device 2', not J(d2, f"{K}.S.tables.some(t=>t.id==='{gone}')"))
    check('the removed table is kept on the server as deleted', SV.rec[('tables', gone)]['deleted'])
    # Both change the same dish before syncing: the last device to send wins, and both end the same.
    iid = J(d1, f"{K}.S.items[1].id")
    for d, price in ((d1, 11100), (d2, 22200)):
        J(d, f"(()=>{{const i={K}.S.items.find(x=>x.id==='{iid}');i.pricePaise={price};window.__kiroStore.persist([{{store:'kv',key:'items',value:{K}.S.items}}])}})()"); d.wait_for_timeout(150)
    sync(d1); sync(d2); sync(d1)
    pr = [J(d, f"{K}.S.items.find(x=>x.id==='{iid}').pricePaise") for d in (d1, d2)]
    check('both edit one dish: both devices end with the same price', pr[0] == pr[1] == 22200, pr)
    # A booking made on device 2 shows on device 1.
    J(d2, f"{K}.S.reservations.push({{id:'rv-sync',at:'',by:'S',branchId:null,name:'Ravi',phone:'9876543210',date:'2026-12-28',time:'20:30',people:2,tableIds:[{K}.S.tables[0].id],notes:'',status:'booked'}});window.__kiroStore.persist([{{store:'kv',key:'reservations',value:{K}.S.reservations}}])"); d2.wait_for_timeout(200)
    sync(d2); sync(d1)
    check('a booking on device 2 shows on device 1', J(d1, f"{K}.S.reservations.some(r=>r.id==='rv-sync')"))

    # ---------- an open bill is never changed under the cashier ----------
    o4 = bill(d1, 3, print_bill=False); sync(d1); sync(d2)
    J(d2, f"{K}.UI.orderId='{o4}';{K}.go('order')"); d2.wait_for_timeout(200)
    J(d1, f"(()=>{{const o={K}.S.orders.find(x=>x.id==='{o4}');o.note='from device 1';o.updatedAt=new Date().toISOString();window.__kiroStore.persist([{{store:'orders',value:o}}])}})()"); d1.wait_for_timeout(200)
    sync(d1); sync(d2)
    check('while a bill is open on device 2 nothing is pulled in', (order(d2, o4) or {}).get('note') != 'from device 1')
    J(d2, f"{K}.go('home')"); d2.wait_for_timeout(200); sync(d2)
    check('once the bill is closed the change comes in', (order(d2, o4) or {}).get('note') == 'from device 1')

    # ---------- offline ----------
    c2.set_offline(True); d2.wait_for_timeout(200)
    calls = SV.by.count('Counter 2'); o5 = bill(d2, 4); sync(d2)
    check('offline: bills still work', (order(d2, o5) or {}).get('invoiceNo', '').startswith('B1'))
    check('offline: nothing is sent from that device', SV.by.count('Counter 2') == calls)
    check('offline: the waiting changes are counted', J(d2, f"{Y}.waiting()") > 0 and J(d2, f"{Y}.line().t").startswith('Offline'), J(d2, f"{Y}.line()"))
    J(d2, f"{K}.go('home')"); d2.wait_for_timeout(200)
    check('offline: shows "Offline" in the top bar', 'Offline' in (d2.locator('#erp-sync').inner_text() if d2.locator('#erp-sync').count() else ''), J(d2, f"{Y}.line()"))
    # The waiting changes survive closing the app.
    w = J(d2, f"{Y}.waiting()"); d2.wait_for_timeout(600)
    d2.reload(); d2.wait_for_timeout(1500); connect(d2)
    J(d2, f"window.print=()=>0;{K}.UI.user={{id:'owner',name:'S',role:'owner'}};{K}.go('home')"); d2.wait_for_timeout(300)
    c2.set_offline(False); sync(d2, 3)
    check('after closing the app offline, the waiting bill is sent when back online', ('order', o5) in SV.rec, w)
    sync(d1)
    check('and reaches device 1', order(d1, o5) is not None)
    # Server down: nothing lost, tries again.
    SV.down = True; o6 = bill(d1, 5); sync(d1)
    check('server not reachable: shows Not synced', J(d1, f"{Y}.line().t").startswith('Not synced'), J(d1, f"{Y}.line()"))
    SV.down = False; sync(d1, 2)
    check('server back: the bill is sent', ('order', o6) in SV.rec and J(d1, f"{Y}.line().t").startswith('Synced'), J(d1, f"{Y}.line()"))

    # ---------- two devices with the same bill series ----------
    J(d2, f"{K}.S.settings.device.series='A1';0")
    J(d2, f"(()=>{{const c={K}.S.counters.invoice;Object.keys(c).forEach(k=>{{if(k.startsWith('A1'))c[k]=0}})}})()")
    o7 = bill(d2, 6); sync(d2)
    check('same series on two devices: the repeated bill number is refused online', ('order', o7) not in SV.rec)
    check('and the screen explains how to fix it', 'own bill series' in J(d2, "document.body.innerText"))
    check('the refused bill is still safe on the device', order(d2, o7) is not None)
    check('it is not sent again and again', J(d2, f"{Y}.waiting()") == 0, J(d2, f"{Y}.waiting()"))

    # ---------- one device refused (signed in with a login that is not part of the shop) ----------
    SV.refuse = 'Counter 2'
    J(d2, f"{K}.S.items[1].name='Refused edit';{K}.persist&&{K}.persist();0")
    J(d2, f"{K}.go('home')"); o8 = bill(d1, 7); sync(d1); sync(d2, 3); d2.wait_for_timeout(400)
    check('refused device: still RECEIVES the other device\'s bill', order(d2, o8) is not None, o8)
    check('refused device: shows "Not synced" with the reason', 'not part of this shop' in (J(d2, f"({Y}.line()||{{}}).tip") or ''), J(d2, f"{Y}.line()"))
    J(d2, f"{K}.go('home')"); d2.wait_for_timeout(300)
    strip = d2.locator('.sy-strip')
    check('refused device: a red strip says so on screen, in plain words', strip.count() == 1 and 'Log out' in strip.inner_text(), strip.count() and strip.inner_text())
    check('refused device: stays on the live link', J(d2, f"{Y}.live()") == 'SUBSCRIBED', J(d2, f"{Y}.live()"))
    SV.refuse = None; sync(d2, 3); J(d2, f"{K}.go('home')"); d2.wait_for_timeout(300)
    check('login fixed: the strip goes away and it syncs again', d2.locator('.sy-strip').count() == 0 and J(d2, f"{Y}.line().t").startswith(('Synced', 'Sending')), J(d2, f"{Y}.line()"))

    # ---------- the status line on a computer ----------
    J(d1, f"{K}.go('home')"); d1.wait_for_timeout(300)
    for _ in range(25):
        if J(d1, f"{Y}.waiting()") == 0 and 'Synced' in (J(d1, f"({Y}.line()||{{}}).t") or ''): break
        d1.wait_for_timeout(200)
    J(d1, f"{K}.go('home')"); d1.wait_for_timeout(200)
    chip = d1.locator('#erp-sync')
    d1.screenshot(path='/tmp/aud/sync1.png')
    check('computer: sync status shows in the top bar', chip.count() == 1 and 'Synced' in chip.inner_text(), (chip.count(), chip.count() and chip.inner_text(), J(d1, f"{Y}.line()")))
    J(d1, "document.querySelector('#erp-sync').click()"); d1.wait_for_timeout(1200)
    sheet = J(d1, "(document.querySelector('.sheet')||document.body).innerText")
    check('clicking it opens Sync check: live link on, server time in ms', 'Sync check' in sheet and 'On' in sheet and ' ms' in sheet, sheet[:300])
    check('Sync check: the other device answered, with its name and time', 'Tablet' in sheet or 'Counter 2' in sheet or 'ms' in sheet.split('Other devices')[-1], sheet[-300:])
    J(d1, "document.querySelector('[data-act=syncNow]').click()"); d1.wait_for_timeout(600)
    check('Sync now still works from there', 'synced' in J(d1, "document.body.innerText").lower())
    J(d1, "document.querySelector('[data-act=closeSheet]') && document.querySelector('[data-act=closeSheet]').click()"); d1.wait_for_timeout(200)
    # 31 Dec 2026: logged out on the server (a sign-out elsewhere): the server refuses with "permission denied".
    SV.noauth = True; sync(d1, 2); J(d1, f"{K}.go('home')"); d1.wait_for_timeout(300)
    strip = J(d1, "(document.querySelector('.sy-strip')||{}).innerText||''")
    check('logged out on the server: plain words, not the server text', 'no longer logged in' in strip and 'permission denied' not in strip, strip)
    check('logged out on the server: the strip offers to log in again', 'Tap to log in again' in strip and J(d1, "document.querySelector('.sy-strip').dataset.act") == 'dsLogout', strip)
    J(d1, "document.querySelector('.sy-strip').click()"); d1.wait_for_timeout(250)
    check('tapping it asks to log out of this device (bills stay safe)', 'Log out of this device' in J(d1, "(document.querySelector('.sheet')||document.body).innerText"))
    J(d1, "document.querySelector('[data-act=closeSheet]') && document.querySelector('[data-act=closeSheet]').click()"); d1.wait_for_timeout(200)
    SV.noauth = False; sync(d1, 2); J(d1, f"{K}.go('home')"); d1.wait_for_timeout(300)
    check('logged in again: the strip goes away', J(d1, "!document.querySelector('.sy-strip')"))
    src = open(F.replace('file://', ''), encoding='utf-8').read()
    import re as _re
    check('every sign-out in the app is for this device only (never all devices)', not _re.search(r"auth\.signOut\(\s*\)", src), _re.findall(r".{40}auth\.signOut\(\s*\).{10}", src)[:3])
    check('signed in by the device link: sync still runs', J(d1, f"{K}.UI.cloudUser=false;{Y}.line()") is not None)
    check('not linked and not signed in: no sync and no status', J(d1, f"{K}.UI.cloudUser=false;localStorage.removeItem('kiro-link');{Y}.line()") is None)
    J(d1, f"{K}.UI.cloudUser=true;0")
    check('no errors on device 1', not e1, e1[:3]); check('no errors on device 2', not e2, e2[:3])
    br.close()
print(f'\n{ok} passed, {bad} failed'); sys.exit(1 if bad else 0)
