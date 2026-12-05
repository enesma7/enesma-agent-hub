export const HUB = "https://agent.enesmarealty.com/";

export const TABS = [
  { id: "home", title: "Home", url: "https://agent.enesmarealty.com/#/" },
  { id: "transactions", title: "Transactions", url: "https://app.enesmarealty.com/transactions/" },
  { id: "esign", title: "E-Sign", url: "https://app.enesmarealty.com/esign/" },
  { id: "calculators", title: "Calculators", url: "https://agent.enesmarealty.com/#/calculators" },
  { id: "profile", title: "Profile", url: "https://agent.enesmarealty.com/#/" },
];

const OAUTH_HOSTS = new Set([
  "accounts.google.com",
  "accounts.youtube.com",
  "oauth2.googleapis.com",
]);

export function classify(raw) {
  if (raw == null || raw === "") return "ignore";
  let url;
  try {
    url = new URL(String(raw));
  } catch {
    return "ignore";
  }
  const protocol = url.protocol;
  if (protocol === "enesmahub:") return "scheme";
  if (protocol === "mailto:" || protocol === "tel:") return "system";
  if (protocol === "about:" || protocol === "blob:" || protocol === "data:" || protocol === "javascript:") return "ignore";
  if (protocol === "capacitor:") return "inapp";
  if (protocol !== "http:" && protocol !== "https:") return "external";
  const host = url.hostname.toLowerCase();
  if (host === "localhost" || host === "127.0.0.1") return "inapp";
  if (OAUTH_HOSTS.has(host)) return "oauth";
  if (host === "shop.enesmarealty.com") return "external";
  if (
    host === "agent.enesmarealty.com" ||
    host === "app.enesmarealty.com" ||
    host === "apps.enesmarealty.com" ||
    host === "script.google.com" ||
    host === "script.googleusercontent.com"
  ) {
    return "inapp";
  }
  if (host.endsWith(".enesmarealty.com")) return "inapp";
  return "external";
}

export function preferHttps(raw) {
  const url = new URL(String(raw));
  if (url.protocol === "http:" && classify(url.toString()) === "inapp") url.protocol = "https:";
  return url.toString();
}
