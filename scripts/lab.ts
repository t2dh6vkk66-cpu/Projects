/**
 * Scratch bench for trying bridges from the command line:
 *   npx tsx scripts/lab.ts
 */
import { Blueprint } from '../src/sim/design';
import { runDesign } from '../src/sim/run';
import type { Design, LevelSim, Vec2, VehicleSpawn } from '../src/sim/types';

export function gap(span: number, depth: number, vehicles: VehicleSpawn[], extraAnchors: Vec2[] = [], extra: Partial<LevelSim> = {}): LevelSim {
  return {
    terrain: [
      [
        { x: -40, y: 0 },
        { x: 0, y: 0 },
        { x: 0, y: -depth },
        { x: -40, y: -depth },
      ],
      [
        { x: span, y: 0 },
        { x: span + 40, y: 0 },
        { x: span + 40, y: -depth },
        { x: span, y: -depth },
      ],
    ],
    anchors: [{ x: 0, y: 0 }, { x: span, y: 0 }, ...extraAnchors],
    vehicles,
    bounds: { minX: -40, maxX: span + 40, minY: -depth, maxY: 15 },
    ...extra,
  };
}

export function report(name: string, level: LevelSim, design: Design, top = 6): void {
  const t0 = performance.now();
  const r = runDesign(level, design, 60);
  const ms = performance.now() - t0;
  const all = [...(level.preset ?? []), ...design.members];
  const ranked = r.peaks
    .map((p, i) => ({ p, m: all[i] }))
    .sort((a, b) => b.p - a.p)
    .slice(0, top)
    .map(({ p, m }) => `${m.mat[0]}(${m.x1},${m.y1}>${m.x2},${m.y2})=${(p * 100).toFixed(0)}%`)
    .join(' ');
  const breaks = r.breaks
    .slice(0, 4)
    .map((b) => {
      const m = all[b.source];
      return `${m.mat[0]}(${m.x1},${m.y1}>${m.x2},${m.y2}) ${b.mode} @${b.t.toFixed(2)}s`;
    })
    .join('; ');
  const perStep = (ms * 1000) / r.world.steps;
  console.log(
    `${name}: ${r.status}${r.failReason ? ' (' + r.failReason + ')' : ''} t=${r.time.toFixed(1)}s cost=${r.cost}€ peak=${(r.peakUtil * 100).toFixed(0)}% ` +
      `[${perStep.toFixed(1)} µs/step]\n   top: ${ranked}${breaks ? '\n   breaks(' + r.breaks.length + '): ' + breaks : ''}`,
  );
}

const isMain = process.argv[1]?.endsWith('lab.ts');
if (isMain) {
  const car: VehicleSpawn[] = [{ type: 'car', x: -6, goalX: 0 }];
  const withGoal = (span: number, v: VehicleSpawn[]) => v.map((s) => ({ ...s, goalX: span + 6 }));

  report('4 m bare road, car', gap(4, 10, withGoal(4, car)), new Blueprint().road(0, 0, 4, 0).build());
  report('6 m bare road, car', gap(6, 10, withGoal(6, car)), new Blueprint().road(0, 0, 6, 0).build());
  report('8 m bare road, car', gap(8, 10, withGoal(8, car)), new Blueprint().road(0, 0, 8, 0).build());
  report('8 m bare road, scooter', gap(8, 10, [{ type: 'scooter', x: -6, goalX: 14 }]), new Blueprint().road(0, 0, 8, 0).build());

  const struts = new Blueprint().road(0, 0, 6, 0).wood([0, -2], [2, 0]).wood([6, -2], [4, 0]).build();
  report('6 m two struts, car', gap(6, 10, withGoal(6, car), [{ x: 0, y: -2 }, { x: 6, y: -2 }]), struts);

  const through = new Blueprint()
    .road(0, 0, 8, 0)
    .wood([0, 0], [2, 2], [4, 2], [6, 2], [8, 0])
    .wood([2, 0], [2, 2])
    .wood([4, 0], [4, 2])
    .wood([6, 0], [6, 2])
    .wood([2, 2], [4, 0], [6, 2])
    .build();
  report('8 m through truss, car', gap(8, 10, withGoal(8, car)), through);
  report('8 m through truss, van', gap(8, 10, [{ type: 'van', x: -6, goalX: 14 }]), through);
  report('8 m through truss, truck', gap(8, 10, [{ type: 'truck', x: -8, goalX: 16 }]), through);

  const big = new Blueprint().road(0, 0, 24, 0);
  for (let x = 0; x < 24; x += 2) big.steel([x, 0], [x + 1, -2], [x + 2, 0]);
  big.steel([1, -2], [23, -2]);
  const deep = new Blueprint().road(0, 0, 24, 0);
  for (let x = 0; x < 24; x += 4) deep.steel([x, 0], [x + 2, -3], [x + 4, 0]).steel([x + 2, 0], [x + 2, -3]);
  deep.steel([2, -3], [22, -3]);
  report('24 m steel deep truss, truck', gap(24, 20, [{ type: 'truck', x: -8, goalX: 32 }]), deep.build());
  const woodBig = new Blueprint().road(0, 0, 16, 0);
  for (let x = 0; x < 16; x += 2) woodBig.wood([x, 0], [x + 1, -2], [x + 2, 0]);
  woodBig.wood([1, -2], [15, -2]);
  report('16 m wood warren under deck, car', gap(16, 20, [{ type: 'car', x: -8, goalX: 24 }]), woodBig.build());
  report('16 m wood warren under deck, van', gap(16, 20, [{ type: 'van', x: -8, goalX: 24 }]), woodBig.build());
  report('24 m steel warren under deck, truck', gap(24, 20, [{ type: 'truck', x: -8, goalX: 32 }]), big.build());
  report('24 m steel warren under deck, bus+car', gap(24, 20, [{ type: 'bus', x: -8, goalX: 34 }, { type: 'car', x: -18, goalX: 30 }]), big.build());
}
