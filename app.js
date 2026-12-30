/* hub-policy:start */
/* Office Policies HTML comes from hubPrivate. A Google Sheets cell holds
   50,000 characters, so the manual may be split across keys policies,
   policies2, policies3, … (policies is the first part). Parts are joined in
   numeric order with nothing inserted between them.

   Download PDF is shown only for an agent-accessible policiesPdfHref
   (an https URL, or #/file/<key> served by hubFile). policiesDocId is an
   owner-only Google Doc; that export link is not offered. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.HubPolicy = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  var PART = /^policies(\d*)$/;
  var DOC_EXPORT = /^https?:\/\/docs\.google\.com\/document\/(?:u\/\d+\/)?d\/[^/?#"' ]+\/export(?:[/?#]|$)/i;
  var MARKER = 'UNDERPROMISE &amp; OVERDELIVER</p>';

  function policyPartRank(key) {
    var m = PART.exec(key);
    if (!m) return null;
    if (m[1] === '') return -1;
    var n = parseInt(m[1], 10);
    return n >= 0 ? n : null;
  }
  function isPart(key) {
    return policyPartRank(key) !== null;
  }
  function assemble(content) {
    var parts = [];
    Object.keys(content || {}).forEach(function (k) {
      var rank = policyPartRank(k);
      var v = content[k];
      if (rank === null || typeof v !== 'string') return;
      parts.push({ rank: rank, key: k, value: v });
    });
    if (!parts.length) return null;
    parts.sort(function (a, b) {
      if (a.rank !== b.rank) return a.rank - b.rank;
      if (a.key < b.key) return -1;
      if (a.key > b.key) return 1;
      return 0;
    });
    return parts.map(function (p) { return p.value; }).join('');
  }
  function applyTo(rows, target) {
    var c = rows || {};
    var assembled = assemble(c);
    if (assembled !== null) target.policies = assembled;
    var dest = target.C;
    Object.keys(c).forEach(function (k) {
      var v = c[k];
      if (isPart(k) && typeof v === 'string') return;
      if (k === 'policies') {
        if (assembled === null) target.policies = v;
        return;
      }
      if (k.indexOf('site.') === 0) {
        dest.site = dest.site || {};
        dest.site[k.slice(5)] = v;
        return;
      }
      dest[k] = v;
    });
    return target;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function isDocExport(href) {
    return typeof href === 'string' && DOC_EXPORT.test(href.trim());
  }
  function usablePdfHref(content) {
    var href = content && content.policiesPdfHref;
    if (typeof href !== 'string') return '';
    href = href.trim();
    if (!href || isDocExport(href)) return '';
    if (/^https:\/\/[^\s"'<>]+$/i.test(href)) return href;
    if (/^#\/file\/[A-Za-z0-9._~-]+$/.test(href)) return href;
    return '';
  }
  function hrefsIn(block) {
    var out = [];
    var re = /href\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
    var m;
    while ((m = re.exec(block))) out.push((m[1] || m[2] || '').replace(/&amp;/g, '&'));
    return out;
  }
  function stripUnusablePdfButtons(html) {
    return String(html || '').replace(/<p class="policy-actions">[\s\S]*?<\/p>/gi, function (block) {
      var hrefs = hrefsIn(block);
      var doc = false;
      var other = false;
      hrefs.forEach(function (href) {
        if (isDocExport(href)) doc = true;
        else if (href) other = true;
      });
      if (doc && !other) return '';
      return block;
    }).replace(/<a\b[^>]*href\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>\s*Download PDF\s*<\/a>/gi, function (full, dq, sq) {
      var href = (dq || sq || '').replace(/&amp;/g, '&');
      return isDocExport(href) ? '' : full;
    });
  }
  function present(html, content) {
    var doc = stripUnusablePdfButtons(typeof html === 'string' ? html : '');
    var href = usablePdfHref(content);
    if (!href) return doc;
    if (/<p class="policy-actions">/i.test(doc)) return doc;
    var ext = /^https?:/i.test(href);
    var btn = '<p class="policy-actions"><a class="btn gold" href="' + esc(href) + '"' +
      (ext ? ' target="_blank" rel="noopener"' : '') + '>Download PDF</a></p>';
    var at = doc.indexOf(MARKER);
    if (at !== -1) return doc.slice(0, at + MARKER.length) + btn + doc.slice(at + MARKER.length);
    return btn + doc;
  }
  return {
    assemble: assemble,
    applyTo: applyTo,
    present: present,
    isPart: isPart,
    usablePdfHref: usablePdfHref
  };
});
/* hub-policy:end */

