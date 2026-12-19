import type { VehicleId, VehicleSpawn } from '../sim/types';
import { VEHICLE_SPECS } from '../sim/vehicles';
import { ground, mesa, points, viewBox, type GroundStyle, type LevelDef, type ThemeId } from './level-types';
import { pier, quay } from './levels-city';
import { sky, type Conditions, type WeatherKind } from './weather';

export type SiteId = 'ravin' | 'canyon' | 'fleuve' | 'ville';

/** What the player chooses in the free-play workshop. */
export interface SandboxConfig {
  site: SiteId;
  /** Distance between the banks, m. */
  span: number;
  /** How much higher the far bank is than the near one, m. */
  rise: number;
  weather: WeatherKind;
  vehicles: VehicleId[];
}

export const SANDBOX_DEFAULT: SandboxConfig = { site: 'ravin', span: 12, rise: 0, weather: 'clear', vehicles: ['car'] };

export const SITES: { id: SiteId; name: string; blurb: string; theme: ThemeId }[] = [
  { id: 'ravin', name: 'Le ravin', blurb: 'Des ancrages dans les parois, un piton rocheux au milieu des grandes portées.', theme: 'meadow' },
  { id: 'canyon', name: 'Le canyon', blurb: 'Un gouffre sans fond, et des ancrages en haut des falaises pour les câbles.', theme: 'canyon' },
  { id: 'fleuve', name: 'Le fleuve', blurb: 'De l’eau d’une rive à l’autre : c’est le domaine des flotteurs.', theme: 'river' },
  { id: 'ville', name: 'La ville', blurb: 'Deux quais de pierre au-dessus d’une rue, et des piles de maçonnerie sous les grandes portées.', theme: 'city' },
];

export const SANDBOX_WEATHERS: WeatherKind[] = ['clear', 'wind', 'rain', 'storm', 'snow'];
export const SANDBOX_VEHICLES: VehicleId[] = ['scooter', 'car', 'van', 'truck', 'bus'];
export const SPAN_MIN = 8;
export const SPAN_MAX = 40;
export const RISE_MAX = 4;

/** The highest far bank a span allows: the road between the two must stay gentler than one in six. */
export function maxRise(span: number): number {
  return Math.min(RISE_MAX, Math.floor(span / 6));
}

function conditions(kind: WeatherKind): Conditions {
  switch (kind) {
    case 'wind':
      return sky.wind(24);
    case 'rain':
      return sky.rain(7);
    case 'storm':
      return sky.storm(26);
    case 'snow':
      return sky.snow(250);
    case 'cloudy':
      return sky.cloudy();
    default:
      return sky.clear();
  }
}

/** Makes a config safe to use, whatever was stored. */
export function cleanConfig(c: Partial<SandboxConfig> | undefined): SandboxConfig {
  const site = SITES.some((s) => s.id === c?.site) ? c!.site! : SANDBOX_DEFAULT.site;
  const span = Math.min(SPAN_MAX, Math.max(SPAN_MIN, Math.round((c?.span ?? SANDBOX_DEFAULT.span) / 2) * 2));
  const asked = Number.isFinite(c?.rise) ? Math.round(c!.rise!) : 0;
  const rise = Math.min(maxRise(span), Math.max(0, asked));
  const weather = SANDBOX_WEATHERS.includes(c?.weather as WeatherKind) ? c!.weather! : 'clear';
  const vehicles = SANDBOX_VEHICLES.filter((v) => c?.vehicles?.includes(v));
  return { site, span, rise, weather, vehicles: vehicles.length ? vehicles : ['car'] };
}

