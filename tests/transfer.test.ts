import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/data/levels';
import { levelKey } from '../src/data/level-types';
import type { LevelProgress } from '../src/state/progress';
import { CodeError, cleanCarried, cleanDesign, decodeProgress, encodeProgress, mergeCarried, type Carried } from '../src/state/transfer';

const won = (crossed: boolean, intact: boolean, thrifty: boolean, bestCost: number | null, hints = 0, attempts = 1): LevelProgress => ({ stars: { crossed, intact, thrifty }, bestCost, hints, attempts });

/** A player well into the game: stars on every other level, and the reference bridge left on each of those sites. */
function player(): Carried {
  const carried: Carried = { levels: {}, designs: {}, seenLessons: ['appuis', 'triangle'] };
  LEVELS.forEach((level, i) => {
    if (i % 2) return;
    carried.levels[levelKey(level)] = won(true, i % 4 === 0, false, level.budget - i, i % 3, 2 + i);
    carried.designs[levelKey(level)] = level.solution;
  });
  return carried;
}

describe('a progression carried as a code', () => {
  it('comes back as it left: stars, costs, hints, and every bridge piece for piece', async () => {
    const carried = player();
    const code = await encodeProgress(carried);
    expect(code.startsWith('PONTS1.')).toBe(true);
    expect(/^PONTS1\.[A-Za-z0-9_-]+$/.test(code)).toBe(true);
    const back = await decodeProgress(code);
    expect(back.levels).toEqual(carried.levels);
    expect(back.seenLessons).toEqual(carried.seenLessons);
    expect(Object.keys(back.designs)).toEqual(Object.keys(carried.designs));
    // As the game keeps them: through JSON, where a zero has no sign and a property with no value is not written.
    const kept = (value: unknown) => JSON.parse(JSON.stringify(value));
    for (const [key, design] of Object.entries(carried.designs)) {
      expect(back.designs[key].members, key).toEqual(kept(design.members));
      expect(back.designs[key].floats, key).toEqual(kept(design.floats));
      expect(back.designs[key].weights ?? [], key).toEqual(kept(design.weights ?? []));
      expect(back.designs[key].hinges ?? [], key).toEqual(kept(design.hinges ?? []));
      expect(back.designs[key].locks ?? [], key).toEqual(kept(design.locks ?? []));
    }
  });

  it('is short enough to paste: two dozen great bridges in a few tens of thousands of characters', async () => {
    const carried = player();
    const plain = JSON.stringify(carried).length;
    const code = await encodeProgress(carried);
    expect(Object.keys(carried.designs).length).toBeGreaterThan(20);
    expect(code.length).toBeLessThan(plain / 4);
    expect(code.length).toBeLessThan(120000);
  });

  it('is read whatever a message did to it: cut into lines, a space at either end', async () => {
    const carried = player();
    const code = await encodeProgress(carried);
    const mangled = '  ' + code.replace(/(.{60})/g, '$1\n') + ' \n';
    expect((await decodeProgress(mangled)).levels).toEqual(carried.levels);
  });

  it('is also read unpacked, as a browser that cannot deflate writes it', async () => {
    const carried = player();
    const bytes = new TextEncoder().encode(JSON.stringify(carried));
    let binary = '';
    for (const b of bytes) binary += String.fromCharCode(b);
    const code = 'PONTS0.' + btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    expect((await decodeProgress(code)).levels).toEqual(carried.levels);
  });

  it('refuses what is not a code, and says it is not one', async () => {
    for (const text of ['', 'bonjour', 'PONTS1.', 'PONTS1.!!!!', 'PONTS1.AAAA', 'PONTS0.AAAA', 'PONTS9.AAAA', 'PONTS0.' + btoa('[1,2,3]'), 'PONTS0.' + btoa('{"levels":7}')]) {
      const fault = await decodeProgress(text).then(
        () => null,
        (e) => e,
      );
      expect(fault, JSON.stringify(text)).toBeInstanceOf(CodeError);
      expect((fault as CodeError).fault, JSON.stringify(text)).toBe('unknown');
    }
  });

  it('keeps only what has the shape of a progression', () => {
    const carried = cleanCarried({
      levels: {
        'premiers-pas': { stars: { crossed: true, intact: 'yes', thrifty: 1 }, bestCost: '12', hints: 99, attempts: -4 },
        'la-pile': 'three stars please',
        __proto__: { stars: { crossed: true } },
        ['x'.repeat(200)]: { stars: {} },
      },
      designs: {
        'premiers-pas': { members: [{ x1: 0, y1: 0, x2: 4, y2: 0, mat: 'road' }], floats: [] },
        'la-pile': { members: [{ x1: 0, y1: 0, x2: 4, y2: 0, mat: 'unobtainium' }], floats: [] },
        'le-triangle': { members: [{ x1: 0, y1: 0, x2: Infinity, y2: 0, mat: 'wood' }], floats: [] },
        'par-dessus': { members: 'none' },
      },
      seenLessons: ['appuis', 7, null, 'triangle'],
      settings: { unlockAll: true },
    })!;
    // Only a true is a star; a cost that is not a number is no cost; hints stop at three.
    expect(carried.levels).toEqual({ 'premiers-pas': { stars: { crossed: true, intact: false, thrifty: false }, bestCost: null, hints: 3, attempts: 0 } });
    expect(Object.keys(carried.designs)).toEqual(['premiers-pas']);
    expect(carried.seenLessons).toEqual(['appuis', 'triangle']);
    // A code brings no setting: it cannot unlock everything.
    expect('settings' in carried).toBe(false);
    expect(cleanCarried(null)).toBeNull();
    expect(cleanCarried([])).toBeNull();
    expect(cleanDesign({ members: [], floats: [{ x: 1, y: 'two' }] })).toBeNull();
    expect(cleanDesign({ members: [], floats: [], weights: [{ x: 1, y: 2 }] })).toBeNull();
    expect(cleanDesign({ members: [{ x1: 0, y1: 0, x2: 2, y2: 0, mat: 'piston', stroke: 1.5 }], floats: [], locks: [{ x: 2, y: 0 }], weights: [{ x: 0, y: 0, mass: 500 }] })).toEqual({
      members: [{ x1: 0, y1: 0, x2: 2, y2: 0, mat: 'piston', stroke: 1.5 }],
      floats: [],
      weights: [{ x: 0, y: 0, mass: 500 }],
      locks: [{ x: 2, y: 0 }],
    });
  });
});

