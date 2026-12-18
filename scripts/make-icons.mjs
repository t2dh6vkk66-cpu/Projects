/**
 * Renders the app icon and the launch image from public/icons/icon.svg:
 * the PNG sizes the web manifest needs, and the assets of the iOS project.
 *
 *   node scripts/make-icons.mjs
 */
import { existsSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const svg = readFileSync('public/icons/icon.svg', 'utf8');
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/local/bin/google-chrome', args: ['--no-sandbox'] });

async function render(path, size, html) {
  const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  await page.setContent(html);
  await page.screenshot({ path, omitBackground: false });
  await page.close();
  console.log('wrote', path);
}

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
  await render('public/icons/' + name, size, icon(size, pad));
}

const assets = 'ios/App/App/Assets.xcassets';
if (existsSync(assets)) {
  await render(`${assets}/AppIcon.appiconset/AppIcon-512@2x.png`, 1024, icon(1024, 0));

  // Launch image: the game's sky with the bridge emblem, so that the app opens straight onto its own colours.
  // iOS draws the launch screen itself, before the app runs, and gives up (a black screen) when its images
  // take more than 25 MB once decoded, at 4 bytes per pixel. Capacitor's usual 2732 px square takes 30 MB.
  // At 2048 px it takes 17 MB, and iOS stretches it to fill the largest iPad.
  const size = 2048;
  // The emblem was drawn 560 × 300 on a 2732 px picture: it keeps the same share of this one.
  const emblem = { width: Math.round((560 * size) / 2732), height: Math.round((300 * size) / 2732) };
  const splash = `<body style="margin:0;width:${size}px;height:${size}px;display:grid;place-items:center;background:linear-gradient(#6fb7ee 0%, #6fb7ee 30%, #dff2ff 78%, #dff2ff 100%)">
    <svg width="${emblem.width}" height="${emblem.height}" viewBox="0 0 120 64">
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
  for (const name of [`splash-${size}x${size}.png`, `splash-${size}x${size}-1.png`, `splash-${size}x${size}-2.png`]) {
    await render(`${assets}/Splash.imageset/${name}`, size, splash);
  }
}
await browser.close();
