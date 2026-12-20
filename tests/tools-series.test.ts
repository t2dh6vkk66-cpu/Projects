import { describe, expect, it } from 'vitest';
import { ground, points, viewBox, type LevelDef } from '../src/data/level-types';
import { LEVELS } from '../src/data/levels';
import { deckOnTruss } from '../src/data/trusses';
import { EditorModel, type Plan } from '../src/game/editor';
import { EVERY_SERIES, floatRow, planSeries, seriesMemory, type SeriesAllow, type SeriesPlan } from '../src/game/tools-series';
import { Blueprint, sameSlot, splitLine } from '../src/sim/design';
import { MATERIALS, type MaterialId } from '../src/sim/materials';
import type { DesignMember } from '../src/sim/types';

const base = {
  world: 2,
  name: '',
  concept: '',
  brief: '',
  vehicles: [{ type: 'van' as const, x: -6, goalX: 60 }],
  bounds: { minX: -80, maxX: 160, minY: -40, maxY: 40 },
  budget: 500000,
  expertBudget: 500000,
  hints: ['', '', ''],
  solution: { members: [], floats: [] },
  theme: 'meadow' as const,
  weather: 'clear' as const,
};

/** A gorge of sixteen metres between two banks at the same height, with an anchor low in each wall. */
const flat: LevelDef = {
  ...base,
  id: 'flat',
  terrain: [ground([-20, 0], [0, 0], [0, -6], [1, -14], [15, -14], [16, -6], [16, 0], [40, 0])],
  anchors: points([0, 0], [16, 0], [0, -2], [16, -2], [0, -3], [16, -3]),
  view: viewBox(-8, 24, -10, 10),
  axis: 8,
  materials: ['road', 'wood', 'steel', 'cable'],
};

/** The same gorge, its far bank four metres higher: a deck of eight pieces that climbs one in four. */
const slope: LevelDef = {
  ...base,
  id: 'slope',
  terrain: [ground([-20, 0], [0, 0], [0, -6], [1, -14], [15, -14], [16, -6], [16, 4], [40, 4])],
  anchors: points([0, 0], [16, 4], [0, -3], [16, 1]),
  view: viewBox(-8, 24, -10, 12),
  materials: ['road', 'wood', 'steel', 'cable'],
};

type At = [number, number];

/** A stroke of the tool: the finger goes down on a joint and through the points given; what it would build at the last of them. */
function stroke(editor: EditorModel, mat: MaterialId, from: At, path: At[], allow: SeriesAllow = EVERY_SERIES, axis?: number): { plan: SeriesPlan | null; mirror: Plan | null } {
  const memory = seriesMemory();
  let plan: SeriesPlan | null = null;
  for (const [x, y] of path) plan = planSeries(editor, mat, { x: from[0], y: from[1] }, { x, y }, memory, allow, undefined, axis);
  return { plan, mirror: memory.mirror };
}

/** The same, laid. */
function draw(editor: EditorModel, mat: MaterialId, from: At, path: At[], allow: SeriesAllow = EVERY_SERIES, axis?: number): SeriesPlan {
  const { plan, mirror } = stroke(editor, mat, from, path, allow, axis);
  expect(plan?.ok, `stroke of ${mat} from ${from} to ${path[path.length - 1]}: ${plan ? plan.issue : 'not a series'}`).toBe(true);
  editor.commit(mirror ? [plan!, mirror] : [plan!]);
  return plan!;
}

function deck(level: LevelDef, x1: number, y1: number, x2: number, y2: number): EditorModel {
  const editor = new EditorModel(level);
  editor.commit([editor.plan('road', x1, y1, x2, y2)]);
  return editor;
}

const has = (members: DesignMember[], mat: MaterialId, x1: number, y1: number, x2: number, y2: number): boolean => members.some((m) => m.mat === mat && sameSlot(m, { x1, y1, x2, y2, mat }));

/** The same bridge: the same pieces of the same materials between the same joints, whatever their order. */
function expectSame(built: DesignMember[], wanted: DesignMember[]): void {
  const missing = wanted.filter((w) => !has(built, w.mat, w.x1, w.y1, w.x2, w.y2));
  const extra = built.filter((b) => !has(wanted, b.mat, b.x1, b.y1, b.x2, b.y2));
  expect({ missing, extra }).toEqual({ missing: [], extra: [] });
  expect(built.length).toBe(wanted.length);
}

