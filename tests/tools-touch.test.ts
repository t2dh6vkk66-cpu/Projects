import { describe, expect, it } from 'vitest';
import { ground, levelKey, points, viewBox, type LevelDef } from '../src/data/level-types';
import { LEVELS } from '../src/data/levels';
import { EditorModel } from '../src/game/editor';
import { BuildAids, EraserStroke, edgeDrift } from '../src/game/tools-touch';
import { FAN_FROM_LESSON, FLOATS_FROM_LESSON, SERIES_FROM_WORLD, aidsFor, hasSeries } from '../src/state/aids';
import { recordResult, resetProgress, updateSettings } from '../src/state/progress';
import { LONG_LEVELS, countStrokes } from '../scripts/strokes';

const lake: LevelDef = {
  id: 'lake',
  world: 3,
  name: '',
  concept: '',
  brief: '',
  terrain: [ground([-20, 0], [0, 0], [0, -6], [1, -14], [15, -14], [16, -6], [16, 0], [40, 0])],
  anchors: points([0, 0], [16, 0]),
  vehicles: [{ type: 'van', x: -6, goalX: 30 }],
  bounds: { minX: -80, maxX: 160, minY: -40, maxY: 40 },
  view: viewBox(-8, 24, -10, 10),
  axis: 8,
  water: { level: -1.8 },
  floats: true,
  materials: ['road', 'wood'],
  budget: 50000,
  expertBudget: 50000,
  hints: ['', '', ''],
  solution: { members: [], floats: [] },
  theme: 'river',
  weather: 'clear',
};

describe('a stroke that reaches the edge of the screen', () => {
  const insets = { top: 66, right: 8, bottom: 96, left: 8 };
  const drift = (x: number, y: number, ins = insets, w = 1366, h = 1024) => edgeDrift(x, y, w, h, ins, 1);

  it('leaves the view alone while the finger is well inside the free part of the screen', () => {
    expect(drift(683, 500)).toBeNull();
    expect(drift(60, 500)).toBeNull();
    expect(drift(1300, 500)).toBeNull();
    expect(drift(683, 80)).toBeNull();
    expect(drift(683, 920)).toBeNull();
  });

  it('takes the view along, faster as the finger nears the edge of the glass, never faster than a screen in a second and a half', () => {
    const near = drift(1330, 500)!;
    const nearer = drift(1350, 500)!;
    const edge = drift(1366, 500)!;
    expect(near.dx).toBeGreaterThan(0);
    expect(nearer.dx).toBeGreaterThan(near.dx);
    expect(edge.dx).toBeGreaterThanOrEqual(nearer.dx);
    expect(edge.dx).toBeLessThanOrEqual(1366 / 1.4);
    expect(edge.dy).toBe(0);
    // To the left, the other way.
    expect(drift(10, 500)!.dx).toBeLessThan(0);
    expect(drift(10, 500)!.dx).toBeCloseTo(-drift(1356, 500)!.dx, 6);
  });

  it('moves up or down once the finger is under a bar of the interface', () => {
    expect(drift(683, 60)!.dy).toBeLessThan(0);
    expect(drift(683, 940)!.dy).toBeGreaterThan(0);
    expect(drift(683, 940)!.dx).toBe(0);
  });

  it('starts further in where the device keeps a margin of its own, on a phone held sideways', () => {
    const phone = { top: 60, right: 67, bottom: 93, left: 67 };
    expect(drift(700, 200, phone, 852, 393)).toBeNull();
    expect(drift(790, 200, phone, 852, 393)!.dx).toBeGreaterThan(0);
    expect(drift(60, 200, phone, 852, 393)!.dx).toBeLessThan(0);
    // Slower on a small screen: the same share of its width each second.
    expect(drift(852, 200, phone, 852, 393)!.dx).toBeLessThan(drift(1366, 500)!.dx);
  });
});

