/**
 * Measures how long the game takes to draw a frame, level by level.
 *   node scripts/perf.mjs [level-id …]
 *   GAME_URL=http://127.0.0.1:5223/ node scripts/perf.mjs [level-id …]   against another dev server
 * Headless Chrome rasterises on the CPU, so the figures are far above those of a
 * tablet's GPU; they are useful to compare scenes and to spot a costly effect.
 */
import { chromium } from 'playwright';

const levels = process.argv.slice(2).length ? process.argv.slice(2) : ['le-triangle', 'la-houle', 'premiere-neige', 'coup-de-vent', 'le-grand-pont'];
const storage = JSON.stringify({ version: 1, levels: {}, designs: {}, settings: { sound: false, slowMotion: true, unlockAll: true, seenLessons: [], haptics: true, tips: ['probe'] } });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/local/bin/google-chrome', args: ['--no-sandbox', '--enable-unsafe-swiftshader'] });
const context = await browser.newContext({ viewport: { width: 1194, height: 834 }, deviceScaleFactor: 2, hasTouch: true });
await context.addInitScript((data) => localStorage.setItem('atelier-des-ponts.v1', data), storage);
const page = await context.newPage();
const measure = () =>
  page.evaluate(async () => {
    const g = window.__game;
    const parts = {};
    const wrap = (obj, name, label) => {
      const orig = obj[name].bind(obj);
      obj[name] = (...a) => {
        const t = performance.now();
        const r = orig(...a);
        parts[label] = (parts[label] ?? 0) + performance.now() - t;
        return r;
      };
      return () => (obj[name] = orig);
    };
    const undo = [wrap(g, 'render', 'render'), wrap(g, 'stepSim', 'physics'), wrap(g.scenery, 'drawSky', 'sky'), wrap(g.scenery, 'drawHills', 'hills'), wrap(g.scenery, 'drawTerrain', 'terrain'), wrap(g.scenery, 'drawProps', 'props'), wrap(g.scenery, 'drawWater', 'water'), wrap(g.fx, 'drawAir', 'air'), wrap(g.fx, 'drawLight', 'light'), wrap(g.fx, 'update', 'fx-update')];
    const start = g.tick;
    await new Promise((r) => setTimeout(r, 2500));
    const frames = g.tick - start;
    undo.forEach((u) => u());
    return Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, +(v / frames).toFixed(2)]).concat([['frames', frames]]));
  });
for (const id of levels) {
  await page.goto((process.env.GAME_URL ?? 'http://127.0.0.1:5173/') + '#/jouer/' + id);
  await page.reload();
  await page.waitForTimeout(600);
  await page.click('.btn.primary.wide');
  await page.evaluate(() => window.__game.loadDesign(window.__game.level.solution));
  await page.waitForTimeout(800);
  const build = await measure();
  await page.evaluate(() => window.__game.startTest());
  await page.waitForTimeout(1800);
  const sim = await measure();
  // The same moment of the test without the computed light: what shadows, reflections and beams cost.
  await page.evaluate(() => (window.__game.lighting = false));
  const plain = await measure();
  console.log(id.padEnd(16), 'build', JSON.stringify(build));
  console.log(' '.repeat(16), 'sim  ', JSON.stringify(sim));
  console.log(' '.repeat(16), 'plain', JSON.stringify(plain));
}
await browser.close();
