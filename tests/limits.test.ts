import { describe, expect, it } from 'vitest';
import { bounds } from '../src/data/level-kit';
import { ground, points, viewBox, type LevelDef } from '../src/data/level-types';
import { LEVELS } from '../src/data/levels';
import { allowances, constraintLines, leftLabel, refusal, within, type Limits } from '../src/data/limits';
import { EditorModel } from '../src/game/editor';
import type { Design, DesignMember } from '../src/sim/types';
import { loadExpert } from './expert';

const NBSP = '\u00a0';

/** A gap of twenty metres between two banks, with anchors on the banks and low on the walls, and what it rations. */
function site(limits: Limits | undefined, extra: Partial<LevelDef> = {}): LevelDef {
  return {
    id: 'rationed',
    world: 0,
    name: 'Chantier rationné',
    concept: '',
    brief: '',
    terrain: [ground([0, 0], [0, -20], [20, -20], [20, 0])],
    anchors: points([0, 0], [20, 0], [0, -4], [20, -4]),
    vehicles: [],
    bounds,
    view: viewBox(-6, 26, -8, 10),
    axis: 10,
    materials: ['road', 'wood', 'steel', 'cable'],
    budget: 1e6,
    expertBudget: 1e6,
    hints: [],
    solution: { members: [], floats: [] },
    theme: 'canyon',
    weather: 'clear',
    limits,
    ...extra,
  };
}

/** Draws a line as the player would, and says what the editor answered. */
function draw(editor: EditorModel, mat: DesignMember['mat'], x1: number, y1: number, x2: number, y2: number) {
  const plan = editor.plan(mat, x1, y1, x2, y2);
  if (plan.ok) editor.commit([plan]);
  return plan;
}

const steelLeft = (editor: EditorModel) => allowances(editor.level.limits, editor).find((a) => a.pick === 'steel')!;

