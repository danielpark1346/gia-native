import WidgetKit
import SwiftUI
import AppIntents
import ActivityKit
import Security

// 홈 화면 위젯 (iOS 17 이상).
//
// - 앱(GiaWidgetPlugin.swift)이 "누구의 어떤 아기를 보여줄지"를 함께 쓰는 키체인 묶음에 저장해 주면,
//   위젯은 그 기기용 열쇠로 서버 함수만 부름 (widget_state 보기 / widget_tap 누름 / widget_undo 되돌리기 / widget_feed 수유 타이머).
//   로그인 정보는 쓰지 않음.
// - 서버가 준 상태를 위젯 안에 저장해 두고, '몇 분 전' 글은 1분 간격으로 미리 만들어 둔 화면으로 바뀜(서버를 다시 부르지 않음).
// - 시각은 모두 1970년부터의 밀리초로 주고받음.

// MARK: - 앱이 저장해 준 설정 (키체인)

enum GiaStore {
    static func config() -> [String: Any]? {
        var q: [String: Any] = [kSecClass as String: kSecClassGenericPassword,
                                kSecAttrService as String: "gia.widget",
                                kSecAttrAccount as String: "config",
                                kSecReturnData as String: true,
                                kSecMatchLimit as String: kSecMatchLimitOne]
        if let p = Bundle.main.object(forInfoDictionaryKey: "AppIdentifierPrefix") as? String, !p.isEmpty, !p.hasPrefix("$") {
            q[kSecAttrAccessGroup as String] = p + "com.giafamily.gia.widgetshare"
        }
        var out: CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let data = out as? Data else { return nil }
        return (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
    }

    /// 위젯에서 아기를 바꿈: 앱이 저장해 둔 설정에서 아기만 바꿔 씀 (picked: 앱이 다음에 켜질 때 알아봄)
    static func pick(id: String, name: String, boy: Bool) -> Bool {
        guard var cfg = config() else { return false }
        cfg["baby"] = id
        cfg["name"] = name
        cfg["boy"] = boy
        cfg["picked"] = true
        guard let data = try? JSONSerialization.data(withJSONObject: cfg) else { return false }
        var q: [String: Any] = [kSecClass as String: kSecClassGenericPassword,
                                kSecAttrService as String: "gia.widget",
                                kSecAttrAccount as String: "config"]
        if let p = Bundle.main.object(forInfoDictionaryKey: "AppIdentifierPrefix") as? String, !p.isEmpty, !p.hasPrefix("$") {
            q[kSecAttrAccessGroup as String] = p + "com.giafamily.gia.widgetshare"
        }
        return SecItemUpdate(q as CFDictionary, [kSecValueData as String: data] as CFDictionary) == errSecSuccess
    }
}

// MARK: - 서버가 준 상태

struct GiaBaby {
    var id: String
    var name: String
    var boy: Bool
}

struct GiaState {
    var name = ""
    var babyId = ""
    var canFeed = false
    var canSleep = false
    var canDiaper = false
    var feedAt: Date?
    var feedNext: Date?
    var sleepAt: Date?
    var sleepOn = false
    var diaperAt: Date?
    var undoTap: String?
    // 수유 타이머 (도는 중이 아니면 timerOn = false)
    var timerOn = false
    var timerSide = ""            // 지금 도는 쪽: L · R · B, 잠깐 멈춤이면 빈 글
    var timerSideAt: Date?
    var timerStart: Date?
    var timerL: Double = 0        // 쪽마다 쌓인 초
    var timerR: Double = 0
    var timerB: Double = 0
    var timerBottle = "분유"
    var lastBottleMl = 0          // 지난번에 먹인 젖병 양 (없으면 0)
    var bottleName = "분유"
    var babies: [GiaBaby] = []    // 둘 이상일 때만 (하나면 빈 목록)

    init() {}

    init(json: [String: Any]) {
        func date(_ v: Any?) -> Date? {
            guard let n = v as? NSNumber, n.doubleValue > 0 else { return nil }
            return Date(timeIntervalSince1970: n.doubleValue / 1000)
        }
        if let b = json["baby"] as? [String: Any] {
            name = b["name"] as? String ?? ""
            babyId = b["id"] as? String ?? ""
        }
        if let l = json["babies"] as? [[String: Any]] {
            babies = l.map { GiaBaby(id: $0["id"] as? String ?? "", name: $0["name"] as? String ?? "", boy: ($0["gender"] as? String) == "M") }
        }
        if let c = json["can"] as? [String: Any] {
            canFeed = c["feed"] as? Bool ?? false
            canSleep = c["sleep"] as? Bool ?? false
            canDiaper = c["diaper"] as? Bool ?? false
        }
        if let f = json["feed"] as? [String: Any] {
            feedAt = date(f["at"])
            feedNext = date(f["next"])
        }
        if let s = json["sleep"] as? [String: Any] {
            sleepAt = date(s["at"])
            sleepOn = s["on"] as? Bool ?? false
        }
        if let d = json["diaper"] as? [String: Any] { diaperAt = date(d["at"]) }
        if let u = json["undo"] as? [String: Any] { undoTap = u["tap"] as? String }
        if let b = json["bottle"] as? [String: Any] {
            lastBottleMl = (b["ml"] as? NSNumber)?.intValue ?? 0
            bottleName = (b["kind"] as? String) == "pumped" ? "유축" : "분유"
        }
        if let t = json["timer"] as? [String: Any], let st = date(t["start"]) {
            timerOn = true
            timerStart = st
            timerSide = t["side"] as? String ?? ""
            timerSideAt = date(t["sideAt"])
            if timerSideAt == nil { timerSide = "" }
            timerL = (t["L"] as? NSNumber)?.doubleValue ?? 0
            timerR = (t["R"] as? NSNumber)?.doubleValue ?? 0
            timerB = (t["B"] as? NSNumber)?.doubleValue ?? 0
            timerBottle = (t["botKind"] as? String) == "pumped" ? "유축" : "분유"
        }
    }

    /// 그 시각까지 한쪽으로 먹인 초
    func timerSec(_ side: String, at now: Date) -> Double {
        let base = side == "L" ? timerL : side == "R" ? timerR : timerB
        guard timerSide == side, let at = timerSideAt else { return base }
        return base + max(0, now.timeIntervalSince(at))
    }
}

// MARK: - 위젯 안에 저장해 두는 것 + 서버 호출

enum GiaCache {
    static let undoSeconds: TimeInterval = 75     // 되돌리기 단추를 보여주는 시간 (서버는 10초~1분 뒤에 확정)
    static let pickSeconds: TimeInterval = 15     // '왼쪽·오른쪽·분유' 고르는 줄을 보여주는 시간
    private static var d: UserDefaults { UserDefaults.standard }

