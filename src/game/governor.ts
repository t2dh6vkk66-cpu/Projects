/**
 * Keeps the game fluid on a device that cannot fill its screen fast enough: it then draws
 * fewer pixels rather than fewer frames.
 *
 * Nothing happens above 25 frames per second, so a display the system caps at 30 (low power
 * mode) keeps its full sharpness. And a step that does not make frames come faster is undone:
 * the screen was not what held the game back.
 */
const STEPS = [1, 0.75, 0.56];
/** Frames slower than this are too slow (ms). */
const SLOW = 40;
/** How long frames must stay slow before acting, and how long a step is judged (s). */
const PATIENCE = 3;

export class Governor {
  /** Share of the screen's pixel density that is drawn. */
  scale = 1;
  private step = 0;
  private average = 16;
  private slowFor = 0;
  private trial = 0;
  private before = 0;

  constructor(private active = true) {}

  /**
   * Takes the time since the previous frame (s); true when `scale` has just changed.
   *
   * `covered`: a sheet is up over the picture. A sheet that scrolls over a moving canvas costs
   * frames by itself (a quarter to a half of them in the iOS simulators): those frames say nothing
   * of what the scene costs, so they are not counted, and a step under trial when a sheet comes up
   * is judged afresh once the sheet is gone.
   */
  frame(elapsed: number, covered = false): boolean {
    if (!this.active || elapsed <= 0) return false;
    if (covered) {
      this.slowFor = 0;
      if (this.trial > 0) this.trial = PATIENCE;
      return false;
    }
    // One long gap is the app coming back from the background: it must not count for much.
    const dt = Math.min(elapsed, 0.25);
    this.average += (dt * 1000 - this.average) * 0.06;
    if (this.trial > 0) {
      this.trial -= dt;
      if (this.trial > 0) return false;
      if (this.average > this.before * 0.85) {
        this.active = false;
        return this.set(this.step - 1);
      }
      this.slowFor = 0;
      return false;
    }
    this.slowFor = this.average > SLOW ? this.slowFor + dt : Math.max(0, this.slowFor - 2 * dt);
    if (this.slowFor < PATIENCE || this.step >= STEPS.length - 1) return false;
    this.before = this.average;
    this.trial = PATIENCE;
    this.slowFor = 0;
    return this.set(this.step + 1);
  }

  private set(step: number): boolean {
    this.step = step;
    this.scale = STEPS[step];
    return true;
  }
}

// Screenshots taken by the test tools must not depend on how fast the test machine is.
const automated = typeof navigator !== 'undefined' && navigator.webdriver === true && !(globalThis as { __adaptive?: boolean }).__adaptive;

/** One governor for the whole session: every canvas of the game follows it. */
export const governor = new Governor(!automated);
