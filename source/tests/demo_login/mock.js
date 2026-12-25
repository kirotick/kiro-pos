(function () {
  // Stand-in for Supabase for "Try a demo": password sign-in, my_login_status and my_shop, the way kiro-database 0023 answers.
  var calls = window.__calls = [];
  var session = null, ended = /ended/.test(location.search), notDemo = /notdemo/.test(location.search);
  window.supabase = { createClient: function () {
    return {
      auth: {
        getSession: function () { return Promise.resolve({ data: { session: session } }); },
        signInWithPassword: function (a) { calls.push(['signin', { email: a.email, password: a.password }]);
          if (a.password !== 'K7QX-M2PA-9RTD') return Promise.resolve({ data: {}, error: { message: 'Invalid login credentials' } });
          session = { user: { id: 'demo-u' } }; return Promise.resolve({ data: { session: session }, error: null }); },
        signOut: function () { calls.push(['signout']); session = null; return Promise.resolve({ error: null }); }
      },
      rpc: function (n, a) { calls.push([n, a]);
        if (n === 'my_login_status') return Promise.resolve({ data: notDemo ? { kind: 'team' } : { kind: 'demo', username: 'demo4821', company_id: 'd1', expires_at: '2027-01-02T10:00:00Z', ended: ended }, error: null });
        if (n === 'my_shop') return Promise.resolve({ data: { company: { id: 'd1', name: 'Meena Tiffins', shop_no: 'KR-IN-00042' }, role: 'owner' }, error: null });
        return Promise.resolve({ data: null, error: { message: 'unknown' } }); },
      from: function () { var q = { select: function () { return q; }, eq: function () { return q; }, single: function () { return Promise.resolve({ data: { name: 'Meena Tiffins', country_code: 'IN', outlet_type: 'restaurant', shop_no: 'KR-IN-00042' }, error: null }); } }; return q; }
    };
  } };
})();
