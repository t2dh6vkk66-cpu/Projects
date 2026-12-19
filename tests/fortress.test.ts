import { describe, expect, it } from 'vitest';
import type { LevelDef } from '../src/data/level-types';
import { LEVELS } from '../src/data/levels';
import { firstHit } from '../src/sim/forecast';
import { runDesign } from '../src/sim/run';
import { Terrain } from '../src/sim/terrain';
import type { DesignMember, SimEvent } from '../src/sim/types';
import { VEHICLE_SPECS, vehicleMass } from '../src/sim/vehicles';
import { SETTLE_TIME, World } from '../src/sim/world';
import { emptyLevel } from './helpers';

const level = (id: string): LevelDef => LEVELS.find((l) => l.id === id)!;
const play = (l: LevelDef, members: DesignMember[]) => runDesign(l, { members, floats: [] }, 80);
const cablePeak = (l: LevelDef, members: DesignMember[]) => {
  const peaks = play(l, members).peaks;
  return Math.max(...peaks.filter((_, i) => members[i].mat === 'cable'));
};

describe('the fortress', () => {
  describe('le-premier-boulet: the shock', () => {
    const l = level('le-premier-boulet');
    const bridge = l.solution.members;
    const calm: LevelDef = { ...l, attacks: undefined };
    const post = (m: DesignMember) => m.mat === 'steel' && m.x1 === 40 && m.x2 === 40;
    const leg = (m: DesignMember) => m.mat === 'steel' && !post(m);

    it('is a road of 70 m that climbs 12 m to the gate, over a stream and then a ravine of 40 m', () => {
      const decks = bridge.filter((m) => m.mat === 'road');
      expect(Math.max(...decks.map((m) => Math.max(m.x1, m.x2))) - Math.min(...decks.map((m) => Math.min(m.x1, m.x2)))).toBe(70);
      expect(decks.filter((m) => Math.min(m.x1, m.x2) >= 30).length).toBe(20);
      const heights = l.course!.map(([, y]) => y);
      expect(heights[heights.length - 1] - heights[0]).toBe(12);
      // It never comes down: each stretch of the course climbs or runs level.
      for (let k = 1; k < heights.length; k++) expect(heights[k]).toBeGreaterThanOrEqual(heights[k - 1]);
    });

    it('holds with a steel post under the first boulder and two steel legs under the second', () => {
      expect(bridge.filter(post).length).toBe(1);
      expect(bridge.filter(leg).length).toBe(2);
      const r = play(l, bridge);
      expect(r.status).toBe('success');
      expect(r.breaks.length).toBe(0);
    });

    it('loses its post to the first boulder if that post is of wood: three and a half metres of it buckle', () => {
      const r = play(
        l,
        bridge.map((m) => (post(m) ? { ...m, mat: 'wood' as const } : m)),
      );
      expect(r.status).toBe('failed');
      expect(r.breaks[0].mode).toBe('buckling');
      expect(r.breaks[0].blow).toBe(true);
    });

    it('carries both carts without the two legs, as long as nothing is thrown at it', () => {
      const r = play(
        calm,
        bridge.filter((m) => !leg(m)),
      );
      expect(r.status).toBe('success');
      expect(r.breaks.length).toBe(0);
    });

    it('is brought down by the second boulder without them: the blow has no direct way to the rock', () => {
      const r = play(
        l,
        bridge.filter((m) => !leg(m)),
      );
      expect(r.status).toBe('failed');
      expect(r.breaks[0].blow).toBe(true);
      // Not before the second boulder: the first one found its post.
      expect(r.breaks[0].t).toBeGreaterThan(SETTLE_TIME + l.attacks![1].time + 2);
    });
  });

  describe('le-bouclier: stopping gently', () => {
    const l = level('le-bouclier');
    const bridge = l.solution.members;

    it('loses the wagon to the boulder when nothing is hung between the towers', () => {
      const r = play(
        l,
        bridge.filter((m) => m.mat !== 'cable'),
      );
      expect(r.status).toBe('failed');
      expect(r.world.failReason).toBe('struck');
      expect(r.breaks.length).toBe(0);
    });

    it('catches the boulder in its net, and keeps it there', () => {
      const r = play(l, bridge);
      expect(r.status).toBe('success');
      expect(r.breaks.length).toBe(0);
      const boulder = r.world.projectiles!.list[0];
      expect(boulder.y).toBeGreaterThan(4);
      expect(Math.hypot(boulder.vx, boulder.vy)).toBeLessThan(1.5);
    });

    it('asks much more of a net drawn straight from tower to tower than of one that hangs', () => {
      const taut = bridge.filter((m) => m.mat !== 'cable');
      const xs = [-2, 5, 12, 19, 26];
      const line = (x: number) => Math.round((8 + (x + 2) / 14) * 2) / 2;
      for (let i = 0; i < 4; i++) taut.push({ mat: 'cable', x1: xs[i], y1: line(xs[i]), x2: xs[i + 1], y2: line(xs[i + 1]) });
      expect(cablePeak(l, taut)).toBeGreaterThan(1.4 * cablePeak(l, bridge));
    });
  });

  describe('tir-croise: two paths', () => {
    const l = level('tir-croise');
    const bridge = l.solution.members;
    const calm: LevelDef = { ...l, attacks: undefined };
    /** The stays that come down on the joints the boulders land on, 6 m from each bank. */
    const struck = (m: DesignMember) => m.mat === 'cable' && [m.x1, m.x2].some((x) => x === 6 || x === 46);
    const spare = (m: DesignMember) => m.mat === 'cable' && [m.x1, m.x2].some((x) => x === 10 || x === 42);

    it('is a road of 96 m that dives 5 m into a valley and climbs 5 m out of it, over 52 m of bridge', () => {
      const decks = bridge.filter((m) => m.mat === 'road');
      expect(Math.max(...decks.map((m) => Math.max(m.x1, m.x2))) - Math.min(...decks.map((m) => Math.min(m.x1, m.x2)))).toBe(52);
      const heights = l.course!.map(([, y]) => y);
      expect(heights[0] - Math.min(...heights)).toBe(5);
      expect(heights[heights.length - 1] - Math.min(...heights)).toBe(5);
      const [first] = l.course!.filter(([, y], k, all) => k + 1 < all.length && all[k + 1][1] < y);
      const [last] = l.course!.filter(([, y], k, all) => k > 0 && all[k - 1][1] < y).slice(-1);
      expect(last[0] - first[0]).toBe(96);
    });

    it('carries the three riders on its girder alone: their weight is not what it is built for', () => {
      const r = play(
        calm,
        bridge.filter((m) => m.mat !== 'cable'),
      );
      expect(r.status).toBe('success');
      expect(r.breaks.length).toBe(0);
    });

    it('falls to the first boulder when it stands on its girder alone', () => {
      const r = play(
        l,
        bridge.filter((m) => m.mat !== 'cable'),
      );
      expect(r.status).toBe('failed');
      expect(r.breaks[0].blow).toBe(true);
    });

    it('falls when it hangs from its stays alone', () => {
      const r = play(
        l,
        bridge.filter((m) => m.mat !== 'wood'),
      );
      expect(r.status).toBe('failed');
    });

    it('holds with both: where a boulder lands, the blow has the stay and the girder to go by', () => {
      const whole = play(l, bridge);
      expect(whole.status).toBe('success');
      expect(whole.breaks.length).toBe(0);
    });

    it('needs the stay that comes down where the boulder lands, and can do without its neighbour', () => {
      expect(bridge.filter(struck).length).toBe(2);
      expect(bridge.filter(spare).length).toBe(2);
      const without = play(
        l,
        bridge.filter((m) => !struck(m)),
      );
      expect(without.status).toBe('failed');
      expect(without.breaks[0].blow).toBe(true);
      const lighter = play(
        l,
        bridge.filter((m) => !spare(m)),
      );
      expect(lighter.status).toBe('success');
      expect(lighter.breaks.length).toBe(0);
    });
  });

  describe('le-siege: a long road, three bridges', () => {
    const l = level('le-siege');
    const bridge = l.solution.members;
    const onRavine = (m: DesignMember) => Math.max(m.x1, m.x2) <= 20;
    const onLast = (m: DesignMember) => Math.min(m.x1, m.x2) >= 58;

    it('is a road of more than 70 m over three gaps, which climbs, comes down and climbs again', () => {
      const decks = bridge.filter((m) => m.mat === 'road');
      const from = Math.min(...decks.map((m) => Math.min(m.x1, m.x2)));
      const to = Math.max(...decks.map((m) => Math.max(m.x1, m.x2)));
      expect(to - from).toBeGreaterThan(70);
      const heights = decks.map((m) => Math.max(m.y1, m.y2));
      expect(Math.max(...heights) - Math.min(...decks.map((m) => Math.min(m.y1, m.y2)))).toBeGreaterThanOrEqual(4);
      // Three stretches of deck, with ground between them.
      const starts = decks.filter((m) => !decks.some((o) => Math.max(o.x1, o.x2) === Math.min(m.x1, m.x2)));
      expect(starts.length).toBe(3);
      expect(heights.length).toBeGreaterThan(25);
    });

    it('takes the convoy to the gate through four boulders, one of them caught in the net', () => {
      const r = play(l, bridge);
      expect(r.status).toBe('success');
      expect(r.breaks.length).toBe(0);
      const boulders = r.world.projectiles!.list;
      expect(boulders.length).toBe(4);
      expect(boulders.every((p) => !p.live)).toBe(true);
      expect(boulders[2].y).toBeGreaterThan(3);
    });

    it('cannot cross the ravine on a wooden girder alone, nor on four stays alone', () => {
      const girder = play(
        l,
        bridge.filter((m) => !(onRavine(m) && m.mat === 'cable')),
      );
      expect(girder.status).toBe('failed');
      expect(girder.breaks[0].blow).toBe(false);
      const stays = play(
        l,
        bridge.filter((m) => !(onRavine(m) && m.mat === 'wood')),
      );
      expect(stays.status).toBe('failed');
    });

    it('loses the ox-cart to the third boulder without the net', () => {
      const r = play(
        l,
        bridge.filter((m) => !(m.mat === 'cable' && !onRavine(m))),
      );
      expect(r.status).toBe('failed');
      expect(r.world.failReason).toBe('struck');
    });

    it('loses its last bridge to the first boulder if that bridge is of wood', () => {
      const prop = (m: DesignMember) => [m.y1, m.y2].includes(-4) || (m.x1 === 78 && m.y1 === -2) || (m.x2 === 78 && m.y2 === -2);
      const r = play(
        l,
        bridge.map((m) => (m.mat === 'steel' && onLast(m) && !prop(m) ? { ...m, mat: 'wood' as const } : m)),
      );
      expect(r.status).toBe('failed');
      expect(r.breaks[0].blow).toBe(true);
    });
  });

  describe('what the plan shows of each boulder', () => {
    for (const id of ['le-premier-boulet', 'le-bouclier', 'tir-croise', 'le-siege']) {
      it(`is where and when it first strikes in ${id}`, () => {
        const l = level(id);
        const world = new World(l, l.solution);
        const first = new Map<number, Extract<SimEvent, { type: 'strike' }>>();
        while (world.status === 'running' && world.time < 80) {
          world.step();
          for (const e of world.events) if (e.type === 'strike' && !first.has(e.shot)) first.set(e.shot, e);
          world.events.length = 0;
        }
        const terrain = new Terrain(l.terrain);
        l.attacks!.forEach((attack, i) => {
          const seen = firstHit(attack, l.gravity ?? 9.81, terrain, l.solution.members, l.water);
          const struck = first.get(i)!;
          expect(struck, `boulder ${i}`).toBeDefined();
          expect(seen.on).toBe('bridge');
          // The plan follows the flight over the bridge at rest; under its own weight and the convoy's it sits a little lower.
          expect(Math.abs(SETTLE_TIME + attack.time + seen.flight - struck.t)).toBeLessThan(0.12);
          expect(Math.hypot(seen.px - struck.x, seen.py - struck.y)).toBeLessThan(0.8);
        });
      });
    }
  });

  describe('its vehicles', () => {
    for (const id of ['rider', 'cart', 'wagon', 'oxcart'] as const) {
      it(`${id}: stands level on all its feet and wheels, which carry its weight between them`, () => {
        const spec = VEHICLE_SPECS[id];
        const ground = [
          [
            { x: -60, y: 0 },
            { x: 60, y: 0 },
            { x: 60, y: -20 },
            { x: -60, y: -20 },
          ],
        ];
        const world = new World(emptyLevel([], { terrain: ground, vehicles: [{ type: id, x: 0, goalX: 500 }] }), { members: [], floats: [] });
        while (world.time < SETTLE_TIME - 0.05) world.step();
        const v = world.vehicles[0];
        let carried = 0;
        for (let i = 0; i < v.n; i++) {
          expect(v.wLoad[i]).toBeGreaterThan(0.1 * vehicleMass(spec) * 9.81);
          carried += v.wLoad[i];
        }
        expect(carried / (vehicleMass(spec) * 9.81)).toBeCloseTo(1, 1);
        expect(Math.abs(v.angle)).toBeLessThan(0.03);
      });
    }

    it('keeps the ox-cart the heaviest of them, a load of the order of the lorry', () => {
      expect(vehicleMass(VEHICLE_SPECS.oxcart)).toBeGreaterThan(8000);
      expect(vehicleMass(VEHICLE_SPECS.oxcart)).toBeLessThan(vehicleMass(VEHICLE_SPECS.truck));
      expect(vehicleMass(VEHICLE_SPECS.wagon)).toBeGreaterThan(vehicleMass(VEHICLE_SPECS.cart));
      expect(vehicleMass(VEHICLE_SPECS.cart)).toBeGreaterThan(vehicleMass(VEHICLE_SPECS.rider));
    });
  });
});
