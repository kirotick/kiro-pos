import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kiro_setup import link_as_owner, setup_shop
from playwright.sync_api import sync_playwright
F = 'file://' + os.path.abspath(sys.argv[1]); K='window.__kiro'
src=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'test_table_calls.py')).read()
STUB=src[src.index('STUB = r"""')+10:src.index('"""',src.index('STUB = r"""')+10)] if 'STUB = r"""' in src else src[src.index('STUB = """')+10:src.index('"""',src.index('STUB = """')+10)]
with sync_playwright() as p:
    br=p.chromium.launch(); pg=br.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True).new_page()
    link_as_owner(pg); pg.goto(F); pg.wait_for_timeout(800); setup_shop(pg,'Exp Cafe')
    mode = sys.argv[2] if len(sys.argv)>2 else 'plain'
    if mode=='qr':
        pg.evaluate(f"{K}.S.settings.plan={{code:'pro',since:new Date().toISOString()}};{K}.S.settings.tableQr=Object.assign({{}},{K}.S.settings.tableQr||{{}},{{on:true,version:3,mode:'staff'}});0")
        pg.evaluate(STUB)
    pg.evaluate(f"{K}.go('expenses')"); pg.wait_for_timeout(300)
    pg.evaluate(f"{K}.ACT.expenseAdd()"); pg.wait_for_timeout(500)
    pg.fill('#exp-amt','2000'); pg.select_option('#exp-cat', index=1); pg.evaluate("document.activeElement&&document.activeElement.blur()")
    pg.evaluate("window.__f=document.querySelector('form.exp-modern');window.__stack=[];const o=Element.prototype.remove;")
    pg.evaluate("""(()=>{const sh=document.querySelector('.sheet')||document.body;new MutationObserver(m=>{if(!document.contains(window.__f)&&!window.__gone){window.__gone=new Error('replaced').stack;}}).observe(document.body,{childList:true,subtree:true});})()""")
    for i in range(12):
        pg.wait_for_timeout(1000)
        v=pg.evaluate("[(document.getElementById('exp-amt')||{}).value,(document.getElementById('exp-cat')||{}).value,document.contains(window.__f)]")
        print(i, v)
        if not v[2]: break
    br.close()
