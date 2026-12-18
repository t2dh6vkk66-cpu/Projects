import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Preferences } from '@capacitor/preferences';
import { SplashScreen } from '@capacitor/splash-screen';

/** True inside the iOS or Android app; false when the game runs in a browser (development). */
export const isNative = Capacitor.isNativePlatform();
export const platform = Capacitor.getPlatform();

/** iPads have no vibration motor: the setting is only offered where it does something. */
export const hasHaptics = isNative && !/iPad|Macintosh/.test(navigator.userAgent);

let hapticsOn = true;

export function setHaptics(on: boolean): void {
  hapticsOn = on;
}

function buzz(run: () => Promise<void>): void {
  if (!hasHaptics || !hapticsOn) return;
  run().catch(() => {
    // A device without a haptic engine simply stays still.
  });
}

export const haptic = {
  /** A bar snaps into place, a button is pressed. */
  light: () => buzz(() => Haptics.impact({ style: ImpactStyle.Light })),
  /** Something broke. */
  heavy: () => buzz(() => Haptics.impact({ style: ImpactStyle.Heavy })),
  success: () => buzz(() => Haptics.notification({ type: NotificationType.Success })),
  failure: () => buzz(() => Haptics.notification({ type: NotificationType.Error })),
  /** The move is not allowed. */
  warning: () => buzz(() => Haptics.notification({ type: NotificationType.Warning })),
};

/**
 * Progress lives in localStorage, which the system may clear when the device
 * runs out of space. The app therefore keeps a copy in the native preferences.
 */
export async function restoreBackup(key: string): Promise<void> {
  if (!isNative) return;
  try {
    if (localStorage.getItem(key)) return;
    // The game must open even if the system never answers.
    const silence = new Promise<{ value: string | null }>((resolve) => setTimeout(() => resolve({ value: null }), 1200));
    const { value } = await Promise.race([Preferences.get({ key }), silence]);
    if (value && !localStorage.getItem(key)) localStorage.setItem(key, value);
  } catch {
    // Without a backup the game starts from what localStorage holds.
  }
}

let launching = isNative;

/**
 * The launch screen stays up until the game has drawn something to put in its place.
 * Whatever draws the first scene says so here, every frame if it likes: only the first call counts.
 */
export function sceneDrawn(): void {
  if (!launching) return;
  launching = false;
  // One more frame, and what was just drawn is on the glass.
  requestAnimationFrame(() => {
    SplashScreen.hide().catch(() => {});
  });
}

let pending: { key: string; value: string } | null = null;
let timer = 0;

export function backup(key: string, value: string): void {
  if (!isNative) return;
  pending = { key, value };
  if (timer) return;
  timer = window.setTimeout(flushBackup, 400);
}

function flushBackup(): void {
  timer = 0;
  const item = pending;
  pending = null;
  if (item) Preferences.set(item).catch(() => {});
}

/** Sets the app up as a full-screen game and wires the system events the game cares about. */
export function initNative(handlers: { onBack: () => boolean; onPause: () => void; onResume: () => void }): void {
  const pause = () => {
    flushBackup();
    handlers.onPause();
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
    else handlers.onResume();
  });
  if (!isNative) return;
  document.documentElement.classList.add('native');
  // The system's own word on the app leaving and returning, in case the page is not told.
  App.addListener('pause', pause).catch(() => {});
  App.addListener('resume', handlers.onResume).catch(() => {});
  // Android's back button: leave the current screen, or the app from the home screen.
  App.addListener('backButton', () => {
    if (!handlers.onBack()) App.exitApp().catch(() => {});
  }).catch(() => {});
}
