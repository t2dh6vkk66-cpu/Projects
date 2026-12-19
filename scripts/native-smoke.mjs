/**
 * Boots the production bundle the way the iOS app does, against a stand-in for the
 * native side, and checks everything the game asks of the system.
 *
 * The page gets the very script Capacitor injects into the app's web view
 * (native-bridge.js) and the method tables of the installed plugins, read from their
 * Swift sources. Only the last hop is replaced: calls that would reach Swift land here.
 *
 *   npm run build && npm run preview     (in another terminal)
 *   node scripts/native-smoke.mjs [url] [chromium|webkit]
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, webkit } from 'playwright';

const base = process.argv[2] ?? 'http://127.0.0.1:4173/';
const engine = process.argv[3] ?? 'chromium';
const KEY = 'atelier-des-ponts.v1';
const UA = {
  ipad: 'Mozilla/5.0 (iPad; CPU OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
};

// ───────────────────────────── The app's native half, as the page sees it ─────────────────────────────

function swiftFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? swiftFiles(path) : name.endsWith('.swift') ? [path] : [];
  });
}

const RETURNS = { CAPPluginReturnPromise: 'promise', CAPPluginReturnCallback: 'callback' };
const ALWAYS = [
  { name: 'addListener' },
  { name: 'removeListener' },
  { name: 'removeAllListeners', rtype: 'promise' },
  { name: 'checkPermissions', rtype: 'promise' },
  { name: 'requestPermissions', rtype: 'promise' },
];

/** What JSExport.swift hands to the page for every plugin compiled into the app. */
function pluginHeaders() {
  const roots = ['@capacitor/ios/Sources/Capacitor/Plugins', '@capacitor/app/ios', '@capacitor/haptics/ios', '@capacitor/preferences/ios', '@capacitor/splash-screen/ios'];
  const headers = [];
  for (const root of roots) {
    for (const file of swiftFiles(join('node_modules', root))) {
      const source = readFileSync(file, 'utf8');
      const name = /jsName = "(\w+)"/.exec(source)?.[1];
      if (!name) continue;
      const methods = [...source.matchAll(/CAPPluginMethod\(name: "(\w+)", returnType: (\w+)\)/g)].map((m) => ({ name: m[1], ...(RETURNS[m[2]] ? { rtype: RETURNS[m[2]] } : {}) }));
      headers.push({ name, methods: [...ALWAYS, ...methods] });
    }
  }
  return headers;
}

const headers = pluginHeaders();
const bridgeJs = readFileSync('node_modules/@capacitor/ios/Sources/Capacitor/assets/native-bridge.js', 'utf8');

/** One installed copy of the app: its preferences outlive the web view's own storage. */
class Device {
  constructor(kind, { silent = false, size } = {}) {
    this.kind = kind;
    this.silent = silent;
    this.size = size ?? (kind === 'ipad' ? { width: 1366, height: 1024 } : { width: 844, height: 390 });
    this.preferences = new Map();
    this.calls = [];
    this.listeners = new Map();
    this.errors = [];
  }

  async open(browser, hash = '') {
    this.context = await browser.newContext({ viewport: this.size, deviceScaleFactor: 2, hasTouch: true, userAgent: UA[this.kind], locale: 'fr-FR' });
    await this.context.exposeBinding('__toSwift', ({ page }, call) => this.receive(page, call));
    await this.context.addInitScript(`
      // What the screen holds at the very moment the page asks for the launch screen to be lifted.
      const behindSplash = () => {
        const canvas = document.querySelector('canvas');
        let drawn = false;
        try {
          const [r, g, b] = canvas.getContext('2d').getImageData(canvas.width >> 1, Math.round(canvas.height * 0.1), 1, 1).data;
          drawn = r + g + b > 0;
        } catch {}
        return { screen: !!document.querySelector('.home, .play'), drawn };
      };
      const toSwift = (call) => window.__toSwift(call.pluginId === 'SplashScreen' && call.methodName === 'hide' ? { ...call, behind: behindSplash() } : call);
      Object.defineProperty(window, 'webkit', { configurable: true, value: { messageHandlers: { bridge: { postMessage: toSwift } } } });
      window.Capacitor = { DEBUG: false, isLoggingEnabled: false, Plugins: {} };
      window.WEBVIEW_SERVER_URL = location.origin;
      window.CapacitorNativeConfig = { cookiesEnabled: false, httpEnabled: false };
    `);
    await this.context.addInitScript(bridgeJs);
    await this.context.addInitScript(`window.Capacitor.PluginHeaders = ${JSON.stringify(headers)};`);
    this.page = await this.context.newPage();
    this.page.on('pageerror', (e) => this.errors.push('pageerror: ' + e.message));
    this.page.on('console', (m) => m.type() === 'error' && this.errors.push('console: ' + m.text()));
    await this.page.goto(base + hash);
    return this.page;
  }

