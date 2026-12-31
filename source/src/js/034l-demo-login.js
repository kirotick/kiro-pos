  // ---------- Try a demo (owner request 26 Dec 2026; server: kiro-database 0023) ----------
  // The KIRO team makes a demo in the founder portal and gives a username (demo1234) and one password. On the Welcome
  // screen, "Try a demo" signs in with them. The server says whether it is a live demo; then this device joins the demo
  // shop like an owner's login does, and setup opens with the shop name filled in. A demo has every Pro feature, can
  // never take real money (the server refuses payment accounts for it), and stops when the KIRO team ends it.
  var DEMO = { busy: false, msg: '', user: '' };
  function demoUser(v) { var u = String(v || '').toLowerCase().replace(/\s+/g, ''); return /^demo[0-9]{4,6}$/.test(u) ? u : ''; }
  var welcomeDemo = SCREENS.welcome;
  SCREENS.welcome = function () {
    var h = welcomeDemo();
    if (UI.screen !== 'welcome' || h.indexOf('data-act="welcomeHave"') < 0) return h;
    return h.replace(/(<button type="button" class="wc-have" data-act="welcomeHave">[^<]*<\/button>)/,
      '$1<button type="button" class="wc-have" data-act="demoOpen">Try a demo</button>');
  };
  ACT.demoOpen = function () { DEMO.msg = ''; go('demoLogin'); };
  SCREENS.demoLogin = function () {
    setTop('brand');
    return '<div class="screen auth-screen"><div class="auth"><section class="auth-form">' +
      '<div class="auth-head"><button type="button" class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1 tabindex="-1">Try a demo</h1>' +
      '<p class="t2">Type the demo username and password the KIRO team gave you. It is a practice shop with every feature: no real money.</p></div>' +
      '<form class="form" data-submit="demoLogin" novalidate>' +
      field('demo-user', 'Demo username', '<input class="input" id="demo-user" autocomplete="username" autocapitalize="off" spellcheck="false" maxlength="12" placeholder="demo1234" value="' + esc(DEMO.user) + '">') +
      field('demo-pass', 'Password', '<input class="input" id="demo-pass" type="password" autocomplete="current-password" maxlength="40" autocapitalize="characters" spellcheck="false">') +
      '<span class="err" id="demo-err" role="alert">' + esc(DEMO.msg) + '</span>' +
      '<button class="btn btn-primary block" type="submit"' + (DEMO.busy ? ' disabled' : '') + '>' + (DEMO.busy ? 'Opening the demo…' : 'Open the demo') + '</button>' +
      '<p class="t2" style="margin:0">No demo login? Ask the KIRO team, or go back and tap <b>Create a new business</b>.</p></form></section></div></div>';
  };
  function demoFail(m) { DEMO.busy = false; DEMO.msg = m; render(); }
  SUB.demoLogin = function (form) {
    if (DEMO.busy) return;
    DEMO.user = form.querySelector('#demo-user').value.trim();   // kept when the screen redraws after a mistake
    var u = demoUser(DEMO.user), pw = form.querySelector('#demo-pass').value.trim().toUpperCase();
    if (!u) return demoFail('A demo username looks like demo1234.');
    if (!pw) return demoFail('Type the password.');
    DEMO.busy = true; DEMO.msg = ''; render();
    var client, st;
    ownClient().then(function (c) { client = c; return c.auth.signInWithPassword({ email: u + '@demo.kirobill.com', password: pw }); }).then(function (r) {
      if (r.error) throw new Error(/fetch|network/i.test(r.error.message) ? 'No internet. Connect and try again.' : 'The demo username or password is wrong.');
      return client.rpc('my_login_status');
    }).then(function (r) {
      st = (r && r.data) || {};
      if (st.kind !== 'demo') { client.auth.signOut({ scope: 'local' }); throw new Error('This is not a demo login.'); }
      if (st.ended) { client.auth.signOut({ scope: 'local' }); throw new Error('This demo has ended. Ask the KIRO team for a new one.'); }
      return client.rpc('my_shop');
    }).then(function (r) {
      var d = r && r.data;
      if (!d || !d.company || !d.company.id) throw new Error('The demo shop was not found. Ask the KIRO team.');
      DEMO.busy = false;
      setTimeout(function () { toast('This is a demo until ' + fmtDate(st.expires_at) + '. Tick "Add a sample menu" to try billing at once.'); }, 1200);
      return ownFinish(client, { company_id: d.company.id, shop_no: d.company.shop_no, role: d.role || 'owner', name: 'Demo owner', staff_id: null });
    }).catch(function (e) { demoFail(e.message); });
  };