(function () {
  var CFG = window.HUB || {};
  var C = window.HUB_CONTENT || {};
  var HubPolicy = window.HubPolicy;
  var Auth = window.HubAuth;
  var S = Auth.S;
  var $app = document.getElementById('app');
  var view = 'boot';
  var otpCh = null;
  var searchOpen = false;
  var holidayCleanups = [];
  var holidayFiles = {};
  var holidayFileTasks = {};
  var holidayPrefetchQueue = [];
  var holidayPrefetchActive = 0;
  var holidayFileWaiters = {};
  var holidayShareProbe;

  function h(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function qs(sel, root) { return (root || document).querySelector(sel); }
  function qsa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function path() {
    var p = (location.hash || '#/').replace(/^#/, '');
    if (!p || p === '/') return '/';
    if (p.charAt(0) !== '/') p = '/' + p;
    p = p.split('?')[0];
    return p.replace(/\/+$/, '') || '/';
  }
  function isCalculatorsHome() {
    return path().split('?')[0] === '/calculators';
  }
  function removeHeadNodes(selector) {
    qsa(selector, document.head).forEach(function (node) {
      if (node.parentNode) node.parentNode.removeChild(node);
    });
  }
  function insertHeadLink(attrs) {
    var link = document.createElement('link');
    Object.keys(attrs).forEach(function (key) { link.setAttribute(key, attrs[key]); });
    document.head.appendChild(link);
  }
  function replaceMeta(name, content) {
    removeHeadNodes('meta[name="' + name + '"]');
    var meta = document.createElement('meta');
    meta.setAttribute('name', name);
    meta.setAttribute('content', content);
    document.head.appendChild(meta);
  }
  // Safari reads the existing <link> nodes when the share sheet opens, so
  // home-screen icons are swapped by replacing those elements.
  function syncHomeScreen() {
    var calc = isCalculatorsHome();
    removeHeadNodes('link[rel="apple-touch-icon"], link[rel="apple-touch-icon-precomposed"], link[rel="icon"], link[rel="shortcut icon"], link[rel="manifest"]');
    if (calc) {
      insertHeadLink({ rel: 'icon', type: 'image/png', sizes: '32x32', href: '/assets/icons/calc/favicon-32-calc-v2.png' });
      insertHeadLink({ rel: 'apple-touch-icon', sizes: '180x180', href: '/assets/icons/calc/apple-touch-icon-calc-v2.png' });
      insertHeadLink({ rel: 'manifest', href: '/calculators/manifest.webmanifest?v=1' });
      replaceMeta('apple-mobile-web-app-title', 'Calculators');
      document.title = 'Calculators';
      return;
    }
    insertHeadLink({ rel: 'icon', type: 'image/png', href: 'favicon-32.png' });
    insertHeadLink({ rel: 'apple-touch-icon', href: 'apple-touch-icon.png' });
    replaceMeta('apple-mobile-web-app-title', 'Agent Hub');
    if (document.title === 'Calculators') {
      if (view === 'login') document.title = 'Sign in · AGENT HUB';
      else if (view === 'otp') document.title = 'Enter code · AGENT HUB';
      else if (view === 'forgot') document.title = 'Reset password · AGENT HUB';
      else if (view === 'app') document.title = titles() + ' · ENESMA Realty';
      else document.title = 'AGENT HUB · ENESMA Realty';
    }
  }
  var cachedName = '';
  function userName() {
    var u = S.user || {};
    return u.name || [u.firstName, u.lastName].filter(Boolean).join(' ') || u.email || cachedName || 'Agent';
  }
  function upcomingEvents() {
    var now = Date.now();
    var until = now + 30 * 24 * 60 * 60 * 1000;
    return (C.events || []).filter(function (e) {
      var t = Date.parse(e.start);
      if (!isFinite(t) || t < now || t > until) return false;
      if (!e.free) return false;
      var host = String(e.host || '');
      return /C\.A\.R|CVAR/i.test(host);
    });
  }

  function tile(t) {
    var href = t.href || '#/';
    var ext = t.ext || /^https?:/i.test(href);
    var open = ext ? ' target="_blank" rel="noopener"' : '';
    if (t.kind === 'tc') {
      return '<a class="tile solid" href="' + h(href) + '"' + open + '><div class="tc-lockup"><p class="kicker">TRANSACTION CENTER</p><div class="dash"></div><h3>' + h(t.title) + '</h3><p>' + h(t.sub) + '</p><p class="steps">' + h(t.steps || '') + '</p></div></a>';
    }
    return '<a class="tile" href="' + h(href) + '"' + open + ' style="' + bgStyle(t.img) + '"><div class="cap"><div class="dash"></div><h3>' + h(t.title) + '</h3><p>' + h(t.sub || '') + '</p></div></a>';
  }
  function grid(items) { return '<div class="grid-2">' + (items || []).map(tile).join('') + '</div>'; }
  function pageHero(title, img) {
    return '<section class="page-hero" style="' + bgStyle(img) + '"><h1>' + h(title) + '</h1></section>';
  }
  function sectionHead(title, sub) {
    return '<div class="section-head"><h2>' + h(title) + '</h2><div class="gold-rule"></div>' + (sub ? '<p>' + h(sub) + '</p>' : '') + '</div>';
  }
  function agentMenu() {
    var list = (window.HubRoster && HubRoster.agents()) || [];
    return '<a href="#/agents">All Agents</a>' + list.map(function (a) {
      return '<a href="#/agents/' + h(a.slug) + '">' + h(a.name) + '</a>';
    }).join('');
  }
  function isBrokerHubPath(p) {
    return p === '/admin' || p.indexOf('/admin/') === 0 || p === '/broker-hub' || p.indexOf('/broker-hub/') === 0;
  }
  function isBrokerAdmin() {
    var u = S.user || {};
    if (window.HubRoster && HubRoster.isAdmin && HubRoster.isAdmin(u)) return true;
    if (u.owner === true) return true;
    var role = String(u.role || '').toLowerCase();
    if (role === 'admin' || role === 'broker') return true;
    var roles = u.roles || [];
    if (roles.indexOf('admin') >= 0 || roles.indexOf('broker') >= 0) return true;
    var title = String(u.title || '');
    return /broker/i.test(title);
  }
  function resourcesOn(p) {
    return p === '/branding-media' || p.indexOf('/branding-media') === 0 ||
      p === '/listings' || p === '/office-hubs' || p === '/training' ||
      p.indexOf('/calculators') === 0 || p === '/refer' || p === '/preferred-partners' ||
      p === '/marketing-templates' || p.indexOf('/marketing-templates') === 0;
  }
  function userPhotoSrc() {
    var u = S.user || {};
    var direct = u.photoUrl || u.photo || '';
    if (direct) return direct;
    var email = String(u.email || '').toLowerCase();
    var list = (window.HubRoster && HubRoster.agents && HubRoster.agents()) || [];
    for (var i = 0; i < list.length; i++) {
      var a = list[i] || {};
      if (email && String(a.email || '').toLowerCase() === email) return a.photoUrl || a.fallbackPhoto || '';
    }
    return '';
  }
  function profilePhotoHtml() {
    var src = userPhotoSrc();
    var name = userName();
    if (src) return '<img src="' + h(src) + '" alt="">';
    return '<span class="profile-initials">' + h(rosterInitials(name)) + '</span>';
  }
  function profileMenuHtml() {
    return '<div class="profile-menu" id="profileMenu">' +
      '<button class="user-chip profile-photo" id="profileBtn" type="button" data-pf="1" aria-haspopup="true" aria-expanded="false" aria-label="Account Menu" title="' + h(userName()) + '">' +
        profilePhotoHtml() +
      '</button>' +
      '<div class="profile-drop" id="profileDrop" role="menu">' +
        '<button type="button" role="menuitem" id="myProfile">Profile</button>' +
        '<button type="button" role="menuitem" id="myConnections">Connections</button>' +
        '<button type="button" role="menuitem" id="releaseNotes">Release Notes</button>' +
        (isBrokerAdmin() ? '<a role="menuitem" class="profile-admin" id="adminBtn" href="#/broker-hub">Broker Hub</a>' : '') +
        '<button type="button" role="menuitem" id="signOut">Sign Out</button>' +
      '</div></div>';
  }
  function headerHtml() {
    var p = path();
    function on(prefix) { return p === prefix || (prefix !== '/' && p.indexOf(prefix) === 0) ? ' on' : ''; }
    var resOn = resourcesOn(p) ? ' on' : '';
    return '<header class="top" id="top">' +
      '<a class="brand" href="#/"><img src="assets/logo-white.png" alt="ENESMA Realty"><span class="hub-label">AGENT HUB</span></a>' +
      profileMenuHtml() +
      '<button class="menu-btn icon-btn" id="menuBtn" aria-label="Menu"><span></span><span></span><span></span></button>' +
      '<nav class="nav" id="nav">' +
        '<div class="nav-center">' +
          '<a href="#/" class="' + (p === '/' ? ' on' : '') + '">Home</a>' +
          '<div class="drop' + resOn + '">' +
            '<button class="link caret-label' + resOn + '" type="button" id="resourcesBtn" aria-expanded="false">Resources</button>' +
            '<button class="caret-btn" type="button" aria-label="Resources Menu" aria-expanded="false"><i class="caret"></i></button>' +
            '<div class="drop-menu" id="resourcesMenu">' +
              '<a href="#/branding-media">Branding &amp; Media</a>' +
              '<a href="#/listings">Office Listings</a>' +
              '<a href="#/office-hubs">Office Hubs</a>' +
              '<a href="#/training">Training Library</a>' +
              '<a href="#/calculators">Calculators</a>' +
              '<a href="#/refer">Refer an Agent</a>' +
              '<a href="#/preferred-partners">Preferred Partners</a>' +
              '<a href="' + h(CFG.SHOP || 'https://shop.enesmarealty.com') + '" target="_blank" rel="noopener">Shop</a>' +
            '</div>' +
          '</div>' +
          '<a href="#/agents" class="' + on('/agents') + '">Agents</a>' +
        '</div>' +
      '</nav></header>';
  }
  function tabBarHtml() {
    var p = path();
    function on(prefix) { return p === prefix || (prefix !== '/' && p.indexOf(prefix) === 0) ? ' on' : ''; }
    return '<nav class="tab-bar" id="tabBar" aria-label="App">' +
      '<a href="#/" class="' + (p === '/' ? 'on' : '') + '"><span class="tab-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 11.5L12 4l8 7.5V20H4z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg></span>Home</a>' +
      '<a href="' + h(CFG.TC) + '" target="_blank" rel="noopener"><span class="tab-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="5" y="4" width="14" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8 9h8M8 13h8M8 17h5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></span>Transactions</a>' +
      '<a href="' + h(CFG.ESIGN) + '" target="_blank" rel="noopener"><span class="tab-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 20l4.5-1.2L19 8.3 15.7 5 5.2 15.5 4 20z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg></span>E Sign</a>' +
      '<button type="button" id="tabProfile"><span class="tab-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M5 19c1.2-3.4 3.8-5 7-5s5.8 1.6 7 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></span>Profile</button>' +
    '</nav>';
  }
  function tileImgSrc(url) {
    var s = String(url || '');
    if (!s || /[?&]v=/.test(s)) return s;
    if (/(?:^|\/)assets\/tiles\/(?:broker|calculators-cap-rate|calculators-flip|compliance|hotline|training)\.jpg(?:$|\?)/i.test(s) || /(?:^|\/)assets\/sites\/home-(?:02|04|08|09)\.jpg(?:$|\?)/i.test(s)) {
      return s + (s.indexOf('?') >= 0 ? '&' : '?') + 'v=3';
    }
    return s;
  }
  var SHOT_SIZES = '(max-width: 880px) 92vw, 540px';
  function srcInfo(url) {
    var path = String(url || '').split('?')[0].replace(/^\.\//, '').replace(/^\//, '');
    var map = window.ENESMA_SRC;
    return map && map[path] || null;
  }
  function stemOf(url) {
    return String(url || '').split('?')[0].replace(/\.(jpe?g|png|webp|avif)$/i, '');
  }
  function variantList(url, ext, info) {
    var stem = stemOf(url);
    var parts = [];
    if (info[2] & 4) parts.push(stem + '-800.' + ext + ' 800w');
    parts.push(stem + '.' + ext + ' ' + info[0] + 'w');
    return parts.join(', ');
  }
  function preloadShot(url, info) {
    var stem = stemOf(url);
    var id = 'pre-' + stem.replace(/[^a-z0-9]+/gi, '-');
    if (document.getElementById(id)) return;
    var ext = (info[2] & 1) ? 'avif' : 'webp';
    var link = document.createElement('link');
    link.id = id;
    link.rel = 'preload';
    link.as = 'image';
    link.type = ext === 'avif' ? 'image/avif' : 'image/webp';
    link.setAttribute('imagesrcset', variantList(url, ext, info));
    link.setAttribute('imagesizes', SHOT_SIZES);
    document.head.appendChild(link);
  }
  function pictureTag(url, opts) {
    opts = opts || {};
    var raw = tileImgSrc(url);
    var info = srcInfo(raw);
    var alt = opts.alt || '';
    var cls = opts.cls ? ' class="' + opts.cls + '"' : '';
    var w = info ? info[0] : (opts.w || 1600);
    var ht = info ? info[1] : (opts.h || 900);
    var loading = opts.eager ? 'eager' : 'lazy';
    var pri = opts.eager ? ' fetchpriority="high"' : '';
    var extra = opts.extra || '';
    var img = '<img src="' + h(raw) + '"' + cls + ' alt="' + h(alt) + '" width="' + w + '" height="' + ht + '" loading="' + loading + '" decoding="async"' + pri + extra + '>';
    if (!info || !(info[2] & 3)) return img;
    if (opts.preload) preloadShot(raw, info);
    var sources = '';
    var sizes = opts.sizes || SHOT_SIZES;
    if (info[2] & 1) sources += '<source type="image/avif" srcset="' + h(variantList(raw, 'avif', info)) + '" sizes="' + sizes + '">';
    if (info[2] & 2) sources += '<source type="image/webp" srcset="' + h(variantList(raw, 'webp', info)) + '" sizes="' + sizes + '">';
    return '<picture class="hub-pic">' + sources + img + '</picture>';
  }
  function bgStyle(url) {
    var raw = tileImgSrc(url);
    var info = srcInfo(raw);
    var basic = "url('" + h(raw) + "')";
    if (!info || !(info[2] & 3)) return 'background-image:' + basic;
    var stem = stemOf(raw);
    var parts = [];
    if (info[2] & 1) parts.push("url('" + h(stem + '.avif') + "') type('image/avif')");
    if (info[2] & 2) parts.push("url('" + h(stem + '.webp') + "') type('image/webp')");
    var kind = /\.png(\?|$)/i.test(raw) ? 'image/png' : 'image/jpeg';
    parts.push("url('" + h(raw) + "') type('" + kind + "')");
    return 'background-image:' + basic + ';background-image:image-set(' + parts.join(',') + ')';
  }
  function shotLink(t, i) {
    var href = t.href || '#/';
    var ext = t.ext || /^https?:|^mailto:/i.test(href);
    var open = ext ? ' target="_blank" rel="noopener"' : '';
    var cap = '';
    if (t.steps && t.steps.length) {
      cap = '<span class="cap cap-steps"><span class="tag">' + h(t.foot || '') + '</span><span class="rail">' +
        t.steps.map(function (s) { return '<span>' + h(s) + '</span>'; }).join('') + '</span></span>';
    } else if (t.title) {
      cap = '<span class="cap"><span class="dash"></span>' +
        (t.kicker ? '<span class="kicker">' + h(t.kicker) + '</span>' : '') +
        '<span class="t">' + h(t.title) + '</span>' +
        (t.sub ? '<span class="s">' + h(t.sub) + '</span>' : '') + '</span>';
    }
    var cls = 'shot' + (cap ? ' has-cap' : '');
    var alt = cap && t.title ? '' : (t.alt || '');
    var eager = !(i >= 2);
    return '<a class="' + cls + '" href="' + h(href) + '"' + open + '>' + pictureTag(t.img, { alt: alt, eager: eager, preload: eager, w: 1600, h: 900 }) + cap + '</a>';
  }
  function shotGrid(items) {
    return '<div class="shot-grid" id="hubShots">' + (items || []).map(function (t, i) { return shotLink(t, i); }).join('') + '</div>';
  }
  function templateBars(items) {
    return '<div class="tpl-bars">' + (items || []).map(function (t) {
      var href = t.href || '#/';
      var ext = t.ext || /^https?:|^mailto:/i.test(href);
      var open = ext ? ' target="_blank" rel="noopener"' : '';
      var title = t.title || '';
      if (!title && t.alt) title = String(t.alt).split(/\.\s+/)[0] || '';
      return '<a class="tpl-bar" href="' + h(href) + '"' + open + '><span class="dash"></span><span class="t">' + h(title) + '</span></a>';
    }).join('') + '</div>';
  }
  function footerHtml() {
    return '<div class="foot-wrap"><footer class="foot">' +
      '<div><img src="assets/logo-white.png" alt="ENESMA Realty" style="height:48px;width:auto">' +
      '<p class="tag">UNDERPROMISE &amp; OVERDELIVER</p>' +
      '<div class="eho"><img src="assets/eho-white.png" alt="">DRE# 02452262</div></div>' +
      '<div><h4>Hub</h4><ul>' +
        '<li><a href="#/branding-media">Branding &amp; Media</a></li><li><a href="#/training">Training Library</a></li>' +
        '<li><a href="#/listings">Office Listings</a></li><li><a href="#/calculators">Calculators</a></li>' +
      '</ul></div>' +
      '<div><h4>Support</h4><ul>' +
        '<li><a href="#/agents/enrique-esparza">Contact the Broker</a></li>' +
        '<li><a href="#/compliance/office-policies">Office Policies</a></li>' +
        '<li><a href="#/preferred-partners">Preferred Partners</a></li>' +
      '</ul></div>' +
      '<div><h4>Broker</h4><ul>' +
        '<li><a href="#/agents/enrique-esparza">Enrique Esparza</a></li>' +
        '<li>DRE# 01926362</li><li>Southern California</li>' +
      '</ul></div></footer></div>' +
      '<p class="legal">© 2026 ENESMA Realty. For agent use only.</p>';
  }
  function searchIndex() {
    var items = [
      { t: 'Home', s: 'Agent Hub', h: '#/' },
      { t: 'Transaction Center', s: 'Our Technology', h: CFG.TC },
      { t: 'E Sign', s: 'Our Technology', h: CFG.ESIGN },
      { t: 'E Books', s: 'Our Technology', h: CFG.EBOOKS || CFG.MYBOOKS },
      { t: 'CRM', s: 'Our Technology', h: CFG.CRM },
      { t: 'Open House Dashboard', s: 'Our Technology', h: CFG.OPENHOUSE },
      { t: 'Branding & Media', s: 'Logos, Colors, And Videos', h: '#/branding-media' },
      { t: 'Office Policies', s: 'Policies & Procedures Manual', h: '#/compliance/office-policies' },
    ];
    if (isBrokerAdmin()) items.push({ t: 'Broker Hub', s: 'Onboarding, Offboarding, User Records', h: '#/broker-hub' });
    items.push(
      { t: 'Office Listings', s: 'Current ENESMA Listings', h: '#/listings' },
      { t: 'Office Hubs', s: 'Reserve A Desk Or The Conference Room', h: '#/office-hubs' },
      { t: 'Shop', s: 'Agent Gear, Apparel And Signs', h: CFG.SHOP || 'https://shop.enesmarealty.com' },
      { t: 'Training Library', s: 'Recorded Sessions And Coaching', h: '#/training' },
      { t: 'Calculators', s: 'Flip, Net Sheet, Mortgage And Cap Rate', h: '#/calculators' },
      { t: 'Flip Calculator', s: 'Fix-And-Flip Profit Estimate', h: '#/calculators/flip-calculator' },
      { t: 'Net Sheet', s: 'Seller Net Proceeds Estimate', h: '#/calculators/net-sheet' },
      { t: 'Mortgage Calculator', s: 'Monthly Payment Estimate', h: '#/calculators/mortgage-calculator' },
      { t: 'Cap Rate Calculator', s: 'NOI And Capitalization Rate', h: '#/calculators/cap-rate-calculator' },
      { t: 'Refer an Agent', s: 'Referral Addendum And Incentives', h: '#/refer' },
      { t: 'Agents', s: 'ENESMA Realty Agents', h: '#/agents' },
      { t: 'Preferred Partners', s: 'Escrow, Lenders, Inspectors And More', h: '#/preferred-partners' }
    );
    ((window.HubRoster && HubRoster.agents()) || []).forEach(function (a) {
      items.push({ t: a.name, s: a.title + (a.dre ? ' · DRE# ' + a.dre : ''), h: '#/agents/' + a.slug });
    });
    (C.partners || []).forEach(function (p) { items.push({ t: p.title, s: p.sub, h: p.href }); });
    (C.tech || []).forEach(function (p) { items.push({ t: p.title, s: p.sub, h: p.href }); });
    (C.checklists || []).forEach(function (p) { items.push({ t: p.title, s: 'Transaction Checklist', h: CFG.TC }); });
    return items;
  }
  function searchOverlay() {
    if (!searchOpen) return '';
    return '<div class="search-scrim" id="searchScrim"><div class="search-box"><input id="searchIn" type="search" placeholder="Search tools, forms, calculators, or agents..." autofocus><div id="searchHits"></div></div></div>';
  }

  var HERO_CACHE = '2';

  function heroClipSrcs() {
    var q = '?v=' + HERO_CACHE;
    return [
      'assets/hero/hero-01-santa-monica.mp4' + q,
      'assets/hero/hero-02-hollywood.mp4' + q,
      'assets/hero/hero-03-downtown-la.mp4' + q,
      'assets/hero/hero-04-big-bear.mp4' + q,
      'assets/hero/hero-05-palm-springs.mp4' + q,
      'assets/hero/hero-06-palos-verdes.mp4' + q,
      'assets/hero/hero-07-catalina.mp4' + q,
      'assets/hero/hero-08-marina-del-rey.mp4' + q,
      'assets/hero/hero-09-beverly-hills.mp4' + q,
      'assets/hero/hero-10-long-beach.mp4' + q,
      'assets/hero/hero-11-redondo-beach.mp4' + q,
      'assets/hero/hero-12-san-diego.mp4' + q
    ];
  }
  function heroVideos() {
    return '<div class="hero-videos" aria-hidden="true">' +
      '<video class="on" autoplay muted playsinline webkit-playsinline preload="none"></video>' +
      '<video muted playsinline webkit-playsinline preload="none"></video>' +
      '</div>';
  }
  function eventsInner() {
    if (!privHave) return '';
    var ev = upcomingEvents();
    if (!ev.length) return '';
    return '<div class="grid-2">' + ev.map(function (e) {
      return '<a class="event" href="' + h(e.href) + '" target="_blank" rel="noopener" style="' + bgStyle(e.img) + '">' +
        '<div class="cap"><div class="date">' + h(e.mon) + '<b>' + h(e.day) + '</b></div>' +
        '<div class="dash"></div><h3>' + h(e.title) + '</h3><p>' + h(e.meta) + '</p></div></a>';
    }).join('') + '</div>';
  }
  var attentionItems = [];
  function ourTechnology() {
    return [
      { title: 'Transaction Center', href: CFG.TC, img: 'assets/tech/transaction-center-logo.svg', phoneImg: 'assets/tech/transaction-center-logo-phone.svg?v=2' },
      { title: 'CRM', href: CFG.CRM, img: 'assets/tech/crm-logo.svg' },
      { title: 'E Sign', href: CFG.ESIGN, img: 'assets/tech/esign-logo.svg' },
      { title: 'E Books', href: CFG.EBOOKS || CFG.MYBOOKS, img: 'assets/tech/ebooks-logo.svg' },
      { title: 'Open House Dashboard', href: CFG.OPENHOUSE, img: 'assets/tech/openhouse-tile.svg' }
    ];
  }
  function brokerageHub() {
    return [
      { title: 'Branding & Media', href: '#/branding-media', img: 'assets/sites/home-02.jpg' },
      { title: 'Office Listings', href: '#/listings', img: 'assets/tiles/listings.jpg' },
      { title: 'Office Hubs', href: '#/office-hubs', img: 'assets/tiles/officehubs.jpg' },
      { title: 'Training Library', href: '#/training', img: 'assets/tiles/training.jpg' },
      { title: 'Calculators', href: '#/calculators', img: 'assets/sites/home-07.jpg' },
      { title: 'Agents', href: '#/agents', img: 'assets/sites/home-05.jpg' },
      { title: 'Refer an Agent', href: '#/refer', img: 'assets/tiles/broker.jpg' },
      { title: 'Preferred Partners', href: '#/preferred-partners', img: 'assets/sites/partners-tile.jpg' },
      { title: 'Shop', href: CFG.SHOP || 'https://shop.enesmarealty.com', img: 'assets/sites/home-shop.jpg', ext: true }
    ];
  }
  function techCard(t) {
    var img = '<img src="' + h(t.img) + '" alt="">';
    var logo = t.phoneImg
      ? '<picture><source srcset="' + h(t.phoneImg) + '">' + img + '</picture>'
      : img;
    return '<a class="tech-tile' + (t.phoneImg ? ' tech-tile-tc' : '') + '" href="' + h(t.href) + '" target="_blank" rel="noopener" aria-label="' + h(t.title) + '" title="' + h(t.title) + '">' +
      '<span class="tech-logo">' + logo + '</span></a>';
  }
  function hubTile(t) {
    var ext = t.ext || /^https?:/i.test(t.href);
    return '<a class="hub-tile" href="' + h(t.href) + '"' + (ext ? ' target="_blank" rel="noopener"' : '') + ' style="' + bgStyle(t.img) + '">' +
      '<span class="hub-tile-name">' + h(t.title) + '</span></a>';
  }
  function attentionHtml() {
    if (!attentionItems.length) return '';
    return '<section class="attention" id="needsAttention"><h2>Needs Attention</h2><div class="attention-list">' +
      attentionItems.map(function (it) {
        return '<div class="attention-row">' +
          '<span class="attention-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 11.5L12 4l8 7.5V20H4z" fill="none" stroke="currentColor" stroke-width="1.7"/></svg></span>' +
          '<span class="attention-title">' + h(it.title) + '</span>' +
          (it.badge && it.badge !== 'Review' ? '<span class="attention-badge">' + h(it.badge) + '</span>' : '') +
          '<a class="attention-review" href="' + h(it.href) + '" target="_blank" rel="noopener">Review</a>' +
        '</div>';
      }).join('') + '</div></section>';
  }
  function homeSearchHtml() {
    return '<div class="home-search"><label class="sr-only" for="homeSearch">Search</label>' +
      '<span class="home-search-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M15.5 15.5L21 21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></span>' +
      '<input id="homeSearch" type="search" placeholder="Search tools, forms, calculators, or agents..." autocomplete="off">' +
      '<div class="home-search-hits" id="homeSearchHits" hidden></div></div>';
  }
  function pageHome() {
    var events = eventsInner();
    return '<div class="home-v2"><div class="wrap">' +
      homeSearchHtml() +
      '<div id="attentionMount">' + attentionHtml() + '</div>' +
      '<section class="home-block"><div class="tech-grid-v2">' + ourTechnology().map(techCard).join('') + '</div></section>' +
      '<section class="home-block"><h2>Resources</h2><div class="hub-grid">' + brokerageHub().map(hubTile).join('') + '</div></section>' +
      (events ? '<section class="home-block"><h2>Upcoming Events</h2><div id="hubEvents">' + events + '</div></section>' : '<div id="hubEvents" hidden></div>') +
      '</div></div>';
  }
  function pageCompliance() {
    return pageHero('COMPLIANCE', 'assets/banners/compliance.jpg') +
      '<section class="section"><div class="wrap">' + shotGrid(C.site && C.site.compliance) + '</div></section>';
  }
  function pageChecklists() {
    return pageHero('TRANSACTION CHECKLISTS', 'assets/banners/compliance.jpg') + privateGrid(C.site && C.site.checklists);
  }
  function pageLegal() {
    var L = C.legal || {};
    if (!L.items) return pageHero('C.A.R. LEGAL HOTLINE', 'assets/banners/compliance.jpg') + whenPrivate(privateMissing());
    var qa = (L.items || []).map(function (it) {
      return '<h3>' + h(it.q) + '</h3>' + it.a;
    }).join('');
    return pageHero('C.A.R. LEGAL HOTLINE', 'assets/banners/compliance.jpg') +
      '<section class="section"><div class="wrap">' +
      '<div class="hotline-card"><p class="kicker">' + h(L.title || 'Member Legal Services') + '</p>' +
      '<a class="tel" href="tel:+12137398282">' + h(L.tel) + '</a>' +
      '<p>' + h(L.revised) + '</p>' +
      '<p class="note">Designated REALTORS®, Broker/Owners, and Office Managers may also call <a href="tel:+12137398350">' + h(L.brokerTel) + '</a>.</p></div>' +
      '<div class="qa">' + qa + '</div></div></section>';
  }
  function pageOfficeDocs() {
    return pageHero('OFFICE DOCUMENTS', 'assets/banners/compliance.jpg') + privateGrid(C.site && C.site.officeDocs);
  }
  function pagePolicies() {
    if (!window.HUB_POLICIES || typeof window.HUB_POLICIES !== 'string') return whenPrivate(privateMissing());
    return '<section class="section"><div class="wrap policy-doc">' + HubPolicy.present(window.HUB_POLICIES, C) + '</div></section>';
  }
  // Signed W-9: served only to signed-in users by the TC API (hubW9). Never a public file.
  var w9Url = '';
  function pageW9() {
    return pageHero('W-9 (ENESMA REALTY)', 'assets/banners/compliance.jpg') +
      '<section class="section"><div class="wrap" id="w9Mount" style="text-align:center"><p>Preparing the signed W-9…</p></div></section>';
  }
  function bindW9() {
    var m = qs('#w9Mount');
    if (!m) return;
    function show() {
      m.innerHTML = '<p>ENESMA Realty’s signed Form W-9 (for escrow, title and vendors). Please share it only with parties to your transaction.</p>' +
        '<p class="policy-actions"><a class="btn gold" href="' + h(w9Url) + '" target="_blank" rel="noopener">Open W-9</a> ' +
        '<a class="btn" href="' + h(w9Url) + '" download="ENESMA-Realty-W9.pdf">Download PDF</a></p>';
    }
    if (w9Url) { show(); return; }
    Auth.api('hubW9').then(function (d) {
      var bin = atob(d.base64), bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      w9Url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      if (qs('#w9Mount') === m) show();
    }).catch(function (err) {
      if (qs('#w9Mount') !== m) return;
      m.innerHTML = '<p>We couldn’t load the W-9 right now' + (err && err.message ? ' (' + h(err.message) + ')' : '') + '. Please refresh, or sign in again.</p>';
    });
  }
  // Private files (CDA, invoice, checklists, policies PDF): served only to signed-in users by the TC API (hubFile).
  // The Drive files stay owner-only; a tile links to #/file/<key>.
  var fileUrls = {};
  function fileKey() { var p = path(); return p.indexOf('/file/') === 0 ? decodeURIComponent(p.slice(6)) : ''; }
  function pageFile() {
    return pageHero('DOCUMENT', 'assets/banners/compliance.jpg') +
      '<section class="section"><div class="wrap" id="fileMount" style="text-align:center"><p>Preparing your document…</p></div></section>';
  }
  function bindFile() {
    var m = qs('#fileMount'), key = fileKey();
    if (!m || !key) return;
    function show(f) {
      var isPdf = f.mime === 'application/pdf';
      m.innerHTML = '<p><b>' + h(f.name) + '</b></p>' +
        (isPdf ? '' : '<p>Download it, then open it in Excel or upload it to your own Google Drive to fill it in.</p>') +
        '<p class="policy-actions">' + (isPdf ? '<a class="btn gold" href="' + h(f.url) + '" target="_blank" rel="noopener">Open</a> ' : '') +
        '<a class="btn' + (isPdf ? '' : ' gold') + '" href="' + h(f.url) + '" download="' + h(f.name) + '">Download</a></p>' +
        '<p style="font-size:.9em;opacity:.75">For ENESMA agents only. Please don’t forward this file outside your transaction.</p>';
    }
    if (fileUrls[key]) { show(fileUrls[key]); return; }
    Auth.api('hubFile', { key: key }).then(function (d) {
      var bin = atob(d.base64), bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      fileUrls[key] = { name: d.name, mime: d.mime, url: URL.createObjectURL(new Blob([bytes], { type: d.mime })) };
      if (qs('#fileMount') === m) show(fileUrls[key]);
    }).catch(function (err) {
      if (qs('#fileMount') !== m) return;
      m.innerHTML = '<p>We couldn’t load this document right now' + (err && err.message ? ' (' + h(err.message) + ')' : '') + '. Please refresh, or sign in again.</p>';
    });
  }
  // Brokerage-internal Hub content comes from the TC API (hubPrivate) after sign-in, not from public files.
  // policies, policies2, policies3, … are joined into window.HUB_POLICIES. There is no key whitelist.
  var privLoaded = false;
  var privHave = false;
  var privFailed = false;
  var pendingContent = null;
  var tilesMarked = false;
  var privFlight = null;
  function applyPrivate(c, fromNetwork) {
    var box = { policies: window.HUB_POLICIES, C: C };
    HubPolicy.applyTo(c, box);
    window.HUB_POLICIES = box.policies;
    privHave = true;
    if (fromNetwork) {
      privLoaded = true;
      privFailed = false;
    }
    if (window.HubRoster && HubRoster.reenrich) {
      try { HubRoster.reenrich(); } catch (e) {}
    }
  }
  function wipePrivateMemory() {
    privLoaded = false;
    privHave = false;
    privFailed = false;
    pendingContent = null;
    cachedName = '';
    tilesMarked = false;
    Object.keys(C).forEach(function (k) { delete C[k]; });
    window.HUB_POLICIES = '';
  }
  function loadErrorHtml(id) {
    return '<div class="hub-retry"><p>Couldn\'t load</p><button type="button" class="btn" id="' + (id || 'hubRetry') + '">Retry</button></div>';
  }
  function whenPrivate(readyHtml) {
    if (privHave) return readyHtml;
    if (privFailed) return '<section class="section"><div class="wrap">' + loadErrorHtml() + '</div></section>';
    return '<section class="section"><div class="wrap"><div class="shot-grid" id="hubShots"></div></div></section>';
  }
  function privateMissing() {
    return '<section class="section"><div class="wrap" style="text-align:center"><p>This section is for signed-in ENESMA agents and couldn’t load right now. Please refresh the page, or sign out and sign in again.</p></div></section>';
  }
  function privateGrid(items) {
    if (items && items.length) return '<section class="section"><div class="wrap">' + shotGrid(items) + '</div></section>';
    return whenPrivate(privateMissing());
  }
  function copyBtn(value) {
    return '<button type="button" class="copy-hex" data-copy="' + h(value) + '" aria-label="Copy ' + h(value) + '">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="11" height="11" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M5 16V5h11" fill="none" stroke="currentColor" stroke-width="1.7"/></svg></button>';
  }
  function pageBrandingMedia() {
    var logos = [
      { name: 'Black', src: 'assets/logo-black.png', svg: '', tone: 'light', file: 'ENESMA-Logo-Black.png' },
      { name: 'White', src: 'assets/logo-white.png', svg: '', tone: 'dark', file: 'ENESMA-Logo-White.png' },
      { name: 'Aztec Gold', src: 'assets/logo-gold.png', svg: 'assets/logo-gold.svg', tone: 'dark', file: 'ENESMA-Logo-Gold.png' }
    ].map(function (l) {
      return '<figure class="brand-logo ' + l.tone + '">' +
        '<img src="' + h(l.src) + '" alt="' + h(l.name) + '">' +
        '<a class="brand-dl" href="' + h(l.src) + '" download="' + h(l.file) + '">Download</a>' +
        '</figure>';
    }).join('');
    var colors = [
      { name: 'Rocket Black', hex: '#000007', bg: '#000007' },
      { name: 'Universal White', hex: '#FBFBFB', bg: '#FBFBFB', border: true },
      { name: 'Aztec Gold', hex: '#EAD59E–#D5BE87', bg: 'linear-gradient(135deg, #EAD59E 0%, #D5BE87 100%)', copy: '#EAD59E' },
      { name: 'Illyrian Red', hex: '#EF0207–#9A0007', bg: 'linear-gradient(135deg, #EF0207 0%, #9A0007 100%)', copy: '#EF0207' }
    ].map(function (c) {
      return '<figure class="brand-swatch' + (c.border ? ' lined' : '') + '">' +
        '<div class="brand-chip" style="background:' + c.bg + '"></div>' +
        '<figcaption><code>' + h(c.hex) + '</code><b>' + h(c.name) + '</b>' + copyBtn(c.copy || c.hex) + '</figcaption></figure>';
    }).join('');
    var videos = [
      { title: 'ENESMA Brokerage Reel', src: 'assets/hero/hero-01-santa-monica.mp4', poster: 'assets/branding/reel-santa-monica.jpg', file: 'ENESMA-Brokerage-Reel.mp4' },
      { title: 'Agent Recruitment', src: 'assets/hero/hero-02-hollywood.mp4', poster: 'assets/branding/reel-hollywood.jpg', file: 'ENESMA-Agent-Recruitment.mp4' },
      { title: 'Luxury Listing Promo', src: 'assets/hero/hero-09-beverly-hills.mp4', poster: 'assets/branding/reel-beverly-hills.jpg', file: 'ENESMA-Luxury-Listing-Promo.mp4' }
    ].map(function (v) {
      return '<figure class="brand-video">' +
        '<video playsinline muted loop preload="metadata" poster="' + h(v.poster) + '" src="' + h(v.src) + '"></video>' +
        '<button type="button" class="brand-play" aria-label="Play ' + h(v.title) + '"></button>' +
        '<figcaption>' + h(v.title) + '</figcaption>' +
        '<a class="brand-dl red" href="' + h(v.src) + '" download="' + h(v.file) + '">Download</a></figure>';
    }).join('');
    var holidays = (C.holidays || []).map(function (x) {
      var src = x.video || '';
      var poster = x.poster || x.img || '';
      var title = x.title || 'Holiday';
      var file = (src.split('/').pop() || 'holiday.mp4');
      return '<figure class="holiday-tile" data-title="' + h(title) + '" data-state="paused">' +
        '<div class="holiday-stage">' +
        '<img class="holiday-poster" src="' + h(poster) + '" alt="" width="1080" height="1920" draggable="false">' +
        '<video playsinline webkit-playsinline muted loop preload="metadata" disablepictureinpicture disableremoteplayback width="1080" height="1920" poster="' + h(poster) + '" src="' + h(src) + '"></video>' +
        '<button type="button" class="holiday-play" aria-label="Play ' + h(title) + '" aria-pressed="false"></button>' +
        '</div>' +
        '<figcaption>' + h(title) + '</figcaption>' +
        '<a class="holiday-dl" href="' + h(src) + '" download="' + h(file) + '" aria-label="Download ' + h(title) + ' MP4">Download</a>' +
        '</figure>';
    }).join('');
    return '<div class="brand-page"><div class="wrap">' +
      '<h1>Branding &amp; Media</h1>' +
      '<section class="home-block"><h2>Official Logos</h2><div class="brand-logos">' + logos + '</div></section>' +
      '<section class="home-block"><h2>Brand Colors</h2><div class="brand-colors">' + colors + '</div></section>' +
      '<section class="home-block"><h2>Social Media Videos</h2><div class="brand-videos">' + videos + '</div>' +
      (holidays ? '<div class="holidays brand-holidays">' + holidays + '</div>' : '') +
      '</section></div></div>';
  }
  function pageAdmin() {
    if (S.user && !isBrokerAdmin()) {
      setTimeout(function () { if (location.hash !== '#/') location.hash = '#/'; }, 0);
      return pageHome();
    }
    return '<div class="admin-page"><div class="wrap" id="adminMount"></div></div>';
  }
  function pageMarketing() {
    var colors = (C.colors || []).map(function (c) {
      var bg = c.bg || c.hex;
      return '<figure class="swatch"><div class="chip" style="background:' + h(bg) + (c.hex === '#FBFBFB' ? ';border-bottom:1px solid #ececec' : '') + '"></div>' +
        '<figcaption><b>' + h(c.name) + '</b><code>' + h(c.hex) + '</code></figcaption></figure>';
    }).join('');
    var logos = [
      { src: 'assets/logo-white.png', name: 'White', tone: 'dark' },
      { src: 'assets/logo-black.png', name: 'Black', tone: 'light' },
      { src: 'assets/logo-gold.png', name: 'Aztec Gold', tone: 'dark' },
      { src: 'assets/logo-red.png', name: 'Illyrian Red', tone: 'light' },
      { src: 'assets/logo-gold-foil.png', name: 'Gold Foil', tone: 'dark' }
    ].map(function (l) {
      var stage = l.tone === 'dark'
        ? 'background:#000007;padding:36px 32px'
        : 'background:#ffffff;padding:36px 32px;border:1px solid #ececec';
      return '<figure class="logo-card ' + l.tone + '" style="' + stage + '"><img src="' + h(l.src) + '" alt="' + h(l.name) + ' wordmark"></figure>';
    }).join('');
    return pageHero('MARKETING', 'assets/banners/marketing.jpg') +
      '<section class="section"><div class="wrap">' +
      sectionHead('Templates', '') +
      templateBars(C.site && C.site.marketing) +
      '<div style="height:56px"></div>' +
      sectionHead('Logos', '') +
      '<p class="save-hint">Press and hold a wordmark, or right-click it, to save the image.</p>' +
      '<div class="grid-2 logo-pair">' + logos + '</div>' +
      sectionHead('Colors', '') +
      '<div class="swatches">' + colors + '</div>' +
      '</div></section>';
  }
  function pageHolidays() {
    var figs = (C.holidays || []).map(function (x) {
      var src = x.video || '';
      var poster = x.poster || x.img || '';
      var title = x.title || 'Holiday';
      var file = (src.split('/').pop() || 'holiday.mp4');
      return '<figure class="holiday-tile" data-title="' + h(title) + '" data-state="paused">' +
        '<div class="holiday-stage">' +
        '<img class="holiday-poster" src="' + h(poster) + '" alt="" width="1080" height="1920" draggable="false">' +
        '<video playsinline webkit-playsinline muted loop preload="metadata" disablepictureinpicture disableremoteplayback width="1080" height="1920" poster="' + h(poster) + '" src="' + h(src) + '"></video>' +
        '<button type="button" class="holiday-play" aria-label="Play ' + h(title) + '" aria-pressed="false">' +
        '<span class="holiday-cue" aria-hidden="true">TAP TO PLAY · HOLD TO SAVE</span></button>' +
        '</div>' +
        '<figcaption>' + h(title) + '</figcaption>' +
        '<a class="holiday-dl" href="' + h(src) + '" download="' + h(file) + '" aria-label="Download ' + h(title) + ' MP4">Download</a>' +
        '</figure>';
    }).join('');
    return pageHero('HOLIDAYS', 'assets/banners/holidays.jpg') +
      '<section class="section"><div class="wrap">' +
      '<p class="save-hint">Tap to play. Tap Download, or press and hold the video, to save it to your phone. Add your photo and info in the empty space at the bottom.</p>' +
      '<div class="holidays">' + figs + '</div>' +
      '</div></section>';
  }
  function clearHolidayBindings() {
    holidayCleanups.forEach(function (fn) {
      try { fn(); } catch (e) {}
    });
    holidayCleanups = [];
  }
  function holidayFileName(url, fallback) {
    var clean = String(url || '').split('?')[0].split('#')[0];
    var name = clean.split('/').pop() || fallback || 'holiday.mp4';
    try { name = decodeURIComponent(name); } catch (e) {}
    if (!/\.mp4$/i.test(name)) name += '.mp4';
    return name;
  }
  // iOS only offers Save Video for a video/mp4 File whose name ends in .mp4.
  function holidayVideoFile(blob, filename) {
    return new File([blob], holidayFileName(filename), { type: 'video/mp4' });
  }
  function holidaySaveOpensTab() {
    var ua = navigator.userAgent || '';
    var plat = navigator.platform || '';
    if (/iPad|iPhone|iPod/i.test(ua)) return true;
    return plat === 'MacIntel' && navigator.maxTouchPoints > 1;
  }
  function canShareHolidayFile(file) {
    if (!file || !navigator.share || !navigator.canShare) return false;
    try { return navigator.canShare({ files: [file] }); }
    catch (e) { return false; }
  }
  function holidayFileShareAvailable() {
    if (holidayShareProbe != null) return holidayShareProbe;
    holidayShareProbe = false;
    if (!navigator.share || !navigator.canShare || typeof File !== 'function') return false;
    try {
      holidayShareProbe = !!navigator.canShare({
        files: [new File(['0'], 'holiday.mp4', { type: 'video/mp4' })]
      });
    } catch (e) {
      holidayShareProbe = false;
    }
    return holidayShareProbe;
  }
  // iOS/iPadOS, and any browser that can share a video file, must keep the user gesture.
  function holidayShareNeedsFile() {
    return holidaySaveOpensTab() || holidayFileShareAvailable();
  }
  function startHolidayPrefetch(job) {
    holidayPrefetchActive += 1;
    holidayFileTasks[job.url] = fetch(job.url, { credentials: 'same-origin' })
      .then(function (res) {
        if (!res.ok) throw new Error('video fetch failed');
        return res.blob();
      })
      .then(function (blob) {
        var file = holidayVideoFile(blob, job.filename || job.url);
        holidayFiles[job.url] = file;
        return file;
      })
      .catch(function () {
        delete holidayFileTasks[job.url];
      })
      .then(function () {
        var file = holidayFiles[job.url] || null;
        holidayPrefetchActive -= 1;
        notifyHolidayFile(job.url, file);
        pumpHolidayPrefetch();
      });
  }
  function pumpHolidayPrefetch() {
    while (holidayPrefetchActive < 2 && holidayPrefetchQueue.length) {
      var job = holidayPrefetchQueue.shift();
      if (!job || !job.url || holidayFiles[job.url] || holidayFileTasks[job.url]) {
        if (job && job.url && holidayFiles[job.url]) notifyHolidayFile(job.url, holidayFiles[job.url]);
        continue;
      }
      startHolidayPrefetch(job);
    }
  }
  function notifyHolidayFile(url, file) {
    var waiters = holidayFileWaiters[url];
    if (!waiters) return;
    delete holidayFileWaiters[url];
    waiters.forEach(function (resolve) {
      try { resolve(file || null); } catch (e) {}
    });
  }
  function whenHolidayFile(url) {
    if (!url) return Promise.resolve(null);
    if (holidayFiles[url]) return Promise.resolve(holidayFiles[url]);
    var task = holidayFileTasks[url];
    if (task && typeof task.then === 'function') {
      return task.then(function () { return holidayFiles[url] || null; });
    }
    return new Promise(function (resolve) {
      if (!holidayFileWaiters[url]) holidayFileWaiters[url] = [];
      holidayFileWaiters[url].push(resolve);
    });
  }
  function prioritizeHolidayPrefetch(url, filename) {
    if (!url || holidayFiles[url] || holidayFileTasks[url]) return;
    holidayPrefetchQueue = holidayPrefetchQueue.filter(function (job) { return job.url !== url; });
    holidayPrefetchQueue.unshift({ url: url, filename: filename || holidayFileName(url) });
    pumpHolidayPrefetch();
  }
  function openHolidayVideo(url) {
    var opened = null;
    try { opened = window.open(url, '_blank'); } catch (e) {}
    if (opened) {
      try { opened.opener = null; } catch (e2) {}
      return;
    }
    window.location.assign(url);
  }
  function downloadHolidayFile(url, filename) {
    var a = document.createElement('a');
    a.href = url;
    a.setAttribute('download', filename || holidayFileName(url));
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      if (a.parentNode) a.parentNode.removeChild(a);
    }, 0);
  }
  function saveHolidayVideo(url, filename, title, onSettled) {
    if (!url) return false;
    var name = holidayFileName(filename || url);
    var source = holidayFiles[url];
    var file = null;
    // Share needs the File already in hand. Waiting on a fetch drops the iOS user gesture.
    // Rebuild from the fetched blob so the type is video/mp4 and the name ends in .mp4
    // even when the response type is empty or wrong. title is not forwarded: iOS drops
    // Save Video when title, text, or url is included with the file.
    if (source) {
      try { file = holidayVideoFile(source, name); }
      catch (e) { file = null; }
    }
    if (file && navigator.share && navigator.canShare) {
      var canShare = false;
      try { canShare = navigator.canShare({ files: [file] }); }
      catch (e) { canShare = false; }
      if (canShare) {
        var finish = function (err) {
          if (typeof onSettled === 'function') onSettled(err || null);
          if (!err || err.name === 'AbortError') return;
          if (holidaySaveOpensTab()) openHolidayVideo(url);
          else downloadHolidayFile(url, name);
        };
        try {
          var shared = navigator.share({ files: [file] });
          if (shared && typeof shared.then === 'function') {
            shared.then(function () { finish(null); }, function (err) {
              finish(err || new Error('share failed'));
            });
          } else {
            finish(null);
          }
        } catch (err) {
          finish(err);
        }
        return true;
      }
    }
    prioritizeHolidayPrefetch(url, name);
    if (holidayShareNeedsFile()) return false;
    downloadHolidayFile(url, name);
    return false;
  }
  function primeHolidayVideo(video) {
    video.muted = true;
    video.defaultMuted = true;
    video.setAttribute('muted', '');
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', '');
    video.loop = true;
    video.autoplay = false;
    video.controls = false;
    video.removeAttribute('controls');
  }
  function bindHolidayTiles() {
    var root = qs('.holidays');
    if (!root) return;
    var HOLD_MS = 500;
    var MOVE_PX = 14;
    qsa('.holiday-tile', root).forEach(function (tile) {
      var stage = qs('.holiday-stage', tile);
      var video = qs('video', tile);
      var poster = qs('.holiday-poster', tile);
      var link = qs('.holiday-dl', tile);
      if (!stage || !video) return;
      primeHolidayVideo(video);
      var info = {
        url: (link && link.getAttribute('href')) || video.getAttribute('src') || '',
        filename: (link && link.getAttribute('download')) || '',
        title: tile.getAttribute('data-title') || 'Holiday'
      };
      if (!info.filename) info.filename = holidayFileName(info.url);
      var timer = null;
      var down = false;
      var armed = false;
      var moved = false;
      var suppressClick = false;
      var startX = 0;
      var startY = 0;
      var startedAt = 0;
      var savedAt = 0;
      var prepareGen = 0;
      function clearTimer() {
        if (timer) {
          clearTimeout(timer);
          timer = null;
        }
      }
      function blockNextClick() {
        suppressClick = true;
      }
      function fitFrame() {
        var rect = stage.getBoundingClientRect();
        var w = rect.width;
        var h = rect.height;
        if (!w || !h) return;
        [poster, video].forEach(function (el) {
          if (!el) return;
          el.style.position = 'absolute';
          el.style.left = '0';
          el.style.top = '0';
          el.style.width = w + 'px';
          el.style.height = h + 'px';
          el.style.maxWidth = 'none';
          el.style.objectFit = 'contain';
          el.style.objectPosition = 'center center';
        });
      }
      function sync() {
        var playing = !video.paused && !video.ended;
        tile.setAttribute('data-state', playing ? 'playing' : 'paused');
        var btn = qs('.holiday-play', tile);
        if (!btn) return;
        btn.setAttribute('aria-pressed', playing ? 'true' : 'false');
        btn.setAttribute('aria-label', (playing ? 'Pause ' : 'Play ') + info.title);
      }
      function togglePlay() {
        primeHolidayVideo(video);
        if (!video.paused && !video.ended) {
          video.pause();
          sync();
          return;
        }
        qsa('video', root).forEach(function (other) {
          if (other !== video) other.pause();
        });
        tile.setAttribute('data-state', 'playing');
        video.classList.add('is-shown');
        var pending = video.play();
        if (pending && typeof pending.then === 'function') {
          pending.then(function () {
            video.classList.add('is-shown');
            sync();
          }).catch(function (err) {
            if (video.paused) video.classList.remove('is-shown');
            if (err && err.name === 'AbortError') {
              sync();
              return;
            }
            sync();
          });
        } else {
          sync();
        }
      }
      function restoreDownloadLabel() {
        if (!link) return;
        link.textContent = 'Download';
        link.classList.remove('is-preparing');
        link.classList.remove('is-save-ready');
        link.setAttribute('aria-label', 'Download ' + info.title + ' MP4');
      }
      function stageHolidaySave() {
        prioritizeHolidayPrefetch(info.url, info.filename);
        if (!link) {
          whenHolidayFile(info.url).then(function (file) {
            if (!file) openHolidayVideo(info.url);
          });
          return;
        }
        if (link.classList.contains('is-preparing')) return;
        var gen = ++prepareGen;
        link.textContent = 'Preparing…';
        link.classList.add('is-preparing');
        link.classList.remove('is-save-ready');
        link.setAttribute('aria-label', 'Preparing ' + info.title);
        whenHolidayFile(info.url).then(function (file) {
          if (gen !== prepareGen || !link.isConnected) return;
          if (file && canShareHolidayFile(file)) {
            link.textContent = 'Tap To Save';
            link.classList.remove('is-preparing');
            link.classList.add('is-save-ready');
            link.setAttribute('aria-label', 'Tap To Save ' + info.title);
            return;
          }
          restoreDownloadLabel();
          openHolidayVideo(info.url);
        });
      }
      // Share immediately when the File is ready. Otherwise keep the gesture for the next tap.
      function beginHolidaySave(fromLink) {
        prioritizeHolidayPrefetch(info.url, info.filename);
        var file = holidayFiles[info.url];
        if (file && canShareHolidayFile(file)) {
          saveHolidayVideo(info.url, info.filename, info.title, restoreDownloadLabel);
          return true;
        }
        if (!file && holidayShareNeedsFile()) {
          stageHolidaySave();
          return true;
        }
        if (holidaySaveOpensTab()) {
          openHolidayVideo(info.url);
          return true;
        }
        if (fromLink) return false;
        downloadHolidayFile(info.url, info.filename);
        return true;
      }
      function save(force) {
        if (!force && savedAt && (Date.now() - savedAt) < 900) return;
        savedAt = Date.now();
        beginHolidaySave(false);
      }
      function cancelHold() {
        down = false;
        armed = false;
        stage.classList.remove('is-holding');
        clearTimer();
      }
      function onPointerDown(e) {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        clearTimer();
        down = true;
        armed = false;
        moved = false;
        suppressClick = false;
        startX = e.clientX;
        startY = e.clientY;
        startedAt = Date.now();
        stage.classList.remove('is-holding');
        prioritizeHolidayPrefetch(info.url, info.filename);
        timer = setTimeout(function () {
          timer = null;
          if (!down || moved) return;
          armed = true;
          stage.classList.add('is-holding');
        }, HOLD_MS);
      }
      function onPointerMove(e) {
        if (!down) return;
        var dx = e.clientX - startX;
        var dy = e.clientY - startY;
        if ((dx * dx + dy * dy) > (MOVE_PX * MOVE_PX)) {
          moved = true;
          cancelHold();
        }
      }
      function onPointerUp(e) {
        if (!down) return;
        var held = armed || (Date.now() - startedAt) >= HOLD_MS;
        var drifted = moved;
        cancelHold();
        moved = false;
        if (drifted) return;
        if (held) {
          blockNextClick();
          save();
          return;
        }
        if (!e.pointerType || e.pointerType !== 'mouse') {
          blockNextClick();
          togglePlay();
        }
      }
      function onPointerLeave(e) {
        if (!down) return;
        if (e.pointerType === 'mouse' && e.buttons) {
          moved = true;
          cancelHold();
        }
      }
      function onContextMenu(e) {
        e.preventDefault();
        cancelHold();
        moved = false;
        blockNextClick();
        save();
      }
      function onClick(e) {
        if (e.button !== 0) {
          e.preventDefault();
          return;
        }
        var blocked = suppressClick;
        suppressClick = false;
        if (blocked) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        togglePlay();
      }
      function onKeyDown(e) {
        if (e.key === 'Enter' || e.key === ' ') suppressClick = false;
      }
      function onDownloadClick(e) {
        if (beginHolidaySave(true)) e.preventDefault();
      }
      function onMedia() {
        if (!video.paused && !video.ended) video.classList.add('is-shown');
        sync();
      }
      function onPointerCancel() {
        if (!down) return;
        moved = true;
        cancelHold();
      }
      stage.addEventListener('pointerdown', onPointerDown);
      stage.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerCancel);
      stage.addEventListener('pointerleave', onPointerLeave);
      stage.addEventListener('contextmenu', onContextMenu);
      stage.addEventListener('auxclick', function (e) {
        e.preventDefault();
        blockNextClick();
      });
      stage.addEventListener('click', onClick);
      stage.addEventListener('keydown', onKeyDown);
      if (link) link.addEventListener('click', onDownloadClick);
      video.addEventListener('play', onMedia);
      video.addEventListener('playing', onMedia);
      video.addEventListener('pause', onMedia);
      video.addEventListener('ended', onMedia);
      video.addEventListener('loadedmetadata', fitFrame);
      fitFrame();
      requestAnimationFrame(fitFrame);
      if (window.ResizeObserver) {
        var ro = new ResizeObserver(fitFrame);
        ro.observe(stage);
        holidayCleanups.push(function () { ro.disconnect(); });
      }
      if (window.IntersectionObserver) {
        var io = new IntersectionObserver(function (entries) {
          entries.forEach(function (entry) {
            if (!entry.isIntersecting) return;
            prioritizeHolidayPrefetch(info.url, info.filename);
            io.disconnect();
          });
        }, { rootMargin: '200px' });
        io.observe(tile);
        holidayCleanups.push(function () { io.disconnect(); });
      } else {
        prioritizeHolidayPrefetch(info.url, info.filename);
      }
      sync();
      holidayCleanups.push(clearTimer);
      holidayCleanups.push(function () { prepareGen += 1; });
      holidayCleanups.push(function () {
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointercancel', onPointerCancel);
      });
    });
    function onViewport() {
      qsa('.holiday-stage', root).forEach(function (stage) {
        var tile = stage.closest ? stage.closest('.holiday-tile') : null;
        var poster = tile ? qs('.holiday-poster', tile) : null;
        var video = tile ? qs('video', tile) : null;
        var rect = stage.getBoundingClientRect();
        var w = rect.width;
        var h = rect.height;
        if (!w || !h) return;
        [poster, video].forEach(function (el) {
          if (!el) return;
          el.style.width = w + 'px';
          el.style.height = h + 'px';
          el.style.objectFit = 'contain';
        });
      });
    }
    window.addEventListener('resize', onViewport);
    window.addEventListener('orientationchange', onViewport);
    holidayCleanups.push(function () {
      window.removeEventListener('resize', onViewport);
      window.removeEventListener('orientationchange', onViewport);
    });
  }
  function pageTech() {
    return pageHero('TECHNOLOGY', 'assets/banners/technology.jpg') +
      '<section class="section"><div class="wrap">' + shotGrid(C.site && C.site.technology) + '</div></section>';
  }
  function pageListings() {
    var L = (C.site && C.site.listing) || {};
    return pageHero('OFFICE LISTINGS', 'assets/banners/listings.jpg') +
      '<section class="section"><div class="wrap"><div class="shot-single"><a class="shot" href="' + h(L.href) + '" target="_blank" rel="noopener">' +
      '<img src="' + h(L.img) + '" alt="' + h(L.alt || '') + '"></a></div></div></section>';
  }
  function pageTraining() {
    return pageHero('TRAINING LIBRARY', 'assets/banners/training.jpg') +
      '<section class="section"><div class="wrap">' + shotGrid(C.site && C.site.training) +
      '<div class="prose train-note">' + (C.trainingDisclaimer || '') + '</div></div></section>';
  }
  function pageCalcs() {
    return pageHero('CALCULATORS', 'assets/banners/calculators.jpg') +
      '<section class="section"><div class="wrap">' + shotGrid(C.site && C.site.calcs) + '</div></section>';
  }
  function pageCalcEmbed(info) {
    return '<section class="calc-stage" data-calc="' + h(info.key) + '"><div id="calc-host" class="calc-root"></div></section>';
  }
  var SOCIAL_ICONS = {
    facebook: 'M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z',
    instagram: 'M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077',
    tiktok: 'M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z',
    x: 'M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z',
    linkedin: 'M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z',
    youtube: 'M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z',
    zillow: 'M12.006 0L1.086 8.627v3.868c3.386-2.013 11.219-5.13 14.763-6.015.11-.024.16.005.227.078.372.427 1.586 1.899 1.916 2.301a.128.128 0 0 1-.03.195 43.607 43.607 0 0 0-6.67 6.527c-.03.037-.006.043.012.03 2.642-1.134 8.828-2.94 11.622-3.452V8.627zm-.48 11.177c-2.136.708-8.195 3.307-10.452 4.576V24h21.852v-7.936c-2.99.506-11.902 3.16-15.959 5.246a.183.183 0 0 1-.23-.036l-2.044-2.429c-.055-.061-.062-.098.011-.208 1.574-2.3 4.789-5.899 6.833-7.418.042-.03.031-.06-.012-.042Z',
  };
  function socialIcon(label) {
    var d = SOCIAL_ICONS[String(label || '').toLowerCase()];
    if (!d) return '';
    return '<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path fill="#000000" d="' + d + '"/></svg>';
  }
  function socialRow(items) {
    if (!items || !items.length) return '';
    return '<div class="socials">' + items.map(function (s) {
      var icon = socialIcon(s.label);
      return '<a href="' + h(s.href) + '" target="_blank" rel="noopener" aria-label="' + h(s.label) + '" title="' + h(s.label) + '">' + (icon || h(s.label)) + '</a>';
    }).join('') + '</div>';
  }
  function pageRefer() {
    var R = C.refer || {};
    if (R.html) return pageHero('REFER AN AGENT', 'assets/banners/refer.jpg') + '<section class="section"><div class="wrap refer">' + R.html + '</div></section>';
    return pageHero('REFER AN AGENT', 'assets/banners/refer.jpg') + whenPrivate(privateMissing());
  }
  function rosterInitials(name) {
    var parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    var first = (parts[0] || 'A').charAt(0);
    var last = parts.length > 1 ? parts[parts.length - 1].charAt(0) : '';
    return (first + last).toUpperCase();
  }
  function rosterPhotoSrc(agent) {
    return agent.photoUrl || agent.fallbackPhoto || '';
  }
  function rosterPhoto(agent, alt) {
    var src = rosterPhotoSrc(agent);
    var photo = src
      ? '<img src="' + h(src) + '" alt="' + h(alt || ('Photo of ' + agent.name)) + '">'
      : '<div class="roster-ph" role="img" aria-label="No photo of ' + h(agent.name) + '"><span>' + h(rosterInitials(agent.name)) + '</span></div>';
    var badges = (window.HubBadges && HubBadges.markup(HubBadges.forAgent(agent), h)) || '';
    return '<div class="roster-photo">' + photo + badges + '</div>';
  }
  function watchBadges(scope) {
    if (window.HubBadges && HubBadges.watch) HubBadges.watch(scope);
  }
  function rosterContact(agent, includeWebsite) {
    var bits = [];
    if (agent.phone) bits.push('<a href="tel:' + h(String(agent.phone).replace(/[^\d+]/g, '')) + '">' + h(agent.phone) + '</a>');
    if (agent.email) bits.push('<a href="mailto:' + h(agent.email) + '">' + h(agent.email) + '</a>');
    if (includeWebsite && agent.website) bits.push('<a href="' + h(agent.website) + '" target="_blank" rel="noopener">' + h(agent.websiteLabel || agent.website) + '</a>');
    if (!bits.length) return '';
    var cls = includeWebsite ? 'roster-contact agent-contact-row' : 'roster-contact';
    return '<p class="' + cls + '">' + bits.join(includeWebsite ? '' : '<br>') + '</p>';
  }
  function rosterBio(agent) {
    if (agent.bioHtml) return agent.bioHtml;
    var raw = String(agent.bio || '').replace(/\r\n?/g, '\n');
    if (!raw.replace(/\s/g, '')) return '';
    return raw.split(/\n\s*\n/).map(function (part) {
      var trimmed = part.trim();
      if (!trimmed) return '';
      return '<p>' + h(trimmed).replace(/\n/g, '<br>') + '</p>';
    }).filter(Boolean).join('');
  }
  function rosterCard(agent) {
    return '<article class="roster-card">' +
      '<a class="roster-main" href="#/agents/' + h(agent.slug) + '">' +
      rosterPhoto(agent) +
      '<h3>' + h(agent.name) + '</h3>' +
      '<p class="roster-title">' + h(agent.title || 'Agent') + (agent.dre ? ' · DRE# ' + h(agent.dre) : '') + '</p>' +
      '</a>' +
      rosterContact(agent, false) +
      '</article>';
  }
  function pageAgents() {
    return pageHero('Agents', 'assets/banners/agents.jpg') +
      '<section class="section"><div class="wrap roster-mount" id="rosterMount" data-view="list"></div></section>';
  }
  function pageAgentShell(slug) {
    return pageHero('Agent', 'assets/banners/agents.jpg') +
      '<section class="section"><div class="wrap roster-mount" id="rosterMount" data-view="agent" data-slug="' + h(slug) + '"></div></section>';
  }
  function pagePartners() {
    return pageHero('PREFERRED PARTNERS', 'assets/banners/partners-hero.jpg') + privateGrid(C.site && C.site.partners);
  }
  function pageOfficeHubs() {
    return pageHero('OFFICE HUBS', 'assets/banners/officehubs.jpg') +
      '<section class="section" style="padding-top:28px"><div class="wrap">' +
      '<iframe class="hub-frame" src="' + h(CFG.OFFICEHUBS || 'https://app.enesmarealty.com/officehubs/') + '" title="Office Hubs"></iframe>' +
      '</div></section>';
  }
  function page404() {
    return '<section class="section"><div class="wrap" style="text-align:center"><h2>Page not found</h2><div class="gold-rule"></div><p><a href="#/">Back to the Hub</a></p></div></section>';
  }

  function pageFor(p) {
    if (p === '/') return pageHome();
    if (p === '/branding-media') return pageBrandingMedia();
    if (isBrokerHubPath(p)) return pageAdmin();
    if (p === '/compliance') return pageCompliance();
    if (p === '/compliance/transaction-checklists' || p === '/compliance/checklists') return pageChecklists();
    if (p === '/compliance/c-a-r-legal-hotline' || p === '/compliance/legal-hotline') return pageLegal();
    if (p === '/compliance/office-documents') return pageOfficeDocs();
    if (p === '/compliance/office-policies') return pagePolicies();
    if (p === '/w9') return pageW9();
    if (p.indexOf('/file/') === 0) return pageFile();
    if (p === '/marketing-templates' || p === '/marketing-templates/holidays') return pageBrandingMedia();
    if (p === '/technology') return pageTech();
    if (p === '/listings') return pageListings();
    if (p === '/office-hubs') return pageOfficeHubs();
    if (p === '/training') return pageTraining();
    if (p === '/calculators') return pageCalcs();
    if (C.calcs && C.calcs[p]) return pageCalcEmbed(C.calcs[p]);
    if (p === '/refer') return pageRefer();
    if (p === '/agents') return pageAgents();
    if (p.indexOf('/agents/') === 0) return pageAgentShell(p.slice('/agents/'.length));
    if (p === '/preferred-partners') return pagePartners();
    return page404();
  }

  function titles() {
    var map = {
      '/': 'AGENT HUB',
      '/branding-media': 'Branding & Media',
      '/admin': 'Broker Hub',
      '/admin/onboarding': 'Onboarding',
      '/admin/offboarding': 'Offboarding',
      '/admin/records': 'User Records',
      '/admin/ebooks': 'Brokerage E-Books',
      '/broker-hub': 'Broker Hub',
      '/broker-hub/onboarding': 'Onboarding',
      '/broker-hub/offboarding': 'Offboarding',
      '/broker-hub/records': 'User Records',
      '/broker-hub/partners': 'Preferred Partners',
      '/admin/partners': 'Preferred Partners',
      '/broker-hub/ebooks': 'Brokerage E-Books',
      '/broker-hub/inhouse': 'In-House Escrows',
      '/admin/inhouse': 'In-House Escrows',
      '/broker-hub/lenders': 'In-House Lenders',
      '/admin/lenders': 'In-House Lenders',
      '/compliance': 'COMPLIANCE',
      '/compliance/transaction-checklists': 'Transaction Checklists',
      '/compliance/c-a-r-legal-hotline': 'C.A.R. Legal Hotline',
      '/compliance/office-documents': 'Office Documents',
      '/compliance/office-policies': 'Office Policies',
      '/w9': 'W-9 (ENESMA Realty)',
      '/marketing-templates': 'Branding & Media',
      '/marketing-templates/holidays': 'Branding & Media',
      '/technology': 'TECHNOLOGY',
      '/listings': 'OFFICE LISTINGS',
      '/office-hubs': 'OFFICE HUBS',
      '/training': 'TRAINING LIBRARY',
      '/calculators': 'CALCULATORS',
      '/calculators/flip-calculator': 'Flip Calculator',
      '/calculators/net-sheet': 'Net Sheet',
      '/calculators/mortgage-calculator': 'Mortgage Calculator',
      '/calculators/cap-rate-calculator': 'Cap Rate Calculator',
      '/refer': 'REFER AN AGENT',
      '/agents': 'Agents',
      '/preferred-partners': 'PREFERRED PARTNERS'
    };
    var current = path();
    if (isBrokerHubPath(current)) return 'Broker Hub';
    if (current.indexOf('/agents/') === 0 && window.HubRoster) {
      var person = HubRoster.bySlug(current.slice('/agents/'.length));
      if (person) return person.name;
      return 'Agent';
    }
    return map[current] || 'AGENT HUB';
  }

  function loginShell(inner) {
    return '<div class="login-page"><header class="top"><a class="brand" href="#/"><img src="assets/logo-white.png" alt="ENESMA Realty"><span class="hub-label">AGENT HUB</span></a></header>' +
      '<div class="login-wrap"><div class="login-card">' + inner + '</div></div></div>';
  }
  function renderLogin(msg) {
    view = 'login';
    document.body.classList.remove('is-signed-in');
    document.title = 'Sign in · AGENT HUB';
    $app.innerHTML = loginShell(
      '<h1 class="solo">Sign in</h1>' +
      (msg ? '<div class="err">' + h(msg) + '</div>' : '') +
      '<form id="lf" autocomplete="on">' +
      '<div class="f"><label for="lu">Email</label><input id="lu" type="email" autocomplete="username" autocapitalize="none" spellcheck="false" inputmode="email" required></div>' +
      '<div class="f"><label for="lp">Password</label><input id="lp" type="password" autocomplete="current-password" required></div>' +
      '<button class="btn wide" id="lb">Sign in</button>' +
      '<p class="fine"><a href="#" id="lc">First time or forgot password?</a></p>' +
      '<p class="fine disclosure">Use the same email and password as Transaction Center. A code may be emailed when you sign in from a new device.</p></form>'
    );
    qs('#lc').onclick = function (e) { e.preventDefault(); renderForgot(qs('#lu').value.trim()); };
    qs('#lf').onsubmit = function (e) {
      e.preventDefault();
      var b = qs('#lb'); b.disabled = true; b.innerHTML = '<span class="spin"></span>Signing in…';
      var em = qs('#lu').value.trim().toLowerCase();
      Auth.api('login', { email: em, username: em, password: qs('#lp').value, deviceToken: (Auth.deviceToken && Auth.deviceToken()) || Auth.getCookie('enesma_dt') || '' }).then(function (d) {
        if (d && d.needsOtp) return renderOtp(d);
        Auth.finishLogin(d);
        afterAuth();
      }).catch(function (err) { var keep = qs('#lu').value; renderLogin(err.message); qs('#lu').value = keep; });
    };
    syncHomeScreen();
    maybePlayIntro();
  }
  function renderOtp(ch, msg, okMsg) {
    view = 'otp'; otpCh = ch;
    var hint = (ch && ch.emailHint) || 'your account email';
    document.title = 'Enter code · AGENT HUB';
    $app.innerHTML = loginShell(
      '<h1>Enter your sign-in code</h1>' +
      '<p class="sub">We emailed a 6-digit code to <b>' + h(hint) + '</b>. It expires in about 10 minutes. Check spam if you don’t see it.</p>' +
      (msg ? '<div class="err">' + h(msg) + '</div>' : '') + (okMsg ? '<div class="ok">' + h(okMsg) + '</div>' : '') +
      '<form id="of">' +
      '<div class="f"><label for="oc">Code</label><input id="oc" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" required></div>' +
      '<label class="chk"><input id="ot" type="checkbox" checked> Trust this device for 30 days. We won’t ask for a code again on this browser until then.</label>' +
      '<button class="btn wide" id="ob">Verify and sign in</button>' +
      '<p class="fine"><a href="#" id="or">Send a new code</a> · <a href="#" id="obk">Back to sign in</a></p></form>'
    );
    qs('#obk').onclick = function (e) { e.preventDefault(); renderLogin(); };
    qs('#or').onclick = function (e) {
      e.preventDefault();
      Auth.api('resendLoginOtp', { challengeId: ch.challengeId }).then(function (d) {
        renderOtp({ challengeId: ch.challengeId, emailHint: (d && d.emailHint) || hint }, '', 'A new code is on its way.');
      }).catch(function (err) { renderOtp(ch, err.message); });
    };
    qs('#of').onsubmit = function (e) {
      e.preventDefault();
      var b = qs('#ob'); b.disabled = true; b.innerHTML = '<span class="spin"></span>Verifying…';
      Auth.api('verifyLoginOtp', { challengeId: ch.challengeId, code: qs('#oc').value.trim(), rememberDevice: qs('#ot').checked, deviceLabel: (navigator.userAgent || '').slice(0, 120) })
        .then(function (d) { Auth.finishLogin(d); afterAuth(); })
        .catch(function (err) { renderOtp(ch, err.message); });
    };
    setTimeout(function () { var el = qs('#oc'); if (el) el.focus(); }, 30);
    syncHomeScreen();
  }
  function renderForgot(email, step, msg, okMsg, need) {
    view = 'forgot';
    var two = step === 2; need = need || [];
    document.title = 'Reset password · AGENT HUB';
    $app.innerHTML = loginShell(
      '<h1>' + (two ? 'Enter your code' : 'Set up or reset your password') + '</h1>' +
      '<p class="sub">' + (two ? 'We emailed a 6-digit code to <b>' + h(email) + '</b>. It expires in 15 minutes. Check spam if you don’t see it.' : 'Enter the email address the office registered for you. We’ll email you a code.') + '</p>' +
      (msg ? '<div class="err">' + h(msg) + '</div>' : '') + (okMsg ? '<div class="ok">' + h(okMsg) + '</div>' : '') +
      '<form id="cf">' +
      (two
        ? '<input type="hidden" id="ce" value="' + h(email) + '">' +
          '<div class="f"><label for="cc">Code</label><input id="cc" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" required></div>' +
          '<div class="f"><label for="c1">New password</label><input id="c1" type="password" autocomplete="new-password" minlength="10" required></div>' +
          '<div class="f"><label for="c2">Repeat new password</label><input id="c2" type="password" autocomplete="new-password" required></div>' +
          '<p class="note">At least 10 characters with letters and numbers.</p>' +
          (need.indexOf('firstName') >= 0 ? '<div class="f"><label for="cfn">First name</label><input id="cfn" type="text" autocomplete="given-name" maxlength="50" required></div>' : '') +
          (need.indexOf('lastName') >= 0 ? '<div class="f"><label for="cln">Last name</label><input id="cln" type="text" autocomplete="family-name" maxlength="50" required></div>' : '') +
          (need.indexOf('phone') >= 0 ? '<div class="f"><label for="cph">Phone</label><input id="cph" type="tel" autocomplete="tel" placeholder="000-000-0000" required></div>' : '')
        : '<div class="f"><label for="ce">Email</label><input id="ce" type="email" autocomplete="username" autocapitalize="none" spellcheck="false" inputmode="email" value="' + h(email || '') + '" required></div>') +
      '<button class="btn wide" id="cb">' + (two ? 'Save password and sign in' : 'Email me a code') + '</button>' +
      '<p class="fine">' + (two ? '<a href="#" id="cr">Send a new code</a> · ' : '') + '<a href="#" id="cbk">Back to sign in</a></p></form>'
    );
    qs('#cbk').onclick = function (e) { e.preventDefault(); renderLogin(); };
    if (qs('#cr')) qs('#cr').onclick = function (e) { e.preventDefault(); renderForgot(email); };
    function unsupported(err) { return /unknown action/i.test(err.message) ? 'Password setup by email isn’t switched on yet. Ask Enrique to reset your password.' : err.message; }
    qs('#cf').onsubmit = function (e) {
      e.preventDefault();
      var b = qs('#cb'), em = qs('#ce').value.trim().toLowerCase();
      if (!two) {
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) return renderForgot(em, 1, 'Enter a valid email address.');
        b.disabled = true; b.innerHTML = '<span class="spin"></span>Sending…';
        return Auth.api('requestPasswordCode', { email: em }).then(function () {
          renderForgot(em, 2, '', 'If that email has an account, a code is on its way.');
        }).catch(function (err) { renderForgot(em, 1, unsupported(err)); });
      }
      var p1 = qs('#c1').value;
      if (p1 !== qs('#c2').value) return renderForgot(em, 2, 'The new passwords do not match.', '', need);
      if (p1.length < 10 || !/[A-Za-z]/.test(p1) || !/\d/.test(p1)) return renderForgot(em, 2, 'Use at least 10 characters with letters and numbers.', '', need);
      var body = { email: em, code: qs('#cc').value.trim(), newPassword: p1 };
      if (qs('#cfn')) body.firstName = qs('#cfn').value.trim();
      if (qs('#cln')) body.lastName = qs('#cln').value.trim();
      if (qs('#cph')) body.phone = qs('#cph').value.trim();
      b.disabled = true; b.innerHTML = '<span class="spin"></span>Saving…';
      Auth.api('resetPasswordWithCode', body).then(function (d) {
        Auth.finishLogin(d);
        afterAuth();
      }).catch(function (err) {
        if (err.code === 'PROFILE_REQUIRED') return renderForgot(em, 2, err.message, '', err.fields || ['phone']);
        renderForgot(em, 2, unsupported(err), '', need);
      });
    };
    syncHomeScreen();
  }

  function bindRoster() {
    var root = qs('#rosterMount');
    if (!root) return;
    if (!window.HubRoster) {
      root.innerHTML = '<div class="boot"><span class="spin"></span>Loading Agents…</div>';
      ensureRoster().then(function () {
        if (qs('#rosterMount') === root && window.HubRoster) bindRoster();
      });
      return;
    }
    var view = root.getAttribute('data-view');
    var slug = root.getAttribute('data-slug') || '';
    function showLoading() {
      root.innerHTML = '<div class="boot"><span class="spin"></span>Loading Agents…</div>';
    }
    function showError() {
      root.innerHTML = '<div class="roster-status"><h2>Roster Unavailable</h2><p>' + h(HubRoster.state.error || 'The agent roster could not be loaded.') + '</p></div>';
    }
    function paintProfile(agent) {
      var hero = qs('.page-hero h1');
      if (!agent) {
        if (hero) hero.textContent = 'Agent';
        root.innerHTML = '<div class="roster-status"><h2>Agent Not Found</h2><p><a href="#/agents">All Agents</a></p></div>';
        return;
      }
      if (hero) hero.textContent = 'Agents';
      document.title = agent.name + ' · ENESMA Realty';
      var photoBtn = rosterPhotoSrc(agent) ? 'Change Photo' : 'Upload Photo';
      var admin = HubRoster.isAdmin(S.user)
        ? '<div class="photo-admin"><button class="btn" id="photoBtn" type="button">' + photoBtn + '</button>' +
          '<input id="photoFile" type="file" accept="image/png,image/jpeg,image/webp" hidden>' +
          '<p class="photo-msg" id="photoMsg" role="status"></p></div>'
        : '';
      root.innerHTML = '<p class="roster-back"><a href="#/agents">All Agents</a></p><div class="agent">' +
        rosterPhoto(agent) + admin +
        '<div class="agent-body"><div class="agent-info"><h2>' + h(agent.name) + '</h2>' +
        '<p class="meta">' + h(agent.title || 'Agent') + (agent.dre ? ' · DRE# ' + h(agent.dre) : '') + '</p>' +
        (agent.languages && agent.languages.length ? '<p class="roster-langs">' + h(agent.languages.join(' · ')) + '</p>' : '') +
        rosterContact(agent, true) + '</div>' +
        socialRow(agent.links) +
        '<div class="agent-bio">' + rosterBio(agent) + '</div></div></div>';
      watchBadges(root);
      var btn = qs('#photoBtn', root);
      var file = qs('#photoFile', root);
      if (!btn || !file) return;
      btn.onclick = function () { file.click(); };
      file.onchange = function () {
        var chosen = file.files && file.files[0];
        if (!chosen) return;
        var msg = qs('#photoMsg', root);
        btn.disabled = true;
        if (msg) msg.textContent = 'Uploading Photo…';
        HubRoster.savePhoto(agent.id, chosen).then(function () {
          paintProfile(HubRoster.bySlug(agent.slug) || agent);
        }).catch(function (err) {
          btn.disabled = false;
          if (msg) msg.textContent = (err && err.message) || 'The photo could not be saved.';
        });
      };
    }
    function paintList() {
      var query = ((qs('#agentSearch', root) || {}).value || '').trim().toLowerCase();
      var lang = (qs('#agentLang', root) || {}).value || '';
      var matched = HubRoster.agents().filter(function (agent) {
        if (query && agent.name.toLowerCase().indexOf(query) < 0) return false;
        if (lang && (agent.languages || []).indexOf(lang) < 0) return false;
        return true;
      });
      var grid = qs('#rosterGrid', root);
      if (!grid) return;
      grid.innerHTML = matched.length
        ? '<div class="roster-grid">' + matched.map(rosterCard).join('') + '</div>'
        : '<div class="roster-status"><h2>No Matching Agents</h2><p>Try another name or language.</p></div>';
      watchBadges(grid);
    }
    function paintListShell() {
      var selected = (qs('#agentLang', root) || {}).value || '';
      var typed = (qs('#agentSearch', root) || {}).value || '';
      var langs = HubRoster.languages();
      root.innerHTML = '<div class="roster-tools">' +
        '<label class="roster-field"><span>Search by Name</span><input id="agentSearch" type="search" placeholder="Search by Name" autocomplete="off" value="' + h(typed) + '"></label>' +
        '<label class="roster-field"><span>Language</span><select id="agentLang">' +
        '<option value="">All Languages</option>' +
        langs.map(function (lang) { return '<option value="' + h(lang) + '"' + (lang === selected ? ' selected' : '') + '>' + h(lang) + '</option>'; }).join('') +
        '</select></label></div>' +
        '<p class="roster-lead">ENESMA Realty agents. Search by name or choose a language.</p>' +
        '<div id="rosterGrid"></div>';
      qs('#agentSearch', root).oninput = paintList;
      qs('#agentLang', root).onchange = paintList;
      paintList();
    }
    function paint() {
      fillAgentMenu();
      if (HubRoster.state.status === 'error' && !HubRoster.agents().length) return showError();
      if (view === 'agent') return paintProfile(HubRoster.bySlug(slug));
      paintListShell();
    }
    if (HubRoster.state.status !== 'ready') showLoading();
    else paint();
    HubRoster.load(true).then(paint).catch(function () {
      if (!HubRoster.agents().length) showError();
    });
  }

  function bindChrome() {
    var top = qs('#top');
    if (qs('#menuBtn')) qs('#menuBtn').onclick = function () { if (top) top.classList.toggle('nav-open'); };
    qsa('.caret-btn').forEach(function (btn) {
      btn.onclick = function (e) {
        e.preventDefault();
        e.stopPropagation();
        var drop = btn.parentNode;
        var willOpen = !drop.classList.contains('open');
        qsa('.drop.open').forEach(function (node) {
          node.classList.remove('open');
          var caret = qs('.caret-btn', node);
          if (caret) caret.setAttribute('aria-expanded', 'false');
        });
        if (willOpen) {
          drop.classList.add('open');
          btn.setAttribute('aria-expanded', 'true');
        }
      };
    });
    qsa('#nav a').forEach(function (link) {
      link.addEventListener('click', function () {
        if (top) top.classList.remove('nav-open');
        qsa('.drop.open').forEach(function (node) { node.classList.remove('open'); });
      });
    });
    bindRoster();
    bindHubRetry();
    qsa('.drop').forEach(function (drop) {
      if (qs('#resourcesBtn', drop) || qs('a[href="#/agents"]', drop)) {
        drop.addEventListener('pointerenter', function () { if (qs('a[href="#/agents"]', drop)) kickRoster(); });
      }
    });
    if (qs('#resourcesBtn')) qs('#resourcesBtn').onclick = function (e) {
      e.preventDefault();
      var drop = qs('#resourcesBtn').parentNode;
      var willOpen = !drop.classList.contains('open');
      qsa('.drop.open').forEach(function (node) {
        node.classList.remove('open');
        var caret = qs('.caret-btn', node);
        if (caret) caret.setAttribute('aria-expanded', 'false');
      });
      if (willOpen) {
        drop.classList.add('open');
        qs('#resourcesBtn').setAttribute('aria-expanded', 'true');
        var caret = qs('.caret-btn', drop);
        if (caret) caret.setAttribute('aria-expanded', 'true');
      }
    };
    var nav = qs('#nav');
    if (nav) nav.addEventListener('click', function (e) {
      var a = e.target && e.target.closest && e.target.closest('a');
      if (!a) return;
      if (top) top.classList.remove('nav-open');
      qsa('.drop.open').forEach(function (node) { node.classList.remove('open'); });
    });
    if (qs('#signOut')) qs('#signOut').onclick = function () {
      wipePrivateMemory();
      if (window.HubReleaseNotes && HubReleaseNotes.onSignedOut) HubReleaseNotes.onSignedOut();
      Auth.signOut();
      renderLogin();
    };
    function closeProfileMenu() {
      var menu = qs('#profileMenu');
      var btn = qs('#profileBtn');
      if (menu) menu.classList.remove('open');
      if (btn) btn.setAttribute('aria-expanded', 'false');
    }
    function openOwnProfile(tab) {
      closeProfileMenu();
      if (top) top.classList.remove('nav-open');
      if (window.HubProfile && typeof HubProfile.open === 'function') HubProfile.open(tab);
    }
    var profileBtn = qs('#profileBtn');
    if (profileBtn) {
      profileBtn.onclick = function (e) {
        e.preventDefault();
        e.stopPropagation();
        var menu = qs('#profileMenu');
        var open = menu && !menu.classList.contains('open');
        closeProfileMenu();
        if (open && menu) {
          menu.classList.add('open');
          profileBtn.setAttribute('aria-expanded', 'true');
        }
      };
    }
    if (qs('#myProfile')) qs('#myProfile').onclick = function (e) {
      e.preventDefault();
      openOwnProfile();
    };
    if (qs('#myConnections')) qs('#myConnections').onclick = function (e) {
      e.preventDefault();
      openOwnProfile('connections');
    };
    if (qs('#releaseNotes')) qs('#releaseNotes').onclick = function (e) {
      e.preventDefault();
      closeProfileMenu();
      if (window.HubReleaseNotes && HubReleaseNotes.open) HubReleaseNotes.open({ fromMenu: true });
    };
    if (qs('#adminBtn')) qs('#adminBtn').addEventListener('click', closeProfileMenu);
    if (qs('#tabProfile')) qs('#tabProfile').onclick = function (e) {
      e.preventDefault();
      openOwnProfile();
    };
    if (qs('#searchBtn')) qs('#searchBtn').onclick = function () { searchOpen = true; renderApp(); };
    if (qs('#searchScrim')) {
      qs('#searchScrim').onclick = function (e) { if (e.target.id === 'searchScrim') { searchOpen = false; renderApp(); } };
      var input = qs('#searchIn'), hits = qs('#searchHits');
      function run() {
        var q = (input.value || '').trim().toLowerCase();
        var found = searchIndex().filter(function (x) {
          return !q || (x.t + ' ' + (x.s || '')).toLowerCase().indexOf(q) >= 0;
        }).slice(0, 20);
        hits.innerHTML = found.map(function (x) {
          var ext = /^https?:|^mailto:/i.test(x.h);
          return '<a href="' + h(x.h) + '"' + (ext ? ' target="_blank" rel="noopener"' : '') + '>' + h(x.t) + '<small>' + h(x.s || '') + '</small></a>';
        }).join('') || '<p class="note">No matching pages.</p>';
      }
      input.oninput = run; run();
      ensureRoster().then(function () {
        if (!searchOpen || !window.HubRoster) return;
        if (HubRoster.state.status === 'ready') { run(); return; }
        HubRoster.load().then(function () {
          if (searchOpen && qs('#searchIn')) run();
          fillAgentMenu();
        }).catch(function () {});
      });
      input.focus();
      qsa('#searchHits a').forEach(function (a) {
        if (a.getAttribute('href').charAt(0) === '#') a.addEventListener('click', function () { searchOpen = false; });
      });
    }
  }

  var INTRO_MS = 3000;
  var introToken = 0;

  function introSeen() {
    try { return sessionStorage.getItem('enesma_intro_seen') === '1'; }
    catch (e) { return false; }
  }
  function markIntroSeen() {
    try { sessionStorage.setItem('enesma_intro_seen', '1'); } catch (e) {}
  }
  function endBrandIntro(token) {
    if (token && token !== introToken) return;
    var el = qs('.brand-intro');
    if (el && el.parentNode) el.parentNode.removeChild(el);
    try { document.dispatchEvent(new Event('enesma-intro-done')); } catch (e) {}
  }
  function maybePlayIntro() {
    if (introSeen()) return;
    if (S.token && path() !== '/') {
      markIntroSeen();
      return;
    }
    markIntroSeen();
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var token = ++introToken;
    var overlay = document.createElement('div');
    overlay.className = 'brand-intro';
    overlay.setAttribute('role', 'button');
    overlay.setAttribute('tabindex', '0');
    overlay.setAttribute('aria-label', 'ENESMA');
    var mark = document.createElement('div');
    mark.className = 'brand-intro-mark';
    var zoom = document.createElement('div');
    zoom.className = 'brand-intro-zoom';
    var logo = document.createElement('img');
    logo.className = 'brand-intro-logo';
    logo.alt = '';
    logo.draggable = false;
    logo.src = 'assets/logo-gold.svg?v=1';
    var glint = document.createElement('div');
    glint.className = 'brand-intro-glint';
    glint.setAttribute('aria-hidden', 'true');
    var streak = document.createElement('span');
    glint.appendChild(streak);
    zoom.appendChild(logo);
    zoom.appendChild(glint);
    mark.appendChild(zoom);
    overlay.appendChild(mark);
    document.body.appendChild(overlay);
    var finished = false;
    var raf = 0;
    var safety = 0;
    function finish() {
      if (finished || token !== introToken) return;
      finished = true;
      if (raf) cancelAnimationFrame(raf);
      if (safety) clearTimeout(safety);
      document.removeEventListener('keydown', onKey);
      endBrandIntro(token);
    }
    function onKey(e) {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        finish();
      }
    }
    overlay.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      finish();
    });
    overlay._endIntro = finish;
    document.addEventListener('keydown', onKey);
    safety = setTimeout(finish, INTRO_MS + 700);
    function playMark() {
      var start = 0;
      function frame(now) {
        if (finished || token !== introToken) return;
        if (!start) start = now;
        var t = Math.min(1, (now - start) / INTRO_MS);
        drawIntroFrame(zoom, streak, overlay, t);
        if (t >= 1) { finish(); return; }
        raf = requestAnimationFrame(frame);
      }
      raf = requestAnimationFrame(frame);
    }
    if (logo.complete) playMark();
    else {
      logo.onload = function () { if (!finished) playMark(); };
      logo.onerror = function () { finish(); };
    }
  }
  function drawIntroFrame(zoom, streak, overlay, t) {
    var visual = 1;
    var alpha = 1;
    var veil = 1;
    if (t < 0.14) {
      alpha = 1 - Math.pow(1 - t / 0.14, 3);
    } else if (t >= 0.46) {
      var u = (t - 0.46) / 0.54;
      var rush = u * u;
      visual = 1 + 7 * rush;
      var fadeU = Math.max(0, (u - 0.22) / 0.78);
      veil = 1 - fadeU * fadeU * (3 - 2 * fadeU);
    }
    zoom.style.transform = 'translate(-50%, -50%) scale(' + (visual / 8).toFixed(4) + ')';
    zoom.style.opacity = alpha.toFixed(3);
    overlay.style.opacity = veil.toFixed(3);
    if (t >= 0.14 && t < 0.46) {
      var g = (t - 0.14) / 0.32;
      var sweep = g * g * (3 - 2 * g);
      streak.style.opacity = '1';
      streak.style.transform = 'translate3d(' + (-150 + sweep * 860).toFixed(1) + '%, 0, 0)';
    } else {
      streak.style.opacity = '0';
    }
  }

  function bindHeroVideos() {
    var box = qs('.hero-videos');
    if (!box) return;
    var hero = box.closest('.hero');
    var clips = heroClipSrcs();
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      box.classList.add('off');
      qsa('video', box).forEach(function (v) {
        v.removeAttribute('autoplay');
        v.removeAttribute('poster');
        v.removeAttribute('src');
        try { v.pause(); } catch (e) {}
      });
      return;
    }
    var slots = qsa('video', box);
    if (slots.length < 2 || !clips.length) return;
    var active = 0;
    var clipAt = [0, 1 % clips.length];
    var fading = false;
    var fadeMs = 1600;
    var stackZ = 1;
    function showTap() {
      box.classList.remove('off');
      if (slots[active]) slots[active].classList.add('on');
      if (hero) hero.classList.add('needs-gesture');
    }
    function clearTap() {
      if (hero) hero.classList.remove('needs-gesture');
    }
    function reveal(v) {
      if (!v || v !== slots[active]) return;
      box.classList.remove('off');
      v.classList.add('on');
      clearTap();
    }
    function autoplayBlocked(err) {
      if (!err || err.name === 'NotAllowedError') return true;
      return /not allowed|user gesture|interact with|user agent/i.test(String(err.message || ''));
    }
    function silence(v) {
      v.muted = true;
      v.defaultMuted = true;
      v.playsInline = true;
      v.setAttribute('muted', '');
      v.setAttribute('playsinline', '');
      v.setAttribute('webkit-playsinline', '');
      v.removeAttribute('poster');
      v.autoplay = false;
      v.removeAttribute('autoplay');
    }
    function heroSavesData() {
      var c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
      if (!c) return false;
      if (c.saveData) return true;
      return c.effectiveType === 'slow-2g' || c.effectiveType === '2g';
    }
    function arm(el, src, preload) {
      silence(el);
      el.preload = preload || 'none';
      if (el._heroSrc === src && el.getAttribute('src')) return;
      el._heroSrc = src;
      el.src = src;
      function hold() {
        if (el.classList.contains('on')) return;
        try { el.pause(); el.currentTime = 0; } catch (e) {}
      }
      el.addEventListener('loadeddata', hold, { once: true });
    }
    function play(v) {
      silence(v);
      box.classList.remove('off');
      v.classList.add('on');
      var p = v.play();
      if (p && p.then) {
        p.then(function () { reveal(v); }).catch(function (err) {
          if (err && err.name === 'AbortError') return;
          if (autoplayBlocked(err)) showTap();
        });
      } else {
        reveal(v);
      }
      return p;
    }
    var warmedNext = false;
    function warmNext() {
      if (warmedNext || heroSavesData()) return;
      warmedNext = true;
      arm(slots[1], clips[clipAt[1]], 'auto');
    }
    function goNext() {
      if (fading || box.classList.contains('off')) return;
      fading = true;
      var outgoing = active;
      var incoming = outgoing ? 0 : 1;
      var incomingClip = clipAt[incoming];
      var next = slots[incoming];
      if (!next.getAttribute('src')) arm(next, clips[clipAt[incoming]], 'auto');
      next.style.zIndex = String(++stackZ);
      next.classList.remove('on');
      void next.offsetWidth;
      try { next.pause(); next.currentTime = 0; } catch (e) {}
      next.classList.add('on');
      active = incoming;
      play(next);
      setTimeout(function () {
        var prev = slots[outgoing];
        prev.classList.remove('on');
        try { prev.pause(); } catch (e) {}
        var follow = (incomingClip + 1) % clips.length;
        arm(prev, clips[follow], 'auto');
        clipAt[outgoing] = follow;
        fading = false;
      }, fadeMs);
    }
    slots.forEach(function (v) {
      silence(v);
      v.onplaying = function () { reveal(v); };
      v.onerror = function () {
        if (v !== slots[active] || fading) return;
        goNext();
      };
      v.ontimeupdate = function () {
        if (v !== slots[active] || fading || !isFinite(v.duration)) return;
        if (v.currentTime >= v.duration - fadeMs / 1000) goNext();
      };
      v.onended = function () { if (v === slots[active]) goNext(); };
    });
    function showPoster() {
      var poster = 'assets/hero/hero-poster.jpg?v=1';
      slots.forEach(function (v) {
        silence(v);
        v.preload = 'none';
        v.removeAttribute('src');
        v.poster = poster;
      });
      box.classList.remove('off');
      slots[0].classList.add('on');
      slots[1].classList.remove('on');
    }
    function startHero() {
      if (!qs('.hero-videos')) return;
      if (!slots[active].getAttribute('src')) arm(slots[active], clips[clipAt[active]], 'auto');
      play(slots[active]);
    }
    function beginClips() {
      if (!qs('.hero-videos')) return;
      if (heroSavesData()) { showPoster(); return; }
      arm(slots[0], clips[0], 'auto');
      slots[1].preload = 'none';
      slots[1].removeAttribute('src');
      box.classList.remove('off');
      slots[0].classList.add('on');
      slots[1].classList.remove('on');
      slots[0].addEventListener('playing', warmNext);
      startHero();
    }
    if (qs('.brand-intro')) {
      slots.forEach(function (v) {
        v.preload = 'none';
        v.removeAttribute('autoplay');
        v.removeAttribute('src');
        try { v.pause(); } catch (e) {}
      });
      document.addEventListener('enesma-intro-done', function onIntro() {
        document.removeEventListener('enesma-intro-done', onIntro);
        beginClips();
      });
    } else {
      beginClips();
    }
    if (hero) {
      hero.addEventListener('click', function () {
        if (!hero.classList.contains('needs-gesture')) return;
        play(slots[active]);
      });
    }
    if ('IntersectionObserver' in window && qs('.hero')) {
      var io = new IntersectionObserver(function (ents) {
        var vis = ents[0] && ents[0].isIntersecting;
        if (!vis) {
          if (hero && hero.getBoundingClientRect().height < 8) return;
          slots.forEach(function (v) { try { v.pause(); } catch (e) {} });
        } else if (!qs('.brand-intro') && !heroSavesData()) play(slots[active]);
      }, { threshold: 0.2 });
      io.observe(qs('.hero'));
    }
  }
  function bindHubRetry() {
    var b = qs('#hubRetry');
    if (!b || b.dataset.bound) return;
    b.dataset.bound = '1';
    b.onclick = function () {
      b.disabled = true;
      refreshPrivate();
    };
  }
  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var found = document.querySelector('script[src="' + src + '"]');
      if (found && found.getAttribute('data-loaded') === '1') { resolve(); return; }
      var s = found || document.createElement('script');
      function ok() { s.setAttribute('data-loaded', '1'); resolve(); }
      function bad() {
        if (s.parentNode) s.parentNode.removeChild(s);
        reject(new Error('load'));
      }
      s.addEventListener('load', ok);
      s.addEventListener('error', bad);
      if (!found) {
        s.src = src;
        document.head.appendChild(s);
      }
    });
  }
  var calcsPromise = null;
  function ensureCalcs() {
    if (window.HubCalcs && window.ENESMAMortgage) return Promise.resolve();
    if (calcsPromise) return calcsPromise;
    calcsPromise = loadScript('mortgage-math.js?v=1').then(function () {
      return loadScript('calculators.js?v=4');
    }).catch(function (err) {
      calcsPromise = null;
      throw err;
    });
    return calcsPromise;
  }
  function mountCalc(stage) {
    var key = stage.getAttribute('data-calc');
    ensureCalcs().then(function () {
      if (!stage.isConnected) return;
      var host = qs('#calc-host');
      var mount = window.HubCalcs && HubCalcs[key];
      if (mount && host) mount(host);
    }).catch(function () {
      var host = qs('#calc-host');
      if (!host || !stage.isConnected) return;
      host.innerHTML = loadErrorHtml('calcRetry');
      var b = qs('#calcRetry', host);
      if (b) b.onclick = function () {
        b.disabled = true;
        calcsPromise = null;
        mountCalc(stage);
      };
    });
  }
  function renderApp() {
    clearHolidayBindings();
    view = 'app';
    document.title = titles() + ' · ENESMA Realty';
    document.body.classList.add('is-signed-in');
    $app.innerHTML = headerHtml() + pageFor(path()) + footerHtml() + tabBarHtml() + searchOverlay();
    bindChrome();
    maybePlayIntro();
    bindHeroVideos();
    bindHolidayTiles();
    bindHomeSearch();
    bindBrandPage();
    if (isBrokerHubPath(path()) && window.HubAdmin) HubAdmin.mount(qs('#adminMount'));
    loadAttention();
    bindW9();
    bindFile();
    var stage = qs('[data-calc]');
    if (stage) mountCalc(stage);
    window.scrollTo(0, 0);
    syncHomeScreen();
    stampHome();
    markTiles();
    if (window.HubReleaseNotes && HubReleaseNotes.maybeShow) HubReleaseNotes.maybeShow();
  }
  function ensureRoster() {
    if (window.HubRoster) return Promise.resolve();
    if (ensureRoster.p) return ensureRoster.p;
    ensureRoster.p = new Promise(function (resolve) {
      var n = 0;
      var timer = setInterval(function () {
        n += 1;
        if (window.HubRoster || n > 150) {
          clearInterval(timer);
          ensureRoster.p = null;
          resolve();
        }
      }, 20);
    });
    return ensureRoster.p;
  }
  function fillAgentMenu() {
    if (!window.HubRoster) return;
    qsa('.drop').forEach(function (drop) {
      if (!qs('a.link[href="#/agents"]', drop)) return;
      var menu = qs('.drop-menu', drop);
      if (menu) menu.innerHTML = agentMenu();
    });
  }
  function kickRoster() {
    return ensureRoster().then(function () {
      if (!window.HubRoster) return;
      if (HubRoster.state.status === 'ready') { fillAgentMenu(); return; }
      return HubRoster.load().then(function () { fillAgentMenu(); paintUser(); }).catch(function () {});
    });
  }
  function perfMark(name) {
    try { performance.mark(name); } catch (e) {}
  }
  function tokenHash(tok) {
    var hsh = 5381;
    var s = String(tok || '');
    for (var i = 0; i < s.length; i++) hsh = ((hsh << 5) + hsh + s.charCodeAt(i)) | 0;
    return (hsh >>> 0).toString(36);
  }
  function userKey(user) {
    var u = user || {};
    return String(u.id || u.userId || u.uid || u.email || u.username || '').toLowerCase();
  }
  function stored(key) {
    var raw = null;
    try { raw = sessionStorage.getItem(key); } catch (e) {}
    if (raw) return raw;
    try { raw = localStorage.getItem(key); } catch (e2) {}
    if (raw) { try { sessionStorage.setItem(key, raw); } catch (e3) {} }
    return raw;
  }
  function keep(key, value) {
    try { sessionStorage.setItem(key, value); } catch (e) {}
    try { localStorage.setItem(key, value); } catch (e2) {}
  }
  function readBind() {
    if (!S.token) return null;
    try {
      var b = JSON.parse(stored('enesma_hub_bind') || 'null');
      if (!b || !b.uid || b.th !== tokenHash(S.token)) return null;
      return b;
    } catch (e) { return null; }
  }
  function readCache() {
    var b = readBind();
    if (!b) return null;
    try {
      var data = JSON.parse(stored('enesma_hub_c:' + b.uid) || 'null');
      if (!data || typeof data !== 'object') return null;
      return data;
    } catch (e) { return null; }
  }
  function writeBind() {
    var uid = userKey(S.user);
    if (!uid || !S.token) return;
    var name = S.user.name || [S.user.firstName, S.user.lastName].filter(Boolean).join(' ') || S.user.email || '';
    keep('enesma_hub_bind', JSON.stringify({ uid: uid, th: tokenHash(S.token), name: name }));
  }
  function writeCache(content) {
    var uid = userKey(S.user);
    if (!uid) {
      var b = readBind();
      uid = b && b.uid;
    }
    if (!uid || !S.token || !content) return;
    function put(obj) {
      var s = JSON.stringify(obj);
      var ok = false;
      try { sessionStorage.setItem('enesma_hub_c:' + uid, s); ok = true; } catch (e) {}
      try { localStorage.setItem('enesma_hub_c:' + uid, s); ok = true; } catch (e2) {}
      if (!ok) throw new Error('quota');
    }
    try { put(content); }
    catch (e) {
      var slim = {};
      Object.keys(content).forEach(function (k) {
        if (/^policies\d*$/.test(k)) return;
        slim[k] = content[k];
      });
      try { put(slim); } catch (e2) {}
    }
  }
  function maybeWriteCache() {
    if (!pendingContent || !S.token || !userKey(S.user)) return;
    writeBind();
    writeCache(pendingContent);
  }
  function htmlSig(s) {
    var n = 0;
    for (var i = 0; i < s.length; i++) n = (n * 33 + s.charCodeAt(i)) | 0;
    return String(s.length) + ':' + String(n);
  }
  function markTiles() {
    if (tilesMarked || !qs('#hubShots a')) return;
    tilesMarked = true;
    perfMark('hub:tiles');
    try { performance.measure('hub:tiles', 'hub:boot', 'hub:tiles'); } catch (e) {}
  }
  function stampHome() {
    if (path() !== '/') return;
    var grid = qs('#hubShots');
    if (grid && !grid.getAttribute('data-sig')) {
      var html = ((C.site && C.site.home) || []).map(function (t, i) { return shotLink(t, i); }).join('');
      grid.setAttribute('data-sig', htmlSig(html));
    }
    var ev = qs('#hubEvents');
    if (ev && !ev.getAttribute('data-sig')) ev.setAttribute('data-sig', htmlSig(eventsInner()));
  }
  function fillHomeShots() {
    if (path() !== '/') return;
    var ev = qs('#hubEvents');
    if (ev) {
      var evHtml = eventsInner();
      var evSig = htmlSig(evHtml);
      if (ev.getAttribute('data-sig') !== evSig) {
        ev.innerHTML = evHtml;
        ev.setAttribute('data-sig', evSig);
      }
      if (evHtml) {
        ev.hidden = false;
        if (ev.parentNode && ev.parentNode.classList && !ev.parentNode.classList.contains('home-block')) {
          ev.outerHTML = '<section class="home-block"><h2>Upcoming Events</h2><div id="hubEvents" data-sig="' + evSig + '">' + evHtml + '</div></section>';
        }
      }
    }
    var mount = qs('#attentionMount');
    if (mount) mount.innerHTML = attentionHtml();
    markTiles();
  }
  function paintUser() {
    var btn = qs('#profileBtn');
    if (btn) {
      btn.title = userName();
      btn.innerHTML = profilePhotoHtml();
    }
    var drop = qs('#profileDrop');
    var existing = qs('#adminBtn');
    if (drop && !isBrokerAdmin() && existing) existing.remove();
    if (drop && isBrokerAdmin() && !existing) {
      var admin = document.createElement('a');
      admin.role = 'menuitem';
      admin.className = 'profile-admin';
      admin.id = 'adminBtn';
      admin.href = '#/broker-hub';
      admin.textContent = 'Broker Hub';
      var out = qs('#signOut');
      if (out) drop.insertBefore(admin, out);
      else drop.appendChild(admin);
    }
  }
  function paintAfterPrivate() {
    if (!S.token || view !== 'app') return;
    if (path() === '/' && qs('.home-v2')) {
      fillHomeShots();
      paintUser();
      return;
    }
    if (path() === '/branding-media') {
      paintUser();
      if (!searchOpen) renderApp();
      return;
    }
    if (searchOpen) return;
    renderApp();
  }
  function showLoadError() { fillHomeShots(); }
  function bindHomeSearch() {
    var input = qs('#homeSearch'), hits = qs('#homeSearchHits');
    if (!input || !hits) return;
    function run() {
      var q = (input.value || '').trim().toLowerCase();
      if (!q) { hits.hidden = true; hits.innerHTML = ''; return; }
      var found = searchIndex().filter(function (x) {
        return (x.t + ' ' + (x.s || '')).toLowerCase().indexOf(q) >= 0;
      }).slice(0, 12);
      hits.hidden = false;
      hits.innerHTML = found.map(function (x) {
        var ext = /^https?:|^mailto:/i.test(x.h);
        return '<a href="' + h(x.h) + '"' + (ext ? ' target="_blank" rel="noopener"' : '') + '>' + h(x.t) + '</a>';
      }).join('');
    }
    input.oninput = run;
    input.onfocus = run;
  }
  function bindBrandPage() {
    qsa('.copy-hex').forEach(function (btn) {
      btn.onclick = function () {
        var value = btn.getAttribute('data-copy') || '';
        var done = function () { btn.classList.add('copied'); setTimeout(function () { btn.classList.remove('copied'); }, 1200); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(value).then(done, done);
        else done();
      };
    });
    qsa('.brand-video').forEach(function (fig) {
      var video = qs('video', fig), play = qs('.brand-play', fig);
      if (!video || !play) return;
      play.onclick = function () {
        if (video.paused) { video.play(); fig.classList.add('playing'); }
        else { video.pause(); fig.classList.remove('playing'); }
      };
    });
  }
  function loadAttention() {
    if (!S.token || path() !== '/') return;
    var next = [];
    var dash = Auth.api('dashboard', { scope: 'personal' }).then(function (d) {
      ((d && d.transactions) || []).forEach(function (t) {
        if (t.cdaPending || t.pendingCda || (t.pills && String(t.pills).indexOf('CDA') >= 0)) {
          next.push({ title: t.address || t.title || t.name || 'Transaction', badge: 'CDA Pending', href: CFG.TC + '#/t/' + encodeURIComponent(t.id) });
        }
      });
      if (d && d.pendingReview) next.push({ title: 'Checklist Review', badge: 'Review', href: CFG.TC + '#/review' });
    }).catch(function () {});
    var cda = Auth.api('ebCdaPending').then(function (p) {
      ((p && p.pending) || []).forEach(function (r) {
        next.push({ title: r.title || r.address || 'Transaction', badge: 'CDA Pending', href: CFG.TC });
      });
    }).catch(function () {});
    Promise.all([dash, cda]).then(function () {
      var seen = {};
      attentionItems = next.filter(function (it) {
        var k = it.title + it.badge;
        if (seen[k]) return false;
        seen[k] = true;
        return true;
      }).slice(0, 4);
      var mount = qs('#attentionMount');
      if (mount) mount.innerHTML = attentionHtml();
    });
  }
  function fetchPrivateOnce() {
    return Auth.api('hubPrivate').then(function (d) {
      if (!d || !d.content || typeof d.content !== 'object') throw new Error('empty');
      return d.content;
    });
  }
  function refreshPrivate() {
    if (!S.token) return Promise.resolve();
    if (privFlight) return privFlight;
    privFlight = fetchPrivateOnce().catch(function () { return fetchPrivateOnce(); }).then(function (content) {
      privFlight = null;
      if (!S.token) return;
      pendingContent = content;
      applyPrivate(content, true);
      maybeWriteCache();
      paintAfterPrivate();
    }).catch(function () {
      privFlight = null;
      if (!S.token || privHave) return;
      privFailed = true;
      if (view !== 'app') return;
      if (path() === '/' && qs('.home-v2')) showLoadError();
      else if (!searchOpen) renderApp();
    });
    return privFlight;
  }
  function paintSignedInShell() {
    if (!S.token) return;
    var bind = readBind();
    if (bind && bind.name) cachedName = bind.name;
    var cached = readCache();
    if (cached) applyPrivate(cached, false);
    renderApp();
    perfMark('hub:shell');
    try { performance.measure('hub:shell', 'hub:boot', 'hub:shell'); } catch (e) {}
    markTiles();
  }
  var meFlight = null;
  function openSession() {
    if (!S.token) return;
    if (!meFlight) {
      meFlight = Auth.api('me').then(function (d) {
        if (!S.token) return;
        S.user = (d && d.user) || d;
        cachedName = '';
        maybeWriteCache();
        paintUser();
        if (window.HubReleaseNotes && HubReleaseNotes.maybeShow) HubReleaseNotes.maybeShow();
        if (isBrokerHubPath(path()) && view === 'app') renderApp();
      }).catch(function (err) {
        if (!S.token || (err && err.code === 'AUTH')) {
          wipePrivateMemory();
          renderLogin(err && err.code === 'AUTH' ? '' : ((err && err.message) || ''));
        }
      }).then(function () { meFlight = null; });
    }
    refreshPrivate();
  }
  function afterAuth() {
    var fix = !location.hash || location.hash === '#/login';
    if (fix) location.hash = '#/';
    openSession();
    if (!fix) paintSignedInShell();
  }

  function onRoute() {
    if (!S.token) {
      document.body.classList.remove('is-signed-in');
      if (view !== 'login' && view !== 'otp' && view !== 'forgot') renderLogin();
      return;
    }
    var p = path();
    if (p === '/marketing' || p === '/marketing-templates' || p === '/marketing-templates/holidays') {
      location.hash = '#/branding-media';
      return;
    }
    if (p === '/technology') {
      location.hash = '#/';
      return;
    }
    if (p === '/compliance' || (p.indexOf('/compliance/') === 0 && p !== '/compliance/office-policies')) {
      location.hash = '#/';
      return;
    }
    if (isBrokerHubPath(p) && S.user && !isBrokerAdmin()) {
      location.hash = '#/';
      return;
    }
    renderApp();
  }

  window.addEventListener('hashchange', function () {
    var intro = qs('.brand-intro');
    if (intro && intro._endIntro) intro._endIntro();
    searchOpen = false;
    onRoute();
  });
  window.addEventListener('hashchange', syncHomeScreen);

  document.addEventListener('click', function (e) {
    var menu = qs('#profileMenu');
    if (!menu || !menu.classList.contains('open')) return;
    if (menu.contains(e.target)) return;
    menu.classList.remove('open');
    var btn = qs('#profileBtn');
    if (btn) btn.setAttribute('aria-expanded', 'false');
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    var menu = qs('#profileMenu');
    if (!menu || !menu.classList.contains('open')) return;
    menu.classList.remove('open');
    var btn = qs('#profileBtn');
    if (btn) btn.setAttribute('aria-expanded', 'false');
  });
  function boot() {
    perfMark('hub:boot');
    syncHomeScreen();
    Auth.bootSession();
    document.body.classList.remove('is-signed-in');
    if (!S.token) { renderLogin(); return; }
    paintSignedInShell();
    openSession();
  }
  boot();
})();
