import { describe, expect, it } from 'vitest';
import { PRESS_SLACK, TAP_TRAVEL, pressGuard, strayed } from '../src/ui/press';

/** A button 100 wide and 44 high, with its corner at (200, 300). */
const BUTTON = { left: 200, top: 300, right: 300, bottom: 344 };

/** An element of the page, as far as the guard looks at one. */
function element(box: typeof BUTTON, parent: { tag: string; box: typeof BUTTON } | null = null) {
  return {
    closest: (selector: string) => (parent && selector.split(', ').includes(parent.tag) ? { getBoundingClientRect: () => parent.box } : null),
    getBoundingClientRect: () => box,
  } as unknown as EventTarget;
}

const BUTTON_ICON = element({ left: 240, top: 312, right: 260, bottom: 332 }, { tag: 'button', box: BUTTON });

function scene() {
  let time = 0;
  const guard = pressGuard(() => time);
  const pointer = (x: number, y: number, pointerType = 'touch', isPrimary = true) => ({ pointerType, isPrimary, clientX: x, clientY: y });
  /** A click as the browser sends it after a lift; tells whether the guard swallowed it. */
  const click = (target: EventTarget, detail = 1, isTrusted = true) => {
    let stopped = 0;
    guard.click({ isTrusted, detail, target, preventDefault: () => stopped++, stopPropagation: () => stopped++ });
    return stopped === 2;
  };
  return {
    guard,
    pointer,
    click,
    wait: (ms: number) => (time += ms),
    /** A finger comes down, rests, slides to another place and stays there. */
    slide(from: [number, number], to: [number, number], pointerType = 'touch') {
      guard.down(pointer(from[0], from[1], pointerType));
      time += 200;
      for (let i = 1; i <= 10; i++) {
        guard.move(pointer(from[0] + ((to[0] - from[0]) * i) / 10, from[1] + ((to[1] - from[1]) * i) / 10, pointerType));
        time += 160;
      }
    },
    /** The same, and the finger lifts: the browser sends its click a moment later. */
    press(from: [number, number], to: [number, number], pointerType = 'touch') {
      this.slide(from, to, pointerType);
      time += 1000;
      guard.up(pointer(to[0], to[1], pointerType));
      time += 5;
    },
  };
}

describe('straying from a button', () => {
  it('keeps a finger that is on the button, or around its edge', () => {
    expect(strayed(BUTTON, 250, 320)).toBe(false);
    expect(strayed(BUTTON, 200 - PRESS_SLACK, 300 - PRESS_SLACK)).toBe(false);
    expect(strayed(BUTTON, 300 + PRESS_SLACK, 344 + PRESS_SLACK)).toBe(false);
  });

  it('lets go of a finger beyond the edge, on any side', () => {
    expect(strayed(BUTTON, 199 - PRESS_SLACK, 320)).toBe(true);
    expect(strayed(BUTTON, 301 + PRESS_SLACK, 320)).toBe(true);
    expect(strayed(BUTTON, 250, 299 - PRESS_SLACK)).toBe(true);
    expect(strayed(BUTTON, 250, 345 + PRESS_SLACK)).toBe(true);
  });
});

