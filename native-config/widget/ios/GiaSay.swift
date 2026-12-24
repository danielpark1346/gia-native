import AppIntents
import Foundation
import WidgetKit

// 시리로 말해서 기록 (iOS 17 이상). "시리야, 지아 기록" → "무엇을 기록할까요?" → "분유 80 먹었어" → 기록
//
// - 듣고 글로 바꾸는 것은 아이폰(시리)이 함. Gia 는 글만 받아 서버 widget-voice 로 보내 앱과 같은 규칙으로 기록함
// - 앱을 열지 않음. 로그인 정보 대신 위젯과 같은 기기용 열쇠만 씀(엄마·아빠만 됨)
// - 빠진 것이 있으면 되묻고("몇 ml 먹었나요?"), 평소와 많이 다르면 맞는지 물어봄
// - 단축어 앱에서도 'Gia 기록하기' 동작으로 보임(말이나 글을 넣어 기록)

@available(iOS 17.0, *)
struct GiaSayIntent: AppIntent {
    static var title: LocalizedStringResource = "아기 기록하기"
    static var description = IntentDescription("\"분유 80 먹었어\"처럼 말하면 Gia에 기록해요.")
    static var openAppWhenRun: Bool = false

    @Parameter(title: "기록할 말", requestValueDialog: IntentDialog("무엇을 기록할까요?"))
    var text: String

    init() {}

    @MainActor
    func perform() async throws -> some IntentResult & ProvidesDialog {
        var say = text
        var prev = ""
        var sure = false
        for _ in 0..<4 {
            let id = UUID().uuidString.lowercased()
            guard let r = await GiaSay.send(id: id, text: say, prev: prev, sure: sure) else {
                return .result(dialog: IntentDialog(stringLiteral: GiaSay.ready ? "연결이 안 돼서 기록하지 못했어요. 잠시 뒤에 다시 말해 주세요." : "Gia 앱을 한 번 열어 주세요. 그다음부터 시리로 기록할 수 있어요."))
            }
            if r["ok"] as? Bool != true {
                let why = r["why"] as? String ?? ""
                let msg = why == "role" ? "엄마, 아빠만 기록할 수 있어요." : why == "rate" ? "잠시 뒤에 다시 해 주세요." : why == "error" ? "잠깐 문제가 생겼어요. 다시 말해 주세요." : "Gia 앱을 한 번 열어 주세요. 그다음부터 시리로 기록할 수 있어요."
                return .result(dialog: IntentDialog(stringLiteral: msg))
            }
            let label = GiaSay.plain(r["label"] as? String ?? "")
            if r["did"] as? Bool == true {
                await GiaSay.done(id: id, baby: r["baby"] as? String ?? "")
                WidgetCenter.shared.reloadAllTimelines()
                let who = r["who"] as? String ?? ""
                return .result(dialog: IntentDialog(stringLiteral: (who.isEmpty ? "" : who + ", ") + label + " 기록했어요."))
            }
            let heard = r["text"] as? String ?? say
            if let c = r["confirm"] as? String, !c.isEmpty {
                let a = try await $text.requestValue(IntentDialog(stringLiteral: "\(label). \(c). 맞으면 응이라고 말해 주세요."))
                guard GiaSay.yes(a) else { return .result(dialog: "기록하지 않았어요.") }
                say = heard
                prev = ""
                sure = true
                continue
            }
            let ask = r["ask"] as? String ?? ""
            if prev.isEmpty {   // 한 번만 되물음
                say = try await $text.requestValue(IntentDialog(stringLiteral: ask.isEmpty ? "잘 못 알아들었어요. 분유 80 먹었어처럼 말해 주세요." : ask))
                prev = ask.isEmpty ? "" : heard
                if ask.isEmpty {
                    let id2 = UUID().uuidString.lowercased()
                    if let r2 = await GiaSay.send(id: id2, text: say, prev: "", sure: false), r2["did"] as? Bool == true {
                        await GiaSay.done(id: id2, baby: r2["baby"] as? String ?? "")
                        WidgetCenter.shared.reloadAllTimelines()
                        return .result(dialog: IntentDialog(stringLiteral: GiaSay.plain(r2["label"] as? String ?? "") + " 기록했어요."))
                    }
                    break
                }
                continue
            }
            break
        }
        return .result(dialog: "못 알아들어서 기록하지 않았어요. Gia 앱에서 남겨 주세요.")
    }
}

