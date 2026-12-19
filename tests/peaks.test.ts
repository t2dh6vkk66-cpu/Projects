import { describe, expect, it, vi } from 'vitest';
import type { LevelDef } from '../src/data/level-types';
import { LEVELS } from '../src/data/levels';
import { FOOTBRIDGE_HANGERS, footbridgeSag } from '../src/data/levels-peaks';
import { peakWindKmh, sky } from '../src/data/weather';
import { MATERIALS } from '../src/sim/materials';
import { runDesign } from '../src/sim/run';
import type { Design, DesignMember } from '../src/sim/types';
import { F_DEBRIS, GRAVITY, World } from '../src/sim/world';
import { design, emptyLevel, member } from './helpers';

// Long bridges in gusts, followed for most of a minute several times over: seconds of computing, more on a busy machine.
vi.setConfig({ testTimeout: 60000 });

const level = (id: string): LevelDef => LEVELS.find((l) => l.id === id)!;

describe('the footbridge: a ribbon of deck in a gale', () => {
  const bridge = level('la-passerelle');
  const members = bridge.solution.members;
  /** What a piece of the reference bridge is: deck, carrying cable, hanger, wind cable under the deck, or tie. */
  const kind = (m: DesignMember): 'deck' | 'main' | 'hanger' | 'wind' | 'tie' => {
    if (m.mat === 'road') return 'deck';
    if (m.x1 === m.x2) return m.y1 > 0 || m.y2 > 0 ? 'hanger' : 'tie';
    return m.y1 > 0 ? 'main' : 'wind';
  };
  const only = (...kinds: string[]): Design => ({ members: members.filter((m) => kinds.includes(kind(m))), floats: [] });
  const hung = only('deck', 'main', 'hanger');
  const calm: LevelDef = { ...bridge, ...sky.clear(), wind: undefined };
  /** The highest load each kind of piece has seen in a run. */
  const byKind = (run: ReturnType<typeof runDesign>, d: Design) => {
    const out: Record<string, number> = {};
    d.members.forEach((m, i) => (out[kind(m)] = Math.max(out[kind(m)] ?? 0, run.peaks[i])));
    return out;
  };
  /** The bridge with nobody on it for forty seconds: how far its deck moves, and the highest pull in each kind of cable, N. */
  const ride = (lv: LevelDef, d: Design) => {
    const world = new World({ ...lv, vehicles: [] }, d, { unbreakable: true });
    world.advance(3);
    const nodes = [16, 28, 46].map((x) => world.nodeAt(x, 0));
    const rest = nodes.map((n) => world.y[n]);
    let up = 0;
    let down = 0;
    let slack = false;
    const pull: Record<string, number> = {};
    for (let k = 0; k < 1600; k++) {
      world.advance(0.025);
      nodes.forEach((n, i) => {
        up = Math.max(up, world.y[n] - rest[i]);
        down = Math.max(down, rest[i] - world.y[n]);
      });
      for (let m = 0; m < world.nMembers; m++) {
        if (world.mFlags[m] & F_DEBRIS) continue;
        const what = kind(d.members[world.mSource[m]]);
        pull[what] = Math.max(pull[what] ?? 0, world.mForce[m]);
        if (what === 'hanger' && world.mLen[m] < world.mL0[m] - 0.01) slack = true;
      }
    }
    return { up, down, slack, pull };
  };

  it('is sixty-two metres of level deck hung from a cable that follows a parabola: down 5, 4, 3, 2 and 1 m, every six metres', () => {
    const deck = members.filter((m) => m.mat === 'road');
    expect(deck.length).toBe(31);
    expect(deck.every((m) => m.y1 === 0 && m.y2 === 0)).toBe(true);
    // The carrying cable from needle to needle, joint by joint.
    const main = members.filter((m) => kind(m) === 'main').sort((a, b) => a.x1 - b.x1);
    expect(main.map((m) => m.x1)).toEqual([-2, ...FOOTBRIDGE_HANGERS]);
    expect(main.map((m) => m.y1 - m.y2)).toEqual([5, 4, 3, 2, 1, 0, -1, -2, -3, -4, -5]);
    expect(main.every((m) => m.x2 - m.x1 === 6)).toBe(true);
    // A parabola: at each joint, the height over the lowest point is as the square of the distance from the middle of the span.
    for (const x of FOOTBRIDGE_HANGERS) expect(footbridgeSag(x) - 2).toBeCloseTo(((x - 31) ** 2 - 9) / 72, 9);
    // A hanger under each joint; and under the deck, the same cable and the same ties in a mirror.
    const hangers = members.filter((m) => kind(m) === 'hanger');
    expect(hangers.map((m) => m.x1).sort((a, b) => a - b)).toEqual(FOOTBRIDGE_HANGERS);
    for (const m of members.filter((q) => kind(q) === 'main' || kind(q) === 'hanger')) {
      expect(members.some((q) => q.x1 === m.x1 && q.x2 === m.x2 && q.y1 === -m.y1 && q.y2 === -m.y2), `${m.x1},${m.y1}`).toBe(true);
    }
    expect(members.length).toBe(31 + 2 * (11 + 10));
    // The path climbs to the refuge: the scooters park eight metres above where they set off from.
    const world = new World(bridge, bridge.solution);
    const first = world.vehicles[0];
    const start = first.y;
    while (world.status === 'running' && world.time < 60) world.advance(0.05);
    expect(world.status).toBe('success');
    expect(first.y - start).toBeGreaterThan(7.8);
    expect(first.y - start).toBeLessThan(8.2);
  });

  it('blows in gusts of nearly 150 km/h, which press on each metre of deck harder than the deck weighs, and lift it nearly twice as hard', () => {
    expect(peakWindKmh(bridge)).toBe(145);
    // Two metres of deck between two anchors, alone in this wind for the time of a crossing: what the anchors hold, second after second.
    const alone = emptyLevel([{ x: 0, y: 0 }, { x: 2, y: 0 }], { wind: bridge.wind });
    const world = new World(alone, design([member(0, 0, 2, 0, 'road')]));
    world.advance(1.4);
    let most = -Infinity;
    let least = Infinity;
    for (let k = 0; k < 1000; k++) {
      world.advance(0.025);
      const held = world.ry[0] + world.ry[1];
      most = Math.max(most, held);
      least = Math.min(least, held);
    }
    // The piece of deck and its two joints.
    const weight = 2 * MATERIALS.road.density * GRAVITY + 2 * 6 * GRAVITY;
    const deck = MATERIALS.road.density * GRAVITY;
    // Pressed down with 1.35 times its weight, on top of its weight…
    expect((most - weight) / 2 / deck).toBeGreaterThan(1.2);
    expect((most - weight) / 2 / deck).toBeLessThan(1.5);
    // … and lifted with 1.85 times its weight: the anchors have to hold it down.
    expect(least).toBeLessThan(0);
    expect((weight - least) / 2 / deck).toBeGreaterThan(1.7);
    expect((weight - least) / 2 / deck).toBeLessThan(2);
    // A wind half as fast lifts it a quarter as hard.
    const half = new World({ ...alone, wind: { ...bridge.wind!, speed: bridge.wind!.speed / 2, vertical: bridge.wind!.vertical! / 2 } }, design([member(0, 0, 2, 0, 'road')]));
    half.advance(1.4);
    let gentle = Infinity;
    for (let k = 0; k < 1000; k++) {
      half.advance(0.025);
      gentle = Math.min(gentle, half.ry[0] + half.ry[1]);
    }
    expect((weight - least) / (weight - gentle)).toBeGreaterThan(3.9);
    expect((weight - least) / (weight - gentle)).toBeLessThan(4.1);
  });

  it('would do in calm air with its carrying cable alone', () => {
    const run = runDesign(calm, hung, 60);
    expect(run.status).toBe('success');
    expect(run.breaks.length).toBe(0);
    expect(run.peakUtil).toBeLessThan(0.55);
    const still = ride(calm, hung);
    expect(still.up).toBeLessThan(0.02);
    expect(still.down).toBeLessThan(0.02);
    expect(still.slack).toBe(false);
  });

  it('is lifted by the gale when nothing holds it down: the hangers go slack, the deck rises most of a metre, falls back, and the bridge breaks', () => {
    const blown = ride(bridge, hung);
    expect(blown.slack).toBe(true);
    expect(blown.up).toBeGreaterThan(0.6);
    expect(blown.up).toBeLessThan(1.2);
    // Falling back, it pulls on the carrying cable harder than a cable can bear.
    expect(blown.pull.main).toBeGreaterThan(MATERIALS.cable.tensionMax);
    const run = runDesign(bridge, hung, 60);
    expect(run.status).toBe('failed');
    expect(run.breaks.length).toBeGreaterThan(0);
    // A wind cable that is not tied to the deck changes nothing.
    expect(runDesign(bridge, only('deck', 'main', 'hanger', 'wind'), 60).status).toBe('failed');
  });

  it('is held both ways by a second cable under the deck: it hardly moves, and the carrying cable works two and a half times as hard as in calm air', () => {
    const run = runDesign(bridge, bridge.solution, 60);
    expect(run.status).toBe('success');
    expect(run.breaks.length).toBe(0);
    const gale = byKind(run, bridge.solution);
    const still = byKind(runDesign(calm, bridge.solution, 60), bridge.solution);
    // The wind cable has nothing to do in calm air, and a fifth of its strength to give in the gale.
    expect(still.wind).toBeLessThan(0.02);
    expect(gale.wind).toBeGreaterThan(0.15);
    expect(gale.wind).toBeLessThan(0.3);
    // The carrying cable is the most loaded piece of the bridge: the gusts that press the deck down weigh more than the deck and the scooters.
    expect(gale.main).toBe(run.peakUtil);
    expect(gale.main).toBeGreaterThan(0.55);
    expect(gale.main).toBeLessThan(0.8);
    const held = ride(bridge, bridge.solution);
    const quiet = ride(calm, bridge.solution);
    expect(held.pull.main / quiet.pull.main).toBeGreaterThan(2.2);
    expect(held.pull.main / quiet.pull.main).toBeLessThan(3);
    // About 4 tonnes in calm air, about 10 in the gale.
    expect(quiet.pull.main).toBeGreaterThan(36e3);
    expect(quiet.pull.main).toBeLessThan(44e3);
    expect(held.pull.main).toBeGreaterThan(95e3);
    expect(held.pull.main).toBeLessThan(115e3);
    // And the deck stays within a quarter of a metre of where it hangs.
    expect(held.up).toBeLessThan(0.25);
    expect(held.down).toBeLessThan(0.3);
  });

  it('needs the parabola: a carrying cable one metre off at two joints bends the deck twice as hard before any wind blows', () => {
    // The joints 15 m from the middle, one metre further from the deck than the parabola puts them, above and below.
    const off: Design = {
      members: members.map((m) => {
        if (m.mat !== 'cable') return m;
        const fix = (x: number, y: number) => ((x === 16 || x === 46) && Math.abs(y) === 5 ? Math.sign(y) * 6 : y);
        return { ...m, y1: fix(m.x1, m.y1), y2: fix(m.x2, m.y2) };
      }),
      floats: [],
    };
    expect(off.members.filter((m, i) => m.y1 !== members[i].y1 || m.y2 !== members[i].y2).length).toBe(12);
    const true_ = byKind(runDesign(calm, bridge.solution, 60), bridge.solution);
    const bent = runDesign(calm, off, 60);
    expect(true_.deck).toBeLessThan(0.5);
    expect(byKind(bent, off).deck).toBeGreaterThan(0.85);
    // In the gale it does not hold.
    expect(runDesign(bridge, off, 60).status).toBe('failed');
  });
});
