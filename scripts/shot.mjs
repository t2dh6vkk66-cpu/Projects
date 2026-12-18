/**
 * Takes screenshots of the running game in a headless browser.
 *
 *   node scripts/shot.mjs --size 844x390 --hash '#/jouer/le-triangle' \
 *        --step 'solve' --step 'test' --step 'wait:2500' --step 'shot:shots/a.png'
 *
 * Options: --size WxH, --dpr N, --engine chromium|webkit, --storage <json>, --clip x,y,w,h (crop of every shot),
 *          --safe top,right,bottom,left (the device's safe-area margins, in points)
 * Steps: click:<css> | tap:<x>,<y> | drag:<x1>,<y1>,<x2>,<y2> | wait:<ms> |
 *        eval:<js> | solve | test | forward:<seconds> | shot:<file>
 */
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { chromium, webkit } from 'playwright';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf('--' + name);
  return i >= 0 ? args[i + 1] : fallback;
};
const steps = args.flatMap((a, i) => (a === '--step' ? [args[i + 1]] : []));
const [width, height] = opt('size', '844x390').split('x').map(Number);
const base = opt('url', 'http://127.0.0.1:5173/');
const engine = opt('engine', 'chromium');

const browser =
  engine === 'webkit'
    ? await webkit.launch()
    : await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/local/bin/google-chrome', args: ['--no-sandbox', '--enable-unsafe-swiftshader'] });
const context = await browser.newContext({
  viewport: { width, height },
  deviceScaleFactor: Number(opt('dpr', '2')),
  hasTouch: opt('touch', '1') === '1',
  isMobile: engine !== 'webkit' && opt('touch', '1') === '1',
  locale: 'fr-FR',
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push('console: ' + m.text());
});
if (opt('storage')) await page.addInitScript((data) => localStorage.setItem('atelier-des-ponts.v1', data), opt('storage'));
// The margins a device reserves (camera housing, home indicator), which a browser does not have.
if (opt('safe')) {
  await page.addInitScript(([top, right, bottom, left]) => {
    const style = document.createElement('style');
    style.textContent = `:root { --sat: ${top}px !important; --sar: ${right}px !important; --sab: ${bottom}px !important; --sal: ${left}px !important; }`;
    const add = () => document.head.append(style);
    if (document.head) add();
    else document.addEventListener('DOMContentLoaded', add);
  }, opt('safe').split(',').map(Number));
}
await page.goto(base + opt('hash', ''));
await page.waitForTimeout(Number(opt('settle', '700')));

for (const step of steps) {
  const [kind, ...restParts] = step.split(':');
  const rest = restParts.join(':');
  if (kind === 'click') await page.click(rest);
  else if (kind === 'tap') {
    const [x, y] = rest.split(',').map(Number);
    await page.touchscreen.tap(x, y);
  } else if (kind === 'drag') {
    const [x1, y1, x2, y2] = rest.split(',').map(Number);
    await page.mouse.move(x1, y1);
    await page.mouse.down();
    for (let i = 1; i <= 8; i++) await page.mouse.move(x1 + ((x2 - x1) * i) / 8, y1 + ((y2 - y1) * i) / 8);
    await page.mouse.up();
  } else if (kind === 'wait') await page.waitForTimeout(Number(rest));
  else if (kind === 'eval') console.log(JSON.stringify(await page.evaluate(rest)));
  else if (kind === 'solve') await page.evaluate(() => window.__game.loadDesign(window.__game.level.solution));
  else if (kind === 'test') await page.evaluate(() => window.__game.startTest());
  else if (kind === 'forward') await page.evaluate((s) => window.__game.fastForward(s), Number(rest));
  else if (kind === 'shot') {
    mkdirSync(dirname(rest), { recursive: true });
    const clip = opt('clip');
    await page.screenshot({ path: rest, clip: clip ? Object.fromEntries(clip.split(',').map((v, i) => [['x', 'y', 'width', 'height'][i], Number(v)])) : undefined });
    console.log('saved', rest);
  } else throw new Error('unknown step ' + step);
}
if (errors.length) console.log('ERRORS:\n' + errors.join('\n'));
await browser.close();
