/**
 * Plays the way a player does, with nothing unlocked by hand, and checks what the menus
 * open and close as levels are crossed: half a world opens the next one, and inside a
 * world one level may be stepped over.
 *
 *   npm run build && npm run preview     (in another terminal)
 *   node scripts/progress-check.mjs [url] [chromium|webkit]
 */
import { chromium, webkit } from 'playwright';

const base = process.argv[2] ?? 'http://127.0.0.1:4173/';
const engine = process.argv[3] ?? 'chromium';
const KEY = 'atelier-des-ponts.v1';

const browser =
  engine === 'webkit'
    ? await webkit.launch()
    : await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/local/bin/google-chrome', args: ['--no-sandbox', '--enable-unsafe-swiftshader'] });

let problems = 0;
const check = (what, ok, detail = '') => {
  if (!ok) problems++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${detail ? ' — ' + detail : ''}`);
};

const profile = (unlockAll) => ({
  version: 1,
  levels: {},
  designs: {},
  settings: { sound: false, slowMotion: false, unlockAll, seenLessons: [], haptics: true, tips: ['probe'] },
});

async function session(unlockAll = false) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 1024 }, deviceScaleFactor: 1, hasTouch: true, locale: 'fr-FR' });
  // Only where nothing is kept yet: what is played afterwards must stay.
  await context.addInitScript(
    ([key, data]) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, data);
    },
    [KEY, JSON.stringify(profile(unlockAll))],
  );
  const page = await context.newPage();
  page.setDefaultTimeout(120000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return { context, page, errors };
}

/** The list of levels as the player sees it: per world, whether it is closed, what it says, and which cards can be opened. */
async function list(page) {
  await page.goto(base + '#/niveaux');
  await page.locator('.level-card').first().waitFor();
  return page.evaluate(() =>
    [...document.querySelectorAll('section.world')].map((world) => ({
      name: world.querySelector('h2').textContent,
      closed: world.classList.contains('closed'),
      // The guillemets hold their words with no-break spaces.
      gate: (world.querySelector('.world-gate')?.textContent ?? '').replace(/\u00a0/g, ' ').trim(),
      open: [...world.querySelectorAll('.level-card')].map((card) => !card.disabled),
    })),
  );
}

/** Opens the n-th card of the list (counted over all worlds) and waits for its site. */
async function openCard(page, n) {
  await page.goto(base + '#/niveaux');
  await page.locator('.level-card').first().waitFor();
  const name = await page.locator('.level-card .level-name').nth(n).textContent();
  await page.locator('.level-card').nth(n).click();
  await page.waitForFunction((want) => document.querySelector('.hud-level')?.textContent.endsWith(want), name);
  await page.waitForFunction(() => !!window.__game);
  return name;
}

/** Crosses the level on screen with its reference bridge, through the game's own test. */
async function cross(page) {
  if (await page.locator('.sheet.brief').count()) await page.click('.sheet.brief .btn.primary');
  await page.evaluate(() => window.__game.loadDesign(window.__game.level.solution));
  await page.click('.btn-test');
  for (let i = 0; i < 4000; i++) {
    const over = await page.evaluate(() => {
      const g = window.__game;
      if (g.world && g.world.status === 'running') g.fastForward(1);
      return !!g.outcome.value;
    });
    if (over) break;
    await page.waitForTimeout(50);
  }
  await page.locator('.sheet.result').first().waitFor();
  return page.evaluate(() => window.__game.outcome.value?.success === true);
}

/** From here on, nothing is unlocked by hand. */
async function lockAgain(page) {
  await page.evaluate((key) => {
    const store = JSON.parse(localStorage.getItem(key));
    store.settings.unlockAll = false;
    localStorage.setItem(key, JSON.stringify(store));
  }, KEY);
  await page.goto(base);
  await page.reload();
  await page.locator('.home').first().waitFor();
}

const crossedWell = (success) => success === true;

// ───────────────────────────── A new player ─────────────────────────────
{
  const { context, page, errors } = await session();
  await page.goto(base);
  await page.locator('.home').first().waitFor();
  const start = (await page.locator('.home .btn.primary.big').textContent()).trim().replace(/\s+/g, ' ');
  check('a new player is offered the first level', /Jouer/.test(start) && /Niveau 1\b/.test(start), start);

  const worlds = await list(page);
  const need = Math.ceil(worlds[0].open.length / 2);
  check('the first world is open, with its first two levels only', !worlds[0].closed && worlds[0].open.join() === worlds[0].open.map((_, i) => i < 2).join(), worlds[0].open.join());
  check(
    'every other world is closed, and names the world that opens it',
    worlds.slice(1).every((w, i) => w.closed && w.open.every((o) => !o) && w.gate.includes(`« ${worlds[i].name} »`)),
    worlds[1].gate,
  );
  check('the second world asks for half the first', worlds[1].gate.startsWith(`Encore ${need} niveaux`), worlds[1].gate);

  // A closed level cannot be reached by its address either.
  await page.goto(base + '#/jouer/le-pont-suspendu');
  await page.locator('.level-card, .btn-test').first().waitFor();
  check('the address of a closed level leads to the list', (await page.locator('.level-card').count()) > 0 && (await page.locator('.btn-test').count()) === 0);

  // Cross the first level: "Niveau suivant" leads to the second, and the third opens.
  await openCard(page, 0);
  check('the first level is crossed with its reference bridge', crossedWell(await cross(page)));
  await page.click('.sheet.result .btn.primary');
  await page.waitForFunction(() => /^2\. /.test(document.querySelector('.hud-level')?.textContent ?? ''));
  check('"Niveau suivant" leads to the second level', true, await page.locator('.hud-level').textContent());
  let after = await list(page);
  check('crossing the first level opens the third', after[0].open.join() === after[0].open.map((_, i) => i < 3).join(), after[0].open.join());

  // Step over the second level: cross the third, and the fourth and fifth open.
  await openCard(page, 2);
  check('the third level is crossed, the second left aside', crossedWell(await cross(page)));
  after = await list(page);
  check('the fourth and the fifth are open, the sixth is not', after[0].open.join() === after[0].open.map((_, i) => i < 5).join(), after[0].open.join());
  check('the second world is still closed, two levels nearer', after[1].closed && new RegExp(`^Encore ${need - 2} niveaux?`).test(after[1].gate), after[1].gate);

  await page.goto(base);
  await page.locator('.home').first().waitFor();
  const onward = (await page.locator('.home .btn.primary.big').textContent()).trim().replace(/\s+/g, ' ');
  check('"Continuer" leads on from the furthest level crossed, not back to the one stepped over', /Continuer/.test(onward) && /Niveau 4\b/.test(onward), onward);
  check('no error in the page', errors.length === 0, errors.join(' | '));
  await context.close();
}

// ───────────────────────────── Half a world, whichever half ─────────────────────────────
{
  const { context, page, errors } = await session(true);
  const worlds = await list(page);
  const count = worlds[0].open.length;
  const need = Math.ceil(count / 2);
  // The last level of the first world alone: the second world stays closed.
  await openCard(page, count - 1);
  check('the last level of the first world is crossed', crossedWell(await cross(page)));
  await lockAgain(page);
  let after = await list(page);
  check('one level is not half a world', after[1].closed && new RegExp(`^Encore ${need - 1} niveaux?`).test(after[1].gate), after[1].gate);
  check('a level that has been crossed stays open', after[0].open[count - 1] === true, after[0].open.join());
  // Crossing it again: "Niveau suivant" has nowhere open to lead, and shows the list.
  await openCard(page, count - 1);
  check('the last level of the first world is crossed again', crossedWell(await cross(page)));
  await page.click('.sheet.result .btn.primary');
  await page.locator('.level-card').first().waitFor();
  check('"Niveau suivant" before a closed world leads to the list', (await page.locator('.btn-test').count()) === 0);

  // The rest of the last half, still none of the first levels.
  await page.evaluate((key) => {
    const store = JSON.parse(localStorage.getItem(key));
    store.settings.unlockAll = true;
    localStorage.setItem(key, JSON.stringify(store));
  }, KEY);
  await page.reload();
  for (let i = count - need; i < count - 1; i++) {
    await openCard(page, i);
    check(`level ${i + 1} is crossed`, crossedWell(await cross(page)));
  }
  await lockAgain(page);
  after = await list(page);
  const expected = after[0].open.map((_, i) => i < 2 || i >= count - need);
  check('the last half of the first world is crossed, the first levels are not', after[0].open.join() === expected.join(), after[0].open.join());
  check('the second world is open, with its first two levels', !after[1].closed && after[1].gate === '' && after[1].open.join() === after[1].open.map((_, i) => i < 2).join(), after[1].open.join());
  check('the third world is closed', after[2].closed && after[2].gate.includes(`« ${after[1].name} »`), after[2].gate);
  check('no error in the page', errors.length === 0, errors.join(' | '));
  await context.close();
}

await browser.close();
console.log(problems ? `\n${problems} problem(s) (${engine})` : `\nProgress opens and closes as it should (${engine})`);
process.exit(problems ? 1 : 0);
