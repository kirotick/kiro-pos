  // ---------- Google Business Profile (More, Shop, Business profile, Google) ----------
  function gbpState() { return UI.gbp || (UI.gbp = { mode: null, api: null, token: '', busy: '', err: '', send: { phone: true, hours: true }, linkType: 'FOOD_DELIVERY', linkUrl: '' }); }
  function gbpSaved() { return S.settings.google || (S.settings.google = {}); }
  function gbpHours(h) {
    var short = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    if (!h || h.length !== 7) return 'Not set';
    return h.map(function (d, i) { return short[i] + ' ' + (d.open ? d.from + '–' + d.to : 'closed'); }).join(', ');
  }
  function gbpFail(e) { var g = gbpState(); g.busy = ''; g.err = (e && e.message) || 'Something went wrong with Google.'; render(); }
  function gbpLoadAll() {
    var g = gbpState(), saved = gbpSaved();
    g.busy = 'Loading your Google listing…'; g.err = ''; render();
    return g.api.accounts().then(function (accs) {
      if (!accs.length) throw new Error('This Google account has no business profiles. Sign in with the owner or manager account.');
      g.account = (accs.filter(function (a) { return a.name === saved.account; })[0] || accs[0]).name;
      return g.api.locations(g.account);
    }).then(function (locs) {
      if (!locs.length) throw new Error('No business listing found in this Google account.');
      g.locations = locs;
      var pick = locs.filter(function (l) { return l.name === saved.location; })[0] || (locs.length === 1 ? locs[0] : null);
      if (!pick) { g.busy = ''; render(); return null; }
      return gbpOpenLocation(pick.name);
    }).catch(gbpFail);
  }
  function gbpOpenLocation(name) {
    var g = gbpState(), saved = gbpSaved();
    g.busy = 'Loading your Google listing…'; render();
    return Promise.all([g.api.location(name), g.api.reviews(g.account, name), g.api.links(name)]).then(function (r) {
      g.loc = r[0]; g.reviews = r[1]; g.links = r[2]; g.busy = ''; g.err = '';
      if (g.mode === 'live') { saved.account = g.account; saved.location = name; saved.title = r[0].title; persist([kvOp('settings')]); }
      render();
    }).catch(gbpFail);
  }
  SCREENS.google = function () {
    setTop('surface');
    var g = gbpState(), saved = gbpSaved();
    var head = '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Google Business Profile</h1></div>';
    var err = g.err ? '<p class="gbp-err" role="alert">' + esc(g.err) + '</p>' : '';
    var busy = g.busy ? '<p class="t2" role="status">' + esc(g.busy) + '</p>' : '';
    var body;
    if (!g.mode) {
      body = '<p class="t2" style="margin:0">Show your phone number, opening hours and an Order online button on Google Search and Maps, and answer reviews, from KIRO.</p>' +
        '<div class="panel gbp-need"><div class="li"><span class="grow"><span class="t1">Before you connect</span>' +
        '<span class="t2">1. KIRO’s Google Cloud project must be approved by Google for the Business Profile APIs. Until then Google refuses every request.</span>' +
        '<span class="t2">2. Your business must be on Google and verified.</span>' +
        '<span class="t2">3. Sign in with a Google account that is an owner or manager of that listing.</span>' +
        '<span class="t2">4. Use KIRO on its own web address. Some previews, like the one inside Claude, block Google sign-in.</span></span></div></div>' +
        field('gbp-client', 'OAuth client ID', '<input class="input" id="gbp-client" data-in="gbpClient" autocomplete="off" spellcheck="false" value="' + esc(saved.clientId || '') + '" placeholder="1234567890-abc.apps.googleusercontent.com">',
          'A public ID from KIRO’s Google Cloud project. It is not a password. Never paste a client secret here.') +
        err + busy +
        '<button class="btn btn-primary block" data-act="gbpConnect"' + (g.busy ? ' disabled' : '') + '>' + ic('globe', 20, 2) + '<span>Connect Google</span></button>' +
        '<button class="btn btn-soft block" data-act="gbpSample">Try with sample data</button>';
    } else {
      var sample = g.mode === 'sample' ? '<p class="gbp-sample" role="note">Sample data. This is not your real Google listing, and nothing is sent to Google.</p>' : '';
      var pickHtml = '';
      if (!g.loc && g.locations && g.locations.length > 1) {
        pickHtml = '<h2 class="h2">Choose your shop</h2><div class="panel">' + g.locations.map(function (l) {
          return '<button type="button" class="li" data-act="gbpPick" data-arg="' + esc(l.name) + '"><span class="grow"><span class="t1">' + esc(l.title) + '</span><span class="t2">' + esc([l.address, l.city].filter(Boolean).join(', ')) + '</span></span>' + ic('chevron', 18) + '</button>';
        }).join('') + '</div>';
      }
      var listing = '', links = '', reviews = '';
      if (g.loc) {
        var rows = KiroGBP.compare(S.settings.shop, g.loc), canSend = false;
        listing = '<h2 class="h2">Your listing: KIRO and Google</h2><div class="panel">' + rows.map(function (r) {
          var kv = r.key === 'hours' ? gbpHours(r.kiro) : (r.kiro || 'Not set'), gv = r.key === 'hours' ? gbpHours(r.google) : (r.google || 'Not set');
          var pick = '';
          if (!r.same && r.send) { canSend = true; pick = '<label class="gbp-pick"><input type="checkbox" data-act="gbpSendToggle" data-arg="' + r.key + '"' + (g.send[r.key] ? ' checked' : '') + '><span>Send to Google</span></label>'; }
          else if (!r.same) pick = '<span class="t2">Change this on Google. Google may ask you to verify again.</span>';
          return '<div class="li gbp-row" data-key="' + r.key + '"><span class="grow"><span class="t1">' + esc(r.label) + ' <span class="tag ' + (r.same ? 'good' : 'warn') + '">' + (r.same ? 'Same' : 'Different') + '</span></span>' +
            '<span class="t2">KIRO: ' + esc(kv) + '</span><span class="t2">Google: ' + esc(gv) + '</span>' + pick + '</span></div>';
        }).join('') + '</div>' + (canSend ? '<button class="btn btn-primary block" data-act="gbpPush"' + (g.busy ? ' disabled' : '') + '>Send to Google</button>' : '<p class="t2" style="margin:0">Your phone number and opening hours match Google.</p>');
        links = '<h2 class="h2">Order online button on Google</h2>' +
          (g.links && g.links.length ? '<div class="panel">' + g.links.map(function (l) { return '<div class="li"><span class="grow"><span class="t1">' + esc(l.label) + '</span><span class="t2" style="word-break:break-all">' + esc(l.uri) + '</span></span></div>'; }).join('') + '</div>' : '<p class="t2" style="margin:0">No ordering link on Google yet.</p>') +
          field('gbp-link', 'Your ordering page link', '<input class="input" id="gbp-link" data-in="gbpLink" inputmode="url" autocomplete="off" value="' + esc(g.linkUrl) + '" placeholder="https://yourshop.in/order">', 'Customers tap it on Google to order from you directly.') +
          '<div class="field"><label for="gbp-link-type">Kind of link</label><select class="input" id="gbp-link-type" data-ch="gbpLinkType">' +
          Object.keys(KiroGBP.ACTION_TYPES).map(function (k) { return '<option value="' + k + '"' + (g.linkType === k ? ' selected' : '') + '>' + KiroGBP.ACTION_TYPES[k] + '</option>'; }).join('') + '</select></div>' +
          '<button class="btn btn-soft block" data-act="gbpAddLink"' + (g.busy ? ' disabled' : '') + '>Add link to Google</button>';
        var rv = g.reviews || { list: [] };
        reviews = '<h2 class="h2">Reviews</h2><p class="t1" style="margin:0">' + (rv.total ? rv.average + ' ★ from ' + plural(rv.total, 'review', 'reviews') : 'No reviews yet') + '</p>' +
          (rv.list.length ? '<div class="panel">' + rv.list.map(function (r) {
            var open = g.replyOpen === r.name;
            return '<div class="li gbp-review"><span class="grow"><span class="t1">' + esc(r.author) + ' <span aria-label="' + r.stars + ' stars">' + '★★★★★'.slice(0, r.stars) + '<span class="gbp-dim">' + '★★★★★'.slice(r.stars) + '</span></span></span>' +
              '<span class="t2">' + esc(r.at ? fmtDate(r.at) : '') + '</span>' + (r.text ? '<span>' + esc(r.text) + '</span>' : '') +
              (r.reply ? '<span class="gbp-reply"><b>Your reply:</b> ' + esc(r.reply) + '</span>' : '') +
              (open ? '<label class="sr" for="gbp-reply-text">Reply to ' + esc(r.author) + '</label><textarea class="input" id="gbp-reply-text" data-in="gbpReplyText" maxlength="4096" rows="3">' + esc(g.replyText || '') + '</textarea>' +
                '<span class="row" style="gap:8px"><button class="btn btn-primary btn-sm" data-act="gbpReplySend" data-arg="' + esc(r.name) + '">Send reply</button><button class="btn btn-soft btn-sm" data-act="gbpReplyCancel">Cancel</button></span>'
                : '<button class="btn btn-soft btn-sm" data-act="gbpReplyOpen" data-arg="' + esc(r.name) + '" style="align-self:flex-start">' + (r.reply ? 'Change reply' : 'Reply') + '</button>') +
              '</span></div>';
          }).join('') + '</div>' : '');
      }
      body = sample + (g.loc ? '<p class="t1" style="margin:0">' + esc(g.loc.title) + (g.mode === 'live' ? ' <span class="tag good">Connected</span>' : '') + '</p>' : '') +
        err + busy + pickHtml + listing + links + reviews +
        '<button class="btn btn-soft block" data-act="gbpDisconnect">' + (g.mode === 'sample' ? 'Close sample data' : 'Disconnect Google') + '</button>';
    }
    return '<div class="screen">' + banner() + head + '<div class="content gbp form">' + body + '</div></div>';
  };
  ACT.gbpConnect = function () {
    var g = gbpState(), saved = gbpSaved();
    g.err = ''; g.busy = 'Opening Google sign-in…'; render();
    KiroGBP.signIn(saved.clientId).then(function (token) {
      g.token = token; g.mode = 'live'; g.api = new KiroGBP.Live({ token: token });
      persist([kvOp('settings'), auditOp('Google Business Profile connected', '')]);
      return gbpLoadAll();
    }).catch(gbpFail);
  };
  ACT.gbpSample = function () {
    var g = gbpState(); g.mode = 'sample'; g.api = new KiroGBP.Sample(S.settings.shop); g.err = '';
    gbpLoadAll();
  };
  ACT.gbpPick = function (el) { gbpOpenLocation(el.dataset.arg); };
  ACT.gbpSendToggle = function (el) { gbpState().send[el.dataset.arg] = !!el.checked; render(); };
  ACT.gbpPush = function () {
    if (!need('settings', 'Only the owner or a manager can change the Google listing.')) return;
    var g = gbpState();
    var fields = KiroGBP.compare(S.settings.shop, g.loc).filter(function (r) { return !r.same && r.send && g.send[r.key]; }).map(function (r) { return r.key; });
    var patch;
    try { patch = KiroGBP.patchFor(S.settings.shop, fields); } catch (e) { return gbpFail(e); }
    g.busy = 'Sending to Google…'; g.err = ''; render();
    g.api.update(g.loc.name, patch).then(function (loc) {
      g.loc = loc; g.busy = '';
      if (g.mode === 'live') persist([auditOp('Google listing updated', fields.join(', '))]);
      render(); toast(g.mode === 'sample' ? 'Sample listing updated. Nothing was sent to Google.' : 'Sent to Google. It can take a few minutes to show.');
    }).catch(gbpFail);
  };
  ACT.gbpAddLink = function () {
    if (!need('settings', 'Only the owner or a manager can change the Google listing.')) return;
    var g = gbpState();
    g.busy = 'Adding the link…'; g.err = ''; render();
    g.api.addLink(g.loc.name, g.linkUrl, g.linkType).then(function () { return g.api.links(g.loc.name); }).then(function (l) {
      g.links = l; g.busy = ''; g.linkUrl = '';
      if (g.mode === 'live') persist([auditOp('Google ordering link added', g.linkType)]);
      render(); toast(g.mode === 'sample' ? 'Sample link added. Nothing was sent to Google.' : 'Link added on Google.');
    }).catch(gbpFail);
  };
  ACT.gbpReplyOpen = function (el) {
    var g = gbpState(), r = (g.reviews.list || []).filter(function (x) { return x.name === el.dataset.arg; })[0];
    g.replyOpen = el.dataset.arg; g.replyText = r ? r.reply : ''; render();
    var t = document.getElementById('gbp-reply-text'); if (t && kbAuto(t)) t.focus();
  };
  ACT.gbpReplyCancel = function () { var g = gbpState(); g.replyOpen = null; g.replyText = ''; render(); };
  ACT.gbpReplySend = function (el) {
    if (!need('settings', 'Only the owner or a manager can reply to reviews.')) return;
    var g = gbpState();
    g.busy = 'Sending your reply…'; g.err = ''; render();
    g.api.reply(el.dataset.arg, g.replyText).then(function () { return g.api.reviews(g.account, g.loc.name); }).then(function (rv) {
      g.reviews = rv; g.replyOpen = null; g.replyText = ''; g.busy = '';
      if (g.mode === 'live') persist([auditOp('Google review answered', '')]);
      render(); toast(g.mode === 'sample' ? 'Sample reply saved. Nothing was sent to Google.' : 'Reply posted on Google.');
    }).catch(gbpFail);
  };
  ACT.gbpDisconnect = function () {
    var g = gbpState();
    if (g.mode === 'live') { KiroGBP.signOut(g.token); var saved = gbpSaved(); delete saved.account; delete saved.location; delete saved.title; persist([kvOp('settings'), auditOp('Google Business Profile disconnected', '')]); }
    UI.gbp = null; render();
  };
  ACT.gbpOpen = function () { go('google'); };
  ACT.channelEdit = function (el) { openSheet('channel', { id: el.dataset.arg }); };
  SHEETS.channel = function (a) {
    var chs = onlineChannels(), c = chs.filter(function (x) { return x.id === a.id; })[0] || chs[0];
    var ch = (S.channels && S.channels[c.id]) || {};
    return { autofocus: true, title: esc(c.name), body: '<form class="form" data-submit="channel" novalidate>' +
      '<p class="t2" style="margin:0">' + esc(c.hint) + '. Paste the link the platform gave you.</p>' +
      field('ch-link', 'API link (https address)', '<input class="input" id="ch-link" type="url" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" value="' + esc(ch.apiLink || '') + '" placeholder="https://">', 'Only the link. Passwords and secret keys are added on the server later, never in this app.') +
      field('ch-outlet', 'Outlet or store ID (optional)', '<input class="input" id="ch-outlet" maxlength="40" autocapitalize="off" value="' + esc(ch.outletId || '') + '">') +
      '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" type="submit">Save link</button></form>' };
  };
  SUB.channel = function (form) {
    var id = UI.sheet.args.id;
    var link = form.querySelector('#ch-link').value.trim();
    var outlet = form.querySelector('#ch-outlet').value.trim();
    showErr('ch-link', '');
    if (!/^https:\/\/[^\s]+\.[^\s]+$/i.test(link)) return showErr('ch-link', 'Paste a link that starts with https://');
    if (outlet && !/^[A-Za-z0-9_-]{1,40}$/.test(outlet)) return showErr('ch-outlet', 'Use letters, numbers, - or _ only.');
    S.channels = S.channels || {};
    S.channels[id] = { apiLink: link, outletId: outlet, savedAt: nowIso() };
    persist([kvOp('channels'), auditOp('Platform link saved', channelName(id) + ' (waiting for approval)')]);
    closeSheet(true);
    render();
    toast(channelName(id) + ' link saved. It stays waiting for approval until the platform confirms it.');
  };

  // A test order, so the screens and kitchen can be practised before a real platform is connected.
  ACT.onlineTest = function () {
    S.online = S.online || [];
    var n = S.online.length + 1;
    S.online.push({ id: uid(), source: 'zomato', sourceOrderId: 'T' + String(n).padStart(4, '0'), at: nowIso(), status: 'new',
      items: [{ name: 'Masala dosa', qty: 1, unitPricePaise: 7000 }, { name: 'Filter coffee', qty: 1, unitPricePaise: 2500 }], reason: '', orderId: null });
    persist([kvOp('online'), auditOp('Test online order added', 'training only')]);
    render();
    toast('Test order added. Accept it to send it to the kitchen.');
  };
  function findOnline(id) { return (S.online || []).filter(function (x) { return x.id === id; })[0] || null; }
  ACT.onlineAccept = function (el) {
    if (!need('sell', 'You cannot accept orders.')) return;
    var x = findOnline(el.dataset.arg);
    if (!x || x.status !== 'new') return;
    var o = newOrder('delivery', null);
    o.platform = x.source; o.platformOrderId = x.sourceOrderId;
    o.customer = { name: channelName(x.source) + ' customer', phone: '' };
    x.items.forEach(function (it) {
      o.lines.push({ id: uid(), itemId: null, name: it.name, variant: '', foodType: 'veg', hsn: '996331', unitPricePaise: it.unitPricePaise,
        unit: 'pc', addons: [], qty: it.qty, taxRateId: 'gst5', taxRateName: 'GST 5%', taxComponents: [{ code: 'CGST', bp: 250 }, { code: 'SGST', bp: 250 }], note: '', kotNo: null, addedAt: nowIso() });
    });
    var kot = sendKot(o);
    x.status = 'accepted'; x.orderId = o.id;
    persist([kvOp('online'), auditOp('Online order accepted', channelName(x.source) + ' #' + x.sourceOrderId)]);
    render();
    toast('Accepted. KOT ' + (kot ? kot.no : '') + ' sent to the kitchen.');
  };
  ACT.onlineReject = function (el) {
    if (!need('sell', 'You cannot reject orders.')) return;
    var x = findOnline(el.dataset.arg);
    if (!x) return;
    openSheet('reason', { title: 'Reject this order?', text: channelName(x.source) + ' #' + x.sourceOrderId + ' will be marked rejected. Say why, for your records.', button: 'Reject order', danger: true,
      quick: ['Item out of stock', 'Outside delivery area', 'Kitchen too busy'], onDone: function (reason) {
        x.status = 'rejected'; x.reason = reason;
        persist([kvOp('online'), auditOp('Online order rejected', channelName(x.source) + ' #' + x.sourceOrderId + '. Reason: ' + reason)]);
        render();
      } });
  };
  ACT.onlinePack = function (el) {
    var x = findOnline(el.dataset.arg);
    if (!x || x.status !== 'accepted') return;
    x.status = 'packed';
    persist([kvOp('online')]);
    render();
  };
  ACT.onlineHandover = function (el) {
    if (!need('collect', 'Only a cashier or manager can close an online order.')) return;
    var x = findOnline(el.dataset.arg);
    if (!x || x.status !== 'packed') return;
    var o = getOrder(x.orderId);
    if (!o) return toast('This order is no longer on this device.');
    var due = E.paymentState(billOf(o).total, o.payments).due;
    recordPayment(o, 'platform', due, { ref: '#' + x.sourceOrderId }).then(function () {
      x.status = 'handed';
      persist([kvOp('online')]);
      render();
      toast('Handed over. The sale is recorded as paid on ' + channelName(x.source) + '.');
    }, function (e) { toast(e.message || 'Could not record this order.'); });
  };
