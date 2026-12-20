import { describe, expect, it, vi } from 'vitest';
import type { LevelDef } from '../src/data/level-types';
import { LEVELS } from '../src/data/levels';
import { Port, opennessAt, type PortVerdict } from '../src/game/port';
import { LOCK_TIME, defaultStroke, travelTime } from '../src/sim/fittings';
import type { Design, DesignMember } from '../src/sim/types';
import { World } from '../src/sim/world';
import { planLines, portFailure } from '../src/ui/port-text';

// Bridges opened and closed, several times over in a test: seconds of computing on a busy machine.
vi.setConfig({ testTimeout: 120000 });

const level = LEVELS.find((l) => l.id === 'le-pont-levis')!;
const clone = (): Design => JSON.parse(JSON.stringify(level.solution)) as Design;
const piston = (d: Design): DesignMember => d.members.find((m) => m.mat === 'piston')!;

/** The plan of a bridge, with everything behind it worked out. */
function planned(design: Design, on: LevelDef = level): Port {
  const port = new Port(on);
  port.setDesign(design);
  for (let i = 0; i < 2000 && !port.settled; i++) port.think(50, 0);
  return port;
}

/** A test run to its end, and what the plan says of it. */
function tested(design: Design): { world: World; port: Port; verdict: PortVerdict | null } {
  const port = new Port(level);
  port.setDesign(design);
  const world = new World(level, design);
  while (world.status === 'running' && world.time < 90) world.step();
  return { world, port, verdict: port.verdict(world, design.members) };
}

