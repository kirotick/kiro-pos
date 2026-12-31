  // ---------- Dish photos (owner request 31 Dec 2026, from the "Bhojon" video: "tap the dishes, the bill adds itself") ----------
  // Add a photo in Menu > Edit dish (camera or gallery). The phone or computer makes it small first (a 360 px square,
  // usually 15–40 KB), so it saves offline, syncs to every device with the menu, and never slows billing. Photos live in
  // their own list (S.photos, one record per dish), so a dish's name or price change never re-sends its photo.
  // New bill on computers, iPads and tablets shows the photo on the dish tile; phones keep their compact list.
  if (KV_KEYS.indexOf('photos') < 0) KV_KEYS.push('photos');
  if (!Array.isArray(S.photos)) S.photos = [];
  var PH_SIDE = 360, PH_MAX = 60000;              // pixels per side; largest saved size in characters (about 45 KB)
  var PH_URL = {};                                // dish id -> [data, blob: link] so a tile never carries the whole picture
  function phList() { if (!Array.isArray(S.photos)) S.photos = []; return S.photos; }
  function phOf(itemId) { var r = phList().filter(function (p) { return p && p.id === itemId; })[0]; return r && typeof r.src === 'string' && /^data:image\/(webp|jpeg|png);base64,/.test(r.src) ? r.src : ''; }
  function phLink(itemId) {
    var src = phOf(itemId); if (!src) return '';
    var c = PH_URL[itemId];
    if (c && c[0] === src) return c[1];
    var url = src;
    try {
      var b = atob(src.split(',')[1]), u = new Uint8Array(b.length);
      for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
      url = URL.createObjectURL(new Blob([u], { type: src.slice(5, src.indexOf(';')) }));
      if (c && c[1] && c[1].indexOf('blob:') === 0) URL.revokeObjectURL(c[1]);
    } catch (e) { url = src; }
    PH_URL[itemId] = [src, url];
    return url;
  }
  // Read a picture file, cut the middle square, shrink it, and save it as WebP (JPEG where the browser cannot make WebP).
  function phMake(file) {
    return new Promise(function (ok, bad) {
      if (!file || !/^image\//.test(file.type || '')) return bad(new Error('Choose a photo (JPG, PNG or WebP).'));
      if (file.size > 15 * 1024 * 1024) return bad(new Error('That photo is too big (over 15 MB). Choose a smaller one.'));
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        try {
          var s = Math.min(img.naturalWidth, img.naturalHeight); if (!s) throw new Error('x');
          var side = Math.min(PH_SIDE, s), cv = document.createElement('canvas'); cv.width = cv.height = side;
          var cx = cv.getContext('2d'); cx.imageSmoothingQuality = 'high';
          cx.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, side, side);
          var out = '', q = 0.82;
          for (var t = 0; t < 6; t++) {
            out = cv.toDataURL('image/webp', q);
            if (out.indexOf('data:image/webp') !== 0) out = cv.toDataURL('image/jpeg', q);
            if (out.length <= PH_MAX) break;
            q -= 0.12;
          }
          URL.revokeObjectURL(url);
          if (out.length > PH_MAX) return bad(new Error('Could not make that photo small enough. Try another photo.'));
          ok(out);
        } catch (e) { URL.revokeObjectURL(url); bad(new Error('Could not read that photo. Try another one.')); }
      };
      img.onerror = function () { URL.revokeObjectURL(url); bad(new Error('Could not read that photo. Try another one (JPG or PNG).')); };
      img.src = url;
    });
  }
  function phSave(itemId, src) {
    var list = phList(), i = list.findIndex(function (p) { return p && p.id === itemId; });
    if (src) { if (i >= 0) list[i] = { id: itemId, src: src, at: nowIso() }; else list.push({ id: itemId, src: src, at: nowIso() }); }
    else if (i >= 0) list.splice(i, 1); else return;
    persist([kvOp('photos')]);
  }

  // ---------- Menu > Edit dish: a photo box under the name ----------
  var phSheetBase = SHEETS.itemEdit;
  SHEETS.itemEdit = function (a, st) {
    var r = phSheetBase(a, st);
    if (!r || !r.body || !can('menu')) return r;
    var cur = st.photo !== undefined ? st.photo : (a.itemId ? phOf(a.itemId) : '');
    var box = '<div class="field ph-field"><span class="flabel">Photo (optional)</span><div class="ph-row">' +
      '<span class="ph-prev' + (cur ? '' : ' empty') + '" id="ph-prev">' + (cur ? '<img src="' + cur + '" alt="Dish photo">' : ic('plus', 22, 2)) + '</span>' +
      '<span class="ph-btns"><label class="btn btn-soft ph-pick">' + (cur ? 'Change photo' : 'Add photo') + '<input type="file" accept="image/*" class="sr-only" id="ph-file" data-ch="dishPhoto"></label>' +
      (cur ? '<button type="button" class="btn btn-soft ph-del" data-act="dishPhotoDel">Remove</button>' : '') + '</span></div>' +
      '<span class="hint" id="ph-msg" role="status">' + esc(st.photoMsg || 'A square photo looks best. It is made small on this device before it is saved.') + '</span></div>';
    var k = r.body.indexOf('<div class="field"><label for="it-cat">');
    r.body = k > 0 ? r.body.slice(0, k) + box + r.body.slice(k) : r.body.replace('</form>', box + '</form>');
    return r;
  };
  function phSheetShow(st) {
    // Change only the photo box, so whatever has been typed in the form stays as it is.
    var prev = document.getElementById('ph-prev'), msg = document.getElementById('ph-msg');
    if (prev) { prev.className = 'ph-prev' + (st.photo ? '' : ' empty'); prev.innerHTML = st.photo ? '<img src="' + st.photo + '" alt="Dish photo">' : ic('plus', 22, 2); }
    if (msg) msg.textContent = st.photoMsg || '';
    var pick = document.querySelector('.ph-pick'); if (pick && pick.firstChild && pick.firstChild.nodeType === 3) pick.firstChild.nodeValue = st.photo ? 'Change photo' : 'Add photo';
    var del = document.querySelector('.ph-del');
    if (st.photo && !del && pick) pick.insertAdjacentHTML('afterend', '<button type="button" class="btn btn-soft ph-del" data-act="dishPhotoDel">Remove</button>');
    if (!st.photo && del) del.remove();
  }
  CH.dishPhoto = function (el) {
    var st = UI.sheet && UI.sheet.state; if (!st) return;
    var f = el.files && el.files[0]; el.value = '';
    if (!f) return;
    st.photoMsg = 'Making the photo small…'; phSheetShow(st);
    phMake(f).then(function (src) {
      if (!UI.sheet || UI.sheet.state !== st) return;
      st.photo = src; st.photoMsg = 'Photo ready (' + Math.round(src.length * 3 / 4 / 1024) + ' KB). Tap Save to keep it.'; phSheetShow(st);
    }, function (e) {
      if (!UI.sheet || UI.sheet.state !== st) return;
      st.photoMsg = e.message; phSheetShow(st);
    });
  };
  ACT.dishPhotoDel = function () {
    var st = UI.sheet && UI.sheet.state; if (!st) return;
    st.photo = ''; st.photoMsg = 'Photo will be removed when you tap Save.'; phSheetShow(st);
  };
  var phSaveBase = SUB.itemSave;
  SUB.itemSave = function (form) {
    var st = UI.sheet && UI.sheet.state, a = UI.sheet && UI.sheet.args || {};
    var before = {}; S.items.forEach(function (i) { before[i.id] = 1; });
    var out = phSaveBase.apply(this, arguments);
    if (!st || st.photo === undefined) return out;
    if (UI.sheet && UI.sheet.state === st) return out;     // the form is still open: the dish was not saved (a message says why)
    var id = a.itemId && itemById(a.itemId) ? a.itemId : (S.items.filter(function (i) { return !before[i.id]; })[0] || {}).id;
    if (id) phSave(id, st.photo);
    return out;
  };

  // ---------- New bill: the photo on the dish tile (computers, iPads and tablets) ----------
  var phItemsBase = itemsHtml;
  itemsHtml = function (o) {
    var h = phItemsBase(o);
    if (!phList().length || !document.body.classList.contains('desk')) return h;
    return h.replace(/<button class="tile([^"]*)" data-act="addItem" data-arg="([^"]+)"([^>]*)>/g, function (m, cls, id, rest) {
      var url = phLink(id);
      return url ? '<button class="tile ph-tile' + cls + '" data-act="addItem" data-arg="' + id + '"' + rest + '><img class="ph-img" src="' + url + '" alt="" loading="lazy" decoding="async">' : m;
    });
  };
  window.__kiroPhotos = { make: phMake, of: phOf, save: phSave };
