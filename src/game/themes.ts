import type { ThemeId } from '../data/level-types';

export interface Theme {
  skyTop: string;
  skyBottom: string;
  /** Position of the sun (or moon) as fractions of the viewport. */
  sunX: number;
  sunY: number;
  sun: string;
  sunGlow: string;
  stars: boolean;
  /** Far to near silhouettes. */
  hills: string[];
  hillPeaks: number;
  snow: string | null;
  cloud: string;
  /** Top layer of the ground (grass, sand, snow…). */
  turf: string;
  turfDark: string;
  soilTop: string;
  soilBottom: string;
  strata: string;
  backdrop: string;
  backdropEdge: string;
  waterTop: string;
  waterBottom: string;
  waterLine: string;
  /** Tint of text and outlines drawn over the scene. */
  ink: string;
  /** What grows on the banks. */
  flora: 'round' | 'pine' | 'cactus' | 'cypress' | 'rocks' | 'none';
  /** Dressed stone, for the ground a level declares as masonry: the wall from top to bottom, its joints, its coping. */
  masonry?: { top: string; bottom: string; joint: string; coping: string; copingEdge: string };
  /** Foliage, from shade to highlight. */
  canopy: [string, string, string];
  trunk: string;
  /** Colours of what a strong wind carries along (leaves, dust, powder snow). */
  debris: string[] | null;
  /** The road on the banks, where it is not tarmac: beaten earth, cobbles. */
  road?: string;
}