    static func json() -> [String: Any]? {
        guard let data = d.data(forKey: "state") else { return nil }
        return (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
    }

    /// 서버 답을 저장. 열쇠가 더는 안 통하면(나가기·가족에서 빠짐) 기록을 지우고 가림
    @discardableResult
    static func keep(_ r: [String: Any]?) -> Bool {
        guard let r = r else { return false }
        if r["ok"] as? Bool == true {
            if let data = try? JSONSerialization.data(withJSONObject: r) { d.set(data, forKey: "state") }
            d.set(Date().timeIntervalSince1970, forKey: "stateAt")
            d.set(false, forKey: "dead")
            return true
        }
        if r["why"] as? String == "token" {
            d.removeObject(forKey: "state")
            d.set(true, forKey: "dead")
        }
        return false
    }

    /// 잠금화면 큰 카드에 새 내용이 오면 홈 화면 위젯도 같은 것으로 바꿈.
    /// 카드는 서버가 거의 바로 바꿔 주지만 홈 화면 위젯은 애플이 늦게 깨울 때가 있어서, 카드가 받은 것을 나눠 씀
    static func fromCard(_ text: String) {
        guard d.string(forKey: "cardJ") != text else { return }
        d.set(text, forKey: "cardJ")
        guard let data = text.data(using: .utf8),
              var j = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
              let cur = json(),
              let baby = j["baby"] as? [String: Any], let had = cur["baby"] as? [String: Any],
              (baby["id"] as? String) == (had["id"] as? String) else { return }
        // 위젯이 이미 더 새 것을 받았으면 그대로 둠
        if let a = GiaMath.num(j["now"]), let b = GiaMath.num(cur["now"]), a < b { return }
        j["baby"] = had
        if let l = cur["babies"] { j["babies"] = l }
        j.removeValue(forKey: "who")
        guard let out = try? JSONSerialization.data(withJSONObject: j) else { return }
        d.set(out, forKey: "state")
        d.set(Date().timeIntervalSince1970, forKey: "stateAt")
        d.removeObject(forKey: "msg")
        GiaKinds.reload()
    }

    static func say(_ msg: String) {
        d.set(msg, forKey: "msg")
        d.set(Date().timeIntervalSince1970, forKey: "msgAt")
    }

    /// 앱이 다른 사람·다른 아기로 바꿨으면 예전 것을 지움
    static func matchConfig(_ cfg: [String: Any]?) {
        let sig = ((cfg?["token"] as? String) ?? "") + "|" + ((cfg?["baby"] as? String) ?? "")
        if d.string(forKey: "sig") != sig {
            for k in ["state", "back", "stateAt", "msg", "msgAt", "undoAt", "dead", "pickAt"] { d.removeObject(forKey: k) }
            d.set(sig, forKey: "sig")
        }
    }

    static func call(_ fn: String, _ extra: [String: Any] = [:]) async -> [String: Any]? {
        guard let cfg = GiaStore.config(),
              let base = cfg["url"] as? String, let key = cfg["key"] as? String,
              let token = cfg["token"] as? String, !token.isEmpty,
              let url = URL(string: base + "/rest/v1/rpc/" + fn) else { return nil }
        var body = extra
        body["p_token"] = token
        var baby = extra["p_baby"] as? String ?? cfg["baby"] as? String ?? ""
        if baby.isEmpty, let j = json() { baby = GiaState(json: j).babyId }
        if !baby.isEmpty { body["p_baby"] = baby }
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

    static func refresh() async {
        keep(await call("widget_state"))
    }

    // ───── 누르자마자 먼저 바꿔 그림: 서버 답을 기다리지 않음. 답이 오면 그 값으로 덮어쓰고, 안 되면 원래대로 돌림 ─────

    /// kind = L · R · B · stop · cancel · sleep_start · sleep_end · diaper · bottle (계산은 GiaLive.swift 의 GiaMath)
    static func early(_ kind: String) {
        guard let old = d.data(forKey: "state"), let j = json() else { return }
        let sec = Date().timeIntervalSince1970
        guard let next = GiaMath.after(kind, j, now: (sec * 1000).rounded()),
              let data = try? JSONSerialization.data(withJSONObject: next) else { return }
        d.set(old, forKey: "back")
        d.set(data, forKey: "state")
        d.set(sec, forKey: "stateAt")
        d.removeObject(forKey: "msg")
        d.removeObject(forKey: "undoAt")
        GiaKinds.reload()
    }

    /// 저장이 안 됐음: 누르기 전 모습으로
    static func rollback() {
        if !d.bool(forKey: "dead"), let old = d.data(forKey: "back") { d.set(old, forKey: "state") }
        d.removeObject(forKey: "back")
    }

    /// 젖병 양: 이 기기에서 맞춘 값 → 없으면 지난번에 먹인 양(10ml 단위) → 그것도 없으면 60
    static func bottleMl() -> Int {
        var ml = d.integer(forKey: "botMl")
        if ml <= 0 {
            let last = json().map { GiaState(json: $0).lastBottleMl } ?? 0
            ml = last > 0 ? Int((Double(last) / 10).rounded()) * 10 : 60
        }
        return min(300, max(10, ml))
    }

    /// 젖병 양을 10ml씩 바꿈 (맞춘 값은 기억해 둠)
    static func bottleStep(_ by: Int) {
        d.set(min(300, max(10, bottleMl() + by)), forKey: "botMl")
        d.set(Date().timeIntervalSince1970, forKey: "stepAt")
    }

    /// 젖병: 맞춰 둔 양으로 바로 기록
    static func bottle() async {
        let ml = bottleMl()
        d.set(ml, forKey: "botMl")
        d.removeObject(forKey: "pickAt")
        early("bottle")
        let body: [String: Any] = ["p_tap": UUID().uuidString.lowercased(), "p_ml": ml]
        var r = await call("widget_bottle", body)
        if r == nil { r = await call("widget_bottle", body) }   // 같은 번호로 한 번 더: 두 번 기록되지 않음
        d.removeObject(forKey: "undoAt")
        guard let res = r else { rollback(); say("연결이 안 돼요. 다시 눌러 주세요"); return }
        if keep(res) {
            if res["did"] as? Bool == true {
                say(GiaState(json: res).bottleName + " \(ml)ml 기록했어요")
                d.set(Date().timeIntervalSince1970, forKey: "undoAt")
            } else {
                say("이미 기록돼 있어요")
            }
        } else {
            rollback()
            let why = res["why"] as? String ?? ""
            say(why == "role" ? "기록 권한이 없어요" : why == "rate" ? "잠시 뒤에 다시 눌러 주세요" : "Gia 앱을 한 번 열어 주세요")
        }
    }

    /// 수유 타이머: act = L · R · B(그쪽 시작, 같은 쪽이면 잠깐 멈춤) · stop(끝내고 기록) · cancel(기록 없이 끔) · pick_x(고르는 줄 닫기)
    static func feed(_ act: String) async {
        d.removeObject(forKey: "pickAt")
        if act == "pick_x" { return }
        early(act)
        let body: [String: Any] = ["p_tap": UUID().uuidString.lowercased(), "p_act": act]
        var r = await call("widget_feed", body)
        if r == nil { r = await call("widget_feed", body) }   // 같은 번호로 한 번 더: 두 번 눌리지 않음
        d.removeObject(forKey: "undoAt")
        guard let res = r else { rollback(); say("연결이 안 돼요. 다시 눌러 주세요"); return }
        guard keep(res) else {
            rollback()
            say((res["why"] as? String) == "role" ? "기록 권한이 없어요" : "Gia 앱을 한 번 열어 주세요")
            return
        }
        let a = res["act"] as? [String: Any] ?? [:]
        let did = a["did"] as? Bool ?? false
        let why = a["why"] as? String ?? ""
        if act == "stop" {
            if did { say((a["saved"] as? Bool ?? false) ? "수유 기록했어요" : "너무 짧아서 기록하지 않았어요") }
            else { say(why == "long" ? "3시간이 넘었어요. 앱에서 확인해 주세요" : "타이머가 이미 꺼져 있어요") }
        } else if act == "cancel" {
            say("수유 타이머를 껐어요")
        } else {
            let side = GiaState(json: res).timerSide
            say(!did ? "다시 눌러 주세요" : side.isEmpty ? "잠깐 멈췄어요" : (side == "L" ? "왼쪽" : side == "R" ? "오른쪽" : "젖병") + " 수유 시작")
        }
    }

    /// 칸을 누름: kind = feed(고르는 줄 열기) · sleep · diaper
    static func tap(_ kind: String) async {
        guard let j = json() else { return }
        if kind == "feed" {   // 어느 쪽인지 고르게 함 (서버는 아직 안 부름)
            d.set(Date().timeIntervalSince1970, forKey: "pickAt")
            return
        }
        var k = kind
        if kind == "sleep" { k = GiaState(json: j).sleepOn ? "sleep_end" : "sleep_start" }
        early(k)
        let body: [String: Any] = ["p_tap": UUID().uuidString.lowercased(), "p_kind": k]
        var r = await call("widget_tap", body)
        if r == nil { r = await call("widget_tap", body) }   // 같은 번호로 한 번 더: 두 번 기록되지 않음
        d.removeObject(forKey: "undoAt")
        guard let res = r else { rollback(); say("연결이 안 돼요. 다시 눌러 주세요"); return }
        if keep(res) {
            if res["did"] as? Bool == true {
                let what = k == "feed" ? "수유" : k == "diaper" ? "기저귀" : k == "sleep_start" ? "잠든 시각" : "깬 시각"
                say(what + " 기록했어요")
                d.set(Date().timeIntervalSince1970, forKey: "undoAt")
            } else {
                say("이미 기록돼 있어요")
            }
        } else {
            rollback()
            let why = res["why"] as? String ?? ""
            say(why == "role" ? "기록 권한이 없어요" : why == "rate" ? "잠시 뒤에 다시 눌러 주세요" : "Gia 앱을 한 번 열어 주세요")
        }
    }

    /// 이름을 누름: 다음 아기로. 새 기록을 받은 다음에 바꿈(연결이 안 되면 그대로 둠)
    static func nextBaby() async {
        guard let j = json() else { return }
        let st = GiaState(json: j), l = st.babies
        guard l.count > 1 else { return }
        let at = l.firstIndex { $0.id == st.babyId } ?? 0
        let to = l[(at + 1) % l.count]
        guard let res = await call("widget_state", ["p_baby": to.id]), res["ok"] as? Bool == true else { say("연결이 안 돼요. 다시 눌러 주세요"); return }
        guard GiaStore.pick(id: to.id, name: to.name, boy: to.boy) else { say("Gia 앱을 한 번 열어 주세요"); return }
        matchConfig(GiaStore.config())   // 앞 아기의 안내·되돌리기는 지움
        d.removeObject(forKey: "botMl")
        keep(res)
    }

    /// 방금 누른 것을 되돌림
    static func undo() async {
        guard let j = json(), let tap = GiaState(json: j).undoTap else { return }
        guard let res = await call("widget_undo", ["p_tap": tap]) else { say("연결이 안 돼요. 다시 눌러 주세요"); return }
        keep(res)
        d.removeObject(forKey: "undoAt")
        say(res["undone"] as? Bool == true ? "되돌렸어요" : "이미 기록됐어요. 앱에서 지울 수 있어요")
    }

    /// 그 시각에 보여줄 화면 한 장
    static func entry(at date: Date) -> GiaEntry {
        guard let cfg = GiaStore.config(), let token = cfg["token"] as? String, !token.isEmpty else {
            return GiaEntry(date: date, mode: .setup)
        }
        if d.bool(forKey: "dead") { return GiaEntry(date: date, mode: .dead) }
        guard let j = json() else { return GiaEntry(date: date, mode: .loading) }
        var e = GiaEntry(date: date, mode: .ready)
        e.state = GiaState(json: j)
        e.quick = cfg["quick"] as? Bool ?? false
        e.boy = cfg["boy"] as? Bool ?? false
        if e.state.name.isEmpty { e.state.name = cfg["name"] as? String ?? "Gia" }
        let t = date.timeIntervalSince1970
        if t - d.double(forKey: "msgAt") < undoSeconds { e.msg = d.string(forKey: "msg") ?? "" }
        e.showUndo = e.state.undoTap != nil && t - d.double(forKey: "undoAt") < undoSeconds
        let pickAge = t - d.double(forKey: "pickAt")
        e.picking = !e.state.timerOn && pickAge >= 0 && pickAge < pickSeconds
        e.botMl = bottleMl()
        return e
    }

    static var stateAge: TimeInterval { Date().timeIntervalSince1970 - d.double(forKey: "stateAt") }
    /// −/＋를 방금 눌렀으면 서버를 다시 부르지 않음(누를 때마다 기다리지 않게)
    static var justStepped: Bool { Date().timeIntervalSince1970 - d.double(forKey: "stepAt") < 3 }
    static var pickEnds: Date? {
        let at = d.double(forKey: "pickAt")
        return at > 0 ? Date(timeIntervalSince1970: at + pickSeconds) : nil
    }
    static var undoEnds: Date? {
        let at = d.double(forKey: "undoAt")
        return at > 0 ? Date(timeIntervalSince1970: at + undoSeconds) : nil
    }
}

// MARK: - 화면 한 장

struct GiaEntry: TimelineEntry {
    enum Mode { case setup, dead, loading, ready }
    let date: Date
    var mode: Mode
    var state = GiaState()
    var quick = false
    var boy = false
    var msg = ""
    var showUndo = false
    var picking = false
    var botMl = 60
    var card = ""   // 잠금화면 큰 카드(실시간 현황)면 그 카드의 번호

    init(date: Date, mode: Mode) {
        self.date = date
        self.mode = mode
    }

    /// 위젯 고르는 화면에 보이는 예시
    static var sample: GiaEntry {
        var e = GiaEntry(date: Date(), mode: .ready)
        e.state.name = "우리 아기"
        e.state.feedAt = Date().addingTimeInterval(-134 * 60)
        e.state.feedNext = Date().addingTimeInterval(46 * 60)
        e.state.sleepAt = Date().addingTimeInterval(-65 * 60)
        e.state.diaperAt = Date().addingTimeInterval(-38 * 60)
        e.state.canFeed = true
        e.state.canSleep = true
        e.state.canDiaper = true
        e.quick = true
        return e
    }
}

struct GiaProvider: TimelineProvider {
    func placeholder(in context: Context) -> GiaEntry { .sample }

    func getSnapshot(in context: Context, completion: @escaping (GiaEntry) -> Void) {
        if context.isPreview { completion(.sample); return }
        GiaCache.matchConfig(GiaStore.config())
        completion(GiaCache.entry(at: Date()))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<GiaEntry>) -> Void) {
        Task {
            GiaCache.matchConfig(GiaStore.config())
            if GiaCache.stateAge > 5 && !(GiaCache.pickEnds.map { $0 > Date() } ?? false) && !GiaCache.justStepped { await GiaCache.refresh() }   // 방금 누른 직후면 이미 새 상태를 받았음. 고르는 중엔 기다리게 하지 않음
            let now = Date()
            var dates: [Date] = [now]
            let minute = (now.timeIntervalSince1970 / 60).rounded(.down) * 60
            // 15분 뒤에 새로 받으므로 그때까지만 1분마다, 늦어질 때를 위해 뒤는 드문드문. 장수가 적을수록 누른 뒤 빨리 바뀜
            for i in Array(1...15) + [20, 25, 30, 45, 60] {
                dates.append(Date(timeIntervalSince1970: minute + Double(i) * 60))
            }
            if let end = GiaCache.undoEnds, end > now { dates.append(end) }   // 되돌리기 단추가 사라지는 때
            if let end = GiaCache.pickEnds, end > now { dates.append(end) }   // 고르는 줄이 닫히는 때
            dates.sort()
            let entries = dates.map { GiaCache.entry(at: $0) }
            completion(Timeline(entries: entries, policy: .after(now.addingTimeInterval(15 * 60))))
        }
    }
}

// MARK: - 누름

struct GiaTapIntent: AppIntent {
    static let title: LocalizedStringResource = "기록하기"
    static let isDiscoverable: Bool = false