describe('a press that changes its mind', () => {
  it('is dropped when the finger rested on a button, slid far away and lifted', () => {
    const s = scene();
    s.press([250, 320], [250, 720]);
    expect(s.click(BUTTON_ICON)).toBe(true);
  });

  it('is dropped just the same if the click comes while the finger is still sliding', () => {
    const s = scene();
    s.slide([250, 320], [250, 720]);
    expect(s.click(BUTTON_ICON)).toBe(true);
    // And again if another one follows the lift.
    s.guard.up(s.pointer(250, 720));
    expect(s.click(BUTTON_ICON)).toBe(true);
  });

  it('goes through for a finger that is held down without moving', () => {
    const s = scene();
    s.guard.down(s.pointer(250, 320));
    s.wait(1500);
    expect(s.click(BUTTON_ICON)).toBe(false);
  });

  it('goes through for a plain tap', () => {
    const s = scene();
    s.press([250, 320], [252, 321]);
    expect(s.click(BUTTON_ICON)).toBe(false);
  });

  it('goes through when the finger slid but lifted on the button', () => {
    const s = scene();
    s.press([210, 320], [290, 330]);
    expect(s.click(BUTTON_ICON)).toBe(false);
  });

  it('goes through when the finger lifted just off the edge', () => {
    const s = scene();
    s.press([290, 320], [300 + PRESS_SLACK, 320]);
    expect(s.click(BUTTON_ICON)).toBe(false);
  });

  it('measures the button, not the icon inside it that was touched', () => {
    const s = scene();
    // Off the icon by far more than the slack, yet still on the button.
    s.press([250, 320], [205, 340]);
    expect(s.click(BUTTON_ICON)).toBe(false);
  });

  it('takes the whole row of a switch as the thing pressed', () => {
    const row = { left: 20, top: 100, right: 380, bottom: 156 };
    const knob = element({ left: 320, top: 112, right: 371, bottom: 143 }, { tag: 'label', box: row });
    const s = scene();
    s.press([340, 128], [60, 130]);
    expect(s.click(knob)).toBe(false);
    s.press([340, 128], [340, 400]);
    expect(s.click(knob)).toBe(true);
  });

  it('goes through for a tap on a button that moved away under the finger', () => {
    const s = scene();
    s.press([250, 320], [251, 322]);
    // The sheet that carries the button has slid up since the finger came down.
    const moved = element(BUTTON, { tag: 'button', box: { left: 200, top: 100, right: 300, bottom: 144 } });
    expect(s.click(moved)).toBe(false);
    expect(Math.hypot(1, 2)).toBeLessThan(TAP_TRAVEL);
  });

  it('judges something that is not a button by its own outline', () => {
    const backdrop = element({ left: 0, top: 0, right: 1366, bottom: 1024 });
    const s = scene();
    s.press([100, 100], [900, 700]);
    expect(s.click(backdrop)).toBe(false);
  });

  it('leaves the mouse alone', () => {
    const s = scene();
    s.press([250, 320], [250, 720], 'mouse');
    expect(s.click(BUTTON_ICON)).toBe(false);
  });

  it('treats a stylus like a finger', () => {
    const s = scene();
    s.press([250, 320], [250, 720], 'pen');
    expect(s.click(BUTTON_ICON)).toBe(true);
  });

  it('ignores the other fingers of a pinch', () => {
    const s = scene();
    s.guard.down(s.pointer(250, 320));
    s.guard.down(s.pointer(600, 600, 'touch', false));
    s.guard.move(s.pointer(800, 800, 'touch', false));
    s.guard.up(s.pointer(900, 900, 'touch', false));
    s.guard.up(s.pointer(251, 321));
    expect(s.click(BUTTON_ICON)).toBe(false);
  });

  it('leaves alone the clicks that no finger made', () => {
    const s = scene();
    // Return on a keyboard, right after a slide across the screen.
    s.press([250, 320], [250, 720]);
    expect(s.click(BUTTON_ICON, 0)).toBe(false);
    // A click the game sends itself.
    s.press([250, 320], [250, 720]);
    expect(s.click(BUTTON_ICON, 1, false)).toBe(false);
    // A click long after the finger left.
    s.press([250, 320], [250, 720]);
    s.wait(2000);
    expect(s.click(BUTTON_ICON)).toBe(false);
  });

  it('judges each click once: the one a switch passes on to its box goes through', () => {
    const s = scene();
    s.press([250, 320], [252, 321]);
    expect(s.click(BUTTON_ICON)).toBe(false);
    expect(s.click(BUTTON_ICON)).toBe(false);
  });

  it('forgets a press the system took over', () => {
    const s = scene();
    s.guard.down(s.pointer(250, 320));
    s.guard.cancel(s.pointer(250, 500));
    s.guard.up(s.pointer(250, 720));
    expect(s.click(BUTTON_ICON)).toBe(false);
  });

  it('starts afresh with each press', () => {
    const s = scene();
    s.press([250, 320], [250, 720]);
    s.press([250, 320], [250, 321]);
    expect(s.click(BUTTON_ICON)).toBe(false);
  });
});
