import type { MaterialId } from '../sim/materials';
import type { Camera } from './camera';
import { MATERIAL_STYLE } from './themes';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  gravity: number;
  drag: number;
  /** 0 = dot, 1 = splinter (drawn along its velocity), 2 = confetti. */
  kind: number;
  spin: number;
}

interface Ring {
  x: number;
  y: number;
  r: number;
  grow: number;
  life: number;
  max: number;
  color: string;
  /** A true circle (joints) rather than a flattened one (impacts seen from the side). */
  round?: boolean;
}

/** Purely visual effects, simulated in world units but outside the physics. */
export class Effects {
  private particles: Particle[] = [];
  private rings: Ring[] = [];
  private rnd = 12345;

  private random(): number {
    this.rnd = (this.rnd * 1664525 + 1013904223) >>> 0;
    return this.rnd / 4294967296;
  }

  clear(): void {
    this.particles.length = 0;
    this.rings.length = 0;
  }

  breakAt(x: number, y: number, mat: MaterialId): void {
    const style = MATERIAL_STYLE[mat];
    this.rings.push({ x, y, r: 0.2, grow: 5, life: 0.35, max: 0.35, color: '255, 255, 255' });
    const count = mat === 'cable' ? 6 : mat === 'maincable' ? 10 : 14;
    for (let i = 0; i < count; i++) {
      const a = this.random() * Math.PI * 2;
      const v = 1.5 + this.random() * 5;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v + 2,
        life: 0.7 + this.random() * 0.7,
        max: 1.4,
        size: 0.05 + this.random() * 0.07,
        color: this.random() < 0.5 ? style.fill : style.edge,
        gravity: 9.8,
        drag: 0.6,
        kind: 1,
        spin: this.random() * 6,
      });
    }
  }

  splash(x: number, y: number, strength: number): void {
    const count = Math.min(40, Math.round(6 + strength * 5));
    this.rings.push({ x, y, r: 0.3, grow: 2 + strength * 0.4, life: 0.6, max: 0.6, color: '255, 255, 255' });
    for (let i = 0; i < count; i++) {
      const a = Math.PI / 2 + (this.random() - 0.5) * 1.6;
      const v = (2 + this.random() * 3.5) * Math.min(2.2, 0.6 + strength * 0.2);
      this.particles.push({
        x: x + (this.random() - 0.5) * 0.8,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 0.5 + this.random() * 0.6,
        max: 1.1,
        size: 0.05 + this.random() * 0.08,
        color: 'rgba(225, 245, 255, 0.95)',
        gravity: 9.8,
        drag: 0.3,
        kind: 0,
        spin: 0,
      });
    }
  }

  /** Droplets thrown up behind a wheel on a wet road; `back` is the side they fly to (-1 or 1). */
  spray(x: number, y: number, back: number, speed: number): void {
    for (let i = 0; i < 2; i++) {
      this.particles.push({
        x,
        y: y + 0.03,
        vx: back * (0.6 + this.random() * 1.6) * Math.min(1.6, speed / 5),
        vy: 0.9 + this.random() * 1.8,
        life: 0.25 + this.random() * 0.25,
        max: 0.5,
        size: 0.025 + this.random() * 0.03,
        color: 'rgba(226, 238, 250, 0.8)',
        gravity: 9.8,
        drag: 0.8,
        kind: 0,
        spin: 0,
      });
    }
  }

  /** A ring where a joint has just been placed. */
  pop(x: number, y: number): void {
    this.rings.push({ x, y, r: 0.16, grow: 2.6, life: 0.26, max: 0.26, color: '255, 255, 255', round: true });
  }

  dust(x: number, y: number, amount: number, color = 'rgba(214, 200, 180, 0.55)'): void {
    for (let i = 0; i < amount; i++) {
      this.particles.push({
        x: x + (this.random() - 0.5) * 0.6,
        y: y + this.random() * 0.1,
        vx: (this.random() - 0.5) * 2.4,
        vy: 0.4 + this.random() * 1.2,
        life: 0.5 + this.random() * 0.5,
        max: 1,
        size: 0.12 + this.random() * 0.16,
        color,
        gravity: -0.6,
        drag: 2.2,
        kind: 0,
        spin: 0,
      });
    }
  }

  /**
   * Where a boulder strikes: chips of what it struck fly off the surface, whose normal is (nx, ny),
   * in a ring of dust. `power` goes from 0, a knock, to 1, a blow at full speed.
   */
  impact(x: number, y: number, nx: number, ny: number, power: number, colors: readonly string[], dust: string): void {
    this.rings.push({ x, y, r: 0.25, grow: 3 + 4 * power, life: 0.3 + 0.15 * power, max: 0.45, color: '255, 250, 240' });
    const chips = Math.round(6 + 16 * power);
    const lean = Math.atan2(ny, nx);
    for (let i = 0; i < chips; i++) {
      // Thrown back from the surface, in a wide fan.
      const a = lean + (this.random() - 0.5) * 2.5;
      const v = (2 + this.random() * 6) * (0.5 + 0.7 * power);
      this.particles.push({
        x: x + (this.random() - 0.5) * 0.3,
        y: y + (this.random() - 0.5) * 0.3,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v + 1,
        life: 0.6 + this.random() * 0.8,
        max: 1.4,
        size: 0.04 + this.random() * 0.07,
        color: colors[Math.floor(this.random() * colors.length)],
        gravity: 9.8,
        drag: 0.5,
        kind: 1,
        spin: this.random() * 6,
      });
    }
    const puffs = Math.round(5 + 9 * power);
    for (let i = 0; i < puffs; i++) {
      const a = lean + (this.random() - 0.5) * 2.8;
      const v = 0.6 + this.random() * 2.2;
      this.particles.push({
        x: x + (this.random() - 0.5) * 0.5,
        y: y + (this.random() - 0.5) * 0.2,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 0.5 + this.random() * 0.7,
        max: 1.2,
        size: 0.14 + this.random() * 0.22,
        color: dust,
        gravity: -0.5,
        drag: 2.4,
        kind: 0,
        spin: 0,
      });
    }
  }

  /** A wisp left in the air behind a boulder. */
  wisp(x: number, y: number): void {
    this.particles.push({
      x: x + (this.random() - 0.5) * 0.15,
      y: y + (this.random() - 0.5) * 0.15,
      vx: (this.random() - 0.5) * 0.3,
      vy: (this.random() - 0.5) * 0.3,
      life: 0.35 + this.random() * 0.25,
      max: 0.6,
      size: 0.07 + this.random() * 0.07,
      color: 'rgba(226, 220, 210, 0.45)',
      gravity: -0.2,
      drag: 1.5,
      kind: 0,
      spin: 0,
    });
  }

  confetti(x: number, y: number): void {
    const colors = ['#ff6b4a', '#ffd166', '#18a999', '#2f6fed', '#f472b6', '#ffffff'];
    for (let i = 0; i < 70; i++) {
      const a = Math.PI / 2 + (this.random() - 0.5) * 1.5;
      const v = 5 + this.random() * 8;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 1.6 + this.random() * 1.2,
        max: 2.8,
        size: 0.1 + this.random() * 0.08,
        color: colors[Math.floor(this.random() * colors.length)],
        // Unequal paper: some pieces shoot high, others flutter down early.
        gravity: 4.5 + this.random() * 3.5,
        drag: 0.8 + this.random() * 1.5,
        kind: 2,
        spin: this.random() * 10,
      });
    }
  }

  update(dt: number): void {
    const ps = this.particles;
    let alive = 0;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      p.life -= dt;
      if (p.life <= 0) continue;
      p.vy -= p.gravity * dt;
      const k = Math.max(0, 1 - p.drag * dt);
      p.vx *= k;
      p.vy *= k;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.spin += dt * 9;
      ps[alive++] = p;
    }
    ps.length = alive;
    let ringsAlive = 0;
    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) continue;
      r.r += r.grow * dt;
      this.rings[ringsAlive++] = r;
    }
    this.rings.length = ringsAlive;
  }

  draw(ctx: CanvasRenderingContext2D, cam: Camera): void {
    const s = cam.scale;
    for (const r of this.rings) {
      const a = r.life / r.max;
      ctx.strokeStyle = `rgba(${r.color}, ${0.8 * a})`;
      ctx.lineWidth = Math.max(1.5, s * 0.08 * a);
      ctx.beginPath();
      ctx.ellipse(cam.sx(r.x), cam.sy(r.y), r.r * s, r.r * s * (r.round ? 1 : 0.35), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const p of this.particles) {
      const a = Math.min(1, (p.life / p.max) * 2);
      ctx.globalAlpha = a;
      const x = cam.sx(p.x);
      const y = cam.sy(p.y);
      const size = Math.max(1.5, p.size * s);
      if (p.kind === 0) {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(x, y, size, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(p.spin);
        ctx.fillStyle = p.color;
        if (p.kind === 1) ctx.fillRect(-size * 1.8, -size * 0.45, size * 3.6, size * 0.9);
        else ctx.fillRect(-size, -size * 0.6 * Math.cos(p.spin * 1.7), size * 2, size * 1.2 * Math.cos(p.spin * 1.7));
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  }
}
