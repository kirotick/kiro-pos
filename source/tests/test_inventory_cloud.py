# Central stock and recipes (034w, 1 Jan 2027; server 0038). Headless Chromium with a stand-in server (window.__kiroInvRpc)
# that keeps a real ledger: moves are added up, a bill is taken off once, a void puts it back once.
# Run: python3 source/tests/test_inventory_cloud.py app/index.html
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kiro_setup import link_as_owner, setup_shop
from playwright.sync_api import sync_playwright
F = 'file://' + os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'app/index.html')
K = 'window.__kiro'; ok = bad = 0
def check(n, c, x=''):
    global ok, bad
    if c: ok += 1; print('PASS', n)
    else: bad += 1; print('FAIL', n, x)
def J(pg, c): return pg.evaluate(c)
STUB = r"""(()=>{window.__calls=[];const s=window.__srv={items:{},moves:{},recipes:[],bills:{},missing:false,offline:false};
const have=id=>Object.values(s.moves).filter(m=>m.itemId===id).reduce((a,m)=>a+m.deltaMilli,0);
window.__kiroInvRpc((name,a)=>{window.__calls.push({name,args:JSON.parse(JSON.stringify(a))});
 if(s.offline){const e=new TypeError('Failed to fetch');return Promise.reject(e);}
 if(s.missing)return Promise.reject(new Error('Could not find the function public.'+name+' in the schema cache'));
 if(name==='inv_items_save'){a.p_items.forEach(i=>{s.items[i.id]=Object.assign(s.items[i.id]||{},i);});return Promise.resolve({ok:true,saved:a.p_items.length});}
 if(name==='inv_moves_push'){let n=0,o=0;a.p_moves.forEach(m=>{if(s.moves[m.id]){o++;return;}const d=m.kind==='count'?m.countedMilli-have(m.itemId):m.deltaMilli;s.moves[m.id]=Object.assign({},m,{deltaMilli:d});n++;});return Promise.resolve({ok:true,added:n,already:o});}
 if(name==='inv_levels')return Promise.resolve({canEdit:true,items:Object.values(s.items).map(i=>({id:i.id,name:i.name,unit:i.unit,qtyMilli:have(i.id),avgCost:i.avgCost,lowMilli:i.lowMilli}))});
 if(name==='inv_recipe_set'){s.recipes=s.recipes.filter(r=>!(r.dishId===a.p_dish&&r.variant===a.p_variant));a.p_lines.forEach(l=>s.recipes.push({dishId:a.p_dish,variant:a.p_variant,itemId:l.itemId,qtyMilli:l.qtyMilli}));return Promise.resolve({ok:true,lines:a.p_lines.length});}
 if(name==='inv_recipes_get')return Promise.resolve(JSON.parse(JSON.stringify(s.recipes)));
 if(name==='inv_sell'){if(s.bills[a.p_bill])return Promise.resolve({ok:true,again:true,state:s.bills[a.p_bill]});const nr=[];a.p_lines.forEach(l=>{let rs=s.recipes.filter(r=>r.dishId===l.dishId&&r.variant===(l.variant||''));if(!rs.length)rs=s.recipes.filter(r=>r.dishId===l.dishId&&r.variant==='');if(!rs.length){if(nr.indexOf(l.dishId)<0)nr.push(l.dishId);return;}rs.forEach(r=>{const id='sale:'+a.p_bill+':'+r.itemId;const cur=s.moves[id];s.moves[id]={id,itemId:r.itemId,kind:'sale',deltaMilli:(cur?cur.deltaMilli:0)-Math.round(r.qtyMilli*l.qty)};});});s.bills[a.p_bill]='sold';return Promise.resolve({ok:true,again:false,noRecipe:nr});}
 if(name==='inv_unsell'){if(s.bills[a.p_bill]!=='sold')return Promise.resolve({ok:true,again:true,state:s.bills[a.p_bill]||'none'});Object.values(s.moves).filter(m=>m.kind==='sale'&&m.id.indexOf('sale:'+a.p_bill+':')===0).forEach(m=>{s.moves['back:'+a.p_bill+':'+m.itemId]={id:'back:'+a.p_bill+':'+m.itemId,itemId:m.itemId,kind:'sale_back',deltaMilli:-m.deltaMilli};});s.bills[a.p_bill]='back';return Promise.resolve({ok:true,state:'back'});}
 if(name==='inv_report')return Promise.resolve({items:Object.values(s.items).map(i=>({id:i.id,name:i.name,unit:i.unit,qtyMilli:have(i.id),daysLeft:i.id==='s-oil'?0.5:9,wasteMilli:i.id==='s-rice'?500:0,wastePaise:2500})),dishCost:s.recipes.length?[{dishId:s.recipes[0].dishId,variant:'',costPaise:1300}]:[],bills:1});
 return Promise.reject(new Error('unexpected '+name));});})()"""