export const THEMES: Record<ThemeId, Theme> = {
  meadow: {
    skyTop: '#6fb7ee',
    skyBottom: '#dff2ff',
    sunX: 0.78,
    sunY: 0.2,
    sun: '#fff6d8',
    sunGlow: 'rgba(255, 244, 200, 0.55)',
    stars: false,
    hills: ['#b9dcee', '#9ccfc0', '#7fbf8f'],
    hillPeaks: 0.35,
    snow: null,
    cloud: 'rgba(255, 255, 255, 0.9)',
    turf: '#63b65a',
    turfDark: '#3f8f44',
    soilTop: '#8b6a4a',
    soilBottom: '#4d3a2c',
    strata: 'rgba(40, 26, 16, 0.16)',
    backdrop: '#8fa6a0',
    backdropEdge: '#6f8884',
    waterTop: 'rgba(72, 170, 220, 0.72)',
    waterBottom: 'rgba(18, 74, 130, 0.9)',
    waterLine: 'rgba(235, 250, 255, 0.95)',
    ink: '#16324a',
    flora: 'round',
    canopy: ['#2f7d3e', '#4aa152', '#7cc46a'],
    trunk: '#7a5536',
    debris: ['#7cc46a', '#c9d86a', '#e3b04b'],
  },
  canyon: {
    skyTop: '#f3a65e',
    skyBottom: '#ffe9c7',
    sunX: 0.24,
    sunY: 0.26,
    sun: '#fffbe6',
    sunGlow: 'rgba(255, 226, 150, 0.6)',
    stars: false,
    hills: ['#f1c79b', '#e2a271', '#cf8356'],
    hillPeaks: 0.15,
    snow: null,
    cloud: 'rgba(255, 246, 232, 0.8)',
    turf: '#d9955a',
    turfDark: '#b56f3c',
    soilTop: '#b9653c',
    soilBottom: '#5e2e22',
    strata: 'rgba(60, 20, 10, 0.2)',
    backdrop: '#c98a62',
    backdropEdge: '#a56a48',
    waterTop: 'rgba(80, 180, 190, 0.7)',
    waterBottom: 'rgba(20, 90, 110, 0.9)',
    waterLine: 'rgba(240, 255, 250, 0.95)',
    ink: '#4a2416',
    flora: 'cactus',
    // What is built of stone here is built of the canyon's own sandstone.
    masonry: { top: '#e2bd92', bottom: '#8f6545', joint: 'rgba(84, 42, 20, 0.3)', coping: '#f1d9b4', copingEdge: '#a8794f' },
    canopy: ['#4f7f3f', '#6b9a4c', '#9bbf6a'],
    trunk: '#6b4a2f',
    debris: ['#f0d2a8', '#dba76c', '#c98a52'],
  },
  // The same canyon at noon: a hard blue sky over red rock.
  canyonnoon: {
    skyTop: '#3d8fd1',
    skyBottom: '#dcecf5',
    sunX: 0.64,
    sunY: 0.1,
    sun: '#fffdf2',
    sunGlow: 'rgba(255, 250, 225, 0.5)',
    stars: false,
    hills: ['#ecd0b2', '#dfa97f', '#cb865c'],
    hillPeaks: 0.15,
    snow: null,
    cloud: 'rgba(255, 255, 255, 0.9)',
    turf: '#dc9a5e',
    turfDark: '#b87340',
    soilTop: '#c26a3e',
    soilBottom: '#612f22',
    strata: 'rgba(60, 20, 10, 0.2)',
    backdrop: '#d2956a',
    backdropEdge: '#a86a46',
    waterTop: 'rgba(80, 180, 190, 0.7)',
    waterBottom: 'rgba(20, 90, 110, 0.9)',
    waterLine: 'rgba(240, 255, 250, 0.95)',
    ink: '#4a2416',
    flora: 'cactus',
    masonry: { top: '#e6c299', bottom: '#93694a', joint: 'rgba(84, 42, 20, 0.3)', coping: '#f3dcb9', copingEdge: '#a8794f' },
    canopy: ['#4f7f3f', '#6b9a4c', '#9bbf6a'],
    trunk: '#6b4a2f',
    debris: ['#f0d2a8', '#dba76c', '#c98a52'],
  },
  // And as the sun goes down behind the mesas: the rock still glows, the first stars are out.
  canyondusk: {
    skyTop: '#35275f',
    skyBottom: '#f8a56c',
    sunX: 0.72,
    sunY: 0.6,
    sun: '#ffdca6',
    sunGlow: 'rgba(255, 150, 90, 0.55)',
    stars: true,
    hills: ['#c98579', '#985a6a', '#663b59'],
    hillPeaks: 0.15,
    snow: null,
    cloud: 'rgba(255, 196, 165, 0.5)',
    turf: '#9a5f4c',
    turfDark: '#6e3f36',
    soilTop: '#8c4b3c',
    soilBottom: '#3b1f2b',
    strata: 'rgba(16, 6, 20, 0.24)',
    backdrop: '#9a625c',
    backdropEdge: '#5f3846',
    waterTop: 'rgba(110, 96, 150, 0.7)',
    waterBottom: 'rgba(30, 22, 70, 0.92)',
    waterLine: 'rgba(255, 220, 200, 0.9)',
    ink: '#fbe6d8',
    flora: 'cactus',
    masonry: { top: '#b48a78', bottom: '#4f3340', joint: 'rgba(20, 8, 24, 0.34)', coping: '#d3ac98', copingEdge: '#6c4852' },
    canopy: ['#2f3f34', '#405644', '#5a6f52'],
    trunk: '#3a2a26',
    debris: ['#e0b096', '#b9806e'],
  },
  river: {
    skyTop: '#4aa8d8',
    skyBottom: '#d8f3f4',
    sunX: 0.7,
    sunY: 0.16,
    sun: '#ffffff',
    sunGlow: 'rgba(255, 255, 230, 0.55)',
    stars: false,
    hills: ['#b5dfe6', '#86c6c0', '#5fa98f'],
    hillPeaks: 0.25,
    snow: null,
    cloud: 'rgba(255, 255, 255, 0.92)',
    turf: '#7cc46a',
    turfDark: '#4c9a52',
    soilTop: '#a08a62',
    soilBottom: '#51483a',
    strata: 'rgba(30, 30, 20, 0.15)',
    backdrop: '#8eb0a8',
    backdropEdge: '#6d918a',
    waterTop: 'rgba(64, 176, 214, 0.74)',
    waterBottom: 'rgba(14, 76, 128, 0.92)',
    waterLine: 'rgba(240, 252, 255, 0.95)',
    ink: '#103a52',
    flora: 'round',
    canopy: ['#2c7a4b', '#3f9a5c', '#74c07a'],
    trunk: '#6d5136',
    debris: ['#74c07a', '#b8d86a', '#e0c35a'],
  },
  peaks: {
    skyTop: '#51647f',
    skyBottom: '#c9d6e2',
    sunX: 0.5,
    sunY: 0.12,
    sun: '#f2f6fa',
    sunGlow: 'rgba(230, 238, 246, 0.4)',
    stars: false,
    hills: ['#a9b9cc', '#8799b3', '#667a97'],
    hillPeaks: 0.9,
    snow: '#f4f8fc',
    cloud: 'rgba(236, 241, 247, 0.85)',
    turf: '#eef3f8',
    turfDark: '#b9c6d6',
    soilTop: '#7b8798',
    soilBottom: '#353d4b',
    strata: 'rgba(10, 16, 28, 0.18)',
    backdrop: '#7f8ea4',
    backdropEdge: '#627188',
    waterTop: 'rgba(110, 170, 200, 0.7)',
    waterBottom: 'rgba(30, 70, 110, 0.92)',
    waterLine: 'rgba(240, 250, 255, 0.95)',
    ink: '#1c2a3e',
    flora: 'pine',
    canopy: ['#1f4a3a', '#2d6650', '#3f8468'],
    trunk: '#4a382c',
    debris: ['#ffffff', '#e8eef5'],
  },
  dusk: {
    skyTop: '#3b2f6b',
    skyBottom: '#f6a58a',
    sunX: 0.3,
    sunY: 0.62,
    sun: '#ffe2b0',
    sunGlow: 'rgba(255, 170, 120, 0.55)',
    stars: true,
    hills: ['#b5789a', '#8a5a8c', '#5f4279'],
    hillPeaks: 0.5,
    snow: null,
    cloud: 'rgba(255, 205, 190, 0.55)',
    turf: '#7a6aa8',
    turfDark: '#56497f',
    soilTop: '#5a4a72',
    soilBottom: '#27203a',
    strata: 'rgba(10, 6, 24, 0.22)',
    backdrop: '#6a5687',
    backdropEdge: '#52426c',
    waterTop: 'rgba(120, 110, 190, 0.7)',
    waterBottom: 'rgba(30, 24, 80, 0.92)',
    waterLine: 'rgba(255, 225, 215, 0.95)',
    ink: '#fbe9e2',
    flora: 'cypress',
    canopy: ['#2a2147', '#3a2d5e', '#54407f'],
    trunk: '#231b3a',
    debris: ['#d9a9c4', '#b98ab0'],
  },
  moon: {
    skyTop: '#05060d',
    skyBottom: '#141a2e',
    sunX: 0.76,
    sunY: 0.22,
    sun: '#7fb4e8',
    sunGlow: 'rgba(110, 170, 240, 0.35)',
    stars: true,
    hills: ['#2a2f3d', '#3a4050', '#4b5262'],
    hillPeaks: 0.3,
    snow: null,
    cloud: 'rgba(0, 0, 0, 0)',
    turf: '#c9ccd4',
    turfDark: '#9da2ad',
    soilTop: '#8a8f9b',
    soilBottom: '#3a3e49',
    strata: 'rgba(0, 0, 0, 0.2)',
    backdrop: '#666b78',
    backdropEdge: '#4e525d',
    waterTop: 'rgba(0, 0, 0, 0)',
    waterBottom: 'rgba(0, 0, 0, 0)',
    waterLine: 'rgba(0, 0, 0, 0)',
    ink: '#e8ecf5',
    flora: 'rocks',
    canopy: ['#6c717d', '#8a8f9b', '#b5bac4'],
    trunk: '#6c717d',
    debris: null,
  },
  // The city on a late afternoon: pale stone, zinc roofs, a canal. Its skyline stands where hills would.
  city: {
    skyTop: '#6ea7dd',
    skyBottom: '#ffe6c4',
    sunX: 0.74,
    sunY: 0.3,
    sun: '#fff5d6',
    sunGlow: 'rgba(255, 228, 170, 0.6)',
    stars: false,
    hills: [],
    hillPeaks: 0,
    snow: null,
    cloud: 'rgba(255, 247, 238, 0.9)',
    // In town the ground is paved: where the country has turf, the city has a pavement.
    turf: '#bdb5a8',
    turfDark: '#8a8276',
    soilTop: '#8f8576',
    soilBottom: '#4a433b',
    strata: 'rgba(40, 30, 20, 0.16)',
    backdrop: '#cfc3ae',
    backdropEdge: '#a3977f',
    waterTop: 'rgba(74, 156, 164, 0.74)',
    waterBottom: 'rgba(16, 66, 86, 0.92)',
    waterLine: 'rgba(240, 250, 246, 0.95)',
    ink: '#2a2f3d',
    flora: 'none',
    masonry: { top: '#d8cdb8', bottom: '#8a8071', joint: 'rgba(60, 48, 34, 0.26)', coping: '#f0e8d8', copingEdge: '#a89c85' },
    canopy: ['#3f7a45', '#5a9a55', '#8cc072'],
    trunk: '#6b5038',
    debris: ['#e3b04b', '#c98a52', '#8cc072'],
  },
  // The same city at the blue hour: the lamps are lit, the windows too.
  citynight: {
    skyTop: '#141f4d',
    skyBottom: '#f0a47e',
    sunX: 0.22,
    sunY: 0.7,
    sun: '#ffd9a0',
    sunGlow: 'rgba(255, 170, 110, 0.5)',
    stars: true,
    hills: [],
    hillPeaks: 0,
    snow: null,
    cloud: 'rgba(255, 196, 176, 0.5)',
    turf: '#7a7594',
    turfDark: '#4d4966',
    soilTop: '#5a5672',
    soilBottom: '#282640',
    strata: 'rgba(10, 8, 24, 0.22)',
    backdrop: '#6c6786',
    backdropEdge: '#4f4a69',
    waterTop: 'rgba(70, 80, 146, 0.72)',
    waterBottom: 'rgba(16, 20, 64, 0.92)',
    waterLine: 'rgba(255, 224, 206, 0.9)',
    ink: '#f3e9e4',
    flora: 'none',
    masonry: { top: '#8d86a0', bottom: '#3f3b52', joint: 'rgba(10, 8, 24, 0.34)', coping: '#b7aec4', copingEdge: '#5f5870' },
    canopy: ['#1f2a44', '#2b3a58', '#3f5274'],
    trunk: '#231f36',
    debris: ['#d9a9c4', '#b98ab0'],
  },
  // The same city at the golden hour: the sun is low, the stone is warm, the first windows are lit. No night yet:
  // no headlights, no lamps to reckon with.
  citydusk: {
    skyTop: '#5f74b4',
    skyBottom: '#ffc694',
    sunX: 0.17,
    sunY: 0.64,
    sun: '#ffe3b4',
    sunGlow: 'rgba(255, 186, 118, 0.62)',
    stars: false,
    hills: [],
    hillPeaks: 0,
    snow: null,
    cloud: 'rgba(255, 226, 206, 0.85)',
    turf: '#bba999',
    turfDark: '#87766a',
    soilTop: '#8c7d70',
    soilBottom: '#483e38',
    strata: 'rgba(40, 26, 18, 0.16)',
    backdrop: '#cdb9a6',
    backdropEdge: '#a18c79',
    waterTop: 'rgba(98, 132, 170, 0.74)',
    waterBottom: 'rgba(26, 52, 90, 0.92)',
    waterLine: 'rgba(255, 238, 216, 0.95)',
    ink: '#2a2f3d',
    flora: 'none',
    masonry: { top: '#dcc6ae', bottom: '#85766c', joint: 'rgba(60, 42, 30, 0.26)', coping: '#f4e3cf', copingEdge: '#a9937f' },
    canopy: ['#3a6a42', '#528a52', '#84b06a'],
    trunk: '#66493a',
    debris: ['#e3b04b', '#c98a52', '#84b06a'],
  },
  // A fortress in open country on a clear afternoon: pale limestone, a green moat, a road of beaten earth.
  castle: {
    skyTop: '#6da4dc',
    skyBottom: '#f3e6cb',
    sunX: 0.2,
    sunY: 0.22,
    sun: '#fff4d0',
    sunGlow: 'rgba(255, 236, 180, 0.55)',
    stars: false,
    hills: ['#c2d4de', '#a4c3a8', '#86b07c'],
    hillPeaks: 0.3,
    snow: null,
    cloud: 'rgba(255, 252, 244, 0.9)',
    turf: '#7fae58',
    turfDark: '#557f3e',
    soilTop: '#8a6a48',
    soilBottom: '#4a382a',
    strata: 'rgba(40, 26, 16, 0.16)',
    // Bare rock, warmer and lighter than the hills behind it: a crag has to stand out from them.
    backdrop: '#b9ad98',
    backdropEdge: '#86795f',
    waterTop: 'rgba(86, 150, 150, 0.74)',
    waterBottom: 'rgba(22, 66, 78, 0.92)',
    waterLine: 'rgba(236, 248, 244, 0.95)',
    ink: '#2a2f3d',
    flora: 'round',
    masonry: { top: '#cfc7b6', bottom: '#7c7568', joint: 'rgba(52, 44, 34, 0.28)', coping: '#e9e2d2', copingEdge: '#9b927f' },
    canopy: ['#3b7a3c', '#57994d', '#86bf68'],
    trunk: '#6f5034',
    debris: ['#86bf68', '#c9d86a', '#d9b25a'],
    road: '#8b7355',
  },
  // The same fortress as night falls on the last day of the siege: the torches are lit.
  castledusk: {
    skyTop: '#1a2452',
    skyBottom: '#f0a070',
    sunX: 0.16,
    sunY: 0.66,
    sun: '#ffd49a',
    sunGlow: 'rgba(255, 160, 100, 0.5)',
    stars: true,
    hills: ['#5a5f8a', '#474c74', '#363a5c'],
    hillPeaks: 0.3,
    snow: null,
    cloud: 'rgba(255, 190, 160, 0.45)',
    turf: '#4f6a52',
    turfDark: '#33483c',
    soilTop: '#57495a',
    soilBottom: '#27203a',
    strata: 'rgba(10, 8, 24, 0.22)',
    // Rock that still catches the last light, against hills already in the blue of the evening.
    backdrop: '#9a8b92',
    backdropEdge: '#4b4058',
    waterTop: 'rgba(66, 84, 140, 0.72)',
    waterBottom: 'rgba(14, 20, 60, 0.92)',
    waterLine: 'rgba(255, 220, 200, 0.9)',
    ink: '#f3e9e4',
    flora: 'round',
    masonry: { top: '#8a849c', bottom: '#3d394f', joint: 'rgba(10, 8, 24, 0.34)', coping: '#b3abc0', copingEdge: '#5c566c' },
    canopy: ['#1f3040', '#2c4450', '#40605e'],
    trunk: '#2a2236',
    debris: ['#c9a9b4', '#a98aa0'],
    road: '#5a4e5e',
  },
  // A harbour on a bright morning: a milky sea light low in the sky, granite quays, green cliff tops, deep green water.
  port: {
    skyTop: '#4d9bd6',
    skyBottom: '#eaf4f1',
    sunX: 0.3,
    sunY: 0.2,
    sun: '#fffbe8',
    sunGlow: 'rgba(255, 246, 210, 0.55)',
    stars: false,
    hills: ['#c7dde7', '#a9c8d4'],
    hillPeaks: 0.12,
    snow: null,
    cloud: 'rgba(255, 255, 255, 0.92)',
    turf: '#7fb86a',
    turfDark: '#4f8a50',
    soilTop: '#9a8468',
    soilBottom: '#4d4236',
    strata: 'rgba(40, 30, 20, 0.16)',
    backdrop: '#9fb0b3',
    backdropEdge: '#7b8f93',
    waterTop: 'rgba(46, 146, 170, 0.76)',
    waterBottom: 'rgba(10, 58, 92, 0.93)',
    waterLine: 'rgba(240, 252, 255, 0.95)',
    ink: '#123246',
    flora: 'round',
    masonry: { top: '#cbc6ba', bottom: '#7d7870', joint: 'rgba(48, 44, 38, 0.27)', coping: '#e8e3d6', copingEdge: '#9a9486' },
    canopy: ['#2f7a4a', '#459a58', '#7cc27a'],
    trunk: '#6d5136',
    debris: ['#7cc27a', '#c9d86a', '#e0c35a'],
  },
  // The same harbour when the day ends: the lamps of the quays are lit, and the lighthouse turns.
  portdusk: {
    skyTop: '#17255a',
    skyBottom: '#f3a679',
    sunX: 0.26,
    sunY: 0.68,
    sun: '#ffd7a0',
    sunGlow: 'rgba(255, 166, 106, 0.5)',
    stars: true,
    hills: ['#6a6e98', '#4f5480'],
    hillPeaks: 0.12,
    snow: null,
    cloud: 'rgba(255, 194, 170, 0.5)',
    turf: '#4f6a56',
    turfDark: '#33483e',
    soilTop: '#57495c',
    soilBottom: '#27203a',
    strata: 'rgba(10, 8, 24, 0.22)',
    backdrop: '#5f5e82',
    backdropEdge: '#454467',
    waterTop: 'rgba(62, 82, 146, 0.74)',
    waterBottom: 'rgba(14, 20, 62, 0.93)',
    waterLine: 'rgba(255, 222, 204, 0.9)',
    ink: '#f3e9e4',
    flora: 'round',
    masonry: { top: '#8b869f', bottom: '#3e3a51', joint: 'rgba(10, 8, 24, 0.34)', coping: '#b5adc2', copingEdge: '#5d576e' },
    canopy: ['#1f3040', '#2c4450', '#40605e'],
    trunk: '#2a2236',
    debris: ['#c9a9b4', '#a98aa0'],
  },
  // A slate mine in the mountains on a clear morning: dark blue rock under moss, firs, timber.
  mine: {
    skyTop: '#5b9bd1',
    skyBottom: '#f6edd3',
    sunX: 0.8,
    sunY: 0.18,
    sun: '#fff7da',
    sunGlow: 'rgba(255, 240, 190, 0.55)',
    stars: false,
    hills: ['#bccfdd', '#8fb2b3', '#5d907f'],
    hillPeaks: 0.62,
    snow: null,
    cloud: 'rgba(255, 253, 246, 0.9)',
    turf: '#6fae56',
    turfDark: '#41803f',
    soilTop: '#8290a3',
    soilBottom: '#4a566a',
    // The beds of this mountain dip: the decor draws them, with what the miners dug between them.
    strata: 'rgba(0, 0, 0, 0)',
    backdrop: '#8f9bab',
    backdropEdge: '#667284',
    waterTop: 'rgba(74, 160, 170, 0.74)',
    waterBottom: 'rgba(16, 66, 84, 0.92)',
    waterLine: 'rgba(238, 250, 248, 0.95)',
    ink: '#1c2a3e',
    flora: 'pine',
    canopy: ['#1f4d3a', '#2f6c50', '#4b8f6c'],
    trunk: '#4a382c',
    debris: ['#4b8f6c', '#9dbf6a', '#d9b25a'],
  },
  // The same mine as the day shift ends: a low red sun, the lamps lit.
  minedusk: {
    skyTop: '#1c2550',
    skyBottom: '#f2a66f',
    sunX: 0.2,
    sunY: 0.64,
    sun: '#ffd79c',
    sunGlow: 'rgba(255, 166, 104, 0.5)',
    stars: true,
    hills: ['#6a6c93', '#4f547c', '#383d60'],
    hillPeaks: 0.62,
    snow: null,
    cloud: 'rgba(255, 192, 160, 0.45)',
    turf: '#4d6a55',
    turfDark: '#32483e',
    soilTop: '#4b4f66',
    soilBottom: '#20223a',
    strata: 'rgba(0, 0, 0, 0)',
    backdrop: '#5b5e7e',
    backdropEdge: '#424564',
    waterTop: 'rgba(64, 84, 140, 0.72)',
    waterBottom: 'rgba(14, 20, 60, 0.92)',
    waterLine: 'rgba(255, 220, 200, 0.9)',
    ink: '#f3e9e4',
    flora: 'pine',
    canopy: ['#1b2c3c', '#27404c', '#3a5a5a'],
    trunk: '#2a2236',
    debris: ['#c9a9b4', '#a98aa0'],
  },
  // Limestone country under a southern sky: pale rock, dry grass, dark cypresses, a green river.
  quarry: {
    skyTop: '#4b9be0',
    skyBottom: '#f7edd3',
    sunX: 0.74,
    sunY: 0.17,
    sun: '#fffbe8',
    sunGlow: 'rgba(255, 240, 190, 0.6)',
    stars: false,
    hills: ['#cfd6dc', '#b9c4a6', '#9daf7f'],
    hillPeaks: 0.22,
    snow: null,
    cloud: 'rgba(255, 253, 246, 0.9)',
    turf: '#a7b565',
    turfDark: '#7c8d46',
    soilTop: '#d8c8a2',
    soilBottom: '#8a7855',
    strata: 'rgba(84, 62, 30, 0.2)',
    backdrop: '#dccdaa',
    backdropEdge: '#a8966f',
    waterTop: 'rgba(74, 168, 150, 0.72)',
    waterBottom: 'rgba(18, 82, 88, 0.92)',
    waterLine: 'rgba(240, 252, 244, 0.95)',
    ink: '#3a3020',
    flora: 'cypress',
    masonry: { top: '#e6dabb', bottom: '#a39270', joint: 'rgba(78, 60, 34, 0.28)', coping: '#f4ebd2', copingEdge: '#ae9d78' },
    canopy: ['#28503a', '#3b6d48', '#66955a'],
    trunk: '#6b5136',
    debris: ['#e6dabb', '#cdbb90', '#b8a878'],
    road: '#cdb98e',
  },
};