describe('a site that rations a material by the metre', () => {
  const level = site({ steel: { metres: 12 } });

  it('counts what is laid and shows what is left, to the decimetre below', () => {
    const editor = new EditorModel(level);
    expect(steelLeft(editor)).toMatchObject({ metres: true, max: 12, used: 0, left: 12 });
    expect(leftLabel(steelLeft(editor))).toBe(`12${NBSP}m`);
    expect(draw(editor, 'steel', 0, 0, 4, -3).ok).toBe(true);
    expect(steelLeft(editor).used).toBeCloseTo(5, 9);
    expect(leftLabel(steelLeft(editor))).toBe(`7${NBSP}m`);
    // A diagonal of √5 m: 4.76 m left, shown as 4,7 and never as 4,8.
    expect(draw(editor, 'steel', 4, -3, 5, -1).ok).toBe(true);
    expect(leftLabel(steelLeft(editor))).toBe(`4,7${NBSP}m`);
    // Wood is not rationed: as much as one likes.
    expect(draw(editor, 'wood', 0, 0, 3, 3).ok).toBe(true);
    expect(draw(editor, 'wood', 3, 3, 7, 3).ok).toBe(true);
    expect(allowances(level.limits, editor).length).toBe(1);
  });

  it('refuses the piece that would take the bridge over, and says how much is left and how much was asked', () => {
    const editor = new EditorModel(level);
    draw(editor, 'steel', 0, 0, 4, -3);
    draw(editor, 'steel', 4, -3, 8, -3);
    // 9 m laid, 3 m left: a bar of 4 m is refused, one of 3 m is not.
    const four = draw(editor, 'steel', 8, -3, 12, -3);
    expect(four).toMatchObject({ ok: false, issue: 'limit' });
    expect(four.refusal).toEqual({ short: 'Pas assez d’acier', text: `Il ne reste que 3${NBSP}m d’acier : il en faudrait 4${NBSP}m.` });
    expect(editor.refusal).toEqual(four.refusal);
    expect(editor.members.length).toBe(2);
    expect(draw(editor, 'steel', 8, -3, 11, -3).ok).toBe(true);
    expect(editor.refusal).toBeNull();
    // Nothing left at all: the words change.
    const more = draw(editor, 'steel', 11, -3, 12, -3);
    expect(more.refusal).toEqual({ short: 'Plus d’acier', text: `Les 12${NBSP}m d’acier du chantier sont posés : il n’en reste plus.` });
    // The same line in wood is welcome.
    expect(draw(editor, 'wood', 11, -3, 12, -3).ok).toBe(true);
  });

  it('counts a bar of wood turned into steel, and gives back what is erased or undone', () => {
    const editor = new EditorModel(level);
    draw(editor, 'steel', 0, 0, 4, -3);
    draw(editor, 'steel', 4, -3, 8, -3);
    draw(editor, 'wood', 8, -3, 12, -3);
    // The wooden bar of 4 m cannot become steel: 3 m left.
    expect(draw(editor, 'steel', 8, -3, 12, -3)).toMatchObject({ ok: false, issue: 'limit' });
    // A steel bar turned into wood gives its metres back…
    expect(draw(editor, 'wood', 4, -3, 8, -3).ok).toBe(true);
    expect(steelLeft(editor).left).toBeCloseTo(7, 9);
    // … and so the other can now be steel.
    expect(draw(editor, 'steel', 8, -3, 12, -3).ok).toBe(true);
    expect(steelLeft(editor).left).toBeCloseTo(3, 9);
    editor.undo();
    expect(steelLeft(editor).left).toBeCloseTo(7, 9);
    editor.eraseMember(editor.members.findIndex((m) => m.mat === 'steel'));
    expect(steelLeft(editor).left).toBeCloseTo(12, 9);
  });

  it('judges a line and its mirror image together', () => {
    const editor = new EditorModel(level);
    draw(editor, 'steel', 0, 0, 4, -3);
    // 7 m left: a bar of 4 m fits, but not with its mirror image.
    const plan = editor.plan('steel', 4, -3, 8, -3);
    expect(plan.ok).toBe(true);
    const mirrored = editor.plan('steel', 16, -3, 12, -3, plan.parts);
    expect(mirrored).toMatchObject({ ok: false, issue: 'limit' });
    // Alone, the mirror image would have fitted too: it is the two together that do not.
    expect(editor.plan('steel', 16, -3, 12, -3).ok).toBe(true);
  });

  it('refuses to move a joint when that lengthens steel beyond what is left', () => {
    const editor = new EditorModel(level);
    draw(editor, 'steel', 0, 0, 4, -3);
    draw(editor, 'steel', 4, -3, 8, -3);
    // 3 m left. The free end of the second bar one metre further: 1 m more, fine.
    expect(editor.canMove(8, -3, 9, -3)).toBeNull();
    // A bar dragged beyond the length steel can have is refused for that, as on any site.
    expect(editor.canMove(4, -3, 4, -7)).toBe('length');
    // A move that keeps every bar within its length, but eats more than is left:
    const tight = new EditorModel(site({ steel: { metres: 9.5 } }));
    draw(tight, 'steel', 0, 0, 3, 0);
    draw(tight, 'steel', 3, 0, 6, 0);
    draw(tight, 'steel', 6, 0, 9, 0);
    // 9 m laid, half a metre left. Lifting a joint by two metres lengthens two bars from 3 to 3.61 m: 1.2 m more.
    expect(tight.canMove(3, 0, 3, 2)).toBe('limit');
    expect(tight.refusal?.short).toBe('Pas assez d’acier');
    expect(tight.moveNode(3, 0, 3, 2)).toBe(false);
    // By one metre: 3 → 3.16 m twice, 0.32 m more: it fits.
    expect(tight.canMove(3, 0, 3, 1)).toBeNull();
    expect(tight.moveNode(3, 0, 3, 1)).toBe(true);
  });
});

