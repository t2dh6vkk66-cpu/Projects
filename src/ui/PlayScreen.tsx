import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { sfx } from '../audio/sfx';
import { lessonById } from '../data/lessons';
import type { LevelDef } from '../data/level-types';
import { LEVELS, WORLDS } from '../data/levels';
import { drawVehicleIcon } from '../game/draw-vehicles';
import { Game, VEHICLE_NAMES, type Outcome, type Pick } from '../game/game';
import { FLOAT_COST, MATERIALS, compressionCapacity, type MaterialId } from '../sim/materials';
import type { VehicleId } from '../sim/types';
import { VEHICLE_SPECS, vehicleMass } from '../sim/vehicles';
import { levelProgress, loadDesign, markLessonSeen, recordResult, revealHint, saveDesign, settings, countAttempt } from '../state/progress';
import { BREAK_TIP, FAIL_TEXT, FAIL_TITLES, MATERIAL_BLURB, MATERIAL_NAMES, breakSentence, euros, kilonewtons, metres, percent, tonnes } from './format';
import {
  IconArrows,
  IconBack,
  IconBook,
  IconBulb,
  IconCheck,
  IconClose,
  IconEraser,
  IconFloat,
  IconGauge,
  IconMirror,
  IconMove,
  IconNext,
  IconPause,
  IconPencil,
  IconPlay,
  IconRedo,
  IconReplay,
  IconStar,
  IconTarget,
  IconTrash,
  IconUndo,
} from './icons';
import { LessonCard } from './LessonCard';

interface Props {
  level: LevelDef;
  onExit: () => void;
  onNext: (() => void) | null;
}

let rotateTipShown = false;

type Panel = { kind: 'brief' } | { kind: 'hints' } | { kind: 'material'; mat: Pick } | { kind: 'lesson'; id: string } | { kind: 'confirm-clear' } | null;

function cssInset(name: string): number {
  return parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)) || 0;
}

