/**
 * A finger that rests on a button, then slides away, has changed its mind: a native button lets go.
 * iOS web views press it all the same, where the finger first came down, once it has rested long
 * enough to light the button up. This puts the native behaviour back.
 */

/** A finger that has moved less than this has not slid: it tapped, even on a button that moves under it (CSS pixels). */
export const TAP_TRAVEL = 20;

/** How far outside a button a sliding finger may be and still press it (CSS pixels). */
export const PRESS_SLACK = 24;

/** A click that comes later than this after a lift was not caused by it (ms). */
const CLICK_DELAY = 700;

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export function strayed(box: Box, x: number, y: number, slack = PRESS_SLACK): boolean {
  return x < box.left - slack || x > box.right + slack || y < box.top - slack || y > box.bottom + slack;
}

type Pointer = Pick<PointerEvent, 'pointerType' | 'isPrimary' | 'clientX' | 'clientY'>;
type Click = Pick<MouseEvent, 'isTrusted' | 'detail' | 'target' | 'preventDefault' | 'stopPropagation'>;

/** What was pressed: the whole row of a switch, the whole button, or failing that the thing itself. */
function pressed(target: EventTarget | null): Element | null {
  const el = target as Element | null;
  if (!el || typeof el.closest !== 'function') return null;
  return el.closest('label') ?? el.closest('button, a, input, select') ?? el;
}

/** The guard's reactions to the page's events, apart from the page itself. */
export function pressGuard(now: () => number = () => performance.now()) {
  /** The last press: where the finger came down, where it is or was last, and when it lifted (0 while it is down). */
  let press: { x0: number; y0: number; x: number; y: number; lifted: number } | null = null;
  // A mouse needs no help: the browser already compares where it went down and where it came up.
  const finger = (e: Pointer) => e.isPrimary && e.pointerType !== 'mouse';
  const follow = (e: Pointer) => {
    if (!press || press.lifted || !finger(e)) return false;
    press.x = e.clientX;
    press.y = e.clientY;
    return true;
  };
  return {
    down(e: Pointer): void {
      if (finger(e)) press = { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, lifted: 0 };
    },
    move(e: Pointer): void {
      follow(e);
    },
    up(e: Pointer): void {
      if (follow(e)) press!.lifted = now();
    },
    cancel(e: Pointer): void {
      if (finger(e)) press = null;
    },
    click(e: Click): void {
      const p = press;
      if (!p) return;
      // Each lift is judged once; a click that comes while the finger is still down leaves it to be judged again.
      if (p.lifted) press = null;
      // Clicks made by the keyboard (detail 0) or by the game itself are none of the finger's doing.
      if (!e.isTrusted || e.detail === 0 || (p.lifted && now() - p.lifted > CLICK_DELAY)) return;
      if (Math.hypot(p.x - p.x0, p.y - p.y0) <= TAP_TRAVEL) return;
      const box = pressed(e.target)?.getBoundingClientRect();
      if (!box || !strayed(box, p.x, p.y)) return;
      e.preventDefault();
      e.stopPropagation();
    },
  };
}

export function installPressGuard(): void {
  const guard = pressGuard();
  const watching = { capture: true, passive: true };
  document.addEventListener('pointerdown', guard.down, watching);
  document.addEventListener('pointermove', guard.move, watching);
  document.addEventListener('pointerup', guard.up, watching);
  document.addEventListener('pointercancel', guard.cancel, watching);
  document.addEventListener('click', guard.click, true);
}
