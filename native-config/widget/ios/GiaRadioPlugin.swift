import AVFoundation
import Capacitor
import Foundation
import MediaPlayer
import UIKit

/// 라디오를 앱 밖에서도 트는 부품. 다른 앱을 쓰거나 화면을 꺼도 계속 나오고, 잠금화면·제어 센터에 이전 · 재생/정지 · 다음이 뜸.
/// JS에서는 Capacitor.Plugins.GiaRadio (안드로이드 GiaRadioPlugin.java 와 같은 말을 씀)
///   play({ list: [{ name, url, desc }], at, api, key, pass }) · pause · resume · stop · step({ d }) · hold({ on }) · sleep({ min }) · volume({ v }) · state
///   addListener('state', s => …)  s = { s: off|load|on|pause|fail, at, url, list, end, vol }
/// 소리 크기(vol)는 라디오 소리만 줄이는 값. 휴대폰 전체 소리는 애플이 앱에서 못 바꾸게 함(옆 단추·제어 센터)
@objc(GiaRadioPlugin)
public class GiaRadioPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "GiaRadioPlugin"
    public let jsName = "GiaRadio"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "play", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pause", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "resume", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "step", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "hold", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "sleep", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "volume", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "state", returnType: CAPPluginReturnPromise)
    ]

    private let radio = GiaRadio()

    override public func load() {
        radio.changed = { [weak self] s in self?.notifyListeners("state", data: s) }
    }

    private func run(_ call: CAPPluginCall, _ job: @escaping (GiaRadio) -> Void) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            job(self.radio)
            call.resolve(self.radio.json())
        }
    }

    @objc func play(_ call: CAPPluginCall) {
        var list: [[String: String]] = []
        for x in call.getArray("list") ?? [] {
            guard let o = x as? [String: Any], let url = o["url"] as? String, let name = o["name"] as? String else { continue }
            list.append(["name": name, "url": url, "desc": o["desc"] as? String ?? "", "k": o["k"] as? String ?? ""])
        }
        guard !list.isEmpty else {
            call.reject("list")
            return
        }
        let at = call.getInt("at") ?? 0
        let api = call.getString("api") ?? "", key = call.getString("key") ?? "", pass = call.getString("pass") ?? ""
        run(call) { $0.play(list, at: at, api: api, key: key, pass: pass) }
    }

    @objc func pause(_ call: CAPPluginCall) { run(call) { $0.pause() } }
    @objc func resume(_ call: CAPPluginCall) { run(call) { $0.resume() } }
    @objc func stop(_ call: CAPPluginCall) { run(call) { $0.stop() } }
    @objc func state(_ call: CAPPluginCall) { run(call) { _ in } }

    @objc func step(_ call: CAPPluginCall) {
        let d = call.getInt("d") ?? 1
        run(call) { $0.step(d) }
    }

    @objc func hold(_ call: CAPPluginCall) {
        let on = call.getBool("on") ?? false
        run(call) { $0.hold(on) }
    }

    @objc func sleep(_ call: CAPPluginCall) {
        let min = call.getInt("min") ?? 0
        run(call) { $0.sleep(min) }
    }

    @objc func volume(_ call: CAPPluginCall) {
        let v = call.getDouble("v")
        run(call) { r in if let v = v { r.volume(v) } }
    }
}

/// 실제로 트는 곳. 모두 메인 줄에서만 부름
final class GiaRadio: NSObject {
    var changed: (([String: Any]) -> Void)?

    private let player = AVPlayer()
    private var list: [[String: String]] = []
    private var at = 0
    private var tries = 0
    private var seq = 0
    private var state = "off"
    private var api = "", key = "", pass = ""
    private var end: Double = 0
    private var vol: Double = 1
    private var held = false
    private var cut = false          // 전화 등으로 휴대폰이 멈춘 것: 끝나면 이어서
    private var wired = false
    private var watchdog: Timer?
    private var retry: Timer?
    private var fade: Timer?
    private var poll: Timer?
    private var bg = UIBackgroundTaskIdentifier.invalid
    private var nowText = ""         // 지금 나오는 프로그램·곡
    private var seePlayer: NSKeyValueObservation?
    private var seeItem: NSKeyValueObservation?

