(function () {
  // Stand-in for Supabase: OTP codes, my_shop and claim_licence, the way kiro-database 0019 answers.
  var calls = window.__calls = [];
  var LIC = 'MHQCZP9NMP66633N', session = null;
  var already = /alreadyowner/.test(location.search), noPhone = /nophone/.test(location.search);
  window.supabase = { createClient: function () {
    return {
      auth: {
        getSession: function () { return Promise.resolve({ data: { session: session } }); },
        signInWithOtp: function (a) { calls.push(['otp', a]);
          if (a.phone && noPhone) return Promise.resolve({ data: {}, error: { message: 'Unsupported phone provider' } });
          return Promise.resolve({ data: {}, error: null }); },
        verifyOtp: function (a) { calls.push(['verify', a]);
          if (a.token !== '12345678') return Promise.resolve({ data: {}, error: { message: 'Token has expired or is invalid' } });
          session = { user: { id: 'u1' } }; return Promise.resolve({ data: { session: session }, error: null }); },
        signOut: function () { calls.push(['signout']); session = null; return Promise.resolve({ error: null }); },
        signInAnonymously: function () { calls.push(['anon']); session = { user: { id: 'anon1' } }; return Promise.resolve({ data: { session: session }, error: null }); }
      },
      rpc: function (n, a) { calls.push([n, a]);
        if (n === 'my_shop') return Promise.resolve({ data: already ? { company: { id: 'c1', name: 'zazu', shop_no: 'KR-IN-00001' }, role: 'owner' } : null, error: null });
        if (n === 'claim_licence') {
          if (a.p_licence === 'ZZZZZZZZZZZZZZZZ') return Promise.resolve({ data: { ok: false, error: 'bad_licence: this licence number was not found. Check it with KIRO' }, error: null });
          if (a.p_licence === 'WWWWWWWWWWWWWWWW') return Promise.resolve({ data: { ok: false, error: 'wrong_login: this licence is for another mobile number or email. Log in with the one you gave KIRO' }, error: null });
          if (a.p_licence !== LIC) return Promise.resolve({ data: { ok: false, error: 'bad_licence: x' }, error: null });
          return Promise.resolve({ data: { ok: true, company_id: 'c1', shop_no: 'KR-IN-00001', staff_id: 's1', name: 'Meena', role: 'owner' }, error: null });
        }
        return Promise.resolve({ data: null, error: { message: 'unknown' } }); },
      from: function () { var q = { select: function () { return q; }, eq: function () { return q; }, single: function () { return Promise.resolve({ data: { name: 'zazu', country_code: 'IN', outlet_type: 'cafe', shop_no: 'KR-IN-00001' }, error: null }); } }; return q; }
    };
  } };
})();
