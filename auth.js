(function (w) {
  var CFG = w.HUB || {};
  var S = { token: '', user: null };
  var SESSION_TTL = 30 * 24 * 60 * 60;
  var DEVICE_TTL = 90 * 24 * 60 * 60;

  function cookieDomain() {
    return /(^|\.)enesmarealty\.com$/.test(location.hostname) ? '; Domain=.enesmarealty.com' : '';
  }
  function getCookie(n) {
    var m = document.cookie.match(new RegExp('(?:^|; )' + n.replace(/[-\[\]{}()*+?.,\\^$|#\s]/g, '\\$&') + '=([^;]*)'));
    return m ? decodeURIComponent(m[1]) : '';
  }
  function setCookie(n, v, maxAge) {
    var secure = location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = n + '=' + encodeURIComponent(v) + '; Path=/; Max-Age=' + maxAge + '; SameSite=Lax' + secure + cookieDomain();
  }
  function clearCookie(n) {
    document.cookie = n + '=; Path=/; Max-Age=0; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : '') + cookieDomain();
  }
  // Hub content cached for the signed-in user lives only in sessionStorage.
  // Drop it whenever the token goes away (sign out, or an AUTH failure).
  function clearHubSessionCache() {
    function wipe(store) {
      try {
        var drop = [];
        for (var i = 0; i < store.length; i++) {
          var k = store.key(i);
          if (!k) continue;
          if (k === 'enesma_hub_bind' || k.indexOf('enesma_hub_c:') === 0) drop.push(k);
        }
        for (var j = 0; j < drop.length; j++) store.removeItem(drop[j]);
      } catch (e) { }
    }
    wipe(sessionStorage);
    try { wipe(localStorage); } catch (e) { }
  }
  function readStore(key) {
    try { return localStorage.getItem(key) || ''; } catch (e) { return ''; }
  }
  function writeStore(key, value) {
    try {
      if (value) localStorage.setItem(key, value);
      else localStorage.removeItem(key);
    } catch (e) { }
  }
  function deviceToken() {
    return getCookie('enesma_dt') || readStore('enesma_dt') || '';
  }
  function storeDeviceToken(tok) {
    tok = String(tok || '');
    if (!tok) return;
    writeStore('enesma_dt', tok);
    setCookie('enesma_dt', tok, DEVICE_TTL);
  }
  function syncDeviceToken() {
    var tok = deviceToken();
    if (tok) storeDeviceToken(tok);
    return tok;
  }
  function storeToken(tok) {
    S.token = tok || '';
    if (!tok) clearHubSessionCache();
    try { sessionStorage.removeItem('hub_t'); } catch (e) { }
    if (tok) {
      try { sessionStorage.setItem('hub_t', tok); } catch (e) { }
      writeStore('enesma_sso', tok);
      setCookie('enesma_sso', tok, SESSION_TTL);
    } else {
      writeStore('enesma_sso', '');
      clearCookie('enesma_sso');
    }
  }
  function finishLogin(d) {
    if (!d || !d.token) throw new Error('Sign-in did not complete. Please try again.');
    if (d.deviceToken) storeDeviceToken(d.deviceToken);
    else syncDeviceToken();
    storeToken(d.token);
    S.user = d.user;
    return d;
  }
  function signOut() {
    var tok = S.token;
    if (tok && CFG.API_URL) {
      fetch(CFG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'logout', token: tok }), redirect: 'follow', credentials: 'omit', cache: 'no-store' }).catch(function () { });
    }
    storeToken(null);
    S.user = null;
  }
  function api(action, params) {
    if (!CFG.API_URL) return Promise.reject(Object.assign(new Error('The sign-in service is not connected yet.'), { code: 'SETUP' }));
    var body = Object.assign({ action: action, token: S.token }, params || {});
    return fetch(CFG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), redirect: 'follow', credentials: 'omit', cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('Server error ' + r.status); return r.json(); }, function () { throw new Error('Could not reach the server. Check your connection and try again.'); })
      .then(function (res) {
        if (res && res.ok) return res.data;
        var e = new Error((res && res.error) || 'Something went wrong.');
        e.code = res && res.code;
        if (e.code === 'AUTH') { storeToken(null); S.user = null; }
        throw e;
      });
  }
  function bootSession() {
    var tok = '';
    try { tok = sessionStorage.getItem('hub_t') || ''; } catch (e) { }
    if (!tok) tok = getCookie('enesma_sso') || '';
    if (!tok) tok = readStore('enesma_sso') || '';
    if (tok) storeToken(tok);
    syncDeviceToken();
    return tok;
  }

  w.HubAuth = {
    S: S,
    api: api,
    getCookie: getCookie,
    deviceToken: deviceToken,
    storeDeviceToken: storeDeviceToken,
    syncDeviceToken: syncDeviceToken,
    setCookie: setCookie,
    clearCookie: clearCookie,
    storeToken: storeToken,
    finishLogin: finishLogin,
    signOut: signOut,
    bootSession: bootSession
  };
})(window);
