import Foundation
import Capacitor
import WidgetKit
import Security

/// 앱 화면(JS)과 홈 화면 위젯을 잇는 부품. JS에서는 Capacitor.Plugins.GiaWidget 으로 부름.
///   status()  → { placed: 붙여 둔 위젯 수, canPin: false(아이폰은 앱이 대신 붙일 수 없음), platform, supported }
///   configure({ url, key, token, baby, quick, name, boy })  위젯에 보여줄 것 저장 + 새로 그림
///   clear()   나가기·탈퇴: 저장한 것 지움
///   pin()     아이폰은 못 함 → { ok: false }
///   refresh() 새로 그림
///   live({ on, feed, time })  잠금화면 큰 카드(실시간 현황): 켜고 끄기 · 수유 중에만 · 화면 위쪽에 남은 시간 보이기 → { on, feed, time, allowed }
///   launch()  위젯의 마이크로 앱을 켰으면 { go: "voice" }. 떠 있던 중이면 'go' 이벤트
/// 저장은 앱과 위젯이 함께 쓰는 키체인 묶음(…widgetshare)에 함. 위젯(GiaWidget.swift)의 GiaStore 와 같은 자리.
@objc(GiaWidgetPlugin)
public class GiaWidgetPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "GiaWidgetPlugin"
    public let jsName = "GiaWidget"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "configure", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clear", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pin", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "refresh", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "live", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "launch", returnType: CAPPluginReturnPromise)
    ]

    /// 앱을 켠 링크를 이미 썼는지 (같은 누름을 두 번 쓰지 않게)
    private var used = false

    private static func go(_ url: URL?) -> String {
        guard let u = url, u.scheme == "gia-widget" else { return "" }
        return u.host ?? ""
    }

    public override func load() {
        NotificationCenter.default.addObserver(self, selector: #selector(opened(_:)), name: .capacitorOpenURL, object: nil)
    }

    /// 앱이 떠 있는 동안 위젯의 마이크를 누름
    @objc private func opened(_ n: Notification) {
        let url = (n.object as? [String: Any])?["url"] as? URL ?? ((n.object as? [String: Any])?["url"] as? NSURL) as URL?
        let g = GiaWidgetPlugin.go(url)
        if g.isEmpty { return }
        used = true
        notifyListeners("go", data: ["go": g], retainUntilConsumed: true)
    }

    /// 위젯의 마이크로 앱을 켰으면 { go: "voice" } (한 번만)
    @objc func launch(_ call: CAPPluginCall) {
        let g = used ? "" : GiaWidgetPlugin.go(ApplicationDelegateProxy.shared.lastURL)
        used = true
        call.resolve(["go": g])
    }

    private static let service = "gia.widget"
    private static let account = "config"

    /// 위젯과 함께 쓰는 키체인 묶음 이름 (앞에 붙는 팀 번호는 Info.plist 의 AppIdentifierPrefix 에서 읽음)
    private static var group: String? {
        if let p = Bundle.main.object(forInfoDictionaryKey: "AppIdentifierPrefix") as? String, !p.isEmpty, !p.hasPrefix("$") {
            return p + "com.giafamily.gia.widgetshare"
        }
        // Info.plist 에 팀 번호가 안 들어왔을 때: 임시 항목을 하나 넣어 보고, 거기 붙은 묶음 이름(팀번호.앱아이디)에서 팀 번호를 읽음
        let q: [String: Any] = [kSecClass as String: kSecClassGenericPassword,
                                kSecAttrService as String: "gia.seed",
                                kSecAttrAccount as String: "gia.seed",
                                kSecReturnAttributes as String: true]
        var out: CFTypeRef?
        var st = SecItemCopyMatching(q as CFDictionary, &out)
        if st == errSecItemNotFound { st = SecItemAdd(q as CFDictionary, &out) }
        guard st == errSecSuccess, let attrs = out as? [String: Any],
              let g = attrs[kSecAttrAccessGroup as String] as? String, let dot = g.firstIndex(of: ".") else { return nil }
        return String(g[...dot]) + "com.giafamily.gia.widgetshare"
    }

    private static func baseQuery() -> [String: Any] {
        var q: [String: Any] = [kSecClass as String: kSecClassGenericPassword,
                                kSecAttrService as String: service,
                                kSecAttrAccount as String: account]
        if let g = group { q[kSecAttrAccessGroup as String] = g }
        return q
    }

    /// 저장해 둔 설정 (시리로 기록하기 GiaSay.swift 도 씀)
    static func config() -> [String: Any]? {
        var q = baseQuery()
        q[kSecReturnData as String] = true
        q[kSecMatchLimit as String] = kSecMatchLimitOne
        var out: CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let data = out as? Data,
              let cfg = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else { return nil }
        return cfg
    }

    /// 위젯에서 이름을 눌러 바꾼 아기 (앱이 마지막으로 정해 준 뒤에 바꿨을 때만)
    private static func picked() -> String {
        guard let cfg = config(), cfg["picked"] as? Bool == true else { return "" }
        return cfg["baby"] as? String ?? ""
    }

    private static func save(_ dict: [String: Any]) -> Bool {
        guard let data = try? JSONSerialization.data(withJSONObject: dict) else { return false }
        SecItemDelete(baseQuery() as CFDictionary)
        var q = baseQuery()
        q[kSecValueData as String] = data
        q[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock   // 잠겨 있어도 위젯이 새로 고칠 수 있게
        return SecItemAdd(q as CFDictionary, nil) == errSecSuccess
    }

    /// 저장해 둔 위젯 설정에서 하나만 바꿔 씀
    static func keep(_ name: String, _ value: Any) {
        guard var cfg = config() else { return }
        cfg[name] = value
        _ = save(cfg)
    }

    private static func reload() {
        if #available(iOS 14.0, *) { WidgetCenter.shared.reloadAllTimelines() }
    }

    @objc func status(_ call: CAPPluginCall) {
        guard #available(iOS 17.0, *) else {
            call.resolve(["placed": 0, "canPin": false, "platform": "ios", "supported": false])
            return
        }
        WidgetCenter.shared.getCurrentConfigurations { result in
            var n = 0
            if case .success(let list) = result { n = list.filter { GiaKinds.all.contains($0.kind) }.count }
            // live = 잠금화면 큰 카드: 1 켜짐 · 0 끔 · -1 휴대폰 설정에서 막힘 (iOS 17.2 부터 저절로 뜸)
            let placed = n
            Task { @MainActor in
                var res: [String: Any] = ["placed": placed, "canPin": false, "platform": "ios", "supported": true, "siri": true, "now": true, "baby": GiaWidgetPlugin.picked()]   // now = 잠금화면 현황판이 들어 있는 앱
                if #available(iOS 17.2, *) { res["live"] = !GiaLiveHost.allowed ? -1 : GiaLiveHost.off ? 0 : 1; res["liveFeed"] = GiaLiveHost.feedOnly; res["liveTime"] = UserDefaults.standard.bool(forKey: GiaLiveHost.timeKey) }
                call.resolve(res)
            }
        }
    }

    @objc func configure(_ call: CAPPluginCall) {
        guard let token = call.getString("token"), !token.isEmpty else { call.reject("token"); return }
        let time = UserDefaults.standard.bool(forKey: "gia.live.time")
        let dict: [String: Any] = [
            "islandTime": time,
            "url": call.getString("url") ?? "",
            "key": call.getString("key") ?? "",
            "token": token,
            "baby": call.getString("baby") ?? "",
            "quick": call.getBool("quick") ?? false,
            "name": call.getString("name") ?? "",
            "boy": call.getBool("boy") ?? false
        ]
        if GiaWidgetPlugin.save(dict) {
            GiaWidgetPlugin.reload()
            if #available(iOS 17.0, *) { Task { await GiaLiveHost.ready() } }   // 카드 열쇠를 서버에 알리고, 카드를 띄우거나 맞춤
            call.resolve()
        } else {
            call.reject("keychain")
        }
    }

    @objc func clear(_ call: CAPPluginCall) {
        SecItemDelete(GiaWidgetPlugin.baseQuery() as CFDictionary)
        GiaWidgetPlugin.reload()
        if #available(iOS 17.0, *) { Task { await GiaLiveHost.clear() } }
        call.resolve()
    }

    /// 잠금화면 큰 카드 켜고 끄기
    @objc func live(_ call: CAPPluginCall) {
        guard #available(iOS 17.2, *) else { call.resolve(["on": false, "allowed": false]); return }
        let on = call.getBool("on")
        let feed = call.getBool("feed")
        let time = call.getBool("time")
        Task { @MainActor in
            if let t = time { await GiaLiveHost.set(time: t) }
            if on != nil || time == nil { await GiaLiveHost.set(on: on ?? true, feed: feed) }
            call.resolve(["on": !GiaLiveHost.off, "feed": GiaLiveHost.feedOnly, "time": UserDefaults.standard.bool(forKey: GiaLiveHost.timeKey), "allowed": GiaLiveHost.allowed])
        }
    }

    @objc func pin(_ call: CAPPluginCall) {
        call.resolve(["ok": false])
    }

    @objc func refresh(_ call: CAPPluginCall) {
        GiaWidgetPlugin.reload()
        if #available(iOS 17.0, *) { Task { await GiaLiveHost.sync(front: false) } }   // 앱에서 타이머를 눌렀을 때 카드도 바로
        call.resolve()
    }
}
