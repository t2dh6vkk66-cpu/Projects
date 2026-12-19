/**
 * Drives the building site of the running game with fingers, for the checks and the pictures of
 * the building tools (see `tools-check.mjs`).
 *
 * In Chromium the touches are real ones, sent through the browser's own input pipeline (several
 * fingers at once, the page's `touch-action`, the capture of the pointer). WebKit has no such
 * door: there the game is sent the pointer events a finger would cause.
 */
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { chromium, webkit } from 'playwright';

export const DEVICES = {
  ipad: { width: 1366, height: 1024, dpr: 1, safe: [0, 0, 20, 0] },
  iphone: { width: 852, height: 393, dpr: 2, safe: [0, 59, 21, 59] },
};

/**
 * What the game finds in its storage: everything unlocked, no sound, and the one-time tips already
 * given, unless said otherwise. `sandbox` is the site of the free-play workshop.
 */
export function storage({ tips = ['probe', 'rotate', 'serie', 'serie-sheet', 'serie-on-2', 'serie-on-3', 'serie-fan', 'serie-floats', 'serie-posts', 'serie-ties'], unlockAll = true, levels = {}, sandbox } = {}) {
  return JSON.stringify({ version: 1, levels, designs: {}, settings: { sound: false, slowMotion: false, unlockAll, seenLessons: [], haptics: false, tips, sandbox } });
}

/**
 * The controls of the building site under a finger. Each of these presses what it has to, and no
 * more, and answers with the number of touches it took: none when the site already stood that way.
 * On a machine busy with other things a touch is sometimes lost: the site says whether it was taken.
 */

/** Picks the n-th entry of the palette, unless the pencil already holds it: a second touch would open its sheet. */
export async function pick(t, n) {
  const held = () => t.page.locator(`.palette .mat:nth-child(${n}).on`).count();
  let touches = 0;
  for (let i = 0; i < 3 && !(await held()); i++, touches = 1) await t.press(`.palette .mat:nth-child(${n})`);
  if (!(await held())) throw new Error(`the palette would not pick its entry ${n}`);
  return touches;
}

/** Turns the Série tool on or off. The first time it is turned on its sheet opens: it is read and closed, unless `keepSheet`. */
export async function series(t, on, keepSheet = false) {
  const is = () => t.game((g) => g.aids.series.value);
  let touches = 0;
  for (let i = 0; i < 3 && (await is()) !== on; i++, touches = 1) await t.press('.tool-series');
  if ((await is()) !== on) throw new Error('the Série tool would not turn ' + (on ? 'on' : 'off'));
  await t.page.waitForTimeout(250);
  if (!keepSheet && (await t.page.locator('.sheet.aid').count())) {
    await t.press('.sheet.aid .btn.primary');
    await t.page.waitForSelector('.scrim', { state: 'detached' });
  }
  return touches;
}

export async function mirror(t, on) {
  const is = () => t.game((g) => g.symmetry.value);
  let touches = 0;
  for (let i = 0; i < 3 && (await is()) !== on; i++, touches = 1) await t.press('.tools .tool[aria-label^="Miroir"]');
  if ((await is()) !== on) throw new Error('the mirror would not turn ' + (on ? 'on' : 'off'));
  return touches;
}

/** Gives the finger the tool that moves joints, the eraser, or the pencil back. */
export async function tool(t, name) {
  const is = () => t.game((g) => g.tool.value);
  let touches = 0;
  for (let i = 0; i < 3 && (await is()) !== name; i++, touches = 1) {
    // The pencil comes back by letting go of the tool in hand.
    const now = await is();
    await t.press((name === 'build' ? now : name) === 'move' ? '.tools .tool:nth-child(1)' : '.tools .tool:nth-child(2)');
  }
  if ((await is()) !== name) throw new Error('the tool bar would not give its ' + name + ' tool');
  return touches;
}

