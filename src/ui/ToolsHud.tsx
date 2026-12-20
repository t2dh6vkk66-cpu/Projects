import type { JSX } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import type { LevelDef } from '../data/level-types';
import type { Game } from '../game/game';
import type { Aids } from '../game/tools-touch';
import { MATERIALS } from '../sim/materials';
import { aidsFor, hasSeries } from '../state/aids';
import { firstTime, progressVersion, settings } from '../state/progress';
import { INK, STEEL, WOOD } from './figure-kit';
import { Sheet } from './Sheet';
import './tools.css';

/** A deck on its truss: what the tool is most often asked for. */
export const IconSeries = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M2.5 7h19" />
    <path d="M4 7l3.2 9 3.2-9 3.2 9 3.2-9 3.2 9" stroke-width="1.7" />
    <path d="M7.2 16h12.8" />
  </svg>
);

/** The tips the tool gives of itself, each one once. */
const TIPS = {
  arrival: 'Nouvel outil : Série. Avec lui, un trait le long du tablier pose tout un treillis.',
  fan: 'Avec Série : pars du même point, rejoins le tablier plus loin que ton dernier hauban et glisse. La rangée garde cet écart.',
  floats: 'Avec Série, fais glisser un flotteur le long du tablier : la rangée garde l’écart de tes deux premiers.',
  posts: 'Avec Série, glisse le long du tablier : toutes ces pièces verticales se posent d’un seul trait.',
  ties: 'Avec Série : pars du joint d’où part ton premier câble et glisse le long du tablier. Les autres joints s’accrochent de la même façon.',
  on: 'Série : trace le long du tablier. Dessous ou dessus, un treillis ; sur le tablier, des suspentes ou des poteaux.',
};

/** The Série tool in the bar of tools, beside the mirror: shown once the site has something to offer it. */
export function SeriesTool({ game, level }: { game: Game; level: LevelDef }) {
  // Progress may change while the site is open: a test that is won hands a new series over.
  void progressVersion.value;
  const aids = aidsFor(level);
  if (!hasSeries(aids)) return null;
  const on = game.aids.series.value;
  // Until it has been tried once, the tool asks to be.
  const untried = !settings.value.tips.includes('serie-sheet');
  return (
    <button
      class={'tool tool-series' + (on ? ' on' : '') + (untried ? ' untried' : '')}
      aria-pressed={on}
      aria-label="Série : répéter le trait le long du tablier"
      onClick={() => {
        game.aids.series.value = !on;
        if (on) return;
        // The tool is a way of drawing: the pencil comes back with it.
        if (game.tool.value !== 'build') game.setTool('build');
        if (firstTime('serie-sheet')) game.aids.guide.value = true;
        else if (firstTime('serie-on-2') || firstTime('serie-on-3')) game.say(TIPS.on);
      }}
    >
      <IconSeries />
      <span>Série</span>
    </button>
  );
}

/**
 * What the player is laying by hand between the deck and what runs over or under it: how many
 * joints of the deck have a piece straight up or down to a joint of something else (a post in
 * several pieces is one post), how many cables lean the same way from one, and how many pieces
 * leave one joint away from the deck for joints of the deck (the stays of a ring, of a mast).
 * The second of any says the player is about to repeat himself, and the tool could do it.
 */
function byHand(game: Game): { upright: number; leaning: number; stays: number; pieces: number; floats: number } {
  const editor = game.editor;
  const deck = new Set<string>();
  for (const m of [...(game.level.preset ?? []), ...editor.members]) {
    if (!MATERIALS[m.mat].deck) continue;
    deck.add(m.x1 + ',' + m.y1);
    deck.add(m.x2 + ',' + m.y2);
  }
  const upright = new Set<number>();
  const leans = new Map<number, number>();
  const fans = new Map<string, number>();
  for (const m of editor.members) {
    if (MATERIALS[m.mat].deck) continue;
    const from1 = deck.has(m.x1 + ',' + m.y1);
    const from2 = deck.has(m.x2 + ',' + m.y2);
    if (!from1 && !from2) continue;
    const far = from1 ? { x: m.x2, y: m.y2 } : { x: m.x1, y: m.y1 };
    // The far end is a joint of something: an anchor, or where other pieces meet. A post that stands on nothing is no row in the making.
    if (!editor.isAnchor(far.x, far.y) && editor.membersAt(far.x, far.y).length < 2) continue;
    const dx = from1 ? m.x2 - m.x1 : m.x1 - m.x2;
    // Straight up, between a deck and anything; leaning, a cable from the deck to something that is not a deck.
    if (dx === 0) upright.add(m.x1);
    else if (from1 !== from2 && MATERIALS[m.mat].tensionOnly) leans.set(dx, (leans.get(dx) ?? 0) + 1);
    if (from1 !== from2) fans.set(far.x + ',' + far.y, (fans.get(far.x + ',' + far.y) ?? 0) + 1);
  }
  return { upright: upright.size, leaning: Math.max(0, ...leans.values()), stays: Math.max(0, ...fans.values()), pieces: editor.members.length, floats: editor.floats.length };
}

