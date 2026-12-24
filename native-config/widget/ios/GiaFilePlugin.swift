import Capacitor
import Foundation
import QuickLook
import UIKit

/// 앱이 만든 파일(앨범 PDF)을 공유 창 없이 바로 저장하고 여는 부품. JS에서는 Capacitor.Plugins.GiaFile
///   save({ uri, name, open })  → { ok, where, opened }
///     uri  앱이 잠깐 써 둔 파일(캐시), name 사람이 볼 이름("지아의 앨범.pdf")
///     저장되는 곳: 파일 앱 → 나의 iPhone → Gia (Info.plist 의 UIFileSharingEnabled · LSSupportsOpeningDocumentsInPlace)
@objc(GiaFilePlugin)
public class GiaFilePlugin: CAPPlugin, CAPBridgedPlugin, QLPreviewControllerDataSource {
    public let identifier = "GiaFilePlugin"
    public let jsName = "GiaFile"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "save", returnType: CAPPluginReturnPromise)
    ]

    private var shown: URL?

    @objc func save(_ call: CAPPluginCall) {
        guard let uri = call.getString("uri"), let src = URL(string: uri), src.isFileURL else {
            call.reject("uri")
            return
        }
        let fm = FileManager.default
        let raw = call.getString("name") ?? "Gia.pdf"
        let name = raw.components(separatedBy: CharacterSet(charactersIn: "/\\:")).joined(separator: " ")
        do {
            let dir = try fm.url(for: .documentDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
            let base = (name as NSString).deletingPathExtension
            let ext = (name as NSString).pathExtension
            var dest = dir.appendingPathComponent(name)
            var n = 2
            while fm.fileExists(atPath: dest.path) {   // 같은 이름이 있으면 덮어쓰지 않고 뒤에 번호
                dest = dir.appendingPathComponent("\(base) \(n).\(ext)")
                n += 1
            }
            do {
                try fm.moveItem(at: src, to: dest)
            } catch {
                try fm.copyItem(at: src, to: dest)
            }
            let open = call.getBool("open") ?? true
            let saved = dest
            DispatchQueue.main.async { [weak self] in
                var opened = false
                if open, let self = self, let top = self.top() {
                    self.shown = saved
                    let view = QLPreviewController()
                    view.dataSource = self
                    top.present(view, animated: true)
                    opened = true
                }
                call.resolve(["ok": true, "where": "파일 앱의 Gia 폴더", "opened": opened, "name": saved.lastPathComponent])
            }
        } catch {
            call.reject("save: " + error.localizedDescription)
        }
    }

    /// 지금 맨 앞에 있는 화면
    private func top() -> UIViewController? {
        var vc = bridge?.viewController
        while let next = vc?.presentedViewController { vc = next }
        return vc
    }

    public func numberOfPreviewItems(in controller: QLPreviewController) -> Int {
        return shown == nil ? 0 : 1
    }

    public func previewController(_ controller: QLPreviewController, previewItemAt index: Int) -> QLPreviewItem {
        return (shown ?? URL(fileURLWithPath: "/")) as NSURL
    }
}
