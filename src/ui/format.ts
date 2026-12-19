import type { MaterialId } from '../sim/materials';
import type { JointPlace } from '../game/stone-report';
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
  maincable: 'Porteur',
  girder: 'Poutre',
  piston: 'Vérin',
  damper: 'Amortisseur',
  stone: 'Pierre',
  ashlar: 'Blocs',
};

/** "une barre de bois", "un câble"… for sentences about a member. */
export const MATERIAL_NOUN: Record<MaterialId, string> = {
  road: 'un tronçon de tablier',
  wood: 'une barre de bois',
  steel: 'une barre d’acier',
  cable: 'un câble',
  maincable: 'un câble porteur',
  girder: 'une poutre d’acier',
  piston: 'un vérin',
  damper: 'un amortisseur',
  stone: 'une pierre',
  ashlar: 'un gros bloc',
};

export const MATERIAL_BLURB: Record<MaterialId, string> = {
  road: 'La route du pont. Lourd ; il résiste un peu à la flexion, bien à la compression. Les véhicules ne roulent que sur lui.',
  wood: 'Léger et bon marché. Parfait pour les barres courtes : au-delà de 2 m, il flambe vite en compression.',
  steel: 'Cinq fois plus résistant que le bois, mais trois fois plus lourd et plus cher. Garde toute sa force jusqu’à 3 m.',
  cable: 'Très résistant pour son poids, et il peut être long. Mais il ne sait que tirer : poussé, il se détend.',
  maincable:
    'Le câble porteur : quatre câbles réunis en un seul. Quatre fois plus résistant qu’un câble, quatre fois plus lourd, quatre fois plus cher. Il ne se tend pas, il pend : tire-le d’un point haut vers un point plus bas, il y arrive à plat. Une grande travée en a besoin : sur cent mètres, un câble seul casse sous le poids du pont, avant même le premier véhicule.',
  girder:
    'La poutre d’acier : épaisse, elle résiste à la flexion. Des barres mises bout à bout se plient à chaque joint ; ses tronçons, eux, restent dans le prolongement l’un de l’autre. Couchée, c’est une poutre ; dressée, une colonne. Et lancée d’un point bas vers un point plus haut, elle se cintre et arrive à plat à son sommet : c’est un arc, un câble porteur à l’envers. Deux fois plus résistante qu’une barre d’acier, deux fois plus lourde, trois fois plus chère.',
  piston: 'Une barre qui change de longueur quand le pont s’ouvre ou se ferme. En mouvement, il pousse ou tire jusqu’à 90 kN ; au-delà, il cale. À l’arrêt, c’est une barre solide, lourde et chère.',
  damper:
    'Un cylindre plein d’huile et sa tige, comme sous une voiture. Il résiste à ce qui le bouge vite, pas à ce qui le charge lentement : il ne porte rien, mais il freine ce qui se balance. Sous une travée de 30 m secouée à son propre rythme, un seul ramène le rebond de 2 m à 10 cm.',
  stone: 'Elle supporte un poids énorme, pèse lourd et coûte peu. Mais elle ne sait que pousser : tirée, elle ne tient rien, le joint s’ouvre. Elle se pose pierre par pierre, d’un mètre et demi au plus.',
  ashlar: 'De gros blocs de pierre, deux fois plus épais. Un joint entre deux blocs résiste bien mieux avant de s’ouvrir ; mais l’ouvrage pèse le double, et pousse d’autant plus fort sur ses appuis.',
};

export const FAIL_TITLES: Record<FailReason, string> = {
  water: 'Plouf !',
  fall: 'Le pont a cédé',
  flipped: 'Sur le toit !',
  stuck: 'Véhicule bloqué',
  timeout: 'Trop lent…',
  struck: 'Touché !',
  boat: 'Collision !',
  spent: 'À court d’élan',
};

