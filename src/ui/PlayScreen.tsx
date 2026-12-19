import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { sfx } from '../audio/sfx';
import { lessonById } from '../data/lessons';
import type { LevelDef } from '../data/level-types';
import { levelKey } from '../data/level-types';
import { WORLDS } from '../data/levels';
import { WEATHER_NAMES, weatherEffects, weatherFigure, weatherMatters, weatherSummary } from '../data/weather';
import { drawVehicleIcon } from '../game/draw-vehicles';
import { Game, VEHICLE_NAMES, type Outcome, type Pick } from '../game/game';
import { releaseCanvas } from '../game/release';
import { LOAD_GRADIENT, THEMES, loadColor, type LoadView } from '../game/themes';
import { FLOAT_COST, MATERIALS, compressionCapacity, reachesAnywhere, type MaterialId } from '../sim/materials';
import type { VehicleId } from '../sim/types';
import { VEHICLE_SPECS, vehicleMass } from '../sim/vehicles';
import { countAttempt, firstTime, levelProgress, loadDesign, markLessonSeen, recordResult, revealHint, saveDesign, settings, updateSettings } from '../state/progress';
import {
  BLOW_TIP,
  FAIL_TEXT,
  FAIL_TITLES,
  MATERIAL_BLURB,
  MATERIAL_NAMES,
  SPENT_TIP,
  SWING_TIP,
  STRUCK_TIP,
  STRUCK_WHY,
  blowSentence,
  boulders,
  breakSentence,
  breakTip,
  openedSentence,
  openedTip,
  euros,
  length,
  kilonewtons,
  metres,
  percent,
  spentWhy,
  swingSentence,
  tonnes,
} from './format';
import {
  IconArrows,
  IconBack,
  IconBook,
  IconBoulder,
  IconBulb,
  IconCheck,
  IconClose,
  IconEraser,
  IconFloat,
  IconGauge,
  IconInfo,
  IconMirror,
  IconMove,
  IconNext,
  IconPause,
  IconPencil,
  IconPlay,
  IconPushPull,
  IconQuake,
  IconRedo,
  IconReplay,
  IconSliders,
  IconStar,
  IconTarget,
  IconTrash,
  IconUndo,
  WeatherIcon,
  IconMoon,
} from './icons';
import { LessonCard } from './LessonCard';
import { BoatBadge, JointChip, LookToggle, PistonLive, PistonSheet, PlanSheet, PlanStrip, StrokeRow } from './PortHud';
import { ConstraintRows, RationLeft } from './Rations';
import { portFailure } from './port-text';
import { Sheet } from './Sheet';
import { SeriesGuide, SeriesTool } from './ToolsHud';

interface Props {
  level: LevelDef;
  /** Position in the campaign, or null in the free-play workshop. */
  number: number | null;
  onExit: () => void;
  onNext: (() => void) | null;
  /** Free play: back to the workshop's settings. */
  onConfigure?: () => void;
}

type Panel = { kind: 'brief' } | { kind: 'hints' } | { kind: 'conditions' } | { kind: 'material'; mat: Pick } | { kind: 'lesson'; id: string } | { kind: 'confirm-clear' } | { kind: 'plan' } | null;

type Gained = { crossed: boolean; intact: boolean; thrifty: boolean } | null;

/** Sites at least this wide between their outermost anchors are cramped on a phone held upright, m. */
const WIDE_SITE = 12;

function cssInset(name: string): number {
  return parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)) || 0;
}

/** Does the level have conditions worth a reminder in the heads-up display? */
function hasConditions(level: LevelDef): boolean {
  return !!level.sandbox || weatherMatters(level) || !!level.quake || level.weather === 'space' || !!level.attacks?.length;
}

