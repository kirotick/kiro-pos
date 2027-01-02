# Guest details on the table QR, staff side (034z, 2 Jan 2027; server 0040). Stand-in server via window.__kiroTqrRpc.
# Run: python3 source/tests/test_guest_details.py app/index.html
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
STUB = r"""(()=>{window.__calls=[];const s=window.__srv={ask:false,otp:false,codes:[],guests:[],missing:false,denyList:false};
window.__kiroTqrRpc((name,a)=>{window.__calls.push({name,args:JSON.parse(JSON.stringify(a))});
 if(s.missing&&name.indexOf('qr_guest')===0)return Promise.reject(new Error('Could not find the function public.qr_guest_codes(p_company) in the schema cache'));
 if(name==='qr_inbox'||name==='qr_calls')return Promise.resolve([]);
 if(name==='qr_sessions')return Promise.resolve({checkPhones:false,sessions:[]});
 if(name==='qr_guest_codes')return Promise.resolve({askGuest:s.ask,guestOtp:s.ask&&s.otp,codes:JSON.parse(JSON.stringify(s.codes))});
 if(name==='qr_set_guest'){s.ask=!!a.p_ask;s.otp=s.ask&&!!a.p_otp;return Promise.resolve({ok:true,askGuest:s.ask,guestOtp:s.otp});}
 if(name==='qr_guests_list'){if(s.denyList)return Promise.reject(new Error('not_allowed'));return Promise.resolve(JSON.parse(JSON.stringify(s.guests)));}
 if(name==='qr_guest_remove'){s.guests=s.guests.filter(g=>g.id!==a.p_guest);return Promise.resolve({ok:true});}
 return Promise.reject(new Error('unexpected '+name));});})()"""