/**
 * What the tool says of itself, over the site: its sheet the first time it is turned on, a line
 * when it arrives, and a line when the player starts to repeat by hand what it would lay in one
 * stroke (a second post, a second tie that leans like the first, a second stay from the same
 * ring, a second float). It also tells the game what the site offers.
 */
export function SeriesGuide({ game, level }: { game: Game; level: LevelDef }) {
  void progressVersion.value;
  const aids = aidsFor(level);
  const key = `${aids.truss},${aids.posts},${aids.fan},${aids.floats}`;
  useEffect(() => {
    game.aids.allow = aids;
    if (!hasSeries(aids)) game.aids.series.value = false;
  }, [game, key]);

  // One line when the site opens with something new, once nothing hides the site.
  useEffect(() => {
    if (!hasSeries(aids)) return;
    const timer = setInterval(() => {
      if (document.querySelector('.sheet') || game.mode.value !== 'build') return;
      clearInterval(timer);
      if (firstTime('serie')) game.say(TIPS.arrival);
    }, 900);
    return () => clearInterval(timer);
  }, [game, key]);

  // A second piece laid by hand straight up from the deck, a second cable that leans like the first, a second stay from the same ring: it could have been one stroke.
  const cost = game.cost.value;
  const before = useRef({ upright: 0, leaning: 0, stays: 0, pieces: 0, floats: 0 });
  useEffect(() => {
    const was = before.current;
    const laid = (before.current = byHand(game));
    // A second float given by a touch (or the first and its image in the mirror): the next ones could be a row.
    if (aids.floats && was.floats < 2 && laid.floats >= 2 && laid.floats - was.floats <= 2 && laid.pieces === was.pieces && firstTime('serie-floats')) game.say(TIPS.floats);
    if (!aids.posts) return;
    // One more than there was, from a stroke that laid one piece, or one and its image in the mirror: laid by hand.
    // A row of them is the tool's own doing, and needs no telling.
    const added = laid.pieces - was.pieces;
    if (added < 1 || added > 2) return;
    if (was.leaning === 1 && laid.leaning === 2 && firstTime('serie-ties')) game.say(TIPS.ties);
    else if (aids.fan && was.stays === 1 && laid.stays === 2 && firstTime('serie-fan')) game.say(TIPS.fan);
    else if (was.upright === 1 && laid.upright === 2 && !game.aids.series.value && firstTime('serie-posts')) game.say(TIPS.posts);
  }, [game, cost]);

  if (!game.aids.guide.value) return null;
  return (
    <Sheet class="aid" onClose={() => (game.aids.guide.value = false)}>
      {(close) => <SeriesCard aids={aids} onClose={close} />}
    </Sheet>
  );
}

const DECK = '#3b4252';
const CABLE = '#2b303b';
const TOUCH = '#2f6fed';

function Deck({ x1, x2, y }: { x1: number; x2: number; y: number }) {
  return <line x1={x1} y1={y} x2={x2} y2={y} stroke={DECK} stroke-width="6" stroke-linecap="round" />;
}

function Dot({ x, y, anchor = false }: { x: number; y: number; anchor?: boolean }) {
  return <circle cx={x} cy={y} r={anchor ? 4.2 : 3.2} fill={anchor ? '#ff6b4a' : '#fff'} stroke={INK} stroke-width="1.8" />;
}

/** The way the finger went, and the finger at the end of it. */
function Finger({ path, x, y }: { path: string; x: number; y: number }) {
  return (
    <>
      <path d={path} fill="none" stroke={TOUCH} stroke-width="2.4" stroke-dasharray="0.1 5.4" stroke-linecap="round" />
      <circle cx={x} cy={y} r="9" fill="rgba(47, 111, 237, 0.2)" stroke={TOUCH} stroke-width="1.8" />
      <circle cx={x} cy={y} r="2.4" fill={TOUCH} />
    </>
  );
}

/** Where the joints of the deck stand in the pictures. */
const JOINTS = [12, 36, 60, 84, 108];

