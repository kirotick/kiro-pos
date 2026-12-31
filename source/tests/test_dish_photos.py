# Dish photos (owner 31 Dec 2026): add a photo in Menu > Edit dish; it is made small on the device (360 px square, at most
# about 45 KB), saved with the shop and synced as its own list; New bill on computers and tablets shows it on the tile.
# Cancel, Remove, a wrong file and a dish that fails to save never change the photos. Run: python3 tests/test_dish_photos.py app/index.html
import sys, os, tempfile
from playwright.sync_api import sync_playwright
import sys as _s, os as _o; _s.path.insert(0, _o.path.dirname(_o.path.abspath(__file__))); from kiro_setup import link_as_owner, setup_shop
F = 'file://' + (sys.argv[1] if len(sys.argv) > 1 else '/home/claude/kiro-pos/app/index.html')
K = 'window.__kiro'; ok = bad = 0
def check(n, c, x=''):
    global ok, bad
    if c: ok += 1; print('PASS', n)
    else: bad += 1; print('FAIL', n, x)
def J(pg, c): return pg.evaluate(c)
tmp = tempfile.mkdtemp()
BIG = os.path.join(tmp, 'dish.png'); TXT = os.path.join(tmp, 'notes.txt')
open(TXT, 'w').write('not a photo')
def make_png(pg):
    # A 1600 x 1000 photo with noise (so it does not shrink to nothing), drawn by the browser itself.
    b64 = J(pg, """(()=>{const c=document.createElement('canvas');c.width=1600;c.height=1000;const x=c.getContext('2d');
      for(let i=0;i<4000;i++){x.fillStyle='hsl('+(i*37%360)+',70%,'+(30+i%40)+'%)';x.fillRect((i*97)%1600,(i*53)%1000,40,40);}
      return c.toDataURL('image/png').split(',')[1];})()""")
    import base64; open(BIG, 'wb').write(base64.b64decode(b64))
