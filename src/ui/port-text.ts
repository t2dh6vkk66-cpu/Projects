import type { LevelDef } from '../data/level-types';
import { decimal, type Cause, type PortPlan, type PortVerdict } from '../game/port';
import { HINGE_COST, LOCK_COST, PISTON_PUSH, WEIGHT_COST, WINCH_PULL, type Fitting } from '../sim/fittings';
import type { BoatId, FailReason, VehicleId } from '../sim/types';
import { FAIL_TEXT, MATERIAL_NOUN, euros, kilonewtons, percent } from './format';

/** The words of a harbour site: the names of what goes on joints, of the boats, and what the result sheet says of a manoeuvre gone wrong. */

export const FITTING_NAMES: Record<Fitting, string> = { weight: 'Contrepoids', lock: 'Verrou', hinge: 'Charnière' };

export const FITTING_PRICES: Record<Fitting, string> = { weight: euros(WEIGHT_COST) + ' la tonne', lock: euros(LOCK_COST), hinge: euros(HINGE_COST) };

export const FITTING_BLURB: Record<Fitting, string> = {
  lock: 'Le joint peut s’ouvrir : d’un côté ce qui se lève, de l’autre ce qui reste. Fermé, il tient comme un joint ordinaire.',
  hinge: 'Le tablier peut plier ici. Sans elle, deux tronçons de tablier bout à bout restent droits, ou cassent.',
  weight: 'Un bloc de béton suspendu au joint. Placé de l’autre côté de l’axe, il aide le vérin à lever le pont.',
};

export const BOAT_THE: Record<BoatId, string> = { barge: 'la péniche', yacht: 'le voilier', trawler: 'le chalutier', tallship: 'le trois-mâts', coaster: 'le caboteur' };

export const VEHICLE_THE: Record<VehicleId, string> = {
  scooter: 'le scooter',
  car: 'la voiture',
  van: 'la camionnette',
  truck: 'le camion',
  bus: 'l’autobus',
  metro: 'le métro',
  rider: 'le cavalier',
  cart: 'la charrette',
  wagon: 'le chariot',
  oxcart: 'le char à bœufs',
  tub: 'le wagonnet',
  orecar: 'le wagonnet de minerai',
};

export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
export const seconds = (t: number) => decimal(t) + '\u00a0s';

// ───────────────────────────── The plan in words ─────────────────────────────

/** A line of the plan in words: an order to a bridge, a boat, a vehicle, at its time; `bad` where it cannot go as planned. */
export interface PlanLine {
  t: number;
  kind: 'bridge' | 'boat' | 'car';
  title: string;
  text: string;
  bad?: boolean;
}

