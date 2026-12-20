import { ground, points, viewBox, type LevelDef } from '../data/level-types';
import { sky } from '../data/weather';
import { Blueprint } from '../sim/design';
import { sceneDrawn } from '../native';
import { PHYSICS_HZ, World } from '../sim/world';
import { Camera } from './camera';
import { drawWorld } from './draw-structure';
import { drawVehicle } from './draw-vehicles';
import { governor } from './governor';
import { releaseCanvas } from './release';
import { Scenery } from './scenery';
import { THEMES } from './themes';
import { weatherLook } from './weather-look';

function showcase(): LevelDef {
  const anchors = points([0, 0], [24, 0], [0, -4], [24, -4]);
  const b = new Blueprint(anchors).road(0, 0, 24, 0);
  // A Pratt truss: steel top chord, wooden posts, cable diagonals, and struts off the low anchors.
  b.steel([0, 0], [2, 2], [4, 3], [6, 3], [8, 3], [10, 3], [12, 3]);
  for (const x of [2, 4, 6, 8, 10, 12]) b.wood([x, x === 2 ? 2 : 3], [x, 0]);
  b.cable([2, 2], [4, 0]).cable([4, 3], [6, 0]).cable([6, 3], [8, 0]).cable([8, 3], [10, 0]).cable([10, 3], [12, 0]);
  b.cable([8, 0], [10, 3]).cable([10, 0], [12, 3]);
  b.wood([0, -4], [2, 0]).wood([0, -4], [2, -2], [4, 0]).wood([2, -2], [2, 0]);
  b.mirror(12);
  return {
    id: 'vitrine',
    world: 1,
    name: '',
    concept: '',
    brief: '',
    terrain: [ground([0, 0], [0, -4], [1.5, -9], [22.5, -9], [24, -4], [24, 0])],
    anchors,
    // They set off from beyond the left edge of the picture, whatever its shape: nothing appears out of thin air.
    vehicles: [
      { type: 'car', x: -9, goalX: 46 },
      { type: 'van', x: -18, goalX: 52, delay: 0.4 },
      { type: 'scooter', x: -25, goalX: 58, delay: 0.8 },
    ],
    bounds: { minX: -60, maxX: 100, minY: -40, maxY: 40 },
    view: viewBox(-6, 30, -8, 10),
    water: { level: -6.2, waveAmp: 0.12, waveLength: 9, wavePeriod: 3.5 },
    materials: ['road', 'wood', 'steel', 'cable'],
    budget: 0,
    expertBudget: 0,
    hints: [],
    solution: b.build(),
    ...sky.clear(),
    theme: 'meadow',
  };
}

/** A bridge with traffic rolling over it, forever: the backdrop of the menus. */
export class Attract {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly level = showcase();
  private readonly scenery = new Scenery(this.level, THEMES.meadow, weatherLook('clear'));
  private readonly camera = new Camera();
  private world = new World(this.level, this.level.solution);
  private raf = 0;
  private last = 0;
  private clock = 0;
  private rest = 0;
  private dpr = 1;
  /** The governor's scale this canvas was last sized for. */
  private drawn = 1;
  /** The scene only runs while it can be seen. */
  active = true;
  private readonly observer: ResizeObserver;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    this.resize();
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    this.observer.disconnect();
    this.scenery.dispose();
    releaseCanvas(this.canvas);
  }

  private resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return;
    this.drawn = governor.scale;
    this.dpr = Math.min(2.5, window.devicePixelRatio || 1) * governor.scale;
    this.canvas.width = Math.round(rect.width * this.dpr);
    this.canvas.height = Math.round(rect.height * this.dpr);
    const cam = this.camera;
    cam.width = rect.width;
    cam.height = rect.height;
    // Cover the screen, keeping the bridge in the lower part where the menu leaves it visible.
    // Upright, the whole bridge is kept in the picture; sideways, the scene fills it.
    cam.scale = rect.height > rect.width ? rect.width / 31 : Math.max(rect.width / 34, rect.height / 30);
    cam.cx = 12;
    // The deck sits three quarters of the way down, clear of the menu.
    cam.cy = (rect.height * 0.75 - rect.height / 2) / cam.scale;
    // Resizing wipes the canvas: it is redrawn at once, so that no empty frame is ever shown.
    if (this.active && this.raf) this.draw();
  }

  private frame = (now: number): void => {
    this.raf = requestAnimationFrame(this.frame);
    const elapsed = (now - this.last) / 1000;
    const dt = Math.min(0.05, Math.max(0, elapsed));
    this.last = now;
    // Drawn below, or hidden behind a page that is already there: either way the screen is ready.
    sceneDrawn();
    if (!this.active) return;
    // The governor may also have acted while a level was on screen.
    if (governor.frame(elapsed) || this.drawn !== governor.scale) this.resize();
    this.clock += dt;
    const world = this.world;
    const steps = Math.min(200, Math.round(dt * PHYSICS_HZ));
    for (let i = 0; i < steps; i++) world.step();
    world.events.length = 0;
    // Once the last vehicle has left the picture, the next crossing begins: an empty bridge is dull.
    const gone = world.vehicles.every((v) => this.camera.sx(v.x - v.spec.length / 2) > this.camera.width + 20);
    if (world.status !== 'running' || gone) {
      this.rest += dt;
      if (this.rest > (world.status !== 'running' ? 2.5 : 0.2)) {
        this.rest = 0;
        this.world = new World(this.level, this.level.solution);
      }
    }
    this.draw();
  };

  private draw(): void {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const breeze = 1.5 + 0.5 * Math.sin(this.clock * 0.4);
    this.scenery.drawSky(ctx, this.camera, this.clock, breeze);
    this.scenery.drawHills(ctx, this.camera);
    this.scenery.drawGorge(ctx, this.camera, this.clock, this.world.time);
    this.scenery.drawTerrain(ctx, this.camera);
    this.scenery.drawProps(ctx, this.camera, this.clock, breeze);
    this.scenery.drawRoads(ctx, this.camera);
    drawWorld(ctx, this.camera, this.world, 'off', -1);
    for (const v of this.world.vehicles) drawVehicle(ctx, this.camera, v);
    this.scenery.drawWater(ctx, this.camera, this.clock, this.world.time);
  }
}
