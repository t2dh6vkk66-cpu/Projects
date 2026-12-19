/**
 * Turns the screen of a phone several times on a level, and checks that each turn ends with the
 * site framed exactly as it is when the level is opened that way round.
 *
 * On a device, the margins of the screen (camera housing, home indicator) change a little after
 * its size, and nothing announces it: here they change 60 ms after, then 400 ms after.
 *
 *   node scripts/turn-check.mjs [chromium|webkit] [url] [level]
 */
import { chromium, webkit } from 'playwright';
const [engine = 'chromium', url = 'http://127.0.0.1:4173/', level = 'premiers-pas'] = process.argv.slice(2);
const sizes = { upright: { width: 393, height: 852 }, side: { width: 852, height: 393 } };
const safe = { upright: [59, 0, 34, 0], side: [0, 59, 21, 59] };
const browser = engine === 'webkit' ? await webkit.launch() : await chromium.launch({ executablePath: '/usr/local/bin/google-chrome', args: ['--no-sandbox', '--enable-unsafe-swiftshader'] });
const storage = JSON.stringify({ version: 1, levels: {}, designs: {}, settings: { sound: false, slowMotion: false, unlockAll: true, seenLessons: [], haptics: true, tips: ['probe'] } });
async function open(which) {
  const context = await browser.newContext({ viewport: sizes[which], deviceScaleFactor: 2, hasTouch: true, isMobile: engine !== 'webkit', locale: 'fr-FR' });
  await context.addInitScript((data) => localStorage.setItem('atelier-des-ponts.v1', data), storage);
  // The margins of the device, known from the start as on a real one, and changed later at will.
  await context.addInitScript(([t, r, b, l]) => {
    const style = document.createElement('style');
    window.__setSafe = (t, r, b, l) => { style.textContent = `:root { --sat: ${t}px !important; --sar: ${r}px !important; --sab: ${b}px !important; --sal: ${l}px !important; }`; };
    window.__setSafe(t, r, b, l);
    const add = () => document.head.append(style);
    if (document.head) add(); else document.addEventListener('DOMContentLoaded', add);
  }, safe[which]);
  const page = await context.newPage();
  await page.goto(url + '#/jouer/' + level);
  await page.waitForFunction(() => !!window.__game);
  await page.click('.sheet.brief .btn.primary');
  await page.waitForTimeout(2500);
  return { context, page };
}
// The margins of the device follow the way it is held, a little after the screen has turned.
async function setSafe(page, which) {
  await page.evaluate(([t, r, b, l]) => window.__setSafe(t, r, b, l), safe[which]);
}
const where = (page) => page.evaluate(() => { const c = window.__game.camera; const r = (n) => Math.round(n * 10) / 10; return { x: r(c.sx(0)), y: r(c.sy(0)), scale: r(c.scale), w: c.width, h: c.height }; });
const reference = {};
for (const which of ['upright', 'side']) {
  const { context, page } = await open(which);
  reference[which] = await where(page);
  await context.close();
}
console.log(engine, 'opened upright', JSON.stringify(reference.upright), '| opened on its side', JSON.stringify(reference.side));
const { page } = await open('upright');
let bad = 0;
const turns = ['side', 'upright', 'side', 'upright', 'side', 'upright'];
for (const [i, which] of turns.entries()) {
  await page.setViewportSize(sizes[which]);
  // On a device the margins change a few frames after the size; on odd turns, a long while after.
  await page.waitForTimeout(i % 2 ? 400 : 60);
  await setSafe(page, which);
  await page.waitForTimeout(2200);
  const now = await where(page);
  const ref = reference[which];
  const off = Math.abs(now.x - ref.x) > 1 || Math.abs(now.y - ref.y) > 1 || Math.abs(now.scale - ref.scale) > 0.1;
  if (off) bad++;
  console.log(`turn ${i + 1} → ${which}: ${JSON.stringify(now)}${off ? '   ≠ the framing of a level opened this way' : ''}`);
}
console.log(bad ? `${bad} turn(s) left the site misframed (${engine})` : `Every turn ends on the framing of a fresh opening (${engine})`);
await browser.close();
process.exit(bad ? 1 : 0);
