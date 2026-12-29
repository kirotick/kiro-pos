# Attendance machines and punch files (owner decisions 29 Dec 2026).
# Run: python3 tests/test_biometric.py /abs/path/app/index.html
# The server rules (owner 3 devices, staff 1, owner every 30 days) have their own database tests: kiro-database 0029.
import sys, json
from playwright.sync_api import sync_playwright
import os as _o; sys.path.insert(0, _o.path.dirname(_o.path.abspath(__file__))); from kiro_setup import link_as_owner, setup_shop
F = 'file://' + sys.argv[1]; K = 'window.__kiro'; ok = bad = 0
def check(n, c, x=''):
    global ok, bad
    if c: ok += 1; print('PASS', n)
    else: bad += 1; print('FAIL', n, x)
def J(pg, c): return pg.evaluate(c)
CO = 'aaaaaaaa-0000-0000-0000-000000000001'
FAKE = r"""
window.__calls = []; window.__rows = window.__rows || []; window.__shop = window.__shop || null;
(function () {
  var c = function (n, a) { window.__calls.push([n, a === undefined ? null : JSON.parse(JSON.stringify(a))]); };
  var ok = function (d) { return Promise.resolve({ data: d, error: null }); };
  var client = {
    auth: {
      signInWithPassword: function (a) { c('signIn', a.email); return Promise.resolve(a.password === 'Right-pass9' || a.password === 'DEMO-PASS-WORD' || a.password === 'New-pass-2027' ? { data: { session: {} }, error: null } : { data: {}, error: { message: 'Invalid login credentials' } }); },
      verifyOtp: function (a) { c('verify', a); return Promise.resolve(a.token_hash === 'tok-1' || a.token === '48291357' ? { data: { session: {} }, error: null } : { data: {}, error: { message: 'Token has expired or is invalid' } }); },
      resetPasswordForEmail: function (e) { c('reset', e); return ok({}); },
      updateUser: function (a) { c('updateUser', a.password.length); return ok({}); },
      signOut: function () { c('signOut'); return ok({}); },
      getSession: function () { return ok({ session: { user: {} } }); },
      onAuthStateChange: function () { return { data: { subscription: { unsubscribe: function () {} } } }; },
      signInAnonymously: function () { return ok({}); }
    },
    rpc: function (n, a) {
      c(n, a);
      if (n === 'my_shop') return ok(window.__shop);
      if (n === 'session_claim') { var m = window.__ds || 'ok';
        if (m === 'old') return Promise.resolve({ data: null, error: { code: 'PGRST202', message: 'Could not find the function public.session_claim' } });
        if (m === 'pick' && !a.p_replace) return ok({ ok: false, reason: 'pick', limit: 3, devices: [
          { session_id: '11111111-1111-1111-1111-111111111111', device_name: 'Counter iPad', last_seen_at: new Date().toISOString() },
          { session_id: '22222222-2222-2222-2222-222222222222', device_name: 'Home laptop', last_seen_at: new Date(Date.now() - 3 * 86400000).toISOString() },
          { session_id: '33333333-3333-3333-3333-333333333333', device_name: 'Old phone', last_seen_at: new Date(Date.now() - 20 * 86400000).toISOString() }] });
        return ok({ ok: true, role: 'x', limited: true, renew_at: window.__renew || null, ended: m === 'ended' ? ['44444444-4444-4444-4444-444444444444'] : [] }); }
      if (n === 'session_state') return ok(window.__state || { ok: true, claimed: true });
      if (n === 'session_sign_out') return ok({ ok: true });
      if (n === 'bio_device_list') return ok(window.__bioList || []);
      if (n === 'bio_device_add') { if (a.p_serial === 'TAKEN1') return Promise.resolve({ data: null, error: { message: 'serial_taken: this machine is already added to a KIRO shop' } });
        var m = { id: 'm' + ((window.__bioList || []).length + 1), brand: a.p_brand, serial_no: a.p_serial, name: a.p_name, punches: 0, last_seen_at: null };
        (window.__bioList = window.__bioList || []).push(m); return ok({ ok: true, id: m.id, serial_no: a.p_serial, key: a.p_brand === 'zk' ? null : 'f'.repeat(36) }); }
      if (n === 'bio_device_remove') { window.__bioList = (window.__bioList || []).filter(function (x) { return x.id !== a.p_id; }); return ok({ ok: true }); }
      if (n === 'bio_punches_since') return ok((window.__punches || []).filter(function (p) { return p.id > (a.p_after || 0); }));
      if (n === 'my_login_status') return ok({ kind: 'demo', ended: false, expires_at: '2027-01-10T00:00:00Z' });
      if (n === 'pos_pull') return ok({ rows: window.__rows, next: '2026-12-27T00:00:01Z', more: false });
      if (n === 'pos_push') return ok({ applied: (a.p_changes || []).map(function (x) { return { kind: x.kind, id: x.id, version: 1 }; }), conflicts: [], refused: [] });
      if (n === 'staff_logins') return ok(window.__logins || []);
      if (n === 'staff_make_login') { window.__logins = [{ app_id: a.p_app_id, username: 'meena1', role: a.p_role, active: true, locked_until: null }]; return ok({ staff_id: 's1', username: 'meena1', passcode: '384920' }); }
      if (n === 'staff_login_action') { if (a.p_action === 'end') window.__logins = []; else window.__logins = (window.__logins || []).map(function (x) { x.locked_until = null; return x; }); return ok({ ok: true }); }
      return ok(null);
    },
    from: function () { var q = { select: function () { return q; }, eq: function () { return q; }, single: function () { return ok({ name: 'Srujan Cafe', country_code: 'IN', outlet_type: 'restaurant', shop_no: 'KR-IN-00001' }); } }; return q; }
  };
  window.supabase = { createClient: function () { return client; } };
  window.__kiroStaffFn = function (b) {
    c('staffFn', b);
    if (b.username === 'meena1' && b.passcode === '384920') return Promise.resolve({ status: 200, json: { ok: true, token_hash: 'tok-1', company_id: '""" + CO + r"""', shop_no: 'KR-IN-00001', role: 'cashier', name: 'Meena Rao', app_id: 'st-meena', shop_active: true } });
    if (b.username === 'lock1') return Promise.resolve({ status: 423, json: { error: 'Too many wrong passcodes. This login is locked for 15 minutes, or ask the owner to unlock it.' } });
    return Promise.resolve({ status: 401, json: { error: 'The username or passcode is wrong.' } });
  };
})();
"""
PHONE = None
def fresh(br, vp, rows=None, shop=None):
    ctx = br.new_context(**PHONE) if vp is None else br.new_context(viewport=vp); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script('window.__rows=' + json.dumps(rows or []) + ';window.__shop=' + json.dumps(shop) + ';' + FAKE)
    pg.goto(F); pg.wait_for_timeout(900)
    return ctx, pg, errs
