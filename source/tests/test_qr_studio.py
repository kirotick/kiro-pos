# QR Design Studio (owner request 31 Dec 2026): 12 print designs, each table's own QR, dot/corner/font/colour/logo
# choices, scan safety, A4 sheets and a 300 dpi image. Where OpenCV's WeChat QR reader is installed, every design in
# every dot style is scanned at print size and at 40% (it must open the right table's link); elsewhere that part is
# reported as skipped. Run: python3 tests/test_qr_studio.py app/index.html
import sys, base64
from playwright.sync_api import sync_playwright
import sys as _s, os as _o; _s.path.insert(0, _o.path.dirname(_o.path.abspath(__file__))); from kiro_setup import link_as_owner, setup_shop
F = 'file://' + (sys.argv[1] if len(sys.argv) > 1 else '/home/claude/kiro-pos/app/index.html')
K = 'window.__kiro'; ok = bad = 0; skipped = []
def check(n, c, x=''):
    global ok, bad
    if c: ok += 1; print('PASS', n)
    else: bad += 1; print('FAIL', n, x)
def J(pg, c): return pg.evaluate(c)
try:
    import cv2, numpy as np
    READER = cv2.wechat_qrcode_WeChatQRCode()
except Exception:
    READER = None
SETUP = f"""(()=>{{const K={K};K.S.settings.tableQr={{on:true,mode:'staff',version:1,tables:K.S.tables.slice(0,6).map((t,i)=>({{tableId:t.id,name:t.name,area:'',token:'tq'+i+'Ab12Cd34Ef56'}})),publishedAt:new Date().toISOString()}};
  K.S.settings.pay=Object.assign({{}},K.S.settings.pay,{{upiId:'srujancafe@okaxis'}});}})()"""
def png_b64(pg, tpl, shape, table_index=2):
    return J(pg, f"""(async()=>{{const Q=window.__kiroQs,s=window.__kiro.S.settings;s.qrStudio=Object.assign({{}},s.qrStudio||{{}},{{tpl:'{tpl}',shape:'{shape}',url:'https://g.page/r/kiro-test-review'}});
      const d=Q.cfg(),t=s.tableQr.tables[{table_index}],svg=Q.card(d.tpl,d,Q.tpl[d.tpl].num?t:null),b=await Q.png(svg),r=new FileReader();
      return await new Promise(ok=>{{r.onload=()=>ok(r.result.split(',')[1]);r.readAsDataURL(b);}});}})()""")
