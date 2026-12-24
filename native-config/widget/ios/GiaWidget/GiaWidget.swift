import WidgetKit
import SwiftUI
import AppIntents
import Security

// 홈 화면 위젯 (iOS 17 이상).
//
// - 앱(GiaWidgetPlugin.swift)이 "누구의 어떤 아기를 보여줄지"를 함께 쓰는 키체인 묶음에 저장해 주면,
//   위젯은 그 기기용 열쇠로 서버 함수 세 개만 부름 (widget_state 보기 / widget_tap 누름 / widget_undo 되돌리기).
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
}

// MARK: - 서버가 준 상태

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
    }
}

// MARK: - 위젯 안에 저장해 두는 것 + 서버 호출

enum GiaCache {
    static let undoSeconds: TimeInterval = 75     // 되돌리기 단추를 보여주는 시간 (서버는 10초~1분 뒤에 확정)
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

    static func say(_ msg: String) {
        d.set(msg, forKey: "msg")
        d.set(Date().timeIntervalSince1970, forKey: "msgAt")
    }

    /// 앱이 다른 사람·다른 아기로 바꿨으면 예전 것을 지움
    static func matchConfig(_ cfg: [String: Any]?) {
        let sig = ((cfg?["token"] as? String) ?? "") + "|" + ((cfg?["baby"] as? String) ?? "")
        if d.string(forKey: "sig") != sig {
            for k in ["state", "stateAt", "msg", "msgAt", "undoAt", "dead"] { d.removeObject(forKey: k) }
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
        var baby = cfg["baby"] as? String ?? ""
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

    /// 칸을 누름: kind = feed · sleep · diaper
    static func tap(_ kind: String) async {
        guard let j = json() else { return }
        var k = kind
        if kind == "sleep" { k = GiaState(json: j).sleepOn ? "sleep_end" : "sleep_start" }
        let body: [String: Any] = ["p_tap": UUID().uuidString.lowercased(), "p_kind": k]
        var r = await call("widget_tap", body)
        if r == nil { r = await call("widget_tap", body) }   // 같은 번호로 한 번 더: 두 번 기록되지 않음
        d.removeObject(forKey: "undoAt")
        guard let res = r else { say("연결이 안 돼요. 다시 눌러 주세요"); return }
        if keep(res) {
            if res["did"] as? Bool == true {
                let what = k == "feed" ? "수유" : k == "diaper" ? "기저귀" : k == "sleep_start" ? "잠든 시각" : "깬 시각"
                say(what + " 기록했어요")
                d.set(Date().timeIntervalSince1970, forKey: "undoAt")
            } else {
                say("이미 기록돼 있어요")
            }
        } else {
            let why = res["why"] as? String ?? ""
            say(why == "role" ? "기록 권한이 없어요" : why == "rate" ? "잠시 뒤에 다시 눌러 주세요" : "Gia 앱을 한 번 열어 주세요")
        }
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
        return e
    }

    static var stateAge: TimeInterval { Date().timeIntervalSince1970 - d.double(forKey: "stateAt") }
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
            if GiaCache.stateAge > 5 { await GiaCache.refresh() }   // 방금 누른 직후면 이미 새 상태를 받았음
            let now = Date()
            var dates: [Date] = [now]
            let minute = (now.timeIntervalSince1970 / 60).rounded(.down) * 60
            for i in 1...30 {   // 앞으로 30분, 1분마다 한 장씩 ('몇 분 전' 글이 바뀜)
                dates.append(Date(timeIntervalSince1970: minute + Double(i) * 60))
            }
            if let end = GiaCache.undoEnds, end > now { dates.append(end) }   // 되돌리기 단추가 사라지는 때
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
        await GiaCache.tap(kind)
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
    /// 걸린 시간: 46분 · 2시간 14분 · 3일
    static func dur(_ sec: TimeInterval) -> String {
        let m = max(1, Int((sec / 60).rounded()))
        if m < 60 { return "\(m)분" }
        if m < 48 * 60 { return "\(m / 60)시간" + (m % 60 > 0 ? " \(m % 60)분" : "") }
        return "\(m / (24 * 60))일"
    }
    static func ago(_ sec: TimeInterval) -> String { sec < 60 ? "방금" : dur(sec) + " 전" }
}

struct GiaWidgetView: View {
    @Environment(\.widgetFamily) private var family
    @Environment(\.colorScheme) private var scheme
    let e: GiaEntry

    private var pal: GiaPalette { GiaPalette(dark: scheme == .dark, boy: e.boy) }

    var body: some View {
        switch family {
        case .accessoryRectangular: lockBox.containerBackground(for: .widget) { Color.clear }
        case .accessoryInline: Text(lockLine)
        default: content.containerBackground(for: .widget) { pal.card }
        }
    }

    // 잠금화면: 보기만. 남이 볼 수 있어 아기 이름은 안 씀
    private var lockLine: String {
        guard e.mode == .ready else { return "Gia 앱을 열어 주세요" }
        return "🍼 " + feedValue
    }

    private var lockBox: some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(lockLine).font(.headline).lineLimit(1).minimumScaleFactor(0.7)
            if e.mode == .ready {
                if !subLine.text.isEmpty { Text(subLine.text).font(.caption).lineLimit(1).minimumScaleFactor(0.7) }
                Text("😴 " + sleepValue).font(.caption).lineLimit(1).minimumScaleFactor(0.7)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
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
        guard let next = e.state.feedNext, !e.state.sleepOn else { return ("", false) }
        let left = next.timeIntervalSince(e.date)
        if left >= 0 { return ("다음 수유까지 " + GiaText.dur(left), false) }
        if left > -12 * 3600 { return ("수유 시간이 " + GiaText.dur(-left) + " 지났어요", true) }
        return ("", false)
    }

    private var feedValue: String { e.state.feedAt.map { GiaText.ago(e.date.timeIntervalSince($0)) } ?? "기록 없음" }
    private var diaperValue: String { e.state.diaperAt.map { GiaText.ago(e.date.timeIntervalSince($0)) } ?? "기록 없음" }
    private var sleepValue: String {
        guard let at = e.state.sleepAt else { return "기록 없음" }
        return (e.state.sleepOn ? "자는 중 " : "깬 지 ") + GiaText.dur(e.date.timeIntervalSince(at))
    }

    private var header: some View {
        HStack(spacing: 6) {
            Text(e.state.name)
                .font(.system(size: 15, weight: .bold))
                .foregroundStyle(pal.ink)
                .lineLimit(1)
            Spacer(minLength: 4)
            Text(subLine.text)
                .font(.system(size: 12))
                .foregroundStyle(subLine.hot ? pal.accent : pal.sub)
                .lineLimit(1)
                .minimumScaleFactor(0.8)
            if e.showUndo {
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

    private var medium: some View {
        VStack(spacing: 8) {
            header
            HStack(spacing: 6) {
                tile("🍼 수유", feedValue, "눌러서 기록", kind: "feed", can: e.quick && e.state.canFeed)
                tile("😴 수면", sleepValue, e.state.sleepOn ? "눌러서 깨우기" : "눌러서 재우기", kind: "sleep", can: e.quick && e.state.canSleep)
                tile("🧷 기저귀", diaperValue, "눌러서 기록", kind: "diaper", can: e.quick && e.state.canDiaper)
            }
        }
    }

    // 작은 위젯: 수유 한 칸만
    private var small: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 6) {
                Text(e.state.name)
                    .font(.system(size: 15, weight: .bold))
                    .foregroundStyle(pal.ink)
                    .lineLimit(1)
                Spacer(minLength: 0)
                if e.showUndo {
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
            tile("🍼 수유", feedValue, "눌러서 기록", kind: "feed", can: e.quick && e.state.canFeed)
            Text(subLine.text)
                .font(.system(size: 11))
                .foregroundStyle(subLine.hot ? pal.accent : pal.sub)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
        }
    }
}

@main
struct GiaLogWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "GiaLogWidget", provider: GiaProvider()) { entry in
            GiaWidgetView(e: entry)
        }
        .configurationDisplayName("Gia 아기 기록")
        .description("수유·수면·기저귀를 홈 화면에서 보고 바로 기록해요")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular, .accessoryInline])
    }
}
