export type MaterialId = 'road' | 'wood' | 'steel' | 'cable';

export interface Material {
  id: MaterialId;
  index: number;
  /** Linear density, kg per metre of member. */
  density: number;
  /** Axial stiffness E·A, in newtons (force per unit strain). */
  EA: number;
  /** Tensile strength, N. */
  tensionMax: number;
  /** Compressive (crushing) strength of a short member, N. */
  crushMax: number;
  /** Bending stiffness E·I used by Euler's buckling formula, N·m². */
  EI: number;
  /** Ropes and cables carry tension only: they go slack instead of pushing. */
  tensionOnly: boolean;
  /** Longest member that can be built, m. */
  maxLength: number;
  /** Price, € per metre. */
  cost: number;
  /** Axial damping ratio. */
  damping: number;
  /** Width presented to the wind, m. */
  windWidth: number;
  /** Bulk density, kg/m³: decides whether debris floats. */
  bulkDensity: number;
  /** Vehicles drive on deck members. */
  deck: boolean;
}

const PI2 = Math.PI * Math.PI;

/** E·I such that Euler's load equals `load` for a member of length `length`. */
function eulerEI(load: number, length: number): number {
  return (load * length * length) / PI2;
}

export const MATERIALS: Record<MaterialId, Material> = {
  road: {
    id: 'road',
    index: 0,
    density: 70,
    EA: 1.6e7,
    tensionMax: 240e3,
    crushMax: 240e3,
    EI: eulerEI(240e3, 2.3),
    tensionOnly: false,
    maxLength: 2.3,
    cost: 200,
    damping: 0.1,
    windWidth: 3.5,
    bulkDensity: 900,
    deck: true,
  },
  wood: {
    id: 'wood',
    index: 1,
    density: 15,
    EA: 1.2e7,
    tensionMax: 180e3,
    crushMax: 180e3,
    EI: eulerEI(180e3, 2),
    tensionOnly: false,
    maxLength: 4.01,
    cost: 100,
    damping: 0.1,
    windWidth: 0.25,
    bulkDensity: 600,
    deck: false,
  },
  steel: {
    id: 'steel',
    index: 2,
    density: 45,
    EA: 8e7,
    tensionMax: 800e3,
    crushMax: 800e3,
    EI: eulerEI(800e3, 3),
    tensionOnly: false,
    maxLength: 5.01,
    cost: 320,
    damping: 0.08,
    windWidth: 0.2,
    bulkDensity: 7800,
    deck: false,
  },
  cable: {
    id: 'cable',
    index: 3,
    density: 3,
    EA: 2e7,
    tensionMax: 300e3,
    crushMax: 0,
    EI: 0,
    tensionOnly: true,
    maxLength: 14.01,
    cost: 140,
    damping: 0.06,
    windWidth: 0.04,
    bulkDensity: 7800,
    deck: false,
  },
};

export const MATERIAL_LIST: Material[] = [MATERIALS.road, MATERIALS.wood, MATERIALS.steel, MATERIALS.cable];

/** Euler's critical load for a pin-ended member: P = π²·E·I / L². */
export function eulerLoad(mat: Material, length: number): number {
  if (mat.tensionOnly) return 0;
  return (PI2 * mat.EI) / (length * length);
}

/**
 * Compression a member can carry before failing: a short member is crushed,
 * a long slender one buckles first.
 */
export function compressionCapacity(mat: Material, length: number): number {
  if (mat.tensionOnly) return 0;
  return Math.min(mat.crushMax, eulerLoad(mat, length));
}

/** True when buckling, not crushing, limits this member in compression. */
export function bucklingGoverns(mat: Material, length: number): boolean {
  return !mat.tensionOnly && eulerLoad(mat, length) < mat.crushMax;
}

export const FLOAT_RADIUS = 0.9;
export const FLOAT_WIDTH = 3;
export const FLOAT_MASS = 110;
export const FLOAT_COST = 500;
