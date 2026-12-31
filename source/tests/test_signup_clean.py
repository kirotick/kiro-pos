# A brand-new shop through the real sign-up steps logs no errors (31 Dec 2026: a new saved list, dish photos, was
# empty at sign-up and the save step logged an error; the same check runs in the QA browser tests).
# Run: python3 tests/test_signup_clean.py app/index.html
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright
from kiro_setup import link_as_owner
F = 'file://' + (sys.argv[1] if len(sys.argv) > 1 else '/home/claude/kiro-pos/app/index.html')
with sync_playwright() as p:
    br = p.chromium.launch(); pg = br.new_page(viewport={'width': 1280, 'height': 900}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:120])); pg.on('console', lambda m: errs.append('console: '+m.text[:120]) if m.type=='error' and 'jsdelivr' not in m.text and 'ERR_' not in m.text else None)
    link_as_owner(pg); pg.goto(F); pg.wait_for_timeout(800)
    pg.locator('[data-act="welcomeNew"]').click(); pg.wait_for_timeout(300)
    step = lambda: pg.evaluate("Number(window.__kiro?.UI?.suStep ?? -1)")
    def nxt():
        s0 = step(); pg.locator('#su-next').click()
        try: pg.wait_for_function(f"Number(window.__kiro?.UI?.suStep ?? -1) !== {s0}", timeout=5000)
        except Exception: pass
        pg.wait_for_timeout(150)
    for i in range(3):
        if pg.locator('#setup-name').is_visible(): break
        nxt()
    pg.locator('#setup-name').fill('QA Cafe'); nxt()
    pg.locator('#setup-owner').fill('QA Owner'); pg.locator('#setup-mobile').fill('9876543210'); pg.locator('#setup-pw').fill('qaTest2580x'); pg.locator('#setup-pin').fill('2580'); nxt()
    if not pg.locator('#setup-sample').is_checked(): pg.locator('label:has(#setup-sample)').click()
    nxt(); pg.wait_for_timeout(4000)
    scr = pg.evaluate("window.__kiro.UI.screen")
    ok = scr in ('onboard', 'home') and not errs
    print(('PASS' if scr in ('onboard', 'home') else 'FAIL') + ' sign-up finishes (screen: ' + str(scr) + ')')
    print(('PASS' if not errs else 'FAIL') + ' no errors during sign-up', errs if errs else '')
    print(('PASS' if pg.evaluate("Array.isArray(window.__kiro.S.photos)") else 'FAIL') + ' the photo list exists from the start')
    n = sum([scr in ('onboard', 'home'), not errs, pg.evaluate("Array.isArray(window.__kiro.S.photos)")])
    print(f'\n{n} passed, {3 - n} failed'); sys.exit(0 if n == 3 else 1)
