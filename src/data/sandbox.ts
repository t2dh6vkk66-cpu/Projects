import type { VehicleId, VehicleSpawn } from '../sim/types';
import { VEHICLE_SPECS } from '../sim/vehicles';
import { ground, points, rock, viewBox, type LevelDef, type ThemeId } from './level-types';
import { sky, type Conditions, type WeatherKind } from './weather';

export type SiteId = 'ravin' | 'canyon' | 'fleuve';

/** What the player chooses in the free-play workshop. */
export interface SandboxConfig {
  site: SiteId;
  /** Distance between the banks, m. */
  span: number;
  weather: WeatherKind;
  vehicles: VehicleId[];
}

export const SANDBOX_DEFAULT: SandboxConfig = { site: 'ravin', span: 12, weather: 'clear', vehicles: ['car'] };

export const SITES: { id: SiteId; name: string; blurb: string; theme: ThemeId }[] = [
  { id: 'ravin', name: 'Le ravin', blurb: 'Des ancrages dans les parois, un piton rocheux au milieu des grandes portées.', theme: 'meadow' },
  { id: 'canyon', name: 'Le canyon', blurb: 'Un gouffre sans fond, et des ancrages en haut des falaises pour les câbles.', theme: 'canyon' },
  { id: 'fleuve', name: 'Le fleuve', blurb: 'De l’eau d’une rive à l’autre : c’est le domaine des flotteurs.', theme: 'river' },
];

export const SANDBOX_WEATHERS: WeatherKind[] = ['clear', 'wind', 'rain', 'storm', 'snow'];
export const SANDBOX_VEHICLES: VehicleId[] = ['scooter', 'car', 'van', 'truck', 'bus'];
export const SPAN_MIN = 8;
export const SPAN_MAX = 30;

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
  const weather = SANDBOX_WEATHERS.includes(c?.weather as WeatherKind) ? c!.weather! : 'clear';
  const vehicles = SANDBOX_VEHICLES.filter((v) => c?.vehicles?.includes(v));
  return { site, span, weather, vehicles: vehicles.length ? vehicles : ['car'] };
}

/** Builds the level the workshop's settings describe. */
export function sandboxLevel(input: SandboxConfig): LevelDef {
  const cfg = cleanConfig(input);
  const { span } = cfg;
  const mid = span / 2;
  const site = SITES.find((s) => s.id === cfg.site)!;
  const weather = conditions(cfg.weather);
  const rough = cfg.weather === 'storm' || cfg.weather === 'wind';

  // The convoy: the lightest vehicle leads, the others queue behind it.
  const vehicles: VehicleSpawn[] = [];
  let x = -2;
  let goal = span + 5;
  for (const type of cfg.vehicles.slice().reverse()) goal += VEHICLE_SPECS[type].length + 2.5;
  cfg.vehicles.forEach((type, i) => {
    const length = VEHICLE_SPECS[type].length;
    x -= length / 2;
    goal -= length / 2 + (i === 0 ? 0 : 2.5);
    vehicles.push({ type, x: Math.round(x * 10) / 10, goalX: Math.round(goal * 10) / 10, delay: i * 0.5 });
    x -= length / 2 + 3;
    goal -= length / 2;
  });

  const base = {
    id: `atelier-${cfg.site}-${span}`,
    world: 0,
    name: 'Atelier libre',
    concept: `${site.name} · ${span} m`,
    brief: '',
    vehicles,
    bounds: { minX: -100, maxX: 140, minY: -40, maxY: 40 },
    axis: mid,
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
      terrain: [ground([0, 0], [0, -5], [0.6, -10], [0, -18], [span, -18], [span - 0.6, -10], [span, -5], [span, 0])],
      backdrop: [
        rock([-9, 0], [-7, 5], [-5, 7.5], [-2, 8], [0, 6], [1.2, 3], [1.5, 0]),
        rock([span - 1.5, 0], [span - 1.2, 3], [span, 6], [span + 2, 8], [span + 5, 7.5], [span + 7, 5], [span + 9, 0]),
      ],
      anchors: points([0, 0], [span, 0], [-1, 5], [span + 1, 5], [0, -4], [span, -4]),
      view: viewBox(-7, span + 7, -6, 8),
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
          [span, 0],
        ]
      : [
          [0, 0],
          [0, -2],
          [2, -7],
          [span - 2, -7],
          [span, -2],
          [span, 0],
        ];
    return {
      ...base,
      terrain: [ground(...bed)],
      anchors: island ? points([0, 0], [span, 0], [mid, -1]) : points([0, 0], [span, 0]),
      view: viewBox(-7, span + 7, -5, 6),
      water: { level: -1.8, waveAmp: rough ? 0.3 : cfg.weather === 'rain' ? 0.15 : 0.05, waveLength: 10, wavePeriod: 3.2 },
      materials: ['road', 'wood', 'steel', 'cable'],
      floats: true,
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
        [span, -4],
        [span, 0],
      ]
    : [
        [0, 0],
        [0, -4],
        [1.5, -12],
        [span - 1.5, -12],
        [span, -4],
        [span, 0],
      ];
  return {
    ...base,
    terrain: [ground(...floor)],
    anchors: spire ? points([0, 0], [span, 0], [0, -3], [span, -3], [mid, -4]) : points([0, 0], [span, 0], [0, -3], [span, -3]),
    view: viewBox(-7, span + 7, -6, 6),
    materials: ['road', 'wood', 'steel', 'cable'],
  };
}
