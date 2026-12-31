# Browser tab icon (owner 31 Dec 2026): the white K of the KIRO logo on KIRO red, not the old orange icon.
# Read with the browser (no image library needed). Run: python3 tests/test_tab_icon.py app/index.html
import sys, re
from playwright.sync_api import sync_playwright
F = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/kiro-pos/app/index.html'
s = open(F, encoding='utf-8').read(); ok = bad = 0
def check(n, c, x=''):
    global ok, bad
    if c: ok += 1; print('PASS', n)
    else: bad += 1; print('FAIL', n, x)
m = re.findall(r'<link rel="icon" type="image/png" href="(data:image/png;base64,[^"]+)"', s)
check('one tab icon in the page', len(m) == 1, len(m))
with sync_playwright() as p:
    br = p.chromium.launch(); pg = br.new_page()
    r = pg.evaluate("""src => new Promise(ok => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height;
      const x = c.getContext('2d'); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; const at = (a, b) => Array.from(d.slice((b * c.width + a) * 4, (b * c.width + a) * 4 + 3));
      let orange = 0; for (let k = 0; k < d.length; k += 4) if (d[k] > 230 && d[k + 1] > 120 && d[k + 1] < 200 && d[k + 2] < 80) orange++;
      ok({ w: i.width, h: i.height, bg: at(20, 80), mid: at(62, 80), orange }); }; i.src = src; })""", m[0])
    br.close()
check('icon is 160 x 160', (r['w'], r['h']) == (160, 160), r)
check('KIRO red behind the K (#B81104)', r['bg'] == [184, 17, 4], r['bg'])
check('white K in the middle', r['mid'] == [255, 255, 255], r['mid'])
check('no orange from the old icon', r['orange'] == 0, r['orange'])
print(f'\n{ok} passed, {bad} failed'); sys.exit(1 if bad else 0)