describe('the stroke of the eraser', () => {
  it('is a touch if the finger lifts without having moved: the piece under it goes then, not before', () => {
    const e = new EraserStroke();
    e.begin(100, 100, 0);
    expect(e.sweep(103, 101, 400)).toEqual([]);
    expect(e.sweeping).toBe(false);
    expect(e.end()).toEqual({ points: [{ x: 100, y: 100 }], tap: true });
  });

  it('believes in a sweep only after a moment, then goes over the whole way the finger has come', () => {
    const e = new EraserStroke();
    e.begin(100, 100, 0);
    // Already sliding, but it may be the first of two fingers that pinch: nothing yet.
    expect(e.sweep(120, 100, 40)).toEqual([]);
    expect(e.sweep(140, 100, 90)).toEqual([]);
    const first = e.sweep(160, 100, 160);
    expect(e.sweeping).toBe(true);
    // From where it came down to where it is, in steps no longer than nine points.
    expect(first[0]).toEqual({ x: 100, y: 100 });
    expect(first[first.length - 1]).toEqual({ x: 160, y: 100 });
    for (let i = 1; i < first.length; i++) expect(first[i].x - first[i - 1].x).toBeLessThanOrEqual(9);
    // A fast finger gives few points: what lies between two of them is gone over all the same.
    const leap = e.sweep(260, 150, 176);
    expect(leap.length).toBeGreaterThanOrEqual(12);
    expect(leap[leap.length - 1]).toEqual({ x: 260, y: 150 });
    expect(e.end()).toEqual({ points: [], tap: false });
  });

  it('given up when a second finger comes down, erases nothing', () => {
    const e = new EraserStroke();
    e.begin(100, 100, 0);
    e.sweep(130, 110, 50);
    e.cancel();
    expect(e.sweep(200, 120, 300)).toEqual([]);
    expect(e.end()).toEqual({ points: [], tap: false });
  });

  it('too quick to have been believed, is gone over when the finger lifts', () => {
    const e = new EraserStroke();
    e.begin(100, 100, 0);
    expect(e.sweep(150, 100, 30)).toEqual([]);
    expect(e.sweep(220, 100, 60)).toEqual([]);
    const last = e.end();
    expect(last.tap).toBe(false);
    expect(last.points[0]).toEqual({ x: 100, y: 100 });
    expect(last.points[last.points.length - 1]).toEqual({ x: 220, y: 100 });
  });
});

describe('floats under the finger', () => {
  function site(): { aids: BuildAids; editor: EditorModel } {
    const editor = new EditorModel(lake);
    editor.commit([editor.plan('road', 0, 0, 16, 0)]);
    const aids = new BuildAids();
    aids.allow = { truss: true, posts: true, fan: true, floats: true };
    return { aids, editor };
  }

  it('a touch is left to the game as it always was, unless the mirror is on', () => {
    const { aids, editor } = site();
    const g = {};
    expect(aids.dropFloats(g, editor, { x: 4, y: 0 }, undefined)).toBeUndefined();
    // With the mirror: the joint and its image about 8 m, as one step; and both taken away by another touch.
    expect(aids.dropFloats(g, editor, { x: 4, y: 0 }, 8)).toBe(true);
    expect(editor.floats).toEqual([
      { x: 4, y: 0 },
      { x: 12, y: 0 },
    ]);
    expect(aids.dropFloats(g, editor, { x: 12, y: 0 }, 8)).toBe(true);
    expect(editor.floats).toEqual([]);
    editor.undo();
    expect(editor.floats.length).toBe(2);
    // The joint on the axis is its own image, and an anchor carries nothing: plain touches.
    expect(aids.dropFloats(g, editor, { x: 8, y: 0 }, 8)).toBeUndefined();
    expect(aids.dropFloats(g, editor, { x: 0, y: 0 }, 8)).toBeUndefined();
  });

  it('a slide along the deck is a row only with the tool on, and only where the site offers it', () => {
    const { aids, editor } = site();
    const g = {};
    aids.floats(g, editor, { x: 2, y: 0 }, 9, undefined);
    expect(aids.row(g)).toEqual([]);
    aids.series.value = true;
    aids.floats(g, editor, { x: 2, y: 0 }, 9, undefined);
    expect(aids.row(g).map((j) => j.x)).toEqual([2, 4, 6, 8]);
    expect(aids.rowEnd(g)).toEqual({ x: 8, y: 0 });
    aids.allow = { ...aids.allow, floats: false };
    aids.floats(g, editor, { x: 2, y: 0 }, 9, undefined);
    expect(aids.row(g)).toEqual([]);
  });

  it('with the mirror on, the row and its image are laid together, as one step', () => {
    const { aids, editor } = site();
    editor.toggleFloat(2, 0);
    editor.toggleFloat(14, 0);
    aids.series.value = true;
    const g = {};
    // A third float right next to the first: from it, the row goes on one joint at a time.
    editor.toggleFloat(4, 0);
    aids.floats(g, editor, { x: 4, y: 0 }, 6.2, 8);
    expect(aids.row(g).map((j) => j.x).sort((a, b) => a - b)).toEqual([6, 10]);
    expect(aids.dropFloats(g, editor, { x: 4, y: 0 }, 8)).toBe(true);
    expect(editor.floats.map((f) => f.x).sort((a, b) => a - b)).toEqual([2, 4, 6, 10, 14]);
    editor.undo();
    expect(editor.floats.map((f) => f.x).sort((a, b) => a - b)).toEqual([2, 4, 14]);
  });
});

