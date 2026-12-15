# PIN upgrade: new PINs use PBKDF2; an old SHA-256 PIN still opens the lock and is upgraded after one correct entry.
import sys, json
from playwright.sync_api import sync_playwright
F='file://' + (sys.argv[1] if len(sys.argv) > 1 else 'app/index.html'); ok=bad=0
def check(n,c,x=''):
    global ok,bad
    if c: ok+=1; print('PASS',n)
    else: bad+=1; print('FAIL',n,x)
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.goto(F); pg.wait_for_timeout(600)
    pg.locator('[data-act=welcomeNew]').click()
    pg.fill('#setup-name','S'); pg.fill('#setup-owner','S'); pg.fill('#setup-pin','2580'); pg.fill('#setup-pin2','2580'); pg.locator('#setup-name').press('Enter'); pg.wait_for_timeout(1500)
    K='window.__kiro'
    h=pg.evaluate(f"{K}.S.settings.pin.hash"); st=pg.evaluate(f"{K}.S.staff.map(s=>s.hash)")
    check('new owner PIN saved in the slow PBKDF2 format', h.startswith('p2$') and len(h)==67, h)
    check('owner staff PIN also PBKDF2', all(x.startswith('p2$') for x in st if x), st)
    check('PIN itself is not stored anywhere', '2580' not in json.dumps(pg.evaluate(f"{K}.S.settings.pin")))
    # simulate a phone from before Dec 2026: replace with the old one-round SHA-256 fingerprint
    old=pg.evaluate("""(async()=>{const K=window.__kiro;const d=new TextEncoder().encode('kiro-pin:'+K.S.settings.pin.salt+':2580');
      const b=await crypto.subtle.digest('SHA-256',d);const h=[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');K.S.settings.pin.hash=h;return h})()""")
    check('old-format PIN prepared', len(old)==64)
    # manager PIN check sheet (e.g. changing a bill)
    pg.evaluate(f"{K}.openSheet ? 0 : 0"); 
    r=pg.evaluate("""(async()=>{const K=window.__kiro; return await new Promise(res=>{K.openSheet('pin',{why:'test',resolve:res,setting:false,tries:0}); setTimeout(()=>{document.querySelector('#pin-in').value='1111';document.querySelector('#pin-in').form.requestSubmit();},200); setTimeout(()=>res('still-open'),1200);});})()""")
    check('MUST REFUSE: wrong PIN against an old fingerprint', r=='still-open', r)
    pg.evaluate(f"{K}.closeSheet && {K}.closeSheet()")
    r=pg.evaluate("""(async()=>{const K=window.__kiro; return await new Promise(res=>{K.openSheet('pin',{why:'test',resolve:res,setting:false,tries:0}); setTimeout(()=>{document.querySelector('#pin-in').value='2580';document.querySelector('#pin-in').form.requestSubmit();},200); setTimeout(()=>res('timeout'),2500);});})()""")
    check('right PIN opens with the old fingerprint (nobody is locked out)', r is True, r)
    pg.wait_for_timeout(800)
    h2=pg.evaluate(f"{K}.S.settings.pin.hash")
    check('after one correct entry, the fingerprint is upgraded to PBKDF2', h2.startswith('p2$'), h2)
    r=pg.evaluate("""(async()=>{const K=window.__kiro; return await new Promise(res=>{K.openSheet('pin',{why:'test',resolve:res,setting:false,tries:0}); setTimeout(()=>{document.querySelector('#pin-in').value='2580';document.querySelector('#pin-in').form.requestSubmit();},200); setTimeout(()=>res('timeout'),2500);});})()""")
    check('right PIN still opens after the upgrade', r is True, r)
    t=pg.evaluate("(async()=>{const t=performance.now(); await window.__kiro.hashPin ? 0:0; const K=window.__kiro; return 0})()")
    check('no script errors', not errs, errs)
    b.close()
print(ok,'passed,',bad,'failed')
