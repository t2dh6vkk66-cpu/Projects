import type { MaterialId } from '../sim/materials';
import type { DesignMember, Vec2 } from '../sim/types';
import type { Zone } from './level-types';

/** What a site can ration: a material, or the floats. */
export type Rationed = MaterialId | 'float';

/** How much of one thing a site allows in the whole bridge: so many metres of it, or so many pieces. */
export type Ration = { metres: number } | { pieces: number };

/**
 * What a site rations, beyond its budget: `{ steel: { metres: 40 }, cable: { pieces: 8 } }`.
 * What it does not name is free. Floats are counted in pieces.
 */
export type Limits = Partial<Record<Rationed, Ration>>;

/** A bridge, as far as rations go: its pieces and its floats. */
export interface Built {
  members: readonly DesignMember[];
  floats: readonly Vec2[];
}

/** Where a ration stands: what the site allows, what the bridge uses, what is left. */
export interface Allowance {
  pick: Rationed;
  /** Counted in metres; otherwise in pieces. */
  metres: boolean;
  max: number;
  used: number;
  /** Never below zero. */
  left: number;
}

/** Why the site refuses a change, in words for the player: a few for the label by the finger, a sentence for the message. */
export interface Refusal {
  short: string;
  text: string;
}

/** Two lengths that differ by less than this are the same: a millimetre. */
const EPS = 1e-3;
const NBSP = '\u00a0';

/** Each rationed thing in words: its name, "of it", one piece of it, several, and whether a piece of it is feminine. */
const WORDS: Record<Rationed, { name: string; of: string; one: string; many: string; feminine?: boolean }> = {
  road: { name: 'Tablier', of: 'de tablier', one: 'tronçon de tablier', many: 'tronçons de tablier' },
  wood: { name: 'Bois', of: 'de bois', one: 'barre de bois', many: 'barres de bois', feminine: true },
  steel: { name: 'Acier', of: 'd’acier', one: 'barre d’acier', many: 'barres d’acier', feminine: true },
  cable: { name: 'Câble', of: 'de câble', one: 'câble', many: 'câbles' },
  maincable: { name: 'Câble porteur', of: 'de câble porteur', one: 'câble porteur', many: 'câbles porteurs' },
  girder: { name: 'Poutre', of: 'de poutre', one: 'tronçon de poutre', many: 'tronçons de poutre' },
  piston: { name: 'Vérin', of: 'de vérin', one: 'vérin', many: 'vérins' },
  damper: { name: 'Amortisseur', of: 'd’amortisseur', one: 'amortisseur', many: 'amortisseurs' },
  stone: { name: 'Pierre', of: 'de pierre', one: 'pierre', many: 'pierres', feminine: true },
  ashlar: { name: 'Blocs', of: 'de blocs', one: 'bloc', many: 'blocs' },
  float: { name: 'Flotteurs', of: 'de flotteur', one: 'flotteur', many: 'flotteurs' },
};

/** A length to the decimetre below: what is left is never shown larger than it is. */
function down(n: number): string {
  return String(Math.floor(n * 10 + EPS) / 10).replace('.', ',') + NBSP + 'm';
}