describe('floats on a site that counts them', () => {
  /** The lake, with four floats and no more. */
  const counted: LevelDef = { ...lake, id: 'counted', axis: undefined, limits: { float: { pieces: 4 } } };

  it('a row that asks for more floats than are left gives none, and the site says how many the row asked for', () => {
    const editor = new EditorModel(counted);
    editor.commit([editor.plan('road', 0, 0, 16, 0)]);
    const aids = new BuildAids();
    aids.allow = { truss: true, posts: true, fan: true, floats: true };
    aids.series.value = true;
    editor.toggleFloat(2, 0);
    const g = {};
    // From the float at 2 m to the far bank, with none to show a spacing: a float on every joint, six more.
    aids.floats(g, editor, { x: 2, y: 0 }, 14, undefined);
    expect(aids.row(g).length).toBe(6);
    expect(aids.rowRefused(g)).toMatchObject({ short: 'Pas assez de flotteur', text: 'Il ne reste que 3 flotteurs : il en faudrait 6.' });
    expect(aids.dropFloats(g, editor, { x: 2, y: 0 }, undefined)).toBe(false);
    expect(editor.floats.length).toBe(1);
    expect(editor.refusal?.text).toBe('Il ne reste que 3 flotteurs : il en faudrait 6.');
    // The finger comes back: the three that fit are given, as one step.
    aids.floats(g, editor, { x: 2, y: 0 }, 8.2, undefined);
    expect(aids.row(g).map((j) => j.x)).toEqual([4, 6, 8]);
    expect(aids.rowRefused(g)).toBeNull();
    expect(aids.dropFloats(g, editor, { x: 2, y: 0 }, undefined)).toBe(true);
    expect(editor.floats.length).toBe(4);
    editor.undo();
    expect(editor.floats.length).toBe(1);
  });
});

