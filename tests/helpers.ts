import type { MaterialId } from '../src/sim/materials';
import { MATERIALS } from '../src/sim/materials';
import type { Design, DesignMember, LevelSim, Vec2 } from '../src/sim/types';
import { World } from '../src/sim/world';

export function member(x1: number, y1: number, x2: number, y2: number, mat: MaterialId): DesignMember {
  return { x1, y1, x2, y2, mat };
}

export function design(members: DesignMember[], floats: Vec2[] = []): Design {
  return { members, floats };
}

/** A level with nothing in it but anchors: the structure hangs in empty space. */
export function emptyLevel(anchors: Vec2[], extra: Partial<LevelSim> = {}): LevelSim {
  return {
    terrain: [],
    anchors,
    vehicles: [],
    bounds: { minX: -20, maxX: 20, minY: -20, maxY: 20 },
    ...extra,
  };
}

/** Two flat banks at height 0 separated by a gap from x = 0 to x = span. */
export function gapLevel(span: number, depth = 12, extra: Partial<LevelSim> = {}): LevelSim {
  const left: Vec2[] = [
    { x: -40, y: 0 },
    { x: 0, y: 0 },
    { x: 0, y: -depth },
    { x: -40, y: -depth },
  ];
  const right: Vec2[] = [
    { x: span, y: 0 },
    { x: span + 40, y: 0 },
    { x: span + 40, y: -depth },
    { x: span, y: -depth },
  ];
  return {
    terrain: [left, right],
    anchors: [
      { x: 0, y: 0 },
      { x: span, y: 0 },
    ],
    vehicles: [],
    bounds: { minX: -40, maxX: span + 40, minY: -depth, maxY: 15 },
    ...extra,
  };
}

/**
 * Linear static analysis of a pin-jointed truss by the direct stiffness
 * method — an independent reference for the forces the dynamic simulation
 * settles to. Returns the axial force in each member (positive = tension).
 */
export function solveTruss(
  nodes: { x: number; y: number; fixed: boolean; fx: number; fy: number }[],
  members: { a: number; b: number; ea: number }[],
): number[] {
  const dof: number[] = [];
  let n = 0;
  for (const node of nodes) dof.push(node.fixed ? -1 : n++);
  const size = n * 2;
  const K = Array.from({ length: size }, () => new Float64Array(size));
  const F = new Float64Array(size);
  nodes.forEach((node, i) => {
    if (dof[i] >= 0) {
      F[dof[i] * 2] = node.fx;
      F[dof[i] * 2 + 1] = node.fy;
    }
  });
  for (const m of members) {
    const dx = nodes[m.b].x - nodes[m.a].x;
    const dy = nodes[m.b].y - nodes[m.a].y;
    const len = Math.hypot(dx, dy);
    const c = dx / len;
    const s = dy / len;
    const k = m.ea / len;
    const idx = [dof[m.a] * 2, dof[m.a] * 2 + 1, dof[m.b] * 2, dof[m.b] * 2 + 1];
    const live = [dof[m.a] >= 0, dof[m.a] >= 0, dof[m.b] >= 0, dof[m.b] >= 0];
    const v = [-c, -s, c, s];
    for (let i = 0; i < 4; i++) {
      if (!live[i]) continue;
      for (let j = 0; j < 4; j++) {
        if (!live[j]) continue;
        K[idx[i]][idx[j]] += k * v[i] * v[j];
      }
    }
  }
  // Gaussian elimination with partial pivoting.
  const u = Float64Array.from(F);
  for (let col = 0; col < size; col++) {
    let pivot = col;
    for (let r = col + 1; r < size; r++) if (Math.abs(K[r][col]) > Math.abs(K[pivot][col])) pivot = r;
    if (Math.abs(K[pivot][col]) < 1e-9) throw new Error('singular stiffness matrix: the truss is a mechanism');
    [K[col], K[pivot]] = [K[pivot], K[col]];
    [u[col], u[pivot]] = [u[pivot], u[col]];
    for (let r = col + 1; r < size; r++) {
      const f = K[r][col] / K[col][col];
      if (f === 0) continue;
      for (let c2 = col; c2 < size; c2++) K[r][c2] -= f * K[col][c2];
      u[r] -= f * u[col];
    }
  }
  for (let r = size - 1; r >= 0; r--) {
    let sum = u[r];
    for (let c2 = r + 1; c2 < size; c2++) sum -= K[r][c2] * u[c2];
    u[r] = sum / K[r][r];
  }
  return members.map((m) => {
    const dx = nodes[m.b].x - nodes[m.a].x;
    const dy = nodes[m.b].y - nodes[m.a].y;
    const len = Math.hypot(dx, dy);
    const ua = dof[m.a] >= 0 ? [u[dof[m.a] * 2], u[dof[m.a] * 2 + 1]] : [0, 0];
    const ub = dof[m.b] >= 0 ? [u[dof[m.b] * 2], u[dof[m.b] * 2 + 1]] : [0, 0];
    return (m.ea / len) * (((ub[0] - ua[0]) * dx) / len + ((ub[1] - ua[1]) * dy) / len);
  });
}

/** Runs the reference static solver on the structure held by a world. */
export function staticForces(world: World, g = 9.81): number[] {
  const nodes = [];
  for (let i = 0; i < world.nNodes; i++) {
    nodes.push({
      x: world.x[i],
      y: world.y[i],
      fixed: world.fixed[i] === 1,
      fx: world.extFx[i],
      fy: world.extFy[i] - world.gmass[i] * g,
    });
  }
  const list = Object.values(MATERIALS);
  const members = [];
  for (let m = 0; m < world.nMembers; m++) {
    members.push({ a: world.ma[m], b: world.mb[m], ea: list[world.mMat[m]].EA });
  }
  return solveTruss(nodes, members);
}

export function totalEnergy(world: World): { kinetic: number; potential: number; elastic: number; total: number } {
  let kinetic = 0;
  let potential = 0;
  let elastic = 0;
  for (let i = 0; i < world.nNodes; i++) {
    if (world.fixed[i]) continue;
    kinetic += 0.5 * world.mass[i] * (world.vx[i] ** 2 + world.vy[i] ** 2);
    potential += world.gmass[i] * world.gravity * world.y[i];
  }
  for (let m = 0; m < world.nMembers; m++) {
    if (world.mBroken[m]) continue;
    const ext = Math.hypot(world.x[world.mb[m]] - world.x[world.ma[m]], world.y[world.mb[m]] - world.y[world.ma[m]]) - world.mL0[m];
    elastic += 0.5 * world.mK[m] * ext * ext;
  }
  return { kinetic, potential, elastic, total: kinetic + potential + elastic };
}
