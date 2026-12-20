/**
 * Walks through every screen, panel and level of the game at iPad and iPhone sizes and
 * reports what a careful eye would: text cut off or spilling out of its box, things
 * hanging off the screen, controls sitting on top of each other, targets too small
 * for a finger.
 *
 *   npm run build && npm run preview     (in another terminal)
 *   node scripts/layout-check.mjs [--url http://127.0.0.1:4173/] [--engine chromium|webkit]
 *                                 [--device ipad-landscape] [--level le-mat] [--shots shots/layout]
 *                                 [--menus]   (the menus, the notebook and the workshop only: no level)
 */
import { mkdirSync } from 'node:fs';
import { chromium, webkit } from 'playwright';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf('--' + name);
  return i >= 0 ? args[i + 1] : fallback;
};
const base = opt('url', 'http://127.0.0.1:4173/');
const engine = opt('engine', 'chromium');
const shots = opt('shots');
const onlyLevel = opt('level');
const menusOnly = args.includes('--menus');
const PATIENCE = 180000;
// The walk leaves no handle on the page behind: `locator(...).waitFor()` rather than
// `waitForSelector`, which returns one. A handle on an element keeps its whole tree alive once the
// screen has changed, and a handle on the game keeps the game: six pages walking forty-seven
// levels each then held a gigabyte and a half apiece, by the walk's own doing.

// Sizes in points, with the margins each device reserves for its rounded corners, its
// camera housing and its home indicator (top, right, bottom, left).
const DEVICES = [
  { name: 'ipad-landscape', width: 1366, height: 1024, dpr: 1, safe: [0, 0, 20, 0] },
  { name: 'ipad-portrait', width: 1024, height: 1366, dpr: 1, safe: [0, 0, 20, 0] },
  { name: 'ipad-mini-landscape', width: 1133, height: 744, dpr: 1, safe: [0, 0, 20, 0] },
  { name: 'iphone-landscape', width: 852, height: 393, dpr: 2, safe: [0, 59, 21, 59] },
  { name: 'iphone-portrait', width: 393, height: 852, dpr: 2, safe: [59, 0, 34, 0] },
  { name: 'iphone-se-landscape', width: 667, height: 375, dpr: 2, safe: [0, 0, 0, 0] },
].filter((d) => !opt('device') || d.name === opt('device'));

const storage = JSON.stringify({
  version: 1,
  levels: {},
  designs: {},
  settings: { sound: false, slowMotion: false, unlockAll: true, seenLessons: [], haptics: true, tips: ['probe'] },
});