describe('when the Série tool and its series become available', () => {
  const level = (id: string): LevelDef => LEVELS.find((l) => l.id === id)!;
  // Progress is kept under the name of a level and of its making.
  const cross = (l: LevelDef): void => void recordResult(levelKey(l), { crossed: true, intact: true, thrifty: false }, 1000);
  const valley = LEVELS.filter((l) => l.world < SERIES_FROM_WORLD);

  it('is not offered in the first world, where trusses are laid by hand, even once they are known', () => {
    resetProgress();
    updateSettings({ unlockAll: false });
    for (const l of valley) cross(l);
    for (const l of valley) expect(hasSeries(aidsFor(l)), l.id).toBe(false);
  });

  it('arrives with the second world: trusses, and hangers and posts; the fan from the level that teaches stays; rows of floats from the level that teaches floats', () => {
    resetProgress();
    updateSettings({ unlockAll: false });
    const first = LEVELS.find((l) => l.world >= SERIES_FROM_WORLD)!;
    expect(aidsFor(first)).toEqual({ truss: true, posts: true, fan: false, floats: false });
    // The level that teaches stays hangs a road from twenty-nine of them: the fan is offered there, and from there on,
    // whatever was crossed or stepped over on the way. Before it in the campaign, there is none.
    const at = LEVELS.findIndex((l) => l.lesson === FAN_FROM_LESSON);
    expect(at).toBeGreaterThan(LEVELS.indexOf(first));
    for (const [i, l] of LEVELS.entries()) {
      if (l.world < SERIES_FROM_WORLD || !aidsFor(l).truss) continue;
      expect(aidsFor(l).fan, l.id).toBe(i >= at);
    }
    // Rows of floats, likewise, from the level that teaches floats: every site with floats is that level or comes after it.
    const taught = LEVELS.findIndex((l) => l.lesson === FLOATS_FROM_LESSON);
    const floats = LEVELS.filter((l) => l.floats);
    expect(floats.length).toBeGreaterThan(0);
    for (const l of floats) expect(aidsFor(l).floats, l.id).toBe(LEVELS.indexOf(l) >= taught);
    // A row of floats where there are no floats means nothing.
    expect(aidsFor(first).floats).toBe(false);
  });

  it('in the workshop, is offered once the campaign has handed it over', () => {
    resetProgress();
    updateSettings({ unlockAll: false });
    const workshop: LevelDef = { ...level('poids-lourd'), id: 'atelier', world: 0, sandbox: true };
    expect(hasSeries(aidsFor(workshop))).toBe(false);
    // Half the valley opens the canyon, and the tool with it.
    for (const l of valley.slice(0, Math.ceil(valley.length / 2))) cross(l);
    expect(aidsFor(workshop)).toEqual({ truss: true, posts: true, fan: false, floats: false });
    // The fan, once the level that teaches stays is open to the player: one of the two before it is crossed.
    const at = LEVELS.findIndex((l) => l.lesson === FAN_FROM_LESSON);
    cross(LEVELS[at - 1]);
    expect(aidsFor(workshop).fan).toBe(true);
  });

  it('is all there for whoever has unlocked every level', () => {
    resetProgress();
    updateSettings({ unlockAll: true });
    expect(aidsFor(level('la-descente-au-lac'))).toEqual({ truss: true, posts: true, fan: true, floats: true });
    // Even so, a site with nothing but a deck to lay has nothing to repeat, and the valley stays by hand.
    expect(hasSeries(aidsFor(level('premiers-pas')))).toBe(false);
    updateSettings({ unlockAll: false });
    resetProgress();
  });
});

describe('the long levels, gesture by gesture', () => {
  // Each bridge is built gesture by gesture, every candidate tried on the editor: a few seconds of
  // computing, and minutes on a machine that is busy with other things (up to six were seen, under a load of 35).
  const patient = { timeout: 480_000 };
  for (const id of LONG_LEVELS) {
    const site = LEVELS.find((l) => l.id === id);
    it.skipIf(!site)(`${id}: the reference bridge is built with Série and the mirror in forty gestures at most`, patient, () => {
      const count = countStrokes(site!, { series: true, mirror: true });
      expect(count.exact, `${count.left} pieces off the reference after ${count.gestures.length} gestures`).toBe(true);
      expect(count.gestures.length).toBeLessThanOrEqual(40);
    });
  }

  it('deux-etages: fifty-three strokes by hand with the mirror, and fewer than two thirds of them with Série', patient, () => {
    const site = LEVELS.find((l) => l.id === 'deux-etages')!;
    const hand = countStrokes(site, { series: false, mirror: true });
    const tool = countStrokes(site, { series: true, mirror: true });
    expect([hand.exact, tool.exact]).toEqual([true, true]);
    // Two decks, twenty-four posts, three struts, twenty-four cables: the mirror lays the other half of each.
    expect(hand.gestures.length).toBe(2 + 24 + 3 + 24);
    // The counter takes each gesture as it comes; who shows one cable and lets the row repeat it needs eighteen
    // (see the Série tool's own tests).
    expect(tool.gestures.length).toBeLessThanOrEqual(32);
  });
});
