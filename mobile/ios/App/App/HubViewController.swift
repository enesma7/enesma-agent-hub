import UIKit
import WebKit
import Capacitor
import AuthenticationServices
import LocalAuthentication
import SafariServices
import PhotosUI
import UniformTypeIdentifiers
import Network

final class HubNavProxy: NSObject, WKNavigationDelegate, WKUIDelegate {
    let original: WebViewDelegationHandler
    weak var shell: HubViewController?

    init(original: WebViewDelegationHandler, shell: HubViewController) {
        self.original = original
        self.shell = shell
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let top = navigationAction.targetFrame == nil || navigationAction.targetFrame?.isMainFrame == true
        guard top, let url = navigationAction.request.url else {
            original.webView(webView, decidePolicyFor: navigationAction, decisionHandler: decisionHandler)
            return
        }
        if shell?.takeover(url) == true {
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        original.webView(webView, didStartProvisionalNavigation: navigation)
        shell?.onPage(webView.url)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        original.webView(webView, didFinish: navigation)
        shell?.pageFinished(webView.url)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        original.webView(webView, didFail: navigation, withError: error)
        shell?.pageFailed(error)
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        original.webView(webView, didFailProvisionalNavigation: navigation, withError: error)
        shell?.pageFailed(error)
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = navigationAction.request.url, shell?.takeover(url) != true {
            webView.load(URLRequest(url: url))
        }
        return nil
    }
}

final class HubViewController: CAPBridgeViewController, UITabBarDelegate, ASWebAuthenticationPresentationContextProviding, PHPickerViewControllerDelegate, UIImagePickerControllerDelegate, UINavigationControllerDelegate, UIDocumentPickerDelegate, WKScriptMessageHandler {
    private let black = UIColor(red: 0, green: 0, blue: 7.0 / 255.0, alpha: 1)
    private let gold = UIColor(red: 234.0 / 255.0, green: 213.0 / 255.0, blue: 158.0 / 255.0, alpha: 1)
    private let muted = UIColor(red: 154.0 / 255.0, green: 154.0 / 255.0, blue: 160.0 / 255.0, alpha: 1)
    private let tabs = ["home", "transactions", "esign", "calculators", "profile"]
    private let tabBar = UITabBar()
    private let lockView = UIView()
    private let offlineView = UIView()
    private var proxy: HubNavProxy?
    private var authSession: ASWebAuthenticationSession?
    private var selected = "home"
    private var profileArmed = false
    private var pendingProfile = false
    private var unlocked = false
    private var forceOffline = false
    private var pendingURL = URL(string: HubLinks.hub)!
    private var bridgeInjected = false
    private let monitor = NWPathMonitor()
    private var pathOnline = true

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }

    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        guard let webView, let capBridge = bridge as? CapacitorBridge else { return }
        if let url = Bundle.main.url(forResource: "enesma_bridge", withExtension: "js"),
           let source = try? String(contentsOf: url) {
            webView.configuration.userContentController.addUserScript(
                WKUserScript(source: source, injectionTime: .atDocumentStart, forMainFrameOnly: true)
            )
            bridgeInjected = true
        }
        webView.configuration.userContentController.add(self, name: "enesma")
        let proxy = HubNavProxy(original: capBridge.webViewDelegationHandler, shell: self)
        self.proxy = proxy
        webView.navigationDelegate = proxy
        webView.uiDelegate = proxy
        webView.isOpaque = false
        webView.backgroundColor = black
        webView.scrollView.backgroundColor = black
        buildChrome()
        NotificationCenter.default.addObserver(self, selector: #selector(onOpenURL(_:)), name: Notification.Name("enesma.openURL"), object: nil)
        monitor.pathUpdateHandler = { [weak self] path in
            DispatchQueue.main.async {
                self?.pathOnline = path.status == .satisfied
                if path.status != .satisfied { self?.showOffline() }
            }
        }
        monitor.start(queue: DispatchQueue(label: "enesma.network"))
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        begin()
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        layoutChrome()
    }

    private func begin() {
        pendingURL = URL(string: HubLinks.hub)!
        if !isOnline() {
            showOffline()
            return
        }
        if !HubSession.read().isEmpty {
            showLock()
        } else {
            loadPending()
        }
    }

    @objc private func onOpenURL(_ note: Notification) {
        guard let url = note.object as? URL else { return }
        _ = consume(url)
    }