export function PlayScreen({ level, number, onExit, onNext, onConfigure }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const topRef = useRef<HTMLElement>(null);
  const bottomRef = useRef<HTMLElement>(null);
  const rulersRef = useRef<HTMLDivElement>(null);
  const [game, setGame] = useState<Game | null>(null);
  const sandbox = !!level.sandbox;
  const firstVisit = !sandbox && levelProgress(levelKey(level)).attempts === 0 && !loadDesign(levelKey(level));
  const [panel, setPanel] = useState<Panel>(firstVisit ? { kind: 'brief' } : null);
  const [gained, setGained] = useState<Gained>(null);

  useEffect(() => {
    const g = new Game(canvasRef.current!, level, loadDesign(levelKey(level)));
    g.slowMotion = settings.value.slowMotion;
    g.view.value = settings.value.loadView;
    g.guide = number === 1 && !levelProgress(levelKey(level)).stars.crossed;
    g.onChange = (design) => saveDesign(levelKey(level), design);
    g.onOutcome = (outcome) => {
      if (sandbox) setGained(null);
      else if (outcome.stars.crossed) setGained(recordResult(levelKey(level), outcome.stars, outcome.cost));
      else {
        countAttempt(levelKey(level));
        setGained(null);
      }
    };
    setGame(g);
    (window as unknown as { __game?: Game }).__game = g;
    return () => g.destroy();
  }, [level]);

  const mode = game?.mode.value ?? 'build';
  const outcome = game?.outcome.value ?? null;

  // Tell the camera how much of the screen the interface covers. The building
  // bars are the reference: the view must not shift when a test starts.
  useLayoutEffect(() => {
    if (!game) return;
    const measure = () => {
      // Where the bars lie once they are in place: their place in the layout, not where they are
      // on the screen right now. They slide in when the screen opens and when a test ends, and a
      // measure taken on the way would leave the site a few points off for good.
      const topBar = topRef.current;
      const bottomBar = bottomRef.current;
      const top = topBar ? topBar.offsetTop + topBar.offsetHeight : 60;
      const room = (bottomBar?.offsetParent as HTMLElement | null)?.clientHeight ?? window.innerHeight;
      const bottom = bottomBar ? room - bottomBar.offsetTop : 90;
      game.setInsets({ top: top + 6, bottom: bottom + 6, left: cssInset('--sal') + 8, right: cssInset('--sar') + 8 });
    };
    if (mode === 'build') measure();
    // When the device turns, the screen changes size and, a few frames later and without a word,
    // so do its margins (the camera housing, the home indicator): the bars then move once more.
    // The screen and two rulers the size of those margins are watched, so that the last measure
    // is always taken on the layout that stays. During a test only such a change moves the view.
    let stated = mode === 'build';
    const watcher = new ResizeObserver(() => {
      // An observer first states the sizes as they are: during a test that is no change.
      if (stated) measure();
      stated = true;
    });
    const screen = topRef.current?.offsetParent;
    for (const el of [screen, ...(rulersRef.current?.children ?? [])]) if (el) watcher.observe(el);
    window.addEventListener('resize', measure);
    window.addEventListener('orientationchange', measure);
    return () => {
      watcher.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('orientationchange', measure);
    };
  }, [game, mode]);

  useEffect(() => {
    if (!game) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === ' ') {
        e.preventDefault();
        if (game.mode.value === 'build') game.startTest();
        else game.stopTest();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) game.redo();
        else game.undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        game.redo();
      } else if (e.key === 'Delete' || e.key === 'Backspace') game.deleteSelected();
      else if (e.key === 'e') game.setTool(game.tool.value === 'erase' ? 'build' : 'erase');
      else if (e.key === 'm') game.setTool(game.tool.value === 'move' ? 'build' : 'move');
      else if (e.key >= '1' && e.key <= '9') {
        const picks: Pick[] = [...level.materials, ...(level.floats ? (['float'] as Pick[]) : [])];
        const pick = picks[Number(e.key) - 1];
        if (pick) game.setPick(pick);
      } else if (e.key === 'Escape') setPanel(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [game, level]);

  // A test does not run on behind a sheet the player is reading.
  useEffect(() => {
    if (game) game.frozen = panel !== null;
  }, [game, panel]);

  // A wide site on a phone held upright: say once, when nothing hides it, that turning the phone shows more.
  // A long course is said to be one every time it is opened that way: upright, a hundred metres of road
  // are four points to the metre.
  const toldLong = useRef(false);
  useEffect(() => {
    if (!game || panel !== null || mode !== 'build') return;
    if (!(window.innerHeight > window.innerWidth && window.innerWidth < 520)) return;
    const xs = level.anchors.map((a) => a.x);
    if (Math.max(...xs) - Math.min(...xs) < WIDE_SITE) return;
    const timer = setTimeout(() => {
      if (level.course) {
        if (!toldLong.current) game.say('Ce chantier est long : tourne ton téléphone pour le voir en entier.');
        toldLong.current = true;
        firstTime('rotate');
      } else if (firstTime('rotate')) game.say('Astuce : tourne ton téléphone pour voir plus large.');
    }, 900);
    return () => clearTimeout(timer);
  }, [game, panel, mode, level]);

  // The first test ever: point out that bars can be probed.
  useEffect(() => {
    if (!game || mode !== 'sim') return;
    const timer = setTimeout(() => {
      if (game.mode.value !== 'sim' || game.outcome.value) return;
      // Whoever is already reading a bar has found out alone: the tip is never shown.
      const found = !!game.probe.value;
      if (firstTime('probe') && !found) game.say('Touche une barre pour lire l’effort qu’elle porte.');
    }, 2600);
    return () => clearTimeout(timer);
  }, [game, mode]);

  return (
    <div class={'play theme-' + level.theme}>
      <canvas ref={canvasRef} class="play-canvas" />
      <div class="safe-rulers" ref={rulersRef} aria-hidden="true">
        <i />
        <i />
      </div>

      <header class="hud-top" ref={topRef}>
        <button class="btn-round" onClick={onExit} aria-label={sandbox ? 'Retour à l’atelier' : 'Retour aux niveaux'}>
          <IconBack />
        </button>
        <button class="hud-title" onClick={() => setPanel(sandbox ? { kind: 'conditions' } : { kind: 'brief' })}>
          <span class="hud-level">{number ? `${number}. ${level.name}` : level.name}</span>
          <span class="hud-concept">{level.concept}</span>
        </button>
        {hasConditions(level) && (
          <button class={'hud-weather weather-' + level.weather} onClick={() => setPanel({ kind: 'conditions' })} aria-label="Conditions du chantier">
            {level.quake ? <IconQuake size={20} /> : level.attacks?.length ? <IconBoulder size={20} /> : <WeatherIcon kind={level.weather} size={20} />}
            {level.quake ? (
              <span>Séisme</span>
            ) : level.attacks?.length ? (
              <span>Catapulte</span>
            ) : weatherFigure(level) ? (
              <span>
                <span class="hud-weather-name">{WEATHER_NAMES[level.weather]} · </span>
                {weatherFigure(level)}
              </span>
            ) : (
              <span>{WEATHER_NAMES[level.weather]}</span>
            )}
          </button>
        )}
        {game?.port && <PlanStrip game={game} onOpen={() => setPanel({ kind: 'plan' })} />}
        {game && <Budget game={game} level={level} />}
        <button class="btn-round" onClick={() => game?.recenter()} aria-label="Recentrer la vue">
          <IconTarget />
        </button>
        {sandbox ? (
          <button class="btn-round" onClick={onConfigure} aria-label="Régler le chantier">
            <IconSliders />
          </button>
        ) : (
          <button class="btn-round hint" onClick={() => setPanel({ kind: 'hints' })} aria-label="Indices">
            <IconBulb />
          </button>
        )}
      </header>

      {game && mode === 'build' && (
        <BuildBar game={game} level={level} barRef={bottomRef} onMaterialInfo={(mat) => setPanel({ kind: 'material', mat })} onClear={() => setPanel({ kind: 'confirm-clear' })} />
      )}
      {game && mode === 'sim' && <SimBar game={game} barRef={bottomRef} />}
      {game && !outcome && <ProbeChip game={game} />}
      {game && mode === 'build' && <JointChip game={game} />}
      {game && mode === 'build' && <LookToggle game={game} />}
      {game && <Toast game={game} />}
      {game && mode === 'build' && <SeriesGuide game={game} level={level} />}

      {panel?.kind === 'brief' && <BriefPanel level={level} number={number ?? 0} onClose={() => setPanel(null)} />}
      {panel?.kind === 'conditions' && <ConditionsPanel level={level} onClose={() => setPanel(null)} />}
      {panel?.kind === 'hints' && game && <HintsPanel level={level} game={game} onClose={() => setPanel(null)} onLesson={(id) => setPanel({ kind: 'lesson', id })} />}
      {panel?.kind === 'material' && <MaterialPanel pick={panel.mat} onClose={() => setPanel(null)} />}
      {panel?.kind === 'plan' && game && <PlanSheet game={game} level={level} onClose={() => setPanel(null)} />}
      {panel?.kind === 'lesson' && (
        <Sheet class="lesson" onClose={() => setPanel(null)}>
          {(close) => <LessonCard id={panel.id} onClose={close} />}
        </Sheet>
      )}
      {panel?.kind === 'confirm-clear' && game && (
        <Sheet class="small" onClose={() => setPanel(null)}>
          {(close) => (
            <>
              <h2>Tout effacer ?</h2>
              <p>Ton pont sera supprimé. Tu pourras encore le retrouver avec le bouton Annuler.</p>
              <div class="row end">
                <button class="btn ghost" onClick={close}>
                  Garder
                </button>
                <button
                  class="btn danger"
                  onClick={() => {
                    game.clearAll();
                    close();
                  }}
                >
                  Effacer
                </button>
              </div>
            </>
          )}
        </Sheet>
      )}

      {game && outcome && !panel && (
        <ResultPanel
          level={level}
          outcome={outcome}
          gained={gained}
          onEdit={() => game.stopTest()}
          onReplay={(slow) => {
            game.startTest();
            game.speed.value = slow ? 0.25 : 1;
          }}
          onDismiss={() => (game.outcome.value = null)}
          onHints={() => {
            game.stopTest();
            setPanel({ kind: 'hints' });
          }}
          onNext={onNext}
          onExit={onExit}
          onConfigure={onConfigure}
          onLesson={(id) => setPanel({ kind: 'lesson', id })}
        />
      )}
    </div>
  );
}

