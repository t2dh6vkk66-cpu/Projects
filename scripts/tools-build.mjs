/**
 * Builds the reference bridge of a level with fingers on the glass, gesture by gesture, the way a
 * player would with the tools asked for, and says what it took: strokes, touches of the controls,
 * movements of the view, and the time all of it takes at a plausible pace.
 *
 *   npm run dev -- --port 5233          (in another terminal)
 *   node scripts/tools-build.mjs <level> --tools hand|mirror|serie [--device ipad|iphone]
 *                                [--url http://127.0.0.1:5233/] [--shots shots/build] [--quiet]
 *
 * The gestures are those `scripts/strokes.ts` finds on the editor's model; here each one is made
 * with touches only, in Chromium, through the browser's own input: the material is picked in the
 * palette, the mirror and the Série tool are turned on and off on the bar, the view is moved with
 * two fingers, and a stroke that goes further than the screen rests at its edge while the view
 * follows. After each gesture the bridge is compared with what the model expected, and at the
 * end with the reference, piece for piece; then it is tested.
 *
 * The time is not that of this script, which a busy machine slows and no hesitation ever does: it
 * is counted from what the fingers did, at the pace written in `PACE`.
 */
import { execFileSync } from 'node:child_process';
import { mirror, open, pick, series, storage, tool } from './tools-driver.mjs';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf('--' + name);
  return i >= 0 ? args[i + 1] : fallback;
};
const id = args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--') && args[i - 1] !== '--quiet'));
const tools = opt('tools', 'serie');
const device = opt('device', 'ipad');
const url = opt('url', 'http://127.0.0.1:5233/');
const shots = opt('shots');
const quiet = args.includes('--quiet');
if (!id) throw new Error('which level?');

/**
 * A plausible pace for a player who knows what to draw. Finding the joint and putting the finger
 * on it; drawing, slowly enough to end on the right joint; lifting and glancing at the result;
 * a touch of a control on the bar; a movement of the view with two fingers.
 */
const PACE = { aim: 0.6, draw: 300, lift: 0.4, control: 0.7, view: 1, slide: 800 };
/** The zoom a finger builds at: two metres of deck are some fifty points, a joint and its neighbour cannot be mistaken. */
const WORK = { ipad: 30, iphone: 26 };
/** And the furthest out it draws from, to have the two ends of a stroke on the glass together: two metres are twenty-four points. */
const FAR = 12;

const asked = JSON.parse(execFileSync('npx', ['tsx', 'scripts/strokes.ts', id, '--json', '--tools', tools], { encoding: 'utf8', maxBuffer: 1 << 28 }));
const t = await open({ device, engine: 'chromium', url, store: storage() });
await t.go('#/jouer/' + id);
const say = (...words) => quiet || console.log(...words);

const count = { strokes: 0, controls: 0, views: 0 };
let seconds = 0;
const W = t.device.width;
const H = t.device.height;
const state = () => t.game((g) => ({ scale: g.camera.scale, cx: g.camera.cx, cy: g.camera.cy, insets: g.insets, pieces: g.editor.members.length, floats: g.editor.floats.length, materials: g.level.materials, floatsAllowed: !!g.level.floats }));
/** The part of the glass where a finger draws at ease: clear of the bars, and of the edges where the view starts to follow. */
const ease = (insets) => ({ left: Math.max(56, insets.left + 24), right: W - Math.max(56, insets.right + 24), top: insets.top + 14, bottom: H - insets.bottom - 14 });
const inside = (box, [x, y], margin = 0) => x >= box.left + margin && x <= box.right - margin && y >= box.top + margin && y <= box.bottom - margin;

/** Two fingers bring the view to a zoom: so many points to the metre, or near enough. */
async function zoom(wanted) {
  for (let i = 0; i < 4; i++) {
    const { scale } = await state();
    if (Math.abs(scale / wanted - 1) < 0.12) break;
    await t.pinch(wanted / scale);
    count.views++;
    seconds += PACE.view + 0.4;
  }
}

/** Two fingers bring a point of the site to a place on the glass, in as many movements as it takes. */
async function bring([wx, wy], [sx, sy]) {
  for (let i = 0; i < 6; i++) {
    const [x, y] = await t.at(wx, wy);
    if (Math.hypot(sx - x, sy - y) < 30) return;
    const moved = await t.pan(sx - x, sy - y);
    count.views++;
    seconds += PACE.view + moved / PACE.slide;
    const [nx, ny] = await t.at(wx, wy);
    // The view stops at the edge of the site: what cannot come closer is where it is.
    if (Math.hypot(nx - x, ny - y) < 4) return;
  }
}