    @Parameter(title: "종류")
    var kind: String

    init() {}
    init(kind: String) { self.kind = kind }

    func perform() async throws -> some IntentResult {
        if kind == "next_baby" { await GiaCache.nextBaby() }
        else if kind == "ml_minus" { GiaCache.bottleStep(-10) }
        else if kind == "ml_plus" { GiaCache.bottleStep(10) }
        else if kind == "bottle" { await GiaCache.bottle() }
        else if ["L", "R", "B", "stop", "cancel", "pick_x"].contains(kind) { await GiaCache.feed(kind) }
        else { await GiaCache.tap(kind) }
        return .result()
    }
}

struct GiaUndoIntent: AppIntent {
    static let title: LocalizedStringResource = "되돌리기"
    static let isDiscoverable: Bool = false

    func perform() async throws -> some IntentResult {
        await GiaCache.undo()
        return .result()
    }
}

// MARK: - 그리기 (앱의 밝은·어두운 테마와 같은 색. 남자아이면 파란색)

struct GiaPalette {
    let dark: Bool
    let boy: Bool
    private func c(_ light: UInt32, _ darkHex: UInt32) -> Color {
        let v = dark ? darkHex : light
        return Color(red: Double((v >> 16) & 0xFF) / 255, green: Double((v >> 8) & 0xFF) / 255, blue: Double(v & 0xFF) / 255)
    }
    var card: Color { c(0xFAF7F2, 0x1C1C1E) }
    var tile: Color { c(0xECE5DC, 0x2A2A2D) }
    var ink: Color { c(0x2A2521, 0xF5F5F5) }
    var sub: Color { c(0x6F665D, 0xA8A8A8) }
    var pill: Color { c(0xE3DACF, 0x363636) }
    var accent: Color { boy ? c(0x1F78E8, 0x2E8BFF) : c(0xEE3F7C, 0xFF4F8B) }
}

enum GiaText {
    private static let hm: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "ko_KR")
        f.dateFormat = "a h:mm"
        return f
    }()
    /// 오후 9:20
    static func clock(_ d: Date) -> String { hm.string(from: d) }

