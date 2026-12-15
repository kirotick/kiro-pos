  // ---------- online orders: platform portal, API link slots, kitchen and billing ----------
  var CHANNELS = [
    { id: 'zomato', name: 'Zomato', hint: 'Zomato POS partner link' },
    { id: 'swiggy', name: 'Swiggy', hint: 'Swiggy partner link' },
    { id: 'website', name: 'Your own website', hint: 'Your ordering page link' },
    { id: 'middleware', name: 'UrbanPiper or another partner', hint: 'Partner link, if you use one' }
  ];
  function channelName(id) { var c = CHANNELS.filter(function (x) { return x.id === id; })[0]; return c ? c.name : partnerName(id); }
  function channelStatus(id) {
    var ch = S.channels && S.channels[id];
    return ch && ch.apiLink ? 'Link saved, waiting for approval' : 'Not connected';
  }
  var ONLINE_NEXT = { accepted: 'Mark packed', packed: 'Handed over' };

  SCREENS.online = function () {
    setTop('surface');
    var chCards = CHANNELS.map(function (c) {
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
      '<p class="hint" style="margin:0">Until Zomato, Swiggy and others connect to KIRO, enter their orders here by hand. They go to the kitchen and count in your sales.</p>' +
      (rows ? '<div class="panel">' + rows + '</div>' : '<p class="empty">No online orders right now.</p>') + '</section>' +
      '<section style="display:flex;flex-direction:column;gap:10px"><h2 class="h2">Where orders come from</h2><div class="panel">' + chCards + '</div>' +
      '<p class="hint">Connect a platform by pasting its partner link here. KIRO only marks a platform as connected after the platform approves it and a test order comes through. Never paste a password or secret key here.</p>' +
      '<button class="btn btn-soft block" data-act="onlineTest">Add a test order (for training, not a real sale)</button></section>' +
      '</div></div>';
  };
