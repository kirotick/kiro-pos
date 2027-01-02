# Secure QR table sessions, staff side (034y, 2 Jan 2027; server 0039). Stand-in server via window.__kiroTqrRpc.
# Run: python3 source/tests/test_table_sessions.py app/index.html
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
STUB = r"""(()=>{window.__calls=[];const s=window.__srv={check:false,sessions:[],missing:false};
window.__kiroTqrRpc((name,a)=>{window.__calls.push({name,args:JSON.parse(JSON.stringify(a))});
 if(s.missing&&name.indexOf('qr_s')===0)return Promise.reject(new Error('Could not find the function public.qr_sessions(p_company) in the schema cache'));
 if(name==='qr_inbox'||name==='qr_calls')return Promise.resolve([]);
 if(name==='qr_sessions')return Promise.resolve({checkPhones:s.check,sessions:JSON.parse(JSON.stringify(s.sessions))});
 if(name==='qr_set_check_phones'){s.check=a.p_on;return Promise.resolve({ok:true,checkPhones:a.p_on});}
 const dev=id=>{for(const x of s.sessions)for(const d of x.devices)if(d.id===id)return [x,d];return [null,null];};
 if(name==='qr_device_decide'){const [x,d]=dev(a.p_device);if(!d)return Promise.reject(new Error('invalid_input: phone not found'));if(d.status!=='waiting')return Promise.resolve({ok:false,status:d.status,by:'Meena'});
   d.status=a.p_allow?'allowed':'denied';d.by='Owner';if(a.p_allow&&x.status==='requested'){x.status='open';x.openedBy='Owner';x.openedAt=new Date().toISOString();}
   if(!a.p_allow)x.devices=x.devices.filter(y=>y.id!==d.id);return Promise.resolve({ok:true,status:d.status});}
 if(name==='qr_device_revoke'){const [x,d]=dev(a.p_device);x.devices=x.devices.filter(y=>y.id!==a.p_device);return Promise.resolve({ok:true});}
 if(name==='qr_session_close'){s.sessions=s.sessions.filter(x=>x.id!==a.p_session);return Promise.resolve({ok:true});}
 return Promise.reject(new Error('unexpected '+name));});})()"""