function Budget({ game, level }: { game: Game; level: LevelDef }) {
  const cost = game.cost.value;
  if (level.sandbox) {
    return (
      <div class="budget free" title="Coût du pont">
        <div class="budget-text">
          <span>Coût </span>
          <b>{euros(cost)}</b>
        </div>
      </div>
    );
  }
  const over = cost > level.budget;
  const ratio = Math.min(1, cost / level.budget);
  const expert = level.expertBudget / level.budget;
  return (
    <div class={'budget' + (over ? ' over' : '')} title="Coût du pont / budget">
      <div class="budget-text">
        <b>{euros(cost)}</b>
        <span> / {euros(level.budget)}</span>
      </div>
      <div class="budget-bar">
        <i style={{ width: ratio * 100 + '%' }} class={cost <= level.expertBudget ? 'thrifty' : ''} />
        <em style={{ left: expert * 100 + '%' }} />
      </div>
    </div>
  );
}

function Swatch({ pick }: { pick: Pick }) {
  if (pick === 'float') return <span class="swatch swatch-float" />;
  return <span class={'swatch swatch-' + pick} />;
}

function BuildBar({ game, level, barRef, onMaterialInfo, onClear }: { game: Game; level: LevelDef; barRef: { current: HTMLElement | null }; onMaterialInfo: (mat: Pick) => void; onClear: () => void }) {
  const tool = game.tool.value;
  const pick = game.pick.value;
  const picks: Pick[] = [...level.materials, ...(level.floats ? (['float'] as Pick[]) : [])];
  return (
    <footer class="hud-bottom" ref={barRef}>
      <div class="palette" role="toolbar" aria-label="Matériaux">
        {picks.map((p) => {
          const active = tool === 'build' && pick === p;
          return (
            <button
              key={p}
              class={'mat' + (active ? ' on' : '') + (p !== 'float' && MATERIAL_NAMES[p].length > 9 ? ' wide' : '')}
              aria-label={(p === 'float' ? 'Flotteur' : MATERIAL_NAMES[p]) + (active ? ' : voir la fiche' : '')}
              onClick={() => {
                sfx.tap();
                if (active) onMaterialInfo(p);
                else game.setPick(p);
              }}
            >
              {active && (
                <span class="mat-info" aria-hidden="true">
                  <IconInfo size={14} />
                </span>
              )}
              <RationLeft game={game} level={level} pick={p} />
              <Swatch pick={p} />
              <span class="mat-name">{p === 'float' ? 'Flotteur' : MATERIAL_NAMES[p]}</span>
              <span class="mat-price">{p === 'float' ? euros(FLOAT_COST) : MATERIALS[p].cost + ' €/m'}</span>
            </button>
          );
        })}
      </div>
      <div class="tools" role="toolbar" aria-label="Outils">
        <button class={'tool' + (tool === 'move' ? ' on' : '')} onClick={() => game.setTool(tool === 'move' ? 'build' : 'move')} aria-label="Déplacer un joint">
          <IconMove />
          <span>Déplacer</span>
        </button>
        <button class={'tool' + (tool === 'erase' ? ' on' : '')} onClick={() => game.setTool(tool === 'erase' ? 'build' : 'erase')} aria-label="Gomme">
          <IconEraser />
          <span>Gomme</span>
        </button>
        {level.axis !== undefined && (
          <button class={'tool' + (game.symmetry.value ? ' on' : '')} onClick={() => (game.symmetry.value = !game.symmetry.value)} aria-label="Miroir : construire en symétrie">
            <IconMirror />
            <span>Miroir</span>
          </button>
        )}
        <SeriesTool game={game} level={level} />
        <button class="tool" disabled={!game.canUndo.value} onClick={() => game.undo()} aria-label="Annuler">
          <IconUndo />
          <span>Annuler</span>
        </button>
        <button class="tool" disabled={!game.canRedo.value} onClick={() => game.redo()} aria-label="Rétablir">
          <IconRedo />
          <span>Rétablir</span>
        </button>
        <button class="tool" disabled={game.isEmpty.value} onClick={onClear} aria-label="Tout effacer">
          <IconTrash />
          <span>Effacer</span>
        </button>
      </div>
      <button class="btn-test" onClick={() => game.startTest()} aria-label="Tester le pont">
        <IconPlay size={22} />
        <span>Tester</span>
      </button>
    </footer>
  );
}

