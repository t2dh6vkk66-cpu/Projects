/**
 * Builds with the building tools as a player does, with fingers on the glass, and checks what
 * comes of it: what each stroke of the Série tool lays, what a pinch must never lay, the view
 * that follows a stroke to the edge of the screen, the eraser's sweep, undo and redo. Takes
 * pictures on the way, with the finger still down where a preview is worth seeing.
 *
 *   npm run dev -- --port 5233          (in another terminal)
 *   node scripts/tools-check.mjs [--device ipad|iphone] [--engine chromium|webkit]
 *                                [--url http://127.0.0.1:5233/] [--shots shots/tools] [--only truss,fan]
 */
import { mirror, open, pick, series, storage, tool } from './tools-driver.mjs';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf('--' + name);
  return i >= 0 ? args[i + 1] : fallback;
};
const device = opt('device', 'ipad');
const engine = opt('engine', 'chromium');
const url = opt('url', 'http://127.0.0.1:5233/');
const shots = opt('shots', 'shots/tools') + '/' + device + (engine === 'webkit' ? '-webkit' : '');
const only = opt('only')?.split(',');
const big = device === 'ipad';
const WORKSHOP = '#/atelier/chantier';

let failures = 0;
function check(what, ok, detail = '') {
  if (ok) console.log('  ok   ' + what);
  else {
    failures++;
    console.log('  FAIL ' + what + (detail ? ' — ' + detail : ''));
  }
}
const same = (what, got, want) => check(what, JSON.stringify(got) === JSON.stringify(want), `got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`);
/** The line the game says, read as it shows: on a busy machine it may be gone before a second look. */
const toast = async (t) => (await t.page.waitForFunction(() => document.querySelector('.toast')?.innerText || null, null, { timeout: 10000 })).jsonValue();

const count = (t) =>
  t.game((g) => {
    const by = {};
    for (const m of g.editor.members) by[m.mat] = (by[m.mat] ?? 0) + 1;
    return { ...by, floats: g.editor.floats.length, cost: g.editor.cost, undo: g.canUndo.value, redo: g.canRedo.value };
  });
const view = (t) => t.game((g) => ({ scale: +g.camera.scale.toFixed(3), cx: +g.camera.cx.toFixed(3), cy: +g.camera.cy.toFixed(3) }));
/** A finger resting at the edge of the screen waits for a point of the site to come into view, comes off the edge, and goes to it. */
const reachAfterScroll = async (t, wx, wy, edge) => {
  for (let i = 0; i < 100; i++) {
    const [ax] = await t.at(wx, wy);
    if (ax < edge - 30) break;
    await t.page.waitForTimeout(60);
  }
  const [, y] = await t.at(wx, wy);
  await t.move(edge - 150, y);
  await t.page.waitForTimeout(160);
  // Near the edge the view moves on under the finger: the finger goes where the point is, as one that is looked
  // at does, not where it was, and lifts only once the view is still and the point under it.
  for (let i = 0; i < 20; i++) {
    const [ax, ay] = await t.at(wx, wy);
    const f = t.finger();
    if (Math.hypot(ax - f.x, ay - f.y) >= 2) {
      await t.move(ax, ay);
      continue;
    }
    await t.page.waitForTimeout(80);
    const [bx, by] = await t.at(wx, wy);
    if (Math.hypot(bx - ax, by - ay) < 1) break;
  }
};
/** Is the bridge exactly the reference bridge of the level? */
const isReference = (t) =>
  t.game((g) => {
    const key = (m) => (m.x1 < m.x2 || (m.x1 === m.x2 && m.y1 <= m.y2) ? [m.x1, m.y1, m.x2, m.y2] : [m.x2, m.y2, m.x1, m.y1]).join(',') + ':' + m.mat;
    const want = new Set(g.level.solution.members.map(key));
    const got = new Set(g.editor.members.map(key));
    const floats = (list) => list.map((f) => f.x + ',' + f.y).sort().join(' ');
    return { missing: [...want].filter((k) => !got.has(k)).length, extra: [...got].filter((k) => !want.has(k)).length, floats: floats(g.editor.floats) === floats(g.level.solution.floats) };
  });