export function PlayScreen({ level, onExit, onNext }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const topRef = useRef<HTMLElement>(null);
  const bottomRef = useRef<HTMLElement>(null);
  const [game, setGame] = useState<Game | null>(null);
  const firstVisit = levelProgress(level.id).attempts === 0 && !loadDesign(level.id);
  const [panel, setPanel] = useState<Panel>(firstVisit ? { kind: 'brief' } : null);
  const [gained, setGained] = useState<{ crossed: boolean; intact: boolean; thrifty: boolean } | null>(null);

  useEffect(() => {
    const g = new Game(canvasRef.current!, level, loadDesign(level.id));
    g.slowMotion = settings.value.slowMotion;
    g.guide = LEVELS.indexOf(level) === 0 && !levelProgress(level.id).stars.crossed;
    if (window.innerHeight > window.innerWidth && window.innerWidth < 520 && !rotateTipShown) {
      rotateTipShown = true;
      setTimeout(() => g.say('Astuce : tourne ton téléphone pour voir plus large.'), 900);
    }
    g.onChange = (design) => saveDesign(level.id, design);
    g.onOutcome = (outcome) => {
      if (outcome.stars.crossed) setGained(recordResult(level.id, outcome.stars, outcome.cost));
      else {
        countAttempt(level.id);
        setGained(null);
      }
    };
    setGame(g);
    (window as unknown as { __game?: Game }).__game = g;
    return () => g.destroy();
  }, [level.id]);

  // Tell the camera how much of the screen the HUD covers.
  useLayoutEffect(() => {
    if (!game) return;
    const measure = () => {
      const top = topRef.current?.getBoundingClientRect().bottom ?? 60;
      const bottom = bottomRef.current ? window.innerHeight - bottomRef.current.getBoundingClientRect().top : 90;
      game.setInsets({ top: top + 6, bottom: bottom + 6, left: cssInset('--sal') + 8, right: cssInset('--sar') + 8 });
    };
    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('orientationchange', measure);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('orientationchange', measure);
    };
  }, [game]);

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

  const number = LEVELS.indexOf(level) + 1;
  const mode = game?.mode.value ?? 'build';
  const outcome = game?.outcome.value ?? null;

  return (
    <div class={'play theme-' + level.theme}>
      <canvas ref={canvasRef} class="play-canvas" />

      <header class="hud-top" ref={topRef}>
        <button class="btn-round" onClick={onExit} aria-label="Retour aux niveaux">
          <IconBack />
        </button>
        <button class="hud-title" onClick={() => setPanel({ kind: 'brief' })}>
          <span class="hud-level">
            {number}. {level.name}
          </span>
          <span class="hud-concept">{level.concept}</span>
        </button>
        {game && <Budget game={game} level={level} />}
        <button class="btn-round" onClick={() => game?.recenter()} aria-label="Recentrer la vue">
          <IconTarget />
        </button>
        <button class="btn-round hint" onClick={() => setPanel({ kind: 'hints' })} aria-label="Indices">
          <IconBulb />
        </button>
      </header>

      {game && mode === 'build' && <BuildBar game={game} level={level} barRef={bottomRef} onMaterialInfo={(mat) => setPanel({ kind: 'material', mat })} onClear={() => setPanel({ kind: 'confirm-clear' })} />}
      {game && mode === 'sim' && <SimBar game={game} barRef={bottomRef} />}
      {game && <ProbeChip game={game} />}
      {game && <Toast game={game} />}

      {panel?.kind === 'brief' && <BriefPanel level={level} number={number} onClose={() => setPanel(null)} />}
      {panel?.kind === 'hints' && game && <HintsPanel level={level} game={game} onClose={() => setPanel(null)} onLesson={(id) => setPanel({ kind: 'lesson', id })} />}
      {panel?.kind === 'material' && <MaterialPanel pick={panel.mat} onClose={() => setPanel(null)} />}
      {panel?.kind === 'lesson' && (
        <div class="scrim" onClick={() => setPanel(null)}>
          <LessonCard id={panel.id} onClose={() => setPanel(null)} />
        </div>
      )}
      {panel?.kind === 'confirm-clear' && game && (
        <div class="scrim" onClick={() => setPanel(null)}>
          <div class="sheet small" onClick={(e) => e.stopPropagation()}>
            <h2>Tout effacer ?</h2>
            <p>Ton pont sera supprimé. Tu pourras encore annuler avec la flèche retour.</p>
            <div class="row end">
              <button class="btn ghost" onClick={() => setPanel(null)}>
                Garder
              </button>
              <button
                class="btn danger"
                onClick={() => {
                  game.clearAll();
                  setPanel(null);
                }}
              >
                Effacer
              </button>
            </div>
          </div>
        </div>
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
          onLesson={(id) => setPanel({ kind: 'lesson', id })}
        />
      )}
    </div>
  );
}

function Budget({ game, level }: { game: Game; level: LevelDef }) {
  const cost = game.cost.value;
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
              class={'mat' + (active ? ' on' : '')}
              onClick={() => {
                sfx.tap();
                if (active) onMaterialInfo(p);
                else game.setPick(p);
              }}
            >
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
          <button class={'tool' + (game.symmetry.value ? ' on' : '')} onClick={() => (game.symmetry.value = !game.symmetry.value)} aria-label="Construire en symétrie">
            <IconMirror />
            <span>Miroir</span>
          </button>
        )}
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
      <button class="btn-test" onClick={() => game.startTest()}>
        <IconPlay size={22} />
        <span>Tester</span>
      </button>
    </footer>
  );
}

