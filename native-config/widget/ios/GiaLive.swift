import ActivityKit
import AppIntents
import Foundation
import WidgetKit

// 잠금화면 큰 카드(실시간 현황)에서 앱과 위젯이 함께 쓰는 것. 이 파일은 두 곳에 모두 들어감.
//
// - 카드를 띄우고 바꾸는 일은 서버가 애플 푸시로 함(notify 함수의 'live'): 엄마·아빠 폰에 같이 뜨고 같이 바뀜
// - 카드의 단추(GiaLiveIntent)는 앱 쪽(GiaLiveHost.swift)에서 돌아감: 카드를 먼저 바꾸고 서버에 저장

@available(iOS 17.0, *)
public struct GiaLiveAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        /// 서버 widget_view 가 준 것을 글자 그대로 (위젯의 GiaState 가 읽음)
        public var j: String
        /// 젖병 칸의 양
        public var ml: Int

        public init(j: String, ml: Int) {
            self.j = j
            self.ml = ml
        }
    }

    /// 아기 id
    public var baby: String

    public init(baby: String) {
        self.baby = baby
    }
}

/// 우리 위젯의 이름들: 홈 화면 하나, 잠금화면 넷(수유 · 분유/수면/기저귀 · 현황판 크게 · 현황판 한 줄)
enum GiaKinds {
    static let home = "GiaLogWidget"
    static let lockFeed = "GiaLockFeed"
    static let lockLog = "GiaLockLog"
    static let lockNow = "GiaLockNow"
    static let lockLine = "GiaLockLine"
    static let all = [home, lockFeed, lockLog, lockNow, lockLine]

    static func reload() {
        for k in all { WidgetCenter.shared.reloadTimelines(ofKind: k) }
    }
}

/// 누르면 어떻게 바뀌는지 미리 계산 (서버 답을 기다리지 않고 먼저 보여주기 위해). 위젯과 카드가 같이 씀
enum GiaMath {
    static func num(_ v: Any?) -> Double? {
        return (v as? NSNumber)?.doubleValue
    }

    /// kind = L · R · B · stop · cancel · sleep_start · sleep_end · diaper · bottle. now = 1970년부터 밀리초. 바뀔 것이 없으면 nil
    static func after(_ kind: String, _ src: [String: Any], now: Double) -> [String: Any]? {
        var j = src
        let timer = src["timer"] as? [String: Any]
        let start = num(timer?["start"])
        let side: String = start == nil ? "" : (timer?["side"] as? String ?? "")
        let sideAt = num(timer?["sideAt"])

        func sec(_ name: String) -> Double {
            guard start != nil else { return 0 }
            let base = num(timer?[name]) ?? 0
            guard side == name, let at = sideAt else { return base }
            return base + max(0, (now - at) / 1000)
        }
        // 다음 수유까지의 간격은 그대로 두고 수유 시각만 옮김
        func fed(_ at: Double) -> [String: Any] {
            var f: [String: Any] = ["at": at]
            let old = src["feed"] as? [String: Any]
            if let a = num(old?["at"]), let n = num(old?["next"]) { f["next"] = at + (n - a) }
            return f
        }

        switch kind {
        case "L", "R", "B":
            var t: [String: Any] = timer ?? [:]
            if start == nil { t["start"] = now }
            for name in ["L", "R", "B"] { t[name] = sec(name).rounded() }
            if start != nil && side == kind {
                t["side"] = NSNull()
                t["sideAt"] = NSNull()
            } else {
                t["side"] = kind
                t["sideAt"] = now
            }
            j["timer"] = t
        case "stop":
            guard let at = start else { return nil }
            j["feed"] = fed(at)
            j["timer"] = NSNull()
        case "cancel":
            j["timer"] = NSNull()
        case "bottle":
            j["feed"] = fed(now)
        case "sleep_start", "sleep_end":
            let sl: [String: Any] = ["on": kind == "sleep_start", "at": now]
            j["sleep"] = sl
        case "diaper":
            let di: [String: Any] = ["at": now]
            j["diaper"] = di
        default:
            return nil
        }
        return j
    }
}

/// 카드의 단추. LiveActivityIntent 라서 앱을 열지 않고 앱 쪽에서 돌아감
@available(iOS 17.0, *)
public struct GiaLiveIntent: LiveActivityIntent {
    public static let title: LocalizedStringResource = "수유 카드에서 기록하기"
    public static let isDiscoverable: Bool = false

    @Parameter(title: "종류")
    public var kind: String

    @Parameter(title: "카드")
    public var card: String

    public init() {}

    public init(kind: String, card: String) {
        self.kind = kind
        self.card = card
    }

    public func perform() async throws -> some IntentResult {
        await GiaLiveHost.run(kind: kind, card: card)
        return .result()
    }
}
