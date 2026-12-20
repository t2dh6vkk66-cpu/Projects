/**
 * Plays every level in a headless browser with its reference bridge, through the
 * real interface, and prints the stars obtained.
 *   node scripts/play-all.mjs [url]
 */
import { chromium } from 'playwright';

const base = process.argv[2] ?? 'http://127.0.0.1:4173/';
const storage = JSON.stringify({ version: 1, levels: {}, designs: {}, settings: { sound: false, slowMotion: true, unlockAll: true, seenLessons: [], haptics: true, tips: ['probe'] } });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/local/bin/google-chrome', args: ['--no-sandbox', '--enable-unsafe-swiftshader'] });
const context = await browser.newContext({ viewport: { width: 1194, height: 834 }, hasTouch: true });
await context.addInitScript((data) => localStorage.setItem('atelier-des-ponts.v1', data), storage);
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto(base + '#/niveaux');
await page.waitForTimeout(500);
const ids = await page.evaluate(() => [...document.querySelectorAll('.level-card')].length);
let failures = 0;
let previous = '';
for (let i = 0; i < ids; i++) {
  await page.goto(base + '#/niveaux');
  await page.locator('.level-card').first().waitFor();
  await page.locator('.level-card').nth(i).click();
  // The global still points at the previous level until the new one has mounted.
  await page.waitForFunction((prev) => window.__game && window.__game.level.id !== prev, previous);
  previous = await page.evaluate(() => window.__game.level.id);
  if (await page.locator('.sheet.brief .btn.primary').count()) await page.click('.sheet.brief .btn.primary');
  await page.waitForTimeout(250);
  const id = await page.evaluate(() => {
    const g = window.__game;
    g.loadDesign(g.level.solution);
    return g.level.id;
  });
  await page.click('.btn-test');
  // Skip ahead in chunks until the outcome is known, then let the result panel appear.
  // A minute of test at most: the longest road takes a slow cart some forty seconds.
  for (let k = 0; k < 60; k++) {
    const done = await page.evaluate(() => {
      const g = window.__game;
      if (g.world && g.world.status === 'running') g.fastForward(1);
      return !!g.outcome.value;
    });
    if (done) break;
    await page.waitForTimeout(150);
  }
  const o = await page.evaluate(() => window.__game.outcome.value);
  const stars = o ? Number(o.stars.crossed) + Number(o.stars.intact) + Number(o.stars.thrifty) : -1;
  const ok = o && o.success && o.broken === 0;
  if (!ok) failures++;
  console.log(String(i + 1).padStart(2), id.padEnd(18), ok ? 'OK ' : 'FAIL', '★'.repeat(Math.max(0, stars)), o ? `${o.cost} € peak ${(o.peak * 100).toFixed(0)}%` : 'no outcome');
}
if (errors.length) console.log('ERRORS:\n' + [...new Set(errors)].join('\n'));
await browser.close();
process.exit(failures || errors.length ? 1 : 0);