now = "new Date().toISOString()"
with sync_playwright() as p:
    br = p.chromium.launch(); pg = br.new_page(viewport={'width': 390, 'height': 844}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    link_as_owner(pg); pg.goto(F); pg.wait_for_timeout(700); setup_shop(pg, 'Session Cafe')
    J(pg, f"{K}.S.settings.plan={{code:'pro',since:new Date().toISOString()}};0")
    J(pg, STUB)
    J(pg, f"(()=>{{const S={K}.S;S.settings.tableQr=Object.assign({{}},S.settings.tableQr||{{}},{{on:true,version:3,mode:'staff'}});}})()")
    J(pg, "window.__kiroTs.state.missing=false"); J(pg, "window.__kiroTs.poll()"); pg.wait_for_timeout(300)
    check('polls qr_sessions when table QR is live', J(pg, "window.__calls.some(c=>c.name==='qr_sessions')"))
    J(pg, f"{K}.go('tqrInbox')"); pg.wait_for_timeout(300)
    check('QR orders has no switch now (it moved to Table management)', pg.locator('[data-ch=tsCheck]').count() == 0)
    J(pg, f"{K}.go('tableMgmt')"); pg.wait_for_timeout(300)
    check('Table management has Phone check and guest details', pg.locator('[data-arg=tableGuard]').count() == 1)
    pg.click('[data-arg=tableGuard]'); pg.wait_for_timeout(300)
    check('Phone check and guest details shows the Check phones switch, off', pg.locator('[data-ch=tsCheck]').count() == 1 and not pg.is_checked('[data-ch=tsCheck]'))
    check('off: it explains any phone with the QR can send orders', 'Off: any phone with the QR' in pg.inner_text('.ts-wrap'))
    pg.click('.ts-sw'); pg.wait_for_timeout(400)
    check('the owner turns it on', J(pg, "window.__calls.some(c=>c.name==='qr_set_check_phones'&&c.args.p_on===true)") and 'Phone check is on' in J(pg, "document.getElementById('toast').innerText"))
    J(pg, f"{K}.go('tqrInbox')"); J(pg, "window.__kiroTs.poll()"); pg.wait_for_timeout(300)
    check('on: empty list says how it works', 'No table is open for QR ordering' in pg.inner_text('.ts-wrap'))
    # A guest asks to start: rings with an Allow card
    J(pg, f"window.__srv.sessions=[{{id:'s1',tableName:'T4',status:'requested',requestedAt:{now},devices:[{{id:'d1',label:'iPhone',status:'waiting',requestedAt:{now},lastSeen:{now},orders:0}}]}}]")
    J(pg, "window.__kiroTs.poll()"); pg.wait_for_timeout(400)
    pop = J(pg, "(document.getElementById('tc-pops')||{innerText:''}).innerText")
    check('a new phone rings with a card: New phone wants to order, Table T4', 'New phone wants to order' in pop and 'T4' in pop, pop)
    check('the card says allowing it opens the table', 'this opens the table' in pop)
    check('the card has Allow and Don\u2019t allow', pg.locator('.tc-pop [data-act=tsAllow][data-arg=d1]').count() == 1 and pg.locator('.tc-pop [data-act=tsDeny][data-arg=d1]').count() == 1)
    check('the list shows the table asking with the waiting phone', 'Asking to start' in pg.inner_text('.ts-wrap') and 'Waiting for your OK' in pg.inner_text('.ts-wrap'))
    J(pg, "window.__kiroTs.poll()"); pg.wait_for_timeout(200)
    check('the same phone does not ring twice', J(pg, "document.querySelectorAll('.tc-pop').length") == 1)
    pg.click('.tc-pop [data-act=tsAllow][data-arg=d1]'); pg.wait_for_timeout(500)
    check('Allow sends the decision', J(pg, "window.__calls.some(c=>c.name==='qr_device_decide'&&c.args.p_device==='d1'&&c.args.p_allow===true)"))
    check('the card closes and the table shows Open', J(pg, "document.querySelectorAll('.tc-pop').length") == 0 and 'Open' in pg.inner_text('.ts-card'))
    check('the allowed phone shows its order count and a Remove button', '0 orders' in pg.inner_text('.ts-card') and pg.locator('[data-act=tsRevoke][data-arg=d1]').count() == 1)
    # A second guest, and a phone someone else already answered
    J(pg, f"window.__srv.sessions[0].devices.push({{id:'d2',label:'Android phone',status:'waiting',requestedAt:{now},lastSeen:{now},orders:0}})")
    J(pg, "window.__kiroTs.poll()"); pg.wait_for_timeout(300)
    check('a second phone at an open table rings (no "opens the table")', 'Android phone' in J(pg, "document.getElementById('tc-pops').innerText") and 'opens the table' not in J(pg, "document.getElementById('tc-pops').innerText"))
    J(pg, "window.__srv.sessions[0].devices[1].status='allowed'")
    pg.click('.tc-pop [data-act=tsDeny][data-arg=d2]'); pg.wait_for_timeout(500)
    check('answering a phone another device already answered says so', 'Meena already answered this phone' in J(pg, "document.getElementById('toast').innerText"), J(pg, "document.getElementById('toast').innerText"))
    J(pg, "window.__kiroTs.poll()"); pg.wait_for_timeout(300)
    check('answered elsewhere: the card leaves this device too', J(pg, "document.querySelectorAll('.tc-pop [data-arg=d2]').length") == 0)
    # Remove a phone
    pg.click('[data-act=tsRevoke][data-arg=d2]'); pg.wait_for_timeout(500)
    check('Remove takes the phone off the table', J(pg, "window.__calls.some(c=>c.name==='qr_device_revoke'&&c.args.p_device==='d2')") and pg.locator('[data-arg=d2]').count() == 0)
    # Don't allow a stranger
    J(pg, f"window.__srv.sessions[0].devices.push({{id:'d3',label:'A phone',status:'waiting',requestedAt:{now},lastSeen:{now},orders:0}})")
    J(pg, "window.__kiroTs.poll()"); pg.wait_for_timeout(300)
    pg.click('.tc-pop [data-act=tsDeny][data-arg=d3]'); pg.wait_for_timeout(500)
    check('Don\u2019t allow refuses the phone', J(pg, "window.__calls.some(c=>c.name==='qr_device_decide'&&c.args.p_device==='d3'&&c.args.p_allow===false)") and 'Phone not allowed' in J(pg, "document.getElementById('toast').innerText"))
    # Close the table (asks first)
    pg.click('[data-act=tsClose][data-arg=s1]'); pg.wait_for_timeout(300)
    check('Close table asks first, in plain words', 'Close table T4 for QR?' in pg.inner_text('#sheet-root') and 'Every phone at this table stops ordering' in pg.inner_text('#sheet-root'))
    pg.click('#sheet-root .btn-danger'); pg.wait_for_timeout(600)
    check('closing sends it and the table leaves the list', J(pg, "window.__calls.some(c=>c.name==='qr_session_close'&&c.args.p_session==='s1')") and pg.locator('.ts-card').count() == 0)
    # The kitchen never sees this
    n0 = J(pg, "window.__calls.filter(c=>c.name==='qr_sessions').length")
    J(pg, f"{K}.UI.user=Object.assign({{}},{K}.UI.user,{{role:'kitchen'}})"); J(pg, "window.__kiroTs.poll()"); pg.wait_for_timeout(200)
    check('a kitchen login does not ask for table sessions', J(pg, "window.__calls.filter(c=>c.name==='qr_sessions').length") == n0)
    J(pg, f"{K}.UI.user=Object.assign({{}},{K}.UI.user,{{role:'owner'}})")
    # Old server: quiet
    J(pg, "window.__srv.missing=true"); J(pg, "window.__kiroTs.state.data=null"); J(pg, "window.__kiroTs.poll()"); pg.wait_for_timeout(300)
    J(pg, f"{K}.go('home')"); J(pg, f"{K}.go('tqrInbox')"); pg.wait_for_timeout(300)
    check('server without 0039: no section and no error', pg.locator('.ts-wrap').count() == 0 and pg.locator('.screen .err').count() == 0)
    check('no page errors', not errs, errs[:3])
    br.close()
print(f'{ok} passed, {bad} failed'); sys.exit(1 if bad else 0)
