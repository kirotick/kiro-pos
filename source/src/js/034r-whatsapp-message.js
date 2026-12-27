  // ---------- Bill design: each outlet's WhatsApp message (owner 27 Dec 2026) ----------
  // Loads after 033x (Bill design) so it adds to the finished screen. The message itself is used in 033r (billWaMsg).
  var billDesignWa = SCREENS.billDesign;
  SCREENS.billDesign = function () {
    var h = billDesignWa();
    if (!can('settings')) return h;
    var br = typeof curBranch === 'function' ? curBranch() : null, key = (br && br.id) || 'main', cur = (S.settings.waMsg || {})[key] || '';
    var f = sgHead('WhatsApp message' + (typeof multiBranch === 'function' && multiBranch() && br ? ' \u00b7 ' + esc(br.name) : '')) +
      '<div class="field bd-tf"><label for="wa-msg">Sent with every bill on WhatsApp</label><textarea class="input" id="wa-msg" rows="3" maxlength="300" data-wamsg="' + esc(key) + '" placeholder="' + esc(WA_DEFAULT) + '">' + esc(cur) + '</textarea>' +
      '<span class="zs-f">Words in curly brackets fill in by themselves: {shop}, {outlet}, {bill}, {amount}, {name}. Empty = the message shown in grey.</span></div>';
    return h.replace('<p class="zs-f">The thank-you line is in Business details.', f + '<p class="zs-f">The thank-you line is in Business details.');
  };
  var waMsgT = null;
  document.addEventListener('input', function (e) {
    var t = e.target; if (!t || !t.dataset || !t.dataset.wamsg || !can('settings')) return;
    var m = S.settings.waMsg = S.settings.waMsg || {}; m[t.dataset.wamsg] = t.value.slice(0, 300);
    clearTimeout(waMsgT); waMsgT = setTimeout(function () { persist([kvOp('settings'), auditOp('WhatsApp bill message changed', (m[t.dataset.wamsg] || '').slice(0, 80))]); }, 600);
  });
