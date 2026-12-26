  // ---------- Screen layout by device (owner 21 Dec 2026) ----------
  // Automatic: phones get the phone layout, tablets the tablet layout, computers the computer layout, and turning the
  // device or changing the window size never switches it. A person can fix one layout for this device (kept on this
  // device only, so every phone, tablet and computer in the shop keeps its own).
  var LAYOUTS = [['', 'Automatic', 'Phones get the phone layout; tablets and computers the computer layout'], ['phone', 'Phone', 'Bottom bar, one column, big buttons'], ['tablet', 'Tablet (old)', 'Bottom bar, wider pages'], ['desk', 'Computer', 'Left list, top bar, wide pages']];
  function layoutWord(f) { return ({ phone: 'Phone layout', tablet: 'Tablet layout', desk: 'Computer layout' })[f] || 'Automatic'; }
  ACT.layoutAsk = function () { openSheet('layoutPick', {}); };
  SHEETS.layoutPick = function () {
    var KL = window.__kiroLayout, cur = KL ? KL.chosen() : '', auto = KL ? KL.auto() : '';
    return { title: 'Screen layout', body: '<div class="form"><p class="t2" style="margin:0">This device looks like a <b>' + esc(layoutWord(auto).replace(' layout', '').toLowerCase()) + '</b>. The layout stays the same when you turn it or change the window size.</p>' +
      '<div class="zs">' + LAYOUTS.map(function (l) {
        var on = cur === l[0];
        return '<button type="button" class="zs-row zs-btn lay-opt' + (on ? ' on' : '') + '" data-act="layoutSet" data-arg="' + l[0] + '" role="radio" aria-checked="' + on + '"><span class="zs-tx"><span class="zs-t">' + l[1] + (l[0] === '' ? ' (' + esc(layoutWord(auto).toLowerCase()) + ')' : '') + '</span><span class="zs-s">' + l[2] + '</span></span><span class="zs-r">' + (on ? '✓' : '') + '</span></button>';
      }).join('') + '</div><p class="t2" style="margin:0">Saved on this device only.</p></div>' };
  };
  ACT.layoutSet = function (el) {
    var v = el.dataset.arg || '';
    if (window.__kiroLayout) window.__kiroLayout.set(v);
    if (typeof devApply === 'function') devApply();
    closeSheet(true); UI.profileOpen = false;
    toast(v ? layoutWord(v) + ' on this device.' : 'Automatic layout: ' + layoutWord(window.__kiroLayout ? window.__kiroLayout.family() : '').toLowerCase() + '.');
    render();
  };
  if (typeof TL_OK_ACTS !== 'undefined') TL_OK_ACTS.push('layoutAsk', 'layoutSet');