describe('a truss in one stroke', () => {
  it('lays a V under each piece of a level deck and a chord from point to point, as deep as the finger', () => {
    const editor = deck(flat, 0, 0, 16, 0);
    const plan = draw(editor, 'wood', [0, 0], [[0.8, -1.2], [8, -2.1], [15.2, -1.9]]);
    expect(plan.series).toBe('truss');
    expect(plan.count).toBe(8);
    const wanted = new Blueprint(flat.anchors);
    deckOnTruss(wanted, 0, 0, 16, 0, { web: () => 'wood', chord: 'wood' });
    expectSame(editor.members, wanted.build().members);
    // The budget counts every piece: eight pieces of deck, sixteen bars of √5 m, seven of chord.
    expect(editor.cost).toBe(8 * 400 + 16 * 224 + 7 * 200);
    expect(plan.cost).toBe(16 * 224 + 7 * 200);
  });

  it('goes as far as the finger and no further', () => {
    const editor = deck(flat, 0, 0, 16, 0);
    const plan = draw(editor, 'wood', [0, 0], [[6.4, -2]]);
    // The points at 1, 3 and 5 are behind the finger; the one at 7 is still ahead.
    expect(plan.count).toBe(3);
    expect(editor.members.filter((m) => m.mat === 'wood').length).toBe(6 + 2);
    expect(editor.hasNode(5, -2)).toBe(true);
    expect(editor.hasNode(7, -2)).toBe(false);
    expect([plan.x2, plan.y2]).toEqual([5, -2]);
  });

  it('is as deep as the finger is far from the deck, under it or over it', () => {
    for (const [fy, py] of [
      [-0.9, -1],
      [-1.4, -1],
      [-1.6, -2],
      [-2.4, -2],
      [-2.6, -3],
      [1.2, 1],
      [2.2, 2],
    ]) {
      const editor = deck(flat, 0, 0, 16, 0);
      draw(editor, 'wood', [2, 0], [[9.4, fy]]);
      for (const x of [3, 5, 7, 9]) expect(editor.hasNode(x, py), `finger ${fy} m from the deck: a point at ${x},${py}`).toBe(true);
      expect(editor.members.filter((m) => m.mat === 'wood').length).toBe(8 + 3);
    }
  });

  it('runs from right to left as well', () => {
    const editor = deck(flat, 0, 0, 16, 0);
    const plan = draw(editor, 'steel', [16, 0], [[9.6, -2]]);
    expect(plan.count).toBe(3);
    for (const x of [15, 13, 11]) expect(editor.hasNode(x, -2)).toBe(true);
    expect(has(editor.members, 'steel', 16, 0, 15, -2)).toBe(true);
    expect(has(editor.members, 'steel', 11, -2, 10, 0)).toBe(true);
    expect(has(editor.members, 'steel', 15, -2, 13, -2)).toBe(true);
  });

  it('is never deeper than its bars can reach: wood stops at three metres, steel at four', () => {
    const wood = deck(flat, 0, 0, 16, 0);
    const shallow = draw(wood, 'wood', [0, 0], [[5, -5.2]]);
    expect(shallow.leashed).toBe(true);
    expect(wood.hasNode(1, -3)).toBe(true);
    const steel = deck(flat, 0, 0, 16, 0);
    draw(steel, 'steel', [0, 0], [[5, -5.2]]);
    expect(steel.hasNode(1, -4)).toBe(true);
  });

  it('follows a sloping deck in steps, as the reference bridges do: the chord stays on the grid', () => {
    const editor = deck(slope, 0, 0, 16, 4);
    // The finger ends under the last joint of the deck, two metres under the road.
    const plan = draw(editor, 'wood', [0, 0], [[1, -1.8], [8, 0], [16, 2]]);
    expect(plan.count).toBe(8);
    const wanted = new Blueprint(slope.anchors);
    deckOnTruss(wanted, 0, 0, 16, 4, { web: () => 'wood', chord: 'wood' });
    expectSame(editor.members, wanted.build().members);
    for (const m of editor.members.filter((q) => q.mat === 'wood' && q.y1 < q.x1 / 4 - 1 && q.y2 < q.x2 / 4 - 1)) {
      // Every joint of the chord is a grid point, 1.5 to 2.5 m under the road.
      for (const [x, y] of [
        [m.x1, m.y1],
        [m.x2, m.y2],
      ]) {
        expect(Number.isInteger(x) && Number.isInteger(y)).toBe(true);
        expect(x / 4 - y).toBeGreaterThan(1.5);
        expect(x / 4 - y).toBeLessThanOrEqual(2.5);
      }
    }
  });

  it('keeps its depth when the finger wavers, and changes it when the finger clearly moves', () => {
    const editor = deck(slope, 0, 0, 16, 4);
    const under = (x: number, depth: number): At => [x, x / 4 - depth];
    const points = (plan: SeriesPlan | null): string => [...new Set(plan!.parts.flatMap((p) => [`${p.x1},${p.y1}`, `${p.x2},${p.y2}`]).filter((k) => !k.includes('.')))].sort().join(' ');
    const steady = stroke(editor, 'wood', [0, 0], [under(4, 2), under(8, 2)]).plan;
    // A quarter of a metre up or down on the way: the same chord.
    const wavering = stroke(editor, 'wood', [0, 0], [under(4, 2), under(5, 2.2), under(6, 1.85), under(7, 2.25), under(8, 2)]).plan;
    expect(points(wavering)).toBe(points(steady));
    // Half a metre deeper: the next chord down.
    const deeper = stroke(editor, 'wood', [0, 0], [under(4, 2), under(8, 2.6)]).plan;
    expect(points(deeper)).not.toBe(points(steady));
    // However the finger came there, little by little from the deck or straight: where it settles, the chord is the one its depth gives.
    const creeping: At[] = [];
    for (let depth = 0.6; depth < 2.0001; depth += 0.05) creeping.push(under(8, depth));
    expect(points(stroke(editor, 'wood', [0, 0], creeping).plan)).toBe(points(steady));
    const rising: At[] = [];
    for (let depth = 3.2; depth > 1.9999; depth -= 0.05) rising.push(under(8, depth));
    expect(points(stroke(editor, 'wood', [0, 0], rising).plan)).toBe(points(steady));
  });

  it('starts its chord at a joint beside the deck, and ends it on the joint under the finger', () => {
    const editor = deck(flat, 0, 0, 16, 0);
    // From the anchor two metres under the end of the deck to the one at the far end.
    const plan = draw(editor, 'steel', [0, -2], [[1, -2], [9, -2.2], [16, -2]]);
    expect(plan.series).toBe('truss');
    const wanted = new Blueprint(flat.anchors).road(0, 0, 16, 0);
    for (let x = 0; x < 16; x += 2) wanted.steel([x, 0], [x + 1, -2], [x + 2, 0]);
    wanted.steel([0, -2], [1, -2], [3, -2], [5, -2], [7, -2], [9, -2], [11, -2], [13, -2], [15, -2], [16, -2]);
    expectSame(editor.members, wanted.build().members);
  });

  it('goes on from the last point of a chord already laid', () => {
    const editor = deck(flat, 0, 0, 16, 0);
    draw(editor, 'wood', [0, 0], [[5.4, -2]]);
    const more = draw(editor, 'wood', [5, -2], [[6, -2], [15.3, -2.1]]);
    expect(more.series).toBe('truss');
    const wanted = new Blueprint(flat.anchors);
    deckOnTruss(wanted, 0, 0, 16, 0, { web: () => 'wood', chord: 'wood' });
    expectSame(editor.members, wanted.build().members);
  });

  it('ties itself to a truss that ends where it begins or where it stops', () => {
    const editor = deck(flat, 0, 0, 16, 0);
    draw(editor, 'wood', [0, 0], [[5.4, -2]]);
    draw(editor, 'wood', [16, 0], [[10.6, -2]]);
    expect(editor.members.filter((m) => m.mat === 'wood').length).toBe(2 * (6 + 2));
    // From the joint of the deck where the first one stopped to the one where the second began:
    // two V's, the chord between them, and a piece of chord to the last point of each neighbour.
    const plan = draw(editor, 'wood', [6, 0], [[9.4, -2]]);
    expect(plan.count).toBe(3);
    expect(plan.parts.length).toBe(4 + 1 + 2);
    const wanted = new Blueprint(flat.anchors);
    deckOnTruss(wanted, 0, 0, 16, 0, { web: () => 'wood', chord: 'wood' });
    expectSame(editor.members, wanted.build().members);
    // At another depth there is no neighbour: the joints of the other truss are not where this one's points would be.
    const other = deck(flat, 0, 0, 16, 0);
    draw(other, 'wood', [0, 0], [[5.4, -2]]);
    expect(draw(other, 'wood', [6, 0], [[9.4, -1]]).parts.length).toBe(4 + 1);
  });

  it('with the mirror on, half a truss and its image meet at the axis: the chord is whole', () => {
    const editor = deck(flat, 0, 0, 16, 0);
    // From the left end to the middle of the span, the site being symmetric about 8 m.
    const { plan, mirror } = stroke(editor, 'wood', [0, 0], [[7.4, -2]], EVERY_SERIES, 8);
    // Four V's, the three pieces of chord between their points, and the piece that crosses the axis.
    expect(plan!.parts.length).toBe(8 + 3 + 1);
    expect(has(plan!.parts, 'wood', 7, -2, 9, -2)).toBe(true);
    expect(mirror?.parts.length).toBe(8 + 3);
    editor.commit([plan!, mirror!]);
    const wanted = new Blueprint(flat.anchors);
    deckOnTruss(wanted, 0, 0, 16, 0, { web: () => 'wood', chord: 'wood' });
    expectSame(editor.members, wanted.build().members);
    editor.undo();
    expect(editor.members.length).toBe(8);
    // From the middle outwards, the same.
    const out = stroke(editor, 'wood', [8, 0], [[15.2, -2]], EVERY_SERIES, 8);
    expect(out.plan!.parts.length + out.mirror!.parts.length).toBe(23);
    // Short of the middle, the two halves do not meet: nothing crosses the axis.
    const short = stroke(editor, 'wood', [0, 0], [[5.4, -2]], EVERY_SERIES, 8);
    expect(short.plan!.parts.length).toBe(6 + 2);
    // And where the image cannot be laid (a rock under the far half), the near half ends at its last point.
    const rocky: LevelDef = { ...flat, id: 'half', terrain: [...flat.terrain, points([8.6, -14], [8.8, -1.2], [15.4, -1.2], [15.6, -14])] };
    const alone = deck(rocky, 0, 0, 16, 0);
    const half = stroke(alone, 'wood', [0, 0], [[7.4, -2]], EVERY_SERIES, 8);
    expect(half.mirror).toBeNull();
    expect(half.plan!.parts.length).toBe(8 + 3);
  });

  it('lays a single V where the finger passes a single piece: the way to strengthen a truss V by V', () => {
    const editor = deck(flat, 0, 0, 16, 0);
    draw(editor, 'wood', [0, 0], [[15.2, -2]]);
    const cost = editor.cost;
    const plan = draw(editor, 'steel', [6, 0], [[7.3, -2]]);
    expect(plan.count).toBe(1);
    expect(plan.parts.length).toBe(2);
    expect(has(editor.members, 'steel', 6, 0, 7, -2)).toBe(true);
    expect(has(editor.members, 'steel', 7, -2, 8, 0)).toBe(true);
    // The chord on either side of the point stays as it was, and the two bars cost the difference.
    expect(has(editor.members, 'wood', 5, -2, 7, -2)).toBe(true);
    expect(has(editor.members, 'wood', 7, -2, 9, -2)).toBe(true);
    expect(editor.cost - cost).toBe(2 * (671 - 224));
    expect(plan.cost).toBe(2 * (671 - 224));
    expect(editor.members.length).toBe(8 + 16 + 7);
  });

  it('is taken back whole by one undo, and brought back whole by one redo', () => {
    const editor = deck(flat, 0, 0, 16, 0);
    draw(editor, 'wood', [0, 0], [[15.2, -2]]);
    expect(editor.members.length).toBe(8 + 23);
    expect(editor.undo()).toBe(true);
    expect(editor.members.length).toBe(8);
    expect(editor.cost).toBe(3200);
    expect(editor.redo()).toBe(true);
    expect(editor.members.length).toBe(8 + 23);
    // One more undo takes the deck away: the truss was one step, not twenty-three.
    editor.undo();
    editor.undo();
    expect(editor.members.length).toBe(0);
    expect(editor.canUndo).toBe(false);
  });

  it('stops at the first V it cannot build, and says why it cannot go on', () => {
    // A rock stands under the middle of the deck: the V's that would enter it are not laid.
    const rocky: LevelDef = { ...flat, id: 'rocky', terrain: [...flat.terrain, points([6.2, -14], [6.4, -1.2], [10.6, -1.2], [10.8, -14])] };
    const editor = deck(rocky, 0, 0, 16, 0);
    const plan = draw(editor, 'wood', [0, 0], [[15.2, -2]]);
    expect(plan.leashed).toBe(true);
    expect(plan.count).toBe(3);
    expect(plan.blocked?.length).toBeGreaterThan(0);
    expect(editor.hasNode(5, -2)).toBe(true);
    expect(editor.hasNode(7, -2)).toBe(false);
    // Where even the first V is in the rock, nothing is laid, and the stroke is refused like any other.
    const { plan: refused } = stroke(editor, 'wood', [8, 0], [[11.4, -2]]);
    expect(refused).toMatchObject({ ok: false, issue: 'terrain' });
    expect(refused!.parts.length).toBeGreaterThan(0);
  });

  it('does not enter a zone that must stay clear', () => {
    const zoned: LevelDef = { ...flat, id: 'zoned', noBuild: [{ x1: 6, y1: -8, x2: 10, y2: -0.5, label: 'Chenal' }] };
    const editor = deck(zoned, 0, 0, 16, 0);
    const plan = draw(editor, 'wood', [0, 0], [[15.2, -2]]);
    expect(plan.count).toBe(3);
    expect(plan.leashed).toBe(true);
    const { plan: refused } = stroke(editor, 'wood', [6, 0], [[9.4, -2]]);
    expect(refused).toMatchObject({ ok: false, issue: 'zone' });
  });

  it('leaves alone what is already there, and builds only what is missing', () => {
    const editor = deck(flat, 0, 0, 16, 0);
    draw(editor, 'wood', [0, 0], [[7.4, -2]]);
    const again = stroke(editor, 'wood', [0, 0], [[7.4, -2]]).plan;
    expect(again).toMatchObject({ ok: false, issue: 'exists' });
    const further = draw(editor, 'wood', [0, 0], [[15.2, -2]]);
    // Four V's and the four pieces of chord that reach them: the first four were there.
    expect(further.parts.length).toBe(8 + 4);
    expect(editor.members.length).toBe(8 + 23);
  });

  it('leaves to the ordinary tool a stroke that does not run along the deck', () => {
    const editor = deck(flat, 0, 0, 16, 0);
    // Straight down from a joint of the deck: a post, not a truss.
    expect(stroke(editor, 'wood', [4, 0], [[4.2, -2.6]]).plan).toBeNull();
    // A deck, a cable: nothing to repeat beside a deck.
    expect(stroke(editor, 'road', [0, 0], [[9, -2]]).plan).toBeNull();
    expect(stroke(editor, 'cable', [0, 0], [[9, -2]]).plan).toBeNull();
    // From an anchor in the wall up to the deck: a strut.
    expect(stroke(editor, 'steel', [0, -3], [[1.2, -1.4]]).plan).toBeNull();
    // A joint far under the deck is no start for a chord: its bars could not reach.
    const deep: LevelDef = { ...flat, id: 'deep', anchors: [...flat.anchors, { x: 0, y: -6 }] };
    const far = deck(deep, 0, 0, 16, 0);
    expect(stroke(far, 'steel', [0, -6], [[6, -6]]).plan).toBeNull();
  });
});