/** Runs in the page: everything that looks wrong on the screen as it is now. */
function audit(safe) {
  const out = [];
  const vw = innerWidth;
  const vh = innerHeight;
  const shown = (el) => {
    for (let e = el; e && e.id !== 'app'; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.05) return false;
    }
    const r = el.getBoundingClientRect();
    return r.width > 0.5 && r.height > 0.5;
  };
  const ownText = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
  const name = (el) => el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).join('.') : '');
  const path = (el) => {
    const parts = [];
    for (let e = el; e && e.id !== 'app' && parts.length < 3; e = e.parentElement) parts.unshift(name(e));
    return parts.join(' > ');
  };
  const scroller = (el) => {
    for (let e = el.parentElement; e && e.id !== 'app'; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (/auto|scroll/.test(cs.overflowY) || /auto|scroll/.test(cs.overflowX)) return e;
    }
    return null;
  };
  const say = (kind, el, extra = '') => out.push({ kind, where: path(el), text: (el.innerText || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 60), extra });

  for (const el of document.querySelectorAll('#app *')) {
    if (el.tagName === 'CANVAS' || (el.closest('svg') && el.tagName.toLowerCase() !== 'svg')) continue;
    if (!shown(el)) continue;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const block = cs.display !== 'inline' && cs.display !== 'contents';

    if (block && (ownText(el) || el.tagName === 'BUTTON')) {
      const dx = el.scrollWidth - el.clientWidth;
      const dy = el.scrollHeight - el.clientHeight;
      const scrolls = /auto|scroll/.test(cs.overflowX + cs.overflowY);
      if (dx > 1 && !scrolls) say(cs.overflowX === 'visible' ? 'spills out sideways' : 'cut off sideways', el, dx + ' px');
      if (dy > 1 && !scrolls && cs.overflowY !== 'visible') say('cut off vertically', el, dy + ' px');
    }

    const within = scroller(el);
    if (!within) {
      if (r.left < -1 || r.right > vw + 1 || r.top < -1 || r.bottom > vh + 1) {
        // Backdrops and full-bleed layers are meant to cover the screen and beyond.
        if (!/scrim|result-wrap|play-canvas|attract|backdrop/.test(name(el))) say('hangs off the screen', el, `${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}×${Math.round(r.height)}`);
      }
    } else {
      const box = within.getBoundingClientRect();
      if (r.left < box.left - 1 || r.right > box.right + 1) say('wider than its scrolling area', el, `${Math.round(r.right - box.right)} px`);
    }

    // Apple asks for 44 points; half a point is lost to rounding on some screens.
    if (el.tagName === 'BUTTON' || el.tagName === 'A' || (el.tagName === 'LABEL' && el.querySelector('input'))) {
      if (Math.min(r.width, r.height) < 43) say('too small for a finger', el, `${Math.round(r.width)}×${Math.round(r.height)}`);
      // Nothing to touch under the camera housing, the rounded corners or the home indicator.
      const [top, right, bottom, left] = safe;
      if (!within && (r.top < top - 1 || r.left < left - 1 || r.right > vw - right + 1 || r.bottom > vh - bottom + 1)) {
        say('enters the margin the device reserves', el, `${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}×${Math.round(r.height)}`);
      }
    }
  }

  // Held sideways, a screen has no height to spare: each bar of the interface keeps to one line.
  if (vw > vh) {
    for (const bar of document.querySelectorAll('.hud-top, .hud-bottom')) {
      const tops = [...bar.children].filter(shown).map((c) => c.getBoundingClientRect().top);
      if (tops.length && Math.max(...tops) - Math.min(...tops) > 12) say('takes two lines', bar);
    }
  }

  const hud = [...document.querySelectorAll('.hud-top > *, .hud-bottom > *, .toast, .probe')].filter(shown);
  for (let i = 0; i < hud.length; i++) {
    for (let j = i + 1; j < hud.length; j++) {
      if (hud[i].contains(hud[j]) || hud[j].contains(hud[i])) continue;
      const a = hud[i].getBoundingClientRect();
      const b = hud[j].getBoundingClientRect();
      const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (w > 2 && h > 2) say('overlaps ' + name(hud[j]), hud[i], `${Math.round(w)}×${Math.round(h)}`);
    }
  }
  return out;
}

const launcher = engine === 'webkit' ? webkit : chromium;
const browser = await launcher.launch(engine === 'webkit' ? {} : { executablePath: process.env.CHROME_PATH ?? '/usr/local/bin/google-chrome', args: ['--no-sandbox', '--enable-unsafe-swiftshader'] });

let problems = 0;
let screens = 0;
/** Screens looked at, device by device: every device is walked through the same ones. */
const walked = new Map();

