  // ---------- toast ----------
  var toastTimer = null;
  function hideToast() { clearTimeout(toastTimer); toastEl.className = ''; UI.toastAction = null; }
  function toast(msg, action) {
    toastEl.innerHTML = '<div class="toastbox"><span>' + esc(msg) + '</span>' + (action ? '<button data-act="toastAction">' + esc(action.label) + '</button>' : '') + '</div>';
    if (window.KiroI18N) KiroI18N.apply(toastEl);
    toastEl.className = 'show';
    UI.toastAction = action ? action.fn : null;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.className = ''; UI.toastAction = null; }, action ? 6000 : 3500);
  }