const scenarios = {
  /** A truss under a sloping deck, in one stroke; a V of steel over it; undo and redo. In the workshop: a ravine of 16 m, the far bank 2 m higher. */
  async truss(t) {
    await t.go(WORKSHOP);
    await t.frame(big ? 44 : 22, 8, big ? 0 : -0.4);
    await t.shot(`${shots}/truss-0-site.png`);
    await t.stroke([[0, 0], [8, 1], [16, 2]]);
    same('the deck, from one bank to the higher one, is one stroke: 8 pieces', (await count(t)).road, 8);
    await pick(t, 2);
    await series(t, true);
    await t.trace([[0, 0], [1.2, -1.6], [5, -1.4], [9, -0.9]]);
    await t.shot(`${shots}/truss-1-finger-half-way.png`);
    await t.move(...(await t.at(16, 0)));
    await t.shot(`${shots}/truss-2-finger-at-the-end.png`);
    await t.up();
    await t.shot(`${shots}/truss-3-laid.png`);
    let now = await count(t);
    same('one stroke lays the eight V’s and the chord: 23 pieces of wood', now.wood, 23);
    same('the budget counts every piece', [now.cost, await t.page.locator('.budget b').innerText()], [await t.game((g) => g.editor.members.reduce((sum, m) => sum + Math.round(Math.hypot(m.x2 - m.x1, m.y2 - m.y1) * (m.mat === 'road' ? 200 : 100)), 0)), (await t.game((g) => String(g.editor.cost).replace(/\B(?=(\d{3})+$)/g, '\u00a0'))) + '\u00a0€']);
    // The chord, in steps that follow the slope: the rule of the reference bridges.
    const chord = [-2, -2, -1, -1, -1, -1, 0, 0];
    check('the chord follows the slope in steps, its joints on the grid', await t.game((g, ys) => ys.every((y, i) => g.editor.hasNode(2 * i + 1, y)), chord));
    // A V of steel over the wooden one.
    await pick(t, 3);
    await t.trace([[6, 0.75], [6.6, -0.3], [7.2, -1]]);
    await t.shot(`${shots}/truss-4-one-v-of-steel.png`);
    await t.up();
    now = await count(t);
    same('a stroke past one piece of deck is one V: two bars of steel in place of two of wood', [now.wood, now.steel], [21, 2]);
    await t.press('.tools .tool[aria-label="Annuler"]');
    await t.press('.tools .tool[aria-label="Annuler"]');
    now = await count(t);
    same('two undos take back the V of steel, then the whole truss', [now.road, now.wood ?? 0, now.steel ?? 0], [8, 0, 0]);
    await t.press('.tools .tool[aria-label="Rétablir"]');
    same('one redo brings the whole truss back', (await count(t)).wood, 23);
    await series(t, false);
  },

  /** Stays from the top of both cliffs at once, with the mirror. In the workshop: a canyon of 20 m. */
  async fan(t) {
    await t.go(WORKSHOP);
    await t.frame(big ? 44 : 24, 10, big ? 1 : 1.8);
    await t.stroke([[0, 0], [10, 0], [20, 0]]);
    await pick(t, 4);
    await series(t, true);
    await mirror(t, true);
    await t.trace([[-1, 5], [0.5, 2.5], [2, 0.2], [5, 0.1]]);
    await t.shot(`${shots}/fan-1-finger-half-way.png`);
    await t.move(...(await t.at(8, 0)));
    await t.shot(`${shots}/fan-2-finger-at-the-end.png`);
    await t.up();
    await t.shot(`${shots}/fan-3-laid.png`);
    let now = await count(t);
    same('one stroke with the mirror lays the eight stays', now.cable, 8);
    await t.press('.tools .tool[aria-label="Annuler"]');
    now = await count(t);
    same('one undo takes the eight back', now.cable ?? 0, 0);
    await mirror(t, false);
    await series(t, false);
  },

  /** Two decks, a truss from abutment to abutment and a row of posts: the reference bridge in four strokes, and it carries its train. */
  async posts(t) {
    await t.go('#/jouer/deux-etages');
    await t.shot(`${shots}/posts-0-site.png`);
    // Seen whole: the site is 56 m wide.
    await t.stroke([[0, 0], [18, 0], [36, 0]]);
    await t.stroke([[0, 5], [18, 5], [36, 5]]);
    same('two decks, two strokes', (await count(t)).road, 36);
    await pick(t, 3);
    await series(t, true);
    await t.trace([[0, -2], [2, -2], [20, -2]]);
    await t.shot(`${shots}/posts-1-truss-finger-half-way.png`);
    await t.move(...(await t.at(36, -2)));
    await t.up();
    same('the truss, its chord from one quay to the other through the piers: 36 bars and 19 pieces of chord', (await count(t)).steel, 55);
    await t.trace([[0, 0], [6, 0.1], [22, -0.1]]);
    await t.shot(`${shots}/posts-2-finger-half-way.png`);
    await t.move(...(await t.at(36, 0)));
    await t.up();
    await t.shot(`${shots}/posts-3-laid.png`);
    same('a post on every joint of the road, up to the joint of the track above: 17', (await count(t)).steel, 72);
    same('the bridge is the reference bridge, piece for piece', await isReference(t), { missing: 0, extra: 0, floats: true });
    await t.press('.tools .tool[aria-label="Annuler"]');
    same('one undo takes the seventeen posts back', (await count(t)).steel, 55);
    await t.press('.tools .tool[aria-label="Rétablir"]');
    await series(t, false);
    await t.game((g) => g.startTest());
    for (let i = 0; i < 90; i++) {
      const done = await t.game((g) => {
        if (g.world && g.world.status === 'running') g.fastForward(1);
        return g.world ? g.world.status : 'none';
      });
      if (done !== 'running') break;
    }
    same('the bridge built in four strokes carries the train and the cars', await t.game((g) => ({ status: g.world.status, broken: g.world.breaks.length })), { status: 'success', broken: 0 });
  },

  /** A deck and a chord longer than the screen, each in one stroke: the view follows the finger at the edge. Between the two, a pan with two fingers. */
  async long(t) {
    await t.go('#/jouer/deux-etages');
    const scale = big ? 46 : 30;
    // Close enough to build: the site is then wider than the screen, and the far quay is out of the picture.
    await t.frame(scale, (0.42 * t.device.width) / scale, big ? 1 : 0.5);
    const before = await view(t);
    check('at a zoom one builds at, the far end of the deck is off the screen', (await t.at(36, 0))[0] > t.device.width + 40);
    await t.shot(`${shots}/long-0-site-wider-than-the-screen.png`);
    const edge = t.device.width - (big ? 22 : 30);
    const [, y0] = await t.at(0, 0);
    await t.down(...(await t.at(0, 0)));
    await t.move(edge, y0 + 4);
    // The picture is taken while the view is on its way: on a phone the far quay is under the finger in half a second.
    for (let i = 0; i < 25 && (await view(t)).cx - before.cx < 1.5; i++) await t.page.waitForTimeout(20);
    await t.shot(`${shots}/long-1-finger-at-the-edge-the-view-follows.png`);
    // The finger rests at the edge until the anchor of the far quay comes into view, then goes to it.
    await reachAfterScroll(t, 36, 0, edge);
    const scrolled = await view(t);
    check('the view has followed the finger along the deck', scrolled.cx - before.cx > 8, `moved ${(scrolled.cx - before.cx).toFixed(1)} m`);
    same('and only along it: same scale, same height', [scrolled.scale, Math.abs(scrolled.cy - before.cy) < 0.01], [before.scale, true]);
    await t.shot(`${shots}/long-2-the-far-anchor-under-the-finger.png`);
    await t.up();
    same('a deck of 36 m, wider than the screen, in one stroke: 18 pieces', (await count(t)).road, 18);
    same('and one step to undo', await t.game((g) => g.editor.undoStack.length), 1);

    // Back to the near quay with two fingers, the pencil still selected: the view moves, nothing is built.
    const built = await t.game((g) => JSON.stringify(g.editor.design));
    const mid = t.device.height * 0.4;
    await t.down(t.device.width * 0.35, mid, 1);
    await t.down(t.device.width * 0.5, mid + 30, 2);
    for (let i = 0; i < 4; i++) {
      await t.move(t.device.width * 0.35 + (i + 1) * 90, mid, 1, 6);
      await t.move(t.device.width * 0.5 + (i + 1) * 90, mid + 30, 2, 6);
    }
    await t.up(1);
    await t.up(2);
    const back = await view(t);
    check('two fingers drag the view back', scrolled.cx - back.cx > 6, `moved ${(scrolled.cx - back.cx).toFixed(1)} m`);
    same('and lay nothing', await t.game((g) => JSON.stringify(g.editor.design)), built);
    await t.game((g) => g.recenter());
    await t.page.waitForTimeout(700);
    await t.frame(scale, (0.42 * t.device.width) / scale, big ? 1 : 0.5);

    // The chord, from the anchor of one quay to that of the other, with its thirty-six bars: one stroke, the view following.
    await pick(t, 3);
    await series(t, true);
    await t.down(...(await t.at(0, -2)));
    const [, y1] = await t.at(6, -2);
    await t.move(edge, y1);
    await t.page.waitForTimeout(600);
    await t.shot(`${shots}/long-3-truss-while-the-view-follows.png`);
    await reachAfterScroll(t, 36, -2, edge);
    await t.up();
    await t.shot(`${shots}/long-4-truss-laid.png`);
    same('the whole truss under a deck wider than the screen, in one stroke: 55 pieces of steel', (await count(t)).steel, 55);
    await series(t, false);
  },

  /** Two fingers zoom and move the view whatever tool is selected and wherever they land: on joints, on pieces. Nothing is built, erased or moved. */
  async pinch(t) {
    await t.go(WORKSHOP);
    await t.frame(big ? 44 : 22, 8, big ? 0 : -0.4);
    await t.stroke([[0, 0], [8, 1], [16, 2]]);
    await pick(t, 2);
    await series(t, true);
    await t.stroke([[0, 0], [1.2, -1.6], [8, -1], [16, 0]]);
    await series(t, false);
    const bridge = () => t.game((g) => JSON.stringify(g.editor.design) + ' undo ' + g.editor.undoStack.length);
    const built = await bridge();
    /** Two fingers come down one after the other on two points of the site, spread, close, slide together, and lift one after the other. */
    const twoFingers = async (a, b, firstSlides = false) => {
      const was = await view(t);
      const [ax, ay] = await t.at(...a);
      const [bx, by] = await t.at(...b);
      // The second finger comes down a few hundredths of a second after the first, which may already be sliding.
      await t.page.evaluate(() => {
        window.__downs = [];
        if (!window.__watching) window.__game.canvas.addEventListener('pointerdown', () => window.__downs.push(performance.now()), true);
        window.__watching = true;
      });
      await t.quick('down', ax, ay, 1);
      if (firstSlides) for (const k of [1, 2, 3]) await t.quick('move', ax + 9 * k, ay + 5 * k, 1);
      await t.quick('down', bx, by, 2);
      await t.page.waitForTimeout(60);
      const apart = await t.page.evaluate(() => window.__downs[1] - window.__downs[0]);
      const [sx, sy] = [bx > ax ? 1 : -1, by > ay ? 1 : -1];
      await t.move(bx + 70 * sx, by + 30 * sy, 2);
      await t.move(ax - 50 * sx, ay - 20 * sy, 1);
      const spread = await view(t);
      if (firstSlides) await t.shot(`${shots}/pinch-${tries.findIndex((q) => q[2] === a && q[4])}-fingers-spread.png`);
      await t.move(bx + 20 * sx, by + 60, 2);
      await t.move(ax + 10 * sx, ay + 60, 1);
      await t.up(2);
      await t.move(ax + 40, ay + 90, 1);
      await t.up(1);
      await t.page.waitForTimeout(120);
      const out = { zoomed: spread.scale / was.scale, same: await bridge(), apart };
      // Back to where it was for the next try.
      await t.frame(was.scale, was.cx, was.cy);
      return out;
    };
    const tries = [
      ['the deck picked, fingers on the two anchors of the deck', async () => pick(t, 1), [0, 0], [16, 2], false],
      ['wood picked, the first finger already sliding from a joint', async () => pick(t, 2), [4, 0.5], [12, 1.5], true],
      ['Série on, fingers on two joints of the deck', async () => series(t, true), [2, 0.25], [14, 1.75], true],
      ['the eraser selected, fingers on two bars', async () => tool(t, 'erase'), [0.5, -1], [12.5, 0.75], false],
      ['the eraser selected, the first finger already sliding on a bar', async () => tool(t, 'erase'), [4, -2], [12.5, 0.75], true],
      ['Déplacer selected, fingers on two joints of the chord', async () => tool(t, 'move'), [3, -2], [11, -1], true],
    ];
    for (const [what, prepare, a, b, slides] of tries) {
      await prepare();
      // Two fingers of one gesture land within 150 ms of each other. A machine busy drawing may hand
      // the second one over later than that: the first was then a finger on its own, and the try is made again.
      let result = await twoFingers(a, b, slides);
      for (let again = 0; again < 6 && result.apart > 140; again++) {
        while ((await bridge()) !== built && (await t.game((g) => g.editor.undo()))) await t.page.waitForTimeout(30);
        result = await twoFingers(a, b, slides);
      }
      check(`${what}: the view zooms`, result.zoomed > 1.1, `scale × ${result.zoomed.toFixed(2)}`);
      if (result.apart > 140 && result.same !== built) {
        // Not a pinch as this machine delivered it: the first finger was alone for longer than two fingers of one gesture ever are.
        console.log(`  --   ${what}: not judged, the fingers came down ${Math.round(result.apart)} ms apart on this busy machine`);
        while ((await bridge()) !== built && (await t.game((g) => g.editor.undo()))) await t.page.waitForTimeout(30);
        continue;
      }
      check(`${what}: the bridge and what can be undone are as they were`, result.same === built, `fingers ${Math.round(result.apart)} ms apart; ${result.same.slice(-12)}`);
    }
    await t.shot(`${shots}/pinch-after.png`);
    // A finger that has been sweeping for a while is an eraser, whatever comes after: what it took stays taken.
    await tool(t, 'erase');
    await t.down(...(await t.at(2.1, -0.9)));
    await t.move(...(await t.at(2.6, -0.9)));
    await t.page.waitForTimeout(250);
    await t.move(...(await t.at(2.8, -0.9)));
    const left = (await count(t)).wood;
    check('a finger that sweeps takes what it crosses', left < 23, `${23 - left} bar(s) gone`);
    await t.down(t.device.width * 0.7, t.device.height * 0.3, 2);
    await t.move(t.device.width * 0.8, t.device.height * 0.25, 2);
    await t.up(2);
    await t.up(0);
    same('a second finger then zooms, and takes nothing back nor anything more', (await count(t)).wood, left);
    await t.press('.tools .tool[aria-label="Annuler"]');
    same('one undo gives the bar back', await bridge(), built);
    // And a touch of the eraser still takes the bar under the finger, as the finger lifts.
    await tool(t, 'erase');
    await t.tap(0.5, -1);
    same('a touch of the eraser takes one bar', (await count(t)).wood, 22);
    await t.press('.tools .tool[aria-label="Annuler"]');
    same('and is one step to undo', (await count(t)).wood, 23);
  },

  /** The eraser sweeps: everything on the way of the finger goes, however fast it goes, and comes back with one undo. */
  async eraser(t) {
    await t.go(WORKSHOP);
    await t.frame(big ? 44 : 22, 8, big ? 0 : -0.4);
    await t.stroke([[0, 0], [8, 1], [16, 2]]);
    await pick(t, 2);
    await series(t, true);
    await t.stroke([[0, 0], [1.2, -1.6], [8, -1], [16, 0]]);
    await series(t, false);
    await tool(t, 'erase');
    // Along the chord from point to point, two moves of the finger for each piece: a fast finger gives few points.
    const chordY = [-2, -2, -1, -1, -1, -1, 0, 0];
    await t.down(...(await t.at(1.3, -2.1)));
    for (let k = 1; k < 8; k++) await t.move(...(await t.at(2 * k + 0.7, chordY[k] - 0.1)), 0, 2);
    await t.shot(`${shots}/eraser-1-sweeping.png`);
    await t.up();
    const swept = await count(t);
    check('a sweep of the eraser along the chord takes its seven pieces', 23 - swept.wood >= 7 && swept.road === 8, `${23 - swept.wood} bars gone, ${swept.road} pieces of deck left`);
    const chord = await t.game((g) => g.editor.members.filter((m) => m.mat === 'wood' && Number.isInteger(m.y1) && Number.isInteger(m.y2) && Math.abs(m.x2 - m.x1) === 2).length);
    same('none of the chord is left', chord, 0);
    await t.shot(`${shots}/eraser-2-swept.png`);
    await t.press('.tools .tool[aria-label="Annuler"]');
    same('one undo brings back all that the sweep took', (await count(t)).wood, 23);
    await t.press('.tools .tool[aria-label="Rétablir"]');
    same('one redo takes it away again', (await count(t)).wood, swept.wood);
  },

  /** On the water: two floats by hand, and the row goes on at their spacing; with the mirror, a touch gives both banks their float. In the workshop: a river of 24 m. */
  async floats(t) {
    await t.go(WORKSHOP);
    await t.frame(big ? 44 : 26, 12, big ? 0 : 0.2);
    await t.stroke([[0, 0], [12, 0], [24, 0]]);
    await pick(t, 5);
    await series(t, true);
    await t.tap(4, 0);
    await t.tap(8, 0);
    same('two floats laid by hand, four metres apart', (await count(t)).floats, 2);
    await t.trace([[8, 0], [12, -0.2], [19.4, 0.1]]);
    await t.shot(`${shots}/floats-1-finger-at-the-end.png`);
    await t.up();
    await t.shot(`${shots}/floats-2-laid.png`);
    same('the row goes on at their spacing: a float at 12, 16 and 20 m', await t.game((g) => g.editor.floats.map((f) => f.x).sort((a, b) => a - b)), [4, 8, 12, 16, 20]);
    await t.press('.tools .tool[aria-label="Annuler"]');
    same('one undo takes the row back, not the two laid by hand', (await count(t)).floats, 2);
    await t.press('.tools .tool[aria-label="Annuler"]');
    await t.press('.tools .tool[aria-label="Annuler"]');
    // The site is symmetric about 12 m: with the mirror, a touch is for both sides.
    await mirror(t, true);
    await t.tap(4, 0);
    same('with the mirror on, a touch gives a float to the joint and to its image', await t.game((g) => g.editor.floats.map((f) => f.x).sort((a, b) => a - b)), [4, 20]);
    await t.tap(20, 0);
    same('and a touch on either takes both away', (await count(t)).floats, 0);
    await mirror(t, false);
    // Two fingers with a float in hand, each on a joint: the view zooms, no float is hung.
    const was = await view(t);
    const [ax, ay] = await t.at(6, 0);
    const [bx, by] = await t.at(16, 0);
    await t.quick('down', ax, ay, 1);
    await t.quick('down', bx, by, 2);
    await t.move(bx + 80, by - 30, 2);
    await t.move(ax - 60, ay + 20, 1);
    const zoomed = (await view(t)).scale / was.scale;
    await t.up(2);
    await t.up(1);
    check('two fingers with a float in hand zoom the view', zoomed > 1.1, `scale × ${zoomed.toFixed(2)}`);
    same('and hang nothing', [(await count(t)).floats, await t.game((g) => g.editor.undoStack.length)], [0, await t.game((g) => g.editor.undoStack.length)]);
    await series(t, false);
  },

  /**
   * The great suspension bridge, whose main cable hangs by itself. A hundred metres, 249 pieces:
   * a deck, a cable, its hangers and a girder of fifty V's, four gestures with Série and the mirror.
   */
  async suspension(t) {
    await t.go('#/jouer/le-pont-suspendu');
    if (!(await t.game((g) => g.level.materials.includes('maincable')))) {
      console.log('  skipped: this site has no main cable yet');
      return;
    }
    const palette = await t.game((g) => g.level.materials);
    const slot = (mat) => palette.indexOf(mat) + 1;
    // Half the span and room at both ends between the edges of the screen where the view starts to follow the finger.
    const scale = big ? 24 : 13;
    const edge = t.device.width - (big ? 22 : 30);
    const near = big ? 22 : 30;
    // 1. The deck: a hundred metres in one stroke, the view following the finger.
    await t.show(scale, big ? 24 : 26, 3);
    await t.shot(`${shots}/suspension-0-site.png`);
    await t.down(...(await t.at(0, 0)));
    const [, y0] = await t.at(0, 0);
    await t.move(edge, y0);
    await t.page.waitForTimeout(700);
    await t.shot(`${shots}/suspension-1-deck-the-view-follows.png`);
    await reachAfterScroll(t, 100, 0, edge);
    await t.up();
    same('the deck, a hundred metres in one stroke: 50 pieces', (await count(t)).road, 50);
    // 2. The main cable, from the top of the far needle down to two metres over the middle: it hangs by itself, and the mirror lays the other half.
    await pick(t, slot('maincable'));
    await mirror(t, true);
    await t.show(scale, 82, 6);
    await t.down(...(await t.at(100, 12)));
    const [, yc] = await t.at(75, 6);
    await t.move(near, yc);
    for (let i = 0; i < 100; i++) {
      const [ax] = await t.at(50, 2);
      if (ax > near + 60) break;
      await t.page.waitForTimeout(60);
    }
    await t.move(near + 160, yc);
    await t.page.waitForTimeout(160);
    await t.move(...(await t.at(50, 2)));
    await t.shot(`${shots}/suspension-2-cable-hangs-under-the-finger.png`);
    await t.up();
    same('the main cable and its image: 26 pieces, a joint over every fourth metre', (await count(t)).maincable, 26);
    // 3. The hangers: a slide along half the deck, the mirror for the other half.
    await pick(t, slot('cable'));
    await series(t, true);
    await t.show(scale, 75, 4);
    await t.trace([[52, 0], [70, 0.2], [90, -0.1]]);
    await t.shot(`${shots}/suspension-3-hangers-finger-half-way.png`);
    await t.move(...(await t.at(96, 0)));
    await t.up();
    same('a hanger under every joint of the cable: 24 in one stroke', (await count(t)).cable, 24);
    // 4. The girder: from the far end of the deck to the middle, two metres under; the mirror lays the other half, and the chord is whole.
    await pick(t, slot('wood'));
    await t.show(scale, 75, 2);
    await t.trace([[100, 0], [98.6, -1.8], [80, -2]]);
    await t.shot(`${shots}/suspension-4-girder-finger-half-way.png`);
    await t.move(...(await t.at(50.4, -2)));
    await t.up();
    same('the girder of fifty V’s and its chord: 149 pieces of wood in one stroke', (await count(t)).wood, 149);
    same('four gestures in all', await t.game((g) => g.editor.undoStack.length), 4);
    same('the bridge is the reference bridge, piece for piece', await isReference(t), { missing: 0, extra: 0, floats: true });
    await t.game((g) => g.recenter());
    await t.page.waitForTimeout(900);
    await t.shot(`${shots}/suspension-5-built.png`);
    // What the site rations is refused in its own words: the cable laid is 102.6 m of the 110 m it gives.
    await pick(t, slot('maincable'));
    await series(t, false);
    await mirror(t, false);
    await t.show(scale, 20, 7);
    await t.trace([[0, 12], [6, 12], [16, 12]]);
    await t.shot(`${shots}/suspension-6-ration-refused.png`);
    await t.up();
    const said = await toast(t);
    check('a sixteen-metre length more is refused, with the site’s words', /câble porteur/i.test(said) && (await count(t)).maincable === 26, said);
    await t.game((g) => g.startTest());
    for (let i = 0; i < 240; i++) {
      const done = await t.game((g) => {
        if (g.world && g.world.status === 'running') g.fastForward(1);
        return g.world ? g.world.status : 'none';
      });
      if (done !== 'running') break;
    }
    same('the bridge built in four gestures carries its convoy', await t.game((g) => ({ status: g.world.status, broken: g.world.breaks.length })), { status: 'success', broken: 0 });
  },

  /**
   * The arch whose deck hangs from a net of leaning cables: a deck, a girder that vaults and
   * forty-eight cables in four gestures.
   */
  async arch(t) {
    await t.go('#/jouer/l-arche');
    if (!(await t.game((g) => g.level.materials.includes('girder')))) {
      console.log('  skipped: this site has no arch to vault yet');
      return;
    }
    const palette = await t.game((g) => g.level.materials);
    const slot = (mat) => palette.indexOf(mat) + 1;
    const span = await t.game((g) => Math.max(...g.level.anchors.map((a) => a.x)));
    const rise = await t.game((g) => Math.max(...g.level.solution.members.filter((m) => m.mat === 'girder').map((m) => Math.max(m.y1, m.y2))));
    const scale = Math.min(big ? 30 : 20, (t.device.width - (big ? 120 : 200)) / span);
    await t.frame(scale, span / 2, big ? rise / 2 - 2 : rise / 2 + 1);
    await t.stroke([[0, 0], [span / 2, 0], [span, 0]]);
    same('the deck, from rim to rim', (await count(t)).road, span / 2);
    await pick(t, slot('girder'));
    await mirror(t, true);
    await t.trace([[0, 0], [span / 8, rise / 2], [span / 4, (3 * rise) / 4]]);
    await t.move(...(await t.at(span / 2, rise)));
    await t.shot(`${shots}/arch-1-the-rib-vaults-under-the-finger.png`);
    await t.up();
    const rib = await t.game((g) => g.editor.members.filter((m) => m.mat === 'girder').length);
    same('the rib and its image: a joint over every joint of the deck', rib, span / 2);
    await pick(t, slot('cable'));
    await series(t, true);
    // Hangers first, as the site's first hint has it: a slide along half the deck, and every joint hangs from the joint of the rib right over it.
    await t.trace([[2, 0], [10, 0.2], [20, -0.1]]);
    await t.shot(`${shots}/arch-2-hangers-finger-half-way.png`);
    await t.move(...(await t.at(span / 2, 0)));
    await t.up();
    same('a hanger from every joint of the deck to the rib over it: twenty-seven with the mirror', (await count(t)).cable, span / 2 - 1);
    await t.press('.tools .tool[aria-label="Annuler"]');
    same('and one step to take them back', (await count(t)).cable ?? 0, 0);
    // The net. One cable by hand, from the joint of the deck at 8 m to the joint of the rib six metres back; the mirror lays its image.
    const at = (x) => t.game((g, wanted) => {
      const n = g.editor.nodes().filter((q) => q.x === wanted && q.y > 0.5).sort((a, b) => a.y - b.y)[0];
      return [n.x, n.y];
    }, x);
    await t.trace([[8, 0], [5.4, 0.9], await at(2)]);
    await t.shot(`${shots}/arch-3-one-cable-by-hand.png`);
    await t.up();
    same('one cable and its image, as any stroke lays them', (await count(t)).cable, 2);
    // Then a stroke from that joint along the deck: every joint hangs the same way, and the mirror makes the net of it.
    await t.trace([[8, 0], [20, 0.2], [36, -0.1]]);
    await t.shot(`${shots}/arch-4-the-net-finger-half-way.png`);
    await t.move(...(await t.at(span - 2, 0)));
    await t.up();
    await t.shot(`${shots}/arch-5-the-net-laid.png`);
    same('the whole net: 48 cables', (await count(t)).cable, 48);
    same('four gestures in all', await t.game((g) => g.editor.undoStack.length), 4);
    same('the bridge is the reference bridge, piece for piece', await isReference(t), { missing: 0, extra: 0, floats: true });
    same('nothing was said: the net was the tool’s doing', await t.page.locator('.toast').count(), 0);
    // By hand instead: the second cable that leans like the first brings a line about the tool.
    await t.press('.tools .tool[aria-label="Annuler"]');
    await mirror(t, false);
    await series(t, false);
    await t.stroke([[10, 0], [7.4, 1.4], await at(4)]);
    same('a second leaning cable by hand: a line says how the tool repeats it', await toast(t), 'Avec Série\u00a0: pars du joint d’où part ton premier câble et glisse le long du tablier. Les autres joints s’accrochent de la même façon.');
    await t.shot(`${shots}/arch-6-second-cable-by-hand.png`);
  },

  /**
   * A material the site rations by the metre: the mine gives 190 m of steel. A truss of steel over
   * the whole girder is refused whole, in the site's words for what the whole of it asks; a stretch
   * that fits is laid.
   */
  async rationed(t) {
    await t.go('#/jouer/poids-lourd');
    if (!(await t.game((g) => !!g.level.limits?.steel))) {
      console.log('  skipped: this site rations nothing yet');
      return;
    }
    const scale = big ? 26 : 15;
    const edge = t.device.width - (big ? 22 : 30);
    await t.show(scale, big ? 22 : 24, 1);
    await t.down(...(await t.at(0, 0)));
    const [, y0] = await t.at(0, 0);
    await t.move(edge, y0);
    await reachAfterScroll(t, 80, 0, edge);
    await t.up();
    // Half the girder between the edges of the screen where the view would start to follow the finger.
    await t.show(scale, 60, 1);
    same('the deck of the mine, eighty metres in one stroke', (await count(t)).road, 40);
    // The whole truss in wood, over the deck: half of it, and the mirror.
    await pick(t, 2);
    await series(t, true);
    await mirror(t, true);
    await t.trace([[80, 0], [78.8, 1.8], [60, 2]]);
    await t.move(...(await t.at(40.4, 2)));
    await t.shot(`${shots}/rationed-1-wood-truss-finger-at-the-middle.png`);
    await t.up();
    same('forty V’s upside down and their chord: 119 pieces of wood', (await count(t)).wood, 119);
    // All of it in steel: 257 m, and the mine gives 190.
    await pick(t, 3);
    await t.trace([[80, 0], [78.8, 1.8], [60, 2]]);
    await t.move(...(await t.at(40.4, 2)));
    await t.shot(`${shots}/rationed-2-steel-refused.png`);
    await t.up();
    const said = await toast(t);
    check('a truss of steel from end to end is refused whole, with the site’s words', /acier/i.test(said) && !(await count(t)).steel, said);
    await t.shot(`${shots}/rationed-3-the-site-says-why.png`);
    // The three V's on each side of the second needle, and their images: that fits.
    await t.trace([[58, 0], [59, 1.8], [64, 2]]);
    await t.move(...(await t.at(69.4, 2)));
    await t.up();
    const now = await count(t);
    check('a stretch that fits is laid, and its image with it', now.steel === 2 * (12 + 5) && now.wood === 119 - 2 * (12 + 5), `${now.steel} of steel, ${now.wood} of wood`);
    await t.shot(`${shots}/rationed-4-steel-where-it-fits.png`);
    await mirror(t, false);
    await series(t, false);
  },

  /**
   * The road hung along the cliff: twenty-nine joints, twenty-nine cables and no more, from seven
   * rings in the rock. A fan that asks for more than the site has lays nothing, and the site says
   * how many it asked for; seven fans that fit lay the lot.
   */
  async cliffs(t) {
    await t.go('#/jouer/les-falaises');
    if (!(await t.game((g) => !!g.level.limits?.cable))) {
      console.log('  skipped: this site does not count its cables');
      return;
    }
    const road = (x) => -0.2 * x;
    // The whole site between the bars, from the highest ring to the foot of the road: twenty-three metres of height.
    const scale = big ? 17 : 9;
    await t.show(scale, 30, -0.5);
    await t.shot(`${shots}/cliffs-0-site.png`);
    await t.stroke([[0, 0], [30, road(30)], [60, road(60)]]);
    same('the deck, sixty metres down twelve, in one stroke', (await count(t)).road, 30);
    await pick(t, 2);
    await series(t, true);
    /** A fan from a ring: the finger comes down on it, reaches the deck at one joint and slides along it to another. */
    const fan = async (ring, from, to, picture) => {
      await t.trace([ring, [from, road(from)], [(from + to) / 2, road((from + to) / 2)]]);
      if (picture) await t.shot(picture);
      await t.move(...(await t.at(to, road(to))));
    };
    // From the ring at the top of the first cliff, a sweep along the whole road: far more cables than the twenty-nine there are.
    await fan([0, 11], 2, 58);
    await t.shot(`${shots}/cliffs-1-more-than-the-site-has.png`);
    await t.up();
    const said = await toast(t);
    check('a fan that asks for more cables than are left lays none, and the site says how many it asked for', /^Il ne reste que 29 câbles\s: il en faudrait \d+\.$/.test(said) && !(await count(t)).cable, said);
    await t.shot(`${shots}/cliffs-2-the-site-says-why.png`);
    // The fans of the site: each of the four high rings to the joints nearest it, each of the three low ones to the joint under it and its two neighbours.
    await fan([20, 7], 14, 26, `${shots}/cliffs-3-fan-finger-half-way.png`);
    await t.up();
    same('seven stays from one ring in one stroke', (await count(t)).cable, 7);
    for (const [ring, from, to] of [
      [[40, 3], 34, 46],
      [[0, 11], 2, 6],
      [[60, -1], 58, 54],
      [[10, 3], 8, 12],
      [[30, -1], 28, 32],
    ]) {
      await fan(ring, from, to);
      await t.up();
    }
    await fan([50, -5], 48, 52);
    await t.shot(`${shots}/cliffs-4-the-last-three.png`);
    await t.up();
    same('twenty-nine stays, and none left', (await count(t)).cable, 29);
    same('eight gestures in all', await t.game((g) => g.editor.undoStack.length), 8);
    same('the bridge is the reference bridge, piece for piece', await isReference(t), { missing: 0, extra: 0, floats: true });
    await t.shot(`${shots}/cliffs-5-built.png`);
    // One more, by hand: there is none left, and the site says so.
    await series(t, false);
    await t.page.waitForSelector('.toast', { state: 'detached', timeout: 8000 }).catch(() => {});
    await t.stroke([[20, 7], [15, 2], [10, road(10)]]);
    const none = await toast(t);
    check('a thirtieth cable is refused in the site’s words', /^Les 29 câbles du chantier sont posés\s: il n’en reste plus\.$/.test(none) && (await count(t)).cable === 29, none);
    await t.game((g) => g.startTest());
    for (let i = 0; i < 240; i++) {
      const done = await t.game((g) => {
        if (g.world && g.world.status === 'running') g.fastForward(1);
        return g.world ? g.world.status : 'none';
      });
      if (done !== 'running') break;
    }
    same('the road hung in eight gestures carries its coach', await t.game((g) => ({ status: g.world.status, broken: g.world.breaks.length })), { status: 'success', broken: 0 });
  },

  /**
   * The harbour: a piston is one piece from joint to joint, and never a series; a joint touched
   * with the tool on still offers its fittings; a series laid beside them leaves them alone.
   */
  async harbour(t) {
    await t.go('#/jouer/le-pont-levis');
    if (!(await t.game((g) => g.level.materials.includes('piston')))) {
      console.log('  skipped: this site has no piston');
      return;
    }
    const palette = await t.game((g) => g.level.materials);
    const slot = (mat) => palette.indexOf(mat) + 1;
    // The pass: a leaf of fourteen metres between two quays, the ring of its piston four metres down the left one.
    await t.show(big ? 42 : 22, 47, big ? -0.5 : -0.8);
    await t.stroke([[40, 0], [47, 0], [54, 0]]);
    same('the leaf, from quay to quay', (await count(t)).road, 7);
    await pick(t, slot('piston'));
    await series(t, true);
    // From a joint of the leaf down beside it to the ring: a bar would come out as a V.
    await t.trace([[44, 0], [42.8, -1.4], [41, -3.2]]);
    await t.move(...(await t.at(40, -4)));
    await t.shot(`${shots}/harbour-1-piston-from-the-leaf.png`);
    await t.up();
    same('with the tool on, a piston drawn from the leaf to the ring is one piston, and nothing else', [(await count(t)).piston, await t.game((g) => g.editor.members.length)], [1, 8]);
    await t.press('.tools .tool[aria-label="Annuler"]');
    // From the ring up to the leaf, the finger wavering along it: a bar would fan out.
    await t.trace([[40, -4], [42, -2], [43.7, -0.2], [44.3, 0.1]]);
    await t.move(...(await t.at(44, 0)));
    await t.shot(`${shots}/harbour-2-piston-from-the-ring.png`);
    await t.up();
    same('and from the ring to the leaf, one piston', [(await count(t)).piston, await t.game((g) => g.editor.members.length)], [1, 8]);
    // A joint touched, the tool still on: its fittings are offered as ever.
    const lock = await t.game((g) => g.level.solution.locks?.[0] ?? null);
    if (lock) {
      await t.tap(lock.x, lock.y);
      await t.page.waitForSelector('.chip-toggle.fit', { timeout: 10000 });
      await t.shot(`${shots}/harbour-3-the-joint-offers-its-lock.png`);
      await t.press('.chip-toggle.fit');
      same('a joint touched with the tool on takes its lock', await t.game((g) => g.editor.fittings.locks.length), 1);
    }
    // The truss over the leaf, in one stroke; the piston and the lock are where they were.
    await pick(t, slot('wood'));
    await t.trace([[40, 0], [41, 1.8], [47, 2]]);
    await t.shot(`${shots}/harbour-4-truss-over-the-leaf.png`);
    await t.move(...(await t.at(54, 2)));
    await t.up();
    const now = await count(t);
    same('the truss over the leaf is laid beside them: seven triangles and their chord, the piston and the lock untouched', [now.wood, now.piston, await t.game((g) => g.editor.fittings.locks.length)], [20, 1, lock ? 1 : 0]);
    await series(t, false);
  },

  /** The earthquake: a damper is put where the player wants it, one at a time, with the tool on or off. */
  async quake(t) {
    await t.go('#/jouer/la-secousse');
    if (!(await t.game((g) => g.level.materials.includes('damper')))) {
      console.log('  skipped: this site has no damper');
      return;
    }
    const palette = await t.game((g) => g.level.materials);
    const slot = (mat) => palette.indexOf(mat) + 1;
    await t.show(big ? 40 : 22, 12, big ? -1.5 : -1.8);
    await t.stroke([[0, 0], [12, 0], [24, 0]]);
    await pick(t, slot('steel'));
    await series(t, true);
    await t.trace([[0, 0], [1, -1.8], [12, -2]]);
    await t.move(...(await t.at(24, -2)));
    await t.up();
    same('the span of twenty-four metres on its truss of steel: 35 pieces in one stroke', (await count(t)).steel, 35);
    await pick(t, slot('damper'));
    // From a joint of the deck down beside it: a bar would be a V, or a truss.
    await t.trace([[10, 0], [10.4, -1], [11, -2]]);
    await t.shot(`${shots}/quake-1-damper-from-the-deck.png`);
    await t.up();
    // From the needle of rock up to a point of the truss and along: a bar would go on.
    await t.trace([[12, -5], [12.5, -3.5], [13, -2], [13.4, -2]]);
    await t.move(...(await t.at(13, -2)));
    await t.shot(`${shots}/quake-2-damper-from-the-needle.png`);
    await t.up();
    const now = await count(t);
    same('two dampers, each where it was drawn, and the truss as it was', [now.damper, now.steel + now.damper], [2, 35 + 1]);
    await series(t, false);
  },

  /**
   * Archimedes' site counts its floats: ten. Two by hand bring a line about the tool; a row that
   * asks for more than are left gives none and says how many it asked for; the row that fits is one slide.
   */
  async counted(t) {
    await t.go('#/jouer/archimede');
    if (!(await t.game((g) => !!g.level.limits?.float))) {
      console.log('  skipped: this site does not count its floats');
      return;
    }
    const scale = big ? 13.5 : 7.6;
    await t.show(scale, 45, big ? 0 : -0.5);
    await t.stroke([[0, 0], [12, 0], [24, 0]]);
    await t.stroke([[58, 0], [74, 0], [90, 0]]);
    same('two bridges, two strokes', (await count(t)).road, 28);
    same('the tool is there for the floats, and for nothing else', await t.game((g) => g.aids.allow), { truss: false, posts: false, fan: false, floats: true });
    await pick(t, 2);
    await t.tap(8, 0);
    await t.page.waitForTimeout(400);
    same('one float by hand: nothing is said', await t.page.locator('.toast').count(), 0);
    await t.tap(16, 0);
    same('a second one: a line says the next ones could be a row', await toast(t), 'Avec Série, fais glisser un flotteur le long du tablier\u00a0: la rangée garde l’écart de tes deux premiers.');
    await t.shot(`${shots}/counted-1-second-float-by-hand.png`);
    await t.page.waitForSelector('.toast', { state: 'detached', timeout: 8000 });
    await series(t, true);
    // The second bridge: one float, then a slide to the far bank with nothing to show a spacing: a float on every joint, more than are left.
    await t.tap(60, 0);
    await t.trace([[60, 0], [70, 0.1], [80, 0]]);
    await t.move(...(await t.at(88, 0)));
    await t.shot(`${shots}/counted-2-more-than-the-site-has.png`);
    await t.up();
    const said = await toast(t);
    check('a row that asks for more floats than are left gives none, and the site says how many it asked for', /^Il ne reste que 7 flotteurs\s: il en faudrait 14\.$/.test(said) && (await count(t)).floats === 3, said);
    await t.page.waitForSelector('.toast', { state: 'detached', timeout: 8000 });
    // A second float four metres on shows the spacing: from it, the row goes on every four metres.
    await t.tap(64, 0);
    await t.trace([[64, 0], [72, 0.1], [80, 0]]);
    await t.shot(`${shots}/counted-3-row-finger-half-way.png`);
    await t.move(...(await t.at(88, 0)));
    await t.up();
    same('the row keeps the spacing shown: ten floats, those of the reference', [(await count(t)).floats, (await isReference(t)).floats], [10, true]);
    await t.press('.tools .tool[aria-label="Annuler"]');
    same('one undo takes the row back, not the floats laid by hand', (await count(t)).floats, 4);
    await t.press('.tools .tool[aria-label="Rétablir"]');
    await series(t, false);
    await t.tap(62, 0);
    const none = await toast(t);
    check('an eleventh float is refused in the site’s words', /^Les 10 flotteurs du chantier sont posés\s: il n’en reste plus\.$/.test(none) && (await count(t)).floats === 10, none);
  },

  /**
   * Sites that come with pieces of their own. A series along an old deck lays nothing where the
   * old bridge already has the piece, and the eraser that sweeps across it takes nothing of it.
   * On the ridge in the wind, the stays come from the tops of the old masts and up from the low
   * anchors: a fan for each stretch of deck that hangs from one of them.
   */
  async presets(t) {
    await t.go('#/jouer/premiere-neige');
    const old = await t.game((g) => (g.level.preset ?? []).length);
    if (!old) {
      console.log('  skipped: this site has no bridge of its own');
      return;
    }
    const palette = await t.game((g) => g.level.materials);
    const slot = (mat) => palette.indexOf(mat) + 1;
    // The first old bridge: twelve metres on its truss.
    await t.show(big ? 44 : 24, 6, big ? -1 : -1.2);
    const depth = await t.game((g) => {
      const under = (g.level.preset ?? []).flatMap((m) => [m, { x1: m.x2, y1: m.y2 }]).filter((p) => p.x1 === 1 && p.y1 < 0);
      return under.length ? -Math.max(...under.map((p) => p.y1)) : 2;
    });
    await pick(t, slot('wood'));
    await series(t, true);
    await t.trace([[0, 0], [0.8, -depth + 0.2], [6, -depth]]);
    await t.move(...(await t.at(12, -depth)));
    await t.shot(`${shots}/presets-1-over-the-old-truss.png`);
    await t.up();
    same('a series over the old truss, in its own wood, lays nothing: every piece is there', await t.game((g) => g.editor.members.length), 0);
    await tool(t, 'erase');
    await t.trace([[1, -depth + 0.4], [6, -depth + 0.1]]);
    await t.move(...(await t.at(11, -depth + 0.4)));
    await t.up();
    same('the eraser swept along the old chord takes nothing of the old bridge', await t.game((g) => [(g.level.preset ?? []).length, g.editor.members.length]), [old, 0]);
    await series(t, false);

    await t.go('#/jouer/coup-de-vent');
    const limit = await t.game((g) => g.level.limits?.cable?.pieces ?? 0);
    const road = await t.game((g) => g.level.solution.members.filter((m) => m.mat === 'road').map((m) => [m.x1, m.y1, m.x2, m.y2]));
    const xs = road.flatMap((m) => [m[0], m[2]]);
    const [left, right] = [Math.min(...xs), Math.max(...xs)];
    const height = (x) => {
      const m = road.find((q) => Math.min(q[0], q[2]) <= x && x <= Math.max(q[0], q[2]));
      return m[1] + ((m[3] - m[1]) * (x - m[0])) / (m[2] - m[0]);
    };
    await t.show(big ? 20 : 12, 30, big ? 2 : 1.5);
    // The deck, from one end to the other through the tops of the old masts.
    const anchorsOnRoad = await t.game((g, [a, b]) => g.level.anchors.filter((p) => p.x >= a && p.x <= b && p.y >= -0.5).map((p) => [p.x, p.y]), [left, right]);
    const tops = anchorsOnRoad.filter(([x, y]) => Math.abs(height(x) - y) < 1e-6).sort((p, q) => p[0] - q[0]);
    for (let i = 0; i + 1 < tops.length; i++) {
      if ((await t.game((g, [x1, y1, x2, y2]) => g.level.solution.members.some((m) => m.mat === 'road' && Math.min(m.x1, m.x2) >= Math.min(x1, x2) && Math.max(m.x1, m.x2) <= Math.max(x1, x2)) && !(g.level.preset ?? []).some((m) => m.x1 === x1 && m.y1 === y1 && m.x2 === x2 && m.y2 === y2), [...tops[i], ...tops[i + 1]]))) await t.stroke([tops[i], tops[i + 1]]);
    }
    same('the deck of the ridge', (await count(t)).road, road.length);
    await pick(t, (await t.game((g) => g.level.materials.indexOf('cable'))) + 1);
    await series(t, true);
    // From the top of each old mast and from each low anchor, a fan to each run of joints the reference ties to it.
    const tied = await t.game((g) => {
      const deck = new Set(g.level.solution.members.filter((m) => m.mat === 'road').flatMap((m) => [m.x1 + ',' + m.y1, m.x2 + ',' + m.y2]));
      const by = new Map();
      for (const m of g.level.solution.members) {
        if (m.mat !== 'cable') continue;
        const [a, b] = deck.has(m.x1 + ',' + m.y1) ? [[m.x2, m.y2], [m.x1, m.y1]] : [[m.x1, m.y1], [m.x2, m.y2]];
        const k = a.join(',');
        by.set(k, [...(by.get(k) ?? []), b]);
      }
      return [...by].map(([k, joints]) => ({ from: k.split(',').map(Number), joints: joints.sort((p, q) => p[0] - q[0]) }));
    });
    const fans = [];
    for (const { from, joints } of tied) {
      let run = [];
      for (const j of joints) {
        // Two metres on along the deck: the same run. Further: another stretch, another stroke.
        if (run.length && j[0] - run[run.length - 1][0] > 2.05) fans.push({ from, joints: run }), (run = []);
        run.push(j);
      }
      fans.push({ from, joints: run });
    }
    let strokes = 0;
    for (const fan of fans) {
      const [first, last] = [fan.joints[0], fan.joints[fan.joints.length - 1]];
      await t.trace([fan.from, first, [(first[0] + last[0]) / 2, height((first[0] + last[0]) / 2)]]);
      if (strokes === 0) await t.shot(`${shots}/presets-2-fan-from-a-low-anchor.png`);
      await t.move(...(await t.at(...last)));
      await t.up();
      strokes++;
    }
    same(`the stays of the ridge, a fan for each run of joints: ${limit} cables in ${fans.length} strokes, the reference bridge`, [(await count(t)).cable, await isReference(t)], [limit, { missing: 0, extra: 0, floats: true }]);
    await series(t, false);
  },

  /**
   * Stays that are not on every joint: the great bridge hangs its channel span from two needles, a
   * stay every four metres. One stay by hand, and the fan that lands four metres further on keeps
   * that spacing; landing on the very next joint, it lays every joint.
   */
  async spaced(t) {
    await t.go('#/jouer/le-grand-pont');
    const needles = await t.game((g) => [52, 92].every((x) => g.editor.isAnchor(x, 17)));
    if (!needles) {
      console.log('  skipped: this site has not the two needles of the great bridge');
      return;
    }
    const slot = (await t.game((g) => g.level.materials.indexOf('cable'))) + 1;
    await t.show(big ? 28 : 15, 72, big ? 12 : 12.6);
    await t.stroke([[54, 9], [72, 9], [90, 9]]);
    await pick(t, slot);
    const wanted = await t.game((g) => g.level.solution.members.filter((m) => m.mat === 'cable').length);
    /** The cables laid that are of the reference, and those that are not. */
    const cables = () =>
      t.game((g) => {
        const key = (m) => (m.x1 < m.x2 || (m.x1 === m.x2 && m.y1 <= m.y2) ? [m.x1, m.y1, m.x2, m.y2] : [m.x2, m.y2, m.x1, m.y1]).join(',');
        const want = new Set(g.level.solution.members.filter((m) => m.mat === 'cable').map(key));
        const got = g.editor.members.filter((m) => m.mat === 'cable').map(key);
        return { right: got.filter((k) => want.has(k)).length, wrong: got.filter((k) => !want.has(k)).length };
      });
    // From the left needle, one stay by hand to the joint six metres from the edge.
    await t.stroke([[52, 17], [56, 13], [60, 9]]);
    same('one stay by hand', await cables(), { right: 1, wrong: 0 });
    await series(t, true);
    // The fan lands four metres further on, and slides: a stay every four metres, as the first two are.
    await t.trace([[52, 17], [58, 13], [64, 9], [68, 9.1]]);
    await t.shot(`${shots}/spaced-1-every-other-joint.png`);
    await t.move(...(await t.at(72, 9)));
    await t.up();
    same('the fan that lands two joints on from a stay keeps that spacing: the stays of the reference, and no other', await cables(), { right: 7, wrong: 0 });
    // From the right needle, a stay by hand, then a fan that lands on the very next joint: every joint.
    await series(t, false);
    await t.stroke([[92, 17], [88, 13], [84, 9]]);
    await series(t, true);
    await t.trace([[92, 17], [87, 13], [82, 9], [80, 9.1]]);
    await t.shot(`${shots}/spaced-2-every-joint.png`);
    await t.move(...(await t.at(78, 9)));
    await t.up();
    const dense = await cables();
    check('landing on the very next joint, the fan lays every joint', dense.right === 8 + 2 && dense.wrong === 3, JSON.stringify(dense));
    await t.press('.tools .tool[aria-label="Annuler"]');
    // And the one the site asks for: landing four metres on.
    await t.trace([[92, 17], [86, 13], [80, 9], [78, 9.1]]);
    await t.move(...(await t.at(76, 9)));
    await t.up();
    same('the stays of the channel, two by hand and two fans: the reference, cable for cable', [await cables(), wanted], [{ right: wanted, wrong: 0 }, 12]);
    await series(t, false);
  },

  /** The second post laid by hand between the two decks: a line says the tool would have laid them all. */
  async hint(t) {
    await t.go('#/jouer/deux-etages');
    await t.stroke([[0, 0], [18, 0], [36, 0]]);
    await t.stroke([[0, 5], [18, 5], [36, 5]]);
    await pick(t, 3);
    await t.stroke([[2, 0], [2, 2.5], [2, 5]]);
    await t.page.waitForTimeout(400);
    same('one post by hand: nothing is said', await t.page.locator('.toast').count(), 0);
    await t.stroke([[4, 0], [4, 2.5], [4, 5]]);
    same('a second one: a line says there is a quicker way', await toast(t), 'Avec Série, glisse le long du tablier\u00a0: toutes ces pièces verticales se posent d’un seul trait.');
    await t.shot(`${shots}/hint-1-second-post-by-hand.png`);
    // The line is said once: the rest of the row, laid by the tool, brings nothing more.
    await t.page.waitForSelector('.toast', { state: 'detached', timeout: 5000 });
    await series(t, true);
    await t.stroke([[4, 0], [20, 0.1], [34, 0]]);
    same('the tool lays the other fifteen', (await count(t)).steel, 17);
    await t.page.waitForTimeout(500);
    same('and says nothing of it', await t.page.locator('.toast').count(), 0);
  },

  /** The tool arrives with the second world: a line says so, the button asks to be tried, and its sheet opens the first time. Not in the valley. */
  async arrival(t) {
    await t.go('#/jouer/le-ravin');
    same('in the valley, where trusses are laid by hand, there is no such tool', await t.page.locator('.tool-series').count(), 0);
    await t.go('#/jouer/poids-lourd');
    same('at the first site of the canyon a line says the tool has come', await toast(t), 'Nouvel outil\u00a0: Série. Avec lui, un trait le long du tablier pose tout un treillis.');
    await t.shot(`${shots}/arrival-1-toast.png`);
    check('its button asks to be tried', (await t.page.locator('.tool-series.untried').count()) === 1);
    await t.press('.tool-series');
    await t.page.waitForSelector('.sheet.aid');
    await t.page.waitForTimeout(450);
    await t.shot(`${shots}/arrival-2-sheet.png`);
    same('the sheet shows what the site offers: a truss, and hangers and posts; no fan before the level that teaches stays', await t.page.locator('.aid-rows li b').allInnerTexts(), ['Treillis', 'Suspentes, poteaux']);
    await t.press('.sheet.aid .btn.primary');
    await t.page.waitForSelector('.scrim', { state: 'detached' });
    same('the tool is on, and no longer asks', [await t.game((g) => g.aids.series.value), await t.page.locator('.tool-series.untried').count()], [true, 0]);
    await t.shot(`${shots}/arrival-3-on.png`);
    // The sheet opens once: off and on again, the tool says one line.
    await t.press('.tool-series');
    await t.press('.tool-series');
    same('turned on again, it opens no sheet', await t.page.locator('.sheet').count(), 0);
  },

  /** Until the player has got as far as the level that teaches stays, a stroke from a cliff to the deck and along it is one stay. In the workshop: a canyon of 20 m. */
  async gating(t) {
    await t.go(WORKSHOP);
    await t.frame(big ? 44 : 24, 10, big ? 1 : 1.8);
    await t.stroke([[0, 0], [10, 0], [20, 0]]);
    await pick(t, 4);
    await series(t, true);
    same('what the site offers to whoever has crossed the valley and no more', await t.game((g) => g.aids.allow), { truss: true, posts: true, fan: false, floats: false });
    await t.trace([[-1, 5], [0.5, 2.5], [2, 0.1], [8, 0]]);
    await t.shot(`${shots}/gating-1-no-fan-yet.png`);
    await t.up();
    same('until the level that teaches stays is open to the player, Série lays them one at a time', (await count(t)).cable, 1);
  },

  /**
   * From the level that teaches stays on, the tool lays them. Nothing is said at the door: its
   * sheet shows the fan, and a line comes when a second stay leaves the same ring by hand.
   */
  async learned(t) {
    await t.go(WORKSHOP);
    await t.frame(big ? 44 : 24, 10, big ? 1 : 1.8);
    await t.page.waitForTimeout(1500);
    same('nothing is said at the door', await t.page.locator('.toast').count(), 0);
    await t.stroke([[0, 0], [10, 0], [20, 0]]);
    await pick(t, 4);
    await series(t, true, true);
    await t.page.waitForSelector('.sheet.aid');
    await t.page.waitForTimeout(450);
    await t.shot(`${shots}/learned-1-sheet-with-the-fan.png`);
    same('the sheet shows the fan as well', await t.page.locator('.aid-rows li b').allInnerTexts(), ['Treillis', 'Suspentes, poteaux', 'Haubans']);
    await t.press('.sheet.aid .btn.primary');
    await t.page.waitForSelector('.scrim', { state: 'detached' });
    // By hand first: one stay from the top of the cliff, then another from the same anchor.
    await series(t, false);
    await t.stroke([[-1, 5], [0.5, 2.5], [2, 0]]);
    await t.page.waitForTimeout(400);
    same('one stay by hand: nothing is said', await t.page.locator('.toast').count(), 0);
    await t.stroke([[-1, 5], [1.5, 2.5], [4, 0]]);
    same('a second one from the same anchor: a line says the tool lays them all', await toast(t), 'Avec Série\u00a0: pars du même point, rejoins le tablier plus loin que ton dernier hauban et glisse. La rangée garde cet écart.');
    await t.shot(`${shots}/learned-2-second-stay-by-hand.png`);
    await t.page.waitForSelector('.toast', { state: 'detached', timeout: 8000 });
    await t.press('.tools .tool[aria-label="Annuler"]');
    await t.press('.tools .tool[aria-label="Annuler"]');
    same('both taken back', (await count(t)).cable ?? 0, 0);
    await series(t, true);
    await mirror(t, true);
    await t.trace([[-1, 5], [0.5, 2.5], [2, 0.1], [8, 0]]);
    await t.shot(`${shots}/learned-3-fan-from-the-cliff.png`);
    await t.up();
    same('from the top of the cliff, with the mirror: eight stays in one stroke', (await count(t)).cable, 8);
  },
};