describe('what a code brings, added to what is here', () => {
  const deck = (length: number) => ({ members: [{ x1: 0, y1: 0, x2: length, y2: 0, mat: 'road' as const }], floats: [] });

  it('never loses anything won: stars add up, the best cost is the lower, the bridge left here stays', () => {
    const here: Carried = {
      levels: { a: won(true, false, false, 900, 1, 5), b: won(true, true, true, 700, 0, 2), c: won(false, false, false, null, 2, 3) },
      designs: { a: deck(4), b: deck(6) },
      seenLessons: ['appuis'],
    };
    const brought: Carried = {
      levels: { a: won(true, true, false, 1200, 3, 2), c: won(true, false, false, 450, 0, 1), d: won(true, true, false, 300, 0, 1) },
      designs: { a: deck(8), d: deck(10) },
      seenLessons: ['triangle', 'appuis'],
    };
    const both = mergeCarried(here, brought);
    expect(both.levels).toEqual({
      a: won(true, true, false, 900, 3, 5),
      b: won(true, true, true, 700, 0, 2),
      c: won(true, false, false, 450, 2, 3),
      d: won(true, true, false, 300, 0, 1),
    });
    expect(both.designs).toEqual({ a: deck(4), b: deck(6), d: deck(10) });
    expect(both.seenLessons).toEqual(['appuis', 'triangle']);
    // Nothing of either was changed on the way.
    expect(here.levels.a).toEqual(won(true, false, false, 900, 1, 5));
    expect(brought.designs.a).toEqual(deck(8));
  });

  it('changes nothing when the code is one’s own, and is the same whichever way round two players are added', () => {
    const one = player();
    expect(mergeCarried(one, one)).toEqual(one);
    const other: Carried = { levels: { [levelKey(LEVELS[1])]: won(true, true, true, 10) }, designs: {}, seenLessons: ['triangle', 'treillis'] };
    const ab = mergeCarried(one, other);
    const ba = mergeCarried(other, one);
    expect(ab.levels).toEqual(ba.levels);
    expect(new Set(ab.seenLessons)).toEqual(new Set(ba.seenLessons));
  });
});
