
export type MaterialId = 'road' | 'wood' | 'steel' | 'cable' | 'maincable' | 'girder' | 'piston' | 'damper' | 'stone' | 'ashlar';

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
  /**
   * Laid over more than one piece, it is not pulled straight: it hangs, as the main cable of a
   * suspension bridge does (see `splitLine`).
   */
  hangs?: boolean;
  /**
   * Laid from a joint to a higher one, it is not a straight line either: it vaults, as the rib of
   * an arch does, and arrives level at its higher end (see `splitLine`). A hanging cable upside down.
   * Such a piece needs no joint in particular on its way: it is laid as far as one pulls it.
   */
  vaults?: boolean;
  /** Stone carries compression only: pulled, the joint between two stones opens instead of holding. */
  pressOnly?: boolean;
  /** Depth of a block of stone, m: how far off centre the thrust may pass through a joint (see `masonry.ts`). */
  depth?: number;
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
  /**
   * Deck members are continuous over the joints between them, like a real
   * girder: E·I resisting a change of slope (N·m²) and the bending moment at
   * which the deck snaps (N·m). So are the pieces of a steel girder. Zero for
   * pin-jointed truss members.
   */
  bendEI: number;
  bendMax: number;
  /**
   * A damper: what it pushes back with for each metre per second at which its two ends move apart or
   * together, N·s/m. It then answers speed, not load, and is judged on that push. Unset for all else.
   */
  viscous?: number;
  /**
   * A part of a mechanism, put where the player wants each one of them (a piston, a damper): the
   * Série tool never repeats it along a deck.
   */
  solo?: boolean;
}

const PI2 = Math.PI * Math.PI;

/** E·I such that Euler's load equals `load` for a member of length `length`. */
function eulerEI(load: number, length: number): number {
  return (load * length * length) / PI2;
}

