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
