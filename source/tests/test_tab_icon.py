# Browser tab icon (owner 31 Dec 2026): the white K of the KIRO logo on KIRO red, not the old orange icon.
# Run: python3 tests/test_tab_icon.py app/index.html
import sys, re, base64, io
from PIL import Image
F = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/kiro-pos/app/index.html'
s = open(F, encoding='utf-8').read(); ok = bad = 0
def check(n, c, x=''):
    global ok, bad
    if c: ok += 1; print('PASS', n)
    else: bad += 1; print('FAIL', n, x)
m = re.findall(r'<link rel="icon" type="image/png" href="data:image/png;base64,([^"]+)"', s)
check('one tab icon in the page', len(m) == 1, len(m))
im = Image.open(io.BytesIO(base64.b64decode(m[0]))).convert('RGBA')
check('icon is 160 x 160', im.size == (160, 160), im.size)
px = im.load()
check('KIRO red behind the K (#B81104)', px[20, 80][:3] == (184, 17, 4), px[20, 80])
check('white K in the middle', px[62, 80][:3] == (255, 255, 255), px[62, 80])
check('no orange from the old icon', not any(r > 230 and 120 < g < 200 and b < 80 for r, g, b, a in list(im.getdata())))
print(f'\n{ok} passed, {bad} failed'); sys.exit(1 if bad else 0)