  /** A call from the page: what the Swift plugin would do with it. */
  async receive(page, call) {
    const { callbackId, pluginId, methodName, options } = call;
    this.calls.push({ plugin: pluginId, method: methodName, options, behind: call.behind });
    if (methodName === 'addListener') {
      this.listeners.set(pluginId + ':' + options.eventName, callbackId);
      return;
    }
    if (this.silent || callbackId === '-1') return;
    let data = {};
    if (pluginId === 'Preferences') {
      if (methodName === 'get') data = { value: this.preferences.get(options.key) ?? null };
      if (methodName === 'set') this.preferences.set(options.key, options.value);
      if (methodName === 'remove') this.preferences.delete(options.key);
    }
    await page.evaluate((result) => window.Capacitor.fromNative(result), { callbackId, pluginId, methodName, success: true, data }).catch(() => {});
  }

  /** The system notifies the page of an event it listens to. */
  async emit(plugin, eventName, data = {}) {
    const callbackId = this.listeners.get(plugin + ':' + eventName);
    if (!callbackId) throw new Error(`the page does not listen to ${plugin}.${eventName}`);
    await this.page.evaluate((result) => window.Capacitor.fromNative(result), { callbackId, pluginId: plugin, methodName: 'addListener', success: true, data, save: true });
  }

  count(plugin, method) {
    return this.calls.filter((c) => c.plugin === plugin && c.method === method).length;
  }

  /**
   * Waits for the launch screen to be lifted, then a little more in case it were lifted twice.
   * On a busy machine the first picture may be seconds away: a fixed wait failed there for no fault of the game.
   */
  async whenLifted(patience = 30000) {
    const t0 = Date.now();
    while (this.count('SplashScreen', 'hide') === 0 && Date.now() - t0 < patience) await this.page.waitForTimeout(100);
    await this.page.waitForTimeout(400);
  }

  /** The launch screen is lifted once, and only over a screen that is already drawn. */
  async splashLifted() {
    // The request leaves once the first scene is drawn and the safe-area insets are in, or a quarter of a
    // second later where there are none (as here): it is given the time to arrive.
    for (let k = 0; k < 40 && !this.count('SplashScreen', 'hide'); k++) await this.page.waitForTimeout(50);
    const lifts = this.calls.filter((c) => c.plugin === 'SplashScreen' && c.method === 'hide');
    return { ok: lifts.length === 1 && lifts[0].behind.screen && lifts[0].behind.drawn, detail: lifts.length === 1 ? JSON.stringify(lifts[0].behind) : `${lifts.length} calls` };
  }
}

// ───────────────────────────── Checks ─────────────────────────────

let failures = 0;
function check(label, ok, detail = '') {
  if (!ok) failures++;
  console.log(`${ok ? '  ok  ' : '  FAIL'} ${label}${detail ? '  (' + detail + ')' : ''}`);
}

async function playFirstLevel(page) {
  await page.click('.home .btn.primary');
  await page.waitForFunction(() => !!window.__game);
  await page.locator('.sheet.brief .btn.primary').first().waitFor();
  await page.click('.sheet.brief .btn.primary');
  await page.waitForTimeout(400);
  await page.evaluate(() => window.__game.loadDesign(window.__game.level.solution));
  await page.click('.btn-test');
  // The result is shown a second of drawn frames after the last vehicle has arrived: on a busy
  // machine that draws two pictures a second, that second lasts ten.
  const t0 = Date.now();
  while (Date.now() - t0 < 120000) {
    const done = await page.evaluate(() => {
      const g = window.__game;
      if (g.world && g.world.status === 'running') g.fastForward(1);
      return !!g.outcome.value;
    });
    if (done) break;
    await page.waitForTimeout(150);
  }
  return page.evaluate(() => window.__game.outcome.value?.success === true);
}

const launcher = engine === 'webkit' ? webkit : chromium;
const browser = await launcher.launch(engine === 'webkit' ? {} : { executablePath: process.env.CHROME_PATH ?? '/usr/local/bin/google-chrome', args: ['--no-sandbox', '--enable-unsafe-swiftshader'] });
console.log(`Native smoke test, ${engine}, ${base}`);
console.log('plugins: ' + headers.map((h) => h.name).join(', '));

// 1. An iPad, first launch.
console.log('\niPad, first launch');
const ipad = new Device('ipad');
let page = await ipad.open(browser);
await page.locator('.home').first().waitFor({ timeout: 5000 }).catch(() => {});
check('the home screen appears', (await page.locator('.home').count()) === 1);
check('the page knows it runs inside the app', await page.evaluate(() => window.Capacitor.isNativePlatform() && window.Capacitor.getPlatform() === 'ios' && document.documentElement.classList.contains('native')));
check('saved progress is looked up in the native preferences', ipad.count('Preferences', 'get') === 1);
check('the app listens to the system: pause, resume, back', ['App:pause', 'App:resume', 'App:backButton'].every((k) => ipad.listeners.has(k)));
check('the typeface is the one that ships with the app', await page.evaluate(() => document.fonts.check('700 16px Nunito') && getComputedStyle(document.body).fontFamily.startsWith('Nunito')));
await ipad.whenLifted();
let lifted = await ipad.splashLifted();
check('the launch screen is lifted once, over a home screen already drawn', lifted.ok, lifted.detail);
check('no service worker is installed (that is for browsers)', (await page.evaluate(async () => (await navigator.serviceWorker?.getRegistrations())?.length ?? 0)) === 0);

