# Shared by the app tests: start a shop the way a real owner does today (v3.1+): the phone is linked by the KIRO QR
# (kiro-link), then the 5-step sign-up, then the setup questions are marked done so the test starts on Home.
import json
LINK = {'companyId': 'aaaaaaaa-0000-0000-0000-000000000001', 'shopNo': 'KR-IN-00001', 'shopName': '', 'role': 'owner', 'name': 'S', 'country': 'IN', 'type': '', 'at': '2026-12-24T00:00:00Z'}

def link_as_owner(pg, link=None):
    pg.add_init_script("try{localStorage.setItem('kiro-link', " + json.dumps(json.dumps(link or LINK)) + ")}catch(e){}")

def setup_shop(pg, name='S', pin='2580'):
    step = lambda: pg.evaluate("Number((window.__kiro&&window.__kiro.UI.suStep)??-1)")
    def nxt():
        s0 = step(); pg.locator('#su-next').click()
        for _ in range(50):
            if step() != s0 or pg.evaluate("window.__kiro.UI.screen") not in ('setup', 'signup'): break
            pg.wait_for_timeout(100)
        pg.wait_for_timeout(150)
    if pg.locator('[data-act=welcomeNew]').count(): pg.locator('[data-act=welcomeNew]').click(); pg.wait_for_timeout(300)
    for _ in range(3):
        if pg.locator('#setup-name').is_visible(): break
        nxt()
    pg.locator('#setup-name').fill(name); nxt()
    pg.locator('#setup-owner').fill('S'); pg.locator('#setup-mobile').fill('9876543210'); pg.locator('#setup-pw').fill('qaTest2580x'); pg.locator('#setup-pin').fill(pin); nxt()
    if not pg.locator('#setup-sample').is_checked(): pg.locator('label:has(#setup-sample)').click()
    nxt()
    for _ in range(300):
        if pg.evaluate("(window.__kiro&&window.__kiro.UI.screen)") in ('onboard', 'home'): break
        pg.wait_for_timeout(100)
    pg.evaluate("(()=>{const K=window.__kiro,ob=K.S.settings.onboard;if(ob&&ob.required&&!ob.finished){ob.finished=true;K.go('home')}})()")
    pg.wait_for_timeout(300)
