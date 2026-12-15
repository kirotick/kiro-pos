  // ---------- colours: Cash and UPI on the home screen ----------
  var COLOUR_PRESETS = [
    ['#6E6E73', 'Charcoal'], ['#2E9E5B', 'Green'], ['#3A7BD5', 'Blue'], ['#8A4FBF', 'Purple'],
    ['#C0392B', 'Red'], ['#D65A8E', 'Pink'], ['#2C3E50', 'Slate'], ['#7F8C8D', 'Grey'],
    ['#F3E7D3', 'Gold'], ['#E8833A', 'Orange'], ['#FFFFFF', 'White']
  ];
  var COLOUR_DEFAULT = { cash: '#6E6E73', upi: '#F3E7D3', card: '#3A7BD5' };
  SCREENS.colours = function () {
    setTop('surface');
    var look = (S.settings && S.settings.look) || {};
    var block = function (key, label) {
      var cur = look[key] || COLOUR_DEFAULT[key];
      return '<section style="display:flex;flex-direction:column;gap:10px"><h2 class="h2">' + label + '</h2>' +
        '<div class="qchips" role="group" aria-label="' + label + ' colour">' + COLOUR_PRESETS.map(function (c) {
          return '<button class="chip" data-act="colourSet" data-arg="' + key + '|' + c[0] + '" aria-pressed="' + (cur.toLowerCase() === c[0].toLowerCase()) + '" aria-label="' + label + ': ' + c[1] + '" style="display:flex;align-items:center;gap:8px"><span aria-hidden="true" style="width:16px;height:16px;border-radius:5px;background:' + c[0] + ';display:inline-block"></span>' + c[1] + '</button>';
        }).join('') + '</div></section>';
    };
    return '<div class="screen">' + banner() +
      '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Colours</h1></div>' +
      '<div class="content">' +
      '<div class="card"><span class="t2">Preview on the home screen</span><div class="splitbar" aria-hidden="true" style="height:12px">' +
      '<span style="flex:3 1 0;background:' + (look.upi || COLOUR_DEFAULT.upi) + '"></span><span style="flex:2 1 0;background:' + (look.cash || COLOUR_DEFAULT.cash) + '"></span><span style="flex:1 1 0;background:' + (look.card || COLOUR_DEFAULT.card) + '"></span></div>' +
      '<span class="t2">UPI, Cash and Card</span></div>' +
      block('cash', 'Cash colour') + block('upi', 'UPI colour') + block('card', 'Card colour') +
      '<section style="display:flex;flex-direction:column;gap:10px"><h2 class="h2">Button and text size</h2>' +
      '<div class="seg" role="group" aria-label="Button and text size">' + [['small', 'Small'], ['standard', 'Standard'], ['large', 'Large']].map(function (z) {
        var cur = look.size || 'standard';
        return '<button data-act="sizeSet" data-arg="' + z[0] + '" aria-pressed="' + (cur === z[0]) + '">' + z[1] + '</button>';
      }).join('') + '</div>' +
      '<p class="hint">Large makes the top buttons (like Close day), the action buttons and the text bigger. Small fits more on screen. Standard is the default.</p></section>' +
      '<button class="btn btn-soft block" data-act="colourReset">Reset to the standard colours</button>' +
      '<p class="hint">These colours only change the home screen bar and legend. Text, buttons and warnings keep their own colours so they stay easy to read.</p>' +
      '</div></div>' + navHtml('');
  };
  ACT.colourSet = function (el) {
    var parts = el.dataset.arg.split('|');
    if (!/^[a-z]+$/.test(parts[0]) || ['cash', 'upi', 'card'].indexOf(parts[0]) < 0 || !/^#[0-9A-Fa-f]{6}$/.test(parts[1])) return;
    S.settings.look = S.settings.look || {};
    S.settings.look[parts[0]] = parts[1];
    persist([kvOp('settings'), auditOp('Home colour changed', parts[0] + ' to ' + parts[1])]);
    applyTheme();
    render();
  };
  ACT.sizeSet = function (el) {
    var z = el.dataset.arg;
    if (['small', 'standard', 'large'].indexOf(z) < 0) return;
    S.settings.look = S.settings.look || {};
    if (z === 'standard') delete S.settings.look.size; else S.settings.look.size = z;
    persist([kvOp('settings'), auditOp('Button and text size changed', z)]);
    applyTheme();
    render();
  };
  ACT.colourReset = function () {
    delete S.settings.look;
    persist([kvOp('settings'), auditOp('Colours and size reset', '')]);
    applyTheme();
    render();
    toast('Standard colours restored.');
  };

  ACT.moreGroup = function (el) {
    var g = el.dataset.arg || null, target = g ? 'moreGroup' : 'more';
    if (UI.screen !== target || UI.moreGroup !== g) UI.history = (UI.history || []).concat([{ screen: UI.screen, moreGroup: UI.moreGroup, scroll: saveScroll() }]).slice(-30);
    UI.moreGroup = g;
    go(target, { noBack: true });
  };