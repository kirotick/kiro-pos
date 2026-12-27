# Send the bill on WhatsApp as a PDF (owner 27 Dec 2026: "for WhatsApp we need the bill as a PDF, make that properly").
# Run: python3 tests/test_bill_pdf.py /abs/path/app/index.html
import sys, re, base64
from playwright.sync_api import sync_playwright
import os as _o; sys.path.insert(0, _o.path.dirname(_o.path.abspath(__file__))); from kiro_setup import link_as_owner, setup_shop
F = 'file://' + sys.argv[1]; K = 'window.__kiro'; ok = bad = 0
def check(n, c, x=''):
    global ok, bad
    if c: ok += 1; print('PASS', n)
    else: bad += 1; print('FAIL', n, x)
def J(pg, c): return pg.evaluate(c)
SHARE = """window.__shared=null;window.__shareMode='ok';
navigator.canShare=function(d){return !!(d&&d.files&&d.files.length)};
navigator.share=function(d){if(window.__shareMode==='cancel')return Promise.reject(Object.assign(new Error('x'),{name:'AbortError'}));
  if(window.__shareMode==='fail')return Promise.reject(Object.assign(new Error('x'),{name:'NotAllowedError'}));window.__shared=d;return Promise.resolve()};"""
NOSHARE = "navigator.canShare=undefined;navigator.share=undefined;"
IOSAPP = "window.webkit={messageHandlers:{kiroScan:{postMessage:function(){}}}};"
READ = """(async()=>{const f=window.__shared.files[0];const b=new Uint8Array(await f.arrayBuffer());let s='';for(let i=0;i<b.length;i++)s+=String.fromCharCode(b[i]);
  return {name:f.name,type:f.type,size:b.length,head:s.slice(0,8),tail:s.slice(-6),w:(/\\/Width (\\d+)/.exec(s)||[])[1],box:(/\\/MediaBox \\[([^\\]]+)\\]/.exec(s)||[])[1],
  text:!!window.__shared.text}})()"""
def make_bill(pg, phone=None):
    J(pg, f"window.print=()=>0;{K}.S.settings.reviewFirst=false;0")
    J(pg, f"{K}.ACT.newBill()"); pg.wait_for_timeout(250)
    J(pg, "document.querySelector('[data-act=addItem]').click()"); pg.wait_for_timeout(150)
    J(pg, f"{K}.ACT.savePrint()"); pg.wait_for_timeout(400)
    oid = J(pg, f"{K}.S.orders.filter(o=>o.invoiceNo).sort((a,b)=>a.createdAt<b.createdAt?1:-1)[0].id")
    J(pg, f"{K}.UI.orderId='{oid}';{K}.go('paid')"); pg.wait_for_timeout(300)
    if phone: pg.fill('#wa-phone', phone)
    pg.locator('form[data-submit=whatsapp] button[type=submit]').click(); pg.wait_for_timeout(300)
    return oid
def page(br, vp, init, touch):
    ctx = br.new_context(viewport=vp, has_touch=touch, is_mobile=touch, accept_downloads=True); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script(init)
    link_as_owner(pg); pg.goto(F); pg.wait_for_timeout(700); setup_shop(pg, 'Srujan Cafe')
    return ctx, pg, errs