// 2. Play, and see the progress reach the native side.
console.log('\niPad, first bridge');
check('level 1 is won through the interface', await playFirstLevel(page));
await page.waitForTimeout(900);
const saved = ipad.preferences.get(KEY);
const stars = saved ? JSON.parse(saved).levels['premiers-pas']?.stars : null;
check('the result is copied to the native preferences', !!stars && stars.crossed && stars.intact, saved ? `${saved.length} bytes` : 'nothing saved');
check('an iPad is never asked to vibrate', ipad.count('Haptics', 'impact') + ipad.count('Haptics', 'notification') === 0);

// 3. Leave the app in the middle of something: nothing may wait for a timer.
console.log('\niPad, leaving and coming back');
await page.evaluate(() => (location.hash = '#/reglages'));
await page.locator('.settings, .page').first().waitFor();
check('settings offer no vibration switch on an iPad', (await page.getByText('Vibrations').count()) === 0);
check('the browser-only notice is absent', (await page.getByText('Version de développement').count()) === 0);
const before = ipad.count('Preferences', 'set');
await page.locator('.switch-row', { hasText: 'Ralenti' }).click();
await ipad.emit('App', 'pause');
await page.waitForTimeout(150);
check('pending changes are written the moment the app is left', ipad.count('Preferences', 'set') > before);
await ipad.emit('App', 'resume');

// 4. iOS reclaims the web view's storage: the copy brings everything back.
console.log('\niPad, after the system cleared the web storage');
await page.evaluate(() => localStorage.clear());
await page.goto(base + '#/niveaux');
await page.reload();
await page.locator('.level-card').first().waitFor();
check('progress is restored from the native copy', await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}').levels?.['premiers-pas']?.stars?.crossed === true, KEY));
check('the level list shows the stars again', (await page.locator('.level-card').first().locator('.level-stars .on').count()) >= 2);
check('no error was reported', ipad.errors.length === 0, ipad.errors.slice(0, 3).join(' | '));
await ipad.context.close();

// 5. A system that never answers must not leave the player on a blank screen.
console.log('\niPad, native side silent');
const mute = new Device('ipad', { silent: true });
page = await mute.open(browser);
const t0 = Date.now();
await page.locator('.home').first().waitFor({ timeout: 6000 }).catch(() => {});
check('the home screen still appears', (await page.locator('.home').count()) === 1, `${Date.now() - t0} ms`);
await mute.whenLifted();
lifted = await mute.splashLifted();
check('the launch screen is lifted all the same', lifted.ok, lifted.detail);
await mute.context.close();

// 6. An iPhone: haptics.
console.log('\niPhone');
const iphone = new Device('iphone');
page = await iphone.open(browser, '#/jouer/premiers-pas');
await page.waitForFunction(() => !!window.__game);
await page.click('.sheet.brief .btn.primary');
await iphone.whenLifted();
lifted = await iphone.splashLifted();
check('opened straight on a level, the launch screen is lifted over the building site', lifted.ok, lifted.detail);
const drag = await page.evaluate(() => {
  const g = window.__game;
  const r = g.canvas.getBoundingClientRect();
  const a = g.level.anchors[0];
  return { x1: r.left + g.camera.sx(a.x), y1: r.top + g.camera.sy(a.y), x2: r.left + g.camera.sx(a.x + 2), y2: r.top + g.camera.sy(a.y) };
});
await page.mouse.move(drag.x1, drag.y1);
await page.mouse.down();
for (let i = 1; i <= 8; i++) await page.mouse.move(drag.x1 + ((drag.x2 - drag.x1) * i) / 8, drag.y1 + ((drag.y2 - drag.y1) * i) / 8);
await page.mouse.up();
await page.waitForTimeout(200);
check('laying a piece of deck is felt in the hand', iphone.count('Haptics', 'impact') === 1, JSON.stringify(iphone.calls.filter((c) => c.plugin === 'Haptics').map((c) => c.options)));
await iphone.emit('App', 'backButton', { canGoBack: false });
await page.waitForTimeout(400);
check('the back button leaves the level', await page.evaluate(() => location.hash === '#/niveaux'), await page.evaluate(() => location.hash));
await page.evaluate(() => (location.hash = '#/reglages'));
await page.waitForTimeout(300);
check('settings offer the vibration switch on an iPhone', (await page.getByText('Vibrations').count()) >= 1);
await page.evaluate(() => (location.hash = '#/'));
await page.locator('.home').first().waitFor();
await iphone.emit('App', 'backButton', { canGoBack: false });
await page.waitForTimeout(200);
check('from the home screen, the back button closes the app', iphone.count('App', 'exitApp') === 1);
check('no error was reported', iphone.errors.length === 0, iphone.errors.slice(0, 3).join(' | '));
await iphone.context.close();

await browser.close();
console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
