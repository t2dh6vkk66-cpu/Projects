import { describe, expect, it, vi } from 'vitest';
import type { LevelDef } from '../src/data/level-types';
import { LESSONS } from '../src/data/lessons';
import { LEVELS } from '../src/data/levels';
import { COL, COL_UPPER, FOOTBRIDGE_HANGERS, RIDGE, SNOW_ARCH, SNOW_GAPS, STORM_GAPS, STORM_ROAD, STORM_TOPS, colBridge, colLower, colRamps, footbridgeSag, ridgeArch, ridgeBridge, ridgeChain, ridgeRoad, snowSpan, snowTies, stormBridge, stormRoad, type RidgeOptions } from '../src/data/levels-peaks';
import { peakWindKmh, sky } from '../src/data/weather';
import { allowances } from '../src/data/limits';
import { EditorModel, type Plan } from '../src/game/editor';
import { EVERY_SERIES, planSeries, seriesMemory, type SeriesPlan } from '../src/game/tools-series';
import { Blueprint, designCost, sameSlot } from '../src/sim/design';
import { MATERIALS, type MaterialId } from '../src/sim/materials';
import { runDesign } from '../src/sim/run';
import type { Design, DesignMember } from '../src/sim/types';
import { VEHICLE_SPECS, vehicleMass } from '../src/sim/vehicles';
import { F_DEBRIS, GRAVITY, World } from '../src/sim/world';
import { design, emptyLevel, member } from './helpers';

// Long bridges in gusts, followed for most of a minute several times over: seconds of computing, more on a busy machine.
vi.setConfig({ testTimeout: 240000 });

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