/** One small picture for each thing the tool repeats: the deck, what the stroke lays, and the finger. */
const PICTURES: Record<'truss' | 'posts' | 'fan' | 'floats', () => JSX.Element> = {
  truss: () => (
    <svg viewBox="0 0 120 64" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <path key={i} d={`M${12 + i * 24} 16l12 26 12-26`} fill="none" stroke={WOOD} stroke-width="4" stroke-linejoin="round" stroke-linecap="round" />
      ))}
      <path d="M24 42h48" stroke={WOOD} stroke-width="4" stroke-linecap="round" />
      <Deck x1={12} x2={108} y={16} />
      {JOINTS.map((x) => (
        <Dot key={x} x={x} y={16} anchor={x === 12 || x === 108} />
      ))}
      {[24, 48, 72].map((x) => (
        <Dot key={x} x={x} y={42} />
      ))}
      <Finger path="M12 16Q15 44 76 45" x={79} y={45} />
    </svg>
  ),
  posts: () => (
    <svg viewBox="0 0 120 64" aria-hidden="true">
      <path d="M12 8Q60 40 108 8" fill="none" stroke={CABLE} stroke-width="3" stroke-linecap="round" />
      {[36, 60, 84].map((x) => (
        <line key={x} x1={x} y1={x === 60 ? 24 : 20} x2={x} y2={50} stroke={CABLE} stroke-width="2" opacity={x === 84 ? 0.3 : 1} />
      ))}
      <Deck x1={12} x2={108} y={50} />
      {JOINTS.map((x) => (
        <Dot key={x} x={x} y={50} anchor={x === 12 || x === 108} />
      ))}
      {[36, 60, 84].map((x) => (
        <Dot key={x} x={x} y={x === 60 ? 24 : 20} />
      ))}
      <Finger path="M12 50H62" x={66} y={50} />
    </svg>
  ),
  fan: () => (
    <svg viewBox="0 0 120 64" aria-hidden="true">
      <line x1={60} y1={50} x2={60} y2={8} stroke={STEEL} stroke-width="5" stroke-linecap="round" />
      {[12, 36, 84, 108].map((x) => (
        <line key={x} x1={60} y1={8} x2={x} y2={50} stroke={CABLE} stroke-width="2" opacity={x > 60 ? 0.3 : 1} />
      ))}
      <Deck x1={12} x2={108} y={50} />
      {JOINTS.map((x) => (
        <Dot key={x} x={x} y={50} anchor={x === 12 || x === 108} />
      ))}
      <Dot x={60} y={8} />
      <Finger path="M60 8L38 48L16 50" x={12} y={50} />
    </svg>
  ),
  floats: () => (
    <svg viewBox="0 0 120 64" aria-hidden="true">
      <path d="M0 44q7.5-5 15 0t15 0 15 0 15 0 15 0 15 0 15 0 15 0v20H0z" fill="rgba(47, 111, 237, 0.2)" />
      {[24, 48, 72, 96].map((x) => (
        <circle key={x} cx={x} cy={37} r="10" fill="#f4a24a" stroke="#1f2937" stroke-width="1.8" opacity={x > 48 ? 0.55 : 1} />
      ))}
      <Deck x1={0} x2={120} y={22} />
      {[0, 24, 48, 72, 96, 120].map((x) => (
        <Dot key={x} x={x} y={22} />
      ))}
      <Finger path="M48 22H94" x={98} y={22} />
    </svg>
  ),
};

/** What the tool repeats on this site, each with its gesture in a sentence. */
function rowsFor(aids: Aids): { picture: keyof typeof PICTURES; title: string; text: string }[] {
  const rows: { picture: keyof typeof PICTURES; title: string; text: string }[] = [];
  if (aids.truss) {
    rows.push({
      picture: 'truss',
      title: 'Treillis',
      text: 'Pars d’un joint du tablier et glisse dessous, ou dessus. Plus ton doigt s’en écarte, plus le treillis est haut.',
    });
  }
  if (aids.posts) {
    rows.push({
      picture: 'posts',
      title: 'Suspentes, poteaux',
      text: 'Pars d’un joint du tablier et glisse le long : chaque joint est relié à celui qui est juste au-dessus ou au-dessous.',
    });
  }
  if (aids.fan) {
    rows.push({
      picture: 'fan',
      title: 'Haubans',
      text: 'Pars d’un ancrage ou du sommet d’un mât, rejoins le tablier et glisse le long : une pièce vers chaque joint.',
    });
  }
  if (aids.floats) {
    rows.push({
      picture: 'floats',
      title: 'Flotteurs',
      text: 'Pose deux flotteurs, puis glisse à partir du second le long du tablier : la rangée garde leur écart.',
    });
  }
  return rows;
}

function SeriesCard({ aids, onClose }: { aids: Aids; onClose: () => void }) {
  const rows = rowsFor(aids);
  return (
    <>
      <h2>
        <span class="aid-icon">
          <IconSeries />
        </span>
        <span class="aid-title">
          <span class="eyebrow">Nouvel outil</span>
          Série
        </span>
      </h2>
      <p>Tu sais poser un treillis barre par barre : inutile de recommencer à chaque pont. Avec Série, un trait le long du tablier se répète de joint en joint, dans le matériau de la palette.</p>
      <ul class={'aid-rows of-' + rows.length}>
        {rows.map((row) => {
          const Picture = PICTURES[row.picture];
          return (
            <li key={row.picture}>
              <Picture />
              <b>{row.title}</b>
              <span>{row.text}</span>
            </li>
          );
        })}
      </ul>
      <p class="muted">Annuler reprend tout le trait. À toi ensuite de renforcer, pièce par pièce, là où ça force.</p>
      <button class="btn primary wide" onClick={onClose}>
        Compris
      </button>
    </>
  );
}