    /// 걸린 시간: 46분 · 2시간 14분 · 3일
    static func dur(_ sec: TimeInterval) -> String {
        let m = max(1, Int((sec / 60).rounded()))
        if m < 60 { return "\(m)분" }
        if m < 48 * 60 { return "\(m / 60)시간" + (m % 60 > 0 && m < 600 ? " \(m % 60)분" : "") }
        return "\(m / (24 * 60))일"
    }
    /// 좁은 칸용: 38분 · 2시간 · 3일
    static func brief(_ sec: TimeInterval) -> String {
        let m = max(1, Int((sec / 60).rounded()))
        return m < 60 ? "\(m)분" : m < 48 * 60 ? "\(m / 60)시간" : "\(m / (24 * 60))일"
    }
    static func ago(_ sec: TimeInterval) -> String { sec < 60 ? "방금" : dur(sec) + " 전" }
}

/// 켜짐·꺼짐 두 모습을 미리 그려 둠 → 누르는 순간 휴대폰이 서버를 기다리지 않고 바로 바꿔 보여줌
struct GiaFlipStyle: ToggleStyle {
    let on: AnyView
    let off: AnyView

    func makeBody(configuration: Configuration) -> some View {
        ZStack {
            if configuration.isOn { on } else { off }
        }
        .contentShape(Rectangle())
    }
}

struct GiaWidgetView: View {
    @Environment(\.widgetFamily) private var family
    @Environment(\.colorScheme) private var scheme
    let e: GiaEntry

    private var pal: GiaPalette { GiaPalette(dark: scheme == .dark, boy: e.boy) }

    var body: some View {
        if !e.card.isEmpty {   // 잠금화면 큰 카드: 보통 크기 위젯과 같은 모양·같은 단추
            medium.padding(14).frame(height: 158).background(pal.card)
        } else {
            content.containerBackground(for: .widget) { pal.card }
        }
    }

    @ViewBuilder
    private var content: some View {
        switch e.mode {
        case .setup: note("Gia 앱을 열면\n위젯이 켜져요")
        case .dead: note("Gia 앱에서\n위젯을 다시 켜 주세요")
        case .loading: note("기록을 불러오는 중이에요")
        case .ready:
            if family == .systemSmall { small } else { medium }
        }
    }

    // 단추 하나. 카드의 단추는 앱 쪽에서 돌아가야 카드가 바로 바뀜(GiaLiveIntent)
    @ViewBuilder
    private func press<L: View>(_ kind: String, _ label: L) -> some View {
        if e.card.isEmpty {
            Button(intent: GiaTapIntent(kind: kind)) { label }.buttonStyle(.plain)
        } else {
            Button(intent: GiaLiveIntent(kind: kind, card: e.card)) { label }.buttonStyle(.plain)
        }
    }

    // 켜짐·꺼짐이 있는 단추
    @ViewBuilder
    private func flip(_ isOn: Bool, _ kind: String, name: String, on: AnyView, off: AnyView) -> some View {
        if e.card.isEmpty {
            Toggle(isOn: isOn, intent: GiaTapIntent(kind: kind)) { Text(name) }.toggleStyle(GiaFlipStyle(on: on, off: off))
        } else {
            Toggle(isOn: isOn, intent: GiaLiveIntent(kind: kind, card: e.card)) { Text(name) }.toggleStyle(GiaFlipStyle(on: on, off: off))
        }
    }

    private func note(_ text: String) -> some View {
        Text(text)
            .font(.system(size: 14))
            .multilineTextAlignment(.center)
            .foregroundStyle(pal.sub)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    // 머리줄 오른쪽: 방금 한 일 → 없으면 다음 수유까지 남은 시간
    private var subLine: (text: String, hot: Bool) {
        if !e.msg.isEmpty { return (e.msg, false) }
        if e.state.timerOn { return (e.quick && e.state.canFeed ? "끝을 누르면 기록돼요" : "수유 중이에요", false) }
        if e.picking { return ("어느 쪽으로 시작할까요?", true) }
        guard let next = e.state.feedNext, !e.state.sleepOn else { return ("", false) }
        let left = next.timeIntervalSince(e.date)
        if left >= 0 { return ("다음 수유까지 " + GiaText.dur(left), false) }
        if left > -12 * 3600 { return ("수유 시간이 " + GiaText.dur(-left) + " 지났어요", true) }
        return ("", false)
    }

    private var feedValue: String { e.state.feedAt.map { GiaText.ago(e.date.timeIntervalSince($0)) } ?? "기록 없음" }
    private var live: Bool { !e.card.isEmpty }
    private var diaperValue: String {
        if live { return e.state.diaperAt.map { GiaText.clock($0) } ?? "기록 없음" }
        return e.state.diaperAt.map { GiaText.ago(e.date.timeIntervalSince($0)) } ?? "기록 없음"
    }
    private var sleepValue: String {
        guard let at = e.state.sleepAt else { return "기록 없음" }
        if live { return GiaText.clock(at) + (e.state.sleepOn ? "부터" : " 깸") }
        return (e.state.sleepOn ? "자는 중 " : "깬 지 ") + GiaText.dur(e.date.timeIntervalSince(at))
    }

    private var header: some View {
        HStack(spacing: 6) {
            who
            Spacer(minLength: 4)
            Text(subLine.text)
                .font(.system(size: 12))
                .foregroundStyle(subLine.hot ? pal.accent : pal.sub)
                .lineLimit(1)
                .minimumScaleFactor(0.8)
            if e.state.timerOn && canTimer {
                Button(intent: GiaTapIntent(kind: "cancel")) {
                    Text("취소")
                        .font(.system(size: 12, weight: .bold))
                        .foregroundStyle(pal.ink)
                        .padding(.horizontal, 10)
                        .padding(.vertical, 4)
                        .background(Capsule().fill(pal.pill))
                }
                .buttonStyle(.plain)
            } else if e.showUndo && !e.picking {
                Button(intent: GiaUndoIntent()) {
                    Text("되돌리기")
                        .font(.system(size: 12, weight: .bold))
                        .foregroundStyle(pal.ink)
                        .padding(.horizontal, 10)
                        .padding(.vertical, 4)
                        .background(Capsule().fill(pal.pill))
                }
                .buttonStyle(.plain)
            }
        }
    }

    @ViewBuilder
    private func tile(_ label: String, _ value: String, _ hint: String, kind: String, can: Bool) -> some View {
        let box = VStack(alignment: .leading, spacing: 2) {
            Text(label)
                .font(.system(size: 12))
                .foregroundStyle(pal.sub)
                .lineLimit(1)
            Text(value)
                .font(.system(size: 16, weight: .bold))
                .foregroundStyle(pal.ink)
                .lineLimit(1)
                .minimumScaleFactor(0.6)
            if can {
                Text(hint)
                    .font(.system(size: 11))
                    .foregroundStyle(pal.accent)
                    .lineLimit(1)
                    .minimumScaleFactor(0.8)
            }
        }
        .padding(.horizontal, 10)
        .padding(.vertical, 6)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(pal.tile))

        if can {
            Button(intent: GiaTapIntent(kind: kind)) { box }.buttonStyle(.plain)
        } else {
            box
        }
    }