export const MATERIALS: Record<MaterialId, Material> = {
  // The deck: a heavy girder that vehicles drive on. Unlike truss members it
  // resists bending, but only a little: left unsupported it soon snaps.
  road: {
    id: 'road',
    index: 0,
    density: 70,
    EA: 1.2e7,
    tensionMax: 150e3,
    crushMax: 200e3,
    EI: eulerEI(200e3, 2.3),
    tensionOnly: false,
    maxLength: 2.3,
    cost: 200,
    damping: 0.1,
    windWidth: 3.5,
    bulkDensity: 900,
    deck: true,
    bendEI: 2.7e5,
    bendMax: 10e3,
  },
  // Light and cheap; full strength up to 2 m, then buckling takes over.
  wood: {
    id: 'wood',
    index: 1,
    density: 15,
    EA: 6e6,
    tensionMax: 80e3,
    crushMax: 80e3,
    EI: eulerEI(80e3, 2),
    tensionOnly: false,
    maxLength: 4.01,
    cost: 100,
    damping: 0.1,
    windWidth: 0.25,
    bulkDensity: 600,
    deck: false,
    bendEI: 0,
    bendMax: 0,
  },
  // Five times stronger than wood, three times heavier and dearer.
  steel: {
    id: 'steel',
    index: 2,
    density: 45,
    EA: 4e7,
    tensionMax: 400e3,
    crushMax: 400e3,
    EI: eulerEI(400e3, 3),
    tensionOnly: false,
    maxLength: 5.01,
    cost: 300,
    damping: 0.08,
    windWidth: 0.2,
    bulkDensity: 7800,
    deck: false,
    bendEI: 0,
    bendMax: 0,
  },
  // Very light and strong, but it can only pull.
  cable: {
    id: 'cable',
    index: 3,
    density: 3,
    EA: 3e7,
    tensionMax: 150e3,
    crushMax: 0,
    EI: 0,
    tensionOnly: true,
    maxLength: 14.01,
    cost: 140,
    damping: 0.06,
    windWidth: 0.04,
    bulkDensity: 7800,
    deck: false,
    bendEI: 0,
    bendMax: 0,
  },
  // The main cable of a great suspension bridge: four cables laid side by side and bound into one.
  // Four times the section, so four times the strength, the stiffness, the weight and the price;
  // twice the diameter. Only offered by the levels that name it.
  maincable: {
    id: 'maincable',
    index: 4,
    density: 12,
    EA: 1.2e8,
    tensionMax: 600e3,
    crushMax: 0,
    EI: 0,
    tensionOnly: true,
    hangs: true,
    maxLength: 14.01,
    cost: 560,
    damping: 0.06,
    windWidth: 0.08,
    bulkDensity: 7800,
    deck: false,
    bendEI: 0,
    bendMax: 0,
  },
  // A steel girder: an I-beam forty centimetres deep. Where bars laid end to end fold at every joint,
  // its pieces stay in line: it resists bending. Laid level it is a beam, stood up a column, and
  // thrown from a low joint to a higher one it is the rib of an arch. Twice the strength and the
  // weight of a steel bar, three times its price. Only offered by the levels that name it.
  girder: {
    id: 'girder',
    index: 5,
    density: 90,
    EA: 8e7,
    tensionMax: 800e3,
    crushMax: 800e3,
    EI: eulerEI(800e3, 4.5),
    tensionOnly: false,
    vaults: true,
    maxLength: 4.01,
    cost: 900,
    damping: 0.08,
    windWidth: 0.4,
    bulkDensity: 7800,
    deck: false,
    bendEI: 5e7,
    bendMax: 300e3,
  },
  // A hydraulic cylinder: a stout steel tube full of oil, heavy and dear. At rest it is a bar, as
  // strong pushed as pulled, and too thick to buckle at any length its rod can reach. What makes it
  // move, and how hard it can push while it does, is in `fittings.ts` and `hydraulics.ts`.
  piston: {
    id: 'piston',
    index: 6,
    density: 60,
    EA: 2.5e7,
    tensionMax: 300e3,
    crushMax: 300e3,
    EI: eulerEI(300e3, 10),
    tensionOnly: false,
    maxLength: 6.01,
    cost: 700,
    damping: 0.12,
    windWidth: 0.3,
    bulkDensity: 4000,
    deck: false,
    bendEI: 0,
    bendMax: 0,
    solo: true,
  },
  // A cylinder of oil and its rod, as under a car: next to no spring (a three-hundredth of a wooden bar's), so
  // that it carries next to nothing of a load that comes slowly; 30 kN of push for each metre per second it is moved at.
  // Only offered by the levels that name it.
  damper: {
    id: 'damper',
    index: 7,
    density: 25,
    EA: 2e4,
    tensionMax: 80e3,
    crushMax: 80e3,
    EI: eulerEI(80e3, 4.01),
    tensionOnly: false,
    maxLength: 4.01,
    cost: 500,
    damping: 0,
    windWidth: 0.2,
    bulkDensity: 7800,
    deck: false,
    bendEI: 0,
    bendMax: 0,
    viscous: 30e3,
    solo: true,
  },
  // Dressed stone: it bears a great weight and weighs a great deal itself, in short blocks, for
  // little money. Pulled, it holds nothing: the joint between two blocks opens.
  stone: {
    id: 'stone',
    index: 8,
    density: 260,
    EA: 1.2e8,
    tensionMax: 0,
    crushMax: 900e3,
    EI: eulerEI(900e3, 2),
    tensionOnly: false,
    pressOnly: true,
    depth: 0.8,
    maxLength: 1.65,
    cost: 45,
    damping: 0.12,
    windWidth: 0.5,
    bulkDensity: 2500,
    deck: false,
    bendEI: 0,
    bendMax: 0,
  },
  // Great blocks, twice as deep: a joint between two of them holds four times the moment under
  // the same thrust per metre of depth, and the work weighs twice as much on what carries it.
  ashlar: {
    id: 'ashlar',
    index: 9,
    density: 520,
    EA: 2.4e8,
    tensionMax: 0,
    crushMax: 1800e3,
    EI: eulerEI(1800e3, 2),
    tensionOnly: false,
    pressOnly: true,
    depth: 1.6,
    maxLength: 1.65,
    cost: 110,
    damping: 0.12,
    windWidth: 0.5,
    bulkDensity: 2500,
    deck: false,
    bendEI: 0,
    bendMax: 0,
  },
};

/** Every material, each at the place its `index` says: a new one takes the next line and the next index. */
export const MATERIAL_LIST: Material[] = [
  MATERIALS.road,
  MATERIALS.wood,
  MATERIALS.steel,
  MATERIALS.cable,
  MATERIALS.maincable,
  MATERIALS.girder,
  MATERIALS.piston,
  MATERIALS.damper,
  MATERIALS.stone,
  MATERIALS.ashlar,
];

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
/** A float hangs this far below the joint it is attached to, m. */
export const FLOAT_DROP = 1.1;
export const FLOAT_WIDTH = 3;
export const FLOAT_MASS = 110;
export const FLOAT_COST = 500;

/** Is a line of this material laid as far as one pulls it, whatever the direction? A cable is, a girder, and stone, block after block. */
export function reachesAnywhere(mat: Material): boolean {
  return mat.tensionOnly || !!mat.vaults || !!mat.pressOnly;
}
