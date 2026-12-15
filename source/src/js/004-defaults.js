  // ---------- defaults ----------
  var DEFAULT_TAX = [
    { id: 'none', name: 'No GST', components: [] },
    { id: 'gst5', name: 'GST 5%', components: [{ code: 'CGST', bp: 250 }, { code: 'SGST', bp: 250 }] },
    { id: 'gst18', name: 'GST 18%', components: [{ code: 'CGST', bp: 900 }, { code: 'SGST', bp: 900 }] }
  ];
  function defaultSettings(name, upi, cc, cur) {
    cc = COUNTRY[cc] ? cc : 'IN';
    var c = COUNTRY[cc], india = cc === 'IN';
    return {
      v: 1,
      country: cc, tz: c.tz, locale: c.locale,
      shop: { name: name, legalName: '', address: '', phone: '', gstin: '', fssai: '', currency: cur || c.cur },
      tax: { regime: 'regular', pricesIncludeTax: india ? false : c.incl, roundToRupee: india, serviceChargeBp: 0, serviceChargeTaxRateId: india ? 'gst5' : defaultRateId(cc), cashierDiscountLimitBp: 500, largeBillBp: india ? 40 : 0, largeBillAbovePaise: 200000, convFee04: !india },
      pay: { upiId: upi || '', payeeName: name },
      device: { name: 'Counter 1', series: 'A1' },
      print: { width: 80, footer: 'Thank you! Please visit again.' },
      pin: { hash: null, salt: uid() },
      theme: 'auto',
      createdAt: nowIso()
    };
  }
  // Sample menu outside India: a small café menu in the shop's own currency (prices are examples).
  function sampleDataGlobal(rateId) {
    var it = function (id, cat, name, minor, type) { return { id: id, categoryId: cat, name: name, code: '', foodType: type, pricePaise: minor, taxRateId: rateId, hsn: '996331', soldBy: 'unit', variants: [], addons: [], inStock: true, active: true }; };
    var d = sampleData();
    d.categories = [{ id: 'c-drinks', name: 'Drinks', sort: 1 }, { id: 'c-food', name: 'Food', sort: 2 }, { id: 'c-sweets', name: 'Desserts', sort: 3 }];
    d.items = [it('g-espresso', 'c-drinks', 'Espresso', 300, 'veg'), it('g-latte', 'c-drinks', 'Latte', 420, 'veg'), it('g-tea', 'c-drinks', 'Tea', 280, 'veg'),
      it('g-juice', 'c-drinks', 'Orange juice', 450, 'veg'), it('g-croissant', 'c-food', 'Croissant', 320, 'veg'), it('g-sandwich', 'c-food', 'Chicken sandwich', 750, 'nonveg'),
      it('g-salad', 'c-food', 'Garden salad', 850, 'veg'), it('g-burger', 'c-food', 'Beef burger', 1250, 'nonveg'), it('g-cake', 'c-sweets', 'Chocolate cake', 550, 'veg'), it('g-cookie', 'c-sweets', 'Cookie', 250, 'veg')];
    return d;
  }
  function sampleData() {
    var cat = function (id, name, sort) { return { id: id, name: name, sort: sort }; };
    var item = function (id, cat, name, rupees, type, extra) {
      return Object.assign({ id: id, categoryId: cat, name: name, code: '', foodType: type, pricePaise: rupees * 100, taxRateId: 'gst5', hsn: '996331', soldBy: 'unit', variants: [], addons: [], inStock: true, active: true }, extra || {});
    };
    var tables = [];
    [['T1', 2], ['T2', 4], ['T3', 4], ['T4', 6], ['T5', 6], ['T6', 4], ['T7', 2], ['T8', 4]].forEach(function (t, i) { tables.push({ id: 'tb-h' + (i + 1), areaId: 'ar-hall', name: t[0], seats: t[1] }); });
    [['AC1', 4], ['AC2', 4], ['AC3', 6], ['AC4', 2]].forEach(function (t, i) { tables.push({ id: 'tb-ac' + (i + 1), areaId: 'ar-ac', name: t[0], seats: t[1] }); });
    [['O1', 4], ['O2', 4], ['O3', 2]].forEach(function (t, i) { tables.push({ id: 'tb-o' + (i + 1), areaId: 'ar-out', name: t[0], seats: t[1] }); });
    return {
      // Demo menu from the owner's restaurant card (6 Dec 2026). Prices before GST; 5% GST is added on the bill.
      // Water Bottle has no price on the card: 20 is a placeholder.
      categories: [cat('c-biryani', 'Biryani', 1), cat('c-pulao', 'Pulao', 2), cat('c-friedrice', 'Fried Rice', 3), cat('c-noodles', 'Noodles', 4), cat('c-sambar', 'Sambar Specials', 5), cat('c-curd', 'Curd Specials', 6), cat('c-desserts', 'Desserts', 7), cat('c-drinks', 'Drinks', 8)],
      items: [
        item('i-chicken-dum-biryani', 'c-biryani', "Chicken Dum Biryani", 350, 'nonveg', { code: '101' }),
        item('i-intlo-s-chicken-fry-piece-biryani', 'c-biryani', "Intlo's Chicken Fry Piece Biryani", 350, 'nonveg', { code: '102' }),
        item('i-chicken-boneless-biryani', 'c-biryani', "Chicken Boneless Biryani", 360, 'nonveg', { code: '103' }),
        item('i-intlo-s-pack-up-biryani', 'c-biryani', "Intlo's Pack Up Biryani", 650, 'nonveg', { code: '104' }),
        item('i-fish-biryani', 'c-biryani', "Fish Biryani", 450, 'nonveg', { code: '105' }),
        item('i-intlo-s-prawns-biryani', 'c-biryani', "Intlo's Prawns Biryani", 450, 'nonveg', { code: '106' }),
        item('i-egg-biryani', 'c-biryani', "Egg Biryani", 300, 'egg', { code: '107' }),
        item('i-paneer-biryani', 'c-biryani', "Paneer Biryani", 330, 'veg', { code: '108' }),
        item('i-kaju-paneer-biryani', 'c-biryani', "Kaju Paneer Biryani", 350, 'veg', { code: '109' }),
        item('i-kaju-biryani', 'c-biryani', "Kaju Biryani", 350, 'veg', { code: '110' }),
        item('i-veg-biryani', 'c-biryani', "Veg Biryani", 280, 'veg', { code: '111' }),
        item('i-mushroom-biryani', 'c-biryani', "Mushroom Biryani", 330, 'veg', { code: '112' }),
        item('i-chicken-pulao', 'c-pulao', "Chicken Pulao", 350, 'nonveg', { code: '201' }),
        item('i-gongura-chicken-pulao', 'c-pulao', "Gongura Chicken Pulao", 360, 'nonveg', { code: '202' }),
        item('i-prawns-pulao', 'c-pulao', "Prawns Pulao", 450, 'nonveg', { code: '203' }),
        item('i-gongura-prawns-pulao', 'c-pulao', "Gongura Prawns Pulao", 460, 'nonveg', { code: '204' }),
        item('i-paneer-pulao', 'c-pulao', "Paneer Pulao", 330, 'veg', { code: '205' }),
        item('i-gongura-paneer-pulao', 'c-pulao', "Gongura Paneer Pulao", 340, 'veg', { code: '206' }),
        item('i-veg-pulao', 'c-pulao', "Veg Pulao", 290, 'veg', { code: '207' }),
        item('i-kaju-pulao', 'c-pulao', "Kaju Pulao", 340, 'veg', { code: '208' }),
        item('i-chicken-fried-rice', 'c-friedrice', "Chicken Fried Rice", 300, 'nonveg', { code: '301' }),
        item('i-spl-chicken-fried-rice', 'c-friedrice', "Spl Chicken Fried Rice", 325, 'nonveg', { code: '302' }),
        item('i-chicken-shezwan-fried-rice', 'c-friedrice', "Chicken Shezwan Fried Rice", 325, 'nonveg', { code: '303' }),
        item('i-chicken-singapore-fried-rice', 'c-friedrice', "Chicken Singapore Fried Rice", 310, 'nonveg', { code: '304' }),
        item('i-egg-fried-rice', 'c-friedrice', "Egg Fried Rice", 280, 'egg', { code: '305' }),
        item('i-spl-egg-fried-rice', 'c-friedrice', "Spl Egg Fried Rice", 300, 'egg', { code: '306' }),
        item('i-shezwan-egg-fried-rice', 'c-friedrice', "Shezwan Egg Fried Rice", 300, 'egg', { code: '307' }),
        item('i-singapore-egg-fried-rice', 'c-friedrice', "Singapore Egg Fried Rice", 300, 'egg', { code: '308' }),
        item('i-veg-fried-rice', 'c-friedrice', "Veg Fried Rice", 260, 'veg', { code: '309' }),
        item('i-spl-veg-fried-rice', 'c-friedrice', "Spl Veg Fried Rice", 280, 'veg', { code: '310' }),
        item('i-manchurian-veg-fried-rice', 'c-friedrice', "Manchurian Veg Fried Rice", 300, 'veg', { code: '311' }),
        item('i-shezwan-veg-fried-rice', 'c-friedrice', "Shezwan Veg Fried Rice", 280, 'veg', { code: '312' }),
        item('i-singapore-veg-fried-rice', 'c-friedrice', "Singapore Veg Fried Rice", 280, 'veg', { code: '313' }),
        item('i-chicken-noodles', 'c-noodles', "Chicken Noodles", 290, 'nonveg', { code: '401' }),
        item('i-singapore-chicken-noodles', 'c-noodles', "Singapore Chicken Noodles", 310, 'nonveg', { code: '402' }),
        item('i-shezwan-chicken-noodles', 'c-noodles', "Shezwan Chicken Noodles", 310, 'nonveg', { code: '403' }),
        item('i-egg-noodles', 'c-noodles', "Egg Noodles", 280, 'egg', { code: '404' }),
        item('i-shezwan-egg-noodles', 'c-noodles', "Shezwan Egg Noodles", 290, 'egg', { code: '405' }),
        item('i-veg-noodles', 'c-noodles', "Veg Noodles", 270, 'veg', { code: '406' }),
        item('i-shezwan-veg-noodles', 'c-noodles', "Shezwan Veg Noodles", 280, 'veg', { code: '407' }),
        item('i-singapore-veg-noodles', 'c-noodles', "Singapore Veg Noodles", 280, 'veg', { code: '408' }),
        item('i-sambar-rice-chips', 'c-sambar', "Sambar Rice Chips", 250, 'veg', { code: '501' }),
        item('i-sambar-rice-chicken-65', 'c-sambar', "Sambar Rice Chicken 65", 290, 'nonveg', { code: '502' }),
        item('i-sambar-rice-paneer-65', 'c-sambar', "Sambar Rice Paneer 65", 290, 'veg', { code: '503' }),
        item('i-curd-rice', 'c-curd', "Curd Rice", 160, 'veg', { code: '601' }),
        item('i-curd-rice-chicken-65', 'c-curd', "Curd Rice Chicken 65", 230, 'nonveg', { code: '602' }),
        item('i-curd-rice-paneer-65', 'c-curd', "Curd Rice Paneer 65", 230, 'veg', { code: '603' }),
        item('i-gulab-jamun-vanilla', 'c-desserts', "Gulab Jamun Vanilla", 80, 'veg', { code: '701' }),
        item('i-gulab-jamun-butterscotch', 'c-desserts', "Gulab Jamun Butterscotch", 80, 'veg', { code: '702' }),
        item('i-ice-cream', 'c-desserts', "Ice Cream", 50, 'veg', { code: '703' }),
        item('i-extra-gulab-jamun', 'c-desserts', "Extra Gulab Jamun", 15, 'veg', { code: '704' }),
        item('i-soft-drink', 'c-drinks', "Soft Drink", 40, 'veg', { code: '801' }),
        item('i-fresh-lime-soda', 'c-drinks', "Fresh Lime Soda", 50, 'veg', { code: '802' }),
        item('i-butter-milk', 'c-drinks', "Butter Milk", 50, 'veg', { code: '803' }),
        item('i-lassi', 'c-drinks', "Lassi", 50, 'veg', { code: '804' }),
        item('i-water-bottle', 'c-drinks', "Water Bottle", 20, 'veg', { code: '805' })
      ],
      areas: [{ id: 'ar-hall', name: 'Hall' }, { id: 'ar-ac', name: 'AC room' }, { id: 'ar-out', name: 'Outside' }],
      tables: tables
    };
  }

  // A saved order must have the shape the app relies on. Anything else is set aside, never shown.
  function isUsableOrder(o) {
    if (!o || typeof o !== 'object') return false;
    if (typeof o.id !== 'string' || typeof o.createdAt !== 'string' || typeof o.status !== 'string') return false;
    if (!Array.isArray(o.lines) || !Array.isArray(o.kots) || !Array.isArray(o.payments)) return false;
    if (!o.customer || typeof o.customer !== 'object') return false;
    o.lines.forEach(function (l) { if (!l || typeof l.id !== 'string') throw new Error('line'); });
    if (['billed', 'paid'].indexOf(o.status) >= 0) {
      var s = o.snapshot;
      if (!s || typeof s !== 'object' || !Number.isSafeInteger(s.total) || !Number.isSafeInteger(s.discount) ||
          !Array.isArray(s.lines) || !Array.isArray(s.taxRows) || typeof o.invoiceNo !== 'string') return false;
    }
    return true;
  }
  function validOrders(list) {
    var good = [], bad = [];
    (list || []).forEach(function (o) {
      try { if (isUsableOrder(o)) good.push(o); else bad.push(o); }
      catch (e) { bad.push(o); }
    });
    return { good: good, bad: bad };
  }