describe('a fan in one stroke', () => {
  /** A mast of steel on the middle of a deck of twenty metres, six metres high. */
  function mast(): EditorModel {
    const level: LevelDef = { ...flat, id: 'mast', terrain: [ground([-20, 0], [0, 0], [0, -6], [1, -14], [19, -14], [20, -6], [20, 0], [40, 0])], anchors: points([0, 0], [20, 0], [-1, 5], [21, 5]), axis: 10 };
    const editor = deck(level, 0, 0, 20, 0);
    editor.commit([editor.plan('steel', 10, 0, 10, 6)]);
    return editor;
  }

  it('sends a piece from the joint where it starts to every joint of the stretch the finger sweeps', () => {
    const editor = mast();
    const plan = draw(editor, 'cable', [10, 6], [[8, 3], [6.1, 0.2], [4, -0.3], [0.3, 0.1]]);
    expect(plan.series).toBe('fan');
    expect(plan.count).toBe(4);
    for (const x of [0, 2, 4, 6]) expect(has(editor.members, 'cable', 10, 6, x, 0)).toBe(true);
    // The joint at 8 m was not swept: the stroke came onto the deck at 6 m.
    expect(has(editor.members, 'cable', 10, 6, 8, 0)).toBe(false);
    expect(plan.cost).toBe(editor.cost - 10 * 400 - 6 * 300);
  });

  it('gives back the joints the finger comes back over', () => {
    const editor = mast();
    const plan = draw(editor, 'cable', [10, 6], [[6, 0], [0, 0], [3.8, 0.2]]);
    expect(plan.count).toBe(2);
    expect(has(editor.members, 'cable', 10, 6, 2, 0)).toBe(false);
  });

  it('with the mirror on, lays both sides of the mast', () => {
    const editor = mast();
    const { plan, mirror } = stroke(editor, 'cable', [10, 6], [[6, 0], [0, 0]], EVERY_SERIES, 10);
    expect(plan!.count).toBe(4);
    expect(mirror?.parts.length).toBe(4);
    editor.commit([plan!, mirror!]);
    for (const x of [0, 2, 4, 6, 14, 16, 18, 20]) expect(has(editor.members, 'cable', 10, 6, x, 0)).toBe(true);
    // One stroke, one step.
    editor.undo();
    expect(editor.members.filter((m) => m.mat === 'cable').length).toBe(0);
  });

  it('stops at the first joint out of reach', () => {
    // An anchor in the wall two metres above the road and two back from its edge, and bars of steel, five metres long at most.
    const level: LevelDef = { ...flat, id: 'strut', anchors: points([0, 0], [16, 0], [-2, 2]) };
    const editor = deck(level, 0, 0, 16, 0);
    // The series reaches the joints a stroke of the finger would reach, as a stroke would reach them, and stops at the first it would not.
    const reach = [2, 4, 6, 8, 10].map((x) => editor.plan('steel', -2, 2, x, 0));
    expect(reach.map((p) => p.ok)).toEqual([true, true, true, false, false]);
    // The joints at 4 and 6 m are reached in two pieces, through the grid point the line crosses.
    expect(reach.map((p) => (p.ok ? p.parts.length : 0))).toEqual([1, 2, 2, 0, 0]);
    const plan = draw(editor, 'steel', [-2, 2], [[2, 0], [10, 0]]);
    expect(plan.count).toBe(3);
    expect(plan.parts.length).toBe(5);
    expect(plan.leashed).toBe(true);
    expect(plan.blocked).toEqual([{ x1: -2, y1: 2, x2: 8, y2: 0, mat: 'steel' }]);
    expect([plan.x2, plan.y2]).toEqual([6, 0]);
    expect(has(editor.members, 'steel', -2, 2, 1, 1) && has(editor.members, 'steel', 1, 1, 4, 0)).toBe(true);
    // A stroke that comes onto the deck at a joint out of reach lays nothing: it is refused, as it would be without the tool.
    const { plan: short } = stroke(editor, 'steel', [-2, 2], [[8, 0], [12, 0]]);
    expect(short).toMatchObject({ ok: false, issue: 'length' });
    expect(short!.parts).toEqual([{ x1: -2, y1: 2, x2: 8, y2: 0, mat: 'steel' }]);
  });

  it('ties nothing between two anchors, and skips what is already there', () => {
    const editor = mast();
    const plan = draw(editor, 'cable', [-1, 5], [[0, 0], [6, 0]]);
    // The end of the deck is an anchor: a cable from an anchor to an anchor holds nothing.
    expect(plan.count).toBe(3);
    expect(has(editor.members, 'cable', -1, 5, 0, 0)).toBe(false);
    const more = draw(editor, 'cable', [-1, 5], [[2, 0], [10, 0]]);
    expect(more.count).toBe(2);
    expect(more.parts.map((p) => p.x2)).toEqual([8, 10]);
  });

  it('lays stays longer than one cable as a stroke of the finger would: cut in equal lengths, their joints off the grid', () => {
    // A ring far back from a deck that climbs: its stays are some thirty metres long, and end on joints that are off the grid.
    const level: LevelDef = { ...slope, id: 'far', anchors: points([0, 0], [16, 4], [-27, 9]), view: viewBox(-30, 24, -10, 12) };
    const editor = deck(level, 0, 0, 16, 4);
    const byHand = editor.plan('cable', -27, 9, 2, 0.5);
    expect([byHand.ok, byHand.parts.length]).toEqual([true, 3]);
    // Cut in three, its joints are on the line to the millimetre only: it is no less a straight stay.
    expect(Number.isInteger(byHand.parts[0].x2 * 2)).toBe(false);
    const plan = draw(editor, 'cable', [-27, 9], [[2, 0.5], [6, 1.5]]);
    expect(plan.series).toBe('fan');
    expect(plan.count).toBe(3);
    expect(plan.parts.length).toBe(9);
  });

  it('goes on at the spacing the player has shown: after a stay by hand, the fan that lands two joints further on lays every other joint', () => {
    const editor = mast();
    // From the top of the mast, one stay by hand to the joint at 12 m.
    editor.commit([editor.plan('cable', 10, 6, 12, 0)]);
    // The fan lands at 16 m, two joints further on, and slides to the end of the deck: the joints at 16 and 20 m.
    const wide = stroke(editor, 'cable', [10, 6], [[16, 0], [20, 0]]).plan;
    expect(wide?.series).toBe('fan');
    expect(wide!.parts.map((p) => p.x2)).toEqual([16, 20]);
    // Landing on the very next joint, it lays every joint, as a fan does with nothing to go by.
    const close = stroke(editor, 'cable', [10, 6], [[14, 0], [20, 0]]).plan;
    expect(close!.parts.map((p) => p.x2)).toEqual([14, 16, 18, 20]);
    const bare = mast();
    expect(stroke(bare, 'cable', [10, 6], [[16, 0], [20, 0]]).plan!.parts.map((p) => p.x2)).toEqual([16, 18, 20]);
  });

  it('takes its spacing from a stay behind it, not from one the finger is on its way to, nor from a mast', () => {
    const editor = mast();
    editor.commit([editor.plan('cable', 10, 6, 18, 0)]);
    // Landing at 14 m and sliding towards the stay at 18 m: behind are the joint at 12 m, which has no stay, and the foot of
    // the mast, which the mast holds, in steel: nothing to go by, every joint.
    const plan = stroke(editor, 'cable', [10, 6], [[14, 0], [20, 0]]).plan;
    expect(plan!.parts.map((p) => p.x2)).toEqual([14, 16, 20]);
    // Sliding the other way from 14 m, the stay at 18 m is behind, two joints back: every other joint. The foot of the mast,
    // under its top, is passed over: the mast stands there.
    const back = stroke(editor, 'cable', [10, 6], [[14, 0], [2, 0]]).plan;
    expect(back!.parts.map((p) => p.x2)).toEqual([14, 6, 2]);
  });

  it('counts a stay in two pieces as a stay', () => {
    const editor = mast();
    // From the ring on the right bank to the joint at 2 m: 19.6 m, two cables end to end.
    const long = editor.plan('cable', 21, 5, 2, 0);
    expect([long.ok, long.parts.length]).toEqual([true, 2]);
    editor.commit([long]);
    // The fan from that ring lands at 6 m, two joints on from it, and slides towards the ring: every other joint.
    const plan = stroke(editor, 'cable', [21, 5], [[6, 0], [14, 0]]).plan;
    expect(plan?.series).toBe('fan');
    expect(plan!.count).toBe(3);
    // Where the stays come down on the deck.
    const feet = plan!.parts.flatMap((p) => [[p.x1, p.y1], [p.x2, p.y2]]).filter(([, y]) => y === 0).map(([x]) => x);
    expect(feet.sort((a, b) => a - b)).toEqual([6, 10, 14]);
  });

  it('is not offered before its lesson: the stroke is an ordinary one', () => {
    const editor = mast();
    expect(stroke(editor, 'cable', [10, 6], [[6, 0], [0, 0]], { truss: true, posts: true, fan: false }).plan).toBeNull();
  });
});

