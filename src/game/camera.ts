import type { Bounds } from '../sim/types';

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

  sx(x: number): number {
    return this.width / 2 + (x - this.cx + this.shake) * this.scale;
  }

  sy(y: number): number {
    return this.height / 2 - (y - this.cy) * this.scale;
  }

  wx(sx: number): number {
    return this.cx + (sx - this.width / 2) / this.scale;
  }

  wy(sy: number): number {
    return this.cy - (sy - this.height / 2) / this.scale;
  }

  /** Frames `view` inside the part of the viewport left free by the HUD. */
  fit(view: Bounds, insets: Insets): void {
    const w = Math.max(50, this.width - insets.left - insets.right);
    const h = Math.max(50, this.height - insets.top - insets.bottom);
    this.scale = Math.min(w / (view.maxX - view.minX), h / (view.maxY - view.minY));
    this.minScale = this.scale * 0.55;
    this.maxScale = Math.max(this.scale * 4, 90);
    const midX = (view.minX + view.maxX) / 2;
    const midY = (view.minY + view.maxY) / 2;
    // Centre of the free area, in screen pixels, should show the centre of the view.
    const freeX = insets.left + w / 2;
    const freeY = insets.top + h / 2;
    this.cx = midX - (freeX - this.width / 2) / this.scale;
    this.cy = midY + (freeY - this.height / 2) / this.scale;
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