    private var canTimer: Bool { e.quick && e.state.canFeed }

    // 수유 타이머의 단추 하나 (고르는 줄 · 타이머 줄 공통)
    @ViewBuilder
    private func chip(_ text: String, kind: String, on: Bool = false, size: CGFloat = 13) -> some View {
        let box = Text(text)
            .font(.system(size: size, weight: .bold))
            .foregroundStyle(on ? pal.accent : pal.ink)
            .multilineTextAlignment(.center)
            .lineLimit(2)
            .minimumScaleFactor(0.7)
            .padding(.horizontal, 2)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(pal.tile))
        if canTimer {
            Button(intent: GiaTapIntent(kind: kind)) { box }.buttonStyle(.plain)
        } else {
            box
        }
    }

    // 쪽 이름 + 그쪽으로 먹인 시간
    private func sideText(_ name: String, _ side: String) -> String {
        let sec = e.state.timerSec(side, at: e.date)
        return sec >= 30 ? name + "\n" + GiaText.dur(sec) : name
    }

    private var timerLabel: String {
        switch e.state.timerSide {
        case "L": return "🤱 왼쪽 수유 중"
        case "R": return "🤱 오른쪽 수유 중"
        case "B": return "🍼 " + e.state.timerBottle + " 수유 중"
        default: return "⏸ 잠깐 멈춤"
        }
    }

    // 지금까지 먹인 시간: 도는 중이면 저절로 올라가는 시계, 멈췄으면 그 값 그대로
    @ViewBuilder
    private var timerClock: some View {
        let total = e.state.timerL + e.state.timerR + e.state.timerB
        if !e.state.timerSide.isEmpty, let at = e.state.timerSideAt {
            Text(at.addingTimeInterval(-total), style: .timer)
                .font(.system(size: 20, weight: .bold))
                .monospacedDigit()
                .foregroundStyle(pal.ink)
                .lineLimit(1)
                .minimumScaleFactor(0.6)
        } else {
            Text(String(format: "%d:%02d", Int(total) / 60, Int(total) % 60))
                .font(.system(size: 20, weight: .bold))
                .monospacedDigit()
                .foregroundStyle(pal.ink)
                .lineLimit(1)
        }
    }

    private var timerBox: some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(timerLabel)
                .font(.system(size: 12, weight: .bold))
                .foregroundStyle(e.state.timerSide.isEmpty ? pal.sub : pal.accent)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
            timerClock
        }
        .padding(.horizontal, 10)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(pal.tile))
    }

    // ───── 보통 크기: 앱의 수유 타이머를 줄인 모양. 윗줄 왼쪽·오른쪽, 아랫줄 젖병·수면·기저귀 ─────

    // 머리줄 오른쪽 글: 방금 한 일 → 수유 중 안내 → 마지막 수유와 다음 수유
    private var bigSub: (text: String, hot: Bool) {
        if !e.msg.isEmpty { return (e.msg, false) }
        if e.state.timerOn { return (canTimer ? "끝을 누르면 기록돼요" : "수유 중이에요", false) }
        guard let at = e.state.feedAt else { return ("수유 기록 없음", false) }
        if live { return ("수유 " + GiaText.clock(at) + (e.state.feedNext.map { " · 다음 " + GiaText.clock($0) } ?? ""), false) }
        var text = "수유 " + GiaText.ago(e.date.timeIntervalSince(at))
        guard let next = e.state.feedNext, !e.state.sleepOn else { return (text, false) }
        let left = next.timeIntervalSince(e.date)
        if left >= 0 { text += " · 다음까지 " + GiaText.dur(left); return (text, false) }
        if left > -12 * 3600 { text += " · " + GiaText.dur(-left) + " 지남"; return (text, true) }
        return (text, false)
    }

    private func pill(_ text: String, on: Bool = false) -> some View {
        Text(text)
            .font(.system(size: 12, weight: .bold))
            .foregroundStyle(on ? Color.white : pal.ink)
            .padding(.horizontal, 10)
            .padding(.vertical, 3)
            .background(Capsule().fill(on ? pal.accent : pal.pill))
    }

    // 아기 이름. 둘 이상이면 옆에 작은 화살표가 붙고, 누르면 다음 아기
    @ViewBuilder
    private var who: some View {
        let name = Text(e.state.name)
            .font(.system(size: 15, weight: .bold))
            .foregroundStyle(pal.ink)
            .lineLimit(1)
        if e.state.babies.count > 1 {
            Button(intent: GiaTapIntent(kind: "next_baby")) {
                HStack(spacing: 3) {
                    name
                    Image(systemName: "chevron.down")
                        .font(.system(size: 9, weight: .bold))
                        .foregroundStyle(pal.sub)
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(e.state.name + ", 다른 아기 보기")
        } else {
            name
        }
    }

    private var bigHeader: some View {
        HStack(spacing: 6) {
            who
            Spacer(minLength: 4)
            Text(bigSub.text)
                .font(.system(size: 12))
                .foregroundStyle(bigSub.hot ? pal.accent : pal.sub)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
            if e.state.timerOn && canTimer {
                press("cancel", pill("취소"))
                press("stop", pill("끝", on: true))
            } else if e.showUndo {
                Button(intent: GiaUndoIntent()) { pill("되돌리기") }.buttonStyle(.plain)
            } else if !live, e.state.canSleep, let url = URL(string: "gia-widget://voice") {
                // 말로 기록(엄마·아빠만): 위젯은 마이크를 쓸 수 없어서 앱을 열고 바로 듣기 시작 (GiaWidgetPlugin.launch)
                Link(destination: url) {
                    Image(systemName: "mic")
                        .font(.system(size: 13, weight: .semibold))
                        .foregroundStyle(pal.accent)
                        .frame(width: 26, height: 26)
                        .background(Circle().fill(pal.pill))
                }
                .accessibilityLabel("말로 기록")
            }
        }
    }

    // 수유 타이머의 한 칸: 이름(+안내) · 그쪽으로 먹인 시간. 지금 도는 쪽은 시계가 저절로 올라가고 테두리가 강조색
    // on = 보여줄 모습, 실제로 도는 중일 때만 시계가 올라감(누르는 순간에는 멈춘 숫자로 먼저 보이고 곧 올라감)
    private func sideBox(_ name: String, _ side: String, big: Bool, on: Bool) -> some View {
        let live = e.state.timerOn && e.state.timerSide == side
        let sec = e.state.timerOn ? e.state.timerSec(side, at: e.date) : 0
        let label = on ? name + " · 먹이는 중" : (e.state.timerOn || !canTimer || !big) ? name : name + " · 눌러서 시작"
        let font = Font.system(size: big ? 19 : 15, weight: .bold)
        return VStack(alignment: .leading, spacing: 1) {
            Text(label)
                .font(.system(size: 11))
                .foregroundStyle(on ? pal.accent : pal.sub)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
            if on, live, let at = e.state.timerSideAt {
                Text(at.addingTimeInterval(-(sec - max(0, e.date.timeIntervalSince(at)))), style: .timer)
                    .font(font)
                    .monospacedDigit()
                    .foregroundStyle(pal.ink)
                    .lineLimit(1)
                    .minimumScaleFactor(0.6)
            } else {
                Text(String(format: "%02d:%02d", Int(sec) / 60, Int(sec) % 60))
                    .font(font)
                    .monospacedDigit()
                    .foregroundStyle(pal.ink)
                    .lineLimit(1)
            }
        }
        .padding(.horizontal, 10)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(pal.tile))
        .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).strokeBorder(on ? pal.accent : Color.clear, lineWidth: 2))
    }

    @ViewBuilder
    private func sideTile(_ name: String, _ side: String, big: Bool) -> some View {
        let on = e.state.timerOn && e.state.timerSide == side
        if canTimer {
            flip(on, side, name: name, on: AnyView(sideBox(name, side, big: big, on: true)), off: AnyView(sideBox(name, side, big: big, on: false)))
        } else {
            sideBox(name, side, big: big, on: on)
        }
    }

    // 아랫줄 수면·기저귀 칸
    private func infoBox(_ label: String, _ value: String) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(label)
                .font(.system(size: 11))
                .foregroundStyle(pal.sub)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
            Text(value)
                .font(.system(size: 14, weight: .bold))
                .foregroundStyle(pal.ink)
                .lineLimit(1)
                .minimumScaleFactor(0.6)
        }
        .padding(.horizontal, 8)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(pal.tile))
    }

    @ViewBuilder
    private func infoTile(_ label: String, _ value: String, kind: String, can: Bool) -> some View {
        if can {
            press(kind, infoBox(label, value))
        } else {
            infoBox(label, value)
        }
    }

    // 수면 칸: 누르는 순간 '자는 중' / '방금 깼어요'로 바뀜
    @ViewBuilder
    private func sleepTile(can: Bool) -> some View {
        let on = e.state.sleepOn
        if can {
            flip(on, "sleep", name: "수면", on: AnyView(infoBox("😴 깨우기", on ? sleepValue : "자는 중")), off: AnyView(infoBox("😴 재우기", on ? "방금 깼어요" : sleepValue)))
        } else {
            infoBox("😴 수면", sleepValue)
        }
    }

    // 젖병 칸: −/＋로 양을 맞추고 가운데를 누르면 그 양으로 바로 기록
    @ViewBuilder
    private var bottleTile: some View {
        let mid = VStack(spacing: 1) {
            Text(canTimer ? "🍼 " + e.state.bottleName + " 기록" : "🍼 " + e.state.bottleName)
                .font(.system(size: 11))
                .foregroundStyle(canTimer ? pal.accent : pal.sub)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
            Text("\(e.botMl)ml")
                .font(.system(size: 15, weight: .bold))
                .monospacedDigit()
                .foregroundStyle(pal.ink)
                .lineLimit(1)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        HStack(spacing: 0) {
            if canTimer {
                press("ml_minus", stepMark("−"))
                press("bottle", mid)
                press("ml_plus", stepMark("+"))
            } else {
                mid
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(pal.tile))
    }

    private func stepMark(_ t: String) -> some View {
        Text(t)
            .font(.system(size: 20, weight: .bold))
            .foregroundStyle(pal.ink)
            .frame(width: 26)
            .frame(maxHeight: .infinity)
            .contentShape(Rectangle())
    }

    private var medium: some View {
        let canSleep = e.quick && e.state.canSleep, canDiaper = e.quick && e.state.canDiaper
        return VStack(spacing: 6) {
            bigHeader
            HStack(spacing: 6) {
                sideTile("왼쪽", "L", big: true)
                sideTile("오른쪽", "R", big: true)
            }
            .frame(maxHeight: .infinity)
            // 칸 너비를 비율로 정해 둠. (layoutPriority 를 주면 젖병 칸이 자리를 다 가져가 옆 두 칸의 글이 안 보임)
            GeometryReader { g in
                let w = max(0, g.size.width - 12)
                HStack(spacing: 6) {
                    bottleTile.frame(width: w * 0.38)
                    sleepTile(can: canSleep)
                        .frame(width: w * 0.31)
                    infoTile("🧷 기저귀", diaperValue, kind: "diaper", can: canDiaper)
                        .frame(width: w * 0.31)
                }
                .frame(width: g.size.width, height: g.size.height)
            }
            .frame(maxHeight: .infinity)
        }
    }

    // 작은 위젯: 수유 한 칸만
    private var small: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 6) {
                who
                Spacer(minLength: 0)
                if e.state.timerOn && canTimer {
                    Button(intent: GiaTapIntent(kind: "cancel")) {
                        Text("취소")
                            .font(.system(size: 11, weight: .bold))
                            .foregroundStyle(pal.ink)
                            .padding(.horizontal, 8)
                            .padding(.vertical, 3)
                            .background(Capsule().fill(pal.pill))
                    }
                    .buttonStyle(.plain)
                } else if e.showUndo && !e.picking {
                    Button(intent: GiaUndoIntent()) {
                        Text("되돌리기")
                            .font(.system(size: 11, weight: .bold))
                            .foregroundStyle(pal.ink)
                            .padding(.horizontal, 8)
                            .padding(.vertical, 3)
                            .background(Capsule().fill(pal.pill))
                    }
                    .buttonStyle(.plain)
                }
            }
            if e.state.timerOn {
                HStack(spacing: 6) {
                    timerBox
                    if canTimer { chip("끝", kind: "stop").frame(width: 44) }   // 너비를 못 박아 둠(시계 칸에 밀려 안 보이지 않게)
                }
            } else if e.picking && canTimer {
                HStack(spacing: 4) {
                    chip("왼쪽", kind: "L")
                    chip("오른쪽", kind: "R")
                    chip(e.state.bottleName + "\n\(e.botMl)ml", kind: "bottle")
                }
            } else {
                tile("🍼 수유", feedValue, "눌러서 시작", kind: "feed", can: e.quick && e.state.canFeed)
            }
            Text(subLine.text)
                .font(.system(size: 11))
                .foregroundStyle(subLine.hot ? pal.accent : pal.sub)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
        }
    }
}