export async function open({ device = 'ipad', engine = 'chromium', url = 'http://127.0.0.1:5233/', store = storage() } = {}) {
  const d = DEVICES[device];
  const browser =
    engine === 'webkit'
      ? await webkit.launch()
      : await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/local/bin/google-chrome', args: ['--no-sandbox', '--enable-unsafe-swiftshader'] });
  const context = await browser.newContext({ viewport: { width: d.width, height: d.height }, deviceScaleFactor: d.dpr, hasTouch: true, isMobile: engine !== 'webkit', locale: 'fr-FR' });
  await context.addInitScript((data) => {
    try {
      localStorage.setItem('atelier-des-ponts.v1', data);
    } catch {
      // The blank page between two sites has no storage.
    }
  }, store);
  await context.addInitScript(([top, right, bottom, left]) => {
    const style = document.createElement('style');
    style.textContent = `:root { --sat: ${top}px !important; --sar: ${right}px !important; --sab: ${bottom}px !important; --sal: ${left}px !important; }`;
    const add = () => document.head.append(style);
    if (document.head) add();
    else document.addEventListener('DOMContentLoaded', add);
  }, d.safe);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push('console: ' + m.text()));
  const cdp = engine === 'webkit' ? null : await context.newCDPSession(page);

  /** The fingers on the glass: id → where, in points of the screen. */
  const fingers = new Map();

  /** A ring under each finger, so that a picture taken with a finger down shows where it is. */
  const mark = () =>
    page.evaluate((points) => {
      let layer = document.getElementById('fingers');
      if (!layer) {
        layer = document.createElement('div');
        layer.id = 'fingers';
        layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:99';
        document.body.append(layer);
      }
      layer.innerHTML = points.map(([x, y]) => `<i style="position:absolute;left:${x - 19}px;top:${y - 19}px;width:38px;height:38px;border-radius:50%;background:rgba(255,255,255,.28);border:2px solid rgba(20,33,61,.7);box-shadow:0 0 0 2px rgba(255,255,255,.8)"></i>`).join('');
    }, [...fingers.values()].map((f) => [f.x, f.y]));

  const send = async (type, id) => {
    if (cdp) {
      const touchPoints = [...fingers].map(([fid, f]) => ({ x: f.x, y: f.y, id: fid, radiusX: 12, radiusY: 12, force: 1 }));
      await cdp.send('Input.dispatchTouchEvent', { type: type === 'down' ? 'touchStart' : type === 'move' ? 'touchMove' : 'touchEnd', touchPoints });
    } else {
      const f = type === 'up' ? send.lifted : fingers.get(id);
      await page.evaluate(
        ([kind, pid, x, y, primary]) => {
          const canvas = document.querySelector('.play-canvas');
          canvas.dispatchEvent(new PointerEvent(kind, { pointerId: pid, pointerType: 'touch', isPrimary: primary, clientX: x, clientY: y, bubbles: true, button: 0, buttons: kind === 'pointerup' ? 0 : 1 }));
        },
        ['pointer' + type, id + 20, f.x, f.y, id === 0],
      );
    }
  };

  const api = {
    page,
    browser,
    errors,
    device: d,
    async go(hash, { brief = true } = {}) {
      // A fresh page each time: nothing is left of the bridge, the pick or the tools of the site before.
      await page.goto('about:blank');
      await page.goto(url + hash);
      await page.waitForFunction(() => window.__game);
      await page.waitForTimeout(500);
      if (brief && (await page.locator('.sheet.brief .btn.primary').count())) {
        await page.click('.sheet.brief .btn.primary');
        await page.waitForSelector('.scrim', { state: 'detached' });
      }
      await page.waitForTimeout(900);
    },
    /** Runs a function of the game in the page. */
    game(fn, arg) {
      return page.evaluate(`(${fn})(window.__game, ${JSON.stringify(arg ?? null)})`);
    },
    /** Where a point of the site is on the screen. */
    at(wx, wy) {
      return page.evaluate(([x, y]) => {
        const g = window.__game;
        const r = g.canvas.getBoundingClientRect();
        return [r.left + g.camera.sx(x), r.top + g.camera.sy(y)];
      }, [wx, wy]);
    },
    /** Frames a part of the site: so many points per metre, centred on a point of the site. */
    async frame(scale, cx, cy) {
      await page.evaluate(([s, x, y]) => {
        const c = window.__game.camera;
        c.hold();
        c.scale = s;
        c.cx = x;
        c.cy = y;
      }, [scale, cx, cy]);
      await page.waitForTimeout(120);
    },
    /** Frames a part of the site so that a point of it is in the middle of what the bars of the interface leave free. */
    async show(scale, wx, wy) {
      await page.evaluate(([s, x, y]) => {
        const g = window.__game;
        const c = g.camera;
        const free = g.insets;
        c.hold();
        c.scale = s;
        c.cx = x - ((free.left + (c.width - free.right)) / 2 - c.width / 2) / s;
        c.cy = y + ((free.top + (c.height - free.bottom)) / 2 - c.height / 2) / s;
      }, [scale, wx, wy]);
      await page.waitForTimeout(120);
    },
    /** Where a finger is on the screen. */
    finger(id = 0) {
      return fingers.get(id);
    },
    async down(x, y, id = 0) {
      fingers.set(id, { x, y });
      await send('down', id);
      await mark();
    },
    /** Slides a finger to a point of the screen, in steps a real finger would make. */
    async move(x, y, id = 0, steps = 0) {
      const f = fingers.get(id);
      const n = steps || Math.max(2, Math.ceil(Math.hypot(x - f.x, y - f.y) / 14));
      const [x0, y0] = [f.x, f.y];
      for (let i = 1; i <= n; i++) {
        fingers.set(id, { x: x0 + ((x - x0) * i) / n, y: y0 + ((y - y0) * i) / n });
        await send('move', id);
        if (i % 6 === 0) await page.waitForTimeout(16);
      }
      await page.waitForTimeout(50);
      await mark();
    },
    /** The same three, with nothing in between: for fingers that must come down within a few milliseconds of each other. */
    async quick(type, x, y, id = 0) {
      if (type === 'up') {
        send.lifted = fingers.get(id);
        fingers.delete(id);
      } else fingers.set(id, { x, y });
      await send(type, id);
    },
    async up(id = 0) {
      send.lifted = fingers.get(id);
      fingers.delete(id);
      await send('up', id);
      await mark();
      await page.waitForTimeout(80);
    },
    /** A finger goes down on a point of the site and through the others; it stays down. */
    async trace(points, id = 0) {
      const [first, ...rest] = points;
      await api.down(...(await api.at(...first)), id);
      for (const p of rest) await api.move(...(await api.at(...p)), id);
    },
    /** The same, and the finger lifts. */
    async stroke(points, id = 0) {
      await api.trace(points, id);
      await api.up(id);
    },
    async tap(wx, wy) {
      await api.down(...(await api.at(wx, wy)));
      await page.waitForTimeout(40);
      await api.up();
    },
    /** Presses a control of the interface with a finger. */
    async press(selector) {
      const box = await page.locator(selector).first().boundingBox();
      if (!box) throw new Error('nothing to press: ' + selector);
      if (cdp) {
        // Down and up with nothing in between: on a busy machine a finger that lingers is a long press, and presses nothing.
        await api.quick('down', box.x + box.width / 2, box.y + box.height / 2, 9);
        await api.quick('up', 0, 0, 9);
      } else {
        // The game takes a click that follows a stroke too closely for the stroke's own: a finger would have come down anew.
        await page.waitForTimeout(750);
        await page.locator(selector).first().click();
      }
      await page.waitForTimeout(120);
    },
    /** Two fingers slide the view by so many points, as far as a hand goes in one movement. They come down on the sky, near the top of what the bars leave free. */
    async pan(dx, dy) {
      if (!cdp) throw new Error('two fingers need the touches of Chromium');
      const free = await page.evaluate(() => window.__game.insets);
      // As far as the hand goes on this glass, across and up or down, between the bars.
      const across = 0.55 * d.width;
      const high = Math.max(60, d.height - free.bottom - 50 - (free.top + 40));
      const k = Math.min(1, across / Math.max(1, Math.abs(dx)), high / Math.max(1, Math.abs(dy)));
      const [mx, my] = [dx * k, dy * k];
      // Where the hand starts, so that it ends on the glass too.
      const x0 = d.width / 2 - mx / 2;
      const y0 = free.top + 40 - Math.min(0, my);
      await api.quick('down', x0 - 34, y0, 1);
      await api.quick('down', x0 + 34, y0 + 8, 2);
      const n = Math.max(3, Math.ceil(Math.hypot(mx, my) / 40));
      for (let i = 1; i <= n; i++) {
        fingers.set(1, { x: x0 - 34 + (mx * i) / n, y: y0 + (my * i) / n });
        fingers.set(2, { x: x0 + 34 + (mx * i) / n, y: y0 + 8 + (my * i) / n });
        await send('move', 1);
        if (i % 4 === 0) await page.waitForTimeout(16);
      }
      await page.waitForTimeout(40);
      await api.quick('up', 0, 0, 1);
      await api.quick('up', 0, 0, 2);
      await page.waitForTimeout(90);
      return Math.hypot(mx, my);
    },
    /** Two fingers spread or close: the view is so many times larger, within what two fingers span. */
    async pinch(factor) {
      if (!cdp) throw new Error('two fingers need the touches of Chromium');
      const free = await page.evaluate(() => window.__game.insets);
      const cx = d.width / 2;
      const cy = (free.top + d.height - free.bottom) / 2;
      const most = Math.min(d.width / 2 - 70, 330);
      const f = Math.min(Math.max(factor, 60 / most), most / 60);
      const [from, to] = f >= 1 ? [most / f, most] : [most, most * f];
      await api.quick('down', cx - from, cy - 6, 1);
      await api.quick('down', cx + from, cy + 6, 2);
      const n = 10;
      for (let i = 1; i <= n; i++) {
        const r = from + ((to - from) * i) / n;
        fingers.set(1, { x: cx - r, y: cy - 6 });
        fingers.set(2, { x: cx + r, y: cy + 6 });
        await send('move', 1);
        await page.waitForTimeout(16);
      }
      await page.waitForTimeout(40);
      await api.quick('up', 0, 0, 1);
      await api.quick('up', 0, 0, 2);
      await page.waitForTimeout(90);
    },
    async shot(file) {
      await page.waitForTimeout(140);
      mkdirSync(dirname(file), { recursive: true });
      await page.screenshot({ path: file });
      console.log('  saved', file);
    },
    async close() {
      await browser.close();
    },
  };
  return api;
}