describe('the plan of a manoeuvre', () => {
  const port = planned(level.solution);
  const plan = port.plan.value;

  it('puts the orders, the boat and the vehicles on one scale of time', () => {
    expect(plan.movers.length).toBe(1);
    const mover = plan.movers[0];
    expect(mover.orders.map((o) => o.open)).toEqual([true, false]);
    expect(mover.orders[0].t).toBeCloseTo(5.9, 6);
    expect(mover.orders[1].t).toBeCloseTo(17.6, 6);
    expect(mover.driven).toBe(true);
    expect(mover.stroke).toBe(2);
    // Its lock lets go, then its piston makes its stroke.
    expect(mover.opens).toBeCloseTo(LOCK_TIME + travelTime(2, true), 6);
    expect(mover.closes).toBeCloseTo(travelTime(2, false), 6);
    expect(mover.jam).toBeNull();
    expect(plan.boats).toHaveLength(1);
    expect(plan.boats[0].enter).toBeCloseTo(14.2, 6);
    expect(plan.boats[0].leave).toBeCloseTo(14.2 + 11 / 3.5, 6);
    expect(plan.vehicles.map((v) => v.type)).toEqual(['car', 'van']);
    expect(plan.vehicles[0].depart).toBeCloseTo(1.4, 6);
    expect(plan.vehicles[1].depart).toBeCloseTo(17, 6);
    // The whole of it fits on the plan, with a second and a half to spare.
    for (const v of plan.vehicles) expect(plan.end).toBeGreaterThan(v.arrive + 1.4);
  });

  it('shows the bridge closed, then opening, open, closing, and closed again', () => {
    const { spans, opens, closes } = plan.movers[0];
    expect(opennessAt(spans, 3)).toBe(0);
    // While its lock lets go it does not move, and is no longer shut.
    expect(opennessAt(spans, 5.9 + LOCK_TIME / 2)).toBeGreaterThan(0);
    expect(opennessAt(spans, 5.9 + LOCK_TIME / 2)).toBeLessThan(0.01);
    expect(opennessAt(spans, 5.9 + LOCK_TIME + (opens - LOCK_TIME) / 2)).toBeCloseTo(0.5, 2);
    expect(opennessAt(spans, 5.9 + opens + 0.01)).toBeCloseTo(1, 6);
    expect(opennessAt(spans, 17)).toBeCloseTo(1, 6);
    expect(opennessAt(spans, 17.6 + closes / 2)).toBeCloseTo(0.5, 2);
    expect(opennessAt(spans, 17.6 + closes + 0.01)).toBeCloseTo(0, 6);
    expect(opennessAt(spans, 30)).toBeCloseTo(0, 6);
  });

  it('finds nothing to object to in the reference bridge', () => {
    expect(plan.boats[0].clash).toBe(false);
    for (const v of plan.vehicles) for (const w of v.on) expect(w.clash).toBe(false);
    // The boat goes through the stretch that moves, wide open by then; closed, that stretch is in its way.
    expect(plan.boats[0].mover).toBe(0);
    expect(port.stateFor(port.passages[0])).toBe('open');
    expect(port.closedGaps[0].gap).toBeLessThan(0);
    expect(port.openGaps![0].gap).toBeGreaterThan(0.9);
  });

  it('says when each vehicle is on the moving bridge, as the test then has it', () => {
    const world = new World(level, level.solution);
    const zone = level.movers![0];
    const real: { t0: number; t1: number }[] = world.vehicles.map(() => ({ t0: -1, t1: -1 }));
    while (world.status === 'running' && world.time < 60) {
      world.step();
      world.vehicles.forEach((v, i) => {
        const on = v.x + v.spec.length / 2 > zone.x1 && v.x - v.spec.length / 2 < zone.x2;
        if (on && real[i].t0 < 0) real[i].t0 = world.time;
        if (!on && real[i].t0 >= 0 && real[i].t1 < 0) real[i].t1 = world.time;
      });
    }
    expect(world.status).toBe('success');
    plan.vehicles.forEach((v, i) => {
      expect(v.on).toHaveLength(1);
      expect(Math.abs(v.on[0].t0 - real[i].t0), `vehicle ${i} comes on`).toBeLessThan(0.15);
      expect(Math.abs(v.on[0].t1 - real[i].t1), `vehicle ${i} goes off`).toBeLessThan(0.15);
    });
  });

  it('says when the bridge is open and closed, as the test then has it', () => {
    const world = new World(level, level.solution);
    const pistons = world.hydraulics!;
    let out = -1;
    let home = -1;
    while (world.status === 'running' && world.time < 60) {
      world.step();
      if (out < 0 && pistons.movers[0].out) out = world.time;
      if (out >= 0 && home < 0 && world.time > 19 && pistons.movers[0].home) home = world.time;
    }
    const mover = plan.movers[0];
    expect(Math.abs(out - (5.9 + mover.opens))).toBeLessThan(0.1);
    expect(Math.abs(home - (17.6 + mover.closes))).toBeLessThan(0.1);
    // The lock has caught by the time the plan calls the bridge closed: never later.
    const closed = pistons.log.find((o) => !o.open)!;
    expect(closed.done).toBeGreaterThan(17.6);
    expect(closed.done).toBeLessThanOrEqual(17.6 + mover.closes + 0.05);
  });
});