describe('posts and hangers in one stroke', () => {
  /** Two decks of sixteen metres, one five metres above the other. */
  function twoDecks(): EditorModel {
    const level: LevelDef = { ...flat, id: 'two', anchors: points([0, 0], [16, 0], [0, 5], [16, 5], [0, -2], [16, -2]) };
    const editor = deck(level, 0, 0, 16, 0);
    editor.commit([editor.plan('road', 0, 5, 16, 5)]);
    return editor;
  }

  it('stands a post on every joint of the stretch, up to the joint of the deck above', () => {
    const editor = twoDecks();
    const plan = draw(editor, 'steel', [0, 0], [[3, 0.2], [9, -0.3], [16, 0.1]]);
    expect(plan.series).toBe('posts');
    // Seven posts: the ends of both decks are anchors, which hold each other already.
    expect(plan.count).toBe(7);
    for (let x = 2; x < 16; x += 2) expect(has(editor.members, 'steel', x, 0, x, 5)).toBe(true);
    expect(editor.members.filter((m) => m.mat === 'steel').length).toBe(7);
    editor.undo();
    expect(editor.members.filter((m) => m.mat === 'steel').length).toBe(0);
  });

  it('is drawn as well by going up to the other deck and along it', () => {
    const editor = twoDecks();
    const plan = draw(editor, 'steel', [4, 0], [[4, 2.5], [4.1, 4.9], [10, 5.2]]);
    expect(plan.series).toBe('posts');
    expect(plan.parts.map((p) => p.x1)).toEqual([4, 6, 8, 10]);
  });

  it('lays each post as a stroke of the finger would: wood is four metres long, the decks five apart, and a post of wood is two pieces', () => {
    const editor = twoDecks();
    const plan = draw(editor, 'wood', [2, 0], [[8, 0.1]]);
    expect(plan.series).toBe('posts');
    expect(plan.count).toBe(4);
    // What a stroke of wood from one deck to the other lays: four metres, then one.
    expect(editor.plan('wood', 14, 0, 14, 5).parts.map((p) => [p.y1, p.y2])).toEqual([
      [0, 4],
      [4, 5],
    ]);
    for (const x of [2, 4, 6, 8]) expect(has(editor.members, 'wood', x, 0, x, 4) && has(editor.members, 'wood', x, 4, x, 5)).toBe(true);
    expect(editor.members.filter((m) => m.mat === 'wood').length).toBe(8);
    // One stroke, one step.
    editor.undo();
    expect(editor.members.filter((m) => m.mat === 'wood').length).toBe(0);
  });

  /** A material that the game cuts into pieces wherever it is drawn, if it has one that is not a deck: a course of stone, a cable of any length. */
  const anywhere = (Object.keys(MATERIALS) as MaterialId[]).find((m) => !MATERIALS[m].deck && splitLine(m, 0, 0.5, 0, 0.5 + 2.5 * MATERIALS[m].maxLength) !== null);

  it.skipIf(!anywhere)('goes as far as the material does: one that is cut wherever it is drawn is laid in as many pieces as it takes', () => {
    // Two decks, the upper one two and a half lengths of the material over the lower, and off the grid.
    const high = Math.ceil(2.5 * MATERIALS[anywhere!].maxLength) + 0.5;
    const level: LevelDef = { ...flat, id: 'tall', anchors: points([0, 0], [16, 0], [0, high], [16, high]), view: viewBox(-8, 24, -10, high + 6), materials: [...new Set<MaterialId>(['road', anywhere!])] };
    const editor = deck(level, 0, 0, 16, 0);
    editor.commit([editor.plan('road', 0, high, 16, high)]);
    const byHand = editor.plan(anywhere!, 2, 0, 2, high);
    expect(byHand.parts.length).toBeGreaterThan(1);
    const { plan } = stroke(editor, anywhere!, [2, 0], [[8, 0.1]]);
    expect(plan?.series).toBe('posts');
    expect(plan!.ok).toBe(byHand.ok);
    if (byHand.ok) expect(plan!.parts.length).toBe(4 * byHand.parts.length);
  });

  it('leaves alone a joint the material cannot be laid to: a bar of wood does not go 4.67 m up to a joint that is off the grid', () => {
    const { editor, sag } = hung();
    const plan = draw(editor, 'wood', [2, 0], [[22, 0.1]]);
    // The cable is 4.667 m over the joints at 4 and 20 m, 2.667 m and 2 m over those between.
    expect(plan.parts.map((p) => p.x1)).toEqual([8, 12, 16]);
    expect(editor.plan('wood', 4, 0, 4, sag(4)).issue).toBe('length');
  });

  /** A deck of twenty-four metres under a cable that hangs from two towers: its joints stand over every other joint of the deck, off the grid. */
  function hung(): { editor: EditorModel; sag: (x: number) => number } {
    const level: LevelDef = { ...flat, id: 'hung', terrain: [ground([-20, 0], [0, 0], [0, -6], [1, -14], [23, -14], [24, -6], [24, 0], [44, 0])], anchors: points([0, 0], [24, 0], [0, 8], [24, 8]), axis: 12 };
    const editor = deck(level, 0, 0, 24, 0);
    const sag = (x: number): number => Math.round((2 + (6 * (x - 12) ** 2) / 144) * 1000) / 1000;
    for (let x = 0; x < 24; x += 4) editor.commit([editor.plan('cable', x, sag(x), x + 4, sag(x + 4))]);
    return { editor, sag };
  }

  it('hangs the deck from every joint of a cable that stands over one of its own', () => {
    const { editor, sag } = hung();
    const plan = draw(editor, 'cable', [0, 0], [[12, 0.3], [24, 0]]);
    expect(plan.series).toBe('posts');
    expect(plan.count).toBe(5);
    for (const x of [4, 8, 12, 16, 20]) expect(has(editor.members, 'cable', x, 0, x, sag(x))).toBe(true);
    // Nothing at the joints between, which have no joint of the cable over them.
    expect(editor.membersAt(6, 0).every((m) => m.mat === 'road')).toBe(true);
  });

  it('is drawn as well from a joint of the cable, down to the deck and along it', () => {
    const { editor, sag } = hung();
    const plan = draw(editor, 'cable', [4, sag(4)], [[4, 3], [4, 0.1], [12.4, 0]]);
    expect(plan.series).toBe('posts');
    expect(plan.count).toBe(3);
    for (const x of [4, 8, 12]) expect(has(editor.members, 'cable', x, 0, x, sag(x))).toBe(true);
    // A fan from that joint would have tied it to the joints at 6 and 10 m as well.
    expect(editor.members.filter((m) => m.mat === 'cable').length).toBe(6 + 3);
  });

  it('with the mirror on, half the span is enough', () => {
    const { editor } = hung();
    const { plan, mirror } = stroke(editor, 'cable', [0, 0], [[12, 0]], EVERY_SERIES, 12);
    expect(plan!.count).toBe(3);
    // The hanger of the middle is its own image.
    expect(mirror?.parts.length).toBe(2);
  });

  /** A deck of twenty-four metres under an arch whose joints stand over every joint of the deck, off the grid. */
  function arched(): { editor: EditorModel; rib: (x: number) => number } {
    const level: LevelDef = { ...flat, id: 'arch', terrain: [ground([-20, 0], [0, 0], [0, -6], [1, -14], [23, -14], [24, -6], [24, 0], [44, 0])], anchors: points([0, 0], [24, 0]), axis: 12 };
    const editor = deck(level, 0, 0, 24, 0);
    const rib = (x: number): number => Math.round((6 - (6 * (x - 12) ** 2) / 144) * 1000) / 1000;
    for (let x = 0; x < 24; x += 2) editor.commit([editor.plan('steel', x, rib(x), x + 2, rib(x + 2))]);
    return { editor, rib };
  }

  it('where the first joint already hangs by a leaning cable, every joint of the stretch is hung the same way', () => {
    const { editor, rib } = arched();
    // One tie laid by hand: from the joint at 2 m to the joint of the arch four metres further on.
    editor.commit([editor.plan('cable', 2, 0, 6, rib(6))]);
    const plan = draw(editor, 'cable', [2, 0], [[6, 0.2], [12, -0.1]]);
    expect(plan.series).toBe('posts');
    // The joints at 4, 6 … 12 m, each tied to the joint of the arch four metres further on; the first was there.
    expect(plan.count).toBe(5);
    for (const x of [2, 4, 6, 8, 10, 12]) expect(has(editor.members, 'cable', x, 0, x + 4, rib(x + 4))).toBe(true);
    expect(editor.members.filter((m) => m.mat === 'cable').length).toBe(6);
    // One stroke, one step.
    editor.undo();
    expect(editor.members.filter((m) => m.mat === 'cable').length).toBe(1);
    // A joint with nothing where its tie would end gets none: four metres on from the joint at 20 m the arch is down on the deck.
    const far = stroke(editor, 'cable', [2, 0], [[22, 0]]).plan;
    expect(far!.parts.map((p) => p.x1)).toEqual([4, 6, 8, 10, 12, 14, 16, 18]);
  });

  it('a joint that hangs both ways shows both: one stroke lays the net of an arch, and the mirror half of it', () => {
    const { editor, rib } = arched();
    editor.commit([editor.plan('cable', 6, 0, 10, rib(10))]);
    editor.commit([editor.plan('cable', 6, 0, 2, rib(2))]);
    const plan = draw(editor, 'cable', [6, 0], [[18, 0]]);
    // Six more joints, two ties each.
    expect(plan.count).toBe(6);
    expect(plan.parts.length).toBe(12);
    for (const x of [8, 10, 12, 14, 16, 18]) expect(has(editor.members, 'cable', x, 0, x + 4, rib(x + 4)) && has(editor.members, 'cable', x, 0, x - 4, rib(x - 4))).toBe(true);
    // With the mirror, one tie shown and its image: the row lays one lean, its image the other.
    const again = arched();
    again.editor.commit([again.editor.plan('cable', 2, 0, 6, rib(6)), again.editor.plan('cable', 22, 0, 18, rib(18))]);
    const { plan: half, mirror } = stroke(again.editor, 'cable', [2, 0], [[18, 0]], EVERY_SERIES, 12);
    expect(half!.parts.length).toBe(8);
    expect(mirror?.parts.length).toBe(8);
    expect(mirror!.parts.every((p) => Math.abs(p.x2 - p.x1) === 4)).toBe(true);
  });

  it('a joint that hangs from something nothing else can hang from shows nothing to follow', () => {
    // A deck, a mast of steel on its middle, and a stay from the joint at 2 m to its top: no other joint has anything six metres on and six up.
    const bare: LevelDef = { ...flat, id: 'mast', anchors: points([0, 0], [16, 0]) };
    const editor = deck(bare, 0, 0, 16, 0);
    editor.commit([editor.plan('steel', 8, 0, 8, 6)]);
    editor.commit([editor.plan('cable', 2, 0, 8, 6)]);
    // Nothing to repeat, and nothing over the joints but the mast, whose place a cable does not take: an ordinary stroke.
    expect(stroke(editor, 'cable', [2, 0], [[14, 0]]).plan).toBeNull();
    // With a cable from bank to bank through the top of the mast, there are joints to hang from over the joints at 4 and 12 m.
    const strung: LevelDef = { ...flat, id: 'strung', anchors: points([0, 0], [16, 0], [0, 6], [16, 6]) };
    const under = deck(strung, 0, 0, 16, 0);
    under.commit([under.plan('steel', 8, 0, 8, 6)]);
    for (let x = 0; x < 16; x += 4) under.commit([under.plan('cable', x, 6, x + 4, 6)]);
    const row = draw(under, 'cable', [4, 0], [[12, 0]]);
    expect(row.parts.map((p) => [p.x1, p.y1, p.x2, p.y2])).toEqual([
      [4, 0, 4, 6],
      [12, 0, 12, 6],
    ]);
    // The mast stands over the joint at 8 m, and is still of steel.
    expect(under.members.filter((m) => m.mat === 'steel').length).toBe(2);
    // A bar shows nothing either: what leaves a joint of the deck in steel is no tie to be repeated.
    // Posts then, straight up, where the arch is within the five metres a bar of steel reaches.
    const { editor: arch, rib } = arched();
    arch.commit([arch.plan('steel', 14, 0, 18, rib(18))]);
    const bars = stroke(arch, 'steel', [14, 0], [[20, 0]]).plan;
    expect(bars!.parts.map((p) => [p.x1, p.x2])).toEqual([18, 20].map((x) => [x, x]));
  });

  it('from a mast, a stroke that comes down its foot is still a fan', () => {
    const level: LevelDef = { ...flat, id: 'mast', anchors: points([0, 0], [16, 0]) };
    const editor = deck(level, 0, 0, 16, 0);
    editor.commit([editor.plan('steel', 8, 0, 8, 6)]);
    const plan = draw(editor, 'cable', [8, 6], [[8, 3], [8, 0.2], [2, 0]]);
    expect(plan.series).toBe('fan');
    expect(plan.parts.map((p) => p.x2)).toEqual([6, 4, 2]);
  });
});

