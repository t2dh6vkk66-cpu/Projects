import CoreGraphics

/// Finds the anchors of a building site on a screenshot.
///
/// The site is drawn on a canvas, which accessibility cannot see into: the test has to know where to put
/// its finger some other way. Working the positions out from the level and the size of the screen would
/// repeat the game's camera, and break the day the layout moves by a few points. So the test looks for
/// the anchors where the game has drawn them, as a player does: an anchor is a disc of the game's orange
/// (#ff6b4a) with a pale dot in the middle, inside a dark rim. Whatever hides an anchor for a moment (the
/// fingertip of the first level's demonstration) simply leaves it out of that screenshot: the caller
/// looks again.
enum Anchors {
    /// Centres of the anchors, from left to right, in pixels of `image`.
    static func find(in image: CGImage) -> [CGPoint] {
        let width = image.width
        let height = image.height
        var pixels = [UInt8](repeating: 0, count: width * height * 4)
        // Drawing into an sRGB bitmap gives the colours the game asked for, whatever the screen's own colour space.
        guard let space = CGColorSpace(name: CGColorSpace.sRGB),
              let context = CGContext(data: &pixels, width: width, height: height, bitsPerComponent: 8, bytesPerRow: width * 4,
                                      space: space, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)
        else { return [] }
        context.draw(image, in: CGRect(x: 0, y: 0, width: width, height: height))

        func isOrange(_ index: Int) -> Bool {
            abs(Int(pixels[index * 4]) - 255) <= 14 && abs(Int(pixels[index * 4 + 1]) - 107) <= 14 && abs(Int(pixels[index * 4 + 2]) - 74) <= 14
        }
        // The face of an anchor: its orange, the pale dot, and anything between the two. The dashed white
        // line of the demonstration starts in the middle of the first anchor and belongs here too: on a
        // phone, where anchors are small, it would otherwise cut the ring open.
        func isFace(_ index: Int) -> Bool {
            pixels[index * 4] >= 241 && pixels[index * 4 + 1] >= 93 && pixels[index * 4 + 2] >= 60
        }

        var seen = [Bool](repeating: false, count: width * height)
        var centres: [CGPoint] = []
        // An anchor is at least 16 pixels across: looking at every other pixel cannot miss one.
        for y in stride(from: 0, to: height, by: 2) {
            for x in stride(from: 0, to: width, by: 2) where !seen[y * width + x] && isOrange(y * width + x) {
                // Gather the patch this pixel belongs to: the dark rim of an anchor closes it.
                var stack = [y * width + x]
                seen[y * width + x] = true
                var count = 0
                var orange = 0
                var minX = x, maxX = x, minY = y, maxY = y
                while let index = stack.popLast() {
                    count += 1
                    if isOrange(index) { orange += 1 }
                    let px = index % width
                    let py = index / width
                    minX = min(minX, px); maxX = max(maxX, px); minY = min(minY, py); maxY = max(maxY, py)
                    for next in [index - 1, index + 1, index - width, index + width] {
                        guard next >= 0, next < width * height, abs(next % width - px) <= 1, !seen[next], isFace(next) else { continue }
                        seen[next] = true
                        stack.append(next)
                    }
                }
                // A disc: as wide as it is tall, filling its square as a circle does (π/4), and mostly orange.
                // A canvas stretched by a bad rotation would fail here.
                let w = maxX - minX + 1
                let h = maxY - minY + 1
                let filled = Double(count) / Double(w * h)
                guard w >= 8, abs(w - h) <= max(2, w / 6), filled > 0.65, filled < 0.9, orange * 2 > count else { continue }
                // The pale dot in the middle tells an anchor from any other orange disc.
                let middle = ((minY + maxY) / 2) * width + (minX + maxX) / 2
                guard !isOrange(middle), pixels[middle * 4 + 1] > 200 else { continue }
                centres.append(CGPoint(x: Double(minX + maxX) / 2, y: Double(minY + maxY) / 2))
            }
        }
        return centres.sorted { $0.x < $1.x }
    }
}
