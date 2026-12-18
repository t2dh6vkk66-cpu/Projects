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
    private var cover: UIView?

    override func capacitorDidLoad() {
        guard let webView, let launch = UIStoryboard(name: "LaunchScreen", bundle: nil).instantiateInitialViewController() else { return }
        launch.view.autoresizingMask = []
        webView.addSubview(launch.view)
        cover = launch.view
        DispatchQueue.main.async {
            launch.view.removeFromSuperview()
            self.cover = nil
        }
    }

    // The web view has no size yet when the cover is laid on it. Left to follow it by itself, the cover
    // was once seen growing into place, its sky and emblem sliding from where the storyboard draws them
    // (Capacitor fades the status bar away, in an animation, from blocks queued before the plugin's).
    // It is put in place here, whole and at once.
    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        guard let cover else { return }
        UIView.performWithoutAnimation {
            cover.frame = view.bounds
            cover.layoutIfNeeded()
        }
    }
}