    @discardableResult
    func consume(_ url: URL) -> Bool {
        guard url.scheme == "enesmahub" else { return false }
        if url.host == "oauth" {
            pendingURL = URL(string: HubLinks.oauthReturn(url)) ?? URL(string: HubLinks.hub)!
            if unlocked || HubSession.read().isEmpty { loadPending() } else { showLock() }
            return true
        }
        #if DEBUG
        if url.host == "offline" {
            forceOffline = true
            showOffline()
            return true
        }
        if url.host == "online" {
            forceOffline = false
            tryAgain()
            return true
        }
        #endif
        return false
    }

    func takeover(_ url: URL) -> Bool {
        let kind = HubLinks.classify(url.absoluteString)
        NSLog("ENESMA nav %@ %@", kind, url.host ?? "")
        if kind == "ignore" { return false }
        if kind == "inapp" {
            let next = HubLinks.preferHttps(url.absoluteString)
            if next != url.absoluteString, let upgraded = URL(string: next) {
                webView?.load(URLRequest(url: upgraded))
                return true
            }
            return false
        }
        if kind == "oauth" {
            openOAuth(url)
            return true
        }
        if kind == "scheme" {
            return consume(url)
        }
        openExternal(url)
        return true
    }

    func onPage(_ url: URL?) {
        guard let url else { return }
        if let tab = HubLinks.tab(for: url.absoluteString, profileArmed: profileArmed) {
            select(tab)
        }
    }

    func pageFinished(_ url: URL?) {
        onPage(url)
        applyTabInset()
        guard let webView else { return }
        if !bridgeInjected {
            webView.evaluateJavaScript("window.__enesmaNative?1:0") { value, _ in
                if (value as? Int) != 1, let source = self.bridgeSource() {
                    webView.evaluateJavaScript(source, completionHandler: nil)
                }
            }
        }
        if pendingProfile, isHub(url) {
            pendingProfile = false
            webView.evaluateJavaScript("window.__enesmaOpenProfile && window.__enesmaOpenProfile()", completionHandler: nil)
        }
    }

    func pageFailed(_ error: Error) {
        let ns = error as NSError
        let codes = [NSURLErrorNotConnectedToInternet, NSURLErrorNetworkConnectionLost, NSURLErrorTimedOut, NSURLErrorCannotFindHost, NSURLErrorCannotConnectToHost]
        if ns.domain == NSURLErrorDomain && codes.contains(ns.code) || !isOnline() {
            showOffline()
        }
    }

    private func loadPending() {
        let token = HubSession.read()
        let target = pendingURL
        if token.isEmpty {
            restoreDeviceCookie { [weak self] in
                self?.webView?.load(URLRequest(url: target))
                self?.syncTabs()
            }
            return
        }
        restoreDeviceCookie { [weak self] in
            self?.setCookie(token) {
                self?.webView?.load(URLRequest(url: target))
                self?.syncTabs()
            }
        }
    }

    private func setCookie(_ token: String, then: @escaping () -> Void) {
        let encoded = token.addingPercentEncoding(withAllowedCharacters: .alphanumerics.union(.init(charactersIn: "-._~"))) ?? token
        let props: [HTTPCookiePropertyKey: Any] = [
            .domain: ".enesmarealty.com",
            .path: "/",
            .name: "enesma_sso",
            .value: encoded,
            .secure: "TRUE",
            .expires: Date().addingTimeInterval(30 * 24 * 60 * 60)
        ]
        guard let cookie = HTTPCookie(properties: props), let store = webView?.configuration.websiteDataStore.httpCookieStore else {
            then()
            return
        }
        store.setCookie(cookie, completionHandler: then)
    }

    private func clearCookie() {
        webView?.configuration.websiteDataStore.httpCookieStore.getAllCookies { cookies in
            for cookie in cookies where cookie.name == "enesma_sso" {
                self.webView?.configuration.websiteDataStore.httpCookieStore.delete(cookie)
            }
        }
    }

    private func restoreDeviceCookie(then: @escaping () -> Void) {
        let token = HubSession.readDevice()
        if token.isEmpty {
            then()
            return
        }
        setNamedCookie("enesma_dt", token, 90 * 24 * 60 * 60, then: then)
    }

    private func setNamedCookie(_ name: String, _ token: String, _ maxAge: TimeInterval, then: @escaping () -> Void) {
        let encoded = token.addingPercentEncoding(withAllowedCharacters: .alphanumerics.union(.init(charactersIn: "-._~"))) ?? token
        let props: [HTTPCookiePropertyKey: Any] = [
            .domain: ".enesmarealty.com",
            .path: "/",
            .name: name,
            .value: encoded,
            .secure: "TRUE",
            .expires: Date().addingTimeInterval(maxAge)
        ]
        guard let cookie = HTTPCookie(properties: props), let store = webView?.configuration.websiteDataStore.httpCookieStore else {
            then()
            return
        }
        store.setCookie(cookie, completionHandler: then)
    }