function SimBar({ game, barRef }: { game: Game; barRef: { current: HTMLElement | null } }) {
  const paused = game.paused.value;
  const speed = game.speed.value;
  const view = game.view.value;
  // The two views of the bridge's colours exclude each other; touching the one that is on turns the colours off.
  const show = (wanted: LoadView) => {
    game.view.value = view === wanted ? 'off' : wanted;
    updateSettings({ loadView: game.view.value });
  };
  // Where there is stone, the view of the efforts also draws the line its thrust follows.
  const masonry = game.level.materials.some((m) => MATERIALS[m].pressOnly);
  return (
    <footer class="hud-bottom sim" ref={barRef}>
      <button class="btn-edit" onClick={() => game.stopTest()} aria-label="Modifier le pont">
        <IconPencil size={20} />
        <span>Modifier</span>
      </button>
      <div class="segmented speed" role="group" aria-label="Vitesse">
        <button class={paused ? 'on' : ''} onClick={() => (game.paused.value = !paused)} aria-label={paused ? 'Reprendre' : 'Pause'}>
          {paused ? <IconPlay size={18} /> : <IconPause size={18} />}
        </button>
        {[0.25, 1, 2].map((s) => (
          <button
            key={s}
            class={!paused && speed === s ? 'on' : ''}
            aria-label={s === 0.25 ? 'Ralenti' : s === 1 ? 'Vitesse normale' : 'Accéléré'}
            onClick={() => {
              game.speed.value = s;
              game.paused.value = false;
            }}
          >
            {s === 0.25 ? '¼×' : s + '×'}
          </button>
        ))}
      </div>
      <div class="segmented views" role="group" aria-label="Affichage">
        <button class={view === 'load' ? 'on' : ''} aria-pressed={view === 'load'} onClick={() => show('load')} aria-label="Afficher la charge de chaque pièce">
          <IconGauge size={18} />
          <span>Charge</span>
        </button>
        <button class={view === 'kind' ? 'on' : ''} aria-pressed={view === 'kind'} onClick={() => show('kind')} aria-label="Afficher les efforts : traction, compression, flexion">
          <IconPushPull size={18} />
          <span>Efforts</span>
        </button>
        <button class={game.forces.value ? 'on' : ''} aria-pressed={game.forces.value} onClick={() => (game.forces.value = !game.forces.value)} aria-label="Afficher les forces : poids et réactions">
          <IconArrows size={18} />
          <span>Forces</span>
        </button>
      </div>
      {view === 'load' && <LoadLegend game={game} />}
      {view === 'kind' && (
        <div class={'legend kinds' + (masonry ? ' four' : '')} aria-hidden="true">
          <span>
            <i class="t" />
            Traction
          </span>
          <span>
            <i class="c" />
            Compression
          </span>
          <span>
            <i class="f" />
            Flexion
          </span>
          {masonry && (
            <span>
              <i class="p" />
              Poussée
            </span>
          )}
        </div>
      )}
    </footer>
  );
}

/**
 * The scale of the load colours, from nothing to the breaking point. A pointer follows the most
 * loaded piece of the bridge, and a mark stays where it went highest.
 */
function LoadLegend({ game }: { game: Game }) {
  const { now, peak } = game.load.value;
  return (
    <div class="legend load" role="img" aria-label={`Charge de la pièce la plus sollicitée : ${percent(now)} de sa résistance`}>
      <b class="legend-title">Charge</b>
      <div class="load-scale" style={{ background: LOAD_GRADIENT }}>
        <div class="mark peak" style={{ left: peak * 100 + '%' }} />
        <div class="mark now" style={{ left: now * 100 + '%' }} />
      </div>
      <b class="load-figure">{percent(now)}</b>
    </div>
  );
}

function ProbeChip({ game }: { game: Game }) {
  const probe = game.probe.value;
  if (!probe) return null;
  const live = probe.force !== undefined;
  const util = Math.max(probe.util ?? 0, probe.bending ?? 0, probe.joint ?? 0);
  const bending = (probe.bending ?? 0) > (probe.util ?? 0);
  // A stone is seldom near crushing: what its gauge shows is how near its joints are to opening.
  const joint = (probe.joint ?? 0) > (probe.util ?? 0);
  const kind = bending ? 'Flexion' : joint ? 'Joint' : (probe.force ?? 0) >= 0 ? 'Traction' : 'Compression';
  return (
    <div class="probe">
      <div class="probe-head">
        <Swatch pick={probe.mat} />
        <b>{MATERIAL_NAMES[probe.mat]}</b>
        <span>{metres(probe.length)}</span>
        <span>{probe.old ? (game.level.presetWords?.label ?? 'vieux pont') : euros(probe.cost)}</span>
        {!live && probe.index !== undefined && (
          <button class="btn-mini danger" onClick={() => game.deleteSelected()} aria-label="Supprimer cette barre">
            <IconTrash size={18} />
          </button>
        )}
      </div>
      {live ? (
        <div class="probe-live">
          <span class={'tag ' + (bending || joint ? 'f' : (probe.force ?? 0) >= 0 ? 't' : 'c')}>{kind}</span>
          {!bending && <b>{kilonewtons(probe.force ?? 0)}</b>}
          <div class="meter">
            <i style={{ width: Math.min(100, util * 100) + '%', background: loadColor(util) }} />
          </div>
          <b>{percent(util)}</b>
        </div>
      ) : (
        <div class="probe-caps">
          <span>
            <i class="dot t" /> Traction max {probe.tensionMax > 0 ? kilonewtons(probe.tensionMax) : 'aucune'}
          </span>
          <span>
            <i class="dot c" /> Compression max {probe.compressionMax > 0 ? kilonewtons(probe.compressionMax) : 'aucune'}
          </span>
        </div>
      )}
      {live ? <PistonLive probe={probe} /> : <StrokeRow game={game} probe={probe} />}
    </div>
  );
}

