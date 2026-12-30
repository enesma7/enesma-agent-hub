/* Agent Hub release notes panel. Reads window.HUB_RELEASES.
   Dismissal is stored per signed-in user on this device and is kept after sign-out. */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.HubReleaseNotes = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function (w) {
  var STORE = 'enesma_release_seen:';
  var bootSearch = '';
  var bootHash = '';
  try {
    bootSearch = String((w.location && w.location.search) || '');
    bootHash = String((w.location && w.location.hash) || '');
  } catch (e) { }

  function releases() {
    return Array.isArray(w.HUB_RELEASES) ? w.HUB_RELEASES.filter(function (r) { return r && r.version; }) : [];
  }
  function userKey(user) {
    var u = user || {};
    return String(u.id || u.userId || u.uid || u.email || u.username || '').toLowerCase();
  }
  function currentUserKey() {
    var auth = w.HubAuth;
    var key = userKey(auth && auth.S && auth.S.user);
    if (key) return key;
    try {
      var bind = JSON.parse((w.localStorage && w.localStorage.getItem('enesma_hub_bind')) || 'null');
      if (bind && bind.uid) return String(bind.uid).toLowerCase();
    } catch (e) { }
    return '';
  }
  function storeKey(uid) {
    return STORE + String(uid || '').toLowerCase();
  }
  function readSeen(uid, storage) {
    if (!uid) return '';
    try { return String((storage || w.localStorage).getItem(storeKey(uid)) || ''); } catch (e) { return ''; }
  }
  function writeSeen(uid, version, storage) {
    if (!uid || !version) return;
    try { (storage || w.localStorage).setItem(storeKey(uid), String(version)); } catch (e) { }
  }
  function pathFromHash(hash) {
    var p = String(hash || '#/').replace(/^#/, '');
    if (!p || p === '/') return '/';
    if (p.charAt(0) !== '/') p = '/' + p;
    p = p.split('?')[0];
    return p.replace(/\/+$/, '') || '/';
  }
  function isHome(hash) {
    var p = pathFromHash(hash);
    return p === '/' || p === '/login';
  }
  function isDeepLink(search, hash) {
    var q = String(search || '');
    if (q && q !== '?') return true;
    return !isHome(hash);
  }
  function bootWasDeepLink() {
    return isDeepLink(bootSearch, bootHash);
  }
  function latestPopup(list) {
    list = list || releases();
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].popup !== false) return list[i];
    }
    return null;
  }
  function findRelease(version, list) {
    list = list || releases();
    for (var i = 0; i < list.length; i++) if (list[i].version === version) return list[i];
    return list[0] || null;
  }
  function releaseHasImages(release) {
    return !!(release && (release.features || []).some(function (f) { return f && f.image; }));
  }
  function shouldAutoShow(opts) {
    opts = opts || {};
    if (!opts.signedIn) return false;
    if (!opts.userKey) return false;
    if (!isHome(opts.hash)) return false;
    if (opts.search && opts.search !== '?') return false;
    if (opts.deepLinkHold) return false;
    if (opts.profileOpen) return false;
    if (opts.introOpen) return false;
    var release = latestPopup(opts.releases);
    if (!release) return false;
    return readSeen(opts.userKey, opts.storage) !== release.version;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function isExternal(href) {
    return /^https?:/i.test(String(href || ''));
  }

  var panel = null;
  var state = { version: '', feature: 0, fromMenu: false };
  var deepLinkHold = bootWasDeepLink();
  var deepLinkSawProfile = false;
  var bootAt = Date.now();

  function signedIn() {
    return !!(w.HubAuth && w.HubAuth.S && w.HubAuth.S.token);
  }
  function profileOpen() {
    return !!(w.document && w.document.querySelector('.pf-modal'));
  }
  function introOpen() {
    return !!(w.document && w.document.querySelector('.brand-intro'));
  }
  function closePanel(mark) {
    if (mark && !state.fromMenu) {
      var release = latestPopup();
      if (release) writeSeen(currentUserKey(), release.version);
    } else if (mark && state.fromMenu) {
      var shown = findRelease(state.version);
      var popup = latestPopup();
      if (popup && shown && shown.version === popup.version) writeSeen(currentUserKey(), popup.version);
    }
    if (panel && panel.parentNode) panel.parentNode.removeChild(panel);
    panel = null;
    if (w.document && w.document.body) w.document.body.classList.remove('rn-open');
  }
  function featureHtml(feature) {
    if (!feature) return '';
    var img = feature.image
      ? '<figure class="rn-shot"><img src="' + esc(feature.image) + '" alt="' + esc(feature.imageAlt || feature.title) + '"></figure>'
      : '';
    return '<article class="rn-feature">' +
      '<h2>' + esc(feature.title) + '</h2>' +
      img +
      '<p>' + esc(feature.body) + '</p>' +
      '</article>';
  }
  function minorHtml(release) {
    var items = (release && release.minor) || [];
    if (!items.length) return '';
    return '<section class="rn-minor"><h2>Minor Updates</h2><ul>' +
      items.map(function (line) { return '<li>' + esc(line) + '</li>'; }).join('') +
      '</ul></section>';
  }
  function releaseHtml(release) {
    return '<section class="rn-release">' +
      '<h1 class="rn-release-title">' + esc(release.heading || release.version) + '</h1>' +
      '<p class="rn-date">' + esc(release.date || '') + '</p>' +
      ((release.features || []).map(featureHtml).join('')) +
      minorHtml(release) +
      '</section>';
  }
  function draw() {
    if (!panel) return;
    var list = releases();
    if (!list.length) return;
    panel.innerHTML =
      '<div class="rn-card" role="dialog" aria-modal="true" aria-labelledby="rnHeading">' +
        '<header class="rn-head">' +
          '<button type="button" class="rn-x" id="rnClose" aria-label="Close">×</button>' +
          '<h1 id="rnHeading">Release Notes</h1>' +
          '<span class="rn-head-spacer" aria-hidden="true"></span>' +
        '</header>' +
        '<div class="rn-scroll" id="rnScroll">' + list.map(releaseHtml).join('') + '</div>' +
      '</div>';
    bindPanel();
  }
  function bindPanel() {
    var close = panel.querySelector('#rnClose');
    if (close) close.onclick = function () { closePanel(true); };
    panel.onclick = function (e) { if (e.target === panel) closePanel(true); };
  }
  function open(opts) {
    opts = opts || {};
    if (!signedIn() && !opts.force) return;
    if (!w.document || !w.document.body) return;
    closePanel(false);
    state.fromMenu = !!opts.fromMenu;
    state.version = opts.version || ((latestPopup() || releases()[0] || {}).version || '');
    state.feature = 0;
    if (!state.version) return;
    panel = w.document.createElement('div');
    panel.className = 'rn-overlay';
    panel.id = 'releaseNotesPanel';
    w.document.body.appendChild(panel);
    w.document.body.classList.add('rn-open');
    draw();
    var card = panel.querySelector('.rn-card');
    if (card) {
      card.setAttribute('tabindex', '-1');
      card.focus();
    }
  }
  function settleDeepLink() {
    if (!deepLinkHold) return;
    if (profileOpen()) {
      deepLinkSawProfile = true;
      return;
    }
    if (deepLinkSawProfile) {
      deepLinkHold = false;
      return;
    }
    if (!isHome(w.location && w.location.hash)) return;
    if (w.location && w.location.search && w.location.search !== '?') return;
    if (Date.now() - bootAt > 1800) deepLinkHold = false;
  }
  function maybeShow() {
    if (panel) return;
    settleDeepLink();
    if (!shouldAutoShow({
      signedIn: signedIn(),
      userKey: currentUserKey(),
      hash: w.location && w.location.hash,
      search: w.location && w.location.search,
      deepLinkHold: deepLinkHold,
      profileOpen: profileOpen(),
      introOpen: introOpen(),
      releases: releases()
    })) return;
    open({ fromMenu: false });
  }
  function onSignedOut() {
    closePanel(false);
  }

  if (w.document) {
    w.document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && panel) closePanel(true);
    });
    w.addEventListener('hashchange', function () { setTimeout(maybeShow, 0); });
    w.document.addEventListener('enesma-intro-done', function () { setTimeout(maybeShow, 0); });
    if (w.MutationObserver && w.document.body) {
      var watch = new w.MutationObserver(function () { setTimeout(maybeShow, 0); });
      watch.observe(w.document.body, { childList: true });
    } else if (w.document.readyState === 'loading') {
      w.document.addEventListener('DOMContentLoaded', function () {
        if (!w.MutationObserver || !w.document.body) return;
        var watch = new w.MutationObserver(function () { setTimeout(maybeShow, 0); });
        watch.observe(w.document.body, { childList: true });
      });
    }
    if (w.document.readyState === 'loading') w.document.addEventListener('DOMContentLoaded', function () { setTimeout(maybeShow, 0); });
    else setTimeout(maybeShow, 0);
    setTimeout(maybeShow, 400);
    setTimeout(maybeShow, 2000);
  }

  return {
    STORE: STORE,
    releases: releases,
    userKey: userKey,
    currentUserKey: currentUserKey,
    readSeen: readSeen,
    writeSeen: writeSeen,
    isHome: isHome,
    isDeepLink: isDeepLink,
    bootWasDeepLink: bootWasDeepLink,
    latestPopup: latestPopup,
    findRelease: findRelease,
    releaseHasImages: releaseHasImages,
    shouldAutoShow: shouldAutoShow,
    open: open,
    maybeShow: maybeShow,
    close: closePanel,
    onSignedOut: onSignedOut,
    bootSearch: function () { return bootSearch; },
    bootHash: function () { return bootHash; }
  };
});
