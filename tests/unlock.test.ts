import { describe, expect, it } from 'vitest';
import type { LevelDef } from '../src/data/level-types';
import { LEVELS, WORLDS } from '../src/data/levels';
import { gateOf, levelOpen, worldGate } from '../src/state/unlock';

const inWorld = (id: number) => LEVELS.filter((l) => l.world === id);
const played = WORLDS.filter((w) => inWorld(w.id).length > 0);
const having = (done: LevelDef[]) => (level: LevelDef) => done.includes(level);
const open = (done: LevelDef[]) => LEVELS.filter((l) => levelOpen(l, WORLDS, LEVELS, having(done)));

describe('which levels a player may open', () => {
  it('a new player has the first two levels of the first world, and nothing else', () => {
    expect(open([])).toEqual(inWorld(played[0].id).slice(0, 2));
  });

  it('of two levels in a row, crossing either opens the one after', () => {
    const first = inWorld(played[0].id);
    expect(open([first[0]])).toContain(first[2]);
    expect(open([first[1]])).toContain(first[2]);
    expect(open([first[1]])).toContain(first[3]);
    // Two levels in a row cannot both be stepped over.
    expect(open([first[0]])).not.toContain(first[3]);
  });

  it('half the levels of a world open the next one, whichever half', () => {
    for (let i = 1; i < played.length; i++) {
      const before = inWorld(played[i - 1].id);
      const need = gateOf(before.length);
      const firstOfNext = inWorld(played[i].id)[0];
      const shy = before.slice(0, need - 1);
      const gate = worldGate(played[i], WORLDS, LEVELS, having(shy));
      expect(gate.open, played[i].name).toBe(false);
      expect(gate.missing, played[i].name).toBe(1);
      expect(gate.before, played[i].name).toBe(played[i - 1]);
      expect(open(shy)).not.toContain(firstOfNext);
      // The last levels of the world count as much as the first.
      const lastHalf = before.slice(before.length - need);
      expect(worldGate(played[i], WORLDS, LEVELS, having(lastHalf)).open, played[i].name).toBe(true);
      expect(open(lastHalf)).toContain(firstOfNext);
      expect(open(lastHalf)).toContain(inWorld(played[i].id)[1]);
    }
  });

  it('a world further on stays closed until the one before it is half done', () => {
    const done = inWorld(played[0].id);
    expect(worldGate(played[1], WORLDS, LEVELS, having(done)).open).toBe(true);
    expect(worldGate(played[2], WORLDS, LEVELS, having(done)).open).toBe(false);
  });

  it('what has been crossed stays open, whatever was rebuilt before it', () => {
    const third = inWorld(played[2].id);
    const done = [third[3]];
    expect(open(done)).toContain(third[3]);
    // The world of a level that has been crossed is open, and so are its first levels.
    expect(worldGate(played[2], WORLDS, LEVELS, having(done)).open).toBe(true);
    expect(open(done)).toContain(third[0]);
    expect(open(done)).toContain(third[4]);
  });

  it('a player who crosses every level in turn never meets a closed one', () => {
    const done: LevelDef[] = [];
    for (const level of LEVELS) {
      expect(levelOpen(level, WORLDS, LEVELS, having(done)), level.id).toBe(true);
      done.push(level);
    }
  });

  it('a player who steps over every other level reaches the last world', () => {
    const done = LEVELS.filter((l) => inWorld(l.world).indexOf(l) % 2 === 0);
    for (const world of played) expect(worldGate(world, WORLDS, LEVELS, having(done)).open, world.name).toBe(true);
  });
});