function Toast({ game }: { game: Game }) {
  const toast = game.toast.value;
  const [shown, setShown] = useState<{ text: string; id: number } | null>(null);
  useEffect(() => {
    setShown(toast);
    if (!toast) return;
    const timer = setTimeout(() => setShown(null), 2800);
    return () => clearTimeout(timer);
  }, [toast?.id]);
  if (!shown) return null;
  return (
    <div class="toast" key={shown.id} role="status">
      {shown.text}
    </div>
  );
}

export function VehicleBadge({ type, oncoming = false, cars = 1 }: { type: VehicleId; oncoming?: boolean; cars?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const spec = VEHICLE_SPECS[type];
  useEffect(() => {
    const canvas = ref.current!;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = 96 * dpr;
    canvas.height = 44 * dpr;
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, 96, 44);
    const scale = Math.min(84 / spec.length, 34 / (spec.bodyTop - spec.axleY + spec.wheelRadius + (type === 'scooter' ? 0.4 : 0)));
    const cy = 40 - (spec.wheelRadius - spec.axleY) * scale;
    drawVehicleIcon(ctx, type, 48, cy, scale, spec.axles, spec.axleY, spec.wheelRadius, oncoming);
    return () => releaseCanvas(canvas);
  }, [type, oncoming]);
  return (
    <div class="vehicle-badge">
      <canvas ref={ref} />
      <b>{VEHICLE_NAMES[type]}</b>
      <span>{cars > 1 ? `${cars} voitures · ${tonnes(cars * vehicleMass(spec))}` : tonnes(vehicleMass(spec))}</span>
    </div>
  );
}

function BriefPanel({ level, number, onClose }: { level: LevelDef; number: number; onClose: () => void }) {
  const world = WORLDS.find((w) => w.id === level.world);
  // One badge per kind of vehicle and per direction of travel: those that come the other way are shown facing left.
  const kinds = level.vehicles.filter((v, i, all) => all.findIndex((o) => o.type === v.type && (o.dir ?? 1) === (v.dir ?? 1)) === i);
  const extras: string[] = [];
  if (level.vehicles.some((v) => v.dir === -1)) extras.push('Double sens');
  if (level.water?.waveAmp && level.water.waveAmp >= 0.1) extras.push('Houle');
  if (level.quake) extras.push('Secousse sismique');
  if (level.attacks?.length) extras.push('Catapulte : ' + boulders(level.attacks.map((a) => a.mass)));
  if (level.boats?.length) extras.push(level.boats.length > 1 ? `${level.boats.length} bateaux à laisser passer` : 'Un bateau à laisser passer');
  if (level.gravity && level.gravity < 5) extras.push('Pesanteur lunaire');
  return (
    <Sheet class="brief" onClose={onClose}>
      {(close) => (
        <>
          <div class="eyebrow">
            {world?.name} · Niveau {number}
          </div>
          <h2>{level.name}</h2>
          <span class="chip">{level.concept}</span>
          <p class="brief-text">{level.brief}</p>
          <div class="brief-grid">
            <div class="brief-vehicles">
              {kinds.map((v) => (
                <VehicleBadge key={v.type + (v.dir ?? 1)} type={v.type} oncoming={v.dir === -1} cars={v.cars} />
              ))}
              {[...new Set((level.boats ?? []).map((b) => b.type))].map((type) => (
                <BoatBadge key={type} type={type} />
              ))}
            </div>
            <dl class="brief-facts">
              <div>
                <dt>Budget</dt>
                <dd>{euros(level.budget)}</dd>
              </div>
              <div>
                <dt>Budget d’expert</dt>
                <dd>{euros(level.expertBudget)}</dd>
              </div>
              <div>
                <dt>Météo</dt>
                <dd class="with-icon">
                  <WeatherIcon kind={level.weather} size={18} /> {weatherSummary(level)}
                </dd>
              </div>
              {extras.map((c) => (
                <div key={c}>
                  <dt>À prévoir</dt>
                  <dd>{c}</dd>
                </div>
              ))}
              <ConstraintRows level={level} />
            </dl>
          </div>
          <button class="btn primary wide" onClick={close}>
            Construire
          </button>
        </>
      )}
    </Sheet>
  );
}

