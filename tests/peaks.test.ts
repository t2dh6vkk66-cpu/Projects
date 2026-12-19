import { describe, expect, it, vi } from 'vitest';
import type { LevelDef } from '../src/data/level-types';
import { LEVELS } from '../src/data/levels';
import { FOOTBRIDGE_HANGERS, SNOW_ARCH, SNOW_GAPS, footbridgeSag, snowSpan, snowTies } from '../src/data/levels-peaks';
import { peakWindKmh, sky } from '../src/data/weather';
import { Blueprint, designCost } from '../src/sim/design';
import { MATERIALS } from '../src/sim/materials';
import { runDesign } from '../src/sim/run';
import type { Design, DesignMember } from '../src/sim/types';
import { VEHICLE_SPECS, vehicleMass } from '../src/sim/vehicles';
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

describe('first snow: two old bridges and a gorge, under 150 kg of snow per metre', () => {
  const road = level('premiere-neige');
  const old = road.preset!;
  const summer: LevelDef = { ...road, ...sky.clear(), deckLoad: undefined, grip: undefined, wind: undefined };
  const build = (f: (b: Blueprint) => void): Design => {
    const b = new Blueprint(road.anchors);
    f(b);
    return b.build();
  };
  const nothing: Design = { members: [], floats: [] };
  /** Which of the three bridges a piece belongs to, and what it is there. */
  const place = (m: DesignMember): { gap: number; kind: 'deck' | 'chord' | 'web' } => {
    const gap = SNOW_GAPS.findIndex((g) => Math.min(m.x1, m.x2) >= g.from && Math.max(m.x1, m.x2) <= g.to);
    const y = SNOW_GAPS[gap].y;
    return { gap, kind: m.mat === 'road' ? 'deck' : m.y1 < y && m.y2 < y ? 'chord' : 'web' };
  };
  /** The highest load of each kind of piece of each bridge: `peaks` runs over the old pieces, then the new ones. */
  const loads = (d: Design, peaks: ArrayLike<number>) => {
    const out = SNOW_GAPS.map(() => ({ deck: 0, chord: 0, web: 0 }));
    [...old, ...d.members].forEach((m, i) => {
      const { gap, kind } = place(m);
      out[gap][kind] = Math.max(out[gap][kind], peaks[i]);
    });
    return out;
  };
  /** The bridges under their own weight and what lies on them, with nobody driving. */
  const alone = (lv: LevelDef, d: Design) => {
    const world = new World({ ...lv, vehicles: [] }, d);
    world.advance(6);
    const peaks = new Array<number>(old.length + d.members.length).fill(0);
    for (let m = 0; m < world.nMembers; m++) if (!(world.mFlags[m] & F_DEBRIS)) peaks[world.mSource[m]] = Math.max(peaks[world.mSource[m]], world.mPeak[m]);
    return { broken: world.breaks.length, first: world.breaks[0], loads: loads(d, peaks) };
  };
  const all = (d: Design) => [...old, ...d.members];

  it('is a road that climbs eight metres over three gaps of 12, 16 and 36 m; the first two have their old wooden bridge', () => {
    expect(SNOW_GAPS.map((g) => g.to - g.from)).toEqual([12, 16, 36]);
    expect(SNOW_GAPS.map((g) => g.y)).toEqual([0, 4, 8]);
    expect(road.rev).toBe(2);
    expect(road.deckLoad).toBe(150);
    // The two old bridges are the same, four metres apart: a deck, a V of wood two metres deep under each piece, a chord from point to point.
    for (const gap of [0, 1]) {
      const { from, to, y } = SNOW_GAPS[gap];
      const mine = old.filter((m) => place(m).gap === gap);
      const n = (to - from) / 2;
      expect(mine.filter((m) => m.mat === 'road').length).toBe(n);
      expect(mine.filter((m) => m.mat === 'wood').length).toBe(2 * n + n - 1);
      expect(mine.every((m) => m.mat === 'road' || m.mat === 'wood')).toBe(true);
      expect(Math.min(...mine.flatMap((m) => [m.y1, m.y2]))).toBe(y - 2);
      // Their chord stops a metre short of each wall: nothing ties them to the low anchors.
      expect(mine.some((m) => (m.x1 === from || m.x2 === from || m.x1 === to || m.x2 === to) && place(m).kind === 'chord')).toBe(false);
    }
    expect(old.some((m) => place(m).gap === 2)).toBe(false);
    // Between the bridges the road climbs one in four.
    const course = road.course!;
    const slopes = course.slice(1).map(([x, y], i) => (y - course[i][1]) / (x - course[i][0]));
    expect(slopes.filter((s) => Math.abs(s - 0.25) < 1e-9).length).toBe(2);
    // The snow on the great span weighs more than the van and the car together.
    const snow = 36 * road.deckLoad!;
    expect(snow).toBe(5400);
    expect(snow).toBeGreaterThan(vehicleMass(VEHICLE_SPECS.van) + vehicleMass(VEHICLE_SPECS.car));
  });

  it('loads a bridge as the square of its span: 30 % of the strength of the chord at 12 m, 53 % at 16 m, before a wheel touches them', () => {
    const snowed = alone(road, nothing);
    expect(snowed.broken).toBe(0);
    expect(snowed.loads[0].chord).toBeGreaterThan(0.285);
    expect(snowed.loads[0].chord).toBeLessThan(0.315);
    expect(snowed.loads[1].chord).toBeGreaterThan(0.51);
    expect(snowed.loads[1].chord).toBeLessThan(0.55);
    // A third longer, (4/3)² = 1.78 times the effort.
    expect(snowed.loads[1].chord / snowed.loads[0].chord).toBeGreaterThan(1.7);
    expect(snowed.loads[1].chord / snowed.loads[0].chord).toBeLessThan(1.86);
    // The same law without the snow, under the bridges' own weight: it is the weight of the snow that is new, not the law.
    const bare = alone(summer, nothing);
    expect(bare.loads[1].chord / bare.loads[0].chord).toBeGreaterThan(1.7);
    expect(bare.loads[1].chord / bare.loads[0].chord).toBeLessThan(1.86);
    expect(snowed.loads[0].chord / bare.loads[0].chord).toBeGreaterThan(2.1);
    // In each bridge the chord is the piece that works hardest, and it is pulled.
    for (const gap of [0, 1]) expect(snowed.loads[gap].chord).toBeGreaterThan(Math.max(snowed.loads[gap].deck, snowed.loads[gap].web));
  });

  it('breaks the second old bridge under the van, by the middle of its chord; in summer the same van crossed it', () => {
    // With the gorge bridged, so that only the old bridges are in question.
    const span = build((b) => snowSpan(b));
    const dry = runDesign(summer, span, 80);
    expect(dry.status).toBe('success');
    expect(dry.breaks.length).toBe(0);
    const dryLoads = loads(span, dry.peaks);
    expect(dryLoads[0].chord).toBeLessThan(0.6);
    expect(dryLoads[1].chord).toBeGreaterThan(0.7);
    expect(dryLoads[1].chord).toBeLessThan(0.9);
    const snowed = runDesign(road, span, 80);
    expect(snowed.status).toBe('failed');
    const first = all(span)[snowed.breaks[0].source];
    expect(snowed.breaks[0].mode).toBe('tension');
    expect(place(first)).toEqual({ gap: 1, kind: 'chord' });
    expect(Math.abs((first.x1 + first.x2) / 2 - 44)).toBeLessThanOrEqual(2);
    // The first old bridge has carried the van and the car before that: 68 % at most.
    const firstBridge = loads(span, snowed.peaks)[0];
    expect(Math.max(firstBridge.deck, firstBridge.chord, firstBridge.web)).toBeGreaterThan(0.6);
    expect(Math.max(firstBridge.deck, firstBridge.chord, firstBridge.web)).toBeLessThan(0.78);
    // With nothing built at all it is the same story, eleven seconds into the test.
    const bare = runDesign(road, nothing, 80);
    expect(bare.status).toBe('failed');
    expect(bare.world.failReason).toBe('fall');
    expect(place(old[bare.breaks[0].source])).toEqual({ gap: 1, kind: 'chord' });
  });

  it('saves it with three metres of wood: built into its walls, its chord works a third less', () => {
    const ties = build((b) => snowTies(b, 1));
    expect(ties.members.length).toBe(2);
    expect(designCost(ties)).toBeLessThan(300);
    const tied = alone(road, ties);
    expect(tied.loads[1].chord).toBeGreaterThan(0.3);
    expect(tied.loads[1].chord).toBeLessThan(0.36);
    expect(tied.loads[1].chord / alone(road, nothing).loads[1].chord).toBeLessThan(0.68);
    // The van and the car now reach the gorge: nothing of the second bridge breaks.
    const run = runDesign(road, ties, 80);
    expect(run.status).toBe('failed');
    expect(run.breaks.length).toBe(0);
    const worst = loads(ties, run.peaks)[1];
    expect(Math.max(worst.deck, worst.chord, worst.web)).toBeLessThan(0.85);
    expect(run.world.vehicles[0].x).toBeGreaterThan(SNOW_GAPS[2].from);
  });

  it('spans the gorge with an arch: built into the walls, deep where it is held, thin in the middle', () => {
    const run = runDesign(road, road.solution, 80);
    expect(run.status).toBe('success');
    expect(run.breaks.length).toBe(0);
    expect(run.peakUtil).toBeGreaterThan(0.7);
    expect(run.peakUtil).toBeLessThan(0.86);
    // The points of its V's: 4, 4, 3, 3, 2, 2 m under the road from each wall, then 1 m.
    expect(SNOW_ARCH).toEqual([4, 4, 3, 3, 2, 2, 1]);
    const { from, to, y, low } = SNOW_GAPS[2];
    const chord = road.solution.members.filter((m) => place(m).gap === 2 && place(m).kind === 'chord');
    expect(chord.length).toBe(17 + 2);
    expect(chord.every((m) => m.mat === 'steel')).toBe(true);
    expect(chord.some((m) => Math.min(m.x1, m.x2) === from && Math.min(m.y1, m.y2) === y - low)).toBe(true);
    expect(chord.some((m) => Math.max(m.x1, m.x2) === to && Math.min(m.y1, m.y2) === y - low)).toBe(true);
    expect(Math.max(...chord.flatMap((m) => [m.y1, m.y2]))).toBe(y - 1);
    // Under the snow alone, half of what its deck and its chord can take is already used.
    const snowed = alone(road, road.solution);
    expect(snowed.broken).toBe(0);
    expect(snowed.loads[2].deck).toBeGreaterThan(0.4);
    expect(snowed.loads[2].deck).toBeLessThan(0.55);
    // It would bear 250 kg of snow per metre; not 300.
    expect(runDesign({ ...road, deckLoad: 250 }, road.solution, 80).status).toBe('success');
    expect(runDesign({ ...road, deckLoad: 300 }, road.solution, 80).status).toBe('failed');
  });

  it('cannot do without the walls, nor with a truss of one depth: the deck is torn off next to a wall', () => {
    // The same arch, its chord stopping at the first and last points: it falls under its own weight, snow or no snow.
    const loose = build((b) => (snowTies(b, 1), snowSpan(b, SNOW_ARCH, Infinity, false)));
    expect(alone(summer, loose).broken).toBeGreaterThan(0);
    // A truss two metres deep from wall to wall, built in: the snow alone tears its deck off at a wall.
    const flat = build((b) => (snowTies(b, 1), snowSpan(b, [2])));
    const torn = alone(road, flat);
    expect(torn.broken).toBeGreaterThan(0);
    const first = all(flat)[torn.first.source];
    expect(torn.first.mode).toBe('tension');
    expect(first.mat).toBe('road');
    expect(Math.min(first.x1, first.x2) === SNOW_GAPS[2].from || Math.max(first.x1, first.x2) === SNOW_GAPS[2].to).toBe(true);
    // Four metres deep from wall to wall it holds, with a third more steel, and closer to its limit than the arch.
    const deep = build((b) => (snowTies(b, 1), snowSpan(b, [4])));
    const heavy = runDesign(road, deep, 80);
    expect(heavy.status).toBe('success');
    expect(heavy.breaks.length).toBe(0);
    expect(designCost(deep) / designCost(road.solution)).toBeGreaterThan(1.3);
    expect(heavy.peakUtil).toBeGreaterThan(runDesign(road, road.solution, 80).peakUtil + 0.1);
  });

  it('gives its third star for wood in the middle of the arch, where the V’s are short and carry little: from the sixth on, not from the fifth', () => {
    const sixth = build((b) => (snowTies(b, 1), snowSpan(b, SNOW_ARCH, 5)));
    const run = runDesign(road, sixth, 80);
    expect(run.status).toBe('success');
    expect(run.breaks.length).toBe(0);
    expect(run.peakUtil).toBeLessThan(0.86);
    expect(designCost(sixth)).toBeLessThanOrEqual(road.expertBudget);
    // The expert budget leaves 5 to 8 % over that bridge, and the reference bridge is too dear for it.
    expect(road.expertBudget / designCost(sixth)).toBeGreaterThan(1.05);
    expect(road.expertBudget / designCost(sixth)).toBeLessThan(1.08);
    expect(designCost(road.solution)).toBeGreaterThan(road.expertBudget);
    const fifth = runDesign(road, build((b) => (snowTies(b, 1), snowSpan(b, SNOW_ARCH, 4))), 80);
    expect(fifth.status).toBe('failed');
    expect(fifth.breaks[0].mode).toBe('buckling');
  });
});
