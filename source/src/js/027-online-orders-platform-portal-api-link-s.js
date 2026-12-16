  // ---------- online orders: platform portal, API link slots, kitchen and billing ----------
  // Delivery apps follow the shop's country (owner 16 Dec 2026). They come in through UrbanPiper once it and each app approve the shop.
  function onlineChannels() {
    return deliveryApps().map(function (a) { return { id: a.id, name: a.name, hint: a.name + ' link from UrbanPiper' }; })
      .concat([{ id: 'website', name: 'Your own website', hint: 'Your ordering page link' }, { id: 'middleware', name: 'UrbanPiper', hint: 'UrbanPiper store link' }]);
  }
  function channelName(id) { var c = onlineChannels().filter(function (x) { return x.id === id; })[0]; return c ? c.name : partnerName(id); }
  function channelStatus(id) {
    var ch = S.channels && S.channels[id];
    return ch && ch.apiLink ? 'Link saved, waiting for approval' : 'Not connected';
  }
  var ONLINE_NEXT = { accepted: 'Mark packed', packed: 'Handed over' };

  SCREENS.online = function () {
    setTop('surface');
    var chCards = onlineChannels().map(function (c) {
      var ch = S.channels && S.channels[c.id];
      return '<div class="li" style="align-items:flex-start"><span class="aic info" aria-hidden="true">' + ic('bag', 22) + '</span>' +
        '<span class="grow"><span class="t1">' + esc(c.name) + '</span><span class="t2">' + esc(channelStatus(c.id)) + '</span>' +
        (ch && ch.apiLink ? '<span class="t2" style="word-break:break-all">' + esc(ch.apiLink) + '</span>' : '') + '</span>' +
        '<button class="btn btn-outline btn-sm" data-act="channelEdit" data-arg="' + c.id + '">' + (ch && ch.apiLink ? 'Change link' : 'Add API link') + '</button></div>';
    }).join('');
    var orders = (S.online || []).filter(function (x) { return x.status !== 'handed' && x.status !== 'rejected'; });
    var rows = orders.map(function (x) {
      var total = x.items.reduce(function (s, i) { return s + i.qty * i.unitPricePaise; }, 0);
      var btns = x.status === 'new'
        ? '<button class="btn btn-primary btn-sm" data-act="onlineAccept" data-arg="' + x.id + '">Accept</button><button class="btn btn-soft btn-sm" data-act="onlineReject" data-arg="' + x.id + '">Reject</button>'
        : (x.status === 'accepted' ? '<button class="btn btn-primary btn-sm" data-act="onlinePack" data-arg="' + x.id + '">Mark packed</button>'
          : '<button class="btn btn-primary btn-sm" data-act="onlineHandover" data-arg="' + x.id + '">Handed over</button>');
      return '<div class="li" style="align-items:flex-start"><span class="grow"><span class="t1">' + esc(channelName(x.source)) + ' #' + esc(x.sourceOrderId) + ', ' + money(total) + '</span>' +
        '<span class="t2">' + esc(x.items.map(function (i) { return i.qty + ' x ' + i.name; }).join(', ')) + '</span>' +
        '<span class="t2">' + ({ new: 'New, waiting for you', accepted: 'Sent to kitchen', packed: 'Packed, waiting for pickup' })[x.status] + ', ' + fmtTime(x.at) + (x.manual ? ' · entered by hand' : '') + '</span></span>' +
        '<span style="display:flex;flex-direction:column;gap:6px;align-items:flex-end">' + btns + '</span></div>';
    }).join('');
    return '<div class="screen">' + banner() +
      '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Online orders</h1></div>' +
      '<div class="content">' +
      '<section style="display:flex;flex-direction:column;gap:10px"><h2 class="h2">Orders now</h2>' +
      '<button class="btn btn-primary block" data-act="partnerNew">' + ic('plus', 20, 2) + '<span>Add a partner order</span></button>' +
      '<p class="hint" style="margin:0">Until ' + esc(deliveryAppsText()) + ' connect to KIRO, enter their orders here by hand. They go to the kitchen and count in your sales.</p>' +
      (rows ? '<div class="panel">' + rows + '</div>' : '<p class="empty">No online orders right now.</p>') + '</section>' +
      '<section style="display:flex;flex-direction:column;gap:10px"><h2 class="h2">Delivery apps in ' + esc(ctry().name) + '</h2>' +
      '<p class="hint" style="margin:0">' + (deliveryApps().length ? 'KIRO connects ' + esc(deliveryAppsText()) + ' through UrbanPiper. Tell us which apps you want; we set them up with UrbanPiper and each app. Nothing is live until they approve your shop.' + (APPS_CONFIRMED[ccode()] ? '' : ' For ' + esc(ctry().name) + ', we confirm with UrbanPiper which apps they support.') : 'Tell us which delivery apps you use; we check if UrbanPiper connects them in your country.') + '</p>' +
      '<button class="btn btn-outline block" data-act="kiroAsk" data-arg="apps">' + ic('send', 20, 2) + '<span>Ask KIRO to connect delivery apps</span></button>' +
      '<div class="panel">' + chCards + '</div>' +
      '<p class="hint">Connect a platform by pasting its partner link here. KIRO only marks a platform as connected after the platform approves it and a test order comes through. Never paste a password or secret key here.</p>' +
      '<button class="btn btn-soft block" data-act="onlineTest">Add a test order (for training, not a real sale)</button></section>' +
      '</div></div>';
  };

  // ----- Ask KIRO to set up delivery apps or scan-and-pay (owner 16 Dec 2026: "we will provide which they want") -----
  // The shop ticks what it wants; the request is saved here and sent to KIRO by WhatsApp. Nothing is switched on by this.
  ACT.kiroAsk = function (el) { openSheet('kiroAsk', { kind: el.dataset.arg === 'pay' ? 'pay' : 'apps' }); };
  SHEETS.kiroAsk = function (a) {
    var apps = a.kind === 'apps';
    var list = apps ? deliveryApps().map(function (x) { return [x.id, x.name, 'Orders come straight into KIRO']; }) : (SCAN_PAY[ccode()] || SCAN_PAY.ZZ);
    var had = ((S.settings.requests || {})[a.kind] || {}).ids || [];
    var rows = list.map(function (x) {
      return '<label class="li" style="gap:12px"><input type="checkbox" class="chk" name="want" value="' + esc(x[0]) + '"' + (had.indexOf(x[0]) >= 0 ? ' checked' : '') + '>' +
        '<span class="grow"><span class="t1">' + esc(x[1]) + '</span><span class="t2">' + esc(x[2]) + '</span></span></label>';
    }).join('');
    return { title: apps ? 'Delivery apps you want' : 'Scan and tap payments you want', body: '<form class="form" data-submit="kiroAsk" novalidate><input type="hidden" id="ka-kind" value="' + a.kind + '">' +
      '<p class="t2" style="margin:0">' + (apps ? 'For ' + esc(ctry().name) + '. We connect them through UrbanPiper. Each app also checks your shop, which can take a few days.' : 'For ' + esc(ctry().name) + '. We help you open the account and connect it to KIRO. Fees are set by each provider.') + '</p>' +
      (rows ? '<div class="panel">' + rows + '</div>' : '<p class="empty">Tell us in the note what you use.</p>') +
      field('ka-note', 'Anything else? (optional)', '<input class="input" id="ka-note" maxlength="120" placeholder="' + (apps ? 'For example: we already sell on one app' : 'For example: our bank gave us a card machine') + '">') +
      '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" type="submit">' + ic('send', 20, 2) + 'Send to KIRO on WhatsApp</button></form>' };
  };
  SUB.kiroAsk = function (form) {
    var kind = form.querySelector('#ka-kind').value === 'pay' ? 'pay' : 'apps';
    var ids = [].slice.call(form.querySelectorAll('input[name=want]:checked')).map(function (i) { return i.value; });
    var note = form.querySelector('#ka-note').value.trim().slice(0, 120);
    if (!ids.length && !note) { var e = document.getElementById('sheet-err'); if (e) e.textContent = 'Tick at least one, or write a note.'; return; }
    var list = kind === 'apps' ? deliveryApps().map(function (x) { return [x.id, x.name]; }) : (SCAN_PAY[ccode()] || SCAN_PAY.ZZ);
    var names = ids.map(function (id) { var x = list.filter(function (r) { return r[0] === id; })[0]; return x ? x[1] : id; });
    S.settings.requests = S.settings.requests || {};
    S.settings.requests[kind] = { ids: ids, note: note, at: nowIso() };
    persist([kvOp('settings'), auditOp(kind === 'apps' ? 'Asked KIRO for delivery apps' : 'Asked KIRO for scan and tap payments', names.join(', ') || note)]);
    var sh = S.settings.shop || {};
    var text = 'Hi KIRO, please set up ' + (kind === 'apps' ? 'these delivery apps' : 'these payments') + ' for ' + (sh.name || 'my shop') + ' (' + ctry().name + '): ' + (names.join(', ') || '—') + (note ? '. Note: ' + note : '') + '.';
    closeSheet();
    var ph = SUPPORT.phone.replace(/\D/g, '');
    window.open('https://wa.me/' + ph + '?text=' + encodeURIComponent(text), '_blank', 'noopener');
    toast('Saved. WhatsApp opens with your request.');
  };
