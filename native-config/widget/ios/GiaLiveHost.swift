import ActivityKit
import Foundation
import UIKit
import WidgetKit

/// 잠금화면 큰 카드(실시간 현황)의 앱 쪽 일. 앱에만 들어감.
///   watch() 앱이 켜질 때(뒤에서 켜질 때도): 애플이 주는 카드 열쇠를 서버에 알려 줌
///   run()   카드의 단추를 눌렀을 때: 카드를 먼저 바꾸고 서버에 저장. 안 되면 되돌림
@available(iOS 17.0, *)
@MainActor
enum GiaLiveHost {
    typealias Card = Activity<GiaLiveAttributes>
    typealias State = GiaLiveAttributes.ContentState

    private static var watching = false
    private static var followed = Set<String>()
    private static let startKey = "gia.live.start"
    private static let offKey = "gia.live.off"

    static var off: Bool { UserDefaults.standard.bool(forKey: offKey) }

    /// 휴대폰 설정에서 실시간 현황을 허용했는지
    static var allowed: Bool { ActivityAuthorizationInfo().areActivitiesEnabled }

    private static func hex(_ data: Data) -> String {
        return data.map { String(format: "%02x", $0) }.joined()
    }

    static func watch() {
        guard !watching else { return }
        watching = true
        if #available(iOS 17.2, *) {
            Task {
                for await token in Card.pushToStartTokenUpdates {
                    UserDefaults.standard.set(hex(token), forKey: startKey)
                    await flush()
                }
            }
        }
        Task {
            for await card in Card.activityUpdates { follow(card) }
        }
        for card in Card.activities { follow(card) }
        if Card.activities.isEmpty { Task { _ = await call("live_token", ["p_kind": "none"]) } }   // 앱이 꺼진 사이에 손으로 치웠으면 서버도 알게
    }

    /// 서버가 조용히 깨움(다른 폰이나 앱에서 기록이 바뀜): 홈 화면 위젯을 새로 그림
    static func woke() {
        WidgetCenter.shared.reloadTimelines(ofKind: "GiaLogWidget")
    }

    /// 떠 있는 카드 하나: 그 카드를 바꾸는 열쇠를 서버에 알리고, 치우면 그것도 알림
    private static func follow(_ card: Card) {
        guard followed.insert(card.id).inserted else { return }
        let baby = card.attributes.baby
        // 같은 아기의 옛 카드는 치움
        for old in Card.activities where old.id != card.id && old.attributes.baby == baby {
            Task { await old.end(nil, dismissalPolicy: .immediate) }
        }
        Task {
            for await state in card.activityStateUpdates {
                guard state == .dismissed || state == .ended else { continue }
                if let t = card.pushToken { await send("gone", hex(t), baby) }
                break
            }
        }
        Task {
            for await token in card.pushTokenUpdates {
                if off { await card.end(nil, dismissalPolicy: .immediate) } else { await send("update", hex(token), baby) }
            }
        }
    }

    /// 새 카드를 띄우는 열쇠를 서버에 보냄 (위젯 설정이 생긴 뒤에도 한 번 더 부름)
    static func flush() async {
        guard !off, let token = UserDefaults.standard.string(forKey: startKey), !token.isEmpty else { return }
        await send("start", token, "")
    }

    static func set(on: Bool) async {
        UserDefaults.standard.set(!on, forKey: offKey)
        if on {
            await flush()
        } else {
            _ = await call("live_token", ["p_kind": "off"])
            for card in Card.activities { await card.end(nil, dismissalPolicy: .immediate) }
        }
    }

    /// 나가기·탈퇴: 떠 있는 카드를 치움 (열쇠는 서버가 위젯 열쇠와 함께 버림)
    static func clear() {
        for card in Card.activities {
            Task { await card.end(nil, dismissalPolicy: .immediate) }
        }
    }

    private static func send(_ kind: String, _ token: String, _ baby: String) async {
        var body: [String: Any] = ["p_kind": kind, "p_apns": token]
        if !baby.isEmpty { body["p_baby"] = baby }
        let os: Int = ProcessInfo.processInfo.operatingSystemVersion.majorVersion
        body["p_os"] = os
        _ = await call("live_token", body)
    }

    private static func call(_ fn: String, _ extra: [String: Any]) async -> [String: Any]? {
        guard let cfg = GiaWidgetPlugin.config(),
              let base = cfg["url"] as? String, let key = cfg["key"] as? String,
              let token = cfg["token"] as? String, !token.isEmpty,
              let url = URL(string: base + "/rest/v1/rpc/" + fn) else { return nil }
        var body = extra
        body["p_token"] = token
        var req = URLRequest(url: url, timeoutInterval: 8)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue(key, forHTTPHeaderField: "apikey")
        req.setValue("Bearer " + key, forHTTPHeaderField: "Authorization")
        req.httpBody = try? JSONSerialization.data(withJSONObject: body)
        do {
            let (data, resp) = try await URLSession.shared.data(for: req)
            guard let http = resp as? HTTPURLResponse, (200..<300).contains(http.statusCode) else { return nil }
            return (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
        } catch {
            return nil
        }
    }

    /// 카드에 넣을 글자. 잠금화면은 남이 볼 수 있어 아기 이름은 빼고, 둘 이상이면 첫째·둘째(who)로만
    private static func text(_ json: [String: Any], who: String) -> String? {
        var j = json
        for k in ["babies", "undo", "act", "did", "v", "now"] { j.removeValue(forKey: k) }
        if var b = j["baby"] as? [String: Any] {
            b.removeValue(forKey: "name")
            j["baby"] = b
        }
        j["who"] = who
        guard let data = try? JSONSerialization.data(withJSONObject: j) else { return nil }
        return String(data: data, encoding: .utf8)
    }

    private static func show(_ card: Card, _ state: State) async {
        await card.update(ActivityContent(state: state, staleDate: nil))
    }

    static func run(kind: String, card id: String) async {
        guard let card = Card.activities.first(where: { $0.id == id }) ?? Card.activities.first else { return }
        let old: State = card.content.state
        if kind == "ml_minus" || kind == "ml_plus" {   // 양만 맞춤: 서버는 안 부름
            let ml = min(300, max(10, old.ml + (kind == "ml_plus" ? 10 : -10)))
            await show(card, State(j: old.j, ml: ml))
            return
        }
        guard let data = old.j.data(using: .utf8),
              let j = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else { return }
        let who: String = j["who"] as? String ?? ""
        var act = kind
        if kind == "sleep" {
            let on = (j["sleep"] as? [String: Any])?["on"] as? Bool ?? false
            act = on ? "sleep_end" : "sleep_start"
        }
        let now: Double = (Date().timeIntervalSince1970 * 1000).rounded()
        if let next = GiaMath.after(act, j, now: now), let t = text(next, who: who) {
            await show(card, State(j: t, ml: old.ml))
        }
        var body: [String: Any] = ["p_tap": UUID().uuidString.lowercased(), "p_baby": card.attributes.baby]
        var fn = "widget_tap"
        switch act {
        case "bottle":
            fn = "widget_bottle"
            body["p_ml"] = old.ml
        case "L", "R", "B", "stop", "cancel":
            fn = "widget_feed"
            body["p_act"] = act
        default:
            body["p_kind"] = act
        }
        var r = await call(fn, body)
        if r == nil { r = await call(fn, body) }   // 같은 번호로 한 번 더: 두 번 기록되지 않음
        if let res = r, res["ok"] as? Bool == true, let t = text(res, who: who) {
            await show(card, State(j: t, ml: old.ml))
        } else {
            await show(card, old)   // 저장이 안 됐음 → 누르기 전 모습으로
        }
        WidgetCenter.shared.reloadTimelines(ofKind: "GiaLogWidget")
    }
}