describe('a site that counts the pieces of a material', () => {
  const level = site({ cable: { pieces: 4 } });
  const cables = (editor: EditorModel) => allowances(level.limits, editor)[0];

  it('counts a long cable for as many pieces as it is made of', () => {
    const editor = new EditorModel(level);
    expect(leftLabel(cables(editor))).toBe(`×${NBSP}4`);
    // Twenty metres of cable from bank to bank, high above the gap: two pieces of ten.
    draw(editor, 'wood', 0, 0, 0, 4);
    draw(editor, 'wood', 20, 0, 20, 4);
    expect(draw(editor, 'cable', 0, 4, 20, 4).ok).toBe(true);
    expect(editor.members.filter((m) => m.mat === 'cable').length).toBe(2);
    expect(cables(editor)).toMatchObject({ metres: false, max: 4, used: 2, left: 2 });
    // Three more would make five.
    const plan = editor.plan('cable', 0, 4, 10, 8);
    expect(plan.ok).toBe(true);
    editor.commit([plan]);
    expect(cables(editor).left).toBe(1);
    const two = draw(editor, 'cable', 10, 8, 20, 4);
    expect(two.ok).toBe(true);
    expect(cables(editor).left).toBe(0);
    const five = draw(editor, 'cable', 0, 0, 10, 4);
    expect(five).toMatchObject({ ok: false, issue: 'limit' });
    expect(five.refusal).toEqual({ short: 'Plus de câble', text: 'Les 4 câbles du chantier sont posés : il n’en reste plus.' });
  });

  it('counts the pieces as a commit will cut them: a cable that passes over a new joint becomes two', () => {
    const editor = new EditorModel(level);
    // One cable of ten metres along the deck line, from the left bank.
    draw(editor, 'cable', 0, 0, 10, 0);
    draw(editor, 'cable', 10, 0, 20, 0);
    draw(editor, 'cable', 0, -4, 10, -6);
    expect(cables(editor).left).toBe(1);
    // A fourth: fine. It ends on the first one, five metres from the bank, and so cuts it in two: five pieces.
    const cut = editor.plan('cable', 0, -4, 5, 0);
    expect(cut).toMatchObject({ ok: false, issue: 'limit' });
    expect(cut.refusal?.text).toBe('Il ne reste qu’un câble : il en faudrait 2.');
    // Even a wooden post that stands on that cable would cut it: four cables become five… no: three become four, which fits.
    const post = draw(editor, 'wood', 5, 0, 5, 2);
    expect(post.ok).toBe(true);
    expect(editor.members.filter((m) => m.mat === 'cable').length).toBe(4);
    // Now the four are laid, a second post on another cable is refused: it would make a fifth.
    expect(editor.plan('wood', 15, 0, 15, 2)).toMatchObject({ ok: false, issue: 'limit' });
  });
});

describe('the words of a refusal', () => {
  it('agree with what is counted: a bar is feminine, one piece is not several', () => {
    const one = new EditorModel(site({ steel: { pieces: 1 } }));
    draw(one, 'steel', 0, 0, 3, 0);
    expect(draw(one, 'steel', 3, 0, 6, 0).refusal).toEqual({ short: 'Plus d’acier', text: 'La seule barre d’acier du chantier est posée : il n’en reste plus.' });
    const three = new EditorModel(site({ wood: { pieces: 3 } }));
    draw(three, 'wood', 0, 0, 3, 0);
    draw(three, 'wood', 3, 0, 6, 0);
    // Six metres of wood are two bars, of four metres and of two.
    expect(three.plan('wood', 6, 0, 12, 0).refusal).toEqual({ short: 'Pas assez de bois', text: 'Il ne reste qu’une barre de bois : il en faudrait 2.' });
    draw(three, 'wood', 6, 0, 9, 0);
    expect(three.plan('wood', 9, 0, 12, 0).refusal?.text).toBe('Les 3 barres de bois du chantier sont posées : il n’en reste plus.');
  });
});

describe('a site that counts its floats', () => {
  const level = site({ float: { pieces: 2 } }, { floats: true, water: { level: -1.5 }, materials: ['road'] });

  it('gives two floats and no more, and says so', () => {
    const editor = new EditorModel(level);
    draw(editor, 'road', 0, 0, 20, 0);
    expect(editor.toggleFloat(4, 0)).toBe(true);
    expect(editor.toggleFloat(10, 0)).toBe(true);
    expect(allowances(level.limits, editor)[0]).toMatchObject({ pick: 'float', metres: false, used: 2, left: 0 });
    expect(editor.toggleFloat(16, 0)).toBe(false);
    expect(editor.refusal).toEqual({ short: 'Plus de flotteur', text: 'Les 2 flotteurs du chantier sont posés : il n’en reste plus.' });
    expect(editor.floats.length).toBe(2);
    // Taking one away is always allowed, and frees it for another joint.
    expect(editor.toggleFloat(4, 0)).toBe(true);
    expect(editor.toggleFloat(16, 0)).toBe(true);
    // A refusal for another reason (an anchor) has no words of the site's.
    expect(editor.toggleFloat(0, 0)).toBe(false);
    expect(editor.refusal).toBeNull();
  });
});