/** Every order, every boat and every vehicle of a plan, in the order of their times. With several bridges, each is named by its number, counted from the left. */
export function planLines(plan: PortPlan): PlanLine[] {
  const several = plan.movers.length > 1;
  const rows: PlanLine[] = [];
  plan.movers.forEach((mover, k) => {
    const name = several ? `Le pont ${k + 1}` : 'Le pont';
    mover.orders.forEach((o) => {
      const winch = mover.motor === 'winch';
      if (!mover.driven) {
        rows.push({ t: o.t, kind: 'bridge', title: `${name} doit ${o.open ? 's’ouvrir' : 'se refermer'}`, text: `Rien ne le fait encore bouger : il lui faut un ${winch ? 'treuil' : 'vérin'}.`, bad: true });
      } else if (o.open && mover.jam) {
        rows.push({
          t: o.t,
          kind: 'bridge',
          title: `${name} s’ouvre… et coince`,
          text:
            mover.jam.kind === 'fold'
              ? 'Le tablier ne peut pas plier là où le pont tourne : il y faut une charnière.'
              : mover.jam.kind === 'held'
                ? 'Il est tenu des deux côtés : il lui faut un verrou là où il doit se détacher.'
                : mover.jam.kind === 'limp'
                  ? 'Il plie au lieu de tourner d’un bloc : il lui faut un treillis.'
                  : mover.jam.kind === 'dead'
                    ? winch
                      ? `À ${percent(mover.jam.u)} de sa course, le câble du treuil est presque à plat : il ne lève plus le pont, il le tire de côté. Touche « Ouvert » pour voir où.`
                      : `À ${percent(mover.jam.u)} de sa course, le vérin arrive à son point mort : il ne fait plus tourner le pont. Touche « Ouvert » pour voir où.`
                    : `À ${percent(mover.jam.u)} de sa course, le pont bute contre quelque chose. Touche « Ouvert » pour voir où.`,
          bad: true,
        });
      } else {
        rows.push({
          t: o.t,
          kind: 'bridge',
          title: `${name} ${o.open ? 's’ouvre' : 'se referme'}`,
          text: o.open ? `Tes ${winch ? 'treuils' : 'vérins'} mettent ${seconds(mover.opens)} : ouvert en grand à ${seconds(o.t + mover.opens)}.` : `Il lui faut ${seconds(mover.closes)} : fermé et verrouillé à ${seconds(o.t + mover.closes)}.`,
        });
      }
    });
  });
  plan.boats.forEach((b) => {
    rows.push({
      t: b.enter,
      kind: 'boat',
      title: `${capital(BOAT_THE[b.type])} ${b.dir === 1 ? 'arrive' : 's’en va'}`,
      text:
        b.mover < 0
          ? `${BOAT_THE[b.type].startsWith('la ') ? 'Elle' : 'Il'} passe là où le pont ne bouge pas, de ${seconds(b.enter)} à ${seconds(b.leave)} : rien ne doit couper sa silhouette.`
          : b.under
            ? `${BOAT_THE[b.type].startsWith('la ') ? 'Elle' : 'Il'} passe sous le pont fermé, de ${seconds(b.enter)} à ${seconds(b.leave)} : rien ne doit couper sa silhouette.`
            : `${BOAT_THE[b.type].startsWith('la ') ? 'Elle' : 'Il'} franchit la ligne du pont${several ? ' ' + (b.mover + 1) : ''} de ${seconds(b.enter)} à ${seconds(b.leave)}.` + (b.clash ? ' À ce moment-là, le pont ne sera ni ouvert en grand, ni fermé.' : ''),
      bad: b.clash,
    });
  });
  plan.vehicles.forEach((v) => {
    const clash = v.on.filter((w) => w.clash);
    // In the order it meets them.
    const met = [...v.on].sort((a, b) => a.t0 - b.t0).map((w) => `sur le pont ${several ? w.mover + 1 : 'mobile'} de ${seconds(w.t0)} à ${seconds(w.t1)}`);
    rows.push({
      t: v.depart,
      kind: 'car',
      title: `${capital(VEHICLE_THE[v.type])} démarre${v.dir === -1 ? ', depuis la droite' : ''}`,
      text:
        (met.length ? capital(met.join(', puis ')) + '.' : 'Sans passer sur un pont mobile.') +
        (clash.length === 0 ? '' : several ? ` ${clash.length > 1 ? 'Ces ponts ne seront pas fermés' : `Le pont ${clash[0].mover + 1} ne sera pas fermé`}.` : ' Le pont ne sera pas fermé.'),
      bad: clash.length > 0,
    });
  });
  rows.sort((a, b) => a.t - b.t);
  return rows;
}

// ───────────────────────────── After a test ─────────────────────────────

const INTO: Record<string, string> = { ...MATERIAL_NOUN, road: 'le tablier', float: 'un flotteur', weight: 'un contrepoids' };

const LOOK = 'Touche « Ouvert », en haut à droite du chantier : tu verras ton pont une fois ouvert, et la silhouette du bateau.';

