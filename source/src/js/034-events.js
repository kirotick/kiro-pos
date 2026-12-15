  // ---------- events ----------
  document.addEventListener('click', function (ev) {
    var el = ev.target.closest('[data-act]');
    if (!el || el.disabled) return;
    if (el.getAttribute('data-act') === 'scrim' && ev.target !== el) return;
    var fn = ACT[el.getAttribute('data-act')];
    if (!fn) return;
    if (el.tagName === 'BUTTON' && el.type === 'submit' && el.form) return;
    // A link with a web address keeps its normal behaviour (it opens in a new tab); the action still runs.
    if (el.tagName === 'A' && el.getAttribute('href')) { try { fn(el, ev); } catch (e) { console.error(e); } return; }
    ev.preventDefault();
    if (UI.sheet && UI.sheet.name === 'profileMenu' && el.closest('.sheet')) closeSheet(true);
    try { fn(el, ev); } catch (e) { console.error(e); toast(e.message || 'Something went wrong.'); }
  });
  document.addEventListener('input', function (ev) {
    var el = ev.target.closest('[data-in]');
    if (el && INP[el.getAttribute('data-in')]) INP[el.getAttribute('data-in')](el);
  });
  document.addEventListener('change', function (ev) {
    var el = ev.target.closest('[data-ch]');
    if (el && CH[el.getAttribute('data-ch')]) CH[el.getAttribute('data-ch')](el);
  });
  document.addEventListener('submit', function (ev) {
    var form = ev.target.closest('[data-submit]');
    if (!form) return;
    ev.preventDefault();
    var fn = SUB[form.getAttribute('data-submit')];
    try { if (fn) fn(form); } catch (e) { console.error(e); toast(e.message || 'Something went wrong.'); }
  });
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && UI.sheet) { ev.preventDefault(); closeSheet(); }
    if (ev.key === 'Escape' && UI.catOpen && !UI.sheet) { ev.preventDefault(); catSet(false); var cm = document.querySelector('.catfab'); if (cm) cm.focus(); }
    // Table rows that open something (PC dashboard bills) work from the keyboard too.
    if ((ev.key === 'Enter' || ev.key === ' ') && ev.target && ev.target.matches && ev.target.matches('tr[data-act][tabindex]')) { ev.preventDefault(); ev.target.click(); }
  });
  // On-screen keyboard: when it opens, keep pop-ups inside the part of the screen that is still visible,
  // and keep the box being typed in on screen.
  (function () {
    var vv = window.visualViewport; if (!vv) return;
    var root = document.documentElement, was = false;
    function fit() {
      var kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop), open = kb > 120;
      root.style.setProperty('--vv-top', Math.round(vv.offsetTop) + 'px');
      root.style.setProperty('--vv-h', Math.round(vv.height) + 'px');
      root.classList.toggle('kb-open', open);
      var a = document.activeElement;
      if (open && a && a.closest && a.closest('.sheet') && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) {
        try { a.scrollIntoView({ block: 'nearest' }); } catch (e) { /* ignore */ }
      }
      was = open;
    }
    vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); fit();
  })();
  // Keep timers on screen fresh (table minutes, alerts) without disturbing typing.
  setInterval(function () {
    if (document.hidden || UI.sheet) return;
    var a = document.activeElement;
    if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT')) return;
    if (['home', 'tables', 'kitchen', 'more'].indexOf(UI.screen) >= 0) render();
  }, 60000);
