import { describe, expect, it } from 'vitest';
import { Governor } from '../src/game/governor';

/** Runs `seconds` of frames `ms` apart; returns how many times the scale changed. */
function run(g: Governor, ms: number, seconds: number): number {
  let changes = 0;
  for (let t = 0; t < seconds; t += ms / 1000) if (g.frame(ms / 1000)) changes++;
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
});
