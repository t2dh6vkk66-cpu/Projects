import SwiftUI
import Capacitor

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        LaunchCoveredViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

// iOS takes the app's first frame as soon as the web view exists, and Capacitor's SplashScreen plugin
// only lays its copy of the launch screen over the web view from a block it has queued on the main
// queue, which runs a tenth of a second later: iOS's launch image dissolved into the bare web view, a
// flat sky colour without the emblem, before the plugin's copy appeared. This lays the launch screen
// over the web view at once, and takes it away in a block queued behind the plugin's, by which time
// that copy is in place.
class LaunchCoveredViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        guard let webView, let launch = UIStoryboard(name: "LaunchScreen", bundle: nil).instantiateInitialViewController() else { return }
        launch.view.frame = webView.bounds
        launch.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        webView.addSubview(launch.view)
        DispatchQueue.main.async {
            launch.view.removeFromSuperview()
        }
    }
}
