package com.enesmarealty.agenthub;

import android.net.Uri;
import java.util.Locale;

/** Same rules as mobile/url-policy.mjs. */
public final class HubLinks {
    public static final String HUB = "https://agent.enesmarealty.com/";
    public static final String OAUTH_START = "https://agent.enesmarealty.com/mobile/oauth-start.html?u=";

    private HubLinks() {}

    public static String classify(String raw) {
        if (raw == null || raw.isEmpty()) return "ignore";
        int colon = raw.indexOf(':');
        if (colon <= 0) return "ignore";
        String scheme = raw.substring(0, colon).toLowerCase(Locale.US);
        if ("enesmahub".equals(scheme)) return "scheme";
        if ("mailto".equals(scheme) || "tel".equals(scheme)) return "system";
        if ("about".equals(scheme) || "blob".equals(scheme) || "data".equals(scheme) || "javascript".equals(scheme)) return "ignore";
        if ("capacitor".equals(scheme)) return "inapp";
        if (!"http".equals(scheme) && !"https".equals(scheme)) return "external";
        String host = hostOf(raw);
        if ("localhost".equals(host) || "127.0.0.1".equals(host)) return "inapp";
        if ("accounts.google.com".equals(host) || "accounts.youtube.com".equals(host) || "oauth2.googleapis.com".equals(host)) return "oauth";
        if ("shop.enesmarealty.com".equals(host)) return "external";
        if ("agent.enesmarealty.com".equals(host) || "app.enesmarealty.com".equals(host) || "apps.enesmarealty.com".equals(host)
            || "script.google.com".equals(host) || "script.googleusercontent.com".equals(host)) return "inapp";
        if (host.endsWith(".enesmarealty.com")) return "inapp";
        return "external";
    }

    public static String preferHttps(String raw) {
        if (!"inapp".equals(classify(raw))) return raw;
        if (raw != null && raw.regionMatches(true, 0, "http://", 0, 7)) return "https://" + raw.substring(7);
        return raw;
    }

    public static String hostOf(String raw) {
        if (raw == null) return "";
        int scheme = raw.indexOf("://");
        if (scheme < 0) return "";
        String rest = raw.substring(scheme + 3);
        int cut = rest.length();
        for (int i = 0; i < rest.length(); i++) {
            char c = rest.charAt(i);
            if (c == '/' || c == '?' || c == '#') {
                cut = i;
                break;
            }
        }
        String host = rest.substring(0, cut);
        int at = host.lastIndexOf('@');
        if (at >= 0) host = host.substring(at + 1);
        int port = host.indexOf(':');
        if (port >= 0) host = host.substring(0, port);
        return host.toLowerCase(Locale.US);
    }

    public static String tabFor(String raw, boolean profileArmed) {
        if (raw == null) return null;
        Uri uri = Uri.parse(raw);
        String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase(Locale.US);
        String path = uri.getPath() == null ? "" : uri.getPath();
        if ("app.enesmarealty.com".equals(host) && path.startsWith("/transactions")) return "transactions";
        if ("app.enesmarealty.com".equals(host) && path.startsWith("/esign")) return "esign";
        if ("agent.enesmarealty.com".equals(host)) {
            String frag = uri.getFragment() == null ? "" : uri.getFragment();
            if (frag.startsWith("/calculators")) return "calculators";
            if (profileArmed) return "profile";
            return "home";
        }
        return null;
    }

    public static String oauthReturn(Uri data) {
        Uri.Builder b = Uri.parse(HUB).buildUpon();
        String code = data.getQueryParameter("code");
        String state = data.getQueryParameter("state");
        String error = data.getQueryParameter("error");
        if (code != null) b.appendQueryParameter("code", code);
        if (state != null) b.appendQueryParameter("state", state);
        if (error != null) b.appendQueryParameter("error", error);
        return b.build().toString();
    }
}
