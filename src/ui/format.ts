import type { MaterialId } from '../sim/materials';
import type { BreakMode, FailReason } from '../sim/types';

/** A plain no-break space: the game's typeface has no narrow one. */
const NBSP = '\u00a0';

export function euros(n: number): string {
  return Math.round(n).toLocaleString('fr-FR').replace(/\s/g, NBSP) + NBSP + '€';
}

export function metres(n: number): string {
  return n.toFixed(1).replace('.', ',') + NBSP + 'm';
}

export function kilonewtons(n: number): string {
  const kn = Math.abs(n) / 1000;
  return (kn < 10 ? kn.toFixed(1) : kn.toFixed(0)).replace('.', ',') + NBSP + 'kN';
}

export function percent(u: number): string {
  return Math.round(u * 100) + NBSP + '%';
}

export function tonnes(kg: number): string {
  if (kg < 1000) return Math.round(kg) + NBSP + 'kg';
  return (kg / 1000).toFixed(1).replace('.', ',') + NBSP + 't';
}

export const MATERIAL_NAMES: Record<MaterialId, string> = {
  road: 'Tablier',
  wood: 'Bois',
  steel: 'Acier',
  cable: 'Câble',
};

/** "une barre de bois", "un câble"… for sentences about a member. */
export const MATERIAL_NOUN: Record<MaterialId, string> = {
  road: 'un tronçon de tablier',
  wood: 'une barre de bois',
  steel: 'une barre d’acier',
  cable: 'un câble',
};

export const MATERIAL_BLURB: Record<MaterialId, string> = {
  road: 'La route du pont. Lourd ; il résiste un peu à la flexion, bien à la compression. Les véhicules ne roulent que sur lui.',
  wood: 'Léger et bon marché. Parfait pour les barres courtes : au-delà de 2 m, il flambe vite en compression.',
  steel: 'Cinq fois plus résistant que le bois, mais trois fois plus lourd et plus cher. Garde toute sa force jusqu’à 3 m.',
  cable: 'Très résistant pour son poids, et il peut être long. Mais il ne sait que tirer : poussé, il se détend.',
};

export const FAIL_TITLES: Record<FailReason, string> = {
  water: 'Plouf !',
  fall: 'Le pont a cédé',
  flipped: 'Sur le toit !',
  stuck: 'Véhicule bloqué',
  timeout: 'Trop lent…',
};

export const FAIL_TEXT: Record<FailReason, string> = {
  water: 'Un véhicule a fini dans l’eau.',
  fall: 'Un véhicule est tombé dans le vide.',
  flipped: 'Un véhicule s’est retourné.',
  stuck: 'Un véhicule n’arrive plus à avancer.',
  timeout: 'Les véhicules n’ont pas atteint l’autre rive à temps.',
};

/** A sentence explaining how the first member failed. */
export function breakSentence(mode: BreakMode, mat: MaterialId, length: number, force: number, capacity: number): string {
  const piece = capitalise(MATERIAL_NOUN[mat]) + ' de ' + metres(length);
  switch (mode) {
    case 'tension':
      return `${piece} a cédé en traction : on tirait dessus à ${kilonewtons(force)}, pour une résistance de ${kilonewtons(capacity)}.`;
    case 'compression':
      return `${piece} a cédé en compression : ${kilonewtons(force)} d’écrasement, pour une résistance de ${kilonewtons(capacity)}.`;
    case 'buckling':
      return `${piece} a flambé : comprimée à ${kilonewtons(force)}, alors qu’à cette longueur elle ne supporte que ${kilonewtons(capacity)}.`;
    case 'bending':
      return 'Le tablier a cédé en flexion : il pliait trop à cet endroit, faute de soutien.';
  }
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export const BREAK_TIP: Record<BreakMode, string> = {
  tension: 'Soulage cette pièce : ajoute une barre qui partage l’effort, augmente la hauteur du treillis, ou choisis un matériau plus résistant.',
  compression: 'Soulage cette pièce : ajoute une barre qui partage l’effort, ou passe à l’acier.',
  buckling: 'Raccourcis cette barre, ou coupe-la en deux et tiens le joint du milieu par un triangle. Deux fois plus courte, elle résiste quatre fois mieux.',
  bending: 'Soutiens le joint qui a lâché : une barre, un câble ou un flotteur de plus, pour qu’aucun point du tablier ne s’enfonce plus que ses voisins.',
};