describe('a row of floats in one stroke', () => {
  const lake: LevelDef = { ...flat, id: 'lake', anchors: points([0, 0], [16, 0]), water: { level: -1.8 }, floats: true, materials: ['road', 'wood'] };

  it('goes on at the spacing the player has shown: that of the joint it starts from and the nearest float', () => {
    const editor = deck(lake, 0, 0, 16, 0);
    // Two floats laid by hand, four metres apart; the stroke starts from the second.
    editor.toggleFloat(2, 0);
    editor.toggleFloat(6, 0);
    expect(floatRow(editor, { x: 6, y: 0 }, 6.4)).toEqual([]);
    expect(floatRow(editor, { x: 6, y: 0 }, 13.7)).toEqual([10, 14].map((x) => ({ x, y: 0 })));
    // From the first of them, over the second: the same row.
    expect(floatRow(editor, { x: 2, y: 0 }, 14.2)).toEqual([10, 14].map((x) => ({ x, y: 0 })));
    // From a joint with no float, two joints from the nearest one: it gets one, and the row goes on two joints at a time.
    expect(floatRow(editor, { x: 10, y: 0 }, 14)).toEqual([10, 14].map((x) => ({ x, y: 0 })));
    // Towards the bank: the anchor at the end carries no float.
    editor.toggleFloat(12, 0);
    editor.toggleFloat(8, 0);
    expect(floatRow(editor, { x: 8, y: 0 }, 0)).toEqual([{ x: 4, y: 0 }]);
  });

  it('with no spacing to go by, gives one to every joint the finger passes: the tool chooses nothing', () => {
    const editor = deck(lake, 0, 0, 16, 0);
    expect(floatRow(editor, { x: 4, y: 0 }, 10.3)).toEqual([4, 6, 8, 10].map((x) => ({ x, y: 0 })));
    expect(floatRow(editor, { x: 12, y: 0 }, -3)).toEqual([12, 10, 8, 6, 4, 2].map((x) => ({ x, y: 0 })));
  });

  it('is one step for undo, whatever its length', () => {
    const editor = deck(lake, 0, 0, 16, 0);
    expect(editor.setFloats([2, 6, 10, 14].map((x) => ({ x, y: 0 })))).toBe(true);
    expect(editor.floats.length).toBe(4);
    expect(editor.cost).toBe(8 * 400 + 4 * 500);
    expect(editor.undo()).toBe(true);
    expect(editor.floats.length).toBe(0);
    expect(editor.members.length).toBe(8);
    expect(editor.redo()).toBe(true);
    expect(editor.floats.length).toBe(4);
    // Taken away as a row too.
    expect(editor.setFloats([2, 6].map((x) => ({ x, y: 0 })), false)).toBe(true);
    expect(editor.floats.map((f) => f.x)).toEqual([10, 14]);
    editor.undo();
    expect(editor.floats.length).toBe(4);
  });

  it('is all or nothing: a joint that cannot carry a float leaves the bridge as it was', () => {
    const editor = deck(lake, 0, 0, 16, 0);
    editor.toggleFloat(2, 0);
    editor.undo();
    expect(editor.canRedo).toBe(true);
    const version = editor.version;
    expect(editor.setFloats([{ x: 4, y: 0 }, { x: 8, y: 0 }, { x: 16, y: 0 }])).toBe(false);
    expect(editor.floats.length).toBe(0);
    expect(editor.canUndo).toBe(true);
    // Nothing was done, so nothing was forgotten: what could be redone still can.
    expect(editor.canRedo).toBe(true);
    expect(editor.version).toBeGreaterThan(version);
    editor.undo();
    expect(editor.members.length).toBe(0);
  });
});

