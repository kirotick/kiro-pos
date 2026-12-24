(function () {
  var calls = window.__calls = [], good = 'KIRO1:KR-IN-00007:AbCdEfGhIjKlMnOpQrStUvWxYz012345', kit = 'KIRO1:KR-IN-00007:KitchenKitchenKitchenKitchen1234', used = {};
  window.supabase = { createClient: function () {
    var session = null;
    return {
      auth: { getSession: function () { return Promise.resolve({ data: { session: session } }); },
        signInAnonymously: function () { calls.push(['anon']); session = { user: { id: 'anon1' } }; return Promise.resolve({ data: { session: session }, error: null }); } },
      rpc: function (n, a) { calls.push([n, a]);
        if (n !== 'claim_device_invite') return Promise.resolve({ data: null, error: { message: 'unknown' } });
        if (used[a.p_qr] || (a.p_qr !== good && a.p_qr !== kit)) return Promise.resolve({ data: { ok: false, error: 'invalid_qr: this QR has expired or was already used. Ask KIRO for a new one' }, error: null });
        used[a.p_qr] = 1;
        return Promise.resolve({ data: { ok: true, company_id: 'c7', shop_no: 'KR-IN-00007', staff_id: 's7', name: a.p_qr === good ? 'Meena' : 'Kitchen tablet', role: a.p_qr === good ? 'owner' : 'kitchen' }, error: null }); },
      from: function () { var q = { select: function () { return q; }, eq: function () { return q; }, single: function () { return Promise.resolve({ data: { name: 'Dosa Point', country_code: 'IN', outlet_type: 'cafe', shop_no: 'KR-IN-00007' }, error: null }); } }; return q; }
    };
  } };
})();
