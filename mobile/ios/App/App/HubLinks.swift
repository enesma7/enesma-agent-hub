import Foundation

enum HubLinks {
    static let hub = "https://agent.enesmarealty.com/"
    static let oauthStart = "https://agent.enesmarealty.com/mobile/oauth-start.html?u="

    static func classify(_ raw: String) -> String {
        guard let url = URL(string: raw), let scheme = url.scheme?.lowercased() else { return "ignore" }
        if scheme == "enesmahub" { return "scheme" }
        if scheme == "mailto" || scheme == "tel" { return "system" }
        if scheme == "about" || scheme == "blob" || scheme == "data" || scheme == "javascript" { return "ignore" }
        if scheme == "capacitor" { return "inapp" }
        if scheme != "http" && scheme != "https" { return "external" }
        let host = (url.host ?? "").lowercased()
        if host == "localhost" || host == "127.0.0.1" { return "inapp" }
        if host == "accounts.google.com" || host == "accounts.youtube.com" || host == "oauth2.googleapis.com" { return "oauth" }
        if host == "shop.enesmarealty.com" { return "external" }
        if host == "agent.enesmarealty.com" || host == "app.enesmarealty.com" || host == "apps.enesmarealty.com"
            || host == "script.google.com" || host == "script.googleusercontent.com" { return "inapp" }
        if host.hasSuffix(".enesmarealty.com") { return "inapp" }
        return "external"
    }

    static func preferHttps(_ raw: String) -> String {
        if classify(raw) == "inapp", raw.lowercased().hasPrefix("http://") {
            return "https://" + raw.dropFirst(7)
        }
        return raw
    }

    static func tab(for raw: String, profileArmed: Bool) -> String? {
        guard let url = URL(string: raw), let host = url.host?.lowercased() else { return nil }
        let path = url.path
        if host == "app.enesmarealty.com", path.hasPrefix("/transactions") { return "transactions" }
        if host == "app.enesmarealty.com", path.hasPrefix("/esign") { return "esign" }
        if host == "agent.enesmarealty.com" {
            let frag = url.fragment ?? ""
            if frag.hasPrefix("/calculators") { return "calculators" }
            return profileArmed ? "profile" : "home"
        }
        return nil
    }

    static func oauthReturn(_ url: URL) -> String {
        var parts = URLComponents(string: hub)!
        var items: [URLQueryItem] = []
        let query = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? []
        for name in ["code", "state", "error"] {
            if let value = query.first(where: { $0.name == name })?.value {
                items.append(URLQueryItem(name: name, value: value))
            }
        }
        parts.queryItems = items.isEmpty ? nil : items
        return parts.url?.absoluteString ?? hub
    }
}