with sync_playwright() as p:
    br = p.chromium.launch(); pg = br.new_page(viewport={'width': 390, 'height': 844}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    link_as_owner(pg); pg.goto(F); pg.wait_for_timeout(700); setup_shop(pg, 'Guest Cafe')
    J(pg, f"{K}.S.settings.plan={{code:'pro',since:new Date().toISOString()}};0")
    J(pg, STUB)
    J(pg, f"(()=>{{const S={K}.S;S.settings.tableQr=Object.assign({{}},S.settings.tableQr||{{}},{{on:true,version:3,mode:'staff'}});}})()")
    J(pg, "window.__kiroTs.state.missing=false"); J(pg, "window.__kiroTs.poll()"); J(pg, "window.__kiroGd.state.missing=false"); J(pg, "window.__kiroGd.poll()"); pg.wait_for_timeout(300)
    check('polls qr_guest_codes when table QR is live', J(pg, "window.__calls.some(c=>c.name==='qr_guest_codes')"))
    J(pg, f"{K}.go('tqrInbox')"); pg.wait_for_timeout(400)
    check('QR orders has no guest switches now (they moved to Table management)', pg.locator('[data-ch=gdAsk]').count() == 0 and pg.locator('[data-act=gdGuests]').count() == 0)
    J(pg, f"{K}.go('tableGuard')"); pg.wait_for_timeout(400)
    check('Phone check and guest details shows Guest details with the Ask switch, off', pg.locator('.gd-wrap').count() == 1 and pg.locator('[data-ch=gdAsk]').count() == 1 and not pg.is_checked('[data-ch=gdAsk]'))
    check('the OTP switch is hidden while asking is off', pg.locator('[data-ch=gdOtp]').count() == 0)
    check('off: it says guests see the menu straight away', 'see the menu straight away' in pg.inner_text('.gd-wrap'))
    pg.click('.gd-wrap .ts-sw >> nth=0'); pg.wait_for_timeout(400)
    check('the owner switches asking on', J(pg, "window.__calls.some(c=>c.name==='qr_set_guest'&&c.args.p_ask===true&&c.args.p_otp===false)") and 'name and mobile before ordering' in J(pg, "document.getElementById('toast').innerText"))
    check('now the OTP switch shows', pg.locator('[data-ch=gdOtp]').count() == 1 and not pg.is_checked('[data-ch=gdOtp]'))
    pg.click('.gd-wrap .ts-sw >> nth=1'); pg.wait_for_timeout(400)
    check('the owner switches the SMS code on', J(pg, "window.__calls.some(c=>c.name==='qr_set_guest'&&c.args.p_ask===true&&c.args.p_otp===true)") and pg.is_checked('[data-ch=gdOtp]'))
    check('it says a checked phone needs no Allow once the table is open', 'without your Allow once the table is open' in pg.inner_text('.gd-wrap'))
    # Test mode: a new code rings and pops up with the code
    J(pg, "window.__srv.codes=[{id:'l1',tableName:'T4',name:'Asha',phoneEnd:'2345',code:'482913',sentAt:'2027-01-02T10:00:00Z'}]")
    b0 = J(pg, "window.__kiroTc.bells()")
    J(pg, "window.__kiroGd.poll()"); pg.wait_for_timeout(500)
    check('a new test code rings this device', J(pg, "window.__kiroTc.bells()") == b0 + 1)
    pop = J(pg, "(document.getElementById('tc-pops')||{innerText:''}).innerText")
    check('a big card shows the table, the code, the guest and the last 4 digits', '482913' in pop and 'T4' in pop and 'Asha' in pop and '2345' in pop and 'Tell the guest this code' in pop, pop)
    check('the card says it is test mode', 'Test mode' in pop)
    J(pg, f"{K}.go('tqrInbox')"); pg.wait_for_timeout(300)
    check('the code is listed on QR orders too', '482913' in pg.inner_text('.gd-wrap') and 'Test mode' in pg.inner_text('.gd-wrap'))
    J(pg, "window.__kiroGd.poll()"); pg.wait_for_timeout(300)
    check('the same code does not ring twice', J(pg, "window.__kiroTc.bells()") == b0 + 1)
    pg.click('.tc-pop [data-act=tcPopLater]'); pg.wait_for_timeout(300)
    check('Done closes the code card', J(pg, "document.querySelectorAll('.tc-pop').length") == 0)
    J(pg, "window.__srv.codes=[{id:'l1',tableName:'T4',name:'Asha',phoneEnd:'2345',code:'771234',sentAt:'2027-01-02T10:01:00Z'}]")
    J(pg, "window.__kiroGd.poll()"); pg.wait_for_timeout(400)
    check('Send again (a new code for the same guest) rings again with the new code', J(pg, "window.__kiroTc.bells()") == b0 + 2 and '771234' in J(pg, "document.getElementById('tc-pops').innerText"))
    J(pg, "document.getElementById('tc-pops').innerHTML=''")
    # The guest list
    import datetime
    m = datetime.date.today().month
    J(pg, "window.__srv.guests=%s" % json.dumps([
        {'id': 'g1', 'name': 'Asha Rao', 'phone': '9876512345', 'bdayMonth': m, 'bdayDay': 14, 'visits': 3, 'firstSeen': '2026-12-01T10:00:00Z', 'lastSeen': '2027-01-02T10:00:00Z', 'checked': True},
        {'id': 'g2', 'name': 'Bala K', 'phone': '9123456780', 'bdayMonth': None, 'bdayDay': None, 'visits': 1, 'firstSeen': '2027-01-01T10:00:00Z', 'lastSeen': '2027-01-01T10:00:00Z', 'checked': False}]))
    J(pg, f"{K}.go('tableMgmt')"); pg.wait_for_timeout(300)
    check('Table management lists Guests', pg.locator('.zs-row[data-act=gdGuests]').count() == 1)
    pg.click('[data-act=gdGuests]'); pg.wait_for_timeout(600)
    sh = pg.inner_text('.gd-sheet') if pg.locator('.gd-sheet').count() else ''
    check('Guests opens the list with a count and who can see it', '2 guests' in sh and 'Only owners and managers' in sh, sh[:200])
    check('birthdays this month come first', 'Birthdays this month' in sh and sh.index('Birthdays this month') < sh.index('Asha Rao'))
    check('each guest shows mobile, birthday, visits and checked', 'Birthday 14' in sh and '3 visits' in sh and 'checked' in sh)
    check('the mobile number can be tapped to call', pg.locator('.gd-row a[href="tel:+919876512345"]').count() >= 1)
    pg.fill('.gd-find input', 'bala'); pg.wait_for_timeout(300)
    sh = pg.inner_text('.gd-sheet')
    check('search by name finds the guest', 'Bala K' in sh and 'Asha Rao' not in sh, sh[:200])
    pg.fill('.gd-find input', '98765'); pg.wait_for_timeout(300)
    check('search by mobile finds the guest', 'Asha Rao' in pg.inner_text('.gd-sheet') and 'Bala K' not in pg.inner_text('.gd-sheet'))
    pg.fill('.gd-find input', ''); pg.wait_for_timeout(300)
    pg.click('[data-act=gdRemove][data-arg=g2]'); pg.wait_for_timeout(400)
    check('Remove asks first and says it cannot be undone', 'cannot be undone' in pg.inner_text('.sheet'))
    pg.click('.sheet .btn-danger, .sheet [data-act=confirmYes]'); pg.wait_for_timeout(600)
    check('the guest is removed', J(pg, "window.__calls.some(c=>c.name==='qr_guest_remove'&&c.args.p_guest==='g2')") and 'Bala K' not in (pg.inner_text('.gd-sheet') if pg.locator('.gd-sheet').count() else ''))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    # A waiter: no switches, no guest list, but sees test codes
    J(pg, f"{K}.UI.user.role='waiter'"); J(pg, f"{K}.go('tables')"); J(pg, f"{K}.go('tqrInbox')"); pg.wait_for_timeout(400)
    check('a waiter sees no switches and no Guests button', pg.locator('[data-ch=gdAsk]').count() == 0 and pg.locator('[data-act=gdGuests]').count() == 0)
    J(pg, f"{K}.go('tableMgmt')"); pg.wait_for_timeout(300)
    check('a waiter\u2019s Table management: no QR settings, no Guests, but live Tables and QR orders', pg.locator('[data-act=tqrOpen]').count() == 0 and pg.locator('[data-act=gdGuests]').count() == 0 and pg.locator('[data-arg=tqrInbox]').count() == 1)
    J(pg, f"{K}.go('tqrInbox')"); pg.wait_for_timeout(300)
    check('a waiter still sees the codes to read out', '771234' in pg.inner_text('.gd-wrap'))
    J(pg, f"{K}.UI.user.role='owner'")
    # Older server without 0040: quiet
    J(pg, "window.__srv.missing=true;window.__kiroGd.state.cfg=null"); J(pg, "window.__kiroGd.poll()"); pg.wait_for_timeout(300)
    J(pg, f"{K}.go('tables')"); J(pg, f"{K}.go('tqrInbox')"); pg.wait_for_timeout(300)
    check('an older server: the section stays hidden, no error', pg.locator('.gd-wrap').count() == 0 and J(pg, "window.__kiroGd.state.missing") is True)
    check('no page errors', not errs, errs[:3])
    br.close()
print(f'{ok} passed, {bad} failed')
raise SystemExit(1 if bad else 0)