struct GiaLogWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "GiaLogWidget", provider: GiaProvider()) { entry in
            GiaWidgetView(e: entry)
        }
        .configurationDisplayName("Gia 아기 기록")
        .description("수유·수면·기저귀를 홈 화면에서 보고 바로 기록해요")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

// MARK: - 잠금화면 시계 아래 칸 (네모 둘을 나란히 넣으면 한 줄이 꽉 참. 셋 가운데 둘을 골라 넣음. 현황판은 시계 위 한 줄로도 됨 → 모두 네 가지)
//   왼쪽 칸 GiaLockFeed: 수유 시간 + 왼쪽 · 오른쪽 · 끝
//   오른쪽 칸 GiaLockLog: 분유 · 수면 · 기저귀
// 이 칸은 휴대폰이 색을 빼고 배경에 맞춰 그림 → 색 대신 진하기로 구별. 남이 볼 수 있어 아기 이름은 안 씀

struct GiaLockView: View {
    let e: GiaEntry
    let feed: Bool

    private var can: Bool { e.mode == .ready && e.quick }

    var body: some View {
        Group {
            if e.mode != .ready {
                Text(feed ? "Gia 앱을 열면\n여기서 기록해요" : "분유 · 수면 · 기저귀")
                    .font(.system(size: 13, weight: .semibold))
                    .multilineTextAlignment(.center)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
            } else if feed {
                feedRow
            } else {
                logRow
            }
        }
        .containerBackground(for: .widget) { Color.clear }
    }

    // 단추 바탕. 켜져 있으면 진하게
    private func plate(_ on: Bool) -> some View {
        RoundedRectangle(cornerRadius: 11, style: .continuous).fill(Color.white.opacity(on ? 0.42 : 0.18))
    }