@available(iOS 17.0, *)
struct GiaShortcuts: AppShortcutsProvider {
    // 앱 이름 자리에는 'Gia'와 Info.plist 의 다른 이름('지아')이 들어감. 글을 바꾸면 ko.lproj/AppShortcuts.strings 도 같이 바꿀 것
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: GiaSayIntent(),
            phrases: [
                "\(.applicationName) 기록",
                "\(.applicationName) 기록해 줘",
                "\(.applicationName) 기록하기",
                "\(.applicationName)에 기록",
                "\(.applicationName)에 기록해 줘"
            ],
            shortTitle: "아기 기록",
            systemImageName: "mic.fill"
        )
    }
}

@available(iOS 17.0, *)
enum GiaSay {
    /// 앱이 이 휴대폰에 열쇠를 준비해 뒀는지
    static var ready: Bool { !((GiaWidgetPlugin.config()?["token"] as? String) ?? "").isEmpty }

    static func send(id: String, text: String, prev: String, sure: Bool) async -> [String: Any]? {
        guard let cfg = GiaWidgetPlugin.config() else { return nil }
        let body: [String: Any] = ["token": cfg["token"] as? String ?? "", "baby": cfg["baby"] as? String ?? "", "id": id, "alts": [text], "prev": prev, "sure": sure]
        if let r = await post("/functions/v1/widget-voice", body, cfg) { return r }
        return await post("/functions/v1/widget-voice", body, cfg)   // 같은 번호로 한 번 더: 두 번 기록되지 않음
    }

    /// 바로 확정 (못 보내도 1분 안에 서버가 확정함)
    static func done(id: String, baby: String) async {
        guard let cfg = GiaWidgetPlugin.config() else { return }
        _ = await post("/rest/v1/rpc/widget_say_done", ["p_token": cfg["token"] as? String ?? "", "p_baby": baby.isEmpty ? (cfg["baby"] as? String ?? "") : baby, "p_id": id, "p_undo": false], cfg)
    }

    private static func post(_ path: String, _ body: [String: Any], _ cfg: [String: Any]) async -> [String: Any]? {
        guard let base = cfg["url"] as? String, let key = cfg["key"] as? String, let token = cfg["token"] as? String, !token.isEmpty,
              let url = URL(string: base + path), let data = try? JSONSerialization.data(withJSONObject: body) else { return nil }
        var req = URLRequest(url: url, timeoutInterval: 8)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue(key, forHTTPHeaderField: "apikey")
        req.setValue("Bearer " + key, forHTTPHeaderField: "Authorization")
        req.httpBody = data
        guard let (out, res) = try? await URLSession.shared.data(for: req), let h = res as? HTTPURLResponse, (200..<300).contains(h.statusCode) else { return nil }
        return (try? JSONSerialization.jsonObject(with: out)) as? [String: Any]
    }

    /// 시리가 읽기 좋게: 그림 글자를 빼고 ml 은 '밀리리터'로
    static func plain(_ s: String) -> String {
        let t = String(String.UnicodeScalarView(s.unicodeScalars.filter { !($0.properties.isEmojiPresentation || $0.value == 0xFE0F || $0.value >= 0x1F000) }))
        return t.replacingOccurrences(of: "ml", with: "밀리리터").replacingOccurrences(of: "℃", with: "도").replacingOccurrences(of: "  ", with: " ").trimmingCharacters(in: .whitespaces)
    }

    static func yes(_ s: String) -> Bool {
        let t = s.replacingOccurrences(of: " ", with: "")
        if t.hasPrefix("아니") || t.contains("안") || t.contains("틀") || t.contains("취소") { return false }
        return ["응", "어", "네", "예", "맞", "그래", "기록", "오케이", "ㅇㅇ"].contains { t.hasPrefix($0) }
    }
}
