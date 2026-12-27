import Foundation
import Security

enum HubSession {
    private static let service = "com.enesmarealty.agenthub"
    private static let account = "session"
    private static let deviceAccount = "device"

    static func read() -> String { read(account) }

    static func save(_ token: String) {
        save(token, account)
        NSLog("ENESMA session saved")
    }

    static func clear() {
        clear(account)
        NSLog("ENESMA session cleared")
    }

    static func readDevice() -> String { read(deviceAccount) }

    static func saveDevice(_ token: String) {
        save(token, deviceAccount)
        NSLog("ENESMA device saved")
    }

    private static func read(_ account: String) -> String {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne
        ]
        var item: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &item)
        guard status == errSecSuccess, let data = item as? Data, let token = String(data: data, encoding: .utf8) else { return "" }
        return token
    }

    private static func save(_ token: String, _ account: String) {
        guard !token.isEmpty, let data = token.data(using: .utf8) else { return }
        let base: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account
        ]
        SecItemDelete(base as CFDictionary)
        var add = base
        add[kSecValueData as String] = data
        add[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        SecItemAdd(add as CFDictionary, nil)
    }

    private static func clear(_ account: String) {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account
        ]
        SecItemDelete(query as CFDictionary)
    }
}