with sync_playwright() as p:
    br = p.chromium.launch()
    pg = br.new_page(viewport={'width': 1440, 'height': 1000}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    link_as_owner(pg); pg.goto(F); pg.wait_for_timeout(700); setup_shop(pg, 'Srujan Cafe')
    # before Table QR ordering is on: the studio opens, but table designs cannot print yet
    J(pg, f"{K}.go('qrStudio')"); pg.wait_for_timeout(400)
    check('the studio opens (Settings > QR designs)', pg.locator('.qs-gallery .qs-thumb').count() == 12, pg.locator('.qs-gallery .qs-thumb').count())
    check('without Table QR ordering: says to turn it on, Print is off', 'Turn on Table QR ordering' in pg.inner_text('.qs-why') and pg.locator('[data-act=qsPrint]').is_disabled())
    J(pg, SETUP); J(pg, f"{K}.go('qrStudio')"); pg.wait_for_timeout(400)
    tok = J(pg, f"{K}.S.settings.tableQr.tables.map(t=>t.token)")
    check('12 designs in the gallery, each drawn live', J(pg, "[...document.querySelectorAll('.qs-thumb svg.qs-card')].length") == 12)
    check('the sidebar has Table management, not separate QR designs', J(pg, "!!document.querySelector('#erp-side [data-arg=tableMgmt]') && !document.querySelector('#erp-side [data-arg=qrStudio]')"))
    check('Print says one card per table (6 tables)', 'Print 6 on A4' in pg.inner_text('[data-act=qsPrint]'), pg.inner_text('[data-act=qsPrint]'))
    # each table's card carries that table's own link
    links = J(pg, f"""(()=>{{const Q=window.__kiroQs,d=Q.cfg(),s=window.__kiro.S.settings;return s.tableQr.tables.map(t=>{{const m=/data-qr="([^"]+)"/.exec(Q.card('tent',d,t));return m&&m[1];}});}})()""")
    check('each table card opens its own table (6 different links, one per token)', len(set(links)) == 6 and all(tok[i] in links[i] for i in range(6)), links[:2])
    names = J(pg, f"""(()=>{{const Q=window.__kiroQs,d=Q.cfg(),s=window.__kiro.S.settings;return s.tableQr.tables.map(t=>Q.card('tent',d,t).includes('Table '+t.name));}})()""")
    check('each table card shows its table name', all(names))
    # editing
    J(pg, "document.querySelector('[data-act=qsTpl][data-arg=stand]').click()"); pg.wait_for_timeout(250)
    check('choosing a design shows it and remembers it', J(pg, f"{K}.S.settings.qrStudio.tpl") == 'stand' and J(pg, "document.querySelector('.qs-preview svg').dataset.tpl") == 'stand')
    J(pg, "document.querySelector('[data-act=qsPal][data-arg=cobalt]').click()"); pg.wait_for_timeout(250)
    check('colours change the preview', '#1F3FB4' in J(pg, "document.querySelector('.qs-preview').innerHTML"))
    J(pg, "document.querySelector('[data-act=qsShape][data-arg=dot]').click()"); pg.wait_for_timeout(250)
    check('QR dots change (dots)', J(pg, "document.querySelector('.qs-preview svg').querySelectorAll('circle').length") > 50)
    pg.fill('[data-ch=qsText][data-arg=title]', 'Order here'); J(pg, "document.querySelector('[data-ch=qsText][data-arg=title]').dispatchEvent(new Event('change',{bubbles:true}))"); pg.wait_for_timeout(250)
    check('words change on the card and are saved for this design', 'Order here' in J(pg, "document.querySelector('.qs-preview').textContent") and J(pg, f"{K}.S.settings.qrStudio.texts.stand.title") == 'Order here')
    pg.fill('[data-ch=qsText][data-arg=title]', '<script>x</script>'); J(pg, "document.querySelector('[data-ch=qsText][data-arg=title]').dispatchEvent(new Event('change',{bubbles:true}))"); pg.wait_for_timeout(250)
    check('MUST REFUSE: no HTML can be typed into a card', '<script>' not in J(pg, "document.querySelector('.qs-preview').innerHTML") and not J(pg, "!!document.querySelector('.qs-preview script')"))
    sel = J(pg, "[...document.querySelectorAll('.qs-chip.on')].map(b=>getComputedStyle(b).color)")
    check('chosen buttons show white text on black (readable)', all(c == 'rgb(255, 255, 255)' for c in sel), sel)
    # scan safety: a weak palette prints in black on white
    weak = J(pg, "(()=>{const Q=window.__kiroQs;return Q.contrast('#B9A7F0','#CBBDF5');})()")
    check('contrast check: two light colours are too weak for a QR', weak < 4.5, weak)
    safe = J(pg, "(()=>{const Q=window.__kiroQs;return Object.keys(Q.pal).every(k=>{const d=Q.cfg();d.pal=k;const svg=Q.card('tent',d,null);const m=svg.match(/<g transform=\"translate[^>]*data-qr[^>]*><rect[^>]*fill=\"(#[0-9A-Fa-f]{6})\"\\/><g fill=\"(#[0-9A-Fa-f]{6})\"/);return m&&Q.contrast(m[1],m[2])>=4.5;});})()")
    check('every palette gives QR dots and tile at 4.5 : 1 or more', safe)
    # custom colours (owner 31 Dec 2026: any RGB colour)
    J(pg, "document.querySelector('[data-act=qsPal][data-arg=custom]').click()"); pg.wait_for_timeout(250)
    check('Custom colours opens 3 colour pickers with colour codes', pg.locator('.qs-pick input[type=color]').count() == 3 and pg.locator('.qs-hex').count() == 3)
    pg.fill('.qs-hex[data-arg=bg]', '#6A1B9A'); J(pg, "document.querySelector('.qs-hex[data-arg=bg]').dispatchEvent(new Event('change',{bubbles:true}))"); pg.wait_for_timeout(250)
    check('a typed colour code is used on the card', '#6A1B9A' in J(pg, "document.querySelector('.qs-preview').innerHTML") and J(pg, f"{K}.S.settings.qrStudio.custom.bg") == '#6A1B9A')
    J(pg, "(()=>{const i=document.querySelector('input[type=color][data-arg=acc]');i.value='#00b894';i.dispatchEvent(new Event('change',{bubbles:true}));})()"); pg.wait_for_timeout(250)
    check('the colour picker sets any RGB colour', J(pg, f"{K}.S.settings.qrStudio.custom.acc") == '#00B894')
    pg.fill('.qs-hex[data-arg=ink]', 'purple'); J(pg, "document.querySelector('.qs-hex[data-arg=ink]').dispatchEvent(new Event('change',{bubbles:true}))"); pg.wait_for_timeout(250)
    check('MUST REFUSE: a colour code that is not #RRGGBB', J(pg, f"{K}.S.settings.qrStudio.custom.ink") != 'purple')
    for k, v in [('bg', '#F5F0E6'), ('ink', '#FFFFFF'), ('acc', '#FFF2CC')]:
        pg.fill(f'.qs-hex[data-arg={k}]', v); J(pg, f"document.querySelector('.qs-hex[data-arg={k}]').dispatchEvent(new Event('change',{{bubbles:true}}))"); pg.wait_for_timeout(200)
    check('three pale colours: warns, and the QR prints black on white', 'too close' in pg.inner_text('.qs-safe') and 'fill="#111111"' in J(pg, "document.querySelector('.qs-preview').innerHTML"), pg.inner_text('.qs-safe'))
    J(pg, "document.querySelector('[data-act=qsPal][data-arg=forest]').click()"); pg.wait_for_timeout(250)
    check('back to a ready palette hides the pickers', pg.locator('.qs-pick').count() == 0)
    # targets
    J(pg, "document.querySelector('[data-act=qsTpl][data-arg=review]').click()"); pg.wait_for_timeout(250)
    J(pg, f"{K}.S.settings.qrStudio.url='';{K}.go('qrStudio')"); pg.wait_for_timeout(250)
    check('review card without a link: asks for the link, Print is off', 'Paste the link' in pg.inner_text('.qs-why') and pg.locator('[data-act=qsPrint]').is_disabled())
    pg.fill('[data-ch=qsUrl]', 'javascript:alert(1)'); J(pg, "document.querySelector('[data-ch=qsUrl]').dispatchEvent(new Event('change',{bubbles:true}))"); pg.wait_for_timeout(250)
    check('MUST REFUSE: a link that is not https', J(pg, f"{K}.S.settings.qrStudio.url") == '')
    pg.fill('[data-ch=qsUrl]', 'https://g.page/r/srujan-review'); J(pg, "document.querySelector('[data-ch=qsUrl]').dispatchEvent(new Event('change',{bubbles:true}))"); pg.wait_for_timeout(250)
    check('review card opens the review link', 'data-qr="https://g.page/r/srujan-review"' in J(pg, "document.querySelector('.qs-preview').innerHTML"))
    J(pg, "document.querySelector('[data-act=qsTpl][data-arg=pay]').click()"); pg.wait_for_timeout(250)
    check('Scan to pay opens UPI with the shop UPI ID', 'upi://pay?pa=srujancafe%40okaxis' in J(pg, "document.querySelector('.qs-preview').innerHTML"))
    # logo upload
    png = J(pg, "(()=>{const c=document.createElement('canvas');c.width=600;c.height=300;const x=c.getContext('2d');x.fillStyle='#B81104';x.fillRect(0,0,600,300);return c.toDataURL('image/png').split(',')[1];})()")
    import tempfile, os
    lp = os.path.join(tempfile.mkdtemp(), 'logo.png'); open(lp, 'wb').write(base64.b64decode(png))
    pg.set_input_files('[data-ch=qsLogoFile]', lp); pg.wait_for_timeout(700)
    lg = J(pg, f"{K}.S.settings.qrStudio.logo||''")
    check('logo upload: made small (fits 240 px) and kept', lg.startswith('data:image/') and len(lg) < 80000, len(lg))
    check('the logo shows inside the QR', '<image href="data:image/' in J(pg, "document.querySelector('.qs-preview').innerHTML"))
    # printing: sheets
    J(pg, f"{K}.S.settings.qrStudio.tpl='tent'"); sh = J(pg, "(()=>{const Q=window.__kiroQs;const s=Q.sheets(Q.cfg());return [s.count,s.pages];})()")
    check('A4: 6 tent cards at 95%, 4 to a page, 2 pages', sh == [6, 2], sh)
    J(pg, f"{K}.S.settings.qrStudio.tpl='edge'"); sh = J(pg, "(()=>{const Q=window.__kiroQs;const s=Q.sheets(Q.cfg());return [s.count,s.pages];})()")
    check('A4: 6 edge tags fit on one page', sh == [6, 1], sh)
    J(pg, f"window.print=()=>0;{K}.S.settings.qrStudio.tpl='tent';{K}.go('qrStudio')"); pg.wait_for_timeout(250)
    J(pg, "document.querySelector('[data-act=qsPrint]').click()"); pg.wait_for_timeout(300)
    check('Print puts the cards on the print sheet in A4', J(pg, "document.querySelectorAll('#print-area .qs-cut svg').length") == 6 and 'size: A4' in J(pg, "(document.getElementById('qs-page-css')||{}).textContent||''"))
    check('printing is written in the activity log', J(pg, f"{K}.S.audit.some(a=>a.action==='QR designs printed')"))
    # 300 dpi image
    b = png_b64(pg, 'tent', 'rounded')
    import struct
    raw = base64.b64decode(b); w, h = struct.unpack('>II', raw[16:24])
    check('image for a print shop: 300 dpi (tent card 100 x 140 mm = 1181 x 1654 px)', (w, h) == (1181, 1654), (w, h))
    # every design, every dot style: scanned by a real QR reader
    if READER is None:
        skipped.append('scan every design (needs opencv-contrib-python with the WeChat QR reader)')
    else:
        Q = J(pg, "window.__kiroQs.order"); bad_scan = []
        for shape in ['square', 'rounded', 'dot', 'bean', 'flower', 'leaf']:
            for tpl in Q:
                img = cv2.imdecode(np.frombuffer(base64.b64decode(png_b64(pg, tpl, shape)), np.uint8), cv2.IMREAD_COLOR)
                r1, _ = READER.detectAndDecode(img); r2, _ = READER.detectAndDecode(cv2.resize(img, None, fx=.4, fy=.4))
                want = 'g.page/r/kiro-test-review' if tpl == 'review' else 'upi://pay' if tpl == 'pay' else tok[2] if J(pg, f"window.__kiroQs.tpl['{tpl}'].num") else ''
                got = (r1[0] if r1 else ''), (r2[0] if r2 else '')
                if not (got[0] and got[1] and (want in got[0])): bad_scan.append((tpl, shape, got))
        check('a real QR reader opens the right link on all 12 designs x 6 dot styles, at print size and at 40%', not bad_scan, bad_scan[:5])
    check('no page errors (computer)', not errs, errs)
    pg.close()
    # phone
    pg = br.new_page(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    link_as_owner(pg); pg.goto(F); pg.wait_for_timeout(700); setup_shop(pg, 'Srujan Cafe'); J(pg, SETUP); J(pg, f"{K}.go('qrStudio')"); pg.wait_for_timeout(400)
    check('[phone] the studio fits the screen (no sideways scroll except the gallery)', J(pg, "document.documentElement.scrollWidth<=innerWidth+1"))
    small = J(pg, "[...document.querySelectorAll('.qs-chip,.qs-sw,.qs-thumb,.qs-actions .btn')].filter(b=>b.offsetHeight<44).length")
    check('[phone] every button is at least 44 px tall', small == 0, small)
    check('[phone] no page errors', not errs, errs)
    br.close()
for s in skipped: print('SKIP', s)
print(f'\n{ok} passed, {bad} failed' + (f', {len(skipped)} skipped' if skipped else '')); sys.exit(1 if bad else 0)
