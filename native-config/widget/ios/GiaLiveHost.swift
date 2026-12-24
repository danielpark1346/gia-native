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
    private static var sent: [String: String] = [:]     // 카드마다 서버에 알려 준 열쇠
    private static var mine = Set<String>()             // 앱이 스스로 치운 카드 (손으로 치운 것과 구별)
    private static var syncing = false
    private static var again = false
    private static var parent = false                   // 카드는 엄마·아빠에게만
    private static let startKey = "gia.live.start"
    private static let offKey = "gia.live.off"
    private static let feedKey = "gia.live.feed"        // 수유 중에만 띄우기
    static let timeKey = "gia.live.time"                // 화면 위쪽에 다음 수유까지 남은 시간도 보이기
    private static let bornKey = "gia.live.born"        // 카드 번호 → 띄운 시각
    private static let shutKey = "gia.live.shut"        // 손으로 치운 시각

    static var off: Bool { UserDefaults.standard.bool(forKey: offKey) }

    /// 카드를 언제 띄울지: 항상(false) · 수유 중에만(true)
    static var feedOnly: Bool { UserDefaults.standard.bool(forKey: feedKey) }

    /// 카드에 담긴 기록에서 수유 타이머가 켜져 있는지 (잠깐 멈춤도 켜진 것)
    private static func feeding(_ s: State) -> Bool {
        guard let data = s.j.data(using: .utf8),
              let j = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
              let t = j["timer"] as? [String: Any] else { return false }
        return (GiaMath.num(t["start"]) ?? 0) > 0
    }

    /// 휴대폰 설정에서 실시간 현황을 허용했는지
    static var allowed: Bool { ActivityAuthorizationInfo().areActivitiesEnabled }

    /// 지금 떠 있는 카드 (끝났거나 치운 것은 뺌)
    private static var alive: [Card] {
        return Card.activities.filter { $0.activityState == .active || $0.activityState == .stale }
    }

    private static func hex(_ data: Data) -> String {
        return data.map { String(format: "%02x", $0) }.joined()
    }

    /// 카드 지켜보기를 먼저 걸고 나서 '새 카드 열쇠'를 받기 시작함.
    /// (순서가 반대면 서버가 띄운 카드의 열쇠를 놓칠 수 있음 → 카드가 멈춘 채 안 바뀌던 까닭)
    static func watch() {
        guard !watching else { return }
        watching = true
        for card in alive { follow(card) }
        Task {
            for await card in Card.activityUpdates { follow(card) }
        }
        if #available(iOS 17.2, *) {
            Task {
                for await token in Card.pushToStartTokenUpdates {
                    UserDefaults.standard.set(hex(token), forKey: startKey)
                    await flush()
                    for card in alive { follow(card) }
                }
            }
        }
        _ = NotificationCenter.default.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { _ in
            Task { @MainActor in await GiaLiveHost.sync(front: true) }
        }
        if alive.isEmpty { Task { _ = await call("live_token", ["p_kind": "none"]) } }   // 앱이 꺼진 사이에 손으로 치웠으면 서버도 알게
    }

    /// 서버가 조용히 깨움(다른 폰이나 앱에서 기록이 바뀜): 홈 화면 위젯과 떠 있는 카드를 새로 그림
    static func woke() async {
        GiaKinds.reload()
        await sync(front: false)
    }

    /// 떠 있는 카드를 서버의 지금 기록에 맞춤. 앱이 앞에 있으면(front) 카드가 없을 때 새로 띄우고, 오래됐거나 서버가 못 바꾸는 카드는 새것으로 바꿈
    static func sync(front: Bool) async {
        guard !off, allowed else { return }
        if syncing { again = true; return }   // 맞추는 중에 또 바뀜 → 끝나고 한 번 더
        repeat {
            again = false
            await syncOnce(front: front)
        } while again
    }

    private static func syncOnce(front: Bool) async {
        let cards = alive
        if cards.isEmpty && !front { return }
        guard let cfg = GiaWidgetPlugin.config(), cfg["quick"] as? Bool == true else { return }
        syncing = true
        defer { syncing = false }
        for card in cards { await tell(card) }
        if cards.isEmpty {
            let closed = UserDefaults.standard.double(forKey: shutKey)
            if Date().timeIntervalSince1970 - closed < 3 * 3600 { return }   // 손으로 치웠으면 세 시간 동안은 다시 띄우지 않음 (수유를 시작하면 서버가 띄움)
            if let baby = cfg["baby"] as? String, !baby.isEmpty { await place(baby) }
            return
        }
        for card in cards {
            let baby = card.attributes.baby
            guard let s = await fetch(baby, card.content.state) else { continue }
            if feedOnly && !feeding(s) {   // 수유 중에만 띄우기인데 수유가 끝나 있음 → 치움
                await takeDown(card)
                continue
            }
            if front && (card.pushToken == nil || age(card) > 5 * 3600) {
                if await place(baby, s) { await takeDown(card) } else { await show(card, s) }
            } else {
                await show(card, s)
            }
        }
    }

    private static func age(_ card: Card) -> Double {
        let born = UserDefaults.standard.dictionary(forKey: bornKey)?[card.id] as? Double
        return born.map { Date().timeIntervalSince1970 - $0 } ?? 0
    }

    private static func fetch(_ baby: String, _ old: State?) async -> State? {
        guard let j = await call("widget_state", ["p_baby": baby]), j["ok"] as? Bool == true,
              let t = text(j, who: whoOf(j, baby)) else { return nil }
        parent = (j["can"] as? [String: Any])?["sleep"] as? Bool == true   // 수면·기저귀까지 기록할 수 있는 사람 = 엄마·아빠
        var ml = old?.ml ?? 0
        if ml <= 0 {
            let last = GiaMath.num((j["bottle"] as? [String: Any])?["ml"]) ?? 60
            ml = min(300, max(10, Int((last / 10).rounded()) * 10))
        }
        return State(j: t, ml: ml)
    }

    /// 아기가 둘 이상이면 첫째·둘째… (이름은 잠금화면에 쓰지 않음)
    private static func whoOf(_ j: [String: Any], _ baby: String) -> String {
        guard let l = j["babies"] as? [[String: Any]], l.count > 1,
              let i = l.firstIndex(where: { ($0["id"] as? String) == baby }) else { return "" }
        let names = ["첫째", "둘째", "셋째", "넷째", "다섯째", "여섯째", "일곱째", "여덟째"]
        return i < names.count ? names[i] : ""
    }

    /// 이 폰에서 직접 카드를 띄움 (앱이 앞에 있을 때만 됨). 직접 띄운 카드는 서버가 바꾸는 열쇠를 확실히 받음
    @discardableResult
    private static func place(_ baby: String, _ ready: State? = nil) async -> Bool {
        var state = ready
        if state == nil { state = await fetch(baby, nil) }
        guard let s = state, parent, !feedOnly || feeding(s) else { return false }
        do {
            let card = try Card.request(attributes: GiaLiveAttributes(baby: baby), content: ActivityContent(state: s, staleDate: nil), pushType: .token)
            follow(card)
            return true
        } catch {
            return false
        }
    }

    private static func takeDown(_ card: Card) async {
        mine.insert(card.id)
        await card.end(nil, dismissalPolicy: .immediate)
    }

    /// 같은 아기의 카드가 둘이면 가장 나중에 띄운 것만 남김
    private static func tidy(_ born: [String: Double]) {
        for card in alive {
            guard let at = born[card.id] else { continue }
            let newer = alive.contains { $0.id != card.id && $0.attributes.baby == card.attributes.baby && (born[$0.id] ?? 0) > at }
            if newer { Task { await takeDown(card) } }
        }
    }

    /// 카드의 열쇠가 있으면 서버에 알림 (이미 알린 것은 다시 안 보냄)
    private static func tell(_ card: Card) async {
        guard let data = card.pushToken else { return }
        let t = hex(data)
        guard sent[card.id] != t else { return }
        if await send("update", t, card.attributes.baby) { sent[card.id] = t }
    }

    /// 떠 있는 카드 하나: 그 카드를 바꾸는 열쇠를 서버에 알리고, 치우면 그것도 알림
    private static func follow(_ card: Card) {
        guard followed.insert(card.id).inserted else { return }
        let baby = card.attributes.baby
        var born = UserDefaults.standard.dictionary(forKey: bornKey) as? [String: Double] ?? [:]
        let now = Date().timeIntervalSince1970
        born = born.filter { now - $0.value < 86400 }
        if born[card.id] == nil { born[card.id] = now }
        UserDefaults.standard.set(born, forKey: bornKey)
        if off {
            Task { await takeDown(card) }
            return
        }
        tidy(born)
        Task {
            for await state in card.activityStateUpdates {
                guard state == .dismissed || state == .ended else { continue }
                if state == .dismissed && !mine.contains(card.id) { UserDefaults.standard.set(Date().timeIntervalSince1970, forKey: shutKey) }
                if let t = sent[card.id] ?? card.pushToken.map({ hex($0) }) { _ = await send("gone", t, baby) }
                break
            }
        }
        Task {
            for await token in card.pushTokenUpdates {
                let t = hex(token)
                if sent[card.id] != t, await send("update", t, baby) { sent[card.id] = t }
            }
        }
        // 위의 알림을 놓쳤을 때를 위해 잠깐 동안 직접 확인
        Task {
            for wait in [0.3, 0.7, 1.5, 3, 5, 8] as [Double] {
                try? await Task.sleep(nanoseconds: UInt64(wait * 1_000_000_000))
                await tell(card)
                if sent[card.id] != nil { break }
            }
        }
    }

    /// 새 카드를 띄우는 열쇠를 서버에 보냄 (위젯 설정이 생긴 뒤에도 한 번 더 부름)
    static func flush() async {
        guard !off, let token = UserDefaults.standard.string(forKey: startKey), !token.isEmpty else { return }
        _ = await send("start", token, "")
    }

    /// 앱이 위젯 설정을 새로 정했거나(가입·아기 바꿈) 기록을 바꿈
    static func ready() async {
        await tellMode()   // 위젯 열쇠가 새로 생겼을 수 있어 언제 띄울지도 다시 알림
        await flush()
        await sync(front: UIApplication.shared.applicationState == .active)
    }

    /// 언제 띄울지를 서버에도 알림: 서버가 카드를 띄우고 치우는 때를 맞춤
    private static func tellMode() async {
        guard !off else { return }
        _ = await call("live_token", ["p_kind": feedOnly ? "feed" : "all"])
    }

    /// 화면 위쪽(다이내믹 아일랜드)에 남은 시간을 보일지. 떠 있는 카드를 한 번 다시 그려 바로 바뀌게 함
    static func set(time: Bool) async {
        UserDefaults.standard.set(time, forKey: timeKey)
        GiaWidgetPlugin.keep("islandTime", time)
        for card in alive { await show(card, card.content.state) }
    }

    static func set(on: Bool, feed: Bool?) async {
        UserDefaults.standard.set(!on, forKey: offKey)
        if let f = feed { UserDefaults.standard.set(f, forKey: feedKey) }
        if on { await tellMode() }
        if on {
            UserDefaults.standard.removeObject(forKey: shutKey)
            await flush()
            await sync(front: true)   // 켜자마자 바로 떠서 볼 수 있게
        } else {
            _ = await call("live_token", ["p_kind": "off"])
            for card in Card.activities { await takeDown(card) }
        }
    }

    /// 나가기·탈퇴: 떠 있는 카드를 치움 (열쇠는 서버가 위젯 열쇠와 함께 버림)
    static func clear() {
        for card in Card.activities {
            Task { await takeDown(card) }
        }
    }

    private static func send(_ kind: String, _ token: String, _ baby: String) async -> Bool {
        var body: [String: Any] = ["p_kind": kind, "p_apns": token]
        if !baby.isEmpty { body["p_baby"] = baby }
        let os: Int = ProcessInfo.processInfo.operatingSystemVersion.majorVersion
        body["p_os"] = os
        let r = await call("live_token", body)
        return r?["ok"] as? Bool == true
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
        for k in ["babies", "undo", "act", "did", "v"] { j.removeValue(forKey: k) }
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
            let shown = State(j: t, ml: old.ml)
            await show(card, shown)
            if feedOnly && !feeding(shown) {   // 수유 중에만 띄우기: 끝났다는 모습을 잠깐 보여 주고 치움
                try? await Task.sleep(nanoseconds: 1_500_000_000)
                await takeDown(card)
            }
        } else {
            await show(card, old)   // 저장이 안 됐음 → 누르기 전 모습으로
        }
        GiaKinds.reload()
    }
}