/** A player who has crossed these levels and nothing else, with nothing unlocked by favour; `rest` is the rest of what the game finds in its storage. */
function progress(ids, rest = {}) {
  const levels = {};
  // A level rebuilt under the same name is kept under its name and its making: both are marked.
  for (const id of ids) for (const key of [id, id + '@2', id + '@3']) levels[key] = { stars: { crossed: true, intact: true, thrifty: false }, bestCost: 1000, hints: 0, attempts: 1 };
  return storage({ tips: ['probe', 'rotate'], unlockAll: false, levels, ...rest });
}
const VALLEY = ['premiers-pas', 'la-pile', 'le-triangle', 'par-dessus', 'la-camionnette', 'le-ravin', 'la-route-des-collines'];
/** The sites of the free-play workshop the scenarios build on: nobody rebuilds those. */
const site = (name, span, rise = 0) => ({ site: name, span, rise, weather: 'clear', vehicles: ['car'] });
const RAVINE = site('ravin', 16, 2);
const CANYON = site('canyon', 20);
const RIVER = site('fleuve', 24);
const STORES = {
  truss: storage({ sandbox: RAVINE }),
  pinch: storage({ sandbox: RAVINE }),
  eraser: storage({ sandbox: RAVINE }),
  fan: storage({ sandbox: CANYON }),
  floats: storage({ sandbox: RIVER }),
  hint: storage({ tips: ['probe', 'rotate', 'serie', 'serie-sheet', 'serie-on-2', 'serie-on-3', 'serie-fan', 'serie-floats'] }),
  counted: storage({ tips: ['probe', 'rotate', 'serie', 'serie-sheet', 'serie-on-2', 'serie-on-3', 'serie-fan', 'serie-posts', 'serie-ties'] }),
  arch: storage({ tips: ['probe', 'rotate', 'serie', 'serie-sheet', 'serie-on-2', 'serie-on-3', 'serie-fan', 'serie-floats', 'serie-posts'] }),
  arrival: progress(VALLEY),
  gating: progress(VALLEY, { sandbox: CANYON }),
  learned: progress([...VALLEY, 'poids-lourd'], { sandbox: CANYON, tips: ['probe', 'rotate', 'serie'] }),
};

for (const [name, run] of Object.entries(scenarios)) {
  if (only && !only.includes(name)) continue;
  console.log(`${name} (${device}, ${engine})`);
  const t = await open({ device, engine, url, store: STORES[name] });
  try {
    await run(t);
  } catch (e) {
    failures++;
    console.log('  FAIL ' + name + ' stopped: ' + (e.stack ?? e));
  }
  if (t.errors.length) {
    failures += t.errors.length;
    console.log('  errors of the page:\n    ' + [...new Set(t.errors)].join('\n    '));
  }
  await t.close();
}
console.log(failures ? `\n${failures} failure(s)` : '\nAll good');
process.exit(failures ? 1 : 0);
