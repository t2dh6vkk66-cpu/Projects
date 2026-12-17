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
}

interface Streak {
  x: number;
  y: number;
  seed: number;
}

/** Purely visual effects, simulated in world units but outside the physics. */
export class Effects {
  private particles: Particle[] = [];
  private rings: Ring[] = [];
  private streaks: Streak[] = [];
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
    const count = mat === 'cable' ? 6 : 14;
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

  dust(x: number, y: number, amount: number): void {
    for (let i = 0; i < amount; i++) {
      this.particles.push({
        x: x + (this.random() - 0.5) * 0.6,
        y: y + this.random() * 0.1,
        vx: (this.random() - 0.5) * 2.4,
        vy: 0.4 + this.random() * 1.2,
        life: 0.5 + this.random() * 0.5,
        max: 1,
        size: 0.12 + this.random() * 0.16,
        color: 'rgba(214, 200, 180, 0.55)',
        gravity: -0.6,
        drag: 2.2,
        kind: 0,
        spin: 0,
      });
    }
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
        gravity: 6,
        drag: 1.4,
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
      ctx.ellipse(cam.sx(r.x), cam.sy(r.y), r.r * s, r.r * s * 0.35, 0, 0, Math.PI * 2);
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

  /** Streaks carried by the wind, so that it can be seen. */
  drawWind(ctx: CanvasRenderingContext2D, cam: Camera, dt: number, windX: number, windY: number): void {
    const speed = Math.hypot(windX, windY);
    if (speed < 0.5) return;
    const left = cam.wx(0) - 3;
    const right = cam.wx(cam.width) + 3;
    const bottom = cam.wy(cam.height);
    const top = cam.wy(0);
    const wide = right - left;
    const tall = top - bottom;
    const want = Math.round(Math.min(70, 16 + speed * 1.8));
    while (this.streaks.length < want) this.streaks.push({ x: left + this.random() * wide, y: bottom + this.random() * tall, seed: this.random() });
    this.streaks.length = want;
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1, cam.scale * 0.04);
    for (const st of this.streaks) {
      const k = 0.7 + st.seed * 0.6;
      st.x += windX * k * dt;
      st.y += (windY * k + Math.sin(st.x * 0.6 + st.seed * 20) * 0.6) * dt;
      if (st.x > right) st.x -= wide;
      else if (st.x < left) st.x += wide;
      if (st.y > top) st.y -= tall;
      else if (st.y < bottom) st.y += tall;
      const len = Math.min(2.6, 0.05 * speed * k + 0.2);
      const ux = windX / speed;
      const uy = windY / speed;
      ctx.strokeStyle = `rgba(255, 255, 255, ${Math.min(0.55, 0.12 + speed * 0.012) * (0.5 + st.seed * 0.5)})`;
      ctx.beginPath();
      ctx.moveTo(cam.sx(st.x), cam.sy(st.y));
      ctx.lineTo(cam.sx(st.x - ux * len), cam.sy(st.y - uy * len));
      ctx.stroke();
    }
  }
}
