import type { MaterialId } from '../sim/materials';
import type { BreakMode, FailReason } from '../sim/types';

/** A plain no-break space: the game's typeface has no narrow one. */
const NBSP = '\u00a0';

/** Thousands are grouped here rather than by the system: the same on every device, whatever its locale data. */
export function euros(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, NBSP) + NBSP + '€';
}

export function metres(n: number): string {
  return n.toFixed(1).replace('.', ',') + NBSP + 'm';
}

/** A length to the decimetre below, without a needless ",0": 2,3 m, 4 m. */
export function length(n: number): string {
  return String(Math.floor(n * 10 + 1e-9) / 10).replace('.', ',') + NBSP + 'm';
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
  damper: 'Amortisseur',
};

/** "une barre de bois", "un câble"… for sentences about a member. */
export const MATERIAL_NOUN: Record<MaterialId, string> = {
  road: 'un tronçon de tablier',
  wood: 'une barre de bois',
  steel: 'une barre d’acier',
  cable: 'un câble',
  damper: 'un amortisseur',
};

export const MATERIAL_BLURB: Record<MaterialId, string> = {
  road: 'La route du pont. Lourd ; il résiste un peu à la flexion, bien à la compression. Les véhicules ne roulent que sur lui.',
  wood: 'Léger et bon marché. Parfait pour les barres courtes : au-delà de 2 m, il flambe vite en compression.',
  steel: 'Cinq fois plus résistant que le bois, mais trois fois plus lourd et plus cher. Garde toute sa force jusqu’à 3 m.',
  cable: 'Très résistant pour son poids, et il peut être long. Mais il ne sait que tirer : poussé, il se détend.',
  damper:
    'Un cylindre plein d’huile et sa tige, comme sous une voiture. Il résiste à ce qui le bouge vite, pas à ce qui le charge lentement : il ne porte rien, mais il freine ce qui se balance. Sous une travée de 30 m secouée à son propre rythme, un seul ramène le rebond de 2 m à 10 cm.',
};

export const FAIL_TITLES: Record<FailReason, string> = {
  water: 'Plouf !',
  fall: 'Le pont a cédé',
  flipped: 'Sur le toit !',
  stuck: 'Véhicule bloqué',
  timeout: 'Trop lent…',
  struck: 'Touché !',
  spent: 'À court d’élan',
};

export const FAIL_TEXT: Record<FailReason, string> = {
  water: 'Un véhicule a fini dans l’eau.',
  fall: 'Un véhicule est tombé dans le vide.',
  flipped: 'Un véhicule s’est retourné.',
  stuck: 'Un véhicule n’arrive plus à avancer.',
  timeout: 'Les véhicules n’ont pas atteint l’autre rive à temps.',
  struck: 'Un boulet a frappé le convoi de plein fouet.',
  spent: 'Un wagonnet s’est arrêté avant l’arrivée : il n’avait plus assez de vitesse.',
};