describe('a material the site rations', () => {
  const NBSP = '\u00a0';
  /** A site that gives thirty metres of wood and no more. */
  const thirty: LevelDef = { ...flat, id: 'thirty', limits: { wood: { metres: 30 } } };
  /** A site with two rings high on its banks, and so many cables to hang its deck from them. */
  const rings = (cables: number): LevelDef => ({ ...flat, id: 'rings', anchors: points([0, 0], [16, 0], [-2, 6], [18, 6]), limits: { cable: { pieces: cables } } });

  it('refuses the whole stroke if the whole stroke does not fit, with the site’s words for what the whole stroke asks', () => {
    const editor = deck(thirty, 0, 0, 16, 0);
    // Eight V's and their chord are 49.8 m of wood.
    const { plan } = stroke(editor, 'wood', [0, 0], [[15.2, -2]]);
    expect(plan).toMatchObject({ ok: false, issue: 'limit', count: 0, refusal: { short: 'Pas assez de bois', text: `Il ne reste que 30${NBSP}m de bois : il en faudrait 49,8${NBSP}m.` } });
    // What is shown is the stroke that was asked for, not the part of it that would fit.
    expect(plan!.parts.length).toBe(23);
    // Four V's and three pieces of chord are 23.9 m: that stroke fits, and is laid whole.
    const fits = draw(editor, 'wood', [0, 0], [[7.4, -2]]);
    expect(fits.parts.length).toBe(11);
    // What is left is 6.1 m: not enough for one more V and the piece of chord that ties it to the others.
    expect(stroke(editor, 'wood', [8, 0], [[9.4, -2]]).plan).toMatchObject({ ok: false, issue: 'limit', refusal: { text: `Il ne reste que 6,1${NBSP}m de bois : il en faudrait 6,5${NBSP}m.` } });
    // Steel is not rationed here.
    expect(draw(editor, 'steel', [8, 0], [[15.2, -2]]).count).toBe(4);
  });

  it('with the mirror on, refuses both sides if the two together do not fit: the player asked for both', () => {
    const editor = deck(thirty, 0, 0, 16, 0);
    // Three V's and two pieces of chord are 17.4 m, and as much again for the image: more than the 30 m there are.
    const { plan, mirror } = stroke(editor, 'wood', [0, 0], [[5.4, -2]], EVERY_SERIES, 8);
    expect(plan).toMatchObject({ ok: false, issue: 'limit', refusal: { short: 'Pas assez de bois', text: `Il ne reste que 30${NBSP}m de bois : il en faudrait 34,9${NBSP}m.` } });
    expect(mirror).toBeNull();
    // Both sides are shown, as asked.
    expect(plan!.parts.length).toBe(2 * 8);
    // Without the mirror, the near side fits and is laid.
    expect(draw(editor, 'wood', [0, 0], [[5.4, -2]]).parts.length).toBe(8);
  });

  it('counts pieces as it counts metres: a fan that asks for five cables where three are left lays none, and says five', () => {
    const editor = deck(rings(3), 0, 0, 16, 0);
    // From the ring to the joints at 2, 4 … 10 m: five cables. The end of the deck is an anchor, like the ring.
    const { plan } = stroke(editor, 'cable', [-2, 6], [[2, 0], [10, 0]]);
    expect(plan).toMatchObject({ ok: false, issue: 'limit', count: 0, refusal: { short: 'Pas assez de câble', text: 'Il ne reste que 3 câbles : il en faudrait 5.' } });
    expect(plan!.parts.length).toBe(5);
    expect(editor.members.filter((m) => m.mat === 'cable').length).toBe(0);
    // The finger comes back along the deck: the three that fit are laid, as one step.
    const fits = draw(editor, 'cable', [-2, 6], [[2, 0], [10, 0], [6, 0]]);
    expect(fits.count).toBe(3);
    expect(editor.members.filter((m) => m.mat === 'cable').length).toBe(3);
    // And then there are none left.
    expect(stroke(editor, 'cable', [18, 6], [[14, 0], [12, 0]]).plan).toMatchObject({ ok: false, issue: 'limit', refusal: { short: 'Plus de câble', text: 'Les 3 câbles du chantier sont posés : il n’en reste plus.' } });
    editor.undo();
    expect(editor.members.filter((m) => m.mat === 'cable').length).toBe(0);
  });

  it('counts the pieces as the site does: a stay too long for one cable is two, cut where the game cuts it', () => {
    const editor = deck(rings(8), 0, 0, 16, 0);
    // To the joints at 2, 4 … 14 m: seven stays, the two longest of them in two pieces each.
    const { plan } = stroke(editor, 'cable', [-2, 6], [[2, 0], [14, 0]]);
    expect(plan).toMatchObject({ ok: false, issue: 'limit', refusal: { text: 'Il ne reste que 8 câbles : il en faudrait 9.' } });
    expect(plan!.parts.length).toBe(9);
  });

  it('a fan and its image are counted together: ten cables where eight are left lay none on either side', () => {
    const editor = deck(rings(8), 0, 0, 16, 0);
    const both = stroke(editor, 'cable', [-2, 6], [[2, 0], [10, 0]], EVERY_SERIES, 8);
    expect(both.plan).toMatchObject({ ok: false, issue: 'limit', refusal: { text: 'Il ne reste que 8 câbles : il en faudrait 10.' } });
    expect(both.mirror).toBeNull();
    expect(both.plan!.parts.length).toBe(10);
    // Four and four fit.
    const fits = stroke(editor, 'cable', [-2, 6], [[2, 0], [8, 0]], EVERY_SERIES, 8);
    expect([fits.plan?.ok, fits.plan?.parts.length, fits.mirror?.parts.length]).toEqual([true, 4, 4]);
  });
});