/** Builds the level the workshop's settings describe. */
export function sandboxLevel(input: Omit<SandboxConfig, 'rise'> & { rise?: number }): LevelDef {
  const cfg = cleanConfig(input);
  const { span, rise } = cfg;
  const mid = span / 2;
  const site = SITES.find((s) => s.id === cfg.site)!;
  const weather = conditions(cfg.weather);
  const rough = cfg.weather === 'storm' || cfg.weather === 'wind';

  // The convoy: the lightest vehicle leads, the others queue behind it. Each
  // one has arrived once it is wholly past the finish line, 5 m beyond the bridge.
  const vehicles: VehicleSpawn[] = [];
  let x = -2;
  cfg.vehicles.forEach((type, i) => {
    const length = VEHICLE_SPECS[type].length;
    x -= length / 2;
    vehicles.push({ type, x: Math.round(x * 10) / 10, goalX: span + 5 + length / 2, delay: i * 0.5 });
    x -= length / 2 + 3;
  });

  const base = {
    id: `atelier-${cfg.site}-${span}` + (rise ? `-${rise}` : ''),
    world: 0,
    name: 'Atelier libre',
    concept: `${site.name} · ${span} m` + (rise ? ` · +${rise} m` : ''),
    brief: '',
    vehicles,
    bounds: { minX: -100, maxX: 140, minY: -40, maxY: 40 },
    axis: mid,
    finish: span + 5,
    budget: 0,
    expertBudget: 0,
    hints: [],
    solution: { members: [], floats: [] },
    sandbox: true,
    theme: site.theme,
    ...weather,
  } satisfies Partial<LevelDef>;

  if (cfg.site === 'canyon') {
    return {
      ...base,
      terrain: [ground([0, 0], [0, -5], [0.6, -10], [0, -34], [span, -34], [span - 0.6, -10 + rise], [span, -5 + rise], [span, rise])],
      backdrop: [mesa('left', 0), mesa('right', span).map((p) => ({ x: p.x, y: p.y + rise }))],
      anchors: points([0, 0], [span, rise], [-1, 5], [span + 1, 5 + rise], [0, -4], [span, -4 + rise]),
      view: viewBox(-7, span + 7, -6, 8 + rise),
      materials: ['road', 'wood', 'steel', 'cable'],
    };
  }

  if (cfg.site === 'fleuve') {
    const island = span >= 18;
    const bed: [number, number][] = island
      ? [
          [0, 0],
          [0, -2],
          [2, -7],
          [mid - 2.5, -7],
          [mid - 1, -1],
          [mid + 1, -1],
          [mid + 2.5, -7],
          [span - 2, -7],
          [span, -2],
          [span, rise],
        ]
      : [
          [0, 0],
          [0, -2],
          [2, -7],
          [span - 2, -7],
          [span, -2],
          [span, rise],
        ];
    return {
      ...base,
      terrain: [ground(...bed)],
      anchors: island ? points([0, 0], [span, rise], [mid, -1]) : points([0, 0], [span, rise]),
      view: viewBox(-7, span + 7, -5, 6 + rise),
      water: { level: -1.8, waveAmp: rough ? 0.3 : cfg.weather === 'rain' ? 0.15 : 0.05, waveLength: 10, wavePeriod: 3.2 },
      materials: ['road', 'wood', 'steel', 'cable'],
      floats: true,
    };
  }

  if (cfg.site === 'ville') {
    // A street eight metres below the quays, and stone piers under the long spans: one in the middle, or two at the thirds.
    const at = span >= 30 ? [2 * Math.round(span / 6), span - 2 * Math.round(span / 6)] : span >= 16 ? [2 * Math.round(mid / 2)] : [];
    const styles: GroundStyle[] = ['masonry', 'masonry', 'earth', ...at.map((): GroundStyle => 'masonry')];
    return {
      ...base,
      terrain: [quay(0, 0, 'left'), quay(span, rise, 'right'), points([0, -8], [span, -8], [span, -80], [0, -80]), ...at.map((x) => pier(x - 1, x + 1, -3, -8))],
      groundStyles: styles,
      openGap: true,
      anchors: points([0, 0], [span, rise], [0, -3], [span, rise - 3], ...at.map((x): [number, number] => [x, -3])),
      view: viewBox(-7, span + 7, -8.6, 8 + rise),
      materials: ['road', 'wood', 'steel', 'cable'],
    };
  }

  const spire = span >= 16;
  const floor: [number, number][] = spire
    ? [
        [0, 0],
        [0, -4],
        [1.5, -12],
        [mid - 1.5, -12],
        [mid - 0.5, -4],
        [mid + 0.5, -4],
        [mid + 1.5, -12],
        [span - 1.5, -12],
        [span, -4 + rise],
        [span, rise],
      ]
    : [
        [0, 0],
        [0, -4],
        [1.5, -12],
        [span - 1.5, -12],
        [span, -4 + rise],
        [span, rise],
      ];
  return {
    ...base,
    terrain: [ground(...floor)],
    anchors: spire ? points([0, 0], [span, rise], [0, -3], [span, -3 + rise], [mid, -4]) : points([0, 0], [span, rise], [0, -3], [span, -3 + rise]),
    view: viewBox(-7, span + 7, -6, 6 + rise),
    materials: ['road', 'wood', 'steel', 'cable'],
  };
}
