(function () {
  try {
    var q = new URLSearchParams(location.search);
    var code = q.get("code");
    var state = q.get("state");
    var err = q.get("error");
    if (!((code && state) || (err && state))) return;
    if (sessionStorage.getItem("enesma_oauth_app") !== "1") return;
    sessionStorage.removeItem("enesma_oauth_app");
    window.__enesmaOAuthHandoff = true;
    var dest = "enesmahub://oauth?state=" + encodeURIComponent(state);
    if (code) dest += "&code=" + encodeURIComponent(code);
    if (err) dest += "&error=" + encodeURIComponent(err);
    location.replace(dest);
  } catch (e) {}
})();