describe('a material whose strokes have a shape of their own', () => {
  /** A site that has the cable that hangs: pulled from a joint to a lower one, it comes down as a curve. */
  const hangs = (Object.keys(MATERIALS) as MaterialId[]).find((m) => MATERIALS[m].hangs);
  const withIt = (level: LevelDef): LevelDef => ({ ...level, materials: [...level.materials, hangs!] });

  it.skipIf(!hangs)('is left to the ordinary tool where a series would bend it: a series is made of straight pieces', () => {
    const level: LevelDef = withIt({ ...flat, id: 'hanging', anchors: points([0, 0], [16, 0], [-2, 6], [18, 6]) });
    const editor = deck(level, 0, 0, 16, 0);
    // By hand, a stroke of it from the high ring to the deck hangs: its joints are not on the straight line.
    expect(editor.plan(hangs!, -2, 6, 10, 0).parts.length).toBeGreaterThan(1);
    // A fan of it from that ring: each piece would hang. Not a series.
    expect(stroke(editor, hangs!, [-2, 6], [[4, 0], [10, 0]]).plan).toBeNull();
    // Steel from the same anchor is a fan like any other: nothing is said of steel.
    expect(stroke(editor, 'steel', [-2, 6], [[2, 0], [2.1, 0]]).plan?.series).toBe('fan');
  });

  /** And the girder that vaults: pushed from a joint up to a higher one, it rises as an arch. */
  const vaults = (Object.keys(MATERIALS) as MaterialId[]).find((m) => MATERIALS[m].vaults);

  it.skipIf(!vaults)('keeps its own gesture with the tool on: a girder pushed from the foot of the deck up over it vaults, as it always does', () => {
    const level: LevelDef = { ...flat, id: 'vault', materials: [...flat.materials, vaults!] };
    const editor = deck(level, 0, 0, 16, 0);
    // By hand, the stroke is half an arch: its joints are not on the straight line.
    const byHand = editor.plan(vaults!, 0, 0, 8, 4);
    expect(byHand.ok && byHand.parts.length > 1).toBe(true);
    // The finger leaves a joint of the deck and goes beside it, as for a truss: the arch is the material's own, and the tool stands aside.
    expect(stroke(editor, vaults!, [0, 0], [[1, 1.2], [4, 3], [8, 4]]).plan).toBeNull();
    // A bar that stays straight is a truss over the deck, as ever.
    expect(stroke(editor, 'steel', [0, 0], [[1, 1.2], [4, 3], [8, 4]]).plan?.series).toBe('truss');
  });

  it.skipIf(!hangs)('is laid by the tool where it stays straight: upright, it hangs no differently from any cable', () => {
    const level: LevelDef = withIt({ ...flat, id: 'upright', anchors: points([0, 0], [16, 0], [0, 5], [16, 5]) });
    const editor = deck(level, 0, 0, 16, 0);
    editor.commit([editor.plan('road', 0, 5, 16, 5)]);
    const plan = draw(editor, hangs!, [0, 0], [[16, 0]]);
    expect(plan.series).toBe('posts');
    expect(plan.count).toBe(7);
  });
});

