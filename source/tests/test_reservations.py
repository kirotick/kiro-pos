# Table reservations (owner 26 Dec 2026). Run: python3 tests/test_reservations.py /abs/path/app/index.html
import sys
from playwright.sync_api import sync_playwright
import os as _o; sys.path.insert(0, _o.path.dirname(_o.path.abspath(__file__))); from kiro_setup import link_as_owner, setup_shop
F = 'file://' + sys.argv[1]; K = 'window.__kiro'; ok = bad = 0
def check(n, c, x=''):
    global ok, bad
    if c: ok += 1; print('PASS', n)
    else: bad += 1; print('FAIL', n, x)
def J(pg, c): return pg.evaluate(c)
def book(pg, name='Ravi Kumar', phone='9876543210', people=2, table_i=1, time_i=4, date=None):
    J(pg, f"{K}.ACT.resvNew()"); pg.wait_for_timeout(200)
    if date: J(pg, f"document.querySelector('[data-act=rvDate][data-arg=\"{date}\"]').click()"); pg.wait_for_timeout(150)
    pg.fill('#rv-name', name); pg.fill('#rv-phone', phone)
    opts = pg.eval_on_selector_all('#rv-time option', 'o=>o.map(x=>x.value).filter(Boolean)')
    pg.select_option('#rv-time', opts[min(time_i, len(opts) - 1)]); pg.wait_for_timeout(150)
    for _ in range(people - 2): pg.click('[data-act=rvPeople][data-arg="1"]')
    if people < 2: pg.click('[data-act=rvPeople][data-arg="-1"]')
    pg.wait_for_timeout(100)
    if table_i is not None: pg.locator('.rv-tb').nth(table_i).click(); pg.wait_for_timeout(150)
    return opts