export const FAIL_TEXT: Record<FailReason, string> = {
  water: 'Un véhicule a fini dans l’eau.',
  fall: 'Un véhicule est tombé dans le vide.',
  flipped: 'Un véhicule s’est retourné.',
  stuck: 'Un véhicule n’arrive plus à avancer.',
  timeout: 'Les véhicules n’ont pas atteint l’autre rive à temps.',
  struck: 'Un boulet a frappé le convoi de plein fouet.',
  boat: 'Un bateau a heurté le pont.',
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

const JOINT_WHERE: Record<JointPlace, string> = {
  crown: 'près de son sommet',
  haunch: 'à mi-pente',
  springing: 'à sa naissance, contre le rocher',
  impost: 'à sa naissance, sur le pilier',
  column: 'à mi-hauteur',
  foot: 'à son pied',
};

/** A sentence explaining how a work of stone came down with nothing broken: it folded at a joint. */
export function openedSentence(place: JointPlace): string {
  if (place === 'column' || place === 'foot') {
    return `Aucune pierre n’a été écrasée : le pilier a basculé, en s’ouvrant comme une charnière ${JOINT_WHERE[place]}. Son poids ne suffisait plus à retenir ce qui le poussait de côté.`;
  }
  return `Aucune pierre n’a été écrasée : la voûte s’est ouverte comme une charnière, ${JOINT_WHERE[place]}. La poussée ne passait plus dans l’épaisseur de la pierre ; le joint a bâillé, et la voûte s’est pliée.`;
}

/** What to try after a work of stone has folded at a joint, in the terms of what the level offers. */
export function openedTip(place: JointPlace, mat: MaterialId, level: { materials: MaterialId[] }): string {
  if (place === 'column' || place === 'foot') {
    return 'Un pilier de pierre ne tient debout que par son poids. Équilibre ce qui le pousse : une voûte de chaque côté, de même portée et de même hauteur.';
  }
  const line = 'Pendant l’essai, la vue « Efforts » trace en blanc le chemin de la poussée : il doit rester dans la pierre.';
  if (mat === 'stone' && level.materials.includes('ashlar')) return `Donne de l’épaisseur à la voûte : les blocs, deux fois plus épais, laissent deux fois plus de place à la poussée. ${line}`;
  return `Donne moins de hauteur à la voûte pour la même portée : plus plate, elle pousse plus fort, et ses joints en tiennent mieux. ${line}`;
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
  // A girder is the only piece besides the deck that breaks by bending, and it has its own remedies.
  if (broken === 'girder' && mode === 'bending') {
    return 'Une poutre plie là où la charge lui fait changer de forme. Ne la laisse pas porter seule : relie-la au tablier par des pièces qui forment des triangles avec lui, ou rapproche ses appuis.';
  }
  if (broken === 'girder') return 'Cette poutre est trop poussée ou trop tirée dans son axe. Si c’est un arc, il est trop plat : plus un arc est plat, plus il pousse fort. Donne-lui de la hauteur.';
  const helps: string[] = [];
  if (bars) helps.push('une barre');
  if (has('stone') || has('ashlar')) helps.push('un poteau de pierre');
  if (has('cable')) helps.push('un câble');
  if (level.floats) helps.push('un flotteur');
  if (!helps.length) return 'Le tablier ne se soutient pas tout seul : fais-le passer au plus court, d’un ancrage à l’autre.';
  const last = helps.pop()!;
  const support = (helps.length ? helps.join(', ') + ' ou ' + last : last) + ' de plus';
  if (mode === 'bending') return `Soutiens le joint qui a lâché : ${support}, pour qu’aucun point du tablier ne s’enfonce plus que ses voisins.`;
  if (!bars) return `Soulage cette pièce : ${support}, pour partager l’effort.`;
  if (mode === 'buckling') return 'Raccourcis cette barre, ou coupe-la en deux et tiens le joint du milieu par un triangle. Deux fois plus courte, elle résiste quatre fois mieux.';
  // A main cable is only an answer for a cable, and only where the site has one to offer.
  if (mode === 'tension' && broken === 'cable' && has('maincable')) {
    return 'Soulage ce câble : ajoutes-en un autre qui partage l’effort, ou donne-lui plus de pente. Et s’il porte toute une travée, c’est l’affaire du câble porteur, quatre fois plus résistant.';
  }
  if (mode === 'tension' && broken === 'cable') return 'Soulage ce câble : ajoutes-en un autre qui partage l’effort, ou donne-lui plus de pente. Plus un câble est à plat, plus il doit tirer fort.';
  if (mode === 'tension' && broken === 'maincable') return 'Un câble porteur trop tendu est un câble trop plat : laisse-le pendre davantage entre ses appuis. Plus il est creusé, moins il doit tirer fort pour porter la même charge.';
  // Steel is only an answer for a wooden bar, and only where there is steel.
  const steel = broken === 'wood' && has('steel');
  if (steel && mode === 'tension') return 'Soulage cette pièce : ajoute une barre qui partage l’effort, augmente la hauteur du treillis, ou passe à l’acier.';
  if (steel) return 'Soulage cette pièce : ajoute une barre qui partage l’effort, ou passe à l’acier.';
  return 'Soulage cette pièce : ajoute une barre qui partage l’effort, ou augmente la hauteur du treillis.';
}