describe('a part of a mechanism', () => {
  /** The materials that say they are put one at a time: a piston, a damper. */
  const solo = (Object.keys(MATERIALS) as MaterialId[]).filter((m) => MATERIALS[m].solo);

  it.skipIf(solo.length === 0)('is never laid in series: beside the deck, along it or from an anchor, the stroke is the ordinary one', () => {
    for (const mat of solo) {
      const level: LevelDef = { ...flat, id: 'machine', anchors: points([0, 0], [16, 0], [0, -3], [16, -3], [-2, 6], [0, 5], [16, 5]), materials: [...flat.materials, mat] };
      const editor = deck(level, 0, 0, 16, 0);
      editor.commit([editor.plan('road', 0, 5, 16, 5)]);
      // Beside the deck, where a bar would be a truss.
      expect(stroke(editor, mat, [0, 0], [[0.8, -1.4], [6, -2]]).plan, mat).toBeNull();
      expect(stroke(editor, 'steel', [0, 0], [[0.8, -1.4], [6, -2]]).plan?.series, 'steel').toBe('truss');
      // Along the deck, where a bar would be a row of posts up to the deck above.
      expect(stroke(editor, mat, [2, 0], [[8, 0.1]]).plan, mat).toBeNull();
      // From an anchor to the deck and along it, where a bar would be a fan.
      expect(stroke(editor, mat, [-2, 6], [[2, 0], [6, 0]]).plan, mat).toBeNull();
    }
  });
});

describe('the reference bridges', () => {
  const level = (id: string): LevelDef => LEVELS.find((l) => l.id === id)!;
  const wood = (m: DesignMember): DesignMember => ({ ...m, mat: m.mat === 'steel' ? 'wood' : m.mat });

  it('the four trusses of the road of the crests: one stroke each, the chord in the steps of the reference', () => {
    const site = level('la-route-des-cretes');
    const editor = new EditorModel(site);
    const spans: [number, number, number, number][] = [
      [0, 0, 16, 4],
      [56, 7, 72, 3],
      [80, 1, 94, 1],
    ];
    for (const [x1, y1, x2, y2] of spans) {
      editor.commit([editor.plan('road', x1, y1, x2, y2)]);
      // Under the last joint of the deck, two metres down.
      draw(editor, 'wood', [x1, y1], [[x2, y2 - 2]]);
    }
    const under = (m: DesignMember): boolean => spans.some(([x1, y1, x2, y2]) => Math.min(m.x1, m.x2) >= x1 && Math.max(m.x1, m.x2) <= x2 && Math.abs((m.x1 + m.x2) / 2 - (x1 + x2) / 2) < (x2 - x1) / 2 && Math.max(m.y1, m.y2) <= Math.max(y1, y2));
    // The struts from the anchors of the site are laid by hand: everything else of those three bridges is there, all of wood.
    const anchors = new Set(site.anchors.map((a) => a.x + ',' + a.y));
    const deckEnds = new Set(spans.flatMap(([x1, y1, x2, y2]) => [x1 + ',' + y1, x2 + ',' + y2]));
    const strut = (m: DesignMember): boolean => [m.x1 + ',' + m.y1, m.x2 + ',' + m.y2].some((k) => anchors.has(k) && !deckEnds.has(k));
    const wanted = site.solution.members.filter((m) => under(m) && !strut(m)).map(wood);
    expectSame(editor.members, wanted);
  });

  it('the second bridge of the descent to the lake, whose truss is shallower', () => {
    const site = level('la-descente-au-lac');
    const editor = new EditorModel(site);
    editor.commit([editor.plan('road', 20, 4, 32, 1)]);
    // The finger ends on the last point of the chord, where the reference has it.
    draw(editor, 'wood', [20, 4], [[31, 0]]);
    const wanted = new Blueprint(site.anchors);
    deckOnTruss(wanted, 20, 4, 32, 1, { web: () => 'wood', chord: 'wood', depth: 1.5 });
    expectSame(editor.members, wanted.build().members);
  });

  it('the elevated line: the posts of its two arches, in four strokes along the track', () => {
    const site = level('la-ligne-aerienne');
    const editor = new EditorModel(site);
    const track = (x: number): number => Math.round(0.04 * x * 1000) / 1000;
    const lay = (mat: MaterialId, x1: number, y1: number, x2: number, y2: number) => {
      const plan = editor.plan(mat, x1, y1, x2, y2);
      expect(plan.ok, `${mat} from ${x1},${y1} to ${x2},${y2}: ${plan.issue}`).toBe(true);
      editor.commit([plan]);
    };
    lay('road', 0, 0, 200, 8);
    // The two arches, each in two girders that vault from the track, in the middle of the water, down to a quay and to the island.
    for (const [crown, foot] of [
      [82, 64],
      [82, 100],
      [118, 100],
      [118, 136],
    ]) lay('girder', crown, track(crown), foot, -6);
    // Along the track over each half of an arch: a post on every joint of the arch that is within reach under it.
    for (const [from, to, count] of [
      [70, 76, 4],
      [86, 94, 5],
      [106, 114, 5],
      [122, 128, 4],
    ]) {
      const plan = draw(editor, 'steel', [from, track(from)], [[to, track(to)]]);
      expect(plan.series).toBe('posts');
      expect(plan.count).toBe(count);
    }
    expectSame(
      editor.members.filter((m) => m.mat === 'steel'),
      site.solution.members.filter((m) => m.mat === 'steel'),
    );
  });

  it('the two storeys: the posts in one stroke, each half-span of cables from the one that is shown, eighteen strokes with the mirror', () => {
    const site = level('deux-etages');
    const axis = site.axis!;
    const editor = new EditorModel(site);
    let strokes = 0;
    /** An ordinary stroke, and its image in the mirror where it has one. */
    const line = (mat: MaterialId, from: At, to: At) => {
      strokes++;
      const plan = editor.plan(mat, from[0], from[1], to[0], to[1]);
      expect(plan.ok, `${mat} from ${from} to ${to}: ${plan.issue}`).toBe(true);
      const image = editor.plan(mat, 2 * axis - from[0], from[1], 2 * axis - plan.x2, plan.y2, plan.parts);
      editor.commit(image.ok ? [plan, image] : [plan]);
    };
    const series = (mat: MaterialId, from: At, path: At[]) => {
      strokes++;
      return draw(editor, mat, from, path, EVERY_SERIES, axis);
    };
    line('road', [0, 0], [96, 0]);
    line('road', [0, 5], [96, 5]);
    // A post under every joint of the track: one stroke along the road as far as the middle, and the mirror lays the rest.
    expect(series('steel', [2, 0], [[10, 0], [30, 0], [48, 0]]).count).toBe(24);
    // The struts that hold the posts on the edges of the piers: the posts are cut where they are held.
    line('steel', [24, 0], [22, 3]);
    line('steel', [24, 0], [26, 3]);
    line('steel', [48, 0], [46, 3]);
    // In each half of a span: the two cables that reach the support, then the second repeated along the road
    // as far as two metres beyond the middle.
    for (const [support, dir, far] of [
      [0, 1, 12],
      [22, -1, 10],
      [26, 1, 38],
      [46, -1, 34],
    ]) {
      line('cable', [support + dir * 2, 0], [support, 5]);
      line('cable', [support + dir * 4, 0], [support, 5]);
      expect(series('cable', [support + dir * 4, 0], [[support + dir * 8, 0], [far, 0]]).count).toBe(4);
    }
    expect(strokes).toBe(18);
    expectSame(editor.members, site.solution.members);
    expect(editor.cost).toBeLessThanOrEqual(site.budget);
  });

});
