/**
 * Gives back at once the pixels of a canvas that will not be drawn again.
 *
 * A canvas left behind keeps its pixels until the garbage collector finds it, and the collector
 * looks at the memory of scripts, where a canvas of twenty megabytes weighs a few bytes. iOS
 * allows a page a fixed amount of canvas memory; past it, a new canvas stays blank. Going from
 * level to level leaves a screenful of pixels behind each time: they are handed back here.
 */
export function releaseCanvas(canvas: HTMLCanvasElement | null | undefined): void {
  if (!canvas) return;
  canvas.width = 0;
  canvas.height = 0;
}