async function run(device) {
  const context = await browser.newContext({
    viewport: { width: device.width, height: device.height },
    deviceScaleFactor: shots ? device.dpr : 1,
    hasTouch: true,
    isMobile: engine !== 'webkit',
    locale: 'fr-FR',
  });
  await context.addInitScript((data) => localStorage.setItem('atelier-des-ponts.v1', data), storage);
  // A browser has no such margins: the device's are imposed on the variables the styles read.
  await context.addInitScript(([top, right, bottom, left]) => {
    const style = document.createElement('style');
    style.textContent = `:root { --sat: ${top}px !important; --sar: ${right}px !important; --sab: ${bottom}px !important; --sal: ${left}px !important; }`;
    const add = () => document.head.append(style);
    if (document.head) add();
    else document.addEventListener('DOMContentLoaded', add);
  }, device.safe);
  const page = await context.newPage();
  // Six devices walk at once, and the machine may be busy with other things: a click
  // that has to wait a minute for two steady frames is not a fault of the game.
  page.setDefaultTimeout(PATIENCE);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const seen = new Set();

  const look = async (state, settle = 420) => {
    await page.waitForTimeout(settle);
    // A panel still sliding into place is not where it will be read.
    await page.evaluate(() => {
      const ending = document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity);
      return Promise.race([Promise.allSettled(ending.map((a) => a.finished)), new Promise((r) => setTimeout(r, 1500))]);
    });
    screens++;
    walked.set(device.name, (walked.get(device.name) ?? 0) + 1);
    const found = await page.evaluate(audit, device.safe);
    if (shots) {
      mkdirSync(shots, { recursive: true });
      await page.screenshot({ path: `${shots}/${device.name}-${state.replace(/[^a-z0-9-]+/gi, '_')}.png` });
    }
    for (const f of found) {
      const line = `${f.kind}: ${f.where}${f.text ? ' “' + f.text + '”' : ''}${f.extra ? ' [' + f.extra + ']' : ''}`;
      // The same control with the same fault on twenty screens is one problem, not twenty.
      const key = f.kind + '|' + f.where.split(' > ').pop() + '|' + f.text;
      if (seen.has(key)) continue;
      seen.add(key);
      problems++;
      console.log(`${device.name} · ${state} · ${line}`);
    }
  };
  const go = async (hash) => {
    await page.goto(base + hash);
    await page.waitForTimeout(250);
  };
  /** Where the site lies on the screen: the origin of its coordinates, in points, and the scale. */
  const framing = () =>
    page.evaluate(() => {
      const c = window.__game.camera;
      return { x: c.sx(0), y: c.sy(0), scale: c.scale };
    });
  const closeSheet = async () => {
    const close = page.locator('.sheet .sheet-close').last();
    if (await close.count()) await close.click();
    else await page.locator('.sheet .btn.primary').last().click();
    await page.locator('.scrim').first().waitFor({ state: 'detached' });
    await page.waitForTimeout(60);
  };
  const finish = async () => {
    for (let k = 0; k < 80; k++) {
      const done = await page.evaluate(() => {
        const g = window.__game;
        if (g.world && g.world.status === 'running') g.fastForward(1);
        return !!g.outcome.value;
      });
      if (done) break;
      await page.waitForTimeout(60);
    }
    await page.locator('.sheet.result').first().waitFor({ timeout: PATIENCE });
  };

  if (!onlyLevel) {
    await go('#/');
    await look('home', 900);
    await go('#/niveaux');
    await look('levels');
    await page.evaluate(() => document.querySelector('.page-scroll')?.scrollTo(0, 1e6));
    await look('levels, end of the list', 200);
    // The same list as a new player sees it: worlds closed, each saying what opens it.
    const unlockAll = page.locator('.switch-row', { hasText: 'Tout débloquer' }).locator('input');
    await go('#/reglages');
    await unlockAll.click();
    await go('#/niveaux');
    await look('levels, nothing unlocked');
    await page.evaluate(() => document.querySelector('.page-scroll')?.scrollTo(0, 1e6));
    await look('levels, nothing unlocked, end of the list', 200);
    await go('#/reglages');
    await unlockAll.click();
    await look('settings');
    // The progression as a code: the code to take away, then the box a code is pasted into.
    const transfer = (label) => page.locator('.transfer .btn', { hasText: label });
    await transfer('Exporter').click();
    await page.waitForFunction(() => document.querySelector('.code-box')?.value.length > 20);
    await page.evaluate(() => document.querySelector('.transfer')?.scrollIntoView({ block: 'center' }));
    await look('settings, exporting the progression', 200);
    await transfer('Fermer').click();
    await transfer('Importer').first().click();
    await page.locator('.code-box').fill('pas un code');
    await page.locator('.transfer .btn.primary').click();
    await page.locator('.transfer-note').first().waitFor();
    await page.evaluate(() => document.querySelector('.transfer')?.scrollIntoView({ block: 'center' }));
    await look('settings, a code refused', 200);
    await transfer('Annuler').click();
    await page.evaluate(() => document.querySelector('.page-scroll')?.scrollTo(0, 0));
    await page.getByText('Recommencer à zéro').click();
    await look('settings, confirming a reset', 200);
    await go('#/atelier');
    await look('workshop');
    await page.evaluate(() => document.querySelector('.page-scroll')?.scrollTo(0, 1e6));
    await look('workshop, end of the page', 200);
    await go('#/carnet');
    await look('notebook');
    const lessons = await page.locator('.lesson-tile:not(.locked)').count();
    for (let i = 0; i < lessons; i++) {
      await page.locator('.lesson-tile:not(.locked)').nth(i).click();
      await look(`lesson ${i + 1}`, 320);
      await closeSheet();
    }
    await go('#/atelier/chantier');
    await page.waitForFunction(() => !!window.__game);
    await look('workshop site');
    await page.click('.hud-title');
    await look('workshop site, conditions');
    await closeSheet();

    // The fullest screen of the game: the river under a storm, with every material, the floats and a convoy.
    await go('#/atelier');
    await page.locator('.option-card', { hasText: 'Le fleuve' }).click();
    await page.locator('.chip-toggle', { hasText: 'Orage' }).click();
    for (const i of [2, 3, 4]) await page.locator('.vehicle-toggle').nth(i).click();
    await look('workshop, river under a storm', 200);
    await go('#/atelier/chantier');
    await page.waitForFunction(() => !!window.__game?.level.floats);
    await look('workshop river');
    await page.click('.hud-title');
    await look('workshop river, conditions');
    await closeSheet();
    await page.evaluate(() => {
      const g = window.__game;
      g.loadDesign({ members: [{ x1: 0, y1: 0, x2: 2, y2: 0, mat: 'road' }], floats: [] });
      g.startTest();
    });
    await look('workshop river, testing', 1500);
    // The other view of the colours has its own legend.
    await page.click('.hud-bottom.sim .views button:nth-child(2)');
    await look('workshop river, testing, kinds of effort', 200);
    await page.click('.hud-bottom.sim .views button:nth-child(1)');
    await page.locator('.sheet.result').first().waitFor({ timeout: PATIENCE });
    await look('workshop river, failure', 500);
  }

  await go('#/niveaux');
  // The list appears once the screen has changed scene: without this wait, a busy machine finds no level and checks none.
  await page.locator('.level-card').first().waitFor();
  const ids = await page.evaluate(() => [...document.querySelectorAll('.level-card')].map((c, i) => i));
  const materialsSeen = new Set();
  for (const i of menusOnly ? [] : ids) {
    await go('#/niveaux');
    await page.locator('.level-card').first().waitFor();
    const previous = await page.evaluate(() => window.__game?.level.id ?? '');
    await page.locator('.level-card').nth(i).click();
    await page.waitForFunction((prev) => window.__game && window.__game.level.id !== prev, previous);
    const id = await page.evaluate(() => window.__game.level.id);
    if (onlyLevel && id !== onlyLevel) continue;
    await page.locator('.sheet.brief').first().waitFor();
    await look(`${id}: briefing`);
    await page.click('.sheet.brief .btn.primary');
    await look(`${id}: building`, 1500);
    // On a busy machine the view may still be gliding to the site: its framing is read once it is there.
    await page.waitForFunction(() => !window.__game.camera.gliding);
    const home = await framing();

    await page.click('.btn-round.hint');
    for (let k = 0; k < 3; k++) {
      await page.locator('.hint-list .btn:not([disabled])').first().click();
      await page.waitForTimeout(80);
    }
    await look(`${id}: hints`, 300);
    await closeSheet();

    if (await page.locator('.hud-weather').count()) {
      await page.click('.hud-weather');
      await look(`${id}: conditions`, 300);
      await closeSheet();
    }

    const picks = await page.locator('.palette .mat').count();
    for (let k = 0; k < picks; k++) {
      const label = await page.locator('.palette .mat').nth(k).locator('.mat-name').innerText();
      if (materialsSeen.has(label)) continue;
      materialsSeen.add(label);
      // The first touch picks the material, the next one opens its sheet.
      await page.locator('.palette .mat').nth(k).click();
      if (!(await page.locator('.sheet').count())) await page.locator('.palette .mat').nth(k).click();
      await look(`${id}: sheet of ${label}`, 300);
      await closeSheet();
    }

    // A bridge that fails, then the one that works.
    await page.evaluate(() => {
      const g = window.__game;
      g.ghost.value = false;
      const solution = g.level.solution;
      const deck = solution.members.filter((m) => m.mat === 'road');
      // Where the deck alone is the answer, a single piece of it is the bridge that fails.
      const bare = deck.length < solution.members.length || solution.floats.length > 0;
      g.loadDesign({ members: bare ? deck : deck.slice(0, 1), floats: [] });
    });
    await page.click('.btn-test');
    await look(`${id}: testing`, 500);
    await finish();
    await look(`${id}: failure`, 700);
    await page.locator('.sheet.result .btn', { hasText: 'Modifier le pont' }).click();
    await page.locator('.result-wrap').first().waitFor({ state: 'detached' });
    // Back on the plan, the site is where the player left it: the bars that slide back in must not shift it.
    await page.waitForTimeout(700);
    await page.waitForFunction(() => !window.__game.camera.gliding);
    const back = await framing();
    const shift = Math.max(Math.abs(back.x - home.x), Math.abs(back.y - home.y));
    if (shift > 1 || Math.abs(back.scale / home.scale - 1) > 0.002) {
      problems++;
      console.log(`${device.name} · ${id}: back from a test · the site has moved by ${(back.x - home.x).toFixed(1)}, ${(back.y - home.y).toFixed(1)} points (scale ${home.scale.toFixed(2)} → ${back.scale.toFixed(2)})`);
    }
    await page.evaluate(() => window.__game.loadDesign(window.__game.level.solution));
    await page.click('.btn-test');
    await page.waitForTimeout(300);
    // Read a bar while the bridge is loaded.
    await page.evaluate(() => {
      const g = window.__game;
      g.fastForward(1.5);
      const m = g.level.solution.members[Math.floor(g.level.solution.members.length / 2)];
      const r = g.canvas.getBoundingClientRect();
      const x = r.left + g.camera.sx((m.x1 + m.x2) / 2);
      const y = r.top + g.camera.sy((m.y1 + m.y2) / 2);
      for (const type of ['pointerdown', 'pointerup']) g.canvas.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: 7, pointerType: 'touch', isPrimary: true, bubbles: true }));
    });
    await look(`${id}: probing a bar`, 350);
    await finish();
    await look(`${id}: success`, 1500);
  }

  if (errors.length) {
    problems += errors.length;
    console.log(`${device.name} · errors:\n  ` + [...new Set(errors)].join('\n  '));
  }
  await context.close();
}

await Promise.all(DEVICES.map(run));
await browser.close();
if (new Set(walked.values()).size > 1) {
  problems++;
  console.log('the devices were not walked through the same screens: ' + [...walked].map(([name, n]) => `${name} ${n}`).join(', '));
}
console.log(problems ? `\n${problems} problem(s) on ${screens} screens (${engine})` : `\nNothing to report on ${screens} screens (${engine})`);
process.exit(problems ? 1 : 0);
