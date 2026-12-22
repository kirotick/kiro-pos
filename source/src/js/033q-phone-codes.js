  // ---------- Country codes on every phone number (owner request 19 Dec 2026) ----------
  // Every mobile/phone box shows a country-code chooser in front of it (it starts on the shop's own country).
  // Storage: a number in the shop's own country is kept as before (digits only, e.g. 9876543210 in India), so old
  // data, logins and searches keep working. A number from another country is kept with its code, e.g. +971501234567.
  var DIAL = [['IN', '+91', 'India'], ['AE', '+971', 'UAE'], ['GB', '+44', 'UK'], ['US', '+1', 'US'], ['CA', '+1', 'Canada'], ['AU', '+61', 'Australia'],
    ['SA', '+966', 'Saudi Arabia'], ['QA', '+974', 'Qatar'], ['OM', '+968', 'Oman'], ['KW', '+965', 'Kuwait'], ['BH', '+973', 'Bahrain'],
    ['SG', '+65', 'Singapore'], ['MY', '+60', 'Malaysia'], ['NP', '+977', 'Nepal'], ['LK', '+94', 'Sri Lanka'], ['BD', '+880', 'Bangladesh'],
    ['NZ', '+64', 'New Zealand'], ['ZA', '+27', 'South Africa'], ['KE', '+254', 'Kenya'], ['NG', '+234', 'Nigeria'], ['DE', '+49', 'Germany'],
    ['FR', '+33', 'France'], ['IT', '+39', 'Italy'], ['ES', '+34', 'Spain'], ['NL', '+31', 'Netherlands'], ['IE', '+353', 'Ireland'],
    ['TH', '+66', 'Thailand'], ['ID', '+62', 'Indonesia'], ['PH', '+63', 'Philippines'], ['HK', '+852', 'Hong Kong'], ['JP', '+81', 'Japan']];
  function homeCc() { return !(S.staff && S.staff.length) && UI.setupCountry ? UI.setupCountry : ccode(); }
  function homeDial() { var x = DIAL.filter(function (d) { return d[0] === homeCc(); })[0]; return x ? x[1] : ''; }
  // '+971501234567' → ['+971', '501234567']; a number without + belongs to the shop's own country.
  function splitPhone(v) {
    v = String(v || '').trim();
    if (v.charAt(0) !== '+') return [homeDial(), v];
    var d = v.replace(/[^\d]/g, ''), best = '';
    DIAL.forEach(function (x) { var c = x[1].slice(1); if (d.indexOf(c) === 0 && c.length > best.length) best = c; });
    return best ? ['+' + best, d.slice(best.length)] : ['+', d];
  }
  function fmtPhone(v) { if (!v) return ''; var s = splitPhone(v); return (s[0] && s[0] !== '+' ? s[0] + ' ' : '+') + s[1]; }
  function telOf(v) { var s = splitPhone(v); return (s[0] === '+' ? '+' : s[0]) + String(s[1]).replace(/\D/g, ''); }
  function phoneOkAny(x) {
    x = String(x || '').replace(/[\s()-]/g, '');
    if (x.charAt(0) === '+') return /^\+\d{7,15}$/.test(x);
    return isIN() ? /^[6-9]\d{9}$/.test(x) : /^\d{6,15}$/.test(x);
  }
  function dialSelect(cur) {
    cur = cur || homeDial();
    // Just the number, like +91 (owner 19 Dec 2026). Each code once; the country names stay as a tooltip.
    var seen = {}, opts = DIAL.filter(function (d) { if (seen[d[1]]) return false; seen[d[1]] = 1; return true; }).map(function (d) {
      var names = DIAL.filter(function (z) { return z[1] === d[1]; }).map(function (z) { return z[2]; }).join(', ');
      return '<option value="' + d[1] + '" title="' + esc(names) + '"' + (d[1] === cur ? ' selected' : '') + '>' + d[1] + '</option>';
    }).join('');
    return '<select class="dial" aria-label="Country code" data-ch="dialPick">' + opts + '</select>';
  }
  function dialPre() { return dialSelect(homeDial()); }
  // The login / staff mobile box.
  mobileInput = function (id, val) {
    var s = splitPhone(val || '');
    return '<span class="pw-mob dial-wrap">' + dialSelect(s[0]) + '<input class="input" id="' + id + '" type="tel" inputmode="tel" autocomplete="username tel-national" maxlength="16" value="' + esc(s[1] || '') + '" placeholder="' + (s[0] === '+91' ? '98765 43210' : 'Mobile number') + '"></span>';
  };
  // Mobile numbers as typed → stored form. Own country: as before. Other country: +code and digits.
  var normMobileBase = normMobile;
  normMobile = function (s) {
    s = String(s || '').trim();
    if (s.charAt(0) === '+') {
      var p = splitPhone(s);
      if (p[0] === homeDial()) return normMobileBase(p[1]);
      var d = s.replace(/[^\d]/g, '');
      return /^\d{7,15}$/.test(d) ? '+' + d : '';
    }
    return normMobileBase(s);
  };
  var validPhoneBase = validPhone;
  validPhone = function (v) { var s = String(v || '').trim(); return s.charAt(0) === '+' ? /^\+\d{7,15}$/.test(s.replace(/[\s()-]/g, '')) : validPhoneBase(v); };
  var waNumBase = waNum;
  waNum = function (phone) { return phone && String(phone).trim().charAt(0) === '+' ? String(phone).replace(/[^0-9]/g, '') : waNumBase(phone); };
  // Before a form is checked: a number with another country's code gets that code in front.
  document.addEventListener('submit', function (ev) {
    var form = ev.target; if (!form || !form.querySelectorAll) return;
    Array.prototype.forEach.call(form.querySelectorAll('select.dial'), function (sel) {
      var inp = sel.parentNode && sel.parentNode.querySelector('input'); if (!inp) return;
      var v = inp.value.trim(); if (!v || v.charAt(0) === '+') return;
      if (sel.value !== homeDial()) inp.value = sel.value + v.replace(/\D/g, '').replace(/^0+/, '');
    });
  }, true);
  CH.dialPick = function (el) {
    var inp = el.parentNode && el.parentNode.querySelector('input'); if (!inp) return;
    if (el.value !== homeDial()) inp.setAttribute('maxlength', '16'); 
    if (inp.value.charAt(0) === '+') inp.value = splitPhone(inp.value)[1];
    if (kbAuto(inp)) try { inp.focus(); } catch (e) {}
  };
  // A saved number with another code shows its own code in the chooser.
  function fixDials(root) {
    Array.prototype.forEach.call((root || document).querySelectorAll('select.dial'), function (sel) {
      var inp = sel.parentNode && sel.parentNode.querySelector('input'); if (!inp) return;
      if (inp.value.charAt(0) === '+') { var s = splitPhone(inp.value); if (s[0] !== '+') { sel.value = s[0]; inp.value = s[1]; inp.setAttribute('maxlength', '16'); } }
    });
  }
  var renderDialBase = render;
  render = function () { var r = renderDialBase.apply(this, arguments); try { fixDials(document); } catch (e) {} return r; };
  var renderSheetDial = renderSheet;
  renderSheet = function () { var r = renderSheetDial.apply(this, arguments); try { fixDials(document); } catch (e) {} return r; };
