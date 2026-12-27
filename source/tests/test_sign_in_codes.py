# Sign-in codes from email and SMS are 8 digits (owner report 27 Dec 2026: the mail had 8, the box took only 6).
# Run: python3 tests/test_sign_in_codes.py /abs/path/app/index.html
import sys
from playwright.sync_api import sync_playwright
F = 'file://' + sys.argv[1]; ok = bad = 0
def check(n, c, x=''):
    global ok, bad
    if c: ok += 1; print('PASS', n)
    else: bad += 1; print('FAIL', n, x)
FAKE = """window.__sent=[];window.supabase={createClient:function(){return{
  auth:{signInWithOtp:function(t){window.__sent.push(['otp',t]);return Promise.resolve({data:{},error:null})},
        verifyOtp:function(t){window.__sent.push(['verify',t]);return Promise.resolve({data:{},error:t.token==='12345678'?null:{message:'bad'}})},
        getSession:function(){return Promise.resolve({data:{session:null}})},onAuthStateChange:function(){return{data:{subscription:{unsubscribe(){}}}}}},
  rpc:function(n){window.__sent.push(['rpc',n]);return Promise.resolve({data:null,error:null})}}}};"""
with sync_playwright() as p:
    br = p.chromium.launch()
    for vp, tag in [({'width': 390, 'height': 844}, 'phone'), ({'width': 1440, 'height': 900}, 'computer')]:
        pg = br.new_page(viewport=vp); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.add_init_script(FAKE)
        pg.goto(F + '#login'); pg.wait_for_timeout(900)
        t = f'[{tag}]'
        pg.evaluate("document.querySelector('[data-act=ownMethod][data-arg=email]')&&document.querySelector('[data-act=ownMethod][data-arg=email]').click()"); pg.wait_for_timeout(200)
        pg.fill('#own-email', 'owner@example.com'); pg.press('#own-email', 'Enter'); pg.wait_for_timeout(500)
        check(t + ' the code screen opens', pg.locator('#own-code').count() == 1)
        check(t + ' it says 8-digit code', '8-digit code' in pg.inner_text('body'))
        check(t + ' the box takes 8 digits', int(pg.get_attribute('#own-code', 'maxlength')) >= 8)
        pg.locator('#own-code').press_sequentially('123456'); pg.wait_for_timeout(400)
        check(t + ' 6 digits do not send the code early', not any(s[0] == 'verify' for s in pg.evaluate('window.__sent')))
        pg.locator('#own-code').press_sequentially('78'); pg.wait_for_timeout(600)
        v = [s for s in pg.evaluate('window.__sent') if s[0] == 'verify']
        check(t + ' the 8th digit sends the whole code', len(v) == 1 and v[0][1]['token'] == '12345678', v)
        check(t + ' no errors', not errs, errs[:2])
        pg.close()
    br.close()
print(f'\n{ok} passed, {bad} failed'); sys.exit(1 if bad else 0)
