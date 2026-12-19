/**
 * Carries a progression from one browser to another through the settings, as a player does:
 * two levels crossed on a tablet, the code exported and copied, pasted on a phone that has
 * nothing, and what the phone then shows. Also what is not a code, and the same code twice.
 *
 *   npm run build && npm run preview     (in another terminal)
 *   node scripts/transfer-check.mjs [url] [chromium|webkit]
 */
import { chromium, webkit } from 'playwright';
const [url = 'http://127.0.0.1:4173/', engine = 'chromium'] = process.argv.slice(2);
const shots = process.env.SHOTS;
const browser = engine === 'webkit' ? await webkit.launch() : await chromium.launch({ executablePath: '/usr/local/bin/google-chrome', args: ['--no-sandbox', '--enable-unsafe-swiftshader'] });
let problems = 0;
const check = (what, ok, detail = '') => { if (!ok) problems++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${detail ? ' — ' + detail : ''}`); };
const open = async (size) => {
  const context = await browser.newContext({ viewport: size, deviceScaleFactor: 2, hasTouch: true, locale: 'fr-FR', ...(engine === 'chromium' ? { permissions: ['clipboard-read', 'clipboard-write'] } : {}) });
  const page = await context.newPage();
  page.setDefaultTimeout(120000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return { context, page, errors };
};
// The first player crosses two levels, then takes the code away.
const a = await open({ width: 1366, height: 1024 });
await a.page.goto(url);
await a.page.locator('.home').first().waitFor();
for (const n of [0, 1]) {
  await a.page.goto(url + '#/niveaux');
  await a.page.locator('.level-card').first().waitFor();
  await a.page.waitForTimeout(400);
  await a.page.locator('.level-card').nth(n).click();
  await a.page.waitForFunction((n) => window.__game && document.querySelector('.hud-level')?.textContent.startsWith(n + 1 + '.'), n);
  if (await a.page.locator('.sheet.brief').count()) await a.page.click('.sheet.brief .btn.primary');
  await a.page.evaluate(() => window.__game.loadDesign(window.__game.level.solution));
  await a.page.click('.btn-test');
  for (let i = 0; i < 2000; i++) {
    const over = await a.page.evaluate(() => { const g = window.__game; if (g.world && g.world.status === 'running') g.fastForward(1); return !!g.outcome.value; });
    if (over) break;
    await a.page.waitForTimeout(50);
  }
  await a.page.locator('.sheet.result').first().waitFor();
}
await a.page.goto(url + '#/reglages');
await a.page.locator('.transfer').first().waitFor();
const before = await a.page.locator('.card', { hasText: 'Progression' }).locator('p').first().textContent();
await a.page.locator('.transfer .btn', { hasText: 'Exporter' }).click();
await a.page.waitForFunction(() => document.querySelector('.code-box')?.value.length > 20);
const code = await a.page.locator('.code-box').inputValue();
check('the settings give a code', /^PONTS[01]\.[A-Za-z0-9_-]+$/.test(code), `${code.length} characters: ${code.slice(0, 28)}…`);
if (shots) await a.page.screenshot({ path: `${shots}/transfer-export-${engine}.png` });
await a.page.locator('.transfer .btn', { hasText: 'Copier' }).click();
await a.page.locator('.transfer-note').first().waitFor();
const said = await a.page.locator('.transfer-note').textContent();
check('copying says what happened', /copié|Sélectionne/.test(said), said);
if (engine === 'chromium') check('the clipboard holds the code', (await a.page.evaluate(() => navigator.clipboard.readText())) === code);
check('no error on the first device', a.errors.length === 0, a.errors.join(' | '));
// The second player, on a phone held upright, with nothing: pastes the code.
const b = await open({ width: 393, height: 852 });
await b.page.goto(url + '#/reglages');
await b.page.locator('.transfer').first().waitFor();
const empty = await b.page.locator('.card', { hasText: 'Progression' }).locator('p').first().textContent();
await b.page.locator('.transfer .btn', { hasText: 'Importer' }).click();
await b.page.locator('.code-box').fill('pas un code');
await b.page.locator('.transfer .btn.primary').click();
await b.page.locator('.transfer-note').first().waitFor();
check('what is not a code is refused with words', /pas reconnu/.test(await b.page.locator('.transfer-note').textContent()), await b.page.locator('.transfer-note').textContent());
if (shots) await b.page.screenshot({ path: `${shots}/transfer-refused-${engine}.png` });
await b.page.locator('.code-box').fill('  ' + code.replace(/(.{50})/g, '$1\n') + '\n');
await b.page.locator('.transfer .btn.primary').click();
await b.page.waitForFunction(() => /importée|rien de plus/.test(document.querySelector('.transfer-note')?.textContent ?? ''));
const note = await b.page.locator('.transfer-note').textContent();
const after = await b.page.locator('.card', { hasText: 'Progression' }).locator('p').first().textContent();
check('the code brings the stars and the bridges', /importée/.test(note) && /2 ponts retrouvés/.test(note), note);
check('the settings count the same stars on both', after.trim() === before.trim() && after.trim() !== empty.trim(), `${empty.trim().slice(0, 22)}… → ${after.trim().slice(0, 22)}…`);
if (shots) await b.page.screenshot({ path: `${shots}/transfer-imported-${engine}.png` });
// The same code again changes nothing.
await b.page.locator('.transfer .btn', { hasText: 'Importer' }).click();
await b.page.locator('.code-box').fill(code);
await b.page.locator('.transfer .btn.primary').click();
await b.page.waitForFunction(() => /rien de plus/.test(document.querySelector('.transfer-note')?.textContent ?? ''));
check('the same code a second time brings nothing more, and says so', true, await b.page.locator('.transfer-note').textContent());
// The level list shows the stars, the bridge is on its site, and the third level is open.
await b.page.goto(url + '#/niveaux');
await b.page.locator('.level-card').first().waitFor();
const cards = await b.page.evaluate(() => [...document.querySelectorAll('.level-card')].slice(0, 4).map((c) => ({ stars: c.querySelectorAll('.level-stars .on').length, open: !c.disabled })));
check('the list shows the stars brought, and what they open', cards[0].stars >= 2 && cards[1].stars >= 2 && cards[2].open && cards[3].open, JSON.stringify(cards));
await b.page.locator('.level-card').nth(0).click();
await b.page.waitForFunction(() => !!window.__game);
await b.page.waitForTimeout(800);
const pieces = await b.page.evaluate(() => window.__game.editor.members.length);
check('the bridge left on the first site is there', pieces > 0, `${pieces} piece(s)`);
check('no error on the second device', b.errors.length === 0, b.errors.join(' | '));
await browser.close();
console.log(problems ? `\n${problems} problem(s) (${engine})` : `\nA progression travels as a code (${engine})`);
process.exit(problems ? 1 : 0);
