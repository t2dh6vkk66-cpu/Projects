import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * iOS draws the launch screen itself, before the app runs, and gives up when the images of the launch
 * screen would take more than this many bytes once decoded: the app then opens on a black screen. The
 * simulator's log says so in these words: "Estimated size (29899008) is over limit (25000000)".
 */
const LIMIT = 25_000_000;
const SET = new URL('../ios/App/App/Assets.xcassets/Splash.imageset/', import.meta.url);

describe('launch image', () => {
  it('is small enough for iOS to draw the launch screen', () => {
    const { images } = JSON.parse(readFileSync(new URL('Contents.json', SET), 'utf8')) as { images: { filename: string }[] };
    expect(images.length).toBeGreaterThan(0);
    for (const { filename } of images) {
      const png = readFileSync(new URL(filename, SET));
      // A PNG file opens with its width and height, 16 bytes in.
      const width = png.readUInt32BE(16);
      const height = png.readUInt32BE(20);
      // iOS counts 4 bytes per pixel and rounds each row up to 64 bytes.
      const decoded = Math.ceil((width * 4) / 64) * 64 * height;
      expect(decoded, `${filename}, ${width} × ${height}`).toBeLessThan(LIMIT);
    }
  });
});