/** Why a moving bridge stopped short of its mark, and what to try: the same words whatever came of it. */
function because(cause: Cause, level: LevelDef, progress: number, winch: boolean): { why: string; tip: string } {
  const offers = (kind: Fitting) => !!level.fittings?.includes(kind);
  if (winch) {
    // A bridge hauled up on cables: nothing turns about an axis, and what moves it can only pull.
    switch (cause) {
      case 'held':
        return {
          why: 'Le pont n’a pas pu bouger : il est resté attaché au quai, et le treuil a tiré contre ses propres attaches.',
          tip: offers('lock') ? 'Pose un verrou sur chaque joint où le pont doit se détacher du quai : touche ce joint, puis « Verrou ».' : 'Rien ne doit retenir au quai ce que le treuil soulève.',
        };
      case 'dead':
        return {
          why: 'Le câble du treuil est arrivé presque à plat : il ne soulève plus le pont, il le tire vers sa tour. Et la tour, vers le pont.',
          tip: 'Un câble ne lève qu’avec la part de sa force qui monte. Amène la tête de la tour au-dessus du crochet, ou monte-la plus haut. ' + LOOK,
        };
      case 'block':
        return {
          why: 'Le treuil a tiré le pont contre quelque chose qui ne cède pas : le quai, sa tour, ou une autre pièce du pont.',
          tip: 'Un câble tire son crochet droit vers son tambour : rien ne doit se trouver sur ce chemin. ' + LOOK,
        };
      case 'fold':
        return {
          why: 'Le tablier a dû plier là où le pont se soulève. D’un tronçon à l’autre, un tablier est fait pour rester droit : de quelques degrés de trop, il casse.',
          tip: offers('hinge') ? 'Touche le joint autour duquel le pont tourne, et pose-y une charnière.' : 'Ne prolonge pas le tablier qui se lève par un tablier fixe : fais-le partir d’un ancrage, avec un verrou.',
        };
      case 'limp':
        return {
          why: 'Soulevé par ses crochets, le pont a plié au lieu de monter d’un bloc : il n’est pas assez raide.',
          tip: 'Donne-lui un treillis, des triangles d’un bout à l’autre : il montera d’une seule pièce.',
        };
      case 'stall':
        return {
          why: `Le treuil a calé : pour aller plus haut, il aurait dû tirer plus que ses ${kilonewtons(WINCH_PULL)}. Le pont n’était ouvert qu’à ${percent(progress)}.`,
          tip: 'Allège ce qu’il soulève, ou ajoute un treuil : ils se partagent le poids. Et regarde ses câbles : penché, un câble tire plus fort pour lever le même poids.',
        };
    }
  }
  switch (cause) {
    case 'held':
      return {
        why: 'Le pont n’a pas pu bouger : il est tenu des deux côtés, et le vérin a poussé contre ses propres attaches.',
        tip: offers('lock') ? 'Pose un verrou sur le joint où le pont doit se détacher : touche ce joint, puis « Verrou ». Un seul côté doit rester attaché, celui de l’axe.' : 'Un seul côté du pont doit rester attaché : celui autour duquel il tourne.',
      };
    case 'dead':
      return {
        why: 'Le vérin est arrivé à son point mort : en face de l’axe, ou presque, il ne fait plus tourner le pont. Il pousse dessus, et l’écartèle.',
        tip: 'Raccourcis sa course, ou éloigne son attache de l’axe. ' + LOOK,
      };
    case 'block':
      return {
        why: 'Le vérin a poussé le pont contre quelque chose qui ne cède pas : la rive, le fond, ou une autre pièce du pont.',
        tip: 'Vérifie le sens de sa course : un vérin qui s’allonge pousse, un vérin qui se raccourcit tire. ' + LOOK,
      };
    case 'fold':
      return {
        why: 'Le tablier a dû plier là où le pont tourne. D’un tronçon à l’autre, un tablier est fait pour rester droit : de quelques degrés de trop, il casse.',
        tip: offers('hinge') ? 'Touche le joint autour duquel le pont tourne, et pose-y une charnière.' : 'Ne prolonge pas le tablier qui se lève par un tablier fixe : fais-le partir d’un ancrage.',
      };
    case 'limp':
      return {
        why: 'Soulevé par un seul de ses joints, le pont a plié au lieu de tourner d’un bloc : il n’est pas assez raide.',
        tip: 'Donne-lui un treillis, des triangles d’un bout à l’autre : il se lèvera d’une seule pièce.',
      };
    case 'stall':
      return {
        why: `Le vérin a calé : pour aller plus loin, il aurait dû forcer plus que ses ${kilonewtons(PISTON_PUSH)}. Le pont n’était ouvert qu’à ${percent(progress)}.`,
        tip: 'Éloigne son attache de l’axe, pour lui donner plus de bras de levier' + (offers('weight') ? ', ou équilibre le pont avec un contrepoids de l’autre côté de l’axe.' : ', ou allège ce qu’il soulève.'),
      };
  }
}

