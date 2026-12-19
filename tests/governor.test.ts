import { describe, expect, it } from 'vitest';
import { Governor } from '../src/game/governor';

/** Runs `seconds` of frames `ms` apart, under a sheet or not; returns how many times the scale changed. */
function run(g: Governor, ms: number, seconds: number, covered = false): number {
  let changes = 0;
  for (let t = 0; t < seconds; t += ms / 1000) if (g.frame(ms / 1000, covered)) changes++;
  return changes;
}

describe('render governor', () => {
  it('leaves a fluid game alone, and a display capped at 30 frames per second too', () => {
    const g = new Governor();
    expect(run(g, 16.7, 30)).toBe(0);
    expect(run(g, 33.3, 30)).toBe(0);
    expect(g.scale).toBe(1);
  });

  it('draws fewer pixels when frames stay slow, and keeps the gain', () => {
    const g = new Governor();
    expect(run(g, 55, 2)).toBe(0);
    expect(run(g, 55, 3)).toBe(1);
    expect(g.scale).toBe(0.75);
    // The smaller picture is drawn faster: the step is kept.
    expect(run(g, 30, 20)).toBe(0);
    expect(g.scale).toBe(0.75);
  });

  it('goes one step further if that was not enough', () => {
    const g = new Governor();
    run(g, 80, 4);
    expect(g.scale).toBe(0.75);
    // Faster, but still under 25 frames per second: a second step follows.
    expect(run(g, 60, 7)).toBe(1);
    expect(g.scale).toBe(0.56);
    // There is no third step.
    expect(run(g, 45, 30)).toBe(0);
    expect(g.scale).toBe(0.56);
  });

  it('undoes a step that did not help, and then stays out of the way', () => {
    const g = new Governor();
    run(g, 55, 5);
    expect(g.scale).toBe(0.75);
    expect(run(g, 55, 5)).toBe(1);
    expect(g.scale).toBe(1);
    expect(run(g, 55, 30)).toBe(0);
    expect(g.scale).toBe(1);
  });

  it('ignores the pause of an app coming back from the background and brief hiccups', () => {
    const g = new Governor();
    run(g, 16.7, 5);
    expect(g.frame(4)).toBe(false);
    for (let i = 0; i < 20; i++) {
      run(g, 16.7, 2);
      run(g, 120, 0.4);
    }
    expect(g.scale).toBe(1);
  });

  it('acts even when the game crawls', () => {
    const g = new Governor();
    expect(run(g, 330, 6)).toBe(1);
    expect(g.scale).toBe(0.75);
  });

  it('does nothing when switched off', () => {
    const g = new Governor(false);
    expect(run(g, 80, 20)).toBe(0);
    expect(g.scale).toBe(1);
  });
  it('does not count the frames drawn under a sheet: a sheet costs frames by itself', () => {
    // Seen in the iOS simulators: 18 frames a second under a result sheet, 30 without it. The
    // canvas used to lose a quarter of its sharpness 3.4 s after the sheet came up.
    const g = new Governor();
    expect(run(g, 33, 10)).toBe(0);
    expect(run(g, 55, 20, true)).toBe(0);
    expect(g.scale).toBe(1);
    // The sheet closed: the scene is judged on its own frames again, from scratch.
    expect(run(g, 33, 10)).toBe(0);
    expect(run(g, 55, 2)).toBe(0);
    expect(g.scale).toBe(1);
    expect(run(g, 55, 2)).toBe(1);
    expect(g.scale).toBe(0.75);
  });

  it('judges a step that a sheet interrupted on the frames that follow the sheet', () => {
    // The scene is slow: a step is tried. A sheet comes up before the trial ends.
    const slow = new Governor();
    expect(run(slow, 55, 5)).toBe(1);
    expect(slow.scale).toBe(0.75);
    expect(run(slow, 70, 6, true)).toBe(0);
    // The sheet is gone and the frames come no faster than before the step: it did not help.
    expect(run(slow, 55, 4)).toBe(1);
    expect(slow.scale).toBe(1);
    // The same, where the smaller picture is drawn faster: the step is kept, whatever the sheet cost.
    const helped = new Governor();
    expect(run(helped, 55, 5)).toBe(1);
    expect(run(helped, 70, 6, true)).toBe(0);
    expect(run(helped, 30, 10)).toBe(0);
    expect(helped.scale).toBe(0.75);
  });
});
