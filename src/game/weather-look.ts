import type { WeatherKind } from '../data/weather';

/** How a kind of weather changes the picture. */
export interface WeatherLook {
  kind: WeatherKind;
  /** Sky the theme's own sky is blended towards, and how far. */
  skyTop: string;
  skyBottom: string;
  skyMix: number;
  /** Colour the distant hills fade into, and how far. */
  haze: string;
  hazeMix: number;
  /** Share of the sky covered by clouds, 0 to 1. */
  cover: number;
  /** 0 for white fair-weather clouds, 1 for thunderclouds. */
  shade: number;
  /** How much of the sun shows through. */
  sun: number;
  /** Colour multiplied over the whole picture (dim, cold light), or null in full daylight. */
  grade: [number, number, number] | null;
  rain: number;
  snow: number;
  lightning: boolean;
  /** Snow lies on the ground, the trees and the deck. */
  snowCover: boolean;
  /** Wheels throw up spray. */
  wet: boolean;
  /** Vehicles drive with their headlights on. */
  lights: boolean;
  /** How far the water takes the colour of the sky. */
  waterMix: number;
  /** Air movement shown when the level has no wind of its own, m/s. */
  breeze: number;
}

const base: Omit<WeatherLook, 'kind'> = {
  skyTop: '#ffffff',
  skyBottom: '#ffffff',
  skyMix: 0,
  haze: '#ffffff',
  hazeMix: 0,
  cover: 0.28,
  shade: 0,
  sun: 1,
  grade: null,
  rain: 0,
  snow: 0,
  lightning: false,
  snowCover: false,
  wet: false,
  lights: false,
  waterMix: 0,
  breeze: 1.5,
};

const LOOKS: Record<WeatherKind, WeatherLook> = {
  clear: { ...base, kind: 'clear' },
  cloudy: {
    ...base,
    kind: 'cloudy',
    skyTop: '#8ea3ba',
    skyBottom: '#dbe3ea',
    skyMix: 0.45,
    haze: '#c3ced8',
    hazeMix: 0.25,
    cover: 0.62,
    shade: 0.22,
    sun: 0.3,
    grade: [234, 239, 246],
    waterMix: 0.2,
    breeze: 2.5,
  },
  wind: { ...base, kind: 'wind', cover: 0.36, shade: 0.04, breeze: 0 },
  rain: {
    ...base,
    kind: 'rain',
    skyTop: '#66788e',
    skyBottom: '#b4c0cb',
    skyMix: 0.86,
    haze: '#98a7b6',
    hazeMix: 0.5,
    cover: 1,
    shade: 0.55,
    sun: 0,
    grade: [198, 208, 224],
    rain: 0.6,
    wet: true,
    lights: true,
    waterMix: 0.45,
    breeze: 3,
  },
  storm: {
    ...base,
    kind: 'storm',
    skyTop: '#2f3745',
    skyBottom: '#687484',
    skyMix: 0.94,
    haze: '#586474',
    hazeMix: 0.62,
    cover: 1,
    shade: 0.92,
    sun: 0,
    grade: [146, 158, 184],
    rain: 1,
    lightning: true,
    wet: true,
    lights: true,
    waterMix: 0.6,
    breeze: 6,
  },
  snow: {
    ...base,
    kind: 'snow',
    skyTop: '#a4b2c1',
    skyBottom: '#e6ecf2',
    skyMix: 0.86,
    haze: '#d4dde6',
    hazeMix: 0.55,
    cover: 1,
    shade: 0.28,
    sun: 0,
    grade: [228, 235, 244],
    snow: 1,
    snowCover: true,
    waterMix: 0.35,
    breeze: 2,
  },
  space: { ...base, kind: 'space', cover: 0, breeze: 0 },
};

export function weatherLook(kind: WeatherKind): WeatherLook {
  return LOOKS[kind];
}
