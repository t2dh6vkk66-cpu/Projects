import type { DesignMember, QuakeDef } from '../sim/types';
import type { World } from '../sim/world';
import type { Camera } from './camera';

type Ctx = CanvasRenderingContext2D;

/**
 * What an earthquake did to the deck before anything gave way: how far its joint that swung most
 * went from where it rested, and how many times further that is than the same shaking would take a
 * bridge that merely followed it (its sag at rest, times the shaking at that moment over gravity).
 * A bridge that follows stays under three; one that swings in time with the ground goes further at
 * each swing, and is past four when it gives way.
 */
export interface Swing {
  /** m. */
  amplitude: number;
  gain: number;
  /** Abscissa of the joint that swung most, on the plan. */
  x: number;
}

/** From this gain on, and this far, the swing is called by its name on the result sheet. */
const RESONANCE_GAIN = 3.5;
const RESONANCE_SWING = 0.15;
/** Joints this close to the piece that gave way, along the road, are of its span: m. */
const SPAN_REACH = 14;

/**
 * Watches the deck during a test in an earthquake, once a frame: for the result sheet (`result`),
 * and to draw where the deck rested under the deck that swings (`draw`), so that the swing reads
 * against something that does not move.
 */
export class SwingMeter {
  private readonly nodes: number[] = [];
  private readonly planY: number[] = [];
  private readonly planX: number[] = [];
  /** Pairs of indices into `nodes`: the pieces of deck, for the line of the deck at rest. */
  private readonly pieces: number[] = [];
  private restX: Float64Array | null = null;
  private restY: Float64Array | null = null;
  /** How far each joint has been from its rest before anything gave way, m. */
  private most: Float64Array = new Float64Array(0);
  /** Furthest any joint is from its rest at this instant, m: the line is drawn from a hand's breadth. */
  private now = 0;

  constructor(
    world: World,
    members: readonly DesignMember[],
    private readonly quake: QuakeDef,
  ) {
    const seen = new Map<number, number>();
    const index = (x: number, y: number): number => {
      const node = world.nodeAt(x, y);
      if (node < 0) return -1;
      let i = seen.get(node);
      if (i === undefined) {
        i = this.nodes.length;
        seen.set(node, i);
        this.nodes.push(node);
        this.planX.push(x);
        this.planY.push(y);
      }
      return i;
    };
    for (const m of members) {
      if (m.mat !== 'road') continue;
      const a = index(m.x1, m.y1);
      const b = index(m.x2, m.y2);
      if (a >= 0 && b >= 0) this.pieces.push(a, b);
    }
  }

  sample(world: World): void {
    const n = this.nodes.length;
    if (!n) return;
    if (!this.restY) {
      // Where the deck rests under its own weight: taken as the shaking begins, or, if it begins
      // before the bridge has settled, once it has.
      if (world.time < Math.max(this.quake.start, 1.4)) return;
      this.restX = new Float64Array(n);
      this.restY = new Float64Array(n);
      this.most = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        this.restX[i] = world.x[this.nodes[i]];
        this.restY[i] = world.y[this.nodes[i]];
      }
    }
    const intact = world.breaks.length === 0;
    let now = 0;
    for (let i = 0; i < n; i++) {
      const d = Math.abs(world.y[this.nodes[i]] - this.restY[i]);
      if (d > now) now = d;
      if (intact && d > this.most[i]) this.most[i] = d;
    }
    this.now = intact ? now : 0;
  }

  /**
   * The swing of the span that gave way first, at `x` on the plan and at time `t`: undefined if it
   * gave way outside the shaking, or if its deck only followed the ground.
   */
  result(x: number, t: number): Swing | undefined {
    if (!this.restY || t < this.quake.start || t > this.quake.start + this.quake.duration) return undefined;
    let at = -1;
    for (let i = 0; i < this.nodes.length; i++) {
      if (Math.abs(this.planX[i] - x) > SPAN_REACH) continue;
      if (at < 0 || this.most[i] > this.most[at]) at = i;
    }
    if (at < 0) return undefined;
    const sag = Math.max(0.01, this.planY[at] - this.restY[at]);
    // What the shaking had reached by then: it swells and dies down as sin².
    const swell = Math.max(0.2, Math.sin((Math.PI * (t - this.quake.start)) / this.quake.duration) ** 2);
    const follows = sag * (((this.quake.vertical ?? 0) * swell) / 9.81);
    const gain = this.most[at] / Math.max(0.01, follows);
    if (gain < RESONANCE_GAIN || this.most[at] < RESONANCE_SWING) return undefined;
    return { amplitude: this.most[at], gain, x: this.planX[at] };
  }

  /**
   * The line of the deck where it rested, dashed, under each piece that is more than a hand away
   * from it: what swings is then seen against what it swings about.
   */
  draw(ctx: Ctx, cam: Camera, world: World): void {
    if (!this.restX || !this.restY || this.now < 0.08) return;
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.lineWidth = Math.max(1.5, cam.scale * 0.06);
    ctx.setLineDash([Math.max(4, cam.scale * 0.35), Math.max(4, cam.scale * 0.3)]);
    ctx.lineCap = 'butt';
    ctx.beginPath();
    for (let k = 0; k < this.pieces.length; k += 2) {
      const a = this.pieces[k];
      const b = this.pieces[k + 1];
      const away = Math.max(Math.abs(world.y[this.nodes[a]] - this.restY[a]), Math.abs(world.y[this.nodes[b]] - this.restY[b]));
      if (away < 0.08) continue;
      ctx.moveTo(cam.sx(this.restX[a]), cam.sy(this.restY[a]));
      ctx.lineTo(cam.sx(this.restX[b]), cam.sy(this.restY[b]));
    }
    ctx.stroke();
    ctx.restore();
  }
}