function ConditionsPanel({ level, onClose }: { level: LevelDef; onClose: () => void }) {
  const effects = weatherEffects(level);
  // A clear sky after sunset is not "fine weather" under a sun.
  const evening = level.weather === 'clear' && THEMES[level.theme].stars && level.theme !== 'moon';
  if (level.water?.waveAmp && level.water.waveAmp >= 0.1) {
    effects.push({
      title: `Houle : vagues de ${Math.round(level.water.waveAmp * 200)} cm`,
      text: 'L’eau monte et descend sous les flotteurs, qui soulèvent et lâchent le tablier tour à tour.',
    });
  }
  if (level.attacks?.length) {
    // Fair weather has nothing to report, but the site does.
    if (effects.length === 1 && effects[0].title === 'Rien à signaler') effects.length = 0;
    effects.push({
      title: 'Catapulte : ' + boulders(level.attacks.map((a) => a.mass)),
      text: 'Chaque boulet suit son tracé en pointillés jusqu’à la première chose qu’il rencontre sur ton pont. L’instant indiqué est celui où il tombe, et la silhouette en pointillés montre où sera le convoi à ce moment-là. Un boulet qui touche le convoi l’arrête net.',
    });
  }
  if (level.quake) {
    effects.push({
      title: 'Secousse sismique',
      text: 'Pendant la traversée, le sol tremble de gauche à droite et de haut en bas. Par moments, tout pèse moitié plus lourd : garde de la marge.',
    });
  }
  return (
    <Sheet class="small conditions" onClose={onClose}>
      {(close) => (
        <>
          <button class="sheet-close" onClick={close} aria-label="Fermer">
            <IconClose />
          </button>
          <div class="eyebrow">Conditions du chantier</div>
          <h2>
            <span class={'weather-disc weather-' + level.weather}>{evening ? <IconMoon size={26} /> : <WeatherIcon kind={level.weather} size={26} />}</span>
            {evening ? 'Ciel dégagé, à la nuit tombante' : WEATHER_NAMES[level.weather]}
          </h2>
          <ul class="effects">
            {effects.map((e) => (
              <li key={e.title}>
                <b>{e.title}</b>
                <span>{e.text}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Sheet>
  );
}

function HintsPanel({ level, game, onClose, onLesson }: { level: LevelDef; game: Game; onClose: () => void; onLesson: (id: string) => void }) {
  const [revealed, setRevealed] = useState(levelProgress(levelKey(level)).hints);
  const lesson = level.lesson ? lessonById(level.lesson) : undefined;
  const reveal = (n: number) => {
    sfx.tap();
    revealHint(levelKey(level), n);
    setRevealed(n);
  };
  return (
    <Sheet class="hints" onClose={onClose}>
      {(close) => (
        <>
          <button class="sheet-close" onClick={close} aria-label="Fermer">
            <IconClose />
          </button>
          <h2>
            <IconBulb /> Indices
          </h2>
          <p class="muted">Chaque indice en dit un peu plus. Essaie d’abord tout seul : on retient mieux ce qu’on a trouvé soi-même.</p>
          <ol class="hint-list">
            {level.hints.map((hint, i) => (
              <li key={i} class={i < revealed ? 'open' : ''}>
                {i < revealed ? (
                  <span>{hint}</span>
                ) : (
                  <button class="btn ghost" disabled={i > revealed} onClick={() => reveal(i + 1)}>
                    {i === level.hints.length - 1 ? 'Révéler la solution' : `Révéler l’indice ${i + 1}`}
                  </button>
                )}
              </li>
            ))}
          </ol>
          {revealed >= level.hints.length && (
            <label class="switch-row">
              <span>
                <b>Afficher le plan en pointillés</b>
                <small>Un pont qui tient, tracé sur le chantier. Il en existe de moins chers : la troisième étoile reste à gagner.</small>
              </span>
              <input type="checkbox" checked={game.ghost.value} onChange={(e) => (game.ghost.value = (e.target as HTMLInputElement).checked)} />
            </label>
          )}
          {lesson && (
            <button class="btn ghost wide" onClick={() => onLesson(lesson.id)}>
              <IconBook size={20} /> Leçon : {lesson.title}
            </button>
          )}
        </>
      )}
    </Sheet>
  );
}

function MaterialPanel({ pick, onClose }: { pick: Pick; onClose: () => void }) {
  if (pick === 'piston') return <PistonSheet onClose={onClose} />;
  if (pick === 'float') {
    return (
      <Sheet class="small" onClose={onClose}>
        {(close) => (
          <>
            <h2>
              <IconFloat /> Flotteur
            </h2>
            <p>Un gros bidon étanche de 1,8 m de diamètre. Touche un joint du pont pour l’y accrocher. Dans l’eau, il pousse vers le haut : jusqu’à 75 kN quand il est entièrement immergé.</p>
            <dl class="facts">
              <div>
                <dt>Prix</dt>
                <dd>{euros(FLOAT_COST)}</dd>
              </div>
              <div>
                <dt>Poussée maximale</dt>
                <dd>75 kN</dd>
              </div>
            </dl>
            <button class="btn primary wide" onClick={close}>
              Compris
            </button>
          </>
        )}
      </Sheet>
    );
  }
  const mat = MATERIALS[pick as MaterialId];
  const lengths = pick === 'road' ? [2] : mat.tensionOnly || mat.pressOnly ? [] : pick === 'wood' ? [2, 3, 4] : pick === 'girder' ? [4] : [3, 4, 5];
  if (mat.viscous) lengths.length = 0;
  return (
    <Sheet class="small" onClose={onClose}>
      {(close) => (
        <>
          <h2>
            <Swatch pick={pick} /> {MATERIAL_NAMES[mat.id]}
          </h2>
          <p>{MATERIAL_BLURB[mat.id]}</p>
          <dl class="facts">
            <div>
              <dt>Prix</dt>
              <dd>{mat.cost} € par mètre</dd>
            </div>
            <div>
              <dt>Masse</dt>
              <dd>{mat.density} kg par mètre</dd>
            </div>
            <div>
              <dt>{mat.pressOnly ? 'Longueur d’un bloc' : reachesAnywhere(mat) ? 'Longueur' : 'Longueur maximale'}</dt>
              <dd>{mat.pressOnly ? 'jusqu’à ' + length(mat.maxLength) : mat.vaults ? 'aussi loin qu’on la tire' : mat.tensionOnly ? 'aussi loin qu’on le tire' : length(mat.maxLength)}</dd>
            </div>
            {mat.pressOnly && (
              <div>
                <dt>Épaisseur du joint</dt>
                <dd>{length(mat.depth ?? 0)}</dd>
              </div>
            )}
            <div>
              <dt>{mat.viscous ? 'Effort maximal, tiré ou poussé' : 'Résistance en traction'}</dt>
              <dd>{mat.tensionMax > 0 ? kilonewtons(mat.tensionMax) : 'aucune'}</dd>
            </div>
            {mat.pressOnly && (
              <div>
                <dt>Écrasement</dt>
                <dd>{kilonewtons(mat.crushMax)}</dd>
              </div>
            )}
            {mat.viscous && (
              <div>
                <dt>Freinage, à 1 m/s</dt>
                <dd>{kilonewtons(mat.viscous)}</dd>
              </div>
            )}
            {lengths.map((l) => (
              <div key={l}>
                <dt>Compression, barre de {l} m</dt>
                <dd>{kilonewtons(compressionCapacity(mat, l))}</dd>
              </div>
            ))}
            {mat.tensionOnly && (
              <div>
                <dt>Résistance en compression</dt>
                <dd>aucune</dd>
              </div>
            )}
            {mat.bendMax > 0 && (
              <div>
                <dt>Résistance en flexion</dt>
                <dd>{(mat.bendMax / 1000).toFixed(0)} kN·m</dd>
              </div>
            )}
          </dl>
          <button class="btn primary wide" onClick={close}>
            Compris
          </button>
        </>
      )}
    </Sheet>
  );
}

/**
 * A result sheet whose content fits is not a scrolling box. A scroller laid over a canvas that
 * moves cost the iOS simulators a quarter to a half of their frames (33 to 46 a second on the
 * iPad with `overflow: visible`); a sheet that does not fit scrolls as before.
 */
const sheetWatch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver((entries) => entries.forEach((e) => fitOrScroll(e.target)));
let watchedSheet: Element | null = null;

function fitOrScroll(el: Element): void {
  el.classList.toggle('fits', el.scrollHeight <= el.clientHeight + 1);
}

function resultSheet(el: HTMLDivElement | null): void {
  if (watchedSheet) sheetWatch?.unobserve(watchedSheet);
  watchedSheet = el;
  if (!el) return;
  fitOrScroll(el);
  sheetWatch?.observe(el);
}

function ResultPanel({
  level,
  outcome,
  gained,
  onEdit,
  onReplay,
  onDismiss,
  onHints,
  onNext,
  onExit,
  onConfigure,
  onLesson,
}: {
  level: LevelDef;
  outcome: Outcome;
  gained: Gained;
  onEdit: () => void;
  onReplay: (slow: boolean) => void;
  onDismiss: () => void;
  onHints: () => void;
  onNext: (() => void) | null;
  onExit: () => void;
  onConfigure?: () => void;
  onLesson: (id: string) => void;
}) {
  const sandbox = !!level.sandbox;
  const lesson = level.lesson ? lessonById(level.lesson) : undefined;
  const lessonIsNew = lesson && !settings.value.seenLessons.includes(lesson.id);
  // The panel slides away before the action it triggers takes place.
  const [leaving, setLeaving] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const after = (action?: () => void) => () => {
    if (leaving || !action) return;
    setLeaving(true);
    timer.current = window.setTimeout(action, 160);
  };
  const wrap = 'result-wrap' + (leaving ? ' closing' : '');
  const stars = [outcome.stars.crossed, outcome.stars.intact, outcome.stars.thrifty];
  const count = stars.filter(Boolean).length;
  useEffect(() => {
    if (sandbox || !outcome.stars.crossed) return;
    const timers = stars.map((on, i) => (on ? setTimeout(() => sfx.star(i), 350 + i * 260) : 0));
    return () => timers.forEach((t) => t && clearTimeout(t));
  }, [outcome]);

  const stats = (
    <div class="stats">
      <div>
        <span>Charge maximale</span>
        <b class={outcome.peak > 0.9 ? 'hot' : ''}>{percent(Math.min(outcome.peak, 1))}</b>
      </div>
      <div>
        <span>Marge de sécurité</span>
        <b>{percent(Math.max(0, 1 - outcome.peak))}</b>
      </div>
      <div>
        <span>Coût</span>
        <b>{euros(outcome.cost)}</b>
      </div>
    </div>
  );

  if (outcome.success && sandbox) {
    return (
      <div class={wrap}>
        <div class="sheet result good plain" ref={resultSheet}>
          <button class="sheet-close" onClick={after(onDismiss)} aria-label="Regarder le pont">
            <IconClose />
          </button>
          <h2>{outcome.broken === 0 ? 'Traversée réussie !' : 'Ça passe… de justesse'}</h2>
          <ul class="checks">
            <li class="ok">
              <IconCheck size={18} />
              <span>Tous les véhicules sont arrivés</span>
            </li>
            <li class={outcome.broken === 0 ? 'ok' : 'ko'}>
              {outcome.broken === 0 ? <IconCheck size={18} /> : <IconClose size={18} />}
              <span>{outcome.broken === 0 ? (outcome.gaped ? 'Un joint de pierre s’est ouvert' : 'Rien n’a cassé') : outcome.broken === 1 ? 'Une pièce a cassé' : `${outcome.broken} pièces ont cassé`}</span>
            </li>
          </ul>
          {stats}
          <div class="row actions">
            <button class="btn ghost" onClick={after(onEdit)}>
              <IconPencil size={18} /> Modifier
            </button>
            <button class="btn ghost" onClick={after(() => onReplay(false))}>
              <IconReplay size={18} /> Revoir
            </button>
            <button class="btn primary grow" onClick={after(onConfigure)}>
              <IconSliders size={18} /> Conditions
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (outcome.success) {
    const title = outcome.overBudget ? 'Ça tient… mais c’est trop cher' : count === 3 ? 'Ouvrage parfait !' : 'Traversée réussie !';
    return (
      <div class={wrap}>
        <div class={'sheet result' + (outcome.overBudget ? ' warn' : ' good')} ref={resultSheet}>
          <button class="sheet-close" onClick={after(onDismiss)} aria-label="Regarder le pont">
            <IconClose />
          </button>
          <h2>{title}</h2>
          <div class="stars">
            {stars.map((on, i) => (
              <span key={i} class={'star' + (on ? ' on' : '')} style={{ animationDelay: 0.3 + i * 0.26 + 's' }}>
                <IconStar size={46} filled={on} />
              </span>
            ))}
          </div>
          <ul class="checks">
            <li class={outcome.stars.crossed ? 'ok' : 'ko'}>
              {outcome.stars.crossed ? <IconCheck size={18} /> : <IconClose size={18} />}
              <span>{outcome.overBudget ? `Budget dépassé de ${euros(outcome.cost - level.budget)}` : 'Tous les véhicules sont arrivés'}</span>
              {gained?.crossed && <em>Nouveau</em>}
            </li>
            <li class={outcome.stars.intact ? 'ok' : 'ko'}>
              {outcome.stars.intact ? <IconCheck size={18} /> : <IconClose size={18} />}
              <span>{outcome.broken === 0 ? (outcome.gaped ? 'Un joint de pierre s’est ouvert' : 'Rien n’a cassé') : outcome.broken === 1 ? 'Une pièce a cassé' : `${outcome.broken} pièces ont cassé`}</span>
              {gained?.intact && <em>Nouveau</em>}
            </li>
            <li class={outcome.stars.thrifty ? 'ok' : 'ko'}>
              {outcome.stars.thrifty ? <IconCheck size={18} /> : <IconClose size={18} />}
              <span>
                Budget d’expert : {euros(level.expertBudget)} <small>(ton pont : {euros(outcome.cost)})</small>
              </span>
              {gained?.thrifty && <em>Nouveau</em>}
            </li>
          </ul>
          {stats}
          {outcome.swing && outcome.broken > 0 && <p class="tip">{swingSentence(outcome.swing.amplitude)}</p>}
          {lesson && (
            <button
              class={'btn ghost wide lesson-link' + (lessonIsNew ? ' new' : '')}
              onClick={() => {
                markLessonSeen(lesson.id);
                onLesson(lesson.id);
              }}
            >
              <IconBook size={20} />
              <span>
                {lessonIsNew ? 'Nouvelle page du carnet : ' : 'Carnet : '}
                {lesson.title}
              </span>
            </button>
          )}
          <div class="row actions">
            <button class="btn ghost" onClick={after(onEdit)}>
              <IconPencil size={18} /> Améliorer
            </button>
            <button class="btn ghost" onClick={after(() => onReplay(false))}>
              <IconReplay size={18} /> Revoir
            </button>
            {outcome.stars.crossed && (
              <button class="btn primary grow" onClick={after(onNext ?? onExit)}>
                {onNext ? 'Niveau suivant' : 'Tous les niveaux'} <IconNext size={18} />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const reason = outcome.reason ?? 'fall';
  // On a bridge that moves, a manoeuvre gone wrong has its own words.
  const port = outcome.port ? portFailure(outcome.port, level, reason) : null;
  return (
    <div class={wrap}>
      <div class="sheet result bad" ref={resultSheet}>
        <button class="sheet-close" onClick={after(onDismiss)} aria-label="Regarder le pont">
          <IconClose />
        </button>
        <h2>{port ? port.title : outcome.firstBreak || outcome.opened ? FAIL_TITLES[reason] : reason === 'fall' ? 'Dans le vide !' : FAIL_TITLES[reason]}</h2>
        <p>{port ? port.text : FAIL_TEXT[reason]}</p>
        {port ? (
          <div class="diagnosis">
            <b>Pourquoi ?</b>
            <p>{port.why}</p>
            <p class="tip">{port.tip}</p>
            {port.blink && <p class="muted">La pièce qui a lâché la première clignote en rouge sur ton plan.</p>}
          </div>
        ) : reason === 'struck' ? (
          <div class="diagnosis">
            <b>Pourquoi ?</b>
            <p>{STRUCK_WHY}</p>
            <p class="tip">{level.failTips?.struck ?? STRUCK_TIP}</p>
          </div>
        ) : outcome.opened ? (
          <div class="diagnosis">
            <b>Pourquoi ?</b>
            <p>{openedSentence(outcome.opened.place)}</p>
            <p class="tip">{level.failTips?.opened ?? openedTip(outcome.opened.place, outcome.opened.mat, level)}</p>
            <p class="muted">Le joint qui s’est ouvert le premier clignote en rouge sur ton plan.</p>
          </div>
        ) : outcome.firstBreak?.blow ? (
          <div class="diagnosis">
            <b>Pourquoi ?</b>
            <p>{blowSentence(outcome.firstBreak.mode, outcome.firstBreak.mat, outcome.firstBreak.length, outcome.firstBreak.force, outcome.firstBreak.capacity)}</p>
            <p class="tip">{level.failTips?.blow ?? BLOW_TIP}</p>
            <p class="muted">La pièce qui a lâché la première clignote en rouge sur ton plan.</p>
          </div>
        ) : outcome.firstBreak && outcome.swing ? (
          <div class="diagnosis">
            <b>Pourquoi ?</b>
            <p>{swingSentence(outcome.swing.amplitude)}</p>
            <p class="tip">{level.failTips?.swing ?? SWING_TIP}</p>
            <p class="muted">La pièce qui a lâché la première clignote en rouge sur ton plan.</p>
          </div>
        ) : outcome.firstBreak ? (
          <div class="diagnosis">
            <b>Pourquoi ?</b>
            <p>{breakSentence(outcome.firstBreak.mode, outcome.firstBreak.mat, outcome.firstBreak.length, outcome.firstBreak.force, outcome.firstBreak.capacity)}</p>
            <p class="tip">{level.failTips?.[outcome.firstBreak.mode] ?? breakTip(outcome.firstBreak.mode, outcome.firstBreak.mat, level, outcome.firstBreak.old)}</p>
            <p class="muted">La pièce qui a lâché la première clignote en rouge sur ton plan.</p>
          </div>
        ) : reason === 'spent' ? (
          <div class="diagnosis">
            <b>Pourquoi ?</b>
            <p>{spentWhy(outcome.lacking)}</p>
            <p class="tip">{level.failTips?.spent ?? SPENT_TIP}</p>
          </div>
        ) : (
          <div class="diagnosis">
            <b>Pourquoi ?</b>
            <p>Rien n’a cassé : c’est la route elle-même qui n’est pas praticable. Vérifie qu’elle relie bien les deux rives, sans trou ni pente trop raide.</p>
          </div>
        )}
        <div class="row actions">
          <button class="btn ghost" onClick={after(() => onReplay(true))}>
            <IconReplay size={18} /> Ralenti
          </button>
          {!sandbox && (
            <button class="btn ghost" onClick={after(onHints)}>
              <IconBulb size={18} /> Indice
            </button>
          )}
          <button class="btn primary grow" onClick={after(onEdit)}>
            <IconPencil size={18} /> Modifier le pont
          </button>
        </div>
      </div>
    </div>
  );
}