/** Stone for the themes that do not say what theirs looks like. */
export const MASONRY = { top: '#b9b2a6', bottom: '#6f6a64', joint: 'rgba(40, 34, 28, 0.3)', coping: '#d8d2c6', copingEdge: '#8d867b' };

/** Colours of the building materials. */
export const MATERIAL_STYLE = {
  road: { fill: '#3b4252', edge: '#232834', accent: '#f4d35e', width: 0.3 },
  wood: { fill: '#c58a52', edge: '#7c4f2a', accent: '#e3b07a', width: 0.2 },
  steel: { fill: '#8a9bb0', edge: '#46566a', accent: '#c7d3e0', width: 0.17 },
  cable: { fill: '#2b303b', edge: '#14171d', accent: '#59606e', width: 0.07 },
  // Four cables in one: twice the diameter.
  maincable: { fill: '#2b303b', edge: '#14171d', accent: '#59606e', width: 0.14 },
  // A painted girder, twice as thick as a bar.
  girder: { fill: '#2f7a86', edge: '#15424a', accent: '#8fd0d8', width: 0.34 },
  piston: { fill: '#e2a21b', edge: '#5b3d0a', accent: '#f3f5f8', width: 0.24 },
  damper: { fill: '#e0b23a', edge: '#7d5f14', accent: '#f7e3a1', width: 0.1 },
  // Limestone, as deep as the block.
  stone: { fill: '#d8c9a8', edge: '#8c7c5e', accent: '#f0e6cc', width: 0.8 },
  ashlar: { fill: '#cbb892', edge: '#7d6c4e', accent: '#e9dcbc', width: 1.6 },
} as const;

