(function () {
  if (window.__enesmaNative) return;
  window.__enesmaNative = true;

  function post(msg) {
    try {
      if (window.EnesmaNative && window.EnesmaNative.post) {
        window.EnesmaNative.post(JSON.stringify(msg));
      } else if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.enesma) {
        window.webkit.messageHandlers.enesma.postMessage(msg);
      }
    } catch (e) {}
  }

  var style = document.createElement('style');
  style.textContent = 'html.enesma-app body{padding-bottom:calc(var(--enesma-tab,0px) + env(safe-area-inset-bottom))!important}';
  function addStyle() {
    document.documentElement.classList.add('enesma-app');
    (document.head || document.documentElement).appendChild(style);
  }
  if (document.head) addStyle();
  else document.addEventListener('DOMContentLoaded', addStyle);

  var last = null;
  var lastDevice = null;
  function cookieValue(name) {
    try {
      var match = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)'));
      return match ? decodeURIComponent(match[1]) : '';
    } catch (e) { return ''; }
  }
  function cookieToken() {
    return cookieValue('enesma_sso');
  }
  function deviceToken() {
    var cookie = cookieValue('enesma_dt');
    if (cookie) return cookie;
    try { return localStorage.getItem('enesma_dt') || ''; } catch (e) { return ''; }
  }
  function token() {
    try {
      var stored = sessionStorage.getItem('hub_t') || '';
      if (stored) return stored;
    } catch (e) {}
    var cookie = cookieToken();
    if (cookie) return cookie;
    try { return localStorage.getItem('enesma_sso') || ''; } catch (e) { return ''; }
  }
  function tick() {
    var t = token();
    var device = deviceToken();
    if (device && device !== lastDevice) {
      lastDevice = device;
      post({ type: 'device', token: device });
    }
    if (last === null) {
      last = t;
      if (t) post({ type: 'session', token: t });
      return;
    }
    if (t !== last) {
      last = t;
      post({ type: 'session', token: t });
    }
  }
  tick();
  setInterval(tick, 700);

  document.addEventListener('click', function (e) {
    var node = e.target;
    var a = node && node.closest ? node.closest('a[href]') : null;
    if (!a) return;
    var raw = a.getAttribute('href') || '';
    if (!raw || raw.charAt(0) === '#') return;
    var href = a.href || '';
    if (!href) return;
    var blank = a.getAttribute('target') === '_blank';
    var mail = /^(mailto:|tel:)/i.test(href);
    var other = false;
    try { other = new URL(href).host !== location.host; } catch (err) { other = true; }
    if (blank || mail || other) {
      e.preventDefault();
      post({ type: 'open', url: href });
    }
  }, true);

  window.open = function (url) {
    post({ type: 'open', url: String(url || '') });
    return null;
  };

  if (!navigator.share) {
    navigator.share = function (data) {
      data = data || {};
      post({ type: 'share', title: data.title || '', text: data.text || '', url: data.url || '' });
      return Promise.resolve();
    };
  }

  var origClick = HTMLInputElement.prototype.click;
  HTMLInputElement.prototype.click = function () {
    if (this.type === 'file' && /image\//i.test(this.accept || '')) {
      window.__enesmaFileTarget = this;
      post({ type: 'pick-image' });
      return;
    }
    return origClick.apply(this, arguments);
  };

  window.__enesmaSetImage = function (name, mime, b64) {
    var input = window.__enesmaFileTarget;
    if (!input || !b64) return;
    try {
      var bin = atob(b64);
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      var file = new File([bytes], name || 'photo.png', { type: mime || 'image/png' });
      var dt = new DataTransfer();
      dt.items.add(file);
      input.files = dt.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    } catch (e) {}
  };

  window.__enesmaOpenProfile = function () {
    function open() {
      if (window.HubProfile && window.HubProfile.open) {
        window.HubProfile.open();
        return true;
      }
      return false;
    }
    if (open()) return;
    var n = 0;
    var timer = setInterval(function () {
      if (open() || ++n > 40) clearInterval(timer);
    }, 250);
  };
})();
