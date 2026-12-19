import type { WindDef } from '../sim/types';

export type WeatherKind = 'clear' | 'cloudy' | 'wind' | 'rain' | 'storm' | 'snow' | 'space';

/** What the weather does to the physics of a level. */
export interface Conditions {
  weather: WeatherKind;
  wind?: WindDef;
  /** Tyre grip relative to a dry road. */
  grip?: number;
  /** Snow lying on the deck, kg per metre. */
  deckLoad?: number;
  /** Density of the air, kg/m³, where it is not the Earth's. */
  air?: number;
}

const gusty = (speed: number, gust: number, period: number, lift: number, extra?: Partial<WindDef>): WindDef => ({
  speed,
  gust,
  period,
  vertical: Math.round(speed * lift * 10) / 10,
  ...extra,
});

/**
 * One constructor per kind of weather, so that what the player sees and what
 * the bridge feels always go together.
 */
export const sky = {
  clear: (): Conditions => ({ weather: 'clear' }),
  cloudy: (): Conditions => ({ weather: 'cloudy' }),
  /** A dry gale: `speed` is the mean wind in m/s. */
  wind: (speed: number, extra?: Partial<WindDef>): Conditions => ({ weather: 'wind', wind: gusty(speed, 0.7, 5, 0.35, extra) }),
  /** Steady rain: a wet road, and a breeze that slants the drops. */
  rain: (breeze = 6, extra?: Partial<WindDef>): Conditions => ({ weather: 'rain', grip: 0.6, wind: gusty(breeze, 0.4, 6, 0.2, extra) }),
  /** A thunderstorm: violent gusts on a soaked road. */
  storm: (speed: number, extra?: Partial<WindDef>): Conditions => ({ weather: 'storm', grip: 0.55, wind: gusty(speed, 0.7, 5, 0.35, extra) }),
  /** Snowfall: `load` kg of snow on every metre of deck, and a slippery road. */
  snow: (load = 150, breeze = 3): Conditions => ({ weather: 'snow', grip: 0.4, deckLoad: load, wind: gusty(breeze, 0.3, 7, 0.15) }),
  /** No air at all. */
  space: (): Conditions => ({ weather: 'space', air: 0 }),
};

export const WEATHER_NAMES: Record<WeatherKind, string> = {
  clear: 'Beau temps',
  cloudy: 'Nuageux',
  wind: 'Grand vent',
  rain: 'Pluie',
  storm: 'Orage',
  snow: 'Neige',
  space: 'Vide spatial',
};

/** Fastest wind the level will see, gusts included, in km/h. */
export function peakWindKmh(c: Conditions): number {
  if (!c.wind) return 0;
  return Math.round((Math.abs(c.wind.speed) * (1 + (c.wind.gust ?? 0)) * 3.6) / 5) * 5;
}

/** Does the weather change how the bridge must be built? */
export function weatherMatters(c: Conditions): boolean {
  return c.weather === 'wind' || c.weather === 'storm' || c.weather === 'snow' || c.weather === 'rain';
}

/** A line for the heads-up display: "Orage · 160 km/h". */
/** The figure that sums the weather up, where it has one: the gusts, the weight of the snow. */
export function weatherFigure(c: Conditions): string | null {
  if (c.weather === 'snow' && c.deckLoad) return `${c.deckLoad} kg/m`;
  if ((c.weather === 'wind' || c.weather === 'storm') && c.wind) return `${peakWindKmh(c)} km/h`;
  return null;
}

export function weatherSummary(c: Conditions): string {
  const figure = weatherFigure(c);
  return figure ? `${WEATHER_NAMES[c.weather]} · ${figure}` : WEATHER_NAMES[c.weather];
}

/** What the weather does, in plain words, for the weather sheet. */
export function weatherEffects(c: Conditions): { title: string; text: string }[] {
  const out: { title: string; text: string }[] = [];
  const kmh = peakWindKmh(c);
  if (c.weather === 'wind' || c.weather === 'storm') {
    out.push({
      title: `Rafales jusqu’à ${kmh} km/h`,
      text: 'Le vent pousse sur chaque barre, et surtout sur le tablier, qu’il soulève puis rabat. Sa force grandit comme le carré de sa vitesse : deux fois plus vite, quatre fois plus fort.',
    });
  } else if (c.wind && kmh >= 20) {
    out.push({ title: `Brise de ${kmh} km/h`, text: 'Assez pour incliner la pluie, pas assez pour inquiéter un pont bien triangulé.' });
  }
  if (c.deckLoad) {
    out.push({
      title: `${c.deckLoad} kg de neige par mètre de tablier`,
      text: 'La neige ne pèse pas en un point comme un véhicule : elle charge tout le pont à la fois. C’est une charge répartie, et elle est là avant même que le premier véhicule ne s’engage.',
    });
  }
  if (c.grip !== undefined && c.grip < 1) {
    out.push({
      title: c.weather === 'snow' ? 'Chaussée enneigée' : 'Chaussée mouillée',
      text: `Les pneus n’ont plus que ${Math.round(c.grip * 100)} % de leur adhérence : les véhicules accélèrent et freinent moins fort, et patinent dans les pentes raides.`,
    });
  }
  if (c.weather === 'space') {
    out.push({ title: 'Pas d’atmosphère', text: 'Sans air, pas de vent, pas de pluie et pas un bruit. Seule la pesanteur compte, et elle est six fois plus faible que sur Terre.' });
  }
  if (out.length === 0) {
    out.push({ title: 'Rien à signaler', text: 'Pas de vent, route sèche : seuls le poids du pont et celui des véhicules comptent.' });
  }
  return out;
}