/** What the colours of the bridge say during a test: how loaded each piece is, how it is loaded, or nothing. */
export type LoadView = 'load' | 'kind' | 'off';

/**
 * The colour of a piece by its load, as a share of what it can take before it breaks: light
 * green with nothing on it, yellow at half its strength, red at the limit.
 * Each stop is [share, red, green, blue].
 */
export const LOAD_STOPS: readonly (readonly [number, number, number, number])[] = [
  [0, 118, 205, 132],
  [0.3, 150, 214, 98],
  [0.5, 238, 222, 80],
  [0.7, 255, 168, 52],
  [0.85, 255, 102, 52],
  [1, 232, 26, 44],
];

/** From this load on, a piece is about to give way: it is made to stand out. */
export const LOAD_CRITICAL = 0.9;

export function loadRgb(util: number): [number, number, number] {
  const u = util > 0 ? (util < 1 ? util : 1) : 0;
  let i = 1;
  while (i < LOAD_STOPS.length - 1 && LOAD_STOPS[i][0] < u) i++;
  const a = LOAD_STOPS[i - 1];
  const b = LOAD_STOPS[i];
  const k = (u - a[0]) / (b[0] - a[0]);
  return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k];
}

/**
 * Colour for a piece by its load. `gain` brightens the colour to make up for the weather's
 * dim light, so that the colours on screen stay those of the legend.
 */
