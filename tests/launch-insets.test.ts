import { describe, expect, it } from 'vitest';
import { INSETS_LOOKS, INSETS_WAIT, SETTLE_LOOKS, SETTLE_WAIT, launchGate } from '../src/native';

/** The first scene is drawn at this time, in ms. */
const SCENE = 600;

/**
 * A launch: the gate is asked once a frame from the frame after the first scene, the insets arrive at a
 * given time (never: null). Tells when the launch screen lifts and after how many frames.
 */
function launch(insetsAt: number | null, frame: (n: number) => number = () => 16) {
  const mayLift = launchGate(SCENE);
  let now = SCENE;
  for (let n = 1; n <= 400; n++) {
    now += frame(n);
    if (mayLift(now, insetsAt !== null && insetsAt <= now ? insetsAt : null)) return { at: now, frames: n };
  }
  throw new Error('the launch screen was never lifted');
}

describe('the launch screen and the safe-area insets', () => {
  it('lifts one frame after the first scene when the insets were there before it', () => {
    expect(launch(SCENE - 300)).toEqual({ at: SCENE + 16, frames: 1 });
    expect(launch(SCENE)).toEqual({ at: SCENE + 16, frames: 1 });
  });

  it('gives a screen laid out again with late insets the time to reach the glass', () => {
    // The insets come during the third frame after the first scene: the fourth is the first to see them.
    const insets = SCENE + 40;
    const { at, frames } = launch(insets);
    expect(at).toBeGreaterThanOrEqual(insets + SETTLE_WAIT);
    expect(at).toBeLessThan(insets + SETTLE_WAIT + 16);
    expect(frames).toBeGreaterThanOrEqual(3 + SETTLE_LOOKS);
  });

  it('counts frames as well as time when the first frames are slow', () => {
    // As measured at a first launch: the frame after the first scene lasts 276 ms, the insets come 40 ms later.
    const slow = (n: number) => (n === 1 ? 276 : 16);
    const insets = SCENE + 316;
    const { at, frames } = launch(insets, slow);
    expect(at).toBeGreaterThanOrEqual(insets + SETTLE_WAIT);
    expect(frames).toBeGreaterThan(1 + SETTLE_LOOKS);
    // Frames of 200 ms all along: time alone would lift on the frame that follows the insets.
    const crawl = launch(SCENE + 250, () => 200);
    expect(crawl.frames).toBe(2 + SETTLE_LOOKS);
  });

  it('gives up after a bounded wait on a device that has no insets', () => {
    const { at, frames } = launch(null);
    expect(at).toBeGreaterThanOrEqual(SCENE + INSETS_WAIT);
    expect(at).toBeLessThan(SCENE + INSETS_WAIT + 16);
    expect(frames).toBeGreaterThanOrEqual(INSETS_LOOKS);
    // With slow frames the page has still been given several chances to hear of its insets.
    expect(launch(null, () => 300).frames).toBe(INSETS_LOOKS);
  });

  it('still waits for insets that come at the very end of that wait', () => {
    const insets = SCENE + INSETS_WAIT - 10;
    expect(launch(insets).at).toBeGreaterThanOrEqual(insets + SETTLE_WAIT);
  });
});