function SimBar({ game, barRef }: { game: Game; barRef: { current: HTMLElement | null } }) {
  const paused = game.paused.value;
  const speed = game.speed.value;
  const stress = game.stress.value;
  return (
    <footer class="hud-bottom sim" ref={barRef}>
      <button class="btn-edit" onClick={() => game.stopTest()}>
        <IconPencil size={20} />
        <span>Modifier</span>
      </button>
      <div class="segmented" role="group" aria-label="Vitesse">
        <button class={paused ? 'on' : ''} onClick={() => (game.paused.value = !paused)} aria-label={paused ? 'Reprendre' : 'Pause'}>
          {paused ? <IconPlay size={18} /> : <IconPause size={18} />}
        </button>
        {[0.25, 1, 2].map((s) => (
          <button
            key={s}
            class={!paused && speed === s ? 'on' : ''}
            onClick={() => {
              game.speed.value = s;
              game.paused.value = false;
            }}
          >
            {s === 0.25 ? '¼×' : s + '×'}
          </button>
        ))}
      </div>
      <div class="segmented" role="group" aria-label="Affichage">
        <button class={stress ? 'on' : ''} onClick={() => (game.stress.value = !stress)}>
          <IconGauge size={18} />
          <span>Efforts</span>
        </button>
        <button class={game.forces.value ? 'on' : ''} onClick={() => (game.forces.value = !game.forces.value)}>
          <IconArrows size={18} />
          <span>Forces</span>
        </button>
      </div>
      {stress && (
        <div class="legend" aria-hidden="true">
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
        </div>
      )}
    </footer>
  );
}

function ProbeChip({ game }: { game: Game }) {
  const probe = game.probe.value;
  if (!probe) return null;
  const live = probe.force !== undefined;
  const util = Math.max(probe.util ?? 0, probe.bending ?? 0);
  const bending = (probe.bending ?? 0) > (probe.util ?? 0);
  const kind = bending ? 'Flexion' : (probe.force ?? 0) >= 0 ? 'Traction' : 'Compression';
  return (
    <div class="probe">
      <div class="probe-head">
        <Swatch pick={probe.mat} />
        <b>{MATERIAL_NAMES[probe.mat]}</b>
        <span>{metres(probe.length)}</span>
        <span>{euros(probe.cost)}</span>
        {!live && probe.index !== undefined && (
          <button class="btn-mini danger" onClick={() => game.deleteSelected()} aria-label="Supprimer cette barre">
            <IconTrash size={16} />
          </button>
        )}
      </div>
      {live ? (
        <div class="probe-live">
          <span class={'tag ' + (bending ? 'f' : (probe.force ?? 0) >= 0 ? 't' : 'c')}>{kind}</span>
          {!bending && <b>{kilonewtons(probe.force ?? 0)}</b>}
          <div class="meter">
            <i style={{ width: Math.min(100, util * 100) + '%' }} class={util > 0.85 ? 'hot' : ''} />
          </div>
          <b>{percent(util)}</b>
        </div>
      ) : (
        <div class="probe-caps">
          <span>
            <i class="dot t" /> Traction max {kilonewtons(probe.tensionMax)}
          </span>
          <span>
            <i class="dot c" /> Compression max {probe.compressionMax > 0 ? kilonewtons(probe.compressionMax) : 'aucune'}
          </span>
        </div>
      )}
    </div>
  );
}

function Toast({ game }: { game: Game }) {
  const toast = game.toast.value;
  const [shown, setShown] = useState<{ text: string; id: number } | null>(null);
  useEffect(() => {
    if (!toast) return;
    setShown(toast);
    const timer = setTimeout(() => setShown(null), 2600);
    return () => clearTimeout(timer);
  }, [toast?.id]);
  if (!shown) return null;
  return (
    <div class="toast" key={shown.id} role="status">
      {shown.text}
    </div>
  );
}

function VehicleBadge({ type }: { type: VehicleId }) {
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
    drawVehicleIcon(ctx, type, 48, cy, scale, spec.axles, spec.axleY, spec.wheelRadius);
  }, [type]);
  return (
    <div class="vehicle-badge">
      <canvas ref={ref} style={{ width: '96px', height: '44px' }} />
      <b>{VEHICLE_NAMES[type]}</b>
      <span>{tonnes(vehicleMass(spec))}</span>
    </div>
  );
}