    override init() {
        super.init()
        player.automaticallyWaitsToMinimizeStalling = true
        seePlayer = player.observe(\.timeControlStatus, options: [.new]) { [weak self] p, _ in
            DispatchQueue.main.async { self?.moved(p.timeControlStatus) }
        }
        let nc = NotificationCenter.default
        nc.addObserver(self, selector: #selector(interrupted(_:)), name: AVAudioSession.interruptionNotification, object: nil)
        nc.addObserver(self, selector: #selector(rerouted(_:)), name: AVAudioSession.routeChangeNotification, object: nil)
        nc.addObserver(self, selector: #selector(broke(_:)), name: .AVPlayerItemFailedToPlayToEndTime, object: nil)
        nc.addObserver(self, selector: #selector(broke(_:)), name: .AVPlayerItemDidPlayToEndTime, object: nil)
    }

    // MARK: 틀기

    func play(_ l: [[String: String]], at i: Int, api: String, key: String, pass: String) {
        list = l
        at = max(0, min(l.count - 1, i))
        self.api = api
        self.key = key
        self.pass = pass
        tries = 0
        start(false)
    }

    private func start(_ fresh: Bool) {
        seq += 1
        let q = seq
        held = false
        cut = false
        nowText = ""
        poll?.invalidate()
        watchdog?.invalidate()
        retry?.invalidate()
        drop()
        do {
            try AVAudioSession.sharedInstance().setCategory(.playback, mode: .default, options: [])
            try AVAudioSession.sharedInstance().setActive(true)
        } catch {
            set("fail")
            return
        }
        wire()
        set("load")
        let u = list[at]["url"] ?? ""
        guard u.hasPrefix("gia:") else {
            tune(u)
            return
        }
        // 다른 앱을 쓰는 중에 다음 방송을 눌러도 주소를 받아 올 시간을 벎
        free()
        bg = UIApplication.shared.beginBackgroundTask { [weak self] in self?.free() }
        ask(String(u.dropFirst(4)), fresh) { [weak self] url, closed in
            DispatchQueue.main.async {
                guard let self = self, q == self.seq else { return }
                if closed { self.set("fail") } else if url.isEmpty { self.again() } else { self.tune(url) }
                self.free()
            }
        }
    }

    private func free() {
        guard bg != .invalid else { return }
        UIApplication.shared.endBackgroundTask(bg)
        bg = .invalid
    }

    private func tune(_ s: String) {
        guard s.hasPrefix("https://"), let url = URL(string: s) else {
            set("fail")
            return
        }
        let item = AVPlayerItem(url: url)
        seeItem = item.observe(\.status, options: [.new]) { [weak self] i, _ in
            if i.status == .failed { DispatchQueue.main.async { if self?.player.currentItem === i { self?.again() } } }
        }
        player.replaceCurrentItem(with: item)
        player.volume = Float(vol)
        player.play()
        watch(20)
    }

    private func drop() {
        seeItem = nil
        player.pause()
        player.replaceCurrentItem(with: nil)
    }

    private func ask(_ id: String, _ fresh: Bool, _ done: @escaping (String, Bool) -> Void) {
        post(["op": "url", "id": id, "fresh": fresh]) { j in done(j["url"] as? String ?? "", (j["off"] as? String) == "closed") }
    }

    /// 지금 나오는 프로그램·곡 이름을 물어서 잠금화면에 적음
    private func look() {
        guard state == "on", !pass.isEmpty, list.indices.contains(at), let k = list[at]["k"], !k.isEmpty else { return }
        let q = seq
        post(["op": "now", "keys": [k]]) { [weak self] j in
            let t = ((j["now"] as? [String: Any])?[k] as? [String: Any])?["t"] as? String ?? ""
            DispatchQueue.main.async {
                guard let self = self, q == self.seq, self.state == "on", t != self.nowText else { return }
                self.nowText = t
                self.set("on")
            }
        }
    }

    private func post(_ extra: [String: Any], _ done: @escaping ([String: Any]) -> Void) {
        guard let url = URL(string: api) else {
            done([:])
            return
        }
        var body = extra
        body["pass"] = pass
        var r = URLRequest(url: url, timeoutInterval: 12)
        r.httpMethod = "POST"
        r.setValue("application/json", forHTTPHeaderField: "Content-Type")
        r.setValue(key, forHTTPHeaderField: "apikey")
        r.setValue("Bearer " + key, forHTTPHeaderField: "Authorization")
        r.httpBody = try? JSONSerialization.data(withJSONObject: body)
        URLSession.shared.dataTask(with: r) { data, _, _ in
            done(data.flatMap { (try? JSONSerialization.jsonObject(with: $0)) as? [String: Any] } ?? [:])
        }.resume()
    }

    private func moved(_ st: AVPlayer.TimeControlStatus) {
        guard state == "on" || state == "load" else { return }
        switch st {
        case .playing:
            tries = 0
            watchdog?.invalidate()
            set("on")
            if !(poll?.isValid ?? false) {
                look()
                poll = Timer.scheduledTimer(withTimeInterval: 60, repeats: true) { [weak self] _ in self?.look() }
            }
        case .waitingToPlayAtSpecifiedRate:
            if state == "on" {
                set("load")
                watch(15)
            }
        default:
            break
        }
    }

    private func watch(_ sec: Double) {
        watchdog?.invalidate()
        watchdog = Timer.scheduledTimer(withTimeInterval: sec, repeats: false) { [weak self] _ in self?.again() }
    }

    /// 다시 잇기: 1초 → 3초 → 7초 → 15초
    private func again() {
        watchdog?.invalidate()
        retry?.invalidate()
        guard state == "on" || state == "load" else { return }
        let waits: [Double] = [1, 3, 7, 15]
        guard tries < waits.count else {
            seq += 1
            drop()
            set("fail")
            return
        }
        set("load")
        let w = waits[tries]
        tries += 1
        retry = Timer.scheduledTimer(withTimeInterval: w, repeats: false) { [weak self] _ in self?.start(true) }
    }

    func pause() {
        guard state != "off" else { return }
        seq += 1
        watchdog?.invalidate()
        retry?.invalidate()
        set("pause")
        drop()
    }

    func resume() {
        guard !list.isEmpty else { return }
        tries = 0
        start(state == "fail")
    }

    func step(_ d: Int) {
        guard list.count > 1 else { return }
        at = (at + d + list.count) % list.count
        tries = 0
        start(false)
    }

    func stop() {
        seq += 1
        watchdog?.invalidate()
        retry?.invalidate()
        fade?.invalidate()
        poll?.invalidate()
        end = 0
        state = "off"
        drop()
        MPNowPlayingInfoCenter.default().nowPlayingInfo = nil
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        changed?(json())
    }

    /// 말로 기록하는 동안 잠깐 멈춤
    func hold(_ on: Bool) {
        if on, state == "on" || state == "load" {
            pause()
            held = true
        } else if !on, held {
            held = false
            resume()
        }
    }

    func volume(_ v: Double) {
        vol = max(0, min(1, v))
        player.volume = Float(vol)
        changed?(json())
    }

    /// 저절로 끄기: 마지막 20초 동안 소리를 줄이며
    func sleep(_ min: Int) {
        fade?.invalidate()
        player.volume = Float(vol)
        end = min > 0 ? Date().timeIntervalSince1970 + Double(min) * 60 : 0
        if end > 0 {
            fade = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in
                guard let self = self, self.end > 0 else { return }
                let left = self.end - Date().timeIntervalSince1970
                if left <= 0 { self.stop() } else if left < 20 { self.player.volume = Float(self.vol * Swift.max(0.05, left / 20)) }
            }
        }
        changed?(json())
    }

    // MARK: 휴대폰이 알려 주는 일

    @objc private func interrupted(_ n: Notification) {
        guard let raw = n.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt, let type = AVAudioSession.InterruptionType(rawValue: raw) else { return }
        DispatchQueue.main.async {
            if type == .began {
                if self.state == "on" || self.state == "load" {
                    self.pause()
                    self.cut = true
                }
            } else if self.cut {
                self.cut = false
                let opt = AVAudioSession.InterruptionOptions(rawValue: n.userInfo?[AVAudioSessionInterruptionOptionKey] as? UInt ?? 0)
                if opt.contains(.shouldResume) { self.resume() }
            }
        }
    }

    @objc private func rerouted(_ n: Notification) {   // 이어폰이 빠지면 멈춤
        guard let raw = n.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt, AVAudioSession.RouteChangeReason(rawValue: raw) == .oldDeviceUnavailable else { return }
        DispatchQueue.main.async { if self.state == "on" { self.pause() } }
    }

    @objc private func broke(_ n: Notification) {
        DispatchQueue.main.async {
            if let i = n.object as? AVPlayerItem, i === self.player.currentItem { self.again() }
        }
    }

    // MARK: 잠금화면·제어 센터

    private func wire() {
        guard !wired else { return }
        wired = true
        let c = MPRemoteCommandCenter.shared()
        c.playCommand.addTarget { [weak self] _ in self?.main { $0.resume() } ?? .commandFailed }
        c.pauseCommand.addTarget { [weak self] _ in self?.main { $0.pause() } ?? .commandFailed }
        c.stopCommand.addTarget { [weak self] _ in self?.main { $0.pause() } ?? .commandFailed }
        c.togglePlayPauseCommand.addTarget { [weak self] _ in self?.main { $0.state == "on" || $0.state == "load" ? $0.pause() : $0.resume() } ?? .commandFailed }
        c.nextTrackCommand.addTarget { [weak self] _ in self?.main { $0.step(1) } ?? .commandFailed }
        c.previousTrackCommand.addTarget { [weak self] _ in self?.main { $0.step(-1) } ?? .commandFailed }
        c.changePlaybackPositionCommand.isEnabled = false
        c.skipForwardCommand.isEnabled = false
        c.skipBackwardCommand.isEnabled = false
    }

    private func main(_ job: @escaping (GiaRadio) -> Void) -> MPRemoteCommandHandlerStatus {
        guard state != "off", !list.isEmpty else { return .noActionableNowPlayingItem }
        DispatchQueue.main.async { job(self) }
        return .success
    }

    private func set(_ s: String) {
        state = s
        let c = MPRemoteCommandCenter.shared()
        c.nextTrackCommand.isEnabled = list.count > 1
        c.previousTrackCommand.isEnabled = list.count > 1
        let x = list.indices.contains(at) ? list[at] : [:]
        let sub = s == "on" ? (nowText.isEmpty ? (x["desc"] ?? "") : nowText) : s == "load" ? "여는 중이에요…" : s == "fail" ? "지금은 안 나와요" : "멈췄어요"
        var info: [String: Any] = [
            MPMediaItemPropertyTitle: x["name"] ?? "Gia 라디오",
            MPMediaItemPropertyArtist: sub.isEmpty ? "Gia 라디오" : sub,
            MPMediaItemPropertyAlbumTitle: "Gia 라디오",
            MPNowPlayingInfoPropertyIsLiveStream: true,
            MPNowPlayingInfoPropertyPlaybackRate: s == "on" || s == "load" ? 1.0 : 0.0
        ]
        if let img = GiaRadio.art { info[MPMediaItemPropertyArtwork] = MPMediaItemArtwork(boundsSize: img.size) { _ in img } }
        MPNowPlayingInfoCenter.default().nowPlayingInfo = info
        MPNowPlayingInfoCenter.default().playbackState = s == "on" || s == "load" ? .playing : .paused
        changed?(json())
    }

    /// 앱 아이콘
    private static let art: UIImage? = {
        let icons = Bundle.main.infoDictionary?["CFBundleIcons"] as? [String: Any]
        let files = (icons?["CFBundlePrimaryIcon"] as? [String: Any])?["CFBundleIconFiles"] as? [String]
        return files?.last.flatMap { UIImage(named: $0) }
    }()

    func json() -> [String: Any] {
        var o: [String: Any] = ["s": state, "vol": vol]
        if state != "off", list.indices.contains(at) {
            o["at"] = at
            o["url"] = list[at]["url"] ?? ""
            o["list"] = list
            o["end"] = end * 1000
        }
        return o
    }
}