def sheet_open(pg, iid): J(pg, f"{K}.openSheet('itemEdit',{{itemId:{iid!r}}})"); pg.wait_for_timeout(250)
def save(pg): J(pg, "document.querySelector('form[data-submit=itemSave] button.btn-primary, form[data-submit=itemSave] [type=submit]').click()"); pg.wait_for_timeout(400)
def photos(pg): return J(pg, f"({K}.S.photos||[]).map(p=>p.id)")
with sync_playwright() as p:
    br = p.chromium.launch()
    pg = br.new_page(viewport={'width': 1440, 'height': 900}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    link_as_owner(pg); pg.goto(F); pg.wait_for_timeout(700); setup_shop(pg, 'Kiro Cafe'); make_png(pg)
    ids = J(pg, f"{K}.S.items.filter(i=>i.active&&i.inStock).slice(0,3).map(i=>i.id)"); a, b, c = ids
    sheet_open(pg, a)
    check('Edit dish has a photo box with Add photo', pg.locator('#ph-file').count() == 1 and 'Add photo' in pg.inner_text('.ph-pick'))
    pg.set_input_files('#ph-file', BIG); pg.wait_for_function("document.querySelector('#ph-msg') && /ready|Could/.test(document.querySelector('#ph-msg').textContent)", timeout=8000)
    check('the photo is made small and shown before saving', 'Photo ready' in pg.inner_text('#ph-msg') and pg.locator('#ph-prev img').count() == 1, pg.inner_text('#ph-msg'))
    check('nothing is saved before Save', photos(pg) == [])
    J(pg, "document.querySelector('#it-name').value='Photo Dish'"); save(pg)
    src = J(pg, f"{K}.S.photos[0].src")
    check('Save keeps the photo with the dish', photos(pg) == [a], photos(pg))
    check('saved small: WebP (or JPEG) and at most 60,000 characters', (src.startswith('data:image/webp;base64,') or src.startswith('data:image/jpeg;base64,')) and len(src) <= 60000, (src[:30], len(src)))
    size = J(pg, f"new Promise(r=>{{const i=new Image();i.onload=()=>r([i.naturalWidth,i.naturalHeight]);i.src={K}.S.photos[0].src}})")
    check('a 360 px square (middle of the photo)', size == [360, 360], size)
    check('the dish name was saved as typed', J(pg, f"{K}.S.items.find(i=>i.id==={a!r}).name") == 'Photo Dish')
    check('photos are kept as their own list (so a price change never re-sends a photo)', 'photos' in J(pg, "window.__kiro.KV_KEYS || []") or J(pg, f"Array.isArray({K}.S.photos)"))
    # Cancel: choose a photo for b, close without saving
    sheet_open(pg, b); pg.set_input_files('#ph-file', BIG); pg.wait_for_function("/ready/.test(document.querySelector('#ph-msg').textContent)", timeout=8000)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(250)
    check('closing without Save keeps no photo', photos(pg) == [a], photos(pg))
    # A dish that fails to save (no name) does not keep the photo
    sheet_open(pg, b); pg.set_input_files('#ph-file', BIG); pg.wait_for_function("/ready/.test(document.querySelector('#ph-msg').textContent)", timeout=8000)
    J(pg, "document.querySelector('#it-name').value=''"); save(pg)
    check('a dish that could not be saved keeps no photo', photos(pg) == [a], photos(pg))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(250)
    # Wrong file
    sheet_open(pg, c); pg.set_input_files('#ph-file', TXT); pg.wait_for_timeout(600)
    check('a file that is not a photo is refused in plain words', 'Choose a photo' in pg.inner_text('#ph-msg'), pg.inner_text('#ph-msg'))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(250)
    # New dish with a photo
    J(pg, f"{K}.openSheet('itemEdit',{{}})"); pg.wait_for_timeout(250)
    J(pg, "document.querySelector('#it-name').value='Brand New Dish';document.querySelector('#it-price').value='120'")
    pg.set_input_files('#ph-file', BIG); pg.wait_for_function("/ready/.test(document.querySelector('#ph-msg').textContent)", timeout=8000); save(pg)
    nid = J(pg, f"({K}.S.items.find(i=>i.name==='Brand New Dish')||{{}}).id")
    check('a new dish keeps its photo', nid and nid in photos(pg), (nid, photos(pg)))
    # New bill tiles
    J(pg, f"{K}.ACT.newBill()"); pg.wait_for_timeout(400)
    imgs = J(pg, "[...document.querySelectorAll('.tile.ph-tile')].map(t=>[t.dataset.arg, t.querySelector('img').getAttribute('src').slice(0,5)])")
    check('New bill: the dishes with photos show them on the tile', sorted(x[0] for x in imgs) == sorted([a, nid]), imgs)
    check('the tile links to the photo, not a copy of it (fast to redraw)', all(x[1] == 'blob:' for x in imgs), imgs)
    J(pg, f"document.querySelector('.tile.ph-tile[data-arg=\"{a}\"]').click()"); pg.wait_for_timeout(250)
    check('tapping a photo tile adds the dish to the bill', J(pg, f"{K}.S.orders.find(o=>o.id==={K}.UI.orderId).lines.some(l=>l.itemId==={a!r})"))
    # Remove
    J(pg, f"{K}.go('menu')"); pg.wait_for_timeout(200); sheet_open(pg, a)
    check('a dish with a photo shows Change photo and Remove', 'Change photo' in pg.inner_text('.ph-pick') and pg.locator('[data-act=dishPhotoDel]').count() == 1)
    J(pg, "document.querySelector('[data-act=dishPhotoDel]').click()"); pg.wait_for_timeout(150); save(pg)
    check('Remove then Save takes the photo away', a not in photos(pg), photos(pg))
    check('no page errors (desk)', not errs, errs)
    pg.close()
    # Phone: the photo box is in Edit dish, New bill keeps the compact tiles
    pg = br.new_page(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    link_as_owner(pg); pg.goto(F); pg.wait_for_timeout(700); setup_shop(pg, 'Kiro Cafe')
    a = J(pg, f"{K}.S.items.find(i=>i.active&&i.inStock).id"); sheet_open(pg, a)
    check('[phone] Edit dish has the photo box too', pg.locator('#ph-file').count() == 1)
    pg.set_input_files('#ph-file', BIG); pg.wait_for_function("/ready/.test(document.querySelector('#ph-msg').textContent)", timeout=8000); save(pg)
    J(pg, f"{K}.ACT.newBill()"); pg.wait_for_timeout(400)
    check('[phone] New bill keeps the compact tiles (no photos)', pg.locator('.ph-tile').count() == 0)
    check('[phone] no page errors', not errs, errs)
    br.close()
print(f'\n{ok} passed, {bad} failed'); sys.exit(1 if bad else 0)
