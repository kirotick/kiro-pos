  // Menu screen tidy-up (owner 20 Dec 2026, 9:02 pm): ready-made notes and sections each open from one button;
  // every section heading has one "Options" button holding Show only / Rename / Delete.
  function mtCounts() {
    var n = {}; S.items.forEach(function (i) { n[i.categoryId] = (n[i.categoryId] || 0) + 1; }); return n;
  }
  quickNotesCard = function () {
    var cats = S.categories || [], notes = can('menu') ? quickNotes() : null;
    return '<div class="mt-tools">' +
      (notes ? '<button type="button" class="mt-tool" data-act="mtNotes"><span class="mt-tt">Ready-made notes</span><span class="mt-ts">' + notes.length + ' notes · add or remove</span></button>' : '') +
      '<button type="button" class="mt-tool" data-act="mtSecs"><span class="mt-tt">Sections</span><span class="mt-ts">' + cats.length + ' sections · rename or delete</span></button></div>';
  };
  ACT.mtNotes = function () { if (need('menu', 'Only the owner or a manager can change ready-made notes.')) openSheet('mtNotes', {}); };
  SHEETS.mtNotes = function () {
    var list = quickNotes();
    return { title: 'Ready-made notes', body: '<div class="mt-sheet"><p class="t2" style="margin:0">One tap adds these to a dish or a bill.</p>' +
      (list.length ? '<div class="qchips">' + list.map(function (n) { return '<span class="chip qn-chip">' + esc(n) + '<button type="button" class="qn-x" data-act="quickNoteRemove" data-arg="' + esc(n) + '" aria-label="Remove ' + esc(n) + '">×</button></span>'; }).join('') + '</div>' : '<p class="zs-empty" style="padding:0">None yet. Add one below.</p>') +
      '<form class="qn-add" data-submit="quickNoteAdd" novalidate><label class="sr" for="qn-new">New note</label><input class="input" id="qn-new" maxlength="24" autocomplete="off" placeholder="For example: No coriander"><button class="btn btn-primary">Add</button></form>' +
      '<span class="err" id="qn-err" role="alert"></span></div>' };
  };
  ACT.mtSecs = function () { openSheet('mtSecs', {}); };
  SHEETS.mtSecs = function () {
    var n = mtCounts(), cats = (S.categories || []).slice().sort(function (a, b) { return (a.sort || 0) - (b.sort || 0); });
    return { title: 'Sections', body: '<div class="mt-sheet">' +
      '<button type="button" class="btn btn-primary block" data-act="catEdit" data-arg="">' + ic('plus', 20, 2.2) + 'Add a section</button>' +
      (cats.length ? '<div class="zs">' + cats.map(function (c) {
        return '<div class="zs-row"><span class="zs-tx"><span class="zs-t">' + esc(c.name) + '</span><span class="zs-s">' + (n[c.id] || 0) + ((n[c.id] || 0) === 1 ? ' dish' : ' dishes') + '</span></span>' +
          '<span class="zs-r"><button type="button" class="mt-sbtn" data-act="catEdit" data-arg="' + c.id + '">Rename</button>' +
          (can('void') ? '<button type="button" class="mt-sbtn danger" data-act="delAsk" data-kind="category" data-arg="' + esc(c.id) + '">Delete</button>' : '') + '</span></div>';
      }).join('') + '</div>' : '<p class="zs-empty" style="padding:0">No sections yet.</p>') +
      '</div>' };
  };
  // Section heading: one Options button instead of Rename / Delete.
  ACT.mtSec = function (el) { openSheet('mtSec', { id: el.dataset.arg }); };
  SHEETS.mtSec = function (a) {
    var c = (S.categories || []).filter(function (x) { return x.id === a.id; })[0];
    if (!c) return { title: 'Section', body: '<p style="margin:0">This section is gone.</p>' };
    var cnt = mtCounts()[c.id] || 0;
    var b = function (act, label, sub, extra, cls) { return '<button type="button" class="zs-row zs-btn' + (cls ? ' ' + cls : '') + '" data-act="' + act + '"' + extra + '><span class="zs-tx"><span class="zs-t">' + label + '</span><span class="zs-s">' + sub + '</span></span><span class="zs-go" aria-hidden="true">' + ic('chevron', 18, 2) + '</span></button>'; };
    return { title: esc(c.name), body: '<div class="mt-sheet"><div class="zs">' +
      b('mtSecOnly', 'Show only this section', cnt + (cnt === 1 ? ' dish' : ' dishes'), ' data-arg="' + c.id + '"') +
      b('catEdit', 'Rename section', 'Change the name', ' data-arg="' + c.id + '"') +
      (can('void') ? b('delAsk', 'Delete section', 'Asks before deleting', ' data-kind="category" data-arg="' + esc(c.id) + '"', 'mt-del') : '') +
      '</div></div>' };
  };
  ACT.mtSecOnly = function (el) { closeSheet(true); ACT.menuCat(el); };
  var mtMenuBase = SCREENS.menu;
  SCREENS.menu = function () {
    var h = mtMenuBase.apply(this, arguments);
    // Headings show only the name and count; Rename / Delete live in Sections (owner 20 Dec 2026, 9:06 pm).
    h = h.replace(/<span class="zs-hr"><button class="zs-tl" data-act="catEdit" data-arg="[^"]+">Rename<\/button>[\s\S]*?<\/span><\/div>/g, '</div>');
    // Owner 20 Dec 2026, 9:06 pm: Add a dish, Ready-made notes and Sections sit behind one ⋯ button in the top bar.
    h = h.replace(/<button class="chipbtn" data-act="catEdit" data-arg="">[\s\S]*?<\/button>/, '<button type="button" class="mt-top" data-act="mtMenu" aria-label="Menu options: add a dish, ready-made notes, sections">' + ic('dots', 22, 2.6) + '</button>');
    h = h.replace(/<button class="btn btn-primary block" data-act="itemEdit" data-arg="">[\s\S]*?<\/button>/, '');
    h = h.replace(/<div class="mt-tools">[\s\S]*?<\/button><\/div>/, '');
    // "Showing one section" as a clear bar.
    h = h.replace(/<div class="mn-only"><span>Showing one section<\/span><button type="button" class="link" data-act="menuCat" data-arg="all">Show all sections<\/button><\/div>/, function () {
      var c = (S.categories || []).filter(function (x) { return x.id === UI.menuCat; })[0];
      return '<div class="mt-only"><span>Showing <b>' + esc(c ? c.name : 'one section') + '</b> only</span><button type="button" class="mt-sbtn" data-act="menuCat" data-arg="all">Show all</button></div>';
    });
    return h;
  };
  // Notes change inside the sheet: redraw the sheet so the list updates there.
  ['quickNoteRemove'].forEach(function (k) { var f = ACT[k]; ACT[k] = function (el) { f(el); if (UI.sheet && UI.sheet.name === 'mtNotes') renderSheet(); }; });
  (function () { var f = SUB.quickNoteAdd; SUB.quickNoteAdd = function (form) { var before = quickNotes().length; f(form); if (UI.sheet && UI.sheet.name === 'mtNotes' && quickNotes().length !== before) renderSheet(); }; })();
  ACT.mtMenu = function () { openSheet('mtMenu', {}); };
  SHEETS.mtMenu = function () {
    var r = function (act, t, sub, arg) { return '<button type="button" class="zs-row zs-btn" data-act="' + act + '"' + (arg != null ? ' data-arg="' + arg + '"' : '') + '><span class="zs-tx"><span class="zs-t">' + t + '</span><span class="zs-s">' + sub + '</span></span><span class="zs-go" aria-hidden="true">' + ic('chevron', 18, 2) + '</span></button>'; };
    return { title: 'Menu options', body: '<div class="mt-sheet"><div class="zs">' +
      (can('menu') ? r('mtGo', 'Add a dish', 'Name, price, GST and section', 'itemEdit') : '') +
      (can('menu') ? r('mtGo', 'Upload menu photo', 'Snap your menu card and add many dishes at once', 'mtPhoto') : '') +
      r('mtGo', 'Sections', (S.categories || []).length + ' sections · add, rename or delete', 'mtSecs') +
      (can('menu') ? r('mtGo', 'Ready-made notes', quickNotes().length + ' notes · add or remove', 'mtNotes') : '') + '</div></div>' };
  };
  ACT.mtGo = function (el) { var f = ACT[el.dataset.arg]; closeSheet(true); if (f) f({ dataset: { arg: '' }, getAttribute: function () { return null; } }); };
  // Role drop-down in Add a person: picking a role shows it on the closed bar and folds the list away.
  document.addEventListener('change', function (ev) {
    var t = ev.target; if (!t || t.name !== 'sp-role') return;
    var dd = t.closest('.role-dd'); if (!dd) return;
    var r = t.value, m = ROLE_LOOK[r], sum = dd.querySelector('.role-sum');
    if (sum && m) { sum.style.setProperty('--rk', m[1]); sum.querySelector('.role-ic').innerHTML = ic(m[0], 22, 2.1); sum.querySelector('.role-t').innerHTML = '<b>' + ROLE_LABEL[r] + '</b><em>' + m[2] + '</em>'; }
    dd.open = false;
    var er = document.getElementById('sheet-err'); if (er && /Choose a role/.test(er.textContent)) er.textContent = '';
  }, true);
  // Upload menu photo (owner 21 Dec 2026): opens the same "Snap your menu card" step as shop setup, then comes back to Menu.
  ACT.mtPhoto = function () {
    if (!need('menu', 'Only the owner or a manager can change the menu.')) return;
    var ob = obState(), k = -1; OB_STEPS.forEach(function (x, i) { if (x[0] === 'menu') k = i; });
    if (k < 0) return toast('Menu photo is not available here.');
    ob.step = k; UI.obDraft = null; UI.obReturn = 'menu'; go('onboard');
  };
