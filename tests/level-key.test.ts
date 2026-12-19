import { describe, expect, it } from 'vitest';
import { levelKey } from '../src/data/level-types';
import { LEVELS } from '../src/data/levels';

describe('the name a level is kept under', () => {
  it('is its id for a level as first made, and its id with its making for one rebuilt', () => {
    expect(levelKey({ id: 'le-mat' })).toBe('le-mat');
    expect(levelKey({ id: 'le-mat', rev: 1 })).toBe('le-mat');
    expect(levelKey({ id: 'le-mat', rev: 2 })).toBe('le-mat@2');
    expect(levelKey({ id: 'le-mat', rev: 3 })).toBe('le-mat@3');
  });

  it('is different for every level of the game', () => {
    const keys = LEVELS.map(levelKey);
    expect(new Set(keys).size).toBe(LEVELS.length);
  });
});
