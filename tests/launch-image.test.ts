import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * iOS draws the launch screen itself, before the app runs, and gives up when a picture of the launch
 * screen would take more than this many bytes once decoded: the app then opens on a black screen. The
 * simulator's log says so in these words: "Estimated size (29899008) is over limit (25000000)".
 */
const LIMIT = 25_000_000;
const APP = new URL('../ios/App/App/', import.meta.url);
const storyboard = readFileSync(new URL('Base.lproj/LaunchScreen.storyboard', APP), 'utf8');

/** The pictures the launch screen shows, by the name of their set in the asset catalogue. */
const shown = [...new Set([...storyboard.matchAll(/<imageView[^>]* image="([^"]+)"/g)].map((m) => m[1]))];

function files(set: string): { name: string; png: Buffer }[] {
  const folder = new URL(`Assets.xcassets/${set}.imageset/`, APP);
  const { images } = JSON.parse(readFileSync(new URL('Contents.json', folder), 'utf8')) as { images: { filename?: string }[] };
  return images.filter((i) => i.filename).map((i) => ({ name: `${set}/${i.filename}`, png: readFileSync(new URL(i.filename!, folder)) }));
}

/** The names of a PNG file's chunks, in order. */
function chunks(png: Buffer): string[] {
  const names: string[] = [];
  for (let at = 8; at < png.length; at += 12 + png.readUInt32BE(at)) names.push(png.toString('latin1', at + 4, at + 8));
  return names;
}

describe('launch screen', () => {
  it('shows pictures that exist', () => {
    expect(shown.length).toBeGreaterThan(0);
    for (const set of shown) {
      expect(existsSync(new URL(`Assets.xcassets/${set}.imageset/Contents.json`, APP)), set).toBe(true);
      expect(files(set).length, set).toBeGreaterThan(0);
      // The storyboard also lists each picture among its resources.
      expect(storyboard, set).toContain(`<image name="${set}"`);
    }
  });

  it('shows pictures small enough for iOS to draw it', () => {
    for (const set of shown) {
      for (const { name, png } of files(set)) {
        // A PNG file opens with its width and height, 16 bytes in.
        const width = png.readUInt32BE(16);
        const height = png.readUInt32BE(20);
        // iOS counts 4 bytes per pixel and rounds each row up to 64 bytes.
        const decoded = Math.ceil((width * 4) / 64) * 64 * height;
        expect(decoded, `${name}, ${width} × ${height}`).toBeLessThan(LIMIT);
      }
    }
  });

  it('shows pictures that state their colour space', () => {
    for (const set of shown) for (const { name, png } of files(set)) expect(chunks(png), name).toContain('sRGB');
  });
});