with sync_playwright() as p:
    br = p.chromium.launch()
    # ---------- phone that can share files (Android app, phone browsers) ----------
    ctx, pg, errs = page(br, {'width': 390, 'height': 844}, SHARE, True)
    J(pg, "window.open=function(u){window.__opened=u;return {}}")
    oid = make_bill(pg, '9876543210')
    inv = J(pg, f"{K}.S.orders.find(o=>o.id==='{oid}').invoiceNo"); tot = J(pg, f"{K}.money(({K}.S.orders.find(o=>o.id==='{oid}').snapshot||{{}}).total||0)") if J(pg, f"typeof {K}.money") == 'function' else None
    body = pg.inner_text('.bw')
    check('WhatsApp: two steps, image only (no PDF or text choices)', pg.locator('.bw-step').count() == 2 and pg.locator('[data-act=billSendPdf], [data-act=billSendText]').count() == 0)
    check('WhatsApp: shows the customer number and the message', '98765 43210' in body.replace('+91 ', '') or '9876543210' in body.replace(' ', ''), body[:120])
    msg = pg.inner_text('.bw-msg')
    check('the default message names the shop, bill and amount', 'Srujan Cafe' in msg and inv in msg and '\u20b9' in msg, msg)
    check('step 1 Open chat is the one to tap first', 'on' in pg.locator('.bw-step').nth(0).get_attribute('class'))
    pg.locator('[data-act=billWaOpen]').click(); pg.wait_for_timeout(300)
    url = J(pg, 'window.__opened') or ''
    from urllib.parse import unquote
    check('Open chat goes straight to the customer\'s number with the message', url.startswith('https://wa.me/919876543210?text=') and unquote(url.split('text=')[1]) == msg, url[:90])
    check('then step 2 Send bill picture is the one to tap, step 1 ticked', 'on' in pg.locator('.bw-step').nth(1).get_attribute('class') and 'done' in pg.locator('.bw-step').nth(0).get_attribute('class'))
    pg.locator('[data-act=billSendPng]').click(); pg.wait_for_timeout(1500)
    fp = J(pg, "(async()=>{const f=window.__shared.files[0];const bm=await createImageBitmap(f);return {type:f.type,w:bm.width,text:!!window.__shared.text}})()")
    check('Send bill picture shares the bill image only', fp['type'] == 'image/png' and not fp['text'], fp)
    check('the picture is sharp: 3x (about 1,100 pixels wide)', fp['w'] >= 1100, fp['w'])
    check('the activity log has the chat and the picture', J(pg, f"{K}.S.audit.some(a=>a.action==='Bill chat opened')&&{K}.S.audit.some(a=>a.action==='Bill sent'&&/as photo/.test(a.detail))"))
    # the outlet's own message, from Bill design
    J(pg, f"{K}.UI.sheet=null;{K}.go('billDesign')"); pg.wait_for_timeout(300)
    check('Bill design has the WhatsApp message box', pg.locator('#wa-msg').count() == 1)
    pg.fill('#wa-msg', 'Hi {name}, thanks from {outlet}! Bill {bill}: {amount}'); pg.wait_for_timeout(900)
    check('the message is saved for this outlet', J(pg, f"JSON.stringify({K}.S.settings.waMsg)").find('thanks from {outlet}') >= 0)
    J(pg, f"{K}.UI.orderId='{oid}';{K}.go('paid')"); pg.wait_for_timeout(300)
    pg.locator('form[data-submit=whatsapp] button[type=submit]').click(); pg.wait_for_timeout(300)
    msg2 = pg.inner_text('.bw-msg')
    check('bills now use the outlet\'s message, filled in', msg2.startswith('Hi') and 'thanks from Srujan Cafe' in msg2 and inv in msg2 and '{' not in msg2, msg2)
    J(pg, f"{K}.ACT.billSendPdf({{dataset:{{arg:'{oid}'}}}})"); pg.wait_for_timeout(1500)
    f = J(pg, READ)
    check('the share sheet gets a PDF file', f['type'] == 'application/pdf' and f['head'].startswith('%PDF-1.4') and f['tail'].strip().endswith('%%EOF'), f)
    check('the file is named after the shop and the bill number', f['name'] == 'Srujan-Cafe-Bill-' + re.sub(r'[^\w-]+', '-', inv) + '.pdf', f['name'])
    check('only the file is shared (WhatsApp on iPhone drops a file sent with text)', not f['text'])
    check('the PDF is sharp: drawn at 4x (about 1,500 pixels wide)', int(f['w']) >= 1400, f['w'])
    box = [float(x) for x in f['box'].split()]
    check('page is the bill\'s size, about 10 cm wide', 270 <= box[2] <= 300 and box[3] > box[2], box)
    check('after sending, the send window closes', J(pg, f"{K}.UI.sheet") is None, J(pg, f"{K}.UI.sheet"))
    check('the activity log says the bill was sent as a PDF', J(pg, f"{K}.S.audit.some(a=>a.action==='Bill sent'&&/as PDF to 9876543210/.test(a.detail||''))"))
    # cancelling the share sheet is fine
    J(pg, "window.__shareMode='cancel'"); pg.locator('form[data-submit=whatsapp] button[type=submit]').click(); pg.wait_for_timeout(300)
    J(pg, f"{K}.ACT.billSendPdf({{dataset:{{arg:{K}.UI.sheet.args.id}}}})"); pg.wait_for_timeout(1200)
    check('closing the share sheet: no error, the send window stays to try again', not errs and J(pg, f"{K}.UI.sheet && {K}.UI.sheet.name") == 'billSend', (errs[:1], J(pg, f"{K}.UI.sheet")))
    # no number: just the picture, pick the chat
    J(pg, "window.__shareMode='ok'"); J(pg, f"(()=>{{const o={K}.S.orders.find(x=>x.id==='{oid}');o.customer.phone='';{K}.UI.sheet=null;{K}.UI.orderId=o.id;{K}.go('paid')}})()"); pg.wait_for_timeout(300); J(pg, "document.getElementById('wa-phone').value='';document.querySelector('form[data-submit=whatsapp]').requestSubmit()"); pg.wait_for_timeout(400)
    check('no number: one step, Send bill picture', pg.locator('.bw-step').count() == 1 and pg.locator('[data-act=billSendPng]').count() == 1 and pg.locator('[data-act=billWaOpen]').count() == 0)
    check('no errors (phone)', not errs, errs[:2]); ctx.close()

    # ---------- KIRO iPhone app: the file goes to the app, which opens the iPhone share sheet ----------
    ctx, pg, errs = page(br, {'width': 390, 'height': 844}, IOSAPP + NOSHARE, True)
    make_bill(pg, '9876543210')
    with pg.expect_download() as d:
        J(pg, f"{K}.ACT.billSendPdf({{dataset:{{arg:{K}.UI.sheet.args.id}}}})")
    dl = d.value
    path = dl.path(); data = open(path, 'rb').read()
    check('iPhone app: the PDF is handed to the app (it opens the share sheet)', dl.suggested_filename.endswith('.pdf') and data[:8] == b'%PDF-1.4', dl.suggested_filename)
    pg.wait_for_timeout(300)
    check('iPhone app: says to pick WhatsApp', 'Pick WhatsApp' in pg.inner_text('body'))
    check('no errors (iPhone app)', not errs, errs[:2]); ctx.close()

    # ---------- computer that cannot share files ----------
    ctx, pg, errs = page(br, {'width': 1440, 'height': 900}, NOSHARE, False)
    make_bill(pg, '9876543210')
    with pg.expect_download() as d:
        J(pg, f"{K}.ACT.billSendPdf({{dataset:{{arg:{K}.UI.sheet.args.id}}}})")
    dl = d.value; data = open(dl.path(), 'rb').read()
    pg.wait_for_timeout(300)
    check('computer: the PDF is saved', dl.suggested_filename.endswith('.pdf') and data[:8] == b'%PDF-1.4')
    body = pg.inner_text('body')
    check('computer: plain steps to attach it in WhatsApp', 'Saved as' in body and 'Attach' in body and 'Document' in body and dl.suggested_filename in body, body[-400:])
    check('computer: no "press and hold" (that is for phones)', 'Press and hold' not in body)
    J(pg, "window.open=function(u){window.__opened=u;return {}}")
    pg.locator('[data-act=billPicChat]').click(); pg.wait_for_timeout(200)
    url = J(pg, 'window.__opened') or ''
    check('computer: Open chat goes to the customer\'s WhatsApp chat', 'wa.me/919876543210' in url or 'phone=919876543210' in url, url)
    check('no errors (computer)', not errs, errs[:2]); ctx.close()

    # ---------- phone browser that cannot share files: the picture, press and hold ----------
    ctx, pg, errs = page(br, {'width': 390, 'height': 844}, NOSHARE, True)
    make_bill(pg, None)
    J(pg, f"{K}.ACT.billSendPdf({{dataset:{{arg:{K}.UI.sheet.args.id}}}})"); pg.wait_for_timeout(800)
    check('phone without file sharing: shows the bill picture with press and hold', pg.locator('.bp-img').count() == 1 and 'Press and hold' in pg.inner_text('body'))
    check('no errors (phone browser)', not errs, errs[:2])
    # ---------- a very long bill still makes a PDF (steps down from 4x to stay within phone limits) ----------
    J(pg, f"{K}.UI.sheet=null;0")
    J(pg, f"""(()=>{{const o={K}.S.orders.filter(x=>x.invoiceNo).slice(-1)[0];const l=o.lines[0],sl=o.snapshot&&o.snapshot.lines&&o.snapshot.lines[0];for(let i=0;i<150;i++){{o.lines.push(Object.assign({{}},l,{{id:'L'+i,name:'Long dish name number '+i}}));if(sl)o.snapshot.lines.push(Object.assign({{}},sl,{{id:'L'+i,name:'Long dish name number '+i}}))}}{K}.UI.orderId=o.id;{K}.go('paid')}})()"""); pg.wait_for_timeout(300)
    J(pg, "navigator.canShare=function(){return true};navigator.share=function(d){window.__shared=d;return Promise.resolve()}")
    J(pg, "document.querySelector('form[data-submit=whatsapp]').requestSubmit()"); pg.wait_for_timeout(400)
    J(pg, f"{K}.ACT.billSendPdf({{dataset:{{arg:{K}.UI.sheet.args.id}}}})"); pg.wait_for_timeout(2500)
    f = J(pg, READ)
    check('a 150-line bill still becomes a PDF (no blank or failed file)', f['type'] == 'application/pdf' and f['size'] > 50000, f)
    check('no errors (long bill)', not errs, errs[:2]); ctx.close()
    # ---------- paper print: pure black, readable small lines, bold amounts ----------
    ctx, pg, errs = page(br, {'width': 1440, 'height': 900}, NOSHARE, False)
    oid = make_bill(pg, None)
    J(pg, f"{K}.UI.sheet=null;{K}.UI.orderId='{oid}';{K}.ACT.printBill({{dataset:{{arg:'{oid}'}},getAttribute:function(){{return '{oid}'}}}})"); pg.wait_for_timeout(600)
    pg.emulate_media(media='print'); pg.wait_for_timeout(200)
    st = J(pg, """(()=>{const a=document.getElementById('print-area');if(!a||!a.innerHTML.trim())return null;
      const els=[...a.querySelectorAll('*')].filter(e=>e.childNodes.length&&[...e.childNodes].some(n=>n.nodeType===3&&n.nodeValue.trim()));
      const grey=els.filter(e=>{const c=getComputedStyle(e).color;return c!=='rgb(0, 0, 0)'}).map(e=>e.className+':'+getComputedStyle(e).color);
      const sm=[...a.querySelectorAll('.r-small,.r-words')].map(e=>[parseFloat(getComputedStyle(e).fontSize),getComputedStyle(e).fontStyle]);
      const amt=[...a.querySelectorAll('.r-it:not(.r-ith) > span:last-child')].map(e=>getComputedStyle(e).fontWeight);
      const thin=els.filter(e=>parseFloat(getComputedStyle(e).fontSize)<11).map(e=>e.className);
      return {grey,sm,amt,thin,adj:getComputedStyle(a).printColorAdjust||getComputedStyle(a).webkitPrintColorAdjust}})()""")
    check('paper: there is a bill to print', st is not None and J(pg, "!!document.querySelector('#print-area .r-total')"), J(pg, "document.getElementById('print-area').innerText.slice(0,80)"))
    if st:
        check('paper: every word is pure black (nothing grey)', not st['grey'], st['grey'][:5])
        check('paper: small lines are 11.5 px and upright (no faint italics)', st['sm'] and all(x[0] >= 11.5 and x[1] == 'normal' for x in st['sm']), st['sm'])
        check('paper: item amounts print bold', st['amt'] and all(int(w) >= 700 for w in st['amt']), st['amt'])
        check('paper: no text smaller than 11 px except the add-on notes', all('r-add' in c for c in st['thin']), st['thin'][:5])
        check('paper: colours print exactly', st['adj'] == 'exact', st['adj'])
    check('no errors (print)', not errs, errs[:2]); ctx.close()
    # ---------- KIRO Android app: one button, WhatsApp opens the customer's chat with the picture ----------
    ctx, pg, errs = page(br, {'width': 390, 'height': 844}, "sessionStorage.setItem('kiro-store','android-store');" + SHARE, True)
    oid = make_bill(pg, '9876543210')
    check('Android app: one button, Send bill picture', pg.locator('[data-act=billWaDirect]').count() == 1 and pg.locator('[data-act=billWaOpen]').count() == 0)
    J(pg, "window.__nav=null")
    pg.locator('[data-act=billWaDirect]').click(); pg.wait_for_timeout(800)
    u = J(pg, 'window.__kiroLastIntent') or ''
    import urllib.parse as up
    m = re.match(r'^intent://bill#Intent;scheme=kirowa;package=com\.kirotick\.pos;S\.phone=(\d+);S\.img=([^;]+);end$', u)
    check('Android app: hands the app the number and the picture (kirowa://bill)', bool(m), u[:120])
    if m:
        jpg = base64.b64decode(up.unquote(m.group(2)))
        check('Android app: the number has the country code (what the app accepts: 10-15 digits)', m.group(1) == '919876543210')
        check('Android app: the picture is a JPEG the app accepts (under 1.5 MB)', jpg[:2] == b'\xff\xd8' and len(jpg) < 1500000, len(jpg))
        w = J(pg, "(async()=>{const b=await (await fetch('data:image/jpeg;base64,'+decodeURIComponent(window.__kiroLastIntent.split('S.img=')[1].split(';end')[0]))).blob();return (await createImageBitmap(b)).width})()")
        check('Android app: the picture is sharp (3x)', w >= 1100, w)
    check('Android app: logged as sent', J(pg, f"{K}.S.audit.some(a=>a.action==='Bill sent'&&/WhatsApp, direct/.test(a.detail))"))
    check('Android app: button shows it went to WhatsApp', 'Sent to WhatsApp' in pg.inner_text('.bw'))
    pg.locator('[data-act=billWaTwoStep]').click(); pg.wait_for_timeout(200)
    check('Android app: the 2-step way is one tap away', pg.locator('[data-act=billWaOpen]').count() == 1)
    check('no errors (Android app)', not errs, errs[:2]); ctx.close()
    br.close()
print(f'\n{ok} passed, {bad} failed'); sys.exit(1 if bad else 0)