describe('rations and the bridges that come from elsewhere', () => {
  const bars: DesignMember[] = [
    { x1: 0, y1: 0, x2: 4, y2: -3, mat: 'steel' },
    { x1: 4, y1: -3, x2: 8, y2: -3, mat: 'steel' },
    { x1: 0, y1: 0, x2: 2, y2: 0, mat: 'road' },
    { x1: 8, y1: -3, x2: 12, y2: -3, mat: 'steel' },
    { x1: 12, y1: -3, x2: 14, y2: -3, mat: 'steel' },
  ];

  it('keeps of a saved bridge what fits, piece after piece in the order it was laid', () => {
    const level = site({ steel: { metres: 11 } });
    const editor = new EditorModel(level, { members: bars, floats: [] });
    // 5 + 4 fit; the bar of 4 m does not; the last, of 2 m, still does.
    expect(editor.members.map((m) => m.x1)).toEqual([0, 4, 0, 12]);
    expect(steelLeft(editor).left).toBeCloseTo(0, 9);
    // Loading a bridge obeys the same rule; with no rations, everything is kept.
    const other = new EditorModel(level);
    other.load({ members: bars, floats: [] });
    expect(other.members.length).toBe(4);
    expect(new EditorModel(site(undefined), { members: bars, floats: [] }).members.length).toBe(5);
    expect(within(undefined, { members: bars, floats: [] }).members).toBe(bars);
  });

  it('never refuses a change that uses no more than before, even on a bridge already over', () => {
    const limits: Limits = { steel: { metres: 6 } };
    const over = { members: bars, floats: [] };
    // Over by far: taking a bar away, or adding wood, is not refused.
    expect(refusal(limits, over, { members: bars.slice(1), floats: [] })).toBeNull();
    expect(refusal(limits, over, { members: [...bars, { x1: 0, y1: 0, x2: 0, y2: 3, mat: 'wood' }], floats: [] })).toBeNull();
    // Adding steel is.
    expect(refusal(limits, over, { members: [...bars, { x1: 0, y1: 0, x2: 0, y2: 3, mat: 'steel' }], floats: [] })?.short).toBe('Plus d’acier');
  });
});

describe('what the brief says of a site’s constraints', () => {
  it('names each ration, then each zone that must stay clear', () => {
    const level = site({ steel: { metres: 40 }, cable: { pieces: 8 }, float: { pieces: 1 } }, { noBuild: [{ x1: 3, y1: -6, x2: 13, y2: -0.2, label: 'Chenal de navigation' }] });
    expect(constraintLines(level)).toEqual([
      { title: 'Acier', text: `40${NBSP}m au plus` },
      { title: 'Câbles', text: '8 au plus' },
      { title: 'Flotteurs', text: '1 au plus' },
      { title: 'Zone interdite', text: 'Chenal de navigation' },
    ]);
    expect(constraintLines(site(undefined))).toEqual([]);
  });
});

describe('the rations of the levels', () => {
  const expert = loadExpert();

  it('are kept by every reference bridge and every three-star bridge on file', () => {
    for (const level of LEVELS) {
      if (!level.limits) continue;
      const designs: Design[] = [level.solution];
      if (expert[level.id]) designs.push(expert[level.id]);
      for (const design of designs) {
        for (const a of allowances(level.limits, design)) expect(a.used, `${level.id}: ${a.pick}`).toBeLessThanOrEqual(a.max + 1e-6);
        // And the editor takes the whole of it.
        expect(within(level.limits, design).members.length, level.id).toBe(design.members.length);
      }
      // Only what the level offers can be rationed.
      for (const pick of Object.keys(level.limits)) {
        if (pick === 'float') expect(level.floats, level.id).toBe(true);
        else expect(level.materials, level.id).toContain(pick);
      }
    }
  });
});