/** A sentence explaining how the first member failed. */
export function breakSentence(mode: BreakMode, mat: MaterialId, length: number, force: number, capacity: number): string {
  const piece = capitalise(MATERIAL_NOUN[mat]) + ' de ' + metres(length);
  // A piece gives way the instant its effort passes its strength: as a rule the two figures read
  // the same, and "80 kN for a strength of 80 kN" explains nothing. Only a shock takes the effort
  // well beyond; then both figures are worth giving.
  if (kilonewtons(force) === kilonewtons(capacity)) {
    switch (mode) {
      case 'tension':
        return `${piece} a cédé en traction : on tirait dessus à ${kilonewtons(capacity)}, sa limite.`;
      case 'compression':
        return `${piece} a cédé en compression : ${kilonewtons(capacity)} d’écrasement, sa limite.`;
      case 'buckling':
        return `${piece} a flambé : comprimée à ${kilonewtons(capacity)}, sa limite à cette longueur.`;
    }
  }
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

/** The same sentence for a piece that gave way to a boulder: the blow is named first. */
export function blowSentence(mode: BreakMode, mat: MaterialId, length: number, force: number, capacity: number): string {
  const plain = breakSentence(mode, mat, length, force, capacity);
  return 'Sous le choc du boulet, ' + plain.charAt(0).toLowerCase() + plain.slice(1);
}

/** What to try after a boulder has broken a piece, where the level has nothing more specific to say. */
export const BLOW_TIP =
  'Un choc est bref, mais énorme : il pousse bien plus fort que le poids du boulet. Renforce le chemin qui va du point d’impact aux appuis, ou arrête le boulet avant qu’il n’atteigne cette pièce.';

/** Why a boulder could hit the convoy, and what to try, where the level has nothing more specific to say. */
export const STRUCK_WHY = 'Le boulet et le convoi se sont trouvés au même endroit au même instant. Sur ton plan, la silhouette en pointillés montre où sera le convoi quand chaque boulet tombera.';
export const STRUCK_TIP = 'Mets quelque chose sur le chemin du boulet, au-dessus du convoi : tout ce qu’il rencontre avant l’arrête ou le dévie.';

/**
 * Why a vehicle with no engine ran out of speed, and what to try, where the level has nothing more specific to say.
 * `lacking`: how much higher its road still climbed ahead of it, m.
 */
export function spentWhy(lacking: number | undefined): string {
  const start = 'Rien ne le pousse : toute sa vitesse vient de la hauteur qu’il a descendue, et chaque montée la lui reprend.';
  if (lacking === undefined) return start;
  if (lacking < 0.05) return `${start} Ici la route ne montait plus : ce sont ses roues et l’air qui ont usé ce qui lui restait.`;
  return `${start} Il lui manquait encore ${metres(lacking)} de hauteur pour passer le haut de la montée.`;
}
export const SPENT_TIP =
  'Sa vitesse, c’est de la hauteur : garde-la-lui. Chaque cassure de la route, chaque creux brutal, chaque saut reçu à plat lui en prend une part ; les roues et l’air aussi, à chaque mètre. Donne-lui une route lisse, sans bosse inutile, et le chemin le plus court.';

/** "un boulet de 190 kg", "3 boulets de 190 kg", "3 boulets de 120 à 190 kg". */
export function boulders(masses: number[]): string {
  const round = (kg: number) => Math.round(kg / 10) * 10;
  const least = round(Math.min(...masses));
  const most = round(Math.max(...masses));
  const weight = least === most ? `${most}${NBSP}kg` : `${least} à ${most}${NBSP}kg`;
  return masses.length === 1 ? `un boulet de ${weight}` : `${masses.length} boulets de ${weight}`;
}

/**
 * What a deck did in an earthquake before it gave way, when it swung in time with the ground. `amplitude` in metres.
 */
export function swingSentence(amplitude: number): string {
  return `Avant de céder, la travée s’est balancée au rythme du sol, un peu plus loin à chaque balancement : jusqu’à ${Math.round(amplitude * 100)}${NBSP}cm de sa place. C’est la résonance.`;
}

/** What to try against it, where the level has nothing more specific to say. */
export const SWING_TIP =
  'Change le rythme de cette travée, ou freine-la. Un appui ou une barre de plus près de son milieu la fait vibrer plus vite que le sol ne tremble ; un amortisseur, au même endroit, l’empêche de s’emballer.';

/**
 * What to try after a break, in the terms of what the level offers: never a material it does not have,
 * and never to change a piece that is not the player's (`old`: it belongs to a bridge that was there already).
 */
export function breakTip(mode: BreakMode, broken: MaterialId, level: { materials: MaterialId[]; floats?: boolean }, old = false): string {
  const has = (m: MaterialId) => level.materials.includes(m);
  const bars = has('wood') || has('steel');
  if (old && mode !== 'bending') {
    const own = 'Cette pièce est d’origine : impossible de la remplacer.';
    if (mode === 'tension') return `${own} Soulage-la : plus un treillis est court entre ses appuis, moins il tire sur sa membrure basse. Cherche où lui offrir un appui de plus.`;
    return `${own} Ton renfort lui en demande trop à cet endroit : appuie-toi ailleurs, ou ajoute une barre qui prenne une part de son effort.`;
  }
  const helps: string[] = [];
  if (bars) helps.push('une barre');
  if (has('cable')) helps.push('un câble');
  if (level.floats) helps.push('un flotteur');
  if (!helps.length) return 'Le tablier ne se soutient pas tout seul : fais-le passer au plus court, d’un ancrage à l’autre.';
  const last = helps.pop()!;
  const support = (helps.length ? helps.join(', ') + ' ou ' + last : last) + ' de plus';
  if (mode === 'bending') return `Soutiens le joint qui a lâché : ${support}, pour qu’aucun point du tablier ne s’enfonce plus que ses voisins.`;
  if (!bars) return `Soulage cette pièce : ${support}, pour partager l’effort.`;
  if (mode === 'buckling') return 'Raccourcis cette barre, ou coupe-la en deux et tiens le joint du milieu par un triangle. Deux fois plus courte, elle résiste quatre fois mieux.';
  if (mode === 'tension' && broken === 'cable') return 'Soulage ce câble : ajoutes-en un autre qui partage l’effort, ou donne-lui plus de pente. Plus un câble est à plat, plus il doit tirer fort.';
  // Steel is only an answer for a wooden bar, and only where there is steel.
  const steel = broken === 'wood' && has('steel');
  if (steel && mode === 'tension') return 'Soulage cette pièce : ajoute une barre qui partage l’effort, augmente la hauteur du treillis, ou passe à l’acier.';
  if (steel) return 'Soulage cette pièce : ajoute une barre qui partage l’effort, ou passe à l’acier.';
  return 'Soulage cette pièce : ajoute une barre qui partage l’effort, ou augmente la hauteur du treillis.';
}
