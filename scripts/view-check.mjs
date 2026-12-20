/**
 * What the view does during a test, level by level, with the reference bridge: the game's own
 * frame step is called sixty times a simulated second, without waiting for the screen.
 *
 * - Where the thing to watch is not the convoy (a bridge that opens, boats, boulders), the whole
 *   site stays in view from the first instant to the last.
 * - On a long road driven one way, seen whole at the start, the view closes in on the convoy.
 * - On a long road driven both ways, it draws in on the meeting, then opens again. Where the meeting
 *   fills the screen as it is (two convoys on two storeys, on a phone), it keeps the whole site.
 * - Everywhere: the test over, the view is back exactly where it was.
 *
 *   npm run build && npm run preview     (in another terminal)
 *   node scripts/view-check.mjs [url] [WxH] [level ...]
 */
import { chromium } from 'playwright';

const [url = 'http://127.0.0.1:4173/', size = '1366x1024', ...only] = process.argv.slice(2);
const [width, height] = size.split('x').map(Number);
const storage = JSON.stringify({
  version: 1,
  levels: {},
  designs: {},
  settings: { sound: false, slowMotion: false, unlockAll: true, seenLessons: [], haptics: true, tips: ['probe', 'rotate', 'serie', 'serie-sheet', 'serie-floats'] },
});
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/local/bin/google-chrome', args: ['--no-sandbox', '--enable-unsafe-swiftshader'] });
const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'fr-FR' });
await context.addInitScript((data) => localStorage.setItem('atelier-des-ponts.v1', data), storage);
const page = await context.newPage();
page.setDefaultTimeout(180000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

let problems = 0;
const report = (id, kind, ok, detail) => {
  if (!ok) problems++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${id.padEnd(26)} ${kind.padEnd(12)} ${detail}`);
};

await page.goto(url + '#/niveaux');
await page.locator('.level-card').first().waitFor();
const count = await page.locator('.level-card').count();
for (let i = 0; i < count; i++) {
  await page.goto(url + '#/niveaux');
  await page.locator('.level-card').first().waitFor();
  const previous = await page.evaluate(() => window.__game?.level.id ?? '');
  await page.locator('.level-card').nth(i).click();
  await page.waitForFunction((prev) => !!window.__game && window.__game.level.id !== prev, previous);
  const id = await page.evaluate(() => window.__game.level.id);
  if (only.length && !only.includes(id)) continue;
  if (await page.locator('.sheet.brief').count()) await page.click('.sheet.brief .btn.primary');
  await page.evaluate(() => window.__game.loadDesign(window.__game.level.solution));
  // The view glides to the site when a level opens: it is read once it is there.
  await page.waitForFunction(() => !window.__game.camera.gliding);
  // Where the view is before the test: read before the button is pressed, since the view may move from the first frame.
  const start = await page.evaluate(() => ({ scale: window.__game.camera.scale, cx: window.__game.camera.cx, cy: window.__game.camera.cy }));
  await page.click('.btn-test');
  const seen = await page.evaluate((start) => {
    const g = window.__game;
    const cam = g.camera;
    const level = g.level;
    const whole = g.zoomFloor / 0.9;
    const out = {
      kind: level.boats?.length || level.stages?.length || level.attacks?.length ? 'whole site' : !level.course ? 'short' : level.vehicles.some((v) => v.dir === -1) ? 'both ways' : 'one way',
      start,
      seenWhole: start.scale <= whole * 1.05,
      most: start.scale,
      least: start.scale,
      furthest: 0,
      room: 1,
      at2s: start.scale,
      status: '',
      time: 0,
    };
    g.paused.value = true;
    const dt = 1 / 60;
    for (let n = 0; n < 60 * 300 && g.world && g.world.status === 'running'; n++) {
      g.paused.value = false;
      g.stepSim(dt);
      g.paused.value = true;
      out.most = Math.max(out.most, cam.scale);
      out.least = Math.min(out.least, cam.scale);
      out.furthest = Math.max(out.furthest, Math.abs(cam.cx - start.cx));
      // How much closer than the whole site the meeting lets the view come, at its best moment.
      const target = g.meetingTarget();
      if (target) out.room = Math.max(out.room, target.scale / start.scale);
      if (n === 120) out.at2s = cam.scale;
      out.time = n / 60;
    }
    out.status = g.world ? g.world.status : 'none';
    g.paused.value = false;
    g.stopTest();
    out.back = { scale: cam.scale, cx: cam.cx, cy: cam.cy };
    return out;
  }, start);
  const pct = (a, b) => `${a.toFixed(1)} → ${b.toFixed(1)} px/m`;
  const home = Math.abs(seen.back.scale / seen.start.scale - 1) < 0.002 && Math.abs(seen.back.cx - seen.start.cx) * seen.start.scale < 1 && Math.abs(seen.back.cy - seen.start.cy) * seen.start.scale < 1;
  if (seen.status !== 'success') report(id, seen.kind, false, `the reference bridge did not cross (${seen.status})`);
  else if (!home) report(id, seen.kind, false, `after the test the view is not where it was: ${JSON.stringify(seen.start)} → ${JSON.stringify(seen.back)}`);
  else if (seen.kind === 'whole site') {
    const still = seen.most / seen.start.scale < 1.02 && seen.least / seen.start.scale > 0.98 && seen.furthest * seen.start.scale < 2;
    report(id, seen.kind, still, still ? `stays at ${seen.start.scale.toFixed(1)} px/m for the ${seen.time.toFixed(0)} s of the test` : `the view moved: ${pct(seen.least, seen.most)}, ${seen.furthest.toFixed(1)} m sideways`);
  } else if (seen.kind === 'both ways') {
    const drew = seen.most / seen.start.scale > 1.3;
    // The meeting never leaves room to come a third closer: the picture is the whole site, and the view keeps it.
    const full = seen.room < 1.3;
    const kept = seen.most / seen.start.scale < seen.room + 0.02 && seen.least / seen.start.scale > 0.98;
    if (full) report(id, seen.kind, kept, kept ? `keeps the whole site, which the meeting fills: ${pct(seen.start.scale, seen.most)}` : `the meeting fills the site, and the view moved: ${pct(seen.least, seen.most)}`);
    else report(id, seen.kind, drew, drew ? `draws in on the meeting: ${pct(seen.start.scale, seen.most)}` : `never drew in: ${pct(seen.start.scale, seen.most)}`);
  } else if (seen.kind === 'one way') {
    // Close enough already (a short course, a big screen): the view has no reason to close in.
    const wants = seen.seenWhole && seen.start.scale < 0.8 * Math.min(22, (width - 16) / 30);
    const closed = seen.at2s / seen.start.scale > 1.15;
    report(id, seen.kind, !wants || closed, wants ? (closed ? `closes in: ${pct(seen.start.scale, seen.at2s)} after 2 s` : `did not close in: ${pct(seen.start.scale, seen.at2s)} after 2 s`) : `already close: ${seen.start.scale.toFixed(1)} px/m`);
  } else report(id, seen.kind, true, `${pct(seen.least, seen.most)}`);
}
if (errors.length) {
  problems++;
  console.log('page errors: ' + [...new Set(errors)].slice(0, 3).join(' | '));
}
await browser.close();
console.log(problems ? `\n${problems} problem(s)` : '\nThe view does what each kind of level asks');
process.exit(problems ? 1 : 0);