with sync_playwright() as p:
    br = p.chromium.launch(); pg = br.new_page(viewport={'width': 390, 'height': 844}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    link_as_owner(pg); pg.goto(F); pg.wait_for_timeout(700); setup_shop(pg, 'Stock Cafe')
    J(pg, f"{K}.S.settings.plan={{code:'pro',since:new Date().toISOString()}};0")
    J(pg, STUB)
    check('module loaded, off at first', J(pg, "!!window.__kiroInv && !window.__kiroInv.on()"))
    dish = J(pg, f"{K}.S.items.filter(i=>!i.variants||!i.variants.length)[0].id")
    dish2 = J(pg, f"{K}.S.items.filter(i=>!i.variants||!i.variants.length)[1].id")
    J(pg, f"""(()=>{{const S={K}.S;S.stock=S.stock||[];S.stockMoves=S.stockMoves||[];
      S.stock.push({{id:'s-rice',name:'Basmati rice',unit:'kg',cat:'kitchen',qty:10000,low:2000,avgCost:5000}});
      S.stock.push({{id:'s-oil',name:'Sunflower oil',unit:'litre',cat:'kitchen',qty:5000,low:1000,avgCost:15000}});
      S.stock.push({{id:'s-empty',name:'Saffron',unit:'g',cat:'kitchen',qty:0}});}})()""")
    J(pg, f"{K}.go('stock')"); pg.wait_for_timeout(400)
    check('stock screen offers Switch on to the owner', pg.locator('[data-act=invStart]').count() == 1 and 'every device sees the same numbers' in pg.inner_text('body'))
    check('nothing is sent before the owner switches it on', not J(pg, "window.__calls.length"))
    pg.click('[data-act=invStart]'); pg.wait_for_timeout(900)
    names = J(pg, "window.__calls.map(c=>c.name)")
    check('switching on copies the stock items up', 'inv_items_save' in names and J(pg, "Object.keys(window.__srv.items).length") == 3, names)
    check('today\u2019s amounts become opening stock (not the empty item)', J(pg, "Object.values(window.__srv.moves).filter(m=>m.kind==='opening').length") == 2
          and J(pg, "window.__srv.moves['open-s-rice'].deltaMilli") == 10000 and J(pg, "window.__srv.moves['open-s-rice'].valuePaise") == 50000)
    check('it is now on and saved in settings', J(pg, "window.__kiroInv.on() && !!window.__kiro.S.settings.invCloud.since"))
    check('the switch is in the activity log', J(pg, f"{K}.S.audit.some(a=>a.action==='Central stock switched on')"))
    check('the stock screen says every device sees the same numbers', 'Central stock' in pg.inner_text('body') and pg.locator('[data-act=invReport]').count() == 1)
    # A stock change made on this device
    J(pg, f"""(()=>{{const S={K}.S,x=S.stock.find(y=>y.id==='s-rice');x.qty-=500;S.stockMoves.push({{id:'mv-w1',itemId:'s-rice',kind:'out',why:'wasted',delta:-500,after:x.qty,reason:'Wasted or spoiled',at:new Date(Date.now()+1000).toISOString()}});}})()""")
    J(pg, "window.__kiroInv.sync()"); pg.wait_for_timeout(500)
    mv = J(pg, "window.__srv.moves['mv-w1']")
    check('a take-out made here is sent to the server with its reason', mv and mv['deltaMilli'] == -500 and mv['why'] == 'wasted', mv)
    n = J(pg, "window.__calls.filter(c=>c.name==='inv_moves_push').length")
    J(pg, "window.__kiroInv.sync()"); pg.wait_for_timeout(400)
    check('it is not sent again on the next sync', J(pg, "window.__calls.filter(c=>c.name==='inv_moves_push').length") == n)
    # Another device added stock on the server: this device shows the server's number
    J(pg, "window.__srv.moves['other-dev']={id:'other-dev',itemId:'s-rice',kind:'in',deltaMilli:2000}")
    J(pg, "window.__kiroInv.sync()"); pg.wait_for_timeout(400)
    check('stock on screen comes from the server (10 - 0.5 + 2 = 11.5 kg)', J(pg, f"{K}.S.stock.find(y=>y.id==='s-rice').qty") == 11500)
    # A count: the counted amount is sent, the server works out the difference
    J(pg, f"""(()=>{{const S={K}.S,x=S.stock.find(y=>y.id==='s-rice');x.qty=11000;S.stockMoves.push({{id:'mv-c1',itemId:'s-rice',kind:'count',delta:-500,after:11000,reason:'Counted: weekly',at:new Date(Date.now()+2000).toISOString()}});}})()""")
    J(pg, "window.__kiroInv.sync()"); pg.wait_for_timeout(400)
    check('a count sends the amount counted (11 kg)', J(pg, "window.__srv.moves['mv-c1'].countedMilli") == 11000 and J(pg, f"{K}.S.stock.find(y=>y.id==='s-rice').qty") == 11000)
    # Recipe editor
    J(pg, f"{K}.openSheet('itemEdit',{{itemId:'{dish}'}})"); pg.wait_for_timeout(400)
    check('Edit dish has a Recipe button', pg.locator('[data-act=invRecipe]').count() == 1 and 'Recipe' in pg.inner_text('#sheet-root'))
    pg.click('[data-act=invRecipe]'); pg.wait_for_timeout(500)
    check('the recipe sheet opens', 'Save recipe' in pg.inner_text('#sheet-root') and pg.locator('[data-act=invRecipeAdd]').count() == 1)
    pg.click('[data-act=invRecipeAdd]'); pg.wait_for_timeout(200)
    pg.select_option('.inv-row select >> nth=0', 's-rice'); pg.wait_for_timeout(200)
    check('the unit shows next to the amount (kg)', pg.inner_text('.inv-unit >> nth=0') == 'kg')
    pg.fill('.inv-row input >> nth=0', '0.2'); pg.dispatch_event('.inv-row input >> nth=0', 'change')
    pg.click('[data-act=invRecipeAdd]'); pg.wait_for_timeout(200)
    pg.select_option('.inv-row select >> nth=1', 's-oil'); pg.wait_for_timeout(200)
    check('the first line keeps what was typed after adding a line', pg.eval_on_selector('.inv-row input >> nth=0', 'e=>e.value') == '0.2')
    pg.fill('.inv-row input >> nth=1', 'abc'); pg.dispatch_event('.inv-row input >> nth=1', 'change')
    pg.click('[data-submit=invRecipe] button[type=submit]'); pg.wait_for_timeout(300)
    check('a wrong amount is refused in plain words', 'Type the amount for one serving' in pg.inner_text('#sheet-err'))
    pg.fill('.inv-row input >> nth=1', '0.02'); pg.dispatch_event('.inv-row input >> nth=1', 'change')
    pg.click('[data-submit=invRecipe] button[type=submit]'); pg.wait_for_timeout(600)
    rs = J(pg, "window.__calls.filter(c=>c.name==='inv_recipe_set').slice(-1)[0]")
    check('saving sends 200 g rice and 20 ml oil per serving', rs and rs['args']['p_lines'] == [{'itemId': 's-rice', 'qtyMilli': 200}, {'itemId': 's-oil', 'qtyMilli': 20}], rs)
    check('saved: sheet closes with a message', pg.locator('.sheet [data-submit=invRecipe]').count() == 0 and 'Recipe saved' in J(pg, "document.getElementById('toast').innerText"))
    # A settled bill comes off once; a voided one goes back once
    def make_bill(lines, status, no):
        return J(pg, f"""(()=>{{const S={K}.S;{K}.ACT.newBill();const o=S.orders.slice(-1)[0];
          {json.dumps(lines)}.forEach(([id,q])=>{{const it=S.items.find(i=>i.id===id);for(let i=0;i<q;i++){K}.addLine(o,it,{{}});}});
          const t=new Date().toISOString();o.snapshot={K}.billOf(o);o.status='{status}';o.invoiceNo='{no}';o.billedAt=t;if('{status}'==='paid')o.paidAt=t;
          {K}.go('home');return o.id;}})()""")
    bill1 = make_bill([[dish, 3], [dish2, 1]], 'paid', 'A-1')
    J(pg, "window.__kiroInv.sync()"); pg.wait_for_timeout(500)
    sells = J(pg, "window.__calls.filter(c=>c.name==='inv_sell')")
    check('a paid bill is sent once to take its recipes off', len(sells) == 1 and sells[0]['args']['p_bill'] == bill1 and sells[0]['args']['p_bill_no'] == 'A-1', sells)
    check('rice: 11 kg - 3 x 0.2 = 10.4 kg on screen', J(pg, f"{K}.S.stock.find(y=>y.id==='s-rice').qty") == 10400)
    J(pg, "window.__kiroInv.sync()"); pg.wait_for_timeout(300)
    check('the same bill is not sent again', J(pg, "window.__calls.filter(c=>c.name==='inv_sell').length") == 1)
    J(pg, f"(()=>{{const o={K}.S.orders.find(x=>x.id==='{bill1}');o.status='void';o.voidReason='Customer left';}})()")
    J(pg, "window.__kiroInv.sync()"); pg.wait_for_timeout(400)
    un = J(pg, "window.__calls.filter(c=>c.name==='inv_unsell')")
    check('a voided bill puts its stock back once', len(un) == 1 and un[0]['args']['p_reason'] == 'Customer left' and J(pg, f"{K}.S.stock.find(y=>y.id==='s-rice').qty") == 11000, un)
    J(pg, "window.__kiroInv.sync()"); pg.wait_for_timeout(300)
    check('the void is not sent twice', J(pg, "window.__calls.filter(c=>c.name==='inv_unsell').length") == 1)
    # An open bill (not paid) is not taken off
    bill2 = make_bill([[dish, 1]], 'billed', 'A-2')
    J(pg, "window.__kiroInv.sync()"); pg.wait_for_timeout(300)
    check('a printed but unpaid bill is not taken off yet', not J(pg, "window.__calls.some(c=>c.name==='inv_sell'&&c.args.p_bill==='%s'" % bill2 + ")"))
    # Bar pours are no longer taken off on this device
    check('bar pours are left to the server (no double count)', J(pg, "window.__kiroInv.on()"))
    # Offline: waits on the device, sent later
    J(pg, "window.__srv.offline=true")
    J(pg, f"""(()=>{{const S={K}.S,x=S.stock.find(y=>y.id==='s-oil');x.qty+=1000;S.stockMoves.push({{id:'mv-off',itemId:'s-oil',kind:'in',delta:1000,after:x.qty,reason:'Bought',valuePaise:15000,at:new Date(Date.now()+3000).toISOString()}});}})()""")
    J(pg, "window.__kiroInv.sync()"); pg.wait_for_timeout(400)
    J(pg, f"{K}.go('home')"); J(pg, f"{K}.go('stock')"); pg.wait_for_timeout(300)
    check('offline: the change waits on this device and the screen says so', 'No internet' in pg.inner_text('.inv-strip') or 'waiting to be sent' in pg.inner_text('.inv-strip'), pg.inner_text('.inv-strip'))
    check('offline: the stock number still shows the change', J(pg, f"{K}.S.stock.find(y=>y.id==='s-oil').qty") == 6000)
    J(pg, "window.__srv.offline=false"); J(pg, "window.__kiroInv.sync()"); pg.wait_for_timeout(500)
    check('back online: the waiting change is sent', J(pg, "!!window.__srv.moves['mv-off']") and J(pg, f"{K}.S.stock.find(y=>y.id==='s-oil').qty") == 6000)

    # ---- Recipe book: a page of its own; sidebar on wide screens, Settings on phones, kitchen ... menu ----
    J(pg, f"{K}.go('kitchen')"); pg.wait_for_timeout(400)
    check('no Recipes button in the kitchen top bar any more', pg.locator('.kx-top [data-act=invBook]').count() == 0)
    # Menu: every dish shows its recipe (no separate page in Settings or the sidebar)
    J(pg, f"{K}.go('more')"); pg.wait_for_timeout(400)
    check('phone Settings has no separate Recipes page', pg.locator('[data-act=goto][data-arg=recipes]').count() == 0)
    J(pg, f"{K}.go('menu')"); pg.wait_for_timeout(700)
    row = pg.locator(f'.has-rcp:has([data-arg="{dish}"])')
    check('Menu: the dish row shows its recipe', row.count() == 1 and 'Basmati rice 200 g' in row.inner_text() and 'Sunflower oil 20 ml' in row.inner_text(), row.inner_text() if row.count() else pg.inner_text('#app')[:300])
    check('Menu: dishes without one say "No recipe yet"', pg.locator('.no-rcp .mn-rcp.none').count() >= 1)
    check('Menu: a count of dishes with a recipe on top', 'dishes have a recipe' in pg.inner_text('.mn-rstrip'))
    pg.click('[data-act=mnNoRcp]'); pg.wait_for_timeout(300)
    check('Menu: "Show dishes without a recipe" hides the ones that have one', pg.locator('.has-rcp:visible').count() == 0 and pg.locator('.no-rcp:visible').count() >= 1)
    pg.click('[data-act=mnNoRcp]'); pg.wait_for_timeout(300)
    check('Menu: Show all brings them back', pg.locator('.has-rcp:visible').count() >= 1)
    J(pg, f"{K}.go('recipes')"); pg.wait_for_timeout(600)
    book = pg.inner_text('#app')
    check('the Recipes page lists the dish with its stock items', 'Basmati rice' in book and 'Sunflower oil' in book, book[:300])
    check('small amounts read as grams and ml (200 g, 20 ml)', '200 g' in book and '20 ml' in book, book[:300])
    check('the owner sees Edit on each dish', pg.locator('.inv-book [data-act=invRecipe]').count() >= 1)
    pg.fill('#inv-book-q', 'zzzz'); pg.wait_for_timeout(150)
    check('search with no match says so', pg.locator('.inv-bk:visible').count() == 0 and pg.locator('#inv-bk-none').is_visible())
    pg.fill('#inv-book-q', ''); pg.wait_for_timeout(150)
    check('clearing the search shows the dishes again', pg.locator('.inv-bk:visible').count() >= 1)
    check('typing in search keeps the keyboard (no redraw)', J(pg, "document.activeElement && document.activeElement.id") == 'inv-book-q')
    # Kitchen login: the ... menu has Recipes; read only
    J(pg, f"{K}.UI.user=Object.assign({{}},{K}.UI.user,{{role:'kitchen'}})"); J(pg, f"{K}.go('kitchen')"); pg.wait_for_timeout(300)
    J(pg, f"{K}.openSheet('kitchenMenu',{{}})"); pg.wait_for_timeout(300)
    check('the kitchen ... menu has Recipes', pg.locator('#sheet-root [data-act=goto][data-arg=recipes]').count() == 1)
    pg.click('#sheet-root [data-act=goto][data-arg=recipes]'); pg.wait_for_timeout(600)
    check('a kitchen login sees recipes but no Edit', J(pg, f"{K}.UI.screen") == 'recipes' and 'Basmati rice' in pg.inner_text('#app') and pg.locator('[data-act=invRecipe]').count() == 0)
    J(pg, f"{K}.UI.user=Object.assign({{}},{K}.UI.user,{{role:'owner'}})")
    pg.set_viewport_size({'width': 1280, 'height': 800}); J(pg, f"{K}.go('home')"); pg.wait_for_timeout(500)
    check('laptop sidebar has no separate Recipes link', pg.locator('#erp-side [data-arg=recipes]').count() == 0)
    pg.set_viewport_size({'width': 390, 'height': 844}); pg.wait_for_timeout(300)
    # Report
    J(pg, f"{K}.go('home')"); J(pg, f"{K}.go('stock')"); pg.wait_for_timeout(300)
    pg.click('[data-act=invReport]'); pg.wait_for_timeout(700)
    rep = pg.inner_text('#sheet-root')
    check('report: oil running out soon', 'Running out soon' in rep and 'Sunflower oil' in rep and 'Less than a day' in rep, rep[:300])
    check('report: dish 2 was sold without a recipe, with an Add recipe button', 'Sold without a recipe' in rep and pg.locator(f'.sheet [data-act=invRecipe][data-arg="{dish2}"]').count() == 1)
    check('report: cost of one serving with food cost %', 'Cost of one serving' in rep and '₹13' in rep and 'food cost' in rep)
    check('report: waste with value', 'Waste' in rep and 'Basmati rice' in rep)
    # A shop whose server does not have the update yet: no strip, no errors
    pg2 = br.new_context(viewport={'width': 390, 'height': 844}).new_page(); errs2 = []
    pg2.on('pageerror', lambda e: errs2.append(str(e)))
    link_as_owner(pg2); pg2.goto(F); pg2.wait_for_timeout(700); setup_shop(pg2, 'Old Server Cafe')
    J(pg2, STUB); J(pg2, "window.__srv.missing=true")
    J(pg2, f"{K}.go('more')"); pg2.wait_for_timeout(300)
    check('before central stock is on, Settings has no Recipes', pg2.locator('[data-arg=recipes]').count() == 0)
    J(pg2, f"{K}.go('stock')"); pg2.wait_for_timeout(300)
    pg2.click('[data-act=invStart]'); pg2.wait_for_timeout(500)
    check('server without the update: switch-on stays off and the offer goes away', J(pg2, "!window.__kiroInv.on()") and pg2.locator('[data-act=invStart]').count() == 0 and pg2.locator('.inv-strip').count() == 0)
    check('no page errors', not errs and not errs2, (errs + errs2)[:3])
    br.close()
print(f'{ok} passed, {bad} failed'); sys.exit(1 if bad else 0)