describe('the footbridge: its third star', () => {
  const bridge = level('la-passerelle');
  const tie = (m: DesignMember) => m.mat === 'cable' && m.x1 === m.x2 && Math.min(m.y1, m.y2) < 0;
  const tiedAt = (xs: number[]): Design => ({ floats: [], members: bridge.solution.members.filter((m) => !tie(m) || xs.includes(m.x1)) });
  it('is won by tying the deck to the wind cable at four joints only: the second and the fourth from each bank', () => {
    const four = tiedAt([10, 22, 40, 52]);
    const run = runDesign(bridge, four, 70);
    expect(run.status).toBe('success');
    expect(run.breaks.length).toBe(0);
    expect(run.peakUtil).toBeLessThan(0.92);
    expect(bridge.expertBudget / designCost(four)).toBeGreaterThan(1.05);
    expect(bridge.expertBudget / designCost(four)).toBeLessThan(1.08);
    expect(designCost(bridge.solution)).toBeGreaterThan(bridge.expertBudget);
    // Two ties are not enough, wherever they are; nor four that leave the ends of the deck free.
    for (const xs of [[16, 46], [28, 34], [22, 28, 34, 40]]) expect(runDesign(bridge, tiedAt(xs), 70).status, JSON.stringify(xs)).toBe('failed');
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

describe('the gale on the ridge: two ramps hung from two pylons, and a wind that takes sides', () => {
  const ridge = level('coup-de-vent');
  const pylons = ridge.preset!;
  const calm: LevelDef = { ...ridge, ...sky.clear(), wind: undefined, grip: undefined };
  const fromTheRight: LevelDef = { ...ridge, wind: { ...ridge.wind!, speed: -ridge.wind!.speed } };
  /** What a piece is, and on which side of the crest: the side the wind comes from (`W`) or the other (`L`). */
  const kind = (m: DesignMember): string => (m.mat === 'road' ? 'deck' : m.mat === 'steel' ? 'pylon' : Math.max(m.y1, m.y2) > 7.5 ? 'stay' : 'down') + ((m.x1 + m.x2) / 2 < 30 ? 'W' : 'L');
  const byKind = (d: Design, peaks: ArrayLike<number>) => {
    const out: Record<string, number> = {};
    [...pylons, ...d.members].forEach((m, i) => (out[kind(m)] = Math.max(out[kind(m)] ?? 0, peaks[i])));
    return out;
  };
  /** The bridge with nobody on it, for forty seconds of this weather. */
  const alone = (lv: LevelDef, d: Design) => {
    const world = new World({ ...lv, vehicles: [] }, d);
    world.advance(40);
    const peaks = new Array<number>(pylons.length + d.members.length).fill(0);
    for (let m = 0; m < world.nMembers; m++) if (!(world.mFlags[m] & F_DEBRIS)) peaks[world.mSource[m]] = Math.max(peaks[world.mSource[m]], world.mPeak[m]);
    return { breaks: world.breaks, loads: byKind(d, peaks) };
  };
  const stays = stormBridge('none');

  it('is a road that climbs seven metres in twenty-eight and comes down again, over four gaps; its two pylons stand already, and only deck and cable are sold', () => {
    expect(ridge.rev).toBe(2);
    expect(ridge.materials).toEqual(['road', 'cable']);
    expect(peakWindKmh(ridge)).toBe(160);
    expect(STORM_GAPS.map(([a, b]) => b - a)).toEqual([8, 12, 12, 8]);
    expect(stormRoad(28) - stormRoad(0)).toBe(7);
    expect(stormRoad(60)).toBe(0);
    for (let i = 1; i < STORM_ROAD.length; i++) {
      const slope = (STORM_ROAD[i][1] - STORM_ROAD[i - 1][1]) / (STORM_ROAD[i][0] - STORM_ROAD[i - 1][0]);
      expect([0.25, 0, -0.25]).toContain(slope);
    }
    // Each pylon: six bars of steel from the two ends of the head of its needle to a top eight metres over the road.
    expect(pylons.length).toBe(12);
    expect(pylons.every((m) => m.mat === 'steel')).toBe(true);
    for (const [x, y] of STORM_TOPS) {
      expect(pylons.filter((m) => (m.x1 === x && m.y1 === y) || (m.x2 === x && m.y2 === y)).length).toBe(2);
      expect(y - stormRoad(x)).toBeGreaterThan(7);
    }
    // The site is its own mirror image: what the storm does to one ramp and not to the other is the wind's doing.
    const mirrored = (m: DesignMember) => pylons.some((q) => (q.x1 === 60 - m.x1 && q.y1 === m.y1 && q.x2 === 60 - m.x2 && q.y2 === m.y2) || (q.x2 === 60 - m.x1 && q.y2 === m.y1 && q.x1 === 60 - m.x2 && q.y1 === m.y2));
    expect(pylons.every(mirrored)).toBe(true);
    expect(ridge.axis).toBe(30);
    for (const a of ridge.anchors) expect(ridge.anchors.some((q) => q.x === 60 - a.x && q.y === a.y)).toBe(true);
  });

  it('blows on a ramp as on a wing: pressed three times its weight where it climbs into the wind, lifted three and a half times where it comes down', () => {
    /** Two metres of deck between two anchors, alone in the storm for a minute: what the wind adds to its weight and takes from it, per metre, in deck weights. */
    const wing = (rise: number) => {
      const site = emptyLevel([{ x: 0, y: 0 }, { x: 2, y: rise }], { wind: ridge.wind });
      const world = new World(site, design([member(0, 0, 2, rise, 'road')]));
      world.advance(1.4);
      let most = -Infinity;
      let least = Infinity;
      for (let k = 0; k < 2400; k++) {
        world.advance(0.025);
        const held = world.ry[0] + world.ry[1];
        most = Math.max(most, held);
        least = Math.min(least, held);
      }
      const length = Math.hypot(2, rise);
      const weight = length * MATERIALS.road.density * GRAVITY + 2 * 6 * GRAVITY;
      const deck = MATERIALS.road.density * GRAVITY;
      return { pressed: (most - weight) / length / deck, lifted: (weight - least) / length / deck };
    };
    const up = wing(0.5);
    const down = wing(-0.5);
    const flat = wing(0);
    expect(up.pressed).toBeGreaterThan(2.8);
    expect(up.pressed).toBeLessThan(3.3);
    // Never lifted off: what the gusts take from it is less than it weighs.
    expect(up.lifted).toBeLessThan(0.7);
    expect(down.lifted).toBeGreaterThan(3.4);
    expect(down.lifted).toBeLessThan(3.9);
    expect(down.pressed).toBeLessThan(0.6);
    // A level deck gets both, and less of each.
    expect(flat.lifted).toBeGreaterThan(1.8);
    expect(flat.lifted).toBeLessThan(down.lifted - 1);
    expect(flat.pressed).toBeGreaterThan(1.3);
    expect(flat.pressed).toBeLessThan(up.pressed - 1);
  });

  it('would do in calm air with a stay to each joint of the deck', () => {
    expect(stays.members.filter((m) => m.mat === 'cable').length).toBe(16);
    const run = runDesign(calm, stays, 80);
    expect(run.status).toBe('success');
    expect(run.breaks.length).toBe(0);
    expect(run.peakUtil).toBeLessThan(0.85);
    // The deck alone does not carry the car.
    expect(runDesign(calm, { members: stays.members.filter((m) => m.mat === 'road'), floats: [] }, 80).status).toBe('failed');
  });

  it('lifts the ramp that comes down and no other: its stays go slack, it rises half a metre, falls back and breaks before the car is there', () => {
    const blown = alone(ridge, stays);
    expect(blown.breaks.length).toBeGreaterThan(0);
    const first = [...pylons, ...stays.members][blown.breaks[0].source];
    expect(first.mat).toBe('road');
    expect(blown.breaks[0].mode).toBe('bending');
    expect(Math.min(first.x1, first.x2)).toBeGreaterThanOrEqual(32);
    // How far the deck moves when nothing can break: a joint of each gap.
    const world = new World({ ...ridge, vehicles: [] }, stays, { unbreakable: true });
    world.advance(2);
    const xs = [8, 22, 38, 52];
    const nodes = xs.map((x) => world.nodeAt(x, stormRoad(x)));
    const up = xs.map(() => 0);
    for (let k = 0; k < 1600; k++) {
      world.advance(0.025);
      nodes.forEach((n, i) => (up[i] = Math.max(up[i], world.y[n] - stormRoad(xs[i]))));
    }
    expect(up[0]).toBeLessThan(0.05);
    expect(up[1]).toBeLessThan(0.05);
    expect(up[2]).toBeGreaterThan(0.4);
    expect(up[3]).toBeGreaterThan(0.2);
    // In the test it is the same story: the deck has broken beyond the crest while the car is still climbing.
    const run = runDesign(ridge, stays, 80);
    expect(run.status).toBe('failed');
    expect(run.breaks[0].t).toBeLessThan(7);
    expect(run.world.vehicles[0].x).toBeGreaterThan(30);
  });

  it('is held by cables from the rock under that ramp, and gains nothing from cables under the other; with the wind from the other side it is the other ramp', () => {
    const run = runDesign(ridge, ridge.solution, 80);
    expect(run.status).toBe('success');
    expect(run.breaks.length).toBe(0);
    expect(run.peakUtil).toBeGreaterThan(0.6);
    expect(run.peakUtil).toBeLessThan(0.8);
    expect(ridge.solution.members.filter((m) => kind(m) === 'downL').length).toBe(8);
    expect(ridge.solution.members.some((m) => kind(m) === 'downW')).toBe(false);
    // Held down on the wrong side: the same end as with no cable under the deck at all.
    const wrong = runDesign(ridge, stormBridge('wind'), 80);
    expect(wrong.status).toBe('failed');
    expect(wrong.breaks[0].t).toBeCloseTo(runDesign(ridge, stays, 80).breaks[0].t, 3);
    // The wind from the right: the reference bridge fails, its mirror image holds.
    expect(runDesign(fromTheRight, ridge.solution, 80).status).toBe('failed');
    const mirror = runDesign(fromTheRight, stormBridge('wind'), 80);
    expect(mirror.status).toBe('success');
    expect(mirror.breaks.length).toBe(0);
  });

  it('weighs on the ramp that faces it: in the storm, with nobody on the bridge, that pylon works two and a half times as hard as the other', () => {
    const storm = alone(ridge, ridge.solution);
    expect(storm.breaks.length).toBe(0);
    expect(storm.loads.pylonW / storm.loads.pylonL).toBeGreaterThan(2);
    expect(storm.loads.pylonW / storm.loads.pylonL).toBeLessThan(3);
    expect(storm.loads.stayW / storm.loads.stayL).toBeGreaterThan(2);
    // In calm air the two pylons carry the same.
    const still = alone(calm, ridge.solution);
    expect(still.loads.pylonW / still.loads.pylonL).toBeGreaterThan(0.9);
    expect(still.loads.pylonW / still.loads.pylonL).toBeLessThan(1.1);
  });

  it('has a budget that does not pay for cables the wind makes useless, and a third star for holding the deck down at one joint in two', () => {
    const everywhere = stormBridge('both');
    expect(runDesign(ridge, everywhere, 80).status).toBe('success');
    expect(designCost(everywhere)).toBeGreaterThan(ridge.budget);
    // Nor does the site deliver them: twenty-four cables, a stay for each joint and eight more, where both ramps held down would take thirty-two.
    expect(ridge.limits).toEqual({ cable: { pieces: 24 } });
    expect(allowances(ridge.limits, ridge.solution)[0]).toMatchObject({ pick: 'cable', metres: false, max: 24, used: 24, left: 0 });
    expect(everywhere.members.filter((m) => m.mat === 'cable').length).toBe(32);
    expect(designCost(ridge.solution)).toBeLessThan(ridge.budget);
    const oneInTwo = stormBridge('lee', 2);
    expect(oneInTwo.members.filter((m) => kind(m) === 'downL').length).toBe(3);
    const run = runDesign(ridge, oneInTwo, 80);
    expect(run.status).toBe('success');
    expect(run.breaks.length).toBe(0);
    expect(run.peakUtil).toBeLessThan(0.8);
    expect(ridge.expertBudget / designCost(oneInTwo)).toBeGreaterThan(1.05);
    expect(ridge.expertBudget / designCost(oneInTwo)).toBeLessThan(1.08);
    expect(designCost(ridge.solution)).toBeGreaterThan(ridge.expertBudget);
    // One in three is one cable for the whole ramp: not enough.
    expect(runDesign(ridge, stormBridge('lee', 3), 80).status).toBe('failed');
  });
});

describe('the pass: a hairpin, two roads in one gorge', () => {
  const pass = level('le-col');
  /** The lower road alone: its lorry and the car behind it, and the two ramps with no upper road on them. */
  const low: LevelDef = { ...pass, vehicles: pass.vehicles.filter((v) => v.dir !== -1) };
  const rampsOnly = (web?: (k: number) => 'wood' | 'steel'): Design => {
    const b = new Blueprint(pass.anchors);
    colRamps(b, web);
    return b.build();
  };
  /** A piece of the web of the lower ramps: a leg of a V under the lower road. */
  const lowerWeb = (m: DesignMember) => m.mat !== 'road' && m.mat !== 'girder' && Math.max(m.y1, m.y2) <= 2.01 && Math.abs(m.x1 - m.x2) === 1;
  const worst = (d: Design, peaks: ArrayLike<number>, keep: (m: DesignMember) => boolean) => Math.max(...d.members.map((m, i) => (keep(m) ? peaks[i] : 0)));

  it('is a lower road of two ramps over a rock, and eight metres above the banks an upper road of fifty metres, driven the other way', () => {
    expect(pass.rev).toBe(2);
    const deck = pass.solution.members.filter((m) => m.mat === 'road');
    const lower = deck.filter((m) => Math.max(m.y1, m.y2) <= 2);
    const upper = deck.filter((m) => m.y1 === COL.upper && m.y2 === COL.upper);
    expect(lower.length).toBe(16);
    expect(upper.length).toBe(25);
    const slopes = lower.map((m) => (m.y2 - m.y1) / (m.x2 - m.x1));
    expect(slopes.filter((q) => Math.abs(q - 1 / 8) < 1e-9).length).toBe(8);
    expect(slopes.filter((q) => Math.abs(q + 1 / 8) < 1e-9).length).toBe(8);
    expect(COL.to - COL.from).toBe(50);
    expect(colLower(17)).toBe(2);
    // Eighty-two metres of deck in all; the upper road climbs four metres more on its ledge, towards the pass.
    expect(2 * (lower.length + upper.length)).toBe(82);
    expect(COL_UPPER[0][1] - COL.upper).toBe(4);
    // A lorry on each road, the upper one from the right, judged against its own road.
    const [below, , above] = pass.vehicles;
    expect([below.type, above.type]).toEqual(['truck', 'truck']);
    expect(above.dir).toBe(-1);
    expect(above.y).toBe(COL.upper);
    expect(above.course).toBe(COL_UPPER);
    // Girder for four columns and no more: 8 m on each bank, 6 m at each end of the rock.
    expect(pass.limits).toEqual({ girder: { metres: 28 } });
    expect(allowances(pass.limits, pass.solution)[0]).toMatchObject({ pick: 'girder', metres: true, max: 28, left: 0 });
  });

  it('sends the two lorries over the gorge at the same time, one seven metres above the other', () => {
    const world = new World(pass, pass.solution);
    const [below, , above] = world.vehicles;
    let together = 0;
    let gap = 0;
    let closest = Infinity;
    let top = -Infinity;
    const start = below.y;
    while (world.status === 'running' && world.time < 60) {
      world.advance(0.05);
      top = Math.max(top, below.y);
      if (below.x > 0 && below.x < COL.width && above.x > 0 && above.x < COL.width) together += 0.05;
      if (Math.abs(below.x - above.x) < closest) {
        closest = Math.abs(below.x - above.x);
        gap = above.y - below.y;
      }
    }
    expect(world.status).toBe('success');
    expect(world.breaks.length).toBe(0);
    expect(world.bumps).toBe(0);
    expect(together).toBeGreaterThan(3);
    expect(closest).toBeLessThan(0.5);
    expect(gap).toBeGreaterThan(5.5);
    expect(gap).toBeLessThan(8.5);
    // The lower lorry still climbs the rock: nearly two metres, astride its crest.
    expect(top - start).toBeGreaterThan(1.5);
    expect(top - start).toBeLessThan(1.95);
  });

  it('breaks its lower ramps near a support when only the very first V of each is in steel; two at each end hold', () => {
    const thrifty = rampsOnly((k) => (k === 0 || k === 6 ? 'steel' : 'wood'));
    const run = runDesign(low, thrifty, 80);
    expect(run.status).toBe('failed');
    const first = thrifty.members[run.breaks[0].source];
    expect(first.mat).toBe('wood');
    expect(run.breaks[0].mode).toBe('buckling');
    const x = Math.min(first.x1, first.x2);
    expect(x <= 4 || (x >= 11 && x <= 22) || x >= 29).toBe(true);
    expect(runDesign(low, rampsOnly(() => 'wood'), 80).status).toBe('failed');
    const reference = runDesign(low, rampsOnly(), 80);
    expect(reference.status).toBe('success');
    expect(reference.breaks.length).toBe(0);
  });

  it('works where the lesson says: the diagonals near the supports, the chord in the middle', () => {
    // All in steel, so that every piece can be compared with every other; one lorry.
    const steel = rampsOnly(() => 'steel');
    const alone: LevelDef = { ...pass, vehicles: [pass.vehicles[0]] };
    const run = runDesign(alone, steel, 80);
    expect(run.status).toBe('success');
    const most = (keep: (m: DesignMember) => boolean, from: number, to: number) =>
      Math.max(...steel.members.map((m, i) => (m.mat === 'steel' && Math.max(m.x1, m.x2) <= 14 && keep(m) && Math.min(m.x1, m.x2) >= from && Math.min(m.x1, m.x2) <= to ? run.peaks[i] : 0)));
    const web = (m: DesignMember) => Math.abs(m.x1 - m.x2) === 1;
    const chord = (m: DesignMember) => Math.abs(m.x1 - m.x2) === 2;
    const middle = most(web, 6, 9);
    expect(most(web, 1, 3)).toBeGreaterThan(2 * middle);
    expect(most(web, 10, 12)).toBeGreaterThan(1.5 * middle);
    expect(most(chord, 5, 7)).toBeGreaterThan(2 * most(chord, 11, 11));
    expect(most(chord, 5, 7)).toBeGreaterThan(1.5 * most(chord, 3, 3));
  });

  it('asks the same of the upper road: steel in the two V’s next to every support, and a column is a support', () => {
    const upperWeb = (m: DesignMember) => m.mat === 'wood' && Math.min(m.y1, m.y2) === COL.upper - 2 && Math.max(m.y1, m.y2) === COL.upper;
    // The reference: under the upper road, wood only in the four middle V's of each span of sixteen metres.
    const wood = pass.solution.members.filter(upperWeb);
    expect(wood.length).toBe(16);
    expect([...new Set(wood.map((m) => Math.min(m.x1, m.x2)))].sort((p, q) => p - q)).toEqual([4, 5, 6, 7, 8, 9, 10, 11, 22, 23, 24, 25, 26, 27, 28, 29]);
    for (const cut of [false, true]) {
      const two = colBridge([0, 16, 18, 34], { cut });
      const held = runDesign(pass, two, 80);
      expect(held.status, `two, cut ${cut}`).toBe('success');
      expect(held.breaks.length).toBe(0);
      // The most loaded bar of the whole bridge is one of those wooden diagonals: well used, not spent.
      expect(held.peakUtil).toBeGreaterThan(0.7);
      expect(held.peakUtil).toBeLessThan(0.88);
      expect(worst(two, held.peaks, upperWeb)).toBe(held.peakUtil);
      // Wood in every V of the upper road: the diagonal next to a column buckles when the lorry comes over it.
      // One V of steel next to each support: the second V from a column buckles.
      for (const near of [0, 1]) {
        const d = colBridge([0, 16, 18, 34], { near, cut });
        const run = runDesign(pass, d, 80);
        expect(run.status, `near ${near}, cut ${cut}`).toBe('failed');
        const first = d.members[run.breaks[0].source];
        expect(run.breaks[0].mode).toBe('buckling');
        expect(upperWeb(first)).toBe(true);
        const x = (first.x1 + first.x2) / 2;
        const toColumn = Math.min(...[0, 16, 18, 34].map((c) => Math.abs(x - c)));
        expect(toColumn).toBeGreaterThan(2 * near);
        expect(toColumn).toBeLessThan(2 * near + 2);
      }
    }
  });

  it('does not pay for steel everywhere: on both storeys it holds at half load and costs more than the budget', () => {
    const steel = () => 'steel' as const;
    for (const cut of [false, true]) {
      const everywhere = colBridge([0, 16, 18, 34], { near: 99, ramps: steel, cut });
      expect(everywhere.members.some((m) => m.mat === 'wood')).toBe(false);
      expect(designCost(everywhere), `cut ${cut}`).toBeGreaterThan(pass.budget);
    }
    const run = runDesign(pass, colBridge([0, 16, 18, 34], { near: 99, ramps: steel }), 80);
    expect(run.status).toBe('success');
    expect(run.peakUtil).toBeLessThan(0.6);
    // Thrift on one storey is enough for the budget; the reference is thrifty on both.
    expect(designCost(colBridge([0, 16, 18, 34], { near: 99 }))).toBeLessThan(pass.budget);
    expect(designCost(colBridge([0, 16, 18, 34], { ramps: steel }))).toBeLessThan(pass.budget);
    expect(pass.budget / designCost(pass.solution)).toBeGreaterThan(1.08);
    expect(pass.budget / designCost(pass.solution)).toBeLessThan(1.15);
  });

  it('does not feel the upper road when its columns stand over the supports: the banks and the rock', () => {
    const run = runDesign(pass, pass.solution, 80);
    expect(run.status).toBe('success');
    expect(run.breaks.length).toBe(0);
    // The web of the lower ramps works as hard with the upper road and its lorry as with no upper road at all.
    const alone = runDesign(low, rampsOnly(), 80);
    const withUpper = worst(pass.solution, run.peaks, lowerWeb);
    const without = worst(rampsOnly(), alone.peaks, lowerWeb);
    expect(Math.abs(withUpper - without)).toBeLessThan(0.03);
    // Next to the supports is as good as over them.
    const near = runDesign(pass, colBridge([2, 14, 20, 32]), 80);
    expect(near.status).toBe('success');
    expect(worst(colBridge([2, 14, 20, 32]), near.peaks, lowerWeb)).toBeLessThan(without + 0.05);
  });

  it('loads the wood of a ramp under a column that stands on its middle: it buckles, unless the columns of the rock take most of the road above', () => {
    const under = (m: DesignMember) => lowerWeb(m) && Math.min(Math.abs((m.x1 + m.x2) / 2 - 8), Math.abs((m.x1 + m.x2) / 2 - 26)) < 1.6;
    // On the middle of the ramps and nowhere else: a wooden diagonal right under a column buckles, whatever the truss above.
    // With the rock's columns too, and the truss above cut at each column: the same.
    for (const [columns, cut] of [
      [[8, 26], false],
      [[8, 26], true],
      [[8, 16, 18, 26], true],
    ] as [number[], boolean][]) {
      const d = colBridge(columns, { cut });
      const run = runDesign(pass, d, 80);
      expect(run.status, `${columns.join()} cut ${cut}`).toBe('failed');
      const first = d.members[run.breaks[0].source];
      expect(first.mat).toBe('wood');
      expect(run.breaks[0].mode).toBe('buckling');
      expect(under(first)).toBe(true);
      // Not before the upper lorry is on the bridge.
      expect(run.breaks[0].t).toBeGreaterThan(3);
    }
    // With the rock's columns and the truss above in one piece, the rock takes most of the upper road: the wood under
    // the two others holds, and is the most loaded bar of the bridge, well above anything in the reference.
    const shared = colBridge([8, 16, 18, 26]);
    const run = runDesign(pass, shared, 80);
    expect(run.status).toBe('success');
    expect(worst(shared, run.peaks, under)).toBe(run.peakUtil);
    expect(run.peakUtil).toBeGreaterThan(0.88);
    const reference = runDesign(pass, pass.solution, 80);
    expect(run.peakUtil).toBeGreaterThan(reference.peakUtil + 0.08);
    // The other remedy: steel in every V of the ramps. It holds with room to spare, and costs more than moving the columns.
    const steel = colBridge([8, 16, 18, 26], { ramps: () => 'steel', cut: true });
    const strong = runDesign(pass, steel, 80);
    expect(strong.status).toBe('success');
    expect(strong.breaks.length).toBe(0);
    expect(worst(steel, strong.peaks, under)).toBeLessThan(0.6);
    expect(designCost(steel)).toBeGreaterThan(designCost(colBridge([0, 16, 18, 34], { cut: true })));
  });

  it('gives its third star for doing without the columns of the banks: two spans of twenty-four metres, cut over the rock, four V’s of steel at each support', () => {
    const rock = colBridge([16, 18], { cut: true, near: 4 });
    const run = runDesign(pass, rock, 80);
    expect(run.status).toBe('success');
    expect(run.breaks.length).toBe(0);
    expect(run.peakUtil).toBeLessThan(0.9);
    expect(pass.expertBudget / designCost(rock)).toBeGreaterThan(1.05);
    expect(pass.expertBudget / designCost(rock)).toBeLessThan(1.08);
    expect(designCost(pass.solution)).toBeGreaterThan(pass.expertBudget);
    // A longer span brings more to its supports: the two V's of steel of the reference are not enough there.
    expect(runDesign(pass, colBridge([16, 18], { cut: true }), 80).status).toBe('failed');
    // In one piece over the rock, the truss arches its back there and tears the deck, its upper chord.
    const whole = colBridge([16, 18], { near: 4 });
    const torn = runDesign(pass, whole, 80);
    expect(torn.status).toBe('failed');
    const first = whole.members[torn.breaks[0].source];
    expect(first.mat).toBe('road');
    expect(torn.breaks[0].mode).toBe('tension');
    expect(first.y1).toBe(COL.upper);
    expect(Math.min(Math.abs((first.x1 + first.x2) / 2 - 16), Math.abs((first.x1 + first.x2) / 2 - 18))).toBeLessThanOrEqual(1);
    // A column every eight metres is more girder than the site has.
    expect(allowances(pass.limits, colBridge([0, 8, 16, 18, 26, 34]))[0].used).toBeGreaterThan(28);
  });
});

describe('the ridge road: a lens on two piers', () => {
  const ridge = level('la-route-des-cretes');
  const { span, ramp, climb, pier } = RIDGE;
  /** Every piece of a test, those the site came with first: what a break refers to. */
  const pieces = (d: Design): DesignMember[] => [...(ridge.preset ?? []), ...d.members];
  /**
   * A test of a bridge, watched: how far the heads of the two piers move apart or together before anything breaks,
   * what breaks first and when, and where the coach is then.
   */
  const watch = (o: RidgeOptions) => {
    const d = ridgeBridge(o);
    const world = new World(ridge, d);
    const node = (x: number, y: number) => {
      let best = 0;
      for (let i = 1; i < world.nNodes; i++) if (Math.hypot(world.x[i] - x, world.y[i] - y) < Math.hypot(world.x[best] - x, world.y[best] - y)) best = i;
      return best;
    };
    const [l, r] = [node(0, 0), node(span, 0)];
    let apart = 0;
    let together = 0;
    let coach = NaN;
    while (world.status === 'running' && world.time < 120) {
      world.advance(0.05);
      if (world.breaks.length) {
        if (Number.isNaN(coach)) coach = world.vehicles[0].x;
        continue;
      }
      const gap = world.x[r] - world.x[l] - span;
      apart = Math.max(apart, gap);
      together = Math.max(together, -gap);
    }
    const first = world.breaks[0];
    return { d, status: world.status, breaks: world.breaks.length, bumps: world.bumps, apart, together, coach, first: first ? { piece: pieces(d)[first.source], mode: first.mode, t: first.t } : null };
  };

  it('is a hundred and four metres of road: a ramp at one in four, seventy-two metres level between two piers, another ramp', () => {
    expect(ridge.rev).toBe(2);
    const deck = ridge.solution.members.filter((m) => m.mat === 'road');
    expect(deck.length).toBe((span + 2 * ramp) / 2);
    expect(2 * deck.length).toBe(104);
    for (const m of deck) {
      expect(m.y1).toBeCloseTo(ridgeRoad(m.x1), 9);
      expect(m.y2).toBeCloseTo(ridgeRoad(m.x2), 9);
    }
    expect(ridgeRoad(-ramp)).toBe(-climb);
    expect(ridgeRoad(0)).toBe(0);
    expect(ridgeRoad(span)).toBe(0);
    expect(ridgeRoad(span + ramp)).toBe(climb);
    expect(climb / ramp).toBe(0.25);
    // The coach climbs eight metres in all, and parks on the crest.
    const heights = ridge.course!.map(([, y]) => y);
    expect(heights[heights.length - 1] - heights[0]).toBe(2 * climb);
    expect(ridge.vehicles.map((v) => v.type)).toEqual(['bus', 'car']);
    // The two piers came with the site: a girder each, twenty metres, on one foot; nothing holds their heads.
    const piers = ridge.preset!;
    expect(piers.every((m) => m.mat === 'girder' && m.x1 === m.x2)).toBe(true);
    expect([...new Set(piers.map((m) => m.x1))]).toEqual([0, span]);
    expect(piers.reduce((sum, m) => sum + Math.abs(m.y2 - m.y1), 0)).toBe(2 * pier);
    expect(ridge.anchors.some((a) => a.y === 0)).toBe(false);
    expect(ridge.anchors.filter((a) => a.y === -pier).map((a) => a.x)).toEqual([0, span]);
  });

  it('has girder for an arch that rises seven metres and no more, and main cable for one line from pier to pier', () => {
    expect(ridge.limits).toEqual({ girder: { metres: 74 }, maincable: { metres: 74 } });
    const [girder, cable] = allowances(ridge.limits, ridge.solution);
    expect(girder).toMatchObject({ pick: 'girder', metres: true, max: 74 });
    expect(girder.used).toBeGreaterThan(73.5);
    expect(girder.used).toBeLessThan(74);
    expect(cable).toMatchObject({ pick: 'maincable', metres: true, max: 74 });
    expect(cable.used).toBeGreaterThan(72.5);
    expect(cable.used).toBeLessThan(73.5);
    expect(allowances(ridge.limits, ridgeBridge({ rise: 8 }))[0].used).toBeGreaterThan(74);
    // The arch and the chain are the curves the tools draw: level at mid-span, seven metres above the road and five under it.
    const rib = ridge.solution.members.filter((m) => m.mat === 'girder');
    const chain = ridge.solution.members.filter((m) => m.mat === 'maincable');
    expect(rib.length).toBe(span / 2);
    expect(chain.length).toBe(span / 4);
    for (const m of rib) expect([m.y1, m.y2]).toEqual([ridgeArch(m.x1), ridgeArch(m.x2)]);
    for (const m of chain) expect([m.y1, m.y2]).toEqual([ridgeChain(m.x1), ridgeChain(m.x2)]);
    expect(ridgeArch(span / 2)).toBe(RIDGE.rise);
    expect(ridgeChain(span / 2)).toBe(-RIDGE.sag);
    expect(ridgeArch(0)).toBe(0);
    expect(ridgeChain(span)).toBe(0);
  });

  it('holds the heads of its piers still: the arch pushes them apart as hard as the chain pulls them together', () => {
    const run = watch({});
    expect(run.status).toBe('success');
    expect(run.breaks).toBe(0);
    expect(run.bumps).toBe(0);
    expect(run.apart).toBeLessThan(0.05);
    expect(run.together).toBeLessThan(0.05);
    const test = runDesign(ridge, ridge.solution, 120);
    expect(test.peakUtil).toBeGreaterThan(0.75);
    expect(test.peakUtil).toBeLessThan(0.9);
    // Both curves work, and neither is spent.
    const worst = (mat: string) => Math.max(...pieces(ridge.solution).map((m, i) => (m.mat === mat ? test.peaks[i] : 0)));
    expect(worst('girder')).toBeGreaterThan(0.5);
    expect(worst('girder')).toBeLessThan(0.85);
    expect(worst('maincable')).toBeGreaterThan(0.5);
    expect(worst('maincable')).toBeLessThan(0.85);
  });

  it('pushes the piers apart with an arch alone, and pulls them together with a chain alone: either falls before the coach has moved', () => {
    const arch = watch({ sag: 0 });
    expect(arch.status).toBe('failed');
    expect(arch.apart).toBeGreaterThan(0.2);
    expect(arch.together).toBeLessThan(0.01);
    expect(arch.first!.t).toBeLessThan(3);
    expect(arch.coach).toBeLessThan(-ramp);
    const chain = watch({ rise: 0 });
    expect(chain.status).toBe('failed');
    expect(chain.together).toBeGreaterThan(0.15);
    expect(chain.apart).toBeLessThan(0.01);
    expect(chain.first!.t).toBeLessThan(3);
    expect(chain.coach).toBeLessThan(-ramp);
    // What gives way is the road, crushed between the two heads that come together.
    expect(chain.first!.piece.mat).toBe('road');
    expect(chain.first!.mode).toBe('compression');
    expect(Math.min(chain.first!.piece.x1, chain.first!.piece.x2)).toBeGreaterThanOrEqual(0);
    expect(Math.max(chain.first!.piece.x1, chain.first!.piece.x2)).toBeLessThanOrEqual(span);
  });

  it('needs each of the two to carry: a chain with no post on it pulls on nothing, an arch with no hanger pushes on nothing', () => {
    const idle = watch({ posts: false });
    expect(idle.status).toBe('failed');
    expect(idle.apart).toBeGreaterThan(0.2);
    expect(idle.first!.t).toBeLessThan(3);
    const bare = watch({ hangers: 0 });
    expect(bare.status).toBe('failed');
    expect(bare.together).toBeGreaterThan(0.15);
    // That one holds until the coach comes onto the span.
    expect(bare.first!.t).toBeGreaterThan(5);
    expect(bare.coach).toBeGreaterThan(0);
  });

  it('is not held by the main cable pulled straight from pier to pier: the tie stretches, the arch flattens, the road bends at a pier', () => {
    const tied = watch({ sag: 0, tie: true });
    expect(tied.status).toBe('failed');
    expect(tied.apart).toBeGreaterThan(0.1);
    expect(tied.apart).toBeLessThan(0.25);
    expect(tied.first!.piece.mat).toBe('road');
    expect(tied.first!.mode).toBe('bending');
    expect([0, span].some((x) => tied.first!.piece.x1 === x || tied.first!.piece.x2 === x)).toBe(true);
    expect(tied.first!.t).toBeLessThan(3);
    expect(allowances(ridge.limits, tied.d)[1].used).toBe(span);
  });

  it('needs a deep stiffening truss under the rolling load: none, or two metres of it, and the road bends when the coach comes onto the span', () => {
    for (const o of [{ truss: null }, { depth: 2 }] as RidgeOptions[]) {
      const run = watch(o);
      expect(run.status).toBe('failed');
      // The heads have not moved: it is not the thrust this time.
      expect(run.apart).toBeLessThan(0.05);
      expect(run.together).toBeLessThan(0.05);
      expect(run.first!.mode).toBe('bending');
      expect(run.first!.t).toBeGreaterThan(5);
      expect(run.coach).toBeGreaterThan(-1);
      expect(run.coach).toBeLessThan(span / 2);
    }
    // Four metres deep, over the road or under it: it holds either way.
    expect(watch({ truss: 'under' }).status).toBe('success');
  });

  it('is as strong as it is thick: a flatter arch or a shallower chain, and the chain pulls harder', () => {
    const pull = (o: RidgeOptions) => {
      const d = ridgeBridge(o);
      const run = runDesign(ridge, d, 120);
      expect(run.status).toBe('success');
      expect(run.breaks.length).toBe(0);
      return Math.max(...pieces(d).map((m, i) => (m.mat === 'maincable' ? run.peaks[i] : 0)));
    };
    const reference = pull({});
    expect(pull({ rise: 5 })).toBeGreaterThan(reference + 0.05);
    expect(pull({ sag: 3 })).toBeGreaterThan(reference + 0.03);
  });

  it('gives its third star for one hanger every eight metres: the stiffening truss holds every joint of the road already', () => {
    const thrifty = ridgeBridge({ hangers: 8 });
    const run = runDesign(ridge, thrifty, 120);
    expect(run.status).toBe('success');
    expect(run.breaks.length).toBe(0);
    expect(run.peakUtil).toBeLessThan(0.9);
    expect(thrifty.members.filter((m) => m.mat === 'cable').length).toBe(span / 8 - 1);
    expect(ridge.expertBudget / designCost(thrifty)).toBeGreaterThan(1.05);
    expect(ridge.expertBudget / designCost(thrifty)).toBeLessThan(1.08);
    expect(designCost(ridge.solution)).toBeGreaterThan(ridge.expertBudget);
    expect(ridge.budget / designCost(ridge.solution)).toBeGreaterThan(1.1);
    expect(ridge.budget / designCost(ridge.solution)).toBeLessThan(1.15);
  });
  it('is laid in ten gestures with the tools of the site: the road, two trusses, the arch, its hangers, the chain, its posts, the stiffening truss', () => {
    const editor = new EditorModel(ridge);
    let gestures = 0;
    type At = [number, number];
    /** A stroke of one material from a joint to another point; with the mirror, its image in the same gesture. */
    const line = (mat: MaterialId, from: At, to: At, mirror = false) => {
      const plans: Plan[] = [editor.plan(mat, from[0], from[1], to[0], to[1])];
      if (mirror) plans.push(editor.plan(mat, 2 * ridge.axis! - from[0], from[1], 2 * ridge.axis! - to[0], to[1]));
      for (const plan of plans) expect(plan.ok, `${mat} from ${from} to ${to}: ${plan.issue}`).toBe(true);
      editor.commit(plans);
      gestures++;
    };
    /** A stroke of the Série tool: the finger goes down on a joint and through the points given. */
    const series = (mat: MaterialId, from: At, to: At): SeriesPlan => {
      const memory = seriesMemory();
      const plan = planSeries(editor, mat, { x: from[0], y: from[1] }, { x: to[0], y: to[1] }, memory, EVERY_SERIES);
      expect(plan?.ok, `a series of ${mat} from ${from} to ${to}: ${plan ? plan.issue : 'not a series'}`).toBe(true);
      editor.commit([plan!]);
      gestures++;
      return plan!;
    };
    line('road', [-ramp, -climb], [0, 0]);
    line('road', [0, 0], [span, 0]);
    line('road', [span, 0], [span + ramp, climb]);
    expect(series('steel', [-ramp, -climb], [0, -2]).series).toBe('truss');
    expect(series('steel', [span, 0], [span + ramp, climb - 2]).series).toBe('truss');
    line('girder', [0, 0], [span / 2, RIDGE.rise], true);
    // Along the road with a cable in hand: a hanger from every joint up to the joint of the arch right above it.
    expect(series('cable', [2, 0], [span - 2, 0])).toMatchObject({ series: 'posts', count: span / 2 - 1 });
    line('maincable', [0, 0], [span / 2, -RIDGE.sag], true);
    // The same stroke with steel: a post from every joint that has a joint of the chain right under it.
    expect(series('steel', [4, 0], [span - 4, 0])).toMatchObject({ series: 'posts', count: span / 4 - 1 });
    expect(series('steel', [0, 0], [span, 4])).toMatchObject({ series: 'truss', count: span / 2 });
    expect(gestures).toBe(10);
    const wanted = ridge.solution.members;
    expect(editor.members.length).toBe(wanted.length);
    expect(wanted.filter((w) => !editor.members.some((m) => m.mat === w.mat && sameSlot(m, w)))).toEqual([]);
    expect(editor.cost).toBe(designCost(ridge.solution));
  });
  it('opens two pages of the notebook: its own, on the arch and the chain, and beside it the one on crests and dips, whose breaks of slope it has', () => {
    expect(ridge.lesson).toBe('lentille');
    const own = LESSONS.findIndex((l) => l.id === 'lentille');
    const beside = LESSONS.find((l) => l.id === 'profil')!;
    expect(own).toBeGreaterThan(-1);
    expect(beside.opensWith).toBe('lentille');
    expect(LESSONS.indexOf(beside)).toBe(own + 1);
    // Every page is the page of a level, or opens with one that is.
    for (const page of LESSONS) expect(LEVELS.some((l) => l.lesson === (page.opensWith ?? page.id)), page.id).toBe(true);
    // The breaks of slope of the road fall on the two banks and on the heads of the two piers.
    const turns = ridge.course!.slice(1, -1).map(([x]) => x);
    expect(turns).toEqual([-ramp, 0, span, span + ramp]);
  });
});
