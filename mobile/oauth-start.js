(function () {
  var raw = "";
  try { raw = new URLSearchParams(location.search).get("u") || ""; } catch (e) { raw = ""; }
  var ok = false;
  try {
    var parsed = new URL(raw);
    ok = parsed.protocol === "https:" && (parsed.hostname === "accounts.google.com" || parsed.hostname === "accounts.youtube.com");
  } catch (e) { ok = false; }
  if (!ok) return;
  try { sessionStorage.setItem("enesma_oauth_app", "1"); } catch (e) {}
  location.replace(raw);
})();
