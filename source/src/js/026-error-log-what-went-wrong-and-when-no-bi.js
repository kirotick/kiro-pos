  // ---------- error log: what went wrong and when. No bill, customer or phone data is stored. ----------
  UI.errors = [];
  function logError(where, err) {
    var msg = String(err && (err.message || err) || 'Unknown error').slice(0, 200);
    UI.errors.unshift({ at: nowIso(), where: where, message: msg });
    UI.errors = UI.errors.slice(0, 50);
    persist([{ store: 'kv', key: 'errors', value: UI.errors }]);
  }
  window.addEventListener('error', function (ev) { logError('screen', ev.error || ev.message); });
  window.addEventListener('unhandledrejection', function (ev) { logError('background', ev.reason); });
  SCREENS.errors = function () {
    setTop('surface');
    var list = UI.errors.map(function (e) {
      return '<div class="li" style="align-items:flex-start"><span class="grow"><span class="t1">' + esc(e.message) + '</span><span class="t2">' + fmtDate(e.at) + ', ' + fmtTime(e.at) + ' · ' + esc(e.where) + '</span></span></div>';
    }).join('');
    return '<div class="screen">' + banner() +
      '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Error log</h1></div>' +
      '<div class="content">' + (list ? '<div class="panel">' + list + '</div><button class="btn btn-soft block" data-act="errorsClear">Clear the log</button>'
        : '<p class="empty">No errors recorded on this device.</p>') +
      '<p class="hint">Only the message and the time are kept, so you can share them with support. Bill and customer details are never written here.</p></div></div>';
  };
  ACT.errorsClear = function () { UI.errors = []; persist([{ store: 'kv', key: 'errors', value: [] }]); render(); toast('Error log cleared.'); };
