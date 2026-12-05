(function () {
  if (!("serviceWorker" in navigator)) return;
  var host = location.hostname;
  if (location.protocol !== "https:" && location.protocol !== "http:") return;
  if (!/(^|\.)enesmarealty\.com$/.test(host) && host !== "localhost" && host !== "127.0.0.1") return;
  window.addEventListener("load", function () {
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(function () {});
  });
})();
