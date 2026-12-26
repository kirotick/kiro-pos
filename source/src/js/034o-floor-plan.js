  // ---------- Tables as a floor plan on computers and tablets (owner 26 Dec 2026, from a floor-plan picture) ----------
  // Same Tables screen, same actions (open a table, join tables, edit tables); only the drawing changes: each table is
  // seen from above with its chairs (half on each side, by its seats), tables for six or more are long, free tables
  // are plain, eating tables are soft orange with the amount and minutes, bill printed is strong orange. A free table
  // booked in the next three hours shows "Booked 8:30 pm". The floor tabs sit at the bottom of the page.
  var tablesScreenFp = SCREENS.tables;
  SCREENS.tables = function () {
    var html = tablesScreenFp.apply(this, arguments);
    if (!(typeof isDesk === 'function' && isDesk())) return html;
    var byId = {}; S.tables.forEach(function (t) { byId[t.id] = t; });
    var chairs = function (n, side) { var s = ''; for (var i = 0; i < n; i++) s += '<i></i>'; return '<span class="fp-ch ' + side + '" aria-hidden="true">' + s + '</span>'; };
    html = html.replace(/<button class="ttile([^"]*)"([^>]*?)data-arg="([^"]+)"([^>]*)>([\s\S]*?)<\/button>/g, function (m, cls, a1, id, a2, inner) {
      var t = byId[id]; if (!t) return m;
      var seats = Math.max(1, Math.min(12, +t.seats || 2)), top = Math.ceil(seats / 2), bot = seats - top;
      var soon = /\bfree\b/.test(cls) && typeof resvSoon === 'function' ? resvSoon(id) : null;
      var tag = soon ? '<span class="fp-bk">' + ic('calendar', 12, 2.4) + 'Booked ' + esc(rvTime12(soon.time)) + '</span>' : '';
      var label = soon ? a2.replace(/aria-label="([^"]*)"/, function (x, l) { return 'aria-label="' + l + ', booked at ' + esc(rvTime12(soon.time)) + ' for ' + esc(soon.name) + '"'; }) : a2;
      return '<button class="ttile fp' + cls + (seats >= 6 ? ' fp-wide' : '') + (soon ? ' fp-soon' : '') + '"' + a1 + 'data-arg="' + id + '"' + label + '>' +
        chairs(top, 't') + '<span class="fp-top">' + inner + tag + '</span>' + chairs(bot, 'b') + '</button>';
    });
    return html.replace(/^<div class="screen( tp-screen)?">/, function (m, tp) { return '<div class="screen' + (tp || '') + ' fp-on">'; });
  };