    private func openOAuth(_ url: URL) {
        guard let encoded = url.absoluteString.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed),
              let start = URL(string: HubLinks.oauthStart + encoded) else { return }
        let session = ASWebAuthenticationSession(url: start, callbackURLScheme: "enesmahub") { [weak self] callback, _ in
            DispatchQueue.main.async {
                if let callback { _ = self?.consume(callback) }
            }
        }
        session.presentationContextProvider = self
        session.prefersEphemeralWebBrowserSession = false
        authSession = session
        session.start()
        NSLog("ENESMA oauth system browser")
    }

    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        view.window ?? ASPresentationAnchor()
    }

    private func openExternal(_ url: URL) {
        let scheme = url.scheme?.lowercased() ?? ""
        if scheme == "http" || scheme == "https" {
            let safari = SFSafariViewController(url: url)
            safari.preferredControlTintColor = gold
            present(safari, animated: true)
            NSLog("ENESMA external %@", url.host ?? "")
            return
        }
        UIApplication.shared.open(url)
        NSLog("ENESMA system %@", scheme)
    }

    private func openInApp(_ raw: String) {
        guard let url = URL(string: HubLinks.preferHttps(raw)) else { return }
        if takeover(url) { return }
        if isHub(webView?.url), isHub(url), let frag = url.fragment {
            webView?.evaluateJavaScript("location.hash=" + jsQuote("#" + frag), completionHandler: nil)
            onPage(url)
            return
        }
        webView?.load(URLRequest(url: url))
    }

    private func isHub(_ url: URL?) -> Bool {
        url?.host?.lowercased() == "agent.enesmarealty.com"
    }

    private func showLock() {
        lockView.isHidden = false
        offlineView.isHidden = true
        tabBar.isHidden = true
        promptBiometric()
        layoutChrome()
    }

    private func promptBiometric() {
        let context = LAContext()
        var error: NSError?
        guard context.canEvaluatePolicy(.deviceOwnerAuthentication, error: &error) else { return }
        context.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: "Unlock your saved session") { [weak self] ok, _ in
            DispatchQueue.main.async {
                if ok { self?.unlock() }
            }
        }
    }

    @objc private func unlockTapped() {
        let context = LAContext()
        var error: NSError?
        if HubSession.read().isEmpty || !context.canEvaluatePolicy(.deviceOwnerAuthentication, error: &error) {
            unlock()
            return
        }
        promptBiometric()
    }

    private func unlock() {
        unlocked = true
        lockView.isHidden = true
        loadPending()
    }

    private func showOffline() {
        offlineView.isHidden = false
        lockView.isHidden = true
        tabBar.isHidden = true
        layoutChrome()
    }

    @objc private func tryAgain() {
        if !isOnline() { return }
        offlineView.isHidden = true
        if !unlocked && !HubSession.read().isEmpty { showLock() }
        else {
            syncTabs()
            webView?.reload()
        }
    }

    private func signedIn() -> Bool {
        !HubSession.read().isEmpty
    }

    private func hideTabs() {
        tabBar.isHidden = true
        layoutChrome()
    }

    private func showTabs() {
        tabBar.isHidden = false
        layoutChrome()
    }

    private func syncTabs() {
        if signedIn() && lockView.isHidden && offlineView.isHidden { showTabs() }
        else { hideTabs() }
    }

    private func isOnline() -> Bool {
        if forceOffline { return false }
        return pathOnline
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any], let type = body["type"] as? String else { return }
        DispatchQueue.main.async { self.handle(type, body) }
    }

    private func handle(_ type: String, _ body: [String: Any]) {
        if type == "session" {
            let token = body["token"] as? String ?? ""
            if token.isEmpty {
                HubSession.clear()
                clearCookie()
                unlocked = true
                hideTabs()
            } else {
                HubSession.save(token)
                setCookie(token) {}
                if lockView.isHidden && offlineView.isHidden { showTabs() }
            }
        } else if type == "device" {
            let token = body["token"] as? String ?? ""
            if !token.isEmpty {
                HubSession.saveDevice(token)
                setNamedCookie("enesma_dt", token, 90 * 24 * 60 * 60) {}
            }
        } else if type == "open" {
            openInApp(body["url"] as? String ?? "")
        } else if type == "share" {
            share(body["title"] as? String, body["text"] as? String, body["url"] as? String)
        } else if type == "pick-image" {
            pickImage()
        }
    }

    private func share(_ title: String?, _ text: String?, _ url: String?) {
        var items: [Any] = []
        if let text, !text.isEmpty { items.append(text) }
        if let url, let parsed = URL(string: url) { items.append(parsed) }
        else if let title, !title.isEmpty, items.isEmpty { items.append(title) }
        if items.isEmpty { return }
        let sheet = UIActivityViewController(activityItems: items, applicationActivities: nil)
        sheet.popoverPresentationController?.sourceView = view
        present(sheet, animated: true)
    }

    private func pickImage() {
        let sheet = UIAlertController(title: "Photo", message: nil, preferredStyle: .actionSheet)
        sheet.addAction(UIAlertAction(title: "Camera", style: .default) { _ in self.camera() })
        sheet.addAction(UIAlertAction(title: "Photos", style: .default) { _ in self.photos() })
        sheet.addAction(UIAlertAction(title: "Files", style: .default) { _ in self.files() })
        sheet.addAction(UIAlertAction(title: "Cancel", style: .cancel))
        sheet.popoverPresentationController?.sourceView = view
        present(sheet, animated: true)
    }

    private func camera() {
        guard UIImagePickerController.isSourceTypeAvailable(.camera) else { return }
        let picker = UIImagePickerController()
        picker.sourceType = .camera
        picker.delegate = self
        present(picker, animated: true)
    }

    private func photos() {
        var config = PHPickerConfiguration()
        config.filter = .images
        config.selectionLimit = 1
        let picker = PHPickerViewController(configuration: config)
        picker.delegate = self
        present(picker, animated: true)
    }

    private func files() {
        let picker = UIDocumentPickerViewController(forOpeningContentTypes: [.image])
        picker.delegate = self
        present(picker, animated: true)
    }

    func imagePickerController(_ picker: UIImagePickerController, didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) {
        picker.dismiss(animated: true)
        if let image = info[.originalImage] as? UIImage { deliver(image) }
    }

    func imagePickerControllerDidCancel(_ picker: UIImagePickerController) {
        picker.dismiss(animated: true)
    }

    func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
        picker.dismiss(animated: true)
        guard let provider = results.first?.itemProvider, provider.canLoadObject(ofClass: UIImage.self) else { return }
        provider.loadObject(ofClass: UIImage.self) { object, _ in
            if let image = object as? UIImage {
                DispatchQueue.main.async { self.deliver(image) }
            }
        }
    }

    func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        guard let url = urls.first else { return }
        let ok = url.startAccessingSecurityScopedResource()
        defer { if ok { url.stopAccessingSecurityScopedResource() } }
        if let data = try? Data(contentsOf: url), let image = UIImage(data: data) { deliver(image) }
    }

    private func deliver(_ image: UIImage) {
        let maxSide: CGFloat = 1600
        var size = image.size
        let scale = min(1, maxSide / max(size.width, size.height))
        size = CGSize(width: size.width * scale, height: size.height * scale)
        let renderer = UIGraphicsImageRenderer(size: size)
        let scaled = renderer.image { _ in image.draw(in: CGRect(origin: .zero, size: size)) }
        guard let data = scaled.pngData() else { return }
        let b64 = data.base64EncodedString()
        let js = "window.__enesmaSetImage&&window.__enesmaSetImage('photo.png','image/png'," + jsQuote(b64) + ")"
        webView?.evaluateJavaScript(js, completionHandler: nil)
    }

    private func openTab(_ id: String) {
        profileArmed = id == "profile"
        pendingProfile = profileArmed
        select(id)
        let urls = [
            "home": "https://agent.enesmarealty.com/#/",
            "transactions": "https://app.enesmarealty.com/transactions/",
            "esign": "https://app.enesmarealty.com/esign/",
            "calculators": "https://agent.enesmarealty.com/#/calculators",
            "profile": "https://agent.enesmarealty.com/#/"
        ]
        guard let raw = urls[id], let url = URL(string: raw) else { return }
        if (id == "home" || id == "calculators" || id == "profile"), isHub(webView?.url) {
            let frag = id == "calculators" ? "#/calculators" : "#/"
            webView?.evaluateJavaScript("location.hash=" + jsQuote(frag), completionHandler: nil)
            if pendingProfile {
                webView?.evaluateJavaScript("window.__enesmaOpenProfile && window.__enesmaOpenProfile()", completionHandler: nil)
                pendingProfile = false
            }
            return
        }
        pendingURL = url
        webView?.load(URLRequest(url: url))
    }

    func tabBar(_ tabBar: UITabBar, didSelect item: UITabBarItem) {
        guard let id = item.accessibilityIdentifier else { return }
        openTab(id)
    }

    private func select(_ id: String) {
        selected = id
        tabBar.selectedItem = tabBar.items?.first { $0.accessibilityIdentifier == id }
    }

    private func buildChrome() {
        guard let webView else { return }
        tabBar.delegate = self
        tabBar.barTintColor = black
        tabBar.backgroundColor = black
        tabBar.isTranslucent = false
        tabBar.tintColor = gold
        tabBar.unselectedItemTintColor = muted
        let symbols = ["house", "doc.text", "signature", "function", "person"]
        let titles = ["Home", "Transactions", "E-Sign", "Calculators", "Profile"]
        var items: [UITabBarItem] = []
        for index in 0..<tabs.count {
            let item = UITabBarItem(title: titles[index], image: UIImage(systemName: symbols[index]), selectedImage: nil)
            item.accessibilityIdentifier = tabs[index]
            items.append(item)
        }
        tabBar.items = items
        select("home")
        tabBar.isHidden = true
        webView.addSubview(tabBar)

        lockView.backgroundColor = black
        let logo = UIImageView(image: UIImage(named: "Logo"))
        logo.contentMode = .scaleAspectFit
        logo.translatesAutoresizingMaskIntoConstraints = false
        let unlock = goldButton("Unlock")
        unlock.addTarget(self, action: #selector(unlockTapped), for: .touchUpInside)
        let lockStack = UIStackView(arrangedSubviews: [logo, unlock])
        lockStack.axis = .vertical
        lockStack.alignment = .center
        lockStack.spacing = 28
        lockStack.translatesAutoresizingMaskIntoConstraints = false
        lockView.addSubview(lockStack)
        NSLayoutConstraint.activate([
            logo.widthAnchor.constraint(equalToConstant: 240),
            logo.heightAnchor.constraint(lessThanOrEqualToConstant: 80),
            lockStack.centerXAnchor.constraint(equalTo: lockView.centerXAnchor),
            lockStack.centerYAnchor.constraint(equalTo: lockView.centerYAnchor)
        ])
        lockView.isHidden = true
        webView.addSubview(lockView)

        offlineView.backgroundColor = black
        let title = UILabel()
        title.text = "No Connection"
        title.textColor = .white
        title.font = .systemFont(ofSize: 22, weight: .regular)
        let again = goldButton("Try Again")
        again.addTarget(self, action: #selector(tryAgain), for: .touchUpInside)
        let offStack = UIStackView(arrangedSubviews: [title, again])
        offStack.axis = .vertical
        offStack.alignment = .center
        offStack.spacing = 22
        offStack.translatesAutoresizingMaskIntoConstraints = false
        offlineView.addSubview(offStack)
        NSLayoutConstraint.activate([
            offStack.centerXAnchor.constraint(equalTo: offlineView.centerXAnchor),
            offStack.centerYAnchor.constraint(equalTo: offlineView.centerYAnchor)
        ])
        offlineView.isHidden = true
        webView.addSubview(offlineView)
    }

    private func goldButton(_ title: String) -> UIButton {
        var config = UIButton.Configuration.filled()
        config.title = title
        config.baseBackgroundColor = gold
        config.baseForegroundColor = .black
        config.cornerStyle = .medium
        config.contentInsets = NSDirectionalEdgeInsets(top: 12, leading: 28, bottom: 12, trailing: 28)
        let button = UIButton(configuration: config)
        return button
    }

    private func layoutChrome() {
        guard let webView else { return }
        let width = webView.bounds.width
        let height = webView.bounds.height
        let bottom = webView.safeAreaInsets.bottom
        tabBar.frame = CGRect(x: 0, y: height - (49 + bottom), width: width, height: 49 + bottom)
        lockView.frame = webView.bounds
        offlineView.frame = webView.bounds
        webView.bringSubviewToFront(tabBar)
        webView.bringSubviewToFront(lockView)
        webView.bringSubviewToFront(offlineView)
        applyTabInset()
    }

    private func applyTabInset() {
        guard let webView else { return }
        let bottom = webView.safeAreaInsets.bottom
        let css = tabBar.isHidden ? 0 : Int(49 + bottom)
        webView.evaluateJavaScript("document.documentElement.style.setProperty('--enesma-tab','\(css)px')", completionHandler: nil)
    }

    private func bridgeSource() -> String? {
        guard let url = Bundle.main.url(forResource: "enesma_bridge", withExtension: "js") else { return nil }
        return try? String(contentsOf: url)
    }

    private func jsQuote(_ value: String) -> String {
        let data = try? JSONSerialization.data(withJSONObject: [value])
        guard let data, let text = String(data: data, encoding: .utf8), text.count >= 2 else { return "\"\"" }
        return String(text.dropFirst().dropLast())
    }
}
