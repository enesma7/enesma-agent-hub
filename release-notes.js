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
  function featureHtml(feature, withImage) {
    if (!feature) return '';
    var img = withImage && feature.image
      ? '<figure class="rn-shot"><img src="' + esc(feature.image) + '" alt="' + esc(feature.imageAlt || feature.title) + '"></figure>'
      : '';
    var action = '';
    if (feature.action && feature.action.label) {
      if (feature.action.open === 'connections') {
        action = '<button type="button" class="btn gold rn-go" data-open="connections">' + esc(feature.action.label) + '</button>';
      } else if (feature.action.href) {
        var href = feature.action.href;
        var cfg = w.HUB || {};
        if (href === 'crm') href = cfg.CRM || href;
        if (href === 'tc') href = cfg.TC || href;
        if (href === 'office-documents') href = (cfg.TC || 'https://app.enesmarealty.com/transactions/') + '#/office-documents';
        var ext = isExternal(href);
        action = '<a class="btn gold rn-go" href="' + esc(href) + '"' + (ext ? ' target="_blank" rel="noopener"' : '') + '>' + esc(feature.action.label) + '</a>';
      }
    }
    return '<article class="rn-feature' + (img ? '' : ' rn-text') + '">' +
      '<h2>' + esc(feature.title) + '</h2>' +
      '<p>' + esc(feature.body) + '</p>' +
      img +
      (action ? '<p class="rn-action">' + action + '</p>' : '') +
      '</article>';
  }
  function minorHtml(release) {
    var items = (release && release.minor) || [];
    if (!items.length) return '';
    return '<section class="rn-minor"><h2>Minor Updates</h2><ul>' +
      items.map(function (line) { return '<li>' + esc(line) + '</li>'; }).join('') +
      '</ul></section>';
  }
  function navHtml(release, active) {
    var features = (release && release.features) || [];
    var buttons = features.map(function (f, i) {
      return '<button type="button" class="rn-nav-item' + (active === i ? ' on' : '') + '" data-feature="' + i + '">' + esc(f.title) + '</button>';
    }).join('');
    if ((release.minor || []).length) {
      buttons += '<button type="button" class="rn-nav-item' + (active === features.length ? ' on' : '') + '" data-feature="' + features.length + '">Minor Updates</button>';
    }
    return buttons;
  }
  function pastHtml(list, current) {
    if (!list.length) return '';
    return '<label class="rn-past"><span>Past Releases</span><select id="rnPast">' +
      list.map(function (r) {
        return '<option value="' + esc(r.version) + '"' + (r.version === current ? ' selected' : '') + '>' + esc(r.version) + '</option>';
      }).join('') +
      '</select></label>';
  }
  function stackedHtml(release) {
    return ((release.features || []).map(function (f) { return featureHtml(f, false); }).join('')) + minorHtml(release);
  }
  function splitHtml(release, active) {
    var features = release.features || [];
    var body = active >= features.length ? minorHtml(release) : featureHtml(features[active], true);
    return '<div class="rn-split"><nav class="rn-nav" aria-label="Release Features">' + navHtml(release, active) + '</nav><div class="rn-main">' + body + '</div></div>';
  }
  function draw() {
    if (!panel) return;
    var list = releases();
    var release = findRelease(state.version, list);
    if (!release) return;
    state.version = release.version;
    var images = releaseHasImages(release);
    var max = (release.features || []).length + ((release.minor || []).length ? 1 : 0) - 1;
    if (state.feature < 0) state.feature = 0;
    if (state.feature > max) state.feature = Math.max(0, max);
    panel.innerHTML =
      '<div class="rn-card' + (images ? ' rn-has-images' : ' rn-text-only') + '" role="dialog" aria-modal="true" aria-labelledby="rnVersion">' +
        '<header class="rn-head">' +
          '<div><p class="rn-kicker">Release Notes</p><h1 id="rnVersion">' + esc(release.version) + '</h1><p class="rn-date">' + esc(release.date || '') + '</p></div>' +
          '<button type="button" class="rn-x" id="rnClose" aria-label="Close">×</button>' +
        '</header>' +
        (release.title ? '<p class="rn-title">' + esc(release.title) + '</p>' : '') +
        pastHtml(list, release.version) +
        (images ? splitHtml(release, state.feature) : '<div class="rn-stack">' + stackedHtml(release) + '</div>') +
        '<footer class="rn-foot"><button type="button" class="btn gold" id="rnDone">Close</button></footer>' +
      '</div>';
    bindPanel();
  }
  function bindPanel() {
    var close = panel.querySelector('#rnClose');
    var done = panel.querySelector('#rnDone');
    if (close) close.onclick = function () { closePanel(true); };
    if (done) done.onclick = function () { closePanel(true); };
    panel.onclick = function (e) { if (e.target === panel) closePanel(true); };
    var past = panel.querySelector('#rnPast');
    if (past) past.onchange = function () {
      state.version = past.value;
      state.feature = 0;
      draw();
    };
    Array.prototype.forEach.call(panel.querySelectorAll('[data-feature]'), function (btn) {
      btn.onclick = function () {
        state.feature = parseInt(btn.getAttribute('data-feature'), 10) || 0;
        draw();
      };
    });
    Array.prototype.forEach.call(panel.querySelectorAll('[data-open="connections"]'), function (btn) {
      btn.onclick = function () {
        closePanel(true);
        if (w.HubProfile && typeof w.HubProfile.open === 'function') w.HubProfile.open('connections');
      };
    });
    Array.prototype.forEach.call(panel.querySelectorAll('a.rn-go'), function (link) {
      link.addEventListener('click', function () { closePanel(true); });
    });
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
