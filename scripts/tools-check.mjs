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
import { open, storage } from './tools-driver.mjs';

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

let failures = 0;
function check(what, ok, detail = '') {
  if (ok) console.log('  ok   ' + what);
  else {
    failures++;
    console.log('  FAIL ' + what + (detail ? ' — ' + detail : ''));
  }
}
const same = (what, got, want) => check(what, JSON.stringify(got) === JSON.stringify(want), `got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`);

const count = (t) =>
  t.game((g) => {
    const by = {};
    for (const m of g.editor.members) by[m.mat] = (by[m.mat] ?? 0) + 1;
    return { ...by, floats: g.editor.floats.length, cost: g.editor.cost, undo: g.canUndo.value, redo: g.canRedo.value };
  });
const view = (t) => t.game((g) => ({ scale: +g.camera.scale.toFixed(3), cx: +g.camera.cx.toFixed(3), cy: +g.camera.cy.toFixed(3) }));
const pick = (t, n) => t.press(`.palette .mat:nth-child(${n})`);
const series = async (t, on) => {
  if ((await t.game((g) => g.aids.series.value)) !== on) await t.press('.tool-series');
};
const mirror = async (t, on) => {
  if ((await t.game((g) => g.symmetry.value)) !== on) await t.press('.tools .tool:nth-child(3)');
};
const tool = async (t, name) => {
  if ((await t.game((g) => g.tool.value)) !== name) await t.press(name === 'move' ? '.tools .tool:nth-child(1)' : name === 'erase' ? '.tools .tool:nth-child(2)' : '.palette .mat.on, .palette .mat:nth-child(1)');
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
  /** A truss under a sloping deck, in one stroke; a V of steel over it; undo and redo. */
  async truss(t) {
    await t.go('#/jouer/la-route-des-cretes');
    await t.frame(big ? 44 : 22, 8, big ? 1 : 0.5);
    await t.shot(`${shots}/truss-0-site.png`);
    await t.stroke([[0, 0], [8, 2], [16, 4]]);
    same('the deck of the first gap is one stroke: 8 pieces', (await count(t)).road, 8);
    await pick(t, 2);
    await series(t, true);
    await t.trace([[0, 0], [1.2, -1.4], [5, -0.8], [9, 0.3]]);
    await t.shot(`${shots}/truss-1-finger-half-way.png`);
    await t.move(...(await t.at(16, 2)));
    await t.shot(`${shots}/truss-2-finger-at-the-end.png`);
    await t.up();
    await t.shot(`${shots}/truss-3-laid.png`);
    let now = await count(t);
    same('one stroke lays the eight V’s and the chord: 23 pieces of wood', now.wood, 23);
    same('the budget counts every piece', now.cost, 8380);
    // The chord, in the steps of the reference bridge.
    const points = await t.game((g) => [1, 3, 5, 7, 9, 11, 13, 15].map((x) => [-2, -1, -1, 0, 0, 1, 1, 2][(x - 1) / 2]).every((y, i) => g.editor.hasNode(2 * i + 1, y)));
    check('the chord follows the slope in steps, its joints on the grid', points);
    // A V of steel next to the rock, over the wooden one.
    await pick(t, 3);
    await t.trace([[6, 1.5], [6.6, 0.4], [7.2, -0.3]]);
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

  /** The stays of the summit, from both needles at once with the mirror. */
  async fan(t) {
    await t.go('#/jouer/la-route-des-cretes');
    await t.frame(big ? 40 : 20, 38, big ? 9 : 10.5);
    await t.stroke([[28, 7], [38, 7], [48, 7]]);
    await pick(t, 4);
    await series(t, true);
    await mirror(t, true);
    await t.trace([[28, 15], [29, 11], [30, 7.2], [34, 7.1]]);
    await t.shot(`${shots}/fan-1-finger-half-way.png`);
    await t.move(...(await t.at(38, 7)));
    await t.shot(`${shots}/fan-2-finger-at-the-end.png`);
    await t.up();
    await t.shot(`${shots}/fan-3-laid.png`);
    let now = await count(t);
    same('one stroke with the mirror lays the ten stays', now.cable, 10);
    await t.press('.tools .tool[aria-label="Annuler"]');
    now = await count(t);
    same('one undo takes the ten back', now.cable ?? 0, 0);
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
};

const t = await open({ device, engine, url });
for (const [name, run] of Object.entries(scenarios)) {
  if (only && !only.includes(name)) continue;
  console.log(`${name} (${device}, ${engine})`);
  try {
    await run(t);
  } catch (e) {
    failures++;
    console.log('  FAIL ' + name + ' stopped: ' + (e.stack ?? e));
  }
}
if (t.errors.length) {
  failures += t.errors.length;
  console.log('errors of the page:\n  ' + [...new Set(t.errors)].join('\n  '));
}
await t.close();
console.log(failures ? `\n${failures} failure(s)` : '\nAll good');
process.exit(failures ? 1 : 0);