/** What the result sheet says of a manoeuvre that lost the test: its title, what happened, why, and what to try. */
export function portFailure(verdict: PortVerdict, level: LevelDef, reason: FailReason): { title: string; text: string; why: string; tip: string; blink: boolean } {
  const offers = (kind: Fitting) => !!level.fittings?.includes(kind);
  // What drives the bridge concerned; for one that nothing drives, what the site has to drive it with.
  const winch = verdict.motor ? verdict.motor === 'winch' : level.materials.includes('winch') && !level.materials.includes('piston');
  if (verdict.kind === 'crash') {
    const title = 'Collision !';
    const text = `${capital(BOAT_THE[verdict.boat])} a heurté ${INTO[verdict.into]}.`;
    const said = (why: string, tip: string) => ({ title, text, why, tip, blink: false });
    const it = BOAT_THE[verdict.boat].startsWith('la ') ? 'Elle' : 'Il';
    if (verdict.cause === 'wreckage') {
      return said('Le pont avait déjà cédé : ce que le bateau a heurté en était tombé.', 'Cherche d’abord pourquoi il a cédé : relance le test, et suis des yeux la première pièce qui lâche.');
    }
    if (verdict.bridge === 'under') {
      return said(
        `${it} passe sous ton pont fermé, sans qu’on le lui ouvre : cette pièce était sur son chemin.`,
        'Sur le chantier, sa silhouette en pointillés montre la place qu’il lui faut sous le pont fermé : rien ne doit la couper. Un treillis posé au-dessus du tablier laisse le dessous libre.',
      );
    }
    if (verdict.cause === 'sag') {
      return said(
        'Ce qui porte les treuils a cédé sous le poids du pont : leurs tambours sont descendus avec lui, au lieu de rester en haut.',
        'Une tour tient par ses triangles : deux montants, et une diagonale à chaque étage. Une flèche se tient d’en dessous par une jambe, ou d’en haut par un tirant.',
      );
    }
    if (verdict.bridge === 'fixed') {
      return said(`${it} est passé${it === 'Elle' ? 'e' : ''} là où ton pont ne bouge pas, et cette pièce était sur son chemin.`, 'Sur le chantier, sa silhouette en pointillés montre la place qu’il lui faut : rien ne doit la couper, ni barre, ni flotteur, ni contrepoids.');
    }
    if (verdict.cause === 'idle') {
      if (winch) return said('Le pont est resté fermé : rien ne le fait bouger.', 'Il lui faut des treuils pour le soulever : trace-les d’un point haut jusqu’à un joint de la partie qui doit monter.' + (offers('lock') ? ' Et un verrou là où elle doit se détacher du quai.' : ''));
      return said('Le pont est resté fermé : rien ne le fait bouger.', offers('lock') ? 'Il lui faut un vérin pour le lever, et un verrou là où il doit se détacher de la rive.' : 'Il lui faut un vérin : trace-le d’un ancrage jusqu’à un joint de la partie qui doit se lever.');
    }
    if (verdict.cause === 'dropped') {
      if (winch) return said('Quand ses verrous se sont ouverts, plus rien ne retenait le pont : il est tombé au lieu de se lever.', 'Il lui faut des treuils, qui le portent et le soulèvent : trace-les d’un point haut jusqu’à un joint de la partie qui bouge.');
      return said('Quand son verrou s’est ouvert, plus rien ne retenait le pont : il est tombé au lieu de se lever.', 'Il lui faut un vérin, qui le porte et le lève : trace-le d’un ancrage jusqu’à un joint de la partie qui bouge.');
    }
    if (verdict.cause === 'down') {
      return said('Ouvert, ton pont est plus bas que fermé : son vérin l’a fait descendre vers l’eau au lieu de le lever.', 'Un vérin qui s’allonge pousse, un vérin qui se raccourcit tire : vérifie le sens de sa course. ' + LOOK);
    }
    if (verdict.cause) {
      const { why, tip } = because(verdict.cause, level, verdict.progress, winch);
      return said(why, tip);
    }
    if (verdict.bridge === 'open') {
      if (winch) return said('Le pont était pourtant levé jusqu’au bout de sa course : même là-haut, il reste sur le passage du bateau.', 'Fais enrouler plus de câble à ses treuils. S’ils n’en ont plus à enrouler, ce sont leurs tambours qui sont trop bas. ' + LOOK);
      return said('Le pont était pourtant ouvert en grand : même ouvert, il reste sur le passage du bateau.', 'Donne plus de course au vérin, ou rapproche son attache de l’axe pour que la même course lève davantage. ' + LOOK);
    }
    if (verdict.bridge === 'opening') {
      return said(
        `Le pont n’avait pas fini de s’ouvrir : il en était à ${percent(verdict.progress)} quand le bateau est arrivé.`,
        winch
          ? 'Une course plus courte est plus vite faite : ne lève pas le pont plus haut que le bateau ne le demande. La frise, en haut, montre quand le pont sera ouvert.'
          : 'Une course plus courte est plus vite faite. Pour qu’elle lève autant le pont, rapproche l’attache du vérin de l’axe. La frise, en haut, montre quand le pont sera ouvert.',
      );
    }
    return said(verdict.bridge === 'closing' ? 'Le pont avait commencé à se refermer avant que le bateau soit passé.' : 'Le pont était fermé quand le bateau est arrivé.', 'La frise, en haut, montre ce que fait le pont à chaque instant, et quand passe le bateau.');
  }
  if (verdict.kind === 'gap') {
    const who = VEHICLE_THE[verdict.vehicle];
    const title = 'Le pont n’était pas fermé';
    const text = FAIL_TEXT[reason];
    if (verdict.cause === 'dropped') {
      return {
        title,
        text,
        why: `Quand ${winch ? 'ses verrous se sont ouverts' : 'son verrou s’est ouvert'}, plus rien ne retenait le pont : il est tombé au lieu de se lever, et ${who} n’a plus trouvé de route.`,
        tip: winch ? 'Il lui faut des treuils, qui le portent et le soulèvent : trace-les d’un point haut jusqu’à un joint de la partie qui bouge.' : 'Il lui faut un vérin, qui le porte et le lève : trace-le d’un ancrage jusqu’à un joint de la partie qui bouge.',
        blink: false,
      };
    }
    if (verdict.cause) {
      const { why, tip } = because(verdict.cause, level, 0, winch);
      const stalled = winch ? 'Son treuil a calé : il lui aurait fallu tirer plus que ses ' + kilonewtons(WINCH_PULL) + '.' : 'Son vérin a calé : il lui aurait fallu forcer plus que ses ' + kilonewtons(PISTON_PUSH) + '.';
      return { title, text, why: `${capital(who)} a trouvé le pont resté en chemin. ${verdict.cause === 'stall' ? stalled : why}`, tip, blink: false };
    }
    if (verdict.bridge === 'unlocked') {
      return {
        title,
        text,
        why: `Le pont était redescendu, mais ${winch ? 'ses verrous n’avaient pas repris' : 'son verrou n’avait pas repris'} : ${who} a roulé sur un tablier qui ne tenait que par ${winch ? 'ses câbles' : 'son vérin'}.`,
        tip: winch
          ? 'Un verrou se referme quand ses deux côtés se retrouvent à moins de 30 cm l’un de l’autre. Un pont qui se balance au bout de ses câbles, ou qui redescend de travers, ne retombe pas dans ses verrous.'
          : 'Un verrou se referme quand ses deux côtés se retrouvent à moins de 30 cm l’un de l’autre. Si le pont plie ou pend trop, raidis-le.',
        blink: false,
      };
    }
    return {
      title,
      text,
      why: verdict.bridge === 'closing' ? `${capital(who)} a atteint le pont avant qu’il ait fini de se refermer.` : `${capital(who)} a trouvé le pont ouvert.`,
      tip: 'Les véhicules n’attendent pas. Sur la frise, en haut, le trait de chaque véhicule doit tomber là où le pont est fermé : une course plus courte se referme plus vite.',
      blink: false,
    };
  }
  const title = verdict.during === 'opening' ? 'Le pont a cédé en s’ouvrant' : verdict.during === 'open' ? 'Le pont a cédé une fois ouvert' : 'Le pont a cédé en se refermant';
  const text = `${capital(MATERIAL_NOUN[verdict.mat])} a lâché ${verdict.during === 'open' ? 'alors que le pont était ouvert' : 'pendant la manœuvre'}, sans aucun véhicule dessus.`;
  if (verdict.cause === 'overweight') {
    return {
      title,
      text,
      why: 'Le contrepoids l’emporte sur le pont : une fois le verrou ouvert, c’est lui qui entraîne tout, et le vérin doit retenir au lieu de pousser. Ce poids en trop, lancé puis arrêté, a eu raison du tablier.',
      tip: 'Allège le contrepoids, ou rapproche-le de l’axe : il doit équilibrer le pont, pas peser plus que lui.',
      blink: true,
    };
  }
  if (verdict.cause !== 'lift') return { title, text, ...because(verdict.cause, level, 0, winch), blink: true };
  if (winch) {
    return {
      title,
      text,
      why: 'Une fois ses verrous ouverts, le pont ne repose plus sur les quais : il pend à ses câbles. Tout son poids monte par eux jusqu’aux tambours, et redescend par ce qui les porte.',
      tip: 'Renforce ce qui porte les treuils : des barres courtes, des triangles, des pieds bien écartés. Et accroche chaque câble à un joint solide du treillis.',
      blink: true,
    };
  }
  return {
    title,
    text,
    why: 'Une fois son verrou ouvert, le pont ne repose plus sur l’autre rive : il ne tient que par son axe et par son vérin, comme un porte-à-faux. Tout son poids passe alors par là.',
    tip: 'Renforce-le entre l’axe et l’attache du vérin, et attache le vérin à un joint solide de son treillis.',
    blink: true,
  };
}