export function loadColor(util: number, gain: readonly [number, number, number] | null = null): string {
  let [r, g, b] = loadRgb(util);
  if (gain) {
    r = Math.min(255, r * gain[0]);
    g = Math.min(255, g * gain[1]);
    b = Math.min(255, b * gain[2]);
  }
  return `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`;
}

/** The same scale as a CSS gradient, for the legend. */
export const LOAD_GRADIENT = `linear-gradient(90deg, ${LOAD_STOPS.map(([u, r, g, b]) => `rgb(${r}, ${g}, ${b}) ${u * 100}%`).join(', ')})`;

/**
 * Colour for a member by the kind of effort in it: blue when pulled, red when pushed, amber
 * when bent. `gain` plays the same part as for the load colours.
 */
export function stressColor(util: number, sign: number, gain: readonly [number, number, number] | null = null): string {
  const u = Math.max(0, Math.min(1, util));
  // Neutral grey fades into a saturated hue as the member approaches its limit. A bar that
  // carries anything at all takes a first tint at once: pulled or pushed must be told apart
  // at a glance, even on a bridge with strength to spare.
  const first = Math.min(1, u / 0.04);
  const k = 0.2 * first * first * (3 - 2 * first) + 0.8 * Math.pow(u, 0.75);
  const from = sign > 0 ? TENSION_FROM : sign < 0 ? COMPRESSION_FROM : BENDING_FROM;
  const to = sign > 0 ? TENSION_TO : sign < 0 ? COMPRESSION_TO : BENDING_TO;
  let r = from[0] + (to[0] - from[0]) * k;
  let g = from[1] + (to[1] - from[1]) * k;
  let b = from[2] + (to[2] - from[2]) * k;
  if (gain) {
    r = Math.min(255, r * gain[0]);
    g = Math.min(255, g * gain[1]);
    b = Math.min(255, b * gain[2]);
  }
  return `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`;
}

const TENSION_FROM = [196, 204, 214];
const TENSION_TO = [20, 110, 255];
const COMPRESSION_FROM = [214, 204, 196];
const COMPRESSION_TO = [255, 45, 60];
const BENDING_FROM = [210, 206, 196];
const BENDING_TO = [255, 176, 0];