def sign_in(pg, who, pw):
    pg.fill('#si-who', who); pg.fill('#si-pass', pw); pg.locator('form[data-submit=siLogin] button[type=submit]').click(); pg.wait_for_timeout(900)
def err(pg): return pg.inner_text('#si-err') if pg.locator('#si-err').count() else ''
def calls(pg, n): return [x for x in J(pg, 'window.__calls') if x[0] == n]


def shop_rows(br):
    octx = br.new_context(viewport={'width': 1440, 'height': 900}); opg = octx.new_page()
    link_as_owner(opg); opg.goto(F); opg.wait_for_timeout(700); setup_shop(opg, 'Srujan Cafe')
    R = J(opg, f"""(()=>{{const S={K}.S, R=[];
      const st=JSON.parse(JSON.stringify(S.settings)); delete st.device; delete st.pin; delete st.theme; delete st.print;
      R.push({{kind:'settings',id:'_',data:{{v:st}},version:1,deleted:false}});
      ['items','categories','tables','areas','taxRates'].forEach(k=>(S[k]||[]).forEach(e=>R.push({{kind:k,id:e.id,data:e,version:1,deleted:false}})));
      R.push({{kind:'counters',id:'_',data:S.counters,version:1,deleted:false}});
      return R;}})()""")
    octx.close(); return R
