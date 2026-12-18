/**
 * Renders the app icon from public/icons/icon.svg and the pictures of the launch screen:
 * the PNG sizes the web manifest needs, and the assets of the iOS project.
 *
 *   node scripts/make-icons.mjs
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';
import { chromium } from 'playwright';
import { THEMES } from '../src/game/themes.ts';

const svg = readFileSync('public/icons/icon.svg', 'utf8');
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/local/bin/google-chrome', args: ['--no-sandbox'] });

// ───────────────────────────── PNG files ─────────────────────────────

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function chunk(type, data = Buffer.alloc(0)) {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

/** States that the picture's colours are sRGB, rather than leave each reader to assume it. */
const SRGB = chunk('sRGB', Buffer.from([0]));
/** Where the first chunk (the header, 13 bytes of data) ends. */
const AFTER_HEADER = SIGNATURE.length + 12 + 13;

function tagged(png) {
  if (png.subarray(AFTER_HEADER + 4, AFTER_HEADER + 8).toString('latin1') === 'sRGB') return png;
  return Buffer.concat([png.subarray(0, AFTER_HEADER), SRGB, png.subarray(AFTER_HEADER)]);
}

function write(path, png) {
  writeFileSync(path, tagged(png));
  console.log('wrote', path);
}

async function render(path, width, height, html, transparent = false) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  await page.setContent(html);
  write(path, await page.screenshot({ omitBackground: transparent }));
  await page.close();
}

// ───────────────────────────── The icon ─────────────────────────────

const icon = (size, pad) => {
  const inner = Math.round(size * (1 - 2 * pad));
  return `<body style="margin:0;background:#58a9ea;display:grid;place-items:center;width:${size}px;height:${size}px"><div style="width:${inner}px;height:${inner}px">${svg}</div></body>`;
};

for (const [name, size, pad] of [
  ['apple-touch-icon.png', 180, 0],
  ['icon-192.png', 192, 0],
  ['icon-512.png', 512, 0],
  ['icon-maskable-512.png', 512, 0.1],
]) {
  await render('public/icons/' + name, size, size, icon(size, pad));
}

// ───────────────────────────── The launch screen ─────────────────────────────

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/**
 * The sky of the home screen, as drawSky paints it (src/game/scenery.ts): the theme's top colour at the
 * top, its bottom colour from three quarters of the way down. The launch screen stretches this strip over
 * the whole screen, whichever way the device is held: when it lifts, the sky behind it is the same.
 * The slope is rounded off where it ends, lest a line show on a sky that has nothing else on it.
 */
function sky(width, height) {
  const top = rgb(THEMES.meadow.skyTop);
  const bottom = rgb(THEMES.meadow.skyBottom);
  const rows = [];
  for (let y = 0; y < height; y++) {
    const u = (y + 0.5) / height / 0.75;
    const blend = u <= 0.8 ? u : u >= 1.2 ? 1 : u - (u - 0.8) ** 2 / 0.8;
    const pixel = top.map((c, k) => Math.round(c + (bottom[k] - c) * blend));
    // Each row opens with its filter type: none.
    rows.push(Buffer.from([0, ...Array.from({ length: width }, () => pixel).flat()]));
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bits per channel
  header[9] = 2; // red, green, blue
  return Buffer.concat([SIGNATURE, chunk('IHDR', header), chunk('IDAT', deflateSync(Buffer.concat(rows), { level: 9 })), chunk('IEND')]);
}

/** The bridge of the icon, alone, on nothing. */
const emblem = (width, height) => `<body style="margin:0;background:transparent">
  <svg style="display:block" width="${width}" height="${height}" viewBox="0 0 120 64">
    <path d="M6 46H114" stroke="#14213d" stroke-width="7" stroke-linecap="round"/>
    <path d="M12 44Q60 -22 108 44" fill="none" stroke="#ff6b4a" stroke-width="7" stroke-linecap="round"/>
    ${[30, 45, 60, 75, 90]
      .map((x) => {
        const t = (x - 12) / 96;
        return `<path d="M${x} ${44 - 132 * t * (1 - t)}V44" stroke="#14213d" stroke-width="3.5" stroke-linecap="round"/>`;
      })
      .join('')}
    <circle cx="12" cy="46" r="6" fill="#ff6b4a" stroke="#14213d" stroke-width="3"/>
    <circle cx="108" cy="46" r="6" fill="#ff6b4a" stroke="#14213d" stroke-width="3"/>
  </svg></body>`;

const assets = 'ios/App/App/Assets.xcassets';
if (existsSync(assets)) {
  await render(`${assets}/AppIcon.appiconset/AppIcon-512@2x.png`, 1024, 1024, icon(1024, 0));

  // iOS draws the launch screen itself, before the app runs, from LaunchScreen.storyboard: this strip
  // of sky stretched over the screen, and the emblem in the middle. Both are small on purpose. iOS gives
  // up, and shows a black screen, when a launch picture takes more than 25 MB once decoded: a single
  // picture large enough for a 13-inch iPad does.
  write(`${assets}/SplashSky.imageset/sky.png`, sky(8, 1024));

  // The storyboard makes the emblem 0.2035 times as wide as the screen is long. On a 13-inch iPad that
  // is 280 points, 560 pixels: this picture, dot for dot. The largest iPhone needs 584 pixels.
  await render(`${assets}/SplashEmblem.imageset/emblem@2x.png`, 560, 300, emblem(560, 300), true);
  await render(`${assets}/SplashEmblem.imageset/emblem@3x.png`, 588, 315, emblem(588, 315), true);
}
await browser.close();
