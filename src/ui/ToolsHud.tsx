import type { JSX } from 'preact';
import { useEffect } from 'preact/hooks';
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
  fan: 'Série trace maintenant les haubans : d’un ancrage ou d’un mât, rejoins le tablier et glisse le long.',
  floats: 'Avec Série, fais glisser un flotteur le long du tablier : un joint sur deux en reçoit un.',
  posts: 'Avec Série, glisse le long du tablier : toutes ces pièces droites se posent d’un seul trait.',
  on: 'Série : trace le long du tablier. Dessous ou dessus, un treillis ; sur le tablier, des pièces droites.',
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

/** Pieces of the bridge laid by hand, straight up from a joint of the deck: the second one says the player is about to repeat himself. */
function uprightsByHand(game: Game): number {
  const members = game.editor.members;
  const deck = new Set<string>();
  for (const m of members) {
    if (!MATERIALS[m.mat].deck) continue;
    deck.add(m.x1 + ',' + m.y1);
    deck.add(m.x2 + ',' + m.y2);
  }
  return members.filter((m) => !MATERIALS[m.mat].deck && m.x1 === m.x2 && (deck.has(m.x1 + ',' + m.y1) || deck.has(m.x2 + ',' + m.y2))).length;
}

/**
 * What the tool says of itself, over the site: its sheet the first time it is turned on, and a
 * line when it arrives and each time it learns something. It also tells the game what the site
 * offers.
 */
export function SeriesGuide({ game, level }: { game: Game; level: LevelDef }) {
  void progressVersion.value;
  const all = settings.value.unlockAll;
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
      const cables = level.materials.some((m) => m !== 'road');
      if (firstTime('serie')) game.say(TIPS.arrival);
      else if (aids.fan && cables && !all && firstTime('serie-fan')) game.say(TIPS.fan);
      else if (aids.floats && !all && firstTime('serie-floats')) game.say(TIPS.floats);
    }, 900);
    return () => clearInterval(timer);
  }, [game, key]);

  // A second piece laid straight up from the deck by hand, the tool off: it could have been one stroke.
  const cost = game.cost.value;
  useEffect(() => {
    if (!aids.posts || game.aids.series.value || settings.value.tips.includes('serie-posts')) return;
    if (uprightsByHand(game) >= 2 && firstTime('serie-posts')) game.say(TIPS.posts);
  }, [game, cost]);

  if (!game.aids.guide.value) return null;
  return (
    <Sheet class="small aid" onClose={() => (game.aids.guide.value = false)}>
      {(close) => <SeriesCard aids={aids} onClose={close} />}
    </Sheet>
  );
}

const DECK = '#3b4252';

function Deck({ x1, x2, y = 14 }: { x1: number; x2: number; y?: number }) {
  return <line x1={x1} y1={y} x2={x2} y2={y} stroke={DECK} stroke-width="5" stroke-linecap="round" />;
}

function Dot({ x, y, anchor = false }: { x: number; y: number; anchor?: boolean }) {
  return <circle cx={x} cy={y} r={anchor ? 3.6 : 2.8} fill={anchor ? '#ff6b4a' : '#fff'} stroke={INK} stroke-width="1.6" />;
}

/** The finger, and the way it went. */
function Finger({ path, x, y }: { path: string; x: number; y: number }) {
  return (
    <>
      <path d={path} fill="none" stroke="#2f6fed" stroke-width="2" stroke-dasharray="1 5" stroke-linecap="round" />
      <circle cx={x} cy={y} r="7.5" fill="rgba(47, 111, 237, 0.22)" stroke="#2f6fed" stroke-width="1.6" />
    </>
  );
}

const joints = [8, 28, 48, 68, 88];