/** A length to the decimetre above: what is asked is never shown smaller than it is. */
function up(n: number): string {
  return String(Math.ceil(n * 10 - EPS) / 10).replace('.', ',') + NBSP + 'm';
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** How much of a rationed thing a bridge uses, in the unit of its ration. */
export function used(pick: Rationed, ration: Ration, bridge: Built): number {
  if (pick === 'float') return bridge.floats.length;
  let sum = 0;
  for (const m of bridge.members) if (m.mat === pick) sum += 'metres' in ration ? Math.hypot(m.x2 - m.x1, m.y2 - m.y1) : 1;
  return sum;
}

/** Does the site count the pieces of some material? Then how a piece is cut at the joints it passes over matters. */
export function countsPieces(limits: Limits): boolean {
  for (const pick of Object.keys(limits) as Rationed[]) if (pick !== 'float' && 'pieces' in limits[pick]!) return true;
  return false;
}

/** Where each ration of a site stands for a bridge, in the order the site names them. */
export function allowances(limits: Limits | undefined, bridge: Built): Allowance[] {
  const out: Allowance[] = [];
  for (const pick of Object.keys(limits ?? {}) as Rationed[]) {
    const ration = limits![pick]!;
    const metres = 'metres' in ration;
    const max = metres ? ration.metres : ration.pieces;
    const amount = used(pick, ration, bridge);
    out.push({ pick, metres, max, used: amount, left: Math.max(0, max - amount) });
  }
  return out;
}

/** What is left of a ration, as the building bar shows it: "12,5 m", "× 3". */
export function leftLabel(a: Allowance): string {
  return a.metres ? down(a.left) : '×' + NBSP + a.left;
}

/**
 * Why a site's rations refuse to turn one bridge into another; null when they allow it. A change
 * that uses no more of a rationed thing than before is always allowed, whatever the bridge uses already.
 */
export function refusal(limits: Limits | undefined, before: Built, after: Built): Refusal | null {
  if (!limits) return null;
  for (const pick of Object.keys(limits) as Rationed[]) {
    const ration = limits[pick]!;
    const was = used(pick, ration, before);
    const now = used(pick, ration, after);
    const w = WORDS[pick];
    if ('metres' in ration) {
      if (now <= ration.metres + EPS || now <= was + EPS) continue;
      const left = ration.metres - was;
      if (left < 0.1) return { short: `Plus ${w.of}`, text: `Les ${ration.metres}${NBSP}m ${w.of} du chantier sont posés : il n’en reste plus.` };
      return { short: `Pas assez ${w.of}`, text: `Il ne reste que ${down(left)} ${w.of} : il en faudrait ${up(now - was)}.` };
    }
    if (now <= ration.pieces || now <= was) continue;
    const left = ration.pieces - was;
    const e = w.feminine ? 'e' : '';
    if (left <= 0) {
      const all = ration.pieces === 1 ? `${w.feminine ? 'La seule' : 'Le seul'} ${w.one} du chantier est posé${e}` : `Les ${ration.pieces} ${w.many} du chantier sont posé${e}s`;
      return { short: `Plus ${w.of}`, text: `${all} : il n’en reste plus.` };
    }
    return { short: `Pas assez ${w.of}`, text: `Il ne reste ${left > 1 ? `que ${left} ${w.many}` : `qu’un${e} ${w.one}`} : il en faudrait ${now - was}.` };
  }
  return null;
}

/**
 * The part of a bridge that fits a site's rations: its pieces in the order they were laid, each kept
 * while there is enough left for it. A bridge saved under other rules never comes back larger than the site allows.
 */
export function within(limits: Limits | undefined, bridge: { members: DesignMember[]; floats: Vec2[] }): { members: DesignMember[]; floats: Vec2[] } {
  if (!limits) return bridge;
  const spent: Partial<Record<Rationed, number>> = {};
  const fits = (pick: Rationed, amount: (ration: Ration) => number): boolean => {
    const ration = limits[pick];
    if (!ration) return true;
    const total = (spent[pick] ?? 0) + amount(ration);
    if (total > ('metres' in ration ? ration.metres : ration.pieces) + EPS) return false;
    spent[pick] = total;
    return true;
  };
  const members = bridge.members.filter((m) => fits(m.mat, (r) => ('metres' in r ? Math.hypot(m.x2 - m.x1, m.y2 - m.y1) : 1)));
  const floats = bridge.floats.filter(() => fits('float', () => 1));
  return { members, floats };
}

/** The constraints of a site in words, for its brief: what it rations, then the zones it forbids. */
export function constraintLines(level: { limits?: Limits; noBuild?: Zone[] }): { title: string; text: string }[] {
  const out: { title: string; text: string }[] = [];
  for (const pick of Object.keys(level.limits ?? {}) as Rationed[]) {
    const ration = level.limits![pick]!;
    const w = WORDS[pick];
    if ('metres' in ration) out.push({ title: w.name, text: `${ration.metres}${NBSP}m au plus` });
    else out.push({ title: capitalise(w.many), text: `${ration.pieces} au plus` });
  }
  for (const zone of level.noBuild ?? []) out.push({ title: 'Zone interdite', text: zone.label });
  return out;
}