function BriefPanel({ level, number, onClose }: { level: LevelDef; number: number; onClose: () => void }) {
  const world = WORLDS.find((w) => w.id === level.world)!;
  const types = [...new Set(level.vehicles.map((v) => v.type))];
  const conditions: string[] = [];
  if (level.wind) conditions.push(`Vent de ${Math.round(Math.abs(level.wind.speed) * 3.6)} km/h${level.wind.gust ? ', en rafales' : ''}`);
  if (level.water?.waveAmp) conditions.push('Houle');
  if (level.quake) conditions.push('Secousse sismique');
  if (level.gravity && level.gravity < 5) conditions.push('Pesanteur lunaire');
  return (
    <div class="scrim" onClick={onClose}>
      <div class="sheet brief" onClick={(e) => e.stopPropagation()}>
        <div class="eyebrow">
          {world.name} · Niveau {number}
        </div>
        <h2>{level.name}</h2>
        <span class="chip">{level.concept}</span>
        <p class="brief-text">{level.brief}</p>
        <div class="brief-grid">
          <div class="brief-vehicles">
            {types.map((t) => (
              <VehicleBadge key={t} type={t} />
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
            {conditions.map((c) => (
              <div key={c}>
                <dt>Conditions</dt>
                <dd>{c}</dd>
              </div>
            ))}
          </dl>
        </div>
        <button class="btn primary wide" onClick={onClose}>
          Construire
        </button>
      </div>
    </div>
  );
}

function HintsPanel({ level, game, onClose, onLesson }: { level: LevelDef; game: Game; onClose: () => void; onLesson: (id: string) => void }) {
  const [revealed, setRevealed] = useState(levelProgress(level.id).hints);
  const lesson = level.lesson ? lessonById(level.lesson) : undefined;
  const reveal = (n: number) => {
    sfx.tap();
    revealHint(level.id, n);
    setRevealed(n);
  };
  return (
    <div class="scrim" onClick={onClose}>
      <div class="sheet hints" onClick={(e) => e.stopPropagation()}>
        <button class="sheet-close" onClick={onClose} aria-label="Fermer">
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
          <>
            <label class="switch-row">
              <span>
                <b>Afficher le plan en pointillés</b>
                <small>Un pont qui tient, tracé sur le chantier. Il en existe de moins chers : la troisième étoile reste à gagner.</small>
              </span>
              <input type="checkbox" checked={game.ghost.value} onChange={(e) => (game.ghost.value = (e.target as HTMLInputElement).checked)} />
            </label>
          </>
        )}
        {lesson && (
          <button class="btn ghost wide" onClick={() => onLesson(lesson.id)}>
            <IconBook size={20} /> Leçon : {lesson.title}
          </button>
        )}
      </div>
    </div>
  );
}

function MaterialPanel({ pick, onClose }: { pick: Pick; onClose: () => void }) {
  if (pick === 'float') {
    return (
      <div class="scrim" onClick={onClose}>
        <div class="sheet small" onClick={(e) => e.stopPropagation()}>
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
          <button class="btn primary wide" onClick={onClose}>
            Compris
          </button>
        </div>
      </div>
    );
  }
  const mat = MATERIALS[pick as MaterialId];
  const lengths = pick === 'road' ? [2] : pick === 'cable' ? [] : pick === 'wood' ? [2, 3, 4] : [3, 4, 5];
  return (
    <div class="scrim" onClick={onClose}>
      <div class="sheet small" onClick={(e) => e.stopPropagation()}>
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
            <dt>Longueur maximale</dt>
            <dd>{Math.floor(mat.maxLength * 10) / 10} m</dd>
          </div>
          <div>
            <dt>Résistance en traction</dt>
            <dd>{kilonewtons(mat.tensionMax)}</dd>
          </div>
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
        <button class="btn primary wide" onClick={onClose}>
          Compris
        </button>
      </div>
    </div>
  );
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
  onLesson,
}: {
  level: LevelDef;
  outcome: Outcome;
  gained: { crossed: boolean; intact: boolean; thrifty: boolean } | null;
  onEdit: () => void;
  onReplay: (slow: boolean) => void;
  onDismiss: () => void;
  onHints: () => void;
  onNext: (() => void) | null;
  onLesson: (id: string) => void;
}) {
  const lesson = level.lesson ? lessonById(level.lesson) : undefined;
  const lessonIsNew = lesson && !settings.value.seenLessons.includes(lesson.id);
  const stars = [outcome.stars.crossed, outcome.stars.intact, outcome.stars.thrifty];
  const count = stars.filter(Boolean).length;
  useEffect(() => {
    if (!outcome.stars.crossed) return;
    const timers = stars.map((on, i) => (on ? setTimeout(() => sfx.star(i), 350 + i * 260) : 0));
    return () => timers.forEach((t) => t && clearTimeout(t));
  }, [outcome]);

  if (outcome.success) {
    const title = outcome.overBudget ? 'Ça tient… mais c’est trop cher' : count === 3 ? 'Ouvrage parfait !' : 'Traversée réussie !';
    return (
      <div class="result-wrap">
        <div class={'sheet result' + (outcome.overBudget ? ' warn' : ' good')}>
          <button class="sheet-close" onClick={onDismiss} aria-label="Regarder le pont">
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
              <span>{outcome.broken === 0 ? 'Rien n’a cassé' : outcome.broken === 1 ? 'Une pièce a cassé' : `${outcome.broken} pièces ont cassé`}</span>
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
          <div class="stats">
            <div>
              <span>Effort maximal</span>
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
          {lesson && (
            <button
              class={'btn ghost wide lesson-link' + (lessonIsNew ? ' new' : '')}
              onClick={() => {
                markLessonSeen(lesson.id);
                onLesson(lesson.id);
              }}
            >
              <IconBook size={20} />
              <span>{lessonIsNew ? 'Nouvelle page du carnet : ' : 'Carnet : '}{lesson.title}</span>
            </button>
          )}
          <div class="row actions">
            <button class="btn ghost" onClick={onEdit}>
              <IconPencil size={18} /> Améliorer
            </button>
            <button class="btn ghost" onClick={() => onReplay(false)}>
              <IconReplay size={18} /> Revoir
            </button>
            {onNext && outcome.stars.crossed && (
              <button class="btn primary grow" onClick={onNext}>
                Niveau suivant <IconNext size={18} />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const reason = outcome.reason ?? 'fall';
  return (
    <div class="result-wrap">
      <div class="sheet result bad">
        <button class="sheet-close" onClick={onDismiss} aria-label="Regarder le pont">
          <IconClose />
        </button>
        <h2>{outcome.firstBreak ? FAIL_TITLES[reason] : reason === 'fall' ? 'Dans le vide !' : FAIL_TITLES[reason]}</h2>
        <p>{FAIL_TEXT[reason]}</p>
        {outcome.firstBreak ? (
          <div class="diagnosis">
            <b>Pourquoi ?</b>
            <p>{breakSentence(outcome.firstBreak.mode, outcome.firstBreak.mat, outcome.firstBreak.length, outcome.firstBreak.force, outcome.firstBreak.capacity)}</p>
            <p class="tip">{BREAK_TIP[outcome.firstBreak.mode]}</p>
            <p class="muted">La pièce qui a lâché la première clignote en rouge sur ton plan.</p>
          </div>
        ) : (
          <div class="diagnosis">
            <b>Pourquoi ?</b>
            <p>Rien n’a cassé : c’est la route elle-même qui n’est pas praticable. Vérifie qu’elle relie bien les deux rives, sans trou ni pente trop raide.</p>
          </div>
        )}
        <div class="row actions">
          <button class="btn ghost" onClick={() => onReplay(true)}>
            <IconReplay size={18} /> Ralenti
          </button>
          <button class="btn ghost" onClick={onHints}>
            <IconBulb size={18} /> Indice
          </button>
          <button class="btn primary grow" onClick={onEdit}>
            <IconPencil size={18} /> Modifier le pont
          </button>
        </div>
      </div>
    </div>
  );
}
