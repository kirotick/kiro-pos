  // ---------- Setup questions are required for a new shop (owner 21 Dec 2026, 12:06 am) ----------
  // Right after sign-up (and at every sign-in until done) the owner gets the 7 setup questions.
  // No "Skip" and no "Finish later": each step needs its answer before Next.
  function obRequired() { var ob = S.settings && S.settings.onboard; return !!(ob && ob.required && !ob.finished); }
  function obMine() { return !!S.settings && (!staffMode() || (UI.user && (UI.user.role === 'owner' || can('settings')))); }
  var OB_FREE = ['loading', 'welcome', 'haveAccount', 'setup', 'onboard', 'signin', 'cloudSignin', 'cloudShop', 'locked', 'kteam'];
  var obReqRender = render;
  render = function () {
    if (obRequired() && obMine() && OB_FREE.indexOf(UI.screen) < 0 && !(staffMode() && !UI.user)) { UI.screen = 'onboard'; UI.scrollTop = true; }
    return obReqRender.apply(this, arguments);
  };
  var obReqScreen = SCREENS.onboard;
  SCREENS.onboard = function () {
    var h = obReqScreen.apply(this, arguments);
    if (!obRequired()) return h;
    h = h.replace(/<button type="button" class="ob-later" data-act="obFinish">Finish later<\/button>/, '<span class="ob-req">All steps needed</span>');
    h = h.replace(/<button type="button" class="ob-skip" data-act="obSkip">Skip<\/button>/, '<span class="ob-skip-gap"></span>');
    return h;
  };
  var obSkipBase = ACT.obSkip, obFinishBase = ACT.obFinish;
  ACT.obSkip = function () { if (obRequired()) return obErr('Answer this step to go on. Every step is needed once.'); obSkipBase.apply(this, arguments); };
  ACT.obFinish = function () { if (obRequired()) return obErr('Finish all steps first. It takes about 3 minutes.'); obFinishBase.apply(this, arguments); };
  // Steps that could be left empty before must have an answer now.
  var obMenuSave = OB_SAVE.menu, obGoalSave = OB_SAVE.goal;
  OB_SAVE.menu = function () {
    var r = obMenuSave.apply(this, arguments);
    if (r === false) return r;
    if (obRequired() && !S.items.some(function (i) { return i.active; })) return obErr('Add at least one dish. Paste your menu words, one dish per line, like “Masala Dosa 120”.', 'ob-menutext');
    return r;
  };
  OB_SAVE.goal = function () {
    if (obRequired()) { var g = (document.getElementById('ob-goal') || {}).value, d = obDraft(); if (!String(g || '').trim() && !d.goal) return obErr('Pick or type how many bills you make on a normal day.', 'ob-goal'); }
    return obGoalSave.apply(this, arguments);
  };
