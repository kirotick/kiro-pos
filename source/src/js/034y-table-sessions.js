  // ---------- Secure QR table sessions, staff side (2 Jan 2027; server 0039) ----------
  // Owner choices: the waiter allows each phone; a guest asks to start and staff confirm. When the shop's phone check is
  // on, a guest phone can order only after a staff member taps Allow, and only while the table is open.
  //   * A new phone rings like a call, with a card: "New phone wants to order - Table 4 - Allow / Don't allow".
  //     The first phone allowed opens the table.
  //   * QR orders screen: "Tables open for QR": each open or asking table, its phones (waiting, allowed, how many orders,
  //     last seen), with Allow, Don't allow, Remove, and Close table (after payment; every phone's access ends).
  //   * Owner and managers: the "Check phones at the table" switch.
  // Who: owner, manager, cashier, captain (the server checks the same). Quiet until the server has 0039.
  var TS = { data: null, missing: false, polling: false, seen: {}, busy: {}, err: null };
  function tsWho() { return !!(UI.user ? UI.user.role !== 'kitchen' && UI.user.role !== 'accountant' && UI.user.role !== 'auditor' && UI.user.role !== 'inventory' : true) && (can('kot') || can('collect') || can('tables')); }
  function tsLive() { return typeof tqrLive === 'function' && tqrLive() && tsWho() && !TS.missing; }
  function tsPoll() {
    if (TS.polling || !tsLive()) return Promise.resolve();
    TS.polling = true;
    return tqrRpc('qr_sessions', { p_company: tqrCompany() }).then(function (d) {
      var before = JSON.stringify(TS.data);
      TS.data = d || { checkPhones: false, sessions: [] }; TS.err = null;
      var waiting = {};
      (TS.data.sessions || []).forEach(function (s) {
        (s.devices || []).forEach(function (dv) {
          if (dv.status !== 'waiting') return;
          waiting[dv.id] = 1;
          if (!TS.seen[dv.id]) {
            TS.seen[dv.id] = 1;
            try { var ctx = kdAudioCtx(); if (ctx) { var t0 = ctx.currentTime + 0.02; kdBellStrike(ctx, t0); kdBellStrike(ctx, t0 + 0.3); } } catch (e) {}
            try { if (navigator.vibrate) navigator.vibrate([120, 60, 120]); } catch (e) {}
            tcPop({ id: 'ph-' + dv.id, kind: 'phone', deviceId: dv.id, tableName: s.tableName, label: dv.label, opens: s.status === 'requested' });
          }
        });
      });
      // A phone that someone already answered leaves the cards on every device.
      (typeof tcPops !== 'undefined' ? tcPops.slice() : []).forEach(function (p) { if (p.c.kind === 'phone' && !waiting[p.c.deviceId]) tcPopClose(p.c.id); });
      if (UI.screen === 'tqrInbox' && before !== JSON.stringify(TS.data) && !UI.sheet) render();
    }).catch(function (e) {
      var m = String(e.message || '');
      if (/qr_sessions|function|schema cache/i.test(m)) TS.missing = true; else TS.err = m;
    }).then(function () { TS.polling = false; });
  }
  function tsAct(name, args, id, ok) {
    if (TS.busy[id]) return;
    TS.busy[id] = true;
    tqrRpc(name, args).then(function (r) {
      if (r && r.ok === false && r.status) toast((r.by ? r.by + ' already answered this phone' : 'Someone already answered this phone') + '.');
      else if (r && r.ok === false && r.error === 'table_closed') toast('That table is already closed.');
      else if (ok) toast(ok);
    }).catch(function (e) { toast(String(e.message || 'Something went wrong').replace(/^invalid_input:\s*/, '')); })
      .then(function () { delete TS.busy[id]; tcPopClose('ph-' + id); return tsPoll(); }).then(function () { if (UI.screen === 'tqrInbox') render(); });
  }
  ACT.tsAllow = function (el) { tsAct('qr_device_decide', { p_device: el.dataset.arg, p_allow: true }, el.dataset.arg, 'Phone allowed. The guest can order now.'); };
  ACT.tsDeny = function (el) { tsAct('qr_device_decide', { p_device: el.dataset.arg, p_allow: false }, el.dataset.arg, 'Phone not allowed.'); };
  ACT.tsRevoke = function (el) { tsAct('qr_device_revoke', { p_device: el.dataset.arg }, el.dataset.arg, 'Phone removed from the table. It cannot order any more.'); };
  ACT.tsClose = function (el) {
    var s = ((TS.data && TS.data.sessions) || []).filter(function (x) { return x.id === el.dataset.arg; })[0]; if (!s) return;
    openSheet('confirm', { title: 'Close table ' + s.tableName + ' for QR?', text: 'Every phone at this table stops ordering. The next guests scan the same QR and ask again.',
      button: 'Close table', danger: true, onYes: function () { closeSheet(true); tsAct('qr_session_close', { p_session: s.id, p_reason: 'staff' }, s.id, 'Table closed for QR ordering.'); } });
  };
  CH.tsCheck = function (el) {
    var on = !!el.checked; el.disabled = true;
    tqrRpc('qr_set_check_phones', { p_company: tqrCompany(), p_on: on }).then(function () {
      if (TS.data) TS.data.checkPhones = on;
      toast(on ? 'Phone check is on. Guests tap Start ordering and wait for your OK.' : 'Phone check is off. Any phone with the QR can send orders for you to accept.');
    }).catch(function (e) { el.checked = !on; toast(String(e.message || '').replace(/^invalid_input:\s*/, '')); })
      .then(function () { el.disabled = false; render(); });
  };
  function tsAgo(at) { var m = Math.max(0, Math.round((Date.now() - Date.parse(at)) / 60000)); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : Math.round(m / 60) + ' h ago'; }
  // The switch lives in Table management (owner 2 Jan 2027); QR orders shows only the live list.
  function tsSwitch() {
    if (TS.missing || !TS.data) return '';
    var d = TS.data, mgr = can('settings') || (UI.user && (UI.user.role === 'owner' || UI.user.role === 'manager')) || !staffMode();
    return mgr ? '<label class="ts-sw"><input type="checkbox" class="switch" data-ch="tsCheck"' + (d.checkPhones ? ' checked' : '') + ' aria-describedby="ts-sw-h"><span><b>Check phones at the table</b>' +
      '<small id="ts-sw-h">' + (d.checkPhones ? 'On: a phone orders only after staff tap Allow.' : 'Off: any phone with the QR can send orders for you to accept.') + '</small></span></label>' : '';
  }
  function tsSection() {
    if (TS.missing || !tsWho() || !TS.data) return '';
    var d = TS.data;
    if (!d.checkPhones) return '';
    var list = (d.sessions || []).map(function (s) {
      var phones = (s.devices || []).map(function (dv) {
        var wait = dv.status === 'waiting';
        return '<div class="ts-ph' + (wait ? ' wait' : '') + '"><span class="ts-pt"><b>' + esc(dv.label) + '</b><small>' + (wait ? 'Waiting for your OK · asked ' + tsAgo(dv.requestedAt)
          : 'Allowed' + (dv.by ? ' by ' + esc(String(dv.by).split(' ')[0]) : '') + ' · ' + dv.orders + ' order' + (dv.orders === 1 ? '' : 's') + ' · seen ' + tsAgo(dv.lastSeen)) + '</small></span>' +
          (wait ? '<button class="btn btn-soft" data-act="tsDeny" data-arg="' + dv.id + '">Don\u2019t allow</button><button class="btn btn-primary" data-act="tsAllow" data-arg="' + dv.id + '">Allow</button>'
            : '<button class="btn btn-soft" data-act="tsRevoke" data-arg="' + dv.id + '" aria-label="Remove ' + esc(dv.label) + ' from table ' + esc(s.tableName) + '">Remove</button>') + '</div>';
      }).join('');
      return '<div class="ts-card' + (s.status === 'requested' ? ' ask' : '') + '"><div class="ts-h"><b>Table ' + esc(s.tableName) + '</b><span class="ts-st">' +
        (s.status === 'requested' ? 'Asking to start' : 'Open' + (s.openedBy ? ' · opened by ' + esc(String(s.openedBy).split(' ')[0]) : '') + ' · ' + tsAgo(s.openedAt)) + '</span>' +
        '<button class="btn btn-soft ts-close" data-act="tsClose" data-arg="' + s.id + '">Close table</button></div>' + (phones || '<p class="t2">No phones at this table.</p>') + '</div>';
    }).join('');
    return '<section class="ts-wrap" aria-label="Tables open for QR"><h2 class="tc-h">Tables open for QR</h2>' + (TS.err ? '<p class="err" role="alert">' + esc(TS.err) + '</p>' : '') +
      (list || '<p class="t2 tc-none">No table is open for QR ordering. When guests tap Start ordering, they show here and ring this device.</p>') + '</section>';
  }
  var tsInboxBase = SCREENS.tqrInbox;
  SCREENS.tqrInbox = function () {
    if (!TS.data && tsLive()) setTimeout(tsPoll, 0);
    var h = tsInboxBase.apply(this, arguments), sec = tsSection();
    if (!sec) return h;
    var k = h.indexOf('<section class="tc-wrap"');
    if (k >= 0) return h.slice(0, k) + sec + h.slice(k);
    var t = h.indexOf('</h1></div>');
    return t > 0 ? h.slice(0, t + 11) + sec + h.slice(t + 11) : h;
  };
  window.__kiroTs = { poll: tsPoll, state: TS };
  setInterval(function () { if (S.settings && !document.hidden) tsPoll(); }, 8000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) tsPoll(); });