with sync_playwright() as p:
    br = p.chromium.launch()
    for vp, tag in [({'width': 1440, 'height': 900}, 'computer'), ({'width': 390, 'height': 844}, 'phone')]:
        pg = br.new_page(viewport=vp, is_mobile=vp['width'] < 500, has_touch=vp['width'] < 500); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.clock.install(time="2026-12-26T12:00:00")
        link_as_owner(pg); pg.goto(F); pg.wait_for_timeout(700); setup_shop(pg, 'Srujan Cafe')
        t = f'[{tag}]'
        J(pg, f"{K}.go('resv')"); pg.wait_for_timeout(200)
        check(t + ' Reservations opens with "Make a reservation"', pg.locator('[data-act=resvNew]').count() >= 1)
        J(pg, f"{K}.ACT.resvNew()"); pg.wait_for_timeout(200)
        check(t + ' form: name, phone, calendar, time, people, notes', all(pg.locator(s).count() == 1 for s in ['#rv-name', '#rv-phone', '.rv-cal', '#rv-time', '.rv-step', '#rv-notes']))
        check(t + ' tables shown by floor with chairs', pg.locator('.rv-tab').count() == 3 and pg.locator('.rv-tb').count() == 8 and pg.locator('.rv-tb .rv-ch i').count() > 8)
        check(t + ' past days cannot be picked', J(pg, "document.querySelector('[data-act=rvDate][data-arg=\"2026-12-25\"]').disabled") is True)
        times = pg.eval_on_selector_all('#rv-time option', 'o=>o.map(x=>x.value).filter(Boolean)')
        check(t + ' times today start after now (12:00), in business hours, last at 10:30 pm', times[0] >= '12:15' and times[-1] == '22:30', (times[0], times[-1]))
        pg.click('[data-act=rvSave]'); pg.wait_for_timeout(200)
        check(t + ' empty form: plain errors for name, phone, time, table', all(pg.locator('#rv-e-' + k).count() == 1 for k in ['name', 'phone', 'time', 'tables']))
        book(pg, phone='12345')
        pg.click('[data-act=rvSave]'); pg.wait_for_timeout(200)
        check(t + ' wrong phone is refused', 'mobile' in (pg.locator('#rv-e-phone').inner_text() if pg.locator('#rv-e-phone').count() else ''))
        J(pg, f"{K}.go('resv')")
        book(pg, people=7, table_i=1)   # T2 has 4 seats
        pg.click('[data-act=rvSave]'); pg.wait_for_timeout(200)
        check(t + ' too few seats is refused', 'seat' in (pg.locator('#rv-e-tables').inner_text() if pg.locator('#rv-e-tables').count() else ''))
        pg.locator('.rv-tb').nth(4).click(); pg.wait_for_timeout(150)   # + T5 (6 seats) = 10
        pg.click('[data-act=rvSave]'); pg.wait_for_timeout(300)
        r = J(pg, f"{K}.S.reservations")
        check(t + ' joined tables seat a big group, and it saves', len(r) == 1 and r[0]['people'] == 7 and len(r[0]['tableIds']) == 2 and r[0]['status'] == 'booked', r)
        check(t + ' saved: goes to the list and shows the booking', J(pg, f"{K}.UI.screen") == 'resv' and 'Ravi Kumar' in pg.inner_text('.rv-rows'))
        check(t + ' booking is in the activity log', any(a['action'] == 'Reservation made' for a in J(pg, f"{K}.S.audit")))
        opts = book(pg, name='Asha', table_i=None)
        check(t + ' the same tables at an overlapping time show as booked', pg.locator('.rv-tb.busy').count() == 2 and J(pg, "document.querySelector('.rv-tb.busy').disabled") is True)
        pg.select_option('#rv-time', opts[-1]); pg.wait_for_timeout(200)
        check(t + ' after the sitting time the tables are free again', pg.locator('.rv-tb.busy').count() == 0)
        J(pg, f"{K}.go('resv')")
        r0 = J(pg, f"{K}.S.reservations[0]")
        check(t + ' server-side style check: overlap found by the rules too', r0['tableIds'][0] in J(pg, f"window.__kiroResv.taken('{r0['date']}', '{r0['time']}', null)"))
        J(pg, f"{K}.S.settings.resv={{open:'11:00',close:'23:00',sit:90,off:[0]}}")   # closed on Sundays
        J(pg, f"{K}.ACT.resvNew()"); pg.wait_for_timeout(200)
        check(t + ' a day off cannot be picked (Sun 27 Dec)', J(pg, "document.querySelector('[data-act=rvDate][data-arg=\"2026-12-27\"]').disabled") is True)
        J(pg, f"{K}.S.settings.resv=null;{K}.go('resv')"); pg.wait_for_timeout(200)
        pg.locator('[data-act=rvCancelAsk]').first.click(); pg.wait_for_timeout(250)
        pg.locator('[data-act=rvCancelDo]').click(); pg.wait_for_timeout(150)
        check(t + ' cancel needs a reason', 'reason' in pg.inner_text('#rv-why-e') and J(pg, f"{K}.S.reservations[0].status") == 'booked')
        pg.fill('#rv-why', 'Guest called to cancel'); pg.locator('[data-act=rvCancelDo]').click(); pg.wait_for_timeout(250)
        check(t + ' cancelled, reason logged', J(pg, f"{K}.S.reservations[0].status") == 'cancelled' and any(a['action'] == 'Reservation cancelled' and 'Guest called' in a['detail'] for a in J(pg, f"{K}.S.audit")))
        book(pg, name='Meena', table_i=0); pg.click('[data-act=rvSave]'); pg.wait_for_timeout(300)
        J(pg, f"{K}.UI.rvDay='today';{K}.go('resv')"); pg.wait_for_timeout(200)
        pg.locator('[data-act=rvArrived]').first.click(); pg.wait_for_timeout(400)
        m = [x for x in J(pg, f"{K}.S.reservations") if x['name'] == 'Meena'][0]
        check(t + ' Arrived: marked and the table opens for the order', m['status'] == 'arrived' and J(pg, f"{K}.UI.screen") in ('order', 'tables'), J(pg, f"{K}.UI.screen"))
        J(pg, f"{K}.go('resv')"); pg.wait_for_timeout(150)
        check(t + ' no sideways scroll', not J(pg, "document.documentElement.scrollWidth > innerWidth + 1"))
        check(t + ' no script errors', not errs, errs[:2])
        pg.close()
    # Kitchen staff cannot book; the screen is not in their list
    pg = br.new_page(viewport={'width': 1440, 'height': 900}); link_as_owner(pg); pg.goto(F); pg.wait_for_timeout(700); setup_shop(pg, 'Srujan Cafe')
    J(pg, f"{K}.UI.user={{id:'k1',name:'Raju',role:'kitchen'}}")
    check('[kitchen] cannot open reservations', J(pg, f"{K}.can('tables')") is False)
    br.close()
print(f'{ok} passed, {bad} failed')
