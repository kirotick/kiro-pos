  // ---------- Guest details on the table QR, staff side (2 Jan 2027; server 0040) ----------
  // Owner choices: name and mobile required, birthday (day and month) optional; the mobile is checked by an SMS code
  // when the owner switches it on; a phone whose number is checked needs no Allow (the first phone of a closed table
  // still needs staff to open it).
  //   * QR orders screen, owner and managers: "Ask guests for name and mobile" and "Check the mobile with a code (SMS)".
  //   * Test mode (SMS not set up yet): each new code rings this device and shows a big card with the code, for the
  //     waiter to tell the guest. The same codes are listed on the QR orders screen until they are used or expire.
  //   * Owner and managers: "Guests": the shop's guest list, birthdays this month first, search, visits, Remove.
  // Quiet until the server has 0040.
  var GD = { cfg: null, missing: false, polling: false, seen: {}, list: null, listErr: null, q: '', busy: false };
  function gdMgr() { return !!(UI.user ? (UI.user.role === 'owner' || UI.user.role === 'manager') : !staffMode()); }
  function gdLive() { return typeof tsLive === 'function' && tsLive() && !GD.missing; }
  function gdPoll() {
    if (GD.polling || !gdLive()) return Promise.resolve();
    GD.polling = true;
    return tqrRpc('qr_guest_codes', { p_company: tqrCompany() }).then(function (d) {
      var before = JSON.stringify(GD.cfg);
      GD.cfg = d || { askGuest: false, guestOtp: false, codes: [] };
      (GD.cfg.codes || []).forEach(function (c) {
        var k = c.id + ':' + c.sentAt;
        if (GD.seen[k]) return;
        GD.seen[k] = 1;
        tcBell();
        tcPop({ id: 'gc-' + c.id, kind: 'code', tableName: c.tableName, code: c.code, label: (c.name || 'Guest') + ' · mobile ending ' + (c.phoneEnd || '') });
      });
      if ((UI.screen === 'tqrInbox' || UI.screen === 'tableGuard' || UI.screen === 'tableMgmt') && before !== JSON.stringify(GD.cfg) && !UI.sheet) render();
    }).catch(function (e) {
      if (/qr_guest_codes|function|schema cache/i.test(String(e.message || ''))) GD.missing = true;
    }).then(function () { GD.polling = false; });
  }
  function gdSet(ask, otp, el) {
    if (el) el.disabled = true;
    tqrRpc('qr_set_guest', { p_company: tqrCompany(), p_ask: ask, p_otp: otp }).then(function (r) {
      GD.cfg = Object.assign({}, GD.cfg || {}, { askGuest: !!r.askGuest, guestOtp: !!r.guestOtp });
      toast(!r.askGuest ? 'Guests are not asked for details.' : r.guestOtp ? 'Guests give name and mobile, then type the code sent to them.' : 'Guests give their name and mobile before ordering.');
    }).catch(function (e) { toast(String(e.message || '').replace(/^invalid_input:\s*/, '')); })
      .then(function () { if (el) el.disabled = false; render(); });
  }
  CH.gdAsk = function (el) { gdSet(!!el.checked, !!el.checked && !!(GD.cfg && GD.cfg.guestOtp), el); };
  CH.gdOtp = function (el) { gdSet(true, !!el.checked, el); };
  // Switches and the Guests list live in Table management (owner 2 Jan 2027); QR orders shows only test codes.
  function gdSwitches() {
    if (GD.missing || !GD.cfg || !gdMgr()) return '';
    var c = GD.cfg;
    return  '<label class="ts-sw"><input type="checkbox" class="switch" data-ch="gdAsk"' + (c.askGuest ? ' checked' : '') + ' aria-describedby="gd-a-h"><span><b>Ask guests for name and mobile</b>' +
        '<small id="gd-a-h">' + (c.askGuest ? 'On: guests give name, mobile and (if they want) birthday before the menu.' : 'Off: guests see the menu straight away.') + '</small></span></label>' +
      (c.askGuest ? '<label class="ts-sw"><input type="checkbox" class="switch" data-ch="gdOtp"' + (c.guestOtp ? ' checked' : '') + ' aria-describedby="gd-o-h"><span><b>Check the mobile with a code (SMS)</b>' +
        '<small id="gd-o-h">' + (c.guestOtp ? 'On: a checked phone can order without your Allow once the table is open. Until SMS is set up, codes ring staff phones for them to tell the guest.' : 'Off: the mobile number is not checked.') + '</small></span></label>' : '');
  }
  function gdSection() {
    if (GD.missing || !GD.cfg || !tsWho()) return '';
    var codes = GD.cfg.codes || [];
    var list = codes.map(function (x) {
      return '<div class="gd-code"><span><b>Table ' + esc(x.tableName) + '</b><small>' + esc(x.name || 'Guest') + ' · mobile ending ' + esc(x.phoneEnd || '') + '</small></span><strong aria-label="Code ' + esc(String(x.code).split('').join(' ')) + '">' + esc(x.code) + '</strong></div>';
    }).join('');
    if (!list) return '';
    return '<section class="ts-wrap gd-wrap" aria-label="Guest codes"><h2 class="tc-h">Guest codes</h2>' +
      '<p class="t2 gd-test">Test mode: SMS is not switched on yet. Tell each guest their own code.</p>' + list + '</section>';
  }
  var gdInboxBase = SCREENS.tqrInbox;
  SCREENS.tqrInbox = function () {
    if (!GD.cfg && gdLive()) setTimeout(gdPoll, 0);
    var h = gdInboxBase.apply(this, arguments), sec = gdSection();
    if (!sec) return h;
    var k = h.indexOf('<section class="ts-wrap"');
    if (k < 0) k = h.indexOf('<section class="tc-wrap"');
    if (k >= 0) return h.slice(0, k) + sec + h.slice(k);
    var t = h.indexOf('</h1></div>');
    return t > 0 ? h.slice(0, t + 11) + sec + h.slice(t + 11) : h;
  };
  // ---------- The guest list (owner and managers) ----------
  var GD_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function gdLoad() {
    GD.busy = true; GD.listErr = null;
    return tqrRpc('qr_guests_list', { p_company: tqrCompany() }).then(function (l) { GD.list = l || []; })
      .catch(function (e) { GD.listErr = String(e.message || '').replace(/^invalid_input:\s*/, ''); })
      .then(function () { GD.busy = false; if (document.querySelector('.gd-sheet')) renderSheet(); });
  }
  ACT.gdGuests = function () { GD.q = ''; openSheet('gdGuests', {}); gdLoad(); };
  function gdRow(g) {
    var bd = g.bdayMonth ? g.bdayDay + ' ' + GD_MONTHS[g.bdayMonth - 1] : '';
    return '<div class="gd-row"><span class="gd-tx"><b>' + esc(g.name) + (g.checked ? ' <i class="gd-ok">' + ic('check', 14, 2.6) + 'checked</i>' : '') + '</b>' +
      '<a href="tel:+91' + esc(g.phone) + '">' + esc(fmtPhone ? fmtPhone(g.phone) : g.phone) + '</a>' +
      '<small>' + (bd ? 'Birthday ' + bd + ' · ' : '') + g.visits + ' visit' + (g.visits === 1 ? '' : 's') + ' · last ' + fmtDate(g.lastSeen) + '</small></span>' +
      '<button class="btn btn-soft gd-rm" data-act="gdRemove" data-arg="' + esc(g.id) + '" aria-label="Remove ' + esc(g.name) + '">Remove</button></div>';
  }
  SHEETS.gdGuests = function () {
    var body;
    if (GD.busy && !GD.list) body = '<p class="t2">Loading guests…</p>';
    else if (GD.listErr) body = '<p class="err" role="alert">' + esc(/qr_guests_list|function|schema cache/i.test(GD.listErr) ? 'This needs the latest server update. Ask the owner to run the new KIRO update.' : GD.listErr) + '</p>';
    else {
      var all = GD.list || [], q = GD.q.trim().toLowerCase(), m = new Date().getMonth() + 1;
      var found = q ? all.filter(function (g) { return g.name.toLowerCase().indexOf(q) >= 0 || g.phone.indexOf(q.replace(/\D/g, '') || '~') >= 0; }) : all;
      var bdays = all.filter(function (g) { return g.bdayMonth === m; }).sort(function (a, b) { return a.bdayDay - b.bdayDay; });
      body = '<p class="t2">' + all.length + ' guest' + (all.length === 1 ? '' : 's') + ' gave their details on the table QR. Only owners and managers see this list.</p>' +
        '<label class="gd-find"><span class="sr-only">Search guests</span><input class="input" type="search" data-in="gdFind" placeholder="Search name or mobile" value="' + esc(GD.q) + '"></label>' +
        (!q && bdays.length ? '<h3 class="gd-h">Birthdays this month</h3>' + bdays.map(gdRow).join('') + '<h3 class="gd-h">All guests</h3>' : '') +
        (found.length ? found.map(gdRow).join('') : '<p class="t2">' + (q ? 'No guest matches.' : 'No guests yet. Switch on "Ask guests for name and mobile" in QR orders.') + '</p>');
    }
    return { title: 'Guests', body: '<div class="gd-sheet">' + body + '</div>' };
  };
  INP.gdFind = function (el) { GD.q = el.value; var pos = el.selectionStart; renderSheet(); var n = document.querySelector('.gd-find input'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} } };
  ACT.gdRemove = function (el) {
    var g = (GD.list || []).filter(function (x) { return x.id === el.dataset.arg; })[0]; if (!g) return;
    openSheet('confirm', { title: 'Remove ' + g.name + '?', text: 'Their name, mobile number and birthday are deleted from KIRO. Their past orders stay, without the name. This cannot be undone.',
      button: 'Remove guest', danger: true, onYes: function () {
        tqrRpc('qr_guest_remove', { p_company: tqrCompany(), p_guest: g.id }).then(function () { toast(g.name + ' removed.'); GD.list = (GD.list || []).filter(function (x) { return x.id !== g.id; }); })
          .catch(function (e) { toast(String(e.message || '').replace(/^invalid_input:\s*/, '')); })
          .then(function () { openSheet('gdGuests', {}); });
      } });
  };
  window.__kiroGd = { poll: gdPoll, state: GD };
  setInterval(function () { if (S.settings && !document.hidden) gdPoll(); }, 8000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) gdPoll(); });
