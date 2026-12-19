import { signal } from '@preact/signals';
import { cleanConfig, type SandboxConfig } from '../data/sandbox';
import type { LoadView } from '../game/themes';
import { backup, restoreBackup, setHaptics } from '../native';
import type { Design } from '../sim/types';
import { decodeProgress, encodeProgress, mergeCarried, type Carried } from './transfer';

export interface Stars {
  /** The vehicles crossed within budget. */
  crossed: boolean;
  /** …and nothing broke. */
  intact: boolean;
  /** …and the bridge cost no more than the expert budget. */
  thrifty: boolean;
}

export interface LevelProgress {
  stars: Stars;
  bestCost: number | null;
  /** Number of hints revealed. */
  hints: number;
  attempts: number;
}

export interface Settings {
  sound: boolean;
  /** Slow the simulation down for a moment when something breaks. */
  slowMotion: boolean;
  /** Every level is playable without finishing the previous one. */
  unlockAll: boolean;
  /** Notebook pages already opened. */
  seenLessons: string[];
  /** Vibrations on phones that have a haptic engine. */
  haptics: boolean;
  /** Last settings of the free-play workshop. */
  sandbox?: SandboxConfig;
  /** One-off tips already shown. */
  tips: string[];
  /** What the colours of the bridge show during a test, as the player last left it. */
  loadView: LoadView;
}

interface Store {
  version: 1;
  levels: Record<string, LevelProgress>;
  designs: Record<string, Design>;
  settings: Settings;
}

const KEY = 'atelier-des-ponts.v1';

const defaults = (): Store => ({
  version: 1,
  levels: {},
  designs: {},
  settings: { sound: true, slowMotion: true, unlockAll: false, seenLessons: [], haptics: true, tips: [], loadView: 'load' },
});

function read(): Store {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaults();
    const parsed = JSON.parse(raw) as Partial<Store>;
    const base = defaults();
    return {
      version: 1,
      levels: parsed.levels ?? {},
      designs: parsed.designs ?? {},
      settings: { ...base.settings, ...(parsed.settings ?? {}) },
    };
  } catch {
    return defaults();
  }
}

let store = read();

/** Bumped whenever saved progress changes, so that screens re-render. */
export const progressVersion = signal(0);
export const settings = signal<Settings>(store.settings);
setHaptics(store.settings.haptics);

/** In the app, recovers the saved game from the native backup if the web storage was cleared. */
export async function hydrate(): Promise<void> {
  await restoreBackup(KEY);
  store = read();
  settings.value = store.settings;
  setHaptics(store.settings.haptics);
  progressVersion.value++;
}

function write(): void {
  const json = JSON.stringify(store);
  try {
    localStorage.setItem(KEY, json);
  } catch {
    // Storage may be full or unavailable (private browsing): the game still works, unsaved.
  }
  backup(KEY, json);
}

export function emptyProgress(): LevelProgress {
  return { stars: { crossed: false, intact: false, thrifty: false }, bestCost: null, hints: 0, attempts: 0 };
}

export function levelProgress(id: string): LevelProgress {
  return store.levels[id] ?? emptyProgress();
}

export function starCount(id: string): number {
  const s = levelProgress(id).stars;
  return (s.crossed ? 1 : 0) + (s.intact ? 1 : 0) + (s.thrifty ? 1 : 0);
}

/** Stars won on the levels kept under these names (`levelKey`): what is on file for levels that no longer exist does not count. */
export function totalStars(keys: readonly string[]): number {
  return keys.reduce((sum, key) => sum + starCount(key), 0);
}

/** Records the result of a test; stars are only ever gained. Returns the stars newly earned. */
export function recordResult(id: string, stars: Stars, cost: number): Stars {
  const prev = levelProgress(id);
  const gained: Stars = {
    crossed: stars.crossed && !prev.stars.crossed,
    intact: stars.intact && !prev.stars.intact,
    thrifty: stars.thrifty && !prev.stars.thrifty,
  };
  store.levels[id] = {
    ...prev,
    attempts: prev.attempts + 1,
    stars: {
      crossed: prev.stars.crossed || stars.crossed,
      intact: prev.stars.intact || stars.intact,
      thrifty: prev.stars.thrifty || stars.thrifty,
    },
    bestCost: stars.crossed ? Math.min(prev.bestCost ?? Infinity, cost) : prev.bestCost,
  };
  write();
  progressVersion.value++;
  return gained;
}

export function countAttempt(id: string): void {
  const prev = levelProgress(id);
  store.levels[id] = { ...prev, attempts: prev.attempts + 1 };
  write();
}

export function revealHint(id: string, count: number): void {
  const prev = levelProgress(id);
  if (count <= prev.hints) return;
  store.levels[id] = { ...prev, hints: count };
  write();
  progressVersion.value++;
}

export function saveDesign(id: string, design: Design): void {
  store.designs[id] = design;
  write();
}

export function loadDesign(id: string): Design | null {
  return store.designs[id] ?? null;
}

export function updateSettings(patch: Partial<Settings>): void {
  store.settings = { ...store.settings, ...patch };
  settings.value = store.settings;
  setHaptics(store.settings.haptics);
  write();
}

export function sandboxConfig(): SandboxConfig {
  return cleanConfig(store.settings.sandbox);
}

/** True the first time it is called for a tip: the tip should then be shown. */
export function firstTime(tip: string): boolean {
  if (store.settings.tips.includes(tip)) return false;
  updateSettings({ tips: [...store.settings.tips, tip] });
  return true;
}

export function markLessonSeen(id: string): void {
  if (store.settings.seenLessons.includes(id)) return;
  updateSettings({ seenLessons: [...store.settings.seenLessons, id] });
}

const carried = (): Carried => ({ levels: store.levels, designs: store.designs, seenLessons: store.settings.seenLessons });

/** The progression kept here, as a code to carry to another place where the game runs. */
export function exportProgress(): Promise<string> {
  return encodeProgress(carried());
}

/**
 * Adds to the progression kept here what a code brings (see `mergeCarried`: nothing won is lost).
 * Returns how many stars the levels named have gained; throws a `CodeError` for a code that cannot be read.
 */
export async function importProgress(code: string, keys: readonly string[]): Promise<{ stars: number; bridges: number }> {
  const brought = await decodeProgress(code);
  const before = totalStars(keys);
  const had = Object.keys(store.designs).length;
  const merged = mergeCarried(carried(), brought);
  store.levels = merged.levels;
  store.designs = merged.designs;
  store.settings = { ...store.settings, seenLessons: merged.seenLessons };
  settings.value = store.settings;
  write();
  progressVersion.value++;
  return { stars: totalStars(keys) - before, bridges: Object.keys(store.designs).length - had };
}

export function resetProgress(): void {
  const keep = store.settings;
  store = defaults();
  store.settings = { ...keep, seenLessons: [], tips: [] };
  settings.value = store.settings;
  write();
  progressVersion.value++;
}