describe('the plan in words', () => {
  const written = (lines: ReturnType<typeof planLines>) => {
    for (const line of lines) {
      for (const text of [line.title, line.text]) {
        expect(text.length).toBeGreaterThan(8);
        expect(text).not.toMatch(/undefined|NaN|\[object/);
        // Typographic apostrophes, and no space lost before a full stop.
        expect(text).not.toContain("'");
        expect(text).not.toMatch(/ \./);
      }
      expect(line.text.endsWith('.')).toBe(true);
    }
    // In the order of their times.
    for (let i = 1; i < lines.length; i++) expect(lines[i].t).toBeGreaterThanOrEqual(lines[i - 1].t);
  };

  it('has a line for every order, every boat and every vehicle, in the order of their times', () => {
    const lines = planLines(planned(level.solution).plan.value);
    written(lines);
    expect(lines.map((l) => l.kind)).toEqual(['car', 'bridge', 'boat', 'car', 'bridge']);
    expect(lines.map((l) => l.title)).toEqual(['La voiture démarre, depuis la droite', 'Le pont s’ouvre', 'Le voilier arrive', 'La camionnette démarre', 'Le pont se referme']);
    expect(lines[0].text).toMatch(/^Sur le pont mobile de \d+,\d\u00a0s à \d+,\d\u00a0s\.$/);
    expect(lines[2].text).toMatch(/^Il franchit la ligne du pont de 14,2\u00a0s à 17,3\u00a0s\.$/);
    expect(lines.some((l) => l.bad)).toBe(false);
  });

  it('names each bridge by its number where a site has several, and every bridge a vehicle crosses, in the order it meets them', () => {
    const finale = LEVELS.find((l) => l.id === 'la-grande-passe')!;
    const plan = planned(finale.solution, finale).plan.value;
    expect(plan.movers).toHaveLength(2);
    const lines = planLines(plan);
    written(lines);
    expect(lines.some((l) => l.bad)).toBe(false);
    const said = (title: string) => lines.find((l) => l.title.startsWith(title))!.text;
    // The van comes from the left, the car and the truck from the right.
    expect(said('La camionnette démarre')).toMatch(/^Sur le pont 1 de .+ à .+, puis sur le pont 2 de .+ à .+\.$/);
    expect(said('La voiture démarre, depuis la droite')).toMatch(/^Sur le pont 2 de .+ à .+, puis sur le pont 1 de .+ à .+\.$/);
    expect(said('Le camion démarre, depuis la droite')).toMatch(/^Sur le pont 2 de .+ à .+, puis sur le pont 1 de .+ à .+\.$/);
    // Each boat with the bridge that opens for it; the barge goes where nothing moves, and is a she.
    expect(said('Le trois-mâts arrive')).toMatch(/^Il franchit la ligne du pont 1 de /);
    expect(said('Le chalutier arrive')).toMatch(/^Il franchit la ligne du pont 2 de /);
    expect(said('Le voilier s’en va')).toMatch(/^Il franchit la ligne du pont 2 de /);
    expect(said('La péniche arrive')).toMatch(/^Elle passe là où le pont ne bouge pas, de /);
    expect(lines.filter((l) => l.kind === 'bridge').map((l) => l.title)).toEqual(['Le pont 1 s’ouvre', 'Le pont 2 s’ouvre', 'Le pont 2 se referme', 'Le pont 1 se referme']);
  });

  it('speaks of winches where winches drive the bridge, and of a boat that goes under it while it is shut', () => {
    const goulet = LEVELS.find((l) => l.id === 'le-goulet')!;
    const plan = planned(goulet.solution, goulet).plan.value;
    expect(plan.movers[0].motor).toBe('winch');
    expect(plan.boats.map((b) => [b.type, b.under, b.clash])).toEqual([
      ['barge', true, false],
      ['coaster', false, false],
    ]);
    const lines = planLines(plan);
    written(lines);
    expect(lines.find((l) => l.title === 'Le pont s’ouvre')!.text).toMatch(/^Tes treuils mettent /);
    expect(lines.find((l) => l.title === 'La péniche arrive')!.text).toMatch(/^Elle passe sous le pont fermé, de /);
    expect(lines.find((l) => l.title === 'Le caboteur arrive')!.text).toMatch(/^Il franchit la ligne du pont de /);
    // With nothing drawn yet to move it, the plan asks for what the site has to move it with; elsewhere, for a piston.
    const bare: Design = { members: goulet.solution.members.filter((m) => m.mat !== 'winch'), floats: [], locks: goulet.solution.locks };
    const idle = planLines(planned(bare, goulet).plan.value).filter((l) => l.kind === 'bridge');
    expect(idle.length).toBe(2);
    expect(idle.every((l) => l.bad && l.text === 'Rien ne le fait encore bouger : il lui faut un treuil.')).toBe(true);
    const still: Design = { members: level.solution.members.filter((m) => m.mat !== 'piston'), floats: [], locks: level.solution.locks };
    expect(planLines(planned(still).plan.value).find((l) => l.kind === 'bridge')!.text).toBe('Rien ne le fait encore bouger : il lui faut un vérin.');
    // A boat that has nothing to go under is no such boat: in the first level the yacht goes through an open bridge.
    expect(planned(level.solution).plan.value.boats.map((b) => b.under)).toEqual([false]);
  });

  it('says which bridge will not be shut for a vehicle that comes too soon', () => {
    const finale = LEVELS.find((l) => l.id === 'la-grande-passe')!;
    const sooner = (by: number): LevelDef => ({ ...finale, vehicles: finale.vehicles.map((v) => (v.type === 'truck' ? { ...v, delay: (v.delay ?? 0) - by } : v)) });
    const truck = (by: number) => planLines(planned(finale.solution, sooner(by)).plan.value).find((l) => l.title.startsWith('Le camion'))!;
    // Four seconds early it finds the second bridge still coming down; eight seconds early, both.
    expect(truck(4)).toMatchObject({ bad: true });
    expect(truck(4).text).toMatch(/ Le pont 2 ne sera pas fermé\.$/);
    expect(truck(8).text).toMatch(/ Ces ponts ne seront pas fermés\.$/);
    // On a site with one bridge, no number.
    const early: LevelDef = { ...level, vehicles: level.vehicles.map((v) => (v.type === 'van' ? { ...v, delay: (v.delay ?? 0) - 6 } : v)) };
    const van = planLines(planned(early.solution, early).plan.value).find((l) => l.title.startsWith('La camionnette'))!;
    expect(van.bad).toBe(true);
    expect(van.text).toMatch(/^Sur le pont mobile de .+ à .+\. Le pont ne sera pas fermé\.$/);
  });
});

describe('the plan before anything has been worked out', () => {
  it('already has its whole length, and every vehicle near its place', () => {
    const fresh = new Port(level);
    fresh.setDesign(level.solution);
    const guess = fresh.plan.value;
    const exact = planned(level.solution).plan.value;
    expect(fresh.settled).toBe(false);
    expect(Math.abs(guess.end - exact.end)).toBeLessThanOrEqual(2);
    guess.vehicles.forEach((v, i) => {
      expect(v.depart).toBeCloseTo(exact.vehicles[i].depart, 6);
      expect(Math.abs(v.arrive - exact.vehicles[i].arrive)).toBeLessThan(2);
      expect(v.on).toHaveLength(1);
      expect(Math.abs(v.on[0].t0 - exact.vehicles[i].on[0].t0)).toBeLessThan(1.5);
      expect(Math.abs(v.on[0].t1 - exact.vehicles[i].on[0].t1)).toBeLessThan(1.5);
    });
  });
});

describe('what the plan objects to', () => {
  it('a stroke too long to be back in time for the van', () => {
    const d = clone();
    piston(d).stroke = 2.3;
    const plan = planned(d).plan.value;
    expect(plan.movers[0].closes).toBeGreaterThan(travelTime(2, false) + 0.4);
    expect(plan.vehicles[1].on[0].clash).toBe(true);
    expect(plan.vehicles[0].on[0].clash).toBe(false);
    expect(plan.boats[0].clash).toBe(false);
  });

  it('a bridge that is held at both ends', () => {
    const d = clone();
    delete d.locks;
    const port = planned(d);
    expect(port.jam?.kind).toBe('held');
    expect(port.plan.value.movers[0].jam).not.toBeNull();
    expect(port.plan.value.boats[0].clash).toBe(true);
  });

  it('a bridge with nothing to move it: it says so, and shows no opening', () => {
    const d = clone();
    d.members = d.members.filter((m) => m.mat !== 'piston');
    const plan = planned(d).plan.value;
    expect(plan.movers[0].driven).toBe(false);
    expect(plan.movers[0].spans).toHaveLength(0);
    expect(plan.movers[0].orders).toHaveLength(2);
  });

  it('a stroke the linkage cannot make: the piston comes to its dead point', () => {
    const d = clone();
    piston(d).stroke = 3.3;
    const port = planned(d);
    expect(port.jam?.kind).toBe('dead');
    // With its base 4 m under the axis and its end 4 m along the leaf, the piston can reach 8 m at most: 2.34 m of stroke out of 3.3.
    expect(port.jam!.u).toBeGreaterThan(0.6);
    expect(port.jam!.u).toBeLessThan(0.8);
  });

  it('a bridge that opens, but not enough: the outline of the boat is still cut, and the plan of the open bridge shows where', () => {
    const d = clone();
    piston(d).stroke = 1;
    const port = planned(d);
    expect(port.jam).toBeNull();
    expect(port.plan.value.boats[0].clash).toBe(false);
    expect(port.openGaps![0].gap).toBeLessThan(0);
    port.setLook('open');
    for (let i = 0; i < 2000 && port.busy; i++) port.think(50, 1 / 60);
    const shown = port.gapFor(port.passages[0])!;
    expect(shown.gap).toBeLessThan(0);
    // Somewhere along the mast, above the water.
    expect(Math.abs(shown.x - 50)).toBeLessThan(2.5);
    expect(shown.y).toBeGreaterThan(-4);
  });
});

describe('the bridge shown open', () => {
  it('is the bridge with every piston at the end of its stroke, and goes back as it was drawn', () => {
    const port = planned(level.solution);
    expect(port.showing).toBeNull();
    port.setLook('open');
    for (let i = 0; i < 4000 && port.busy; i++) port.think(50, 1 / 60);
    const open = port.showing!;
    expect(open).not.toBeNull();
    const tip = open.nodeAt(54, 0, 1);
    // The leaf turns by 56° about (40, 0): its tip, 14 m out, ends up 11.6 m above the quay.
    expect(open.y[tip]).toBeGreaterThan(11.2);
    expect(open.y[tip]).toBeLessThan(12);
    expect(open.x[tip]).toBeGreaterThan(47.2);
    expect(open.x[tip]).toBeLessThan(48.4);
    expect(open.breaks).toHaveLength(0);
    port.setLook('closed');
    for (let i = 0; i < 4000 && port.busy; i++) port.think(50, 1 / 60);
    expect(port.showing).toBeNull();
  });

  it('follows the stroke as the player changes it, without starting again', () => {
    const port = planned(level.solution);
    port.setLook('open');
    for (let i = 0; i < 4000 && port.busy; i++) port.think(50, 1 / 60);
    const open = port.showing!;
    const tip = open.nodeAt(54, 0, 1);
    const before = open.y[tip];
    const d = clone();
    piston(d).stroke = 1.5;
    port.setDesign(d);
    expect(port.showing).toBe(open);
    for (let i = 0; i < 4000 && port.busy; i++) port.think(50, 1 / 60);
    expect(port.showing).toBe(open);
    expect(open.y[tip]).toBeLessThan(before - 1.5);
    expect(open.hydraulics!.pistons[0].u).toBeCloseTo(1, 6);
    expect(open.mL0[open.hydraulics!.pistons[0].member]).toBeCloseTo(Math.hypot(4, 4) + 1.5, 4);
    expect(port.plan.value.movers[0].stroke).toBe(1.5);
  });
});

describe('what the result sheet is told of a manoeuvre gone wrong', () => {
  const cases: { name: string; change: (d: Design) => void; fails: string; verdict: Partial<Record<string, unknown>> | null }[] = [
    { name: 'the reference bridge', change: () => {}, fails: '', verdict: null },
    {
      name: 'no lock: the bridge is held at both ends',
      change: (d) => delete d.locks,
      fails: 'boat',
      verdict: { kind: 'crash', boat: 'yacht', bridge: 'opening', cause: 'held' },
    },
    {
      // What is left of it has sunk by the time the yacht comes; the van then finds no road.
      name: 'no piston: the leaf drops when its lock lets go',
      change: (d) => (d.members = d.members.filter((m) => m.mat !== 'piston')),
      fails: 'water',
      verdict: { kind: 'gap', vehicle: 'van', cause: 'dropped' },
    },
    {
      name: 'neither piston nor lock: the bridge stays shut',
      change: (d) => {
        d.members = d.members.filter((m) => m.mat !== 'piston');
        delete d.locks;
      },
      fails: 'boat',
      verdict: { kind: 'crash', bridge: 'closed', cause: 'idle', into: 'road' },
    },
    {
      name: 'a piston left with the stroke it is drawn with: open, and still in the way',
      change: (d) => (piston(d).stroke = defaultStroke(Math.hypot(4, 4))),
      fails: 'boat',
      verdict: { kind: 'crash', bridge: 'open', cause: null, progress: 1 },
    },
    {
      name: 'a stroke of 1 m: open, and still in the way',
      change: (d) => (piston(d).stroke = 1),
      fails: 'boat',
      verdict: { kind: 'crash', bridge: 'open', cause: null, progress: 1 },
    },
    {
      name: 'a stroke of 3.3 m: the piston reaches its dead point and tears the leaf',
      change: (d) => (piston(d).stroke = 3.3),
      fails: 'stuck',
      verdict: { kind: 'manoeuvre', cause: 'dead', during: 'opening' },
    },
    {
      // The plan says so: closing takes longer than the van leaves it. And so near its dead point the piston strains to start it back.
      name: 'a stroke of 2.3 m: so far open that it is not back in time, and the van finds it on its way',
      change: (d) => (piston(d).stroke = 2.3),
      fails: 'stuck',
      verdict: { kind: 'gap', vehicle: 'van', cause: 'stall' },
    },
    {
      name: 'a piston that shortens: it pulls the leaf down towards the water, and the yacht finds it there',
      change: (d) => (piston(d).stroke = -1),
      fails: 'boat',
      verdict: { kind: 'crash', bridge: 'open', cause: 'down' },
    },
    {
      name: 'a leaf without its top chord: it gives way under the car, as any bridge would',
      change: (d) => (d.members = d.members.filter((m) => !(m.mat === 'wood' && m.y1 === 2 && m.y2 === 2 && m.x1 >= 40))),
      fails: 'water',
      verdict: null,
    },
  ];

  for (const c of cases) {
    it(c.name, () => {
      const d = clone();
      c.change(d);
      const { world, verdict } = tested(d);
      expect(world.failReason ?? '').toBe(c.fails);
      if (c.verdict === null) {
        expect(verdict).toBeNull();
        return;
      }
      expect(verdict).toMatchObject(c.verdict);
      // And the sheet has a title, a sentence, a reason and something to try, all of them written out.
      const said = portFailure(verdict!, level, world.failReason ?? 'fall');
      for (const text of [said.title, said.text, said.why, said.tip]) {
        expect(text.length).toBeGreaterThan(8);
        expect(text).not.toMatch(/undefined|NaN|\[object/);
        // Typographic apostrophes, and no space lost before a full stop.
        expect(text).not.toContain("'");
        expect(text).not.toMatch(/ \./);
      }
      expect(said.text.endsWith('.')).toBe(true);
    });
  }

  it('a van that finds the bridge still coming down is told so', () => {
    // The same site with the van sent off six seconds early: it runs into a leaf that still stands at forty degrees.
    const early: LevelDef = { ...level, vehicles: level.vehicles.map((v) => (v.type === 'van' ? { ...v, delay: (v.delay ?? 0) - 6 } : v)) };
    const port = new Port(early);
    port.setDesign(early.solution);
    const world = new World(early, early.solution);
    while (world.status === 'running' && world.time < 90) world.step();
    expect(world.status).toBe('failed');
    const verdict = port.verdict(world, early.solution.members);
    expect(verdict).toMatchObject({ kind: 'gap', vehicle: 'van', bridge: 'closing' });
    const plan = planned(early.solution, early).plan.value;
    expect(plan.vehicles[1].on[0].clash).toBe(true);
    expect(portFailure(verdict!, early, world.failReason!).title).toBe('Le pont n’était pas fermé');
  });
});
