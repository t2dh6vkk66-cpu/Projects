import XCTest

/// Plays the first level in the real app, the way a player would on the first day: touch, the progress
/// that must survive the app being closed, the trip to the home screen in the middle of a test, and the
/// device being turned around. `scripts/ios-check.sh` runs it on an iPad and on an iPhone.
///
/// The interface is web content, which accessibility exposes: buttons are found by their French labels.
/// The building site is a canvas: see `Anchors` for how the test finds its way on it.
final class GameCheck: XCTestCase {
    private let app = XCUIApplication(bundleIdentifier: "com.hteisseire.atelierdesponts")
    private let pad = UIDevice.current.userInterfaceIdiom == .pad
    private var device: String { pad ? "ipad" : "iphone" }
    private var step = 0

    override func setUp() {
        continueAfterFailure = false
    }

    func testFirstBridge() throws {
        // An iPad is played lying on its side, a phone is picked up upright.
        XCUIDevice.shared.orientation = pad ? .landscapeLeft : .portrait
        app.launch()

        // The home screen of a first launch.
        let play = button(startingWith: "Jouer")
        XCTAssertTrue(play.waitForExistence(timeout: 30), "the home screen did not appear")
        XCTAssertTrue(waitUntilOnGlass(play), "the launch screen stayed over the home screen")
        XCTAssertTrue(play.label.contains("Niveau 1 · Premiers pas"), "the home button reads \"\(play.label)\"")
        XCTAssertTrue(writing.contains("0 / 153"), "a first launch must show 0 stars out of 153")
        shot("accueil")

        // A game is not a web page: holding a finger on a text selects nothing and raises no menu,
        // and tapping twice does not zoom.
        let title = text(containing: "des Ponts")
        let before = play.frame
        title.press(forDuration: 1.2)
        XCTAssertEqual(app.menuItems.count, 0, "a long press on the title raised a menu")
        title.doubleTap()
        XCTAssertEqual(play.frame, before, "a double tap moved the page")

        // A finger that rests on a tile, then slides far away from it, has changed its mind. The web view
        // would press the tile all the same when the finger lifts, if it has rested a tenth of a second.
        let workshop = button(startingWith: "Atelier libre")
        let onTile = workshop.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5))
        onTile.press(forDuration: 0.6, thenDragTo: onTile.withOffset(CGVector(dx: 0, dy: 300)), withVelocity: XCUIGestureVelocity(600), thenHoldForDuration: 1)
        sleep(1)
        XCTAssertTrue(play.exists, "a finger that slid away from the Atelier libre tile opened the workshop when it lifted")

        // Into the first level.
        play.tap()
        tap("Construire")
        let test = app.buttons["Tester le pont"]
        XCTAssertTrue(test.waitForExistence(timeout: 10), "the building site did not open")
        let undo = app.buttons["Annuler"]
        XCTAssertFalse(undo.isEnabled, "the site must start empty")

        // The same goes for the site: sliding in from the edge of the screen does not leave the level,
        // a double tap does not zoom, a long press raises nothing.
        let bar = test.frame
        point(0, 0.4).press(forDuration: 0.1, thenDragTo: point(0.6, 0.4))
        XCTAssertTrue(test.exists, "sliding from the left edge left the level")
        point(0.5, 0.25).doubleTap()
        XCTAssertEqual(test.frame, bar, "a double tap on the site moved the interface")
        point(0.5, 0.25).press(forDuration: 1.2)
        XCTAssertEqual(app.menuItems.count, 0, "a long press on the site raised a menu")
        // The slide has moved the view of the site: back to the whole picture.
        tap("Recentrer la vue")

        // One slide of the finger from the left anchor to the right one lays the deck.
        var anchors = try waitForAnchors()
        anchors[0].press(forDuration: 0.3, thenDragTo: anchors[1], withVelocity: .slow, thenHoldForDuration: 0.3)
        XCTAssertTrue(undo.waitUntil(\.isEnabled, timeout: 5), "sliding from one anchor to the other laid nothing")
        sleep(1)
        shot("tablier")

        // Turning the device, both ways: the interface follows, and the site is redrawn round and whole.
        let turns: [UIDeviceOrientation] = pad ? [.portrait, .landscapeRight, .landscapeLeft] : [.landscapeLeft, .landscapeRight, .portrait]
        for orientation in turns {
            XCUIDevice.shared.orientation = orientation
            anchors = try waitForAnchors()
            XCTAssertTrue(test.isHittable, "the Tester button is out of reach after turning the device")
            XCTAssertTrue(app.frame.contains(test.frame), "the Tester button is cut off after turning the device")
            shot(app.frame.width > app.frame.height ? "paysage" : "portrait")
        }

        // The test, slowed down so that the trip to the home screen falls in the middle of the crossing:
        // at a quarter of the speed the car takes about ten seconds to reach the other side.
        test.tap()
        tap("Ralenti")
        sleep(4)
        shot("essai")
        // The game writes French: a no-break space before the exclamation mark.
        let perfect = app.staticTexts["Ouvrage parfait\u{a0}!"]
        XCTAssertFalse(perfect.exists, "the crossing was over before the app could be sent to the background")
        XCUIDevice.shared.press(.home)
        sleep(2)
        app.activate()
        XCTAssertTrue(app.wait(for: .runningForeground, timeout: 10), "the app did not come back from the background")
        XCTAssertTrue(app.buttons["Modifier le pont"].waitForExistence(timeout: 10), "the test was gone after the trip to the home screen")
        XCTAssertFalse(perfect.exists, "the test went on while the app was in the background")
        tap("Accéléré")
        XCTAssertTrue(perfect.waitForExistence(timeout: 60), "the car did not cross with three stars")
        // The three stars come in one after the other.
        sleep(2)
        shot("parfait")

        // The win is still there after the app has been closed.
        app.terminate()
        app.launch()
        let resume = button(startingWith: "Continuer")
        XCTAssertTrue(resume.waitForExistence(timeout: 30), "after a win and a relaunch the home button must read Continuer")
        XCTAssertTrue(waitUntilOnGlass(resume), "the launch screen stayed over the home screen after the relaunch")
        XCTAssertTrue(resume.label.contains("Niveau 2 · La pile"), "the home button reads \"\(resume.label)\"")
        XCTAssertTrue(writing.contains("3 / 153"), "the three stars were lost when the app was closed")
        shot("retour")
    }

    // MARK: - Finding things

    private func button(startingWith label: String) -> XCUIElement {
        app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", label)).firstMatch
    }

    private func text(containing label: String) -> XCUIElement {
        app.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", label)).firstMatch
    }

    /// Everything written on the screen, in reading order: a figure and what follows it are often
    /// separate pieces of text for accessibility ("0", "/", "72").
    private var writing: String {
        app.staticTexts.allElementsBoundByIndex.map(\.label).joined(separator: " ")
    }

    private func tap(_ label: String) {
        let element = app.buttons[label]
        XCTAssertTrue(element.waitForExistence(timeout: 10), "no button \"\(label)\"")
        element.tap()
    }

    /// A place on the screen, as fractions of its width and height.
    private func point(_ x: CGFloat, _ y: CGFloat) -> XCUICoordinate {
        app.coordinate(withNormalizedOffset: CGVector(dx: x, dy: y))
    }

    /// The home screen is in the page before it is on the glass: the launch screen stays over it until the
    /// game has drawn its first scene, and longer on a slow start. Accessibility lists the buttons all the
    /// same; a picture taken then shows the launch screen, and touches fall on it. The main button is the
    /// game's orange where the launch screen has its sky: the home screen is up once that orange has been
    /// seen twice in a row, which also gives the launch screen the time to fade.
    private func waitUntilOnGlass(_ mainButton: XCUIElement, timeout: TimeInterval = 30) -> Bool {
        let deadline = Date().addingTimeInterval(timeout)
        var seen = 0
        while seen < 2 {
            if Date() > deadline { return false }
            usleep(200_000)
            let frame = mainButton.frame
            // Inside the left end of the button, clear of its icon and of its text.
            let place = CGPoint(x: frame.minX + 0.04 * frame.width, y: frame.midY)
            if let c = colour(at: place), c.red >= 240, (90...145).contains(c.green), (60...110).contains(c.blue) {
                seen += 1
            } else {
                seen = 0
            }
        }
        return true
    }

    /// The colour of the screen at a place given in points, in sRGB: the colours the game asked for.
    private func colour(at place: CGPoint) -> (red: Int, green: Int, blue: Int)? {
        let image = screen()
        guard let picture = image.cgImage, let space = CGColorSpace(name: CGColorSpace.sRGB) else { return nil }
        var pixel = [UInt8](repeating: 0, count: 4)
        guard let context = CGContext(data: &pixel, width: 1, height: 1, bitsPerComponent: 8, bytesPerRow: 4, space: space,
                                      bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)
        else { return nil }
        // The picture is drawn so that the wanted pixel falls on the only one there is. Core Graphics counts rows from the bottom.
        let x = (place.x * image.scale).rounded(.down)
        let y = (place.y * image.scale).rounded(.down)
        context.draw(picture, in: CGRect(x: -x, y: y + 1 - CGFloat(picture.height), width: CGFloat(picture.width), height: CGFloat(picture.height)))
        return (Int(pixel[0]), Int(pixel[1]), Int(pixel[2]))
    }

    /// The screen as the player sees it. A screenshot comes in the orientation the device was built in,
    /// with a note saying how it is held: drawing it applies the note.
    private func screen() -> UIImage {
        let raw = XCUIScreen.main.screenshot().image
        let format = UIGraphicsImageRendererFormat()
        format.scale = raw.scale
        return UIGraphicsImageRenderer(size: raw.size, format: format).image { _ in raw.draw(in: CGRect(origin: .zero, size: raw.size)) }
    }

    /// The two anchors of the first level, as places to put a finger. Waits until the site shows both
    /// and has stopped moving: the view glides when a level opens, is recentred, or the device turns.
    private func waitForAnchors() throws -> [XCUICoordinate] {
        let deadline = Date().addingTimeInterval(20)
        var both: [CGPoint] = []
        var last = 0
        repeat {
            usleep(100_000)
            guard let image = screen().cgImage else { continue }
            let found = Anchors.find(in: image)
            last = found.count
            // Still: every anchor in sight is where the last look that showed both had found it. The
            // fingertip that demonstrates the gesture on the first level may be hiding one of the two.
            let still = !found.isEmpty && found.allSatisfy { now in both.contains { abs($0.x - now.x) <= 1 && abs($0.y - now.y) <= 1 } }
            if both.count == 2, still {
                // The two banks of the first level are level with each other.
                guard abs(both[0].y - both[1].y) <= 0.01 * CGFloat(image.height) else { throw Failure("the two anchors are not level: \(both)") }
                return both.map { point($0.x / CGFloat(image.width), $0.y / CGFloat(image.height)) }
            }
            both = found.count == 2 ? found : []
        } while Date() < deadline
        throw Failure("expected the two anchors of the site, standing still; the last look found \(last)")
    }

    // MARK: - Evidence

    /// Keeps a picture of the screen: in the test report, and in the folder the script names.
    private func shot(_ name: String) {
        step += 1
        let image = screen()
        let file = String(format: "%@-%02d-%@.png", device, step, name)
        let attachment = XCTAttachment(image: image)
        attachment.name = file
        attachment.lifetime = .keepAlways
        add(attachment)
        if let folder = ProcessInfo.processInfo.environment["CHECK_OUTPUT"] {
            try? image.pngData()?.write(to: URL(fileURLWithPath: folder).appendingPathComponent(file))
        }
    }

    /// A failure leaves the screen it happened on, and its reason, next to the other pictures.
    override func record(_ issue: XCTIssue) {
        shot("echec")
        if let folder = ProcessInfo.processInfo.environment["CHECK_OUTPUT"] {
            let place = issue.sourceCodeContext.location.map { "\($0.fileURL.lastPathComponent):\($0.lineNumber): " } ?? ""
            try? (place + issue.compactDescription + "\n").write(toFile: "\(folder)/\(device)-echec.txt", atomically: true, encoding: .utf8)
        }
        super.record(issue)
    }
}

private struct Failure: Error, CustomStringConvertible {
    let description: String

    init(_ description: String) {
        self.description = description
    }
}

private extension XCUIElement {
    func waitUntil(_ condition: KeyPath<XCUIElement, Bool>, timeout: TimeInterval) -> Bool {
        let deadline = Date().addingTimeInterval(timeout)
        while !self[keyPath: condition] {
            if Date() > deadline { return false }
            usleep(200_000)
        }
        return true
    }
}