    private func small(_ kind: String, _ text: String, _ strong: Bool) -> some View {
        Button(intent: GiaTapIntent(kind: kind)) {
            Text(text)
                .font(.system(size: 12, weight: .bold))
                .lineLimit(1)
                .fixedSize()
                .padding(.horizontal, 8)
                .frame(height: 20)
                .background(Capsule().fill(Color.white.opacity(strong ? 0.42 : 0.18)))
        }
        .buttonStyle(.plain)
    }

    // ───── 왼쪽 칸: 홈 화면 위젯의 윗줄과 같음 (안내 · 취소 · 끝 / 왼쪽 · 오른쪽) ─────

    private var feedRow: some View {
        VStack(spacing: 4) {
            HStack(spacing: 4) {
                Text(head).font(.system(size: 12, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.6)
                Spacer(minLength: 0)
                if e.state.timerOn && can && e.state.canFeed {
                    small("cancel", "취소", false)
                    small("stop", "끝", true)
                }
            }
            .frame(height: 20)
            HStack(spacing: 4) {
                side("왼쪽", "L")
                side("오른쪽", "R")
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    private var head: String {
        if e.state.timerOn { return e.state.timerSide.isEmpty ? "⏸ 멈춤" : "🍼 수유 중" }
        guard let at = e.state.feedAt else { return "🍼 수유" }
        let ago = "🍼 " + GiaText.brief(e.date.timeIntervalSince(at)) + " 전"
        guard let next = e.state.feedNext else { return ago }
        let left = next.timeIntervalSince(e.date)
        return left > 0 ? ago + " · 다음 " + GiaText.brief(left) + " 뒤" : ago
    }

    @ViewBuilder
    private func side(_ name: String, _ kind: String) -> some View {
        let on = e.state.timerOn && e.state.timerSide == kind
        if can && e.state.canFeed {
            Toggle(isOn: on, intent: GiaTapIntent(kind: kind)) { Text(name) }
                .toggleStyle(GiaFlipStyle(on: AnyView(sideBox(name, kind, true)), off: AnyView(sideBox(name, kind, false))))
        } else {
            sideBox(name, kind, on)
        }
    }

    // 쪽 이름 + 그쪽으로 먹인 시간. 도는 쪽은 저절로 올라감
    private func sideBox(_ name: String, _ kind: String, _ on: Bool) -> some View {
        let live = e.state.timerOn && e.state.timerSide == kind
        let sec = e.state.timerOn ? e.state.timerSec(kind, at: e.date) : 0
        return VStack(alignment: .leading, spacing: 0) {
            Text(on ? name + " 먹이는 중" : name).font(.system(size: 11, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.6)
            if on, live, let at = e.state.timerSideAt {
                Text(at.addingTimeInterval(-(sec - max(0, e.date.timeIntervalSince(at)))), style: .timer)
                    .font(.system(size: 18, weight: .bold))
                    .monospacedDigit()
                    .lineLimit(1)
                    .minimumScaleFactor(0.6)
            } else {
                Text(String(format: "%02d:%02d", Int(sec) / 60, Int(sec) % 60))
                    .font(.system(size: 18, weight: .bold))
                    .monospacedDigit()
                    .lineLimit(1)
                    .minimumScaleFactor(0.6)
            }
        }
        .padding(.horizontal, 7)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .background(plate(on))
    }

    // ───── 오른쪽 칸: 홈 화면 위젯의 아랫줄과 같음 (− 분유 ＋ / 수면 · 기저귀) ─────

    private var logRow: some View {
        VStack(spacing: 4) {
            HStack(spacing: 0) {
                if can && e.state.canFeed {
                    step("ml_minus", "−")
                    Button(intent: GiaTapIntent(kind: "bottle")) { bottle }.buttonStyle(.plain)
                    step("ml_plus", "+")
                } else {
                    bottle
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(plate(false))
            HStack(spacing: 4) {
                if can && e.state.canSleep {
                    Toggle(isOn: e.state.sleepOn, intent: GiaTapIntent(kind: "sleep")) { Text("수면") }
                        .toggleStyle(GiaFlipStyle(on: AnyView(cell("😴 깨우기", slept, true)), off: AnyView(cell("😴 재우기", slept, false))))
                } else {
                    cell("😴 수면", slept, e.state.sleepOn)
                }
                if can && e.state.canDiaper {
                    Button(intent: GiaTapIntent(kind: "diaper")) { cell("🧷 기저귀", diaper, false) }.buttonStyle(.plain)
                } else {
                    cell("🧷 기저귀", diaper, false)
                }
            }
            .frame(maxHeight: .infinity)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    private var bottle: some View {
        HStack(spacing: 4) {
            Text("🍼 " + e.state.bottleName).font(.system(size: 12, weight: .semibold))
            Text("\(e.botMl)ml").font(.system(size: 15, weight: .bold)).monospacedDigit()
        }
        .lineLimit(1)
        .minimumScaleFactor(0.6)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .contentShape(Rectangle())
    }

    private func step(_ kind: String, _ mark: String) -> some View {
        Button(intent: GiaTapIntent(kind: kind)) {
            Text(mark)
                .font(.system(size: 19, weight: .bold))
                .frame(width: 32)
                .frame(maxHeight: .infinity)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }

    private var slept: String {
        guard let at = e.state.sleepAt else { return "기록 없음" }
        let t = GiaText.brief(e.date.timeIntervalSince(at))
        return e.state.sleepOn ? "자는 중 " + t : "깬 지 " + t
    }
    private var diaper: String { e.state.diaperAt.map { GiaText.brief(e.date.timeIntervalSince($0)) + " 전" } ?? "기록 없음" }

    private func cell(_ name: String, _ value: String, _ on: Bool) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(name).font(.system(size: 11, weight: .bold)).lineLimit(1).minimumScaleFactor(0.6)
            Text(value).font(.system(size: 11, weight: .medium)).lineLimit(1).minimumScaleFactor(0.6).opacity(0.85)
        }
        .padding(.horizontal, 7)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .background(plate(on))
    }
}

struct GiaLockFeedWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: GiaKinds.lockFeed, provider: GiaProvider()) { entry in
            GiaLockView(e: entry, feed: true)
        }
        .configurationDisplayName("수유 (왼쪽 칸)")
        .description("왼쪽·오른쪽을 눌러 수유를 시작하고 끝내요. 옆 칸에 '분유·수면·기저귀'도 넣으면 한 줄이 꽉 차요")
        .supportedFamilies([.accessoryRectangular])
    }
}

struct GiaLockLogWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: GiaKinds.lockLog, provider: GiaProvider()) { entry in
            GiaLockView(e: entry, feed: false)
        }
        .configurationDisplayName("분유·수면·기저귀 (오른쪽 칸)")
        .description("눌러서 바로 기록해요")
        .supportedFamilies([.accessoryRectangular])
    }
}

// 현황판(GiaLockNow): 보기만 하는 칸. 마지막 수유 · 다음 수유 · 수면을 한눈에. 수유 중이면 시계가 저절로 올라감.
// 시계 아래 네모 칸과, 시계 위 한 줄(날짜 옆)에 넣을 수 있음 → 아래 칸 둘과 함께 셋을 한 화면에 다 둘 수 있음
struct GiaLockNowView: View {
    @Environment(\.widgetFamily) private var family
    let e: GiaEntry

    var body: some View {
        Group {
            if family == .accessoryInline { line } else { board }
        }
        .containerBackground(for: .widget) { Color.clear }
    }

    private var fed: String {
        guard e.mode == .ready else { return "Gia 앱을 열어 주세요" }
        if e.state.timerOn { return "🍼 수유 중" }
        guard let at = e.state.feedAt else { return "🍼 기록 없음" }
        return "🍼 " + GiaText.ago(e.date.timeIntervalSince(at))
    }

    private var next: String {
        guard let at = e.state.feedNext else { return "" }
        let left = at.timeIntervalSince(e.date)
        if left >= 0 { return "다음 수유까지 " + GiaText.dur(left) }
        if left > -12 * 3600 { return "수유 시간 " + GiaText.dur(-left) + " 지남" }
        return ""
    }

    private var slept: String {
        guard let at = e.state.sleepAt else { return "기록 없음" }
        let t = GiaText.dur(e.date.timeIntervalSince(at))
        return e.state.sleepOn ? "자는 중 " + t : "깬 지 " + t
    }

    private var side: String {
        switch e.state.timerSide {
        case "L": return "🍼 왼쪽"
        case "R": return "🍼 오른쪽"
        case "B": return "🍼 " + e.state.timerBottle
        default: return "⏸ 잠깐 멈춤"
        }
    }

    // 지금까지 먹인 시간: 도는 중이면 저절로 올라가는 시계, 멈췄으면 그 값 그대로
    private var clock: Text {
        let total = e.state.timerL + e.state.timerR + e.state.timerB
        if !e.state.timerSide.isEmpty, let at = e.state.timerSideAt {
            return Text(at.addingTimeInterval(-total), style: .timer)
        }
        return Text(String(format: "%d:%02d", Int(total) / 60, Int(total) % 60))
    }

    // 시계 위 한 줄
    @ViewBuilder
    private var line: some View {
        if e.mode == .ready && e.state.timerOn {
            Text(side + " ") + clock
        } else {
            Text(fed)
        }
    }

    // 시계 아래 네모 칸
    @ViewBuilder
    private var board: some View {
        if e.mode == .ready && e.state.timerOn {
            VStack(alignment: .leading, spacing: 0) {
                Text(e.state.timerSide.isEmpty ? side : side + " 수유 중")
                    .font(.system(size: 14, weight: .semibold))
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
                clock
                    .font(.system(size: 28, weight: .bold))
                    .monospacedDigit()
                    .lineLimit(1)
                    .minimumScaleFactor(0.6)
                if let at = e.state.timerStart {
                    Text(GiaText.clock(at) + "에 시작").font(.caption).lineLimit(1).minimumScaleFactor(0.7)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        } else {
            VStack(alignment: .leading, spacing: 1) {
                Text(fed).font(.headline).lineLimit(1).minimumScaleFactor(0.7)
                if e.mode == .ready {
                    if !next.isEmpty { Text(next).font(.caption).lineLimit(1).minimumScaleFactor(0.7) }
                    Text("😴 " + slept).font(.caption).lineLimit(1).minimumScaleFactor(0.7)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        }
    }
}

struct GiaLockNowWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: GiaKinds.lockNow, provider: GiaProvider()) { entry in
            GiaLockNowView(e: entry)
        }
        .configurationDisplayName("현황판 (크게)")
        .description("마지막 수유, 다음 수유, 수면을 한눈에 봐요. 시계 아래 칸에 넣어요")
        .supportedFamilies([.accessoryRectangular])
    }
}

struct GiaLockLineWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: GiaKinds.lockLine, provider: GiaProvider()) { entry in
            GiaLockNowView(e: entry)
        }
        .configurationDisplayName("현황판 (한 줄)")
        .description("시계 위 날짜 옆에 마지막 수유를 보여 줘요. 수유 중이면 시간이 올라가요")
        .supportedFamilies([.accessoryInline])
    }
}