const PICTURES: Record<'truss' | 'posts' | 'fan' | 'floats', () => JSX.Element> = {
  truss: () => (
    <svg viewBox="0 0 96 48" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <path key={i} d={`M${8 + i * 20} 14l10 20 10-20`} fill="none" stroke={WOOD} stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round" />
      ))}
      <path d="M18 34h40" stroke={WOOD} stroke-width="3.2" stroke-linecap="round" />
      <Deck x1={8} x2={88} />
      {joints.map((x) => (
        <Dot key={x} x={x} y={14} anchor={x === 8 || x === 88} />
      ))}
      {[18, 38, 58].map((x) => (
        <Dot key={x} x={x} y={34} />
      ))}
      <Finger path="M8 14Q12 38 62 37" x={64} y={37} />
    </svg>
  ),
  posts: () => (
    <svg viewBox="0 0 96 48" aria-hidden="true">
      <path d="M8 6Q48 30 88 6" fill="none" stroke={INK} stroke-width="2.2" stroke-linecap="round" />
      {[28, 48, 68].map((x) => (
        <line key={x} x1={x} y1={x === 48 ? 18 : 14.5} x2={x} y2={40} stroke={INK} stroke-width="1.6" />
      ))}
      <Deck x1={8} x2={88} y={40} />
      {joints.map((x) => (
        <Dot key={x} x={x} y={40} anchor={x === 8 || x === 88} />
      ))}
      {[28, 48, 68].map((x) => (
        <Dot key={x} x={x} y={x === 48 ? 18 : 14.5} />
      ))}
      <Finger path="M8 40H70" x={72} y={40} />
    </svg>
  ),
  fan: () => (
    <svg viewBox="0 0 96 48" aria-hidden="true">
      <line x1={48} y1={40} x2={48} y2={6} stroke={STEEL} stroke-width="4" stroke-linecap="round" />
      {[8, 28, 68, 88].map((x) => (
        <line key={x} x1={48} y1={6} x2={x} y2={40} stroke={INK} stroke-width="1.6" opacity={x > 48 ? 0.3 : 1} />
      ))}
      <Deck x1={8} x2={88} y={40} />
      {joints.map((x) => (
        <Dot key={x} x={x} y={40} anchor={x === 8 || x === 88} />
      ))}
      <Dot x={48} y={6} />
      <Finger path="M48 6L30 38L10 40" x={8} y={40} />
    </svg>
  ),
  floats: () => (
    <svg viewBox="0 0 96 48" aria-hidden="true">
      <path d="M0 33q6-4 12 0t12 0 12 0 12 0 12 0 12 0 12 0 12 0v15H0z" fill="rgba(47, 111, 237, 0.2)" />
      {[28, 68].map((x) => (
        <circle key={x} cx={x} cy={29} r="8" fill="#f4a24a" stroke="#1f2937" stroke-width="1.6" />
      ))}
      <Deck x1={8} x2={88} y={16} />
      {joints.map((x) => (
        <Dot key={x} x={x} y={16} anchor={x === 8 || x === 88} />
      ))}
      <Finger path="M28 16H70" x={72} y={16} />
    </svg>
  ),
};

function SeriesCard({ aids, onClose }: { aids: Aids; onClose: () => void }) {
  const rows: { picture: keyof typeof PICTURES; title: string; text: string }[] = [];
  if (aids.truss) {
    rows.push({
      picture: 'truss',
      title: 'Un treillis',
      text: 'Pars d’un joint du tablier et glisse dessous, ou dessus : un V par tronçon, et la membrure de pointe en pointe. Plus ton doigt s’écarte du tablier, plus le treillis est haut.',
    });
  }
  if (aids.posts) {
    rows.push({
      picture: 'posts',
      title: 'Des suspentes, des poteaux',
      text: 'Pars d’un joint du tablier et glisse sur le tablier lui-même : chaque joint est relié à celui qui se trouve juste au-dessus ou au-dessous de lui.',
    });
  }
  if (aids.fan) {
    rows.push({
      picture: 'fan',
      title: 'Des haubans',
      text: 'Pars d’un ancrage ou d’un mât, rejoins le tablier et glisse le long : une pièce vers chaque joint que ton doigt balaie.',
    });
  }
  if (aids.floats) {
    rows.push({
      picture: 'floats',
      title: 'Une rangée de flotteurs',
      text: 'Avec le flotteur, glisse le long du tablier : un joint sur deux en reçoit un.',
    });
  }
  return (
    <>
      <div class="eyebrow">Nouvel outil</div>
      <h2>
        <span class="aid-icon">
          <IconSeries />
        </span>
        Série
      </h2>
      <p>Tu sais poser un treillis barre par barre : inutile de recommencer à chaque pont. Avec Série, un trait le long du tablier se répète de joint en joint.</p>
      <ul class="aid-rows">
        {rows.map((row) => {
          const Picture = PICTURES[row.picture];
          return (
            <li key={row.picture}>
              <Picture />
              <span>
                <b>{row.title}</b>
                {row.text}
              </span>
            </li>
          );
        })}
      </ul>
      <p class="muted">Le matériau est celui de la palette, et Annuler reprend tout le trait. À toi ensuite de renforcer, pièce par pièce, là où ça force.</p>
      <button class="btn primary wide" onClick={onClose}>
        Compris
      </button>
    </>
  );
}
