import type { Bounds } from '../sim/types';

export interface Framing {
  cx: number;
  cy: number;
  scale: number;
}

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** Maps world coordinates (metres, y up) to screen coordinates (CSS pixels, y down). */
export class Camera {
  /** Pixels per metre. */
  scale = 30;
  /** World point shown at the centre of the viewport. */
  cx = 0;
  cy = 0;
  width = 1;
  height = 1;
  minScale = 6;
  maxScale = 160;
  /** Extra horizontal shift in metres (earthquake shake). */
  shake = 0;
  /** Extra vertical shift in metres (the jolt of a blow). */
  shakeY = 0;
  private goal: Framing | null = null;

  sx(x: number): number {
    return this.width / 2 + (x - this.cx + this.shake) * this.scale;
  }

  sy(y: number): number {
    return this.height / 2 - (y - this.cy + this.shakeY) * this.scale;
  }

  wx(sx: number): number {
    return this.cx + (sx - this.width / 2) / this.scale;
  }

  wy(sy: number): number {
    return this.cy - (sy - this.height / 2) / this.scale;
  }

  /** The framing that shows `view` inside the part of the viewport left free by the HUD. */
  framing(view: Bounds, insets: Insets): Framing {
    const w = Math.max(50, this.width - insets.left - insets.right);
    const h = Math.max(50, this.height - insets.top - insets.bottom);
    const scale = Math.min(w / (view.maxX - view.minX), h / (view.maxY - view.minY));
    const midX = (view.minX + view.maxX) / 2;
    const midY = (view.minY + view.maxY) / 2;
    // Centre of the free area, in screen pixels, should show the centre of the view.
    const freeX = insets.left + w / 2;
    const freeY = insets.top + h / 2;
    return { scale, cx: midX - (freeX - this.width / 2) / scale, cy: midY + (freeY - this.height / 2) / scale };
  }

  /** Jumps to a framing, which also becomes the reference for the zoom limits. */
  apply(f: Framing): void {
    this.goal = null;
    this.scale = f.scale;
    this.cx = f.cx;
    this.cy = f.cy;
    this.minScale = f.scale * 0.55;
    this.maxScale = Math.max(f.scale * 4, 90);
  }

  /** Glides towards a framing over the next few frames. */
  glideTo(f: Framing): void {
    this.minScale = Math.min(this.minScale, f.scale * 0.55);
    this.maxScale = Math.max(this.maxScale, f.scale * 4, 90);
    this.goal = f;
  }

  /** Stops a glide where it is: the player has taken over. */
  hold(): void {
    this.goal = null;
  }

  /** Ends a glide at once, where it was going. */
  settle(): void {
    const g = this.goal;
    if (!g) return;
    this.scale = g.scale;
    this.cx = g.cx;
    this.cy = g.cy;
    this.goal = null;
  }

  /** Whether the view is on its way somewhere. */
  get gliding(): boolean {
    return this.goal !== null;
  }

  update(dt: number): void {
    const g = this.goal;
    if (!g) return;
    const k = 1 - Math.exp(-dt * 7);
    this.scale *= Math.pow(g.scale / this.scale, k);
    this.cx += (g.cx - this.cx) * k;
    this.cy += (g.cy - this.cy) * k;
    if (Math.abs(g.cx - this.cx) * this.scale < 0.5 && Math.abs(g.cy - this.cy) * this.scale < 0.5 && Math.abs(g.scale / this.scale - 1) < 0.002) {
      this.scale = g.scale;
      this.cx = g.cx;
      this.cy = g.cy;
      this.goal = null;
    }
  }

  zoomAt(sx: number, sy: number, factor: number): void {
    const wx = this.wx(sx);
    const wy = this.wy(sy);
    this.scale = Math.min(this.maxScale, Math.max(this.minScale, this.scale * factor));
    this.cx = wx - (sx - this.width / 2) / this.scale;
    this.cy = wy + (sy - this.height / 2) / this.scale;
  }

  pan(dxPx: number, dyPx: number): void {
    this.cx -= dxPx / this.scale;
    this.cy += dyPx / this.scale;
  }

  /** Keeps the centre of the screen within the given region. */
  clamp(region: Bounds): void {
    this.cx = Math.min(region.maxX, Math.max(region.minX, this.cx));
    this.cy = Math.min(region.maxY, Math.max(region.minY, this.cy));
  }
}