// MARK: - 잠금화면 큰 카드 (실시간 현황)

extension GiaEntry {
    /// 카드 내용(서버가 보낸 글자)을 위젯과 같은 모양의 자료로
    static func live(_ s: GiaLiveAttributes.ContentState, card: String) -> GiaEntry {
        GiaCache.fromCard(s.j)
        var e = GiaEntry(date: Date(), mode: .ready)
        if let data = s.j.data(using: .utf8), let j = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] {
            e.state = GiaState(json: j)
            e.boy = ((j["baby"] as? [String: Any])?["gender"] as? String) == "M"
            // 잠금화면은 남이 볼 수 있어 아기 이름 대신: 하나면 '수유 기록', 둘 이상이면 첫째·둘째
            let who = j["who"] as? String ?? ""
            e.state.name = who.isEmpty ? (e.state.timerOn ? "🍼 수유 중" : "🍼 수유 기록") : "🍼 " + who
        }
        e.quick = true
        e.botMl = s.ml
        e.card = card
        return e
    }

    /// 지금까지 먹인 시간: 도는 중이면 저절로 올라가는 시계
    var clockText: Text {
        let total = state.timerL + state.timerR + state.timerB
        if !state.timerSide.isEmpty, let at = state.timerSideAt {
            return Text(at.addingTimeInterval(-total), style: .timer)
        }
        return Text(String(format: "%d:%02d", Int(total) / 60, Int(total) % 60))
    }

    var sideName: String {
        guard state.timerOn else { return "🍼 " + (state.feedAt.map { GiaText.clock($0) } ?? "기록 없음") }
        switch state.timerSide {
        case "L": return "🍼 왼쪽"
        case "R": return "🍼 오른쪽"
        case "B": return "🍼 " + state.timerBottle
        default: return "⏸ 멈춤"
        }
    }
}

struct GiaLiveWidget: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: GiaLiveAttributes.self) { context in
            GiaWidgetView(e: GiaEntry.live(context.state, card: context.activityID))
        } dynamicIsland: { context in
            let e = GiaEntry.live(context.state, card: context.activityID)
            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Text(e.sideName).font(.system(size: 15, weight: .bold)).lineLimit(1)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    if e.state.timerOn {
                        e.clockText
                            .font(.system(size: 20, weight: .bold))
                            .monospacedDigit()
                            .multilineTextAlignment(.trailing)
                            .frame(maxWidth: 90, alignment: .trailing)
                    }
                }
                DynamicIslandExpandedRegion(.bottom) {
                    HStack(spacing: 8) {
                        islandButton(e.state.timerOn && e.state.timerSide == "L" ? "멈춤" : "왼쪽", "L", e.card)
                        islandButton(e.state.timerOn && e.state.timerSide == "R" ? "멈춤" : "오른쪽", "R", e.card)
                        if e.state.timerOn { islandButton("끝", "stop", e.card) }
                    }
                }
            } compactLeading: {
                Text("🍼")
            } compactTrailing: {
                if e.state.timerOn {
                    e.clockText.monospacedDigit().multilineTextAlignment(.trailing).frame(maxWidth: 50)
                } else if let next = e.state.feedNext, next > Date() {   // 다음 수유까지 남은 시간
                    Text(timerInterval: Date()...next, countsDown: true).monospacedDigit().multilineTextAlignment(.trailing).frame(maxWidth: 58)
                }
            } minimal: {
                Text("🍼")
            }
        }
    }

    private func islandButton(_ text: String, _ kind: String, _ card: String) -> some View {
        Button(intent: GiaLiveIntent(kind: kind, card: card)) {
            Text(text)
                .font(.system(size: 14, weight: .bold))
                .frame(maxWidth: .infinity)
                .frame(height: 34)
                .background(Capsule().fill(Color.white.opacity(0.2)))
        }
        .buttonStyle(.plain)
    }
}

/// 카드의 단추는 앱 쪽에서 돌아감(GiaLiveHost.swift). 혹시 위젯 쪽에서 불리면 서버에만 남김 → 카드는 서버 푸시로 바뀜
enum GiaLiveHost {
    static func run(kind: String, card: String) async {
        if kind == "ml_minus" || kind == "ml_plus" { return }
        if kind == "bottle" { await GiaCache.bottle() }
        else if ["L", "R", "B", "stop", "cancel"].contains(kind) { await GiaCache.feed(kind) }
        else { await GiaCache.tap(kind) }
    }
}

@main
struct GiaWidgets: WidgetBundle {
    var body: some Widget {
        GiaLogWidget()
        GiaLockFeedWidget()
        GiaLockLogWidget()
        GiaLockNowWidget()
        GiaLockLineWidget()
        GiaLiveWidget()
    }
}