OWNER = {'company': {'id': CO, 'name': 'Srujan Cafe', 'shop_no': 'KR-IN-00001'}, 'role': 'owner'}
import os, tempfile
def att(pg, sid): return J(pg, f"({K}.S.attendance||[]).filter(a=>a.staffId==='{sid}').map(a=>({{id:a.id,in:a.in,out:a.out,via:a.via}}))")
def marks(pg, sid, day): return J(pg, f"({K}.S.attMarks||[]).filter(m=>m.staffId==='{sid}'&&m.day==='{day}').map(m=>m.s+':'+m.st+':'+m.by).sort()")

with sync_playwright() as p:
    br = p.chromium.launch(); shop = shop_rows(br); PHONE = p.devices['iPhone 13']
    for vp, tag in [(None, 'phone'), ({'width': 1440, 'height': 900}, 'computer')]:
        t = f'[{tag}]'
        ctx, pg, errs = fresh(br, vp, shop, OWNER)
        sign_in(pg, 'owner@cafe.in', 'Right-pass9'); pg.wait_for_timeout(1200)
        if J(pg, f"{K}.UI.sheet&&{K}.UI.sheet.name") == 'quickPin':
            pg.fill('#qp-pin', '2468'); J(pg, "document.querySelector('form[data-submit=quickPin]').requestSubmit()"); pg.wait_for_timeout(700)
        check(t + ' owner is in', J(pg, f"{K}.UI.user&&{K}.UI.user.role") == 'owner')
        # people
        J(pg, f"""(()=>{{const S={K}.S; S.staff.push({{id:'st-a',name:'Anil',role:'cashier',joinedOn:'2026-12-01'}},{{id:'st-b',name:'Bina',role:'kitchen',joinedOn:'2026-12-01'}});}})()""")
        J(pg, f"{K}.go('attendance')"); pg.wait_for_timeout(500)
        check(t + ' Attendance page has "Attendance machines"', pg.locator('[data-arg=bio]').count() == 1, pg.inner_text('body')[:200])
        pg.locator('[data-arg=bio]').first.click(); pg.wait_for_timeout(800)
        check(t + ' machines page opens', J(pg, f"{K}.UI.screen") == 'bio' and 'Attendance machines' in pg.inner_text('body'))
        check(t + ' no machines yet', 'No machines yet' in pg.inner_text('body'))
        # add a ZK machine
        pg.locator('[data-act=bioAddOpen]').click(); pg.wait_for_timeout(400)
        pg.locator('.sheet button[type=submit]').click(); pg.wait_for_timeout(300)
        check(t + ' MUST REFUSE: no name', 'name' in pg.inner_text('#sheet-err'))
        pg.fill('#bio-name', 'Front door'); pg.fill('#bio-sn', 'cqz 7 2345'); pg.locator('.sheet button[type=submit]').click(); pg.wait_for_timeout(900)
        add = calls(pg, 'bio_device_add')
        check(t + ' ZK machine added (serial cleaned to CQZ72345, shop time zone sent)', add and add[-1][1]['p_serial'] == 'CQZ72345' and add[-1][1]['p_brand'] == 'zk' and isinstance(add[-1][1]['p_tz'], int), add)
        txt = pg.inner_text('.sheet')
        check(t + ' setup steps say exactly what to type on the machine', 'Cloud Server Setting' in txt and 'www.kirobill.com' in txt and '443' in txt and 'Secret key' not in txt, txt[:300])
        pg.screenshot(path=f'/tmp/shots/bio-zk-{tag}.png')
        pg.locator('[data-act=bioDone]').click(); pg.wait_for_timeout(700)
        check(t + ' the machine is listed, "Not connected yet"', 'Front door' in pg.inner_text('body') and 'Not connected yet' in pg.inner_text('body'))
        # Hikvision with key
        pg.locator('[data-act=bioAddOpen]').click(); pg.wait_for_timeout(400)
        pg.locator('input[name=bio-brand][value=hik]').check(); pg.wait_for_timeout(300)
        pg.fill('#bio-name', 'Kitchen face'); pg.fill('#bio-sn', 'DS-K1T341'); pg.locator('.sheet button[type=submit]').click(); pg.wait_for_timeout(900)
        txt = pg.inner_text('.sheet')
        check(t + ' Hikvision: the secret key is shown once, with the exact URL', 'f' * 36 in txt and '/bio/hik/DS-K1T341/' + 'f' * 36 in txt and 'HTTP Listening' in txt, txt[:400])
        pg.locator('[data-act=bioDone]').click(); pg.wait_for_timeout(600)
        pg.locator('[data-act=bioAddOpen]').click(); pg.wait_for_timeout(400)
        pg.fill('#bio-name', 'Old'); pg.fill('#bio-sn', 'TAKEN1'); pg.locator('.sheet button[type=submit]').click(); pg.wait_for_timeout(800)
        check(t + ' MUST REFUSE: a machine already in another shop, in plain words', 'already added to a KIRO shop' in pg.inner_text('#sheet-err'), pg.inner_text('#sheet-err'))
        J(pg, f"{K}.ACT.closeSheet()"); pg.wait_for_timeout(500)
        # machine numbers
        pg.fill('[data-arg=st-a].bio-no', '012'); pg.locator('[data-arg=st-a].bio-no').dispatch_event('change'); pg.wait_for_timeout(300)
        check(t + ' machine number saved (leading zero dropped, like the machine)', J(pg, f"{K}.S.staff.find(x=>x.id==='st-a').bioId") == '12')
        pg.fill('[data-arg=st-b].bio-no', '12'); pg.locator('[data-arg=st-b].bio-no').dispatch_event('change'); pg.wait_for_timeout(300)
        check(t + ' MUST REFUSE: one number for two people', 'already belongs to Anil' in pg.inner_text('body') and not J(pg, f"{K}.S.staff.find(x=>x.id==='st-b').bioId"))
        pg.fill('[data-arg=st-b].bio-no', '7'); pg.locator('[data-arg=st-b].bio-no').dispatch_event('change'); pg.wait_for_timeout(300)
        # punches from the server
        J(pg, """window.__punches=[{id:1,person:'12',at:'2026-12-29T09:02:11+05:30',machine:'Front door'},{id:2,person:'12',at:'2026-12-29T18:31:00+05:30',machine:'Front door'},{id:3,person:'7',at:'2026-12-29T09:05:00+05:30',machine:'Kitchen face'},{id:4,person:'99',at:'2026-12-29T09:06:00+05:30',machine:'Front door'}]""")
        pg.locator('[data-act=bioSync]').click(); pg.wait_for_timeout(1000)
        a = att(pg, 'st-a')
        check(t + ' Anil: one record, in 09:02 and out 18:31', len(a) == 1 and a[0]['via'] == 'bio' and J(pg, f"new Date('{a[0]['in']}').getTime()") == J(pg, "Date.parse('2026-12-29T09:02:11+05:30')") and a[0]['out'] and J(pg, f"Date.parse('{a[0]['out']}')") == J(pg, "Date.parse('2026-12-29T18:31:00+05:30')"), a)
        day = J(pg, f"({K}.S.attendance||[]).find(a=>a.staffId==='st-a').id.slice(-10)")
        mk = marks(pg, 'st-a', day)
        check(t + ' Anil marked present for the whole day by "Machine"', len(mk) >= 2 and all(x.endswith(':p:Machine') for x in mk), mk)
        b = att(pg, 'st-b')
        check(t + ' Bina (face): in at 09:05, no out yet', len(b) == 1 and b[0]['out'] is None, b)
        check(t + ' Bina: only the morning is marked', marks(pg, 'st-b', day) == ['am:p:Machine'], marks(pg, 'st-b', day))
        check(t + ' a punch for an unlinked number is reported', 'machine number 99' in pg.inner_text('body').lower(), pg.inner_text('body')[-400:])
        check(t + ' this device remembers the last punch it read', J(pg, f"{K}.S.settings.device.bioAfter") == 4)
        J(pg, """window.__punches.push({id:5,person:'7',at:'2026-12-29T17:45:00+05:30',machine:'Kitchen face'})""")
        pg.locator('[data-act=bioSync]').click(); pg.wait_for_timeout(1000)
        b = att(pg, 'st-b')
        check(t + ' Bina punches out later: same record, out added, evening marked', len(b) == 1 and b[0]['out'] and 'ev:p:Machine' in ''.join(marks(pg, 'st-b', day)) or (len(b) == 1 and b[0]['out'] and 'pm:p:Machine' in ''.join(marks(pg, 'st-b', day))), (b, marks(pg, 'st-b', day)))
        cnt = J(pg, f"{K}.S.attendance.length")
        J(pg, f"{K}.S.settings.device.bioAfter=0"); pg.locator('[data-act=bioSync]').click(); pg.wait_for_timeout(1000)
        check(t + ' reading the same punches again changes nothing', J(pg, f"{K}.S.attendance.length") == cnt)
        # a manager's own mark wins
        J(pg, f"""(()=>{{const S={K}.S; S.staff.push({{id:'st-c',name:'Chitra',role:'captain',joinedOn:'2026-12-01',bioId:'30'}}); S.attMarks.push({{id:'x1',staffId:'st-c',name:'Chitra',day:'{day}',s:'am',st:'l',by:'Owner',at:new Date().toISOString(),log:[]}});}})()""")
        J(pg, f"window.__kiroBio.apply([{{person:'30',at:'2026-12-29T10:00:00+05:30'}}])")
        check(t + ' MUST NOT CHANGE: a mark made by a person (On leave) stays', marks(pg, 'st-c', day) == ['am:l:Owner'], marks(pg, 'st-c', day))
        # file upload (any machine)
        d = tempfile.mkdtemp(); f1 = os.path.join(d, 'attlog.dat'); f2 = os.path.join(d, 'export.csv'); f3 = os.path.join(d, 'punches.xlsx')
        open(f1, 'w').write('        12\t2026-12-28 09:10:00\t0\t1\t0\t0\n         7\t2026-12-28 09:20:00\t0\t15\t0\t0\n        12\t2026-12-28 19:00:00\t1\t1\t0\t0\n')
        open(f2, 'w').write('Emp No,Name,Date,Time\n007,Bina,27/12/2026,08:55\n007,Bina,27/12/2026,16:10\nxx,,,\n')
        open(f3, 'w').write('x')
        pg.set_input_files('#bio-file', f1); pg.wait_for_timeout(900)
        check(t + ' ZK attlog.dat file: 3 punches read, attendance updated', '3 punches read' in pg.inner_text('.bio-msg') and len(att(pg, 'st-a')) == 2, pg.inner_text('.bio-msg') if pg.locator('.bio-msg').count() else '')
        pg.set_input_files('#bio-file', f2); pg.wait_for_timeout(900)
        b27 = [x for x in att(pg, 'st-b') if '2026-12-27' in x['id']]
        check(t + ' CSV with day-first dates and separate time: Bina 27 Dec in and out', '2 punches read' in pg.inner_text('.bio-msg') and len(b27) == 1 and b27[0]['out'], (pg.inner_text('.bio-msg'), b27))
        pg.set_input_files('#bio-file', f3); pg.wait_for_timeout(600)
        check(t + ' Excel file: told to save as CSV', 'Save the Excel file as CSV' in pg.inner_text('.bio-msg'))
        # remove
        J(pg, "document.querySelector('[data-act=bioRemove]').click()"); pg.wait_for_timeout(400)
        J(pg, "document.querySelector('.sheet .btn-danger, .sheet .btn-primary').click()"); pg.wait_for_timeout(900)
        check(t + ' remove a machine', len(calls(pg, 'bio_device_remove')) == 1 and 'Front door' not in pg.inner_text('.bio-list'))
        pg.screenshot(path=f'/tmp/shots/bio-page-{tag}.png', full_page=True)
        # a kitchen person cannot open machines
        J(pg, f"{K}.UI.user={{id:'st-b',name:'Bina',role:'kitchen'}}; {K}.go('bio')"); pg.wait_for_timeout(400)
        check(t + ' MUST REFUSE: kitchen staff cannot open the machines page', J(pg, f"{K}.UI.screen") != 'bio' or 'Only the owner or a manager' in pg.inner_text('body'))
        check(t + ' no errors', not errs, errs[:3]); ctx.close()
    br.close()
print(f'{ok} passed, {bad} failed')
sys.exit(1 if bad else 0)