/** The controls as a gesture needs them; each touch of one is counted. */
async function prepare(finger, palette) {
  let touches = 0;
  if (finger.pick === 'move' || finger.pick === 'erase') touches += await tool(t, finger.pick);
  else touches += await pick(t, palette.indexOf(finger.pick) + 1);
  if (await t.page.locator('.tools .tool[aria-label^="Miroir"]').count()) touches += await mirror(t, finger.mirror);
  if (finger.series !== 'any' && (await t.page.locator('.tool-series').count())) touches += await series(t, finger.series === 'on');
  count.controls += touches;
  seconds += touches * PACE.control;
}

/**
 * One stroke of one finger: down on its first point, through the others, up. Where the next point
 * is off the part of the glass a finger draws on, the finger goes towards it as far as the edge
 * and rests there, keeping to the line, until the view has brought the point in.
 */
async function stroke(finger, label, n) {
  const points = [finger.from, ...finger.path];
  let s = await state();
  let box = ease(s.insets);
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  // The zoom for this stroke: the working one where the stroke fits in it; further out, as far as `FAR`,
  // to have both its ends on the glass (a stay from a ring high in the cliff, on a phone); and for what is
  // longer than that, a zoom at which its height fits at least, and the view follows along.
  const room = [box.right - box.left - 40, box.bottom - box.top - 40];
  const wide = [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
  const whole = Math.min(room[0] / Math.max(wide[0], 1e-6), room[1] / Math.max(wide[1], 1e-6));
  // A player does not touch the zoom for a stroke that fits as the view stands, unless it is a short one that asks to be seen close.
  const short = Math.hypot(wide[0], wide[1]) < 5;
  const stays = whole >= s.scale && s.scale >= FAR && !(short && s.scale < 0.8 * WORK[device]);
  // And going out, goes a little further than this stroke needs: the next one is seldom shorter.
  const wanted = stays ? s.scale : Math.min(WORK[device], whole >= FAR ? Math.max(FAR, 0.88 * whole) : Math.max(FAR, room[1] / Math.max(wide[1], 1e-6)));
  await zoom(wanted);
  s = await state();
  box = ease(s.insets);
  // The stroke is begun where its first point sits at ease, with as much of what follows in view as the glass allows.
  const span = [wide[0] * s.scale, wide[1] * s.scale];
  const fits = span[0] <= box.right - box.left - 30 && span[1] <= box.bottom - box.top - 30;
  const screen = await Promise.all(points.map((p) => t.at(...p)));
  if (!screen.every((p) => inside(box, p, 10))) {
    if (fits) {
      // All of it fits: its middle goes to the middle of the free part of the glass.
      const mid = [(Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2];
      await bring(mid, [(box.left + box.right) / 2, (box.top + box.bottom) / 2]);
    } else {
      // It does not: the first point goes to the side it leaves from, the rest will come as the view follows.
      const last = points[points.length - 1];
      const dir = Math.sign(last[0] - points[0][0]) || 1;
      const up = Math.sign(last[1] - points[0][1]);
      const sx = dir > 0 ? box.left + 0.18 * (box.right - box.left) : box.right - 0.18 * (box.right - box.left);
      const sy = span[1] <= box.bottom - box.top - 40 ? (box.top + box.bottom) / 2 + (up * span[1]) / 2 : up > 0 ? box.bottom - 50 : up < 0 ? box.top + 50 : (box.top + box.bottom) / 2;
      await bring(points[0], [sx, sy]);
    }
  }
  s = await state();
  box = ease(s.insets);
  let [fx, fy] = await t.at(...points[0]);
  if (!inside(box, [fx, fy])) {
    // The view would not go that way: the first point to the middle of the glass, then.
    await bring(points[0], [(box.left + box.right) / 2, (box.top + box.bottom) / 2]);
    [fx, fy] = await t.at(...points[0]);
    s = await state();
  }
  const before = { cx: s.cx, cy: s.cy };
  let drawn = 0;
  await t.down(fx, fy);
  for (let k = 1; k < points.length; k++) {
    const [ax, ay] = points[k - 1];
    const [bx, by] = points[k];
    for (let guard = 0; guard < 400; guard++) {
      const [tx, ty] = await t.at(bx, by);
      if (inside(box, [tx, ty])) {
        drawn += Math.hypot(tx - fx, ty - fy);
        await t.move(tx, ty);
        [fx, fy] = [tx, ty];
        // The view may still be moving under a finger that was resting at the edge: the finger follows the point.
        const [ux, uy] = await t.at(bx, by);
        if (Math.hypot(ux - tx, uy - ty) < 2) break;
        continue;
      }
      // Towards the point, as far as the edge of the glass; there, on the line from the last point to this one.
      const ex = tx > box.right ? W - 20 : tx < box.left ? 20 : Math.min(box.right, Math.max(box.left, tx));
      const wx = await t.game((g, x) => g.camera.wx(x - g.canvas.getBoundingClientRect().left), ex);
      const along = bx === ax ? 1 : Math.min(1, Math.max(0, (wx - ax) / (bx - ax)));
      const [, ly] = await t.at(wx, ay + (by - ay) * along);
      const ey = tx > box.right || tx < box.left ? Math.min(H - 6, Math.max(6, ly)) : ty > box.bottom ? H - s.insets.bottom + 30 : s.insets.top - 30;
      if (Math.hypot(ex - fx, ey - fy) > 3) {
        drawn += Math.hypot(ex - fx, ey - fy);
        await t.move(ex, ey);
        [fx, fy] = [ex, ey];
      }
      await t.page.waitForTimeout(50);
    }
  }
  if (shots) await t.shot(`${shots}/${id}-${tools}-${device}-${String(n).padStart(3, '0')}.png`);
  await t.up();
  const after = await state();
  // What the view travelled while the finger rested at the edge, at the speed the game gives it there.
  const followed = Math.hypot(after.cx - before.cx, after.cy - before.cy) * after.scale;
  const speed = Math.min(1000, Math.max(420, 0.7 * W));
  count.strokes++;
  seconds += PACE.aim + drawn / PACE.draw + followed / speed + PACE.lift;
  return { drawn, followed, label };
}

let wrong = 0;
try {
  await zoom(WORK[device]);
  const first = await state();
  const palette = [...first.materials, ...(first.floatsAllowed ? ['float'] : [])];
  say(`${id} with ${tools === 'hand' ? 'no tool' : tools === 'mirror' ? 'the mirror' : 'Série and the mirror'}, ${device} ${W}×${H} at ${first.scale.toFixed(1)} points to the metre: ${asked.steps.length} gestures`);
  for (let n = 0; n < asked.steps.length; n++) {
    const step = asked.steps[n];
    await prepare(step.finger, palette);
    const made = await stroke(step.finger, step.label, n + 1);
    const now = await state();
    const ok = now.pieces === step.pieces && now.floats === step.floats;
    if (!ok) wrong++;
    say(`  ${String(n + 1).padStart(3)}. ${step.label}${ok ? '' : `   !! ${now.pieces} pieces, ${step.pieces} expected`}${made.followed > 1 ? `   (the view followed ${Math.round(made.followed)} points)` : ''}`);
  }
  const built = await t.game((g) => {
    const key = (m) => (m.x1 < m.x2 || (m.x1 === m.x2 && m.y1 <= m.y2) ? [m.x1, m.y1, m.x2, m.y2] : [m.x2, m.y2, m.x1, m.y1]).join(',') + ':' + m.mat;
    const want = new Set(g.level.solution.members.map(key));
    const got = new Set(g.editor.members.map(key));
    return { missing: [...want].filter((k) => !got.has(k)).length, extra: [...got].filter((k) => !want.has(k)).length, cost: g.editor.cost, budget: g.level.budget };
  });
  if (shots) {
    await t.game((g) => g.recenter());
    await t.page.waitForTimeout(700);
    await t.shot(`${shots}/${id}-${tools}-${device}-built.png`);
  }
  await t.game((g) => g.startTest());
  for (let i = 0; i < 200; i++) {
    const status = await t.game((g) => {
      if (g.world && g.world.status === 'running') g.fastForward(1);
      return g.world ? g.world.status : 'none';
    });
    if (status !== 'running') break;
  }
  const crossed = await t.game((g) => ({ status: g.world.status, broken: g.world.breaks.length }));
  const exact = built.missing === 0 && built.extra === 0;
  console.log(
    JSON.stringify({
      id,
      tools,
      device,
      gestures: asked.steps.length,
      strokes: count.strokes,
      controls: count.controls,
      views: count.views,
      seconds: Math.round(seconds),
      exact,
      missing: built.missing,
      extra: built.extra,
      offModel: wrong,
      cost: built.cost,
      budget: built.budget,
      test: crossed.status,
      broken: crossed.broken,
      errors: t.errors.length,
    }),
  );
  if (t.errors.length) console.log('  errors of the page:\n    ' + [...new Set(t.errors)].join('\n    '));
  await t.close();
  process.exit(exact && crossed.status === 'success' && !t.errors.length ? 0 : 1);
} catch (e) {
  console.log('stopped: ' + (e.stack ?? e));
  await t.close();
  process.exit(1);
}
