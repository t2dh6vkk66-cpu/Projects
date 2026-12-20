import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { sfx } from '../audio/sfx';
import { LESSONS } from '../data/lessons';
import { levelKey, type LevelDef } from '../data/level-types';
import { LEVELS, WORLDS, levelById } from '../data/levels';
import { SANDBOX_VEHICLES, SANDBOX_WEATHERS, SITES, SPAN_MAX, SPAN_MIN, cleanConfig, maxRise, sandboxLevel, type SandboxConfig } from '../data/sandbox';
import { WEATHER_NAMES, weatherEffects, weatherMatters } from '../data/weather';
import { Attract } from '../game/attract';
import { releaseCanvas } from '../game/release';
import { drawThumbnail } from '../game/thumbnail';
import { hasHaptics, isNative } from '../native';
import { levelProgress, markLessonSeen, progressVersion, resetProgress, sandboxConfig, settings, starCount, totalStars, updateSettings } from '../state/progress';
import { levelOpen, worldGate } from '../state/unlock';
import { LessonFigure } from './figures';
import { IconBack, IconBoat, IconBook, IconBoulder, IconCheck, IconFlask, IconGear, IconGrid, IconLock, IconMinus, IconPlay, IconPlus, IconQuake, IconSound, IconStar, WeatherIcon } from './icons';
import { LessonCard } from './LessonCard';
import { PlayScreen, VehicleBadge } from './PlayScreen';
import { Sheet } from './Sheet';
import { Transfer } from './Transfer';

/** The names under which the stars of the levels that exist are kept. */
const LEVEL_KEYS = LEVELS.map(levelKey);

type Route =
  | { name: 'home' }
  | { name: 'levels' }
  | { name: 'play'; id: string }
  | { name: 'notebook'; lesson?: string }
  | { name: 'settings' }
  | { name: 'sandbox' }
  | { name: 'sandbox-play' };

function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (parts[0] === 'niveaux') return { name: 'levels' };
  if (parts[0] === 'jouer' && parts[1] && levelById(parts[1])) return { name: 'play', id: parts[1] };
  if (parts[0] === 'carnet') return { name: 'notebook', lesson: parts[1] };
  if (parts[0] === 'reglages') return { name: 'settings' };
  if (parts[0] === 'atelier') return parts[1] === 'chantier' ? { name: 'sandbox-play' } : { name: 'sandbox' };
  return { name: 'home' };
}

function routeHash(route: Route): string {
  switch (route.name) {
    case 'levels':
      return '#/niveaux';
    case 'play':
      return '#/jouer/' + route.id;
    case 'notebook':
      return '#/carnet' + (route.lesson ? '/' + route.lesson : '');
    case 'settings':
      return '#/reglages';
    case 'sandbox':
      return '#/atelier';
    case 'sandbox-play':
      return '#/atelier/chantier';
    default:
      return '#/';
  }
}

/** Leaves the current screen (Android's back button). Returns false on the home screen. */
export function goBack(): boolean {
  const route = parseRoute(location.hash);
  if (route.name === 'home') return false;
  location.hash = routeHash(route.name === 'play' ? { name: 'levels' } : route.name === 'sandbox-play' ? { name: 'sandbox' } : { name: 'home' });
  return true;
}

const crossed = (level: LevelDef): boolean => levelProgress(levelKey(level)).stars.crossed;

export function isUnlocked(level: LevelDef): boolean {
  return settings.value.unlockAll || levelOpen(level, WORLDS, LEVELS, crossed);
}

/** Where "Continuer" leads: on from the furthest level crossed, not back to one that was stepped over. */
function nextToPlay(): LevelDef {
  let last = -1;
  LEVELS.forEach((l, i) => {
    if (crossed(l)) last = i;
  });
  const waiting = (l: LevelDef) => !crossed(l) && isUnlocked(l);
  return LEVELS.slice(last + 1).find(waiting) ?? LEVELS.find(waiting) ?? LEVELS[LEVELS.length - 1];
}

type Go = (route: Route) => void;

/** The menus are one scene, each building site is another. */
function sceneOf(route: Route): string {
  return route.name === 'play' ? route.id : route.name === 'sandbox-play' ? 'sandbox' : 'menu';
}

/** How long the screen takes to darken before a change of scene, and to clear after it (ms). */
const CURTAIN_DOWN = 110;
const CURTAIN_UP = 260;

export function App() {
  const [route, setRoute] = useState<Route>(() => parseRoute(location.hash));
  const [curtain, setCurtain] = useState<'down' | 'up' | null>(null);
  useEffect(() => {
    let shown = parseRoute(location.hash);
    let timer = 0;
    const show = (next: Route) => {
      shown = next;
      setRoute(next);
    };
    const onHash = () => {
      const next = parseRoute(location.hash);
      clearTimeout(timer);
      if (sceneOf(next) === sceneOf(shown)) {
        setCurtain(null);
        show(next);
        return;
      }
      // One scene never shows through another: the screen dips to dark between them.
      setCurtain('down');
      timer = window.setTimeout(() => {
        show(next);
        setCurtain('up');
        timer = window.setTimeout(() => setCurtain(null), CURTAIN_UP);
      }, CURTAIN_DOWN);
    };
    window.addEventListener('hashchange', onHash);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('hashchange', onHash);
    };
  }, []);
  useEffect(() => {
    sfx.setEnabled(settings.value.sound);
  }, [settings.value.sound]);
  const go: Go = (next) => {
    sfx.unlock();
    sfx.tap();
    location.hash = routeHash(next);
  };
  // Re-render menus when progress changes.
  void progressVersion.value;

  return (
    <>
      <Scene route={route} go={go} />
      {curtain && <div class={'curtain ' + curtain} />}
    </>
  );
}

function Scene({ route, go }: { route: Route; go: Go }) {
  if (route.name === 'play') {
    const level = levelById(route.id)!;
    if (!isUnlocked(level)) return <Menu route={{ name: 'levels' }} go={go} />;
    const index = LEVELS.indexOf(level);
    const next = LEVELS[index + 1];
    // The level after the last of a world may still be closed: the list then shows what opens it.
    const onNext = next ? () => go(isUnlocked(next) ? { name: 'play', id: next.id } : { name: 'levels' }) : null;
    return <PlayScreen key={level.id} level={level} number={index + 1} onExit={() => go({ name: 'levels' })} onNext={onNext} />;
  }
  if (route.name === 'sandbox-play') return <SandboxPlay go={go} />;
  return <Menu route={route} go={go} />;
}

function SandboxPlay({ go }: { go: Go }) {
  const config = settings.value.sandbox;
  const level = useMemo(() => sandboxLevel(sandboxConfig()), [config]);
  const key = level.id + level.weather + level.vehicles.map((v) => v.type).join();
  return <PlayScreen key={key} level={level} number={null} onExit={() => go({ name: 'sandbox' })} onNext={null} onConfigure={() => go({ name: 'sandbox' })} />;
}

function Menu({ route, go }: { route: Route; go: Go }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const attract = useRef<Attract | null>(null);
  useEffect(() => {
    attract.current = new Attract(canvasRef.current!);
    return () => attract.current?.destroy();
  }, []);
  // The other pages cover the scene entirely: no need to keep it running behind them.
  useEffect(() => {
    if (attract.current) attract.current.active = route.name === 'home';
  }, [route.name]);
  return (
    <div class={'menu menu-' + route.name}>
      <canvas ref={canvasRef} class="menu-canvas" />
      {route.name === 'home' && <Home go={go} />}
      {route.name === 'levels' && <Levels go={go} />}
      {route.name === 'notebook' && <Notebook go={go} open={route.lesson} />}
      {route.name === 'settings' && <Settings go={go} />}
      {route.name === 'sandbox' && <Sandbox go={go} />}
    </div>
  );
}

function Logo() {
  return (
    <svg class="logo" viewBox="0 0 120 64" aria-hidden="true">
      <path d="M6 46H114" stroke="#14213d" stroke-width="7" stroke-linecap="round" />
      <path d="M12 44Q60 -22 108 44" fill="none" stroke="#ff6b4a" stroke-width="7" stroke-linecap="round" />
      {[30, 45, 60, 75, 90].map((x) => {
        const t = (x - 12) / 96;
        const y = 44 - 132 * t * (1 - t);
        return <path key={x} d={`M${x} ${y}V44`} stroke="#14213d" stroke-width="3.5" stroke-linecap="round" />;
      })}
      <circle cx="12" cy="46" r="6" fill="#ff6b4a" stroke="#14213d" stroke-width="3" />
      <circle cx="108" cy="46" r="6" fill="#ff6b4a" stroke="#14213d" stroke-width="3" />
    </svg>
  );
}

function Home({ go }: { go: Go }) {
  const next = nextToPlay();
  const started = LEVELS.some((l) => levelProgress(levelKey(l)).attempts > 0);
  const number = LEVELS.indexOf(next) + 1;
  return (
    <main class="home">
      <button class="btn-round home-gear" onClick={() => go({ name: 'settings' })} aria-label="Réglages">
        <IconGear />
      </button>
      <div class="home-card">
        <Logo />
        <h1>
          L’Atelier <span>des Ponts</span>
        </h1>
        <p class="tagline">Construis. Teste. Comprends.</p>
        <button class="btn primary big" onClick={() => go({ name: 'play', id: next.id })}>
          <IconPlay size={24} />
          <span class="stack">
            <b>{started ? 'Continuer' : 'Jouer'}</b>
            <small>
              Niveau {number} · {next.name}
            </small>
          </span>
        </button>
        <div class="home-links">
          <button class="btn tile" onClick={() => go({ name: 'levels' })}>
            <IconGrid size={22} />
            <span>Niveaux</span>
          </button>
          <button class="btn tile" onClick={() => go({ name: 'sandbox' })}>
            <IconFlask size={22} />
            <span>Atelier libre</span>
          </button>
          <button class="btn tile" onClick={() => go({ name: 'notebook' })}>
            <IconBook size={22} />
            <span>Carnet</span>
          </button>
        </div>
        <div class="home-stars">
          <IconStar size={18} filled /> {totalStars(LEVEL_KEYS)} / {LEVELS.length * 3}
        </div>
      </div>
    </main>
  );
}

function TopBar({ title, go, right }: { title: string; go: Go; right?: ComponentChildren }) {
  return (
    <header class="menu-top">
      <button class="btn-round" onClick={() => go({ name: 'home' })} aria-label="Accueil">
        <IconBack />
      </button>
      <h1>{title}</h1>
      <div class="menu-top-right">{right}</div>
    </header>
  );
}

/** A small still picture of a level's site, painted once. */
function LevelThumb({ level }: { level: LevelDef }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (canvas) drawThumbnail(canvas, level);
    return () => releaseCanvas(canvas);
  }, [level]);
  return <canvas ref={ref} class="thumb" />;
}

function Levels({ go }: { go: Go }) {
  return (
    <main class="page">
      <TopBar
        title="Niveaux"
        go={go}
        right={
          <span class="star-total">
            <IconStar size={18} filled /> {totalStars(LEVEL_KEYS)} / {LEVELS.length * 3}
          </span>
        }
      />
      <div class="page-scroll">
        {WORLDS.map((world) => {
          const levels = LEVELS.filter((l) => l.world === world.id);
          if (levels.length === 0) return null;
          const earned = levels.reduce((sum, l) => sum + starCount(levelKey(l)), 0);
          const gate = worldGate(world, WORLDS, LEVELS, crossed);
          const closed = !settings.value.unlockAll && !gate.open;
          return (
            <section key={world.id} class={'world theme-' + world.theme + (closed ? ' closed' : '')}>
              <div class="world-head">
                <span class="world-number">{closed ? <IconLock size={20} /> : world.id}</span>
                <div>
                  <h2>{world.name}</h2>
                  <p>{world.subtitle}</p>
                  {closed && gate.before && (
                    <p class="world-gate">
                      Encore {gate.missing} {gate.missing > 1 ? 'niveaux' : 'niveau'} à réussir dans « {gate.before.name} » pour ouvrir ce monde.
                    </p>
                  )}
                </div>
                <span class="world-stars">
                  <IconStar size={16} filled /> {earned} / {levels.length * 3}
                </span>
              </div>
              <div class="level-grid">
                {levels.map((level) => {
                  const unlocked = isUnlocked(level);
                  const stars = levelProgress(levelKey(level)).stars;
                  const number = LEVELS.indexOf(level) + 1;
                  return (
                    <button
                      key={level.id}
                      class={'level-card' + (unlocked ? '' : ' locked') + (starCount(levelKey(level)) === 3 ? ' perfect' : '')}
                      disabled={!unlocked}
                      onClick={() => go({ name: 'play', id: level.id })}
                    >
                      <span class="level-thumb">
                        <LevelThumb level={level} />
                        <span class="level-number">{number}</span>
                        {(weatherMatters(level) || level.quake || !!level.attacks?.length || !!level.boats?.length) && (
                          <span class="level-weather" title={level.quake ? 'Séisme' : level.attacks?.length ? 'Catapulte' : level.boats?.length ? (level.boats.length > 1 ? 'Bateaux à laisser passer' : 'Bateau à laisser passer') : WEATHER_NAMES[level.weather]}>
                            {level.quake ? <IconQuake size={14} /> : level.attacks?.length ? <IconBoulder size={14} /> : level.boats?.length ? <IconBoat size={14} /> : <WeatherIcon kind={level.weather} size={14} />}
                          </span>
                        )}
                        {!unlocked && (
                          <span class="level-lock">
                            <IconLock size={22} />
                          </span>
                        )}
                      </span>
                      <span class="level-name">{level.name}</span>
                      <span class="level-concept">{level.concept}</span>
                      <span class="level-stars">
                        {[stars.crossed, stars.intact, stars.thrifty].map((on, i) => (
                          <IconStar key={i} size={18} filled={on} class={on ? 'on' : ''} />
                        ))}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </main>
  );
}

function Sandbox({ go }: { go: Go }) {
  const [config, setConfig] = useState<SandboxConfig>(() => sandboxConfig());
  const change = (patch: Partial<SandboxConfig>) => {
    sfx.tap();
    // A shorter span may not allow the far bank to stay as high: the settings are kept sound.
    const next = cleanConfig({ ...config, ...patch });
    setConfig(next);
    updateSettings({ sandbox: next });
  };
  const toggleVehicle = (type: SandboxConfig['vehicles'][number]) => {
    const has = config.vehicles.includes(type);
    if (has && config.vehicles.length === 1) return;
    change({ vehicles: SANDBOX_VEHICLES.filter((v) => (v === type ? !has : config.vehicles.includes(v))) });
  };
  const level = useMemo(() => sandboxLevel(config), [config]);
  const effects = weatherEffects(level);
  return (
    <main class="page">
      <TopBar title="Atelier libre" go={go} />
      <div class="page-scroll narrow wide">
        <p class="page-intro">Ici, ni budget ni étoiles. Choisis un site, une météo et des véhicules, puis construis ce que tu veux : c’est le meilleur endroit pour essayer une idée.</p>

        <section class="card">
          <h2>Le site</h2>
          <div class="option-grid">
            {SITES.map((site) => (
              <button key={site.id} class={'option-card' + (config.site === site.id ? ' on' : '')} onClick={() => change({ site: site.id })} aria-pressed={config.site === site.id}>
                <span class="option-thumb">
                  <LevelThumb level={sandboxLevel({ ...config, site: site.id })} />
                </span>
                <b>{site.name}</b>
                <span>{site.blurb}</span>
              </button>
            ))}
          </div>
          <div class="stepper-row">
            <span>
              <b>Portée</b>
              <small>La distance entre les deux rives.</small>
            </span>
            <div class="stepper">
              <button disabled={config.span <= SPAN_MIN} onClick={() => change({ span: config.span - 2 })} aria-label="Réduire la portée">
                <IconMinus size={20} />
              </button>
              <output>{config.span} m</output>
              <button disabled={config.span >= SPAN_MAX} onClick={() => change({ span: config.span + 2 })} aria-label="Augmenter la portée">
                <IconPlus size={20} />
              </button>
            </div>
          </div>
          <div class="stepper-row">
            <span>
              <b>Dénivelé</b>
              <small>La rive d’arrivée plus haute que celle de départ : le pont monte.</small>
            </span>
            <div class="stepper">
              <button disabled={config.rise <= 0} onClick={() => change({ rise: config.rise - 1 })} aria-label="Réduire le dénivelé">
                <IconMinus size={20} />
              </button>
              <output>{config.rise ? `+${config.rise} m` : 'À plat'}</output>
              <button disabled={config.rise >= maxRise(config.span)} onClick={() => change({ rise: config.rise + 1 })} aria-label="Augmenter le dénivelé">
                <IconPlus size={20} />
              </button>
            </div>
          </div>
        </section>

        <section class="card">
          <h2>La météo</h2>
          <div class="chips">
            {SANDBOX_WEATHERS.map((kind) => (
              <button key={kind} class={'chip-toggle' + (config.weather === kind ? ' on' : '')} onClick={() => change({ weather: kind })} aria-pressed={config.weather === kind}>
                <WeatherIcon kind={kind} size={20} />
                {WEATHER_NAMES[kind]}
              </button>
            ))}
          </div>
          <ul class="effects compact">
            {effects.map((e) => (
              <li key={e.title}>
                <b>{e.title}</b>
              </li>
            ))}
          </ul>
        </section>

        <section class="card">
          <h2>Les véhicules</h2>
          <div class="chips vehicles">
            {SANDBOX_VEHICLES.map((type) => (
              <button key={type} class={'vehicle-toggle' + (config.vehicles.includes(type) ? ' on' : '')} onClick={() => toggleVehicle(type)} aria-pressed={config.vehicles.includes(type)}>
                <VehicleBadge type={type} />
              </button>
            ))}
          </div>
        </section>
      </div>
      <div class="page-foot">
        <button class="btn primary big" onClick={() => go({ name: 'sandbox-play' })}>
          <IconPlay size={22} />
          <span>Ouvrir le chantier</span>
        </button>
      </div>
    </main>
  );
}

function Notebook({ go, open }: { go: Go; open?: string }) {
  const [current, setCurrent] = useState<string | null>(open ?? null);
  const unlockedBy = (lesson: { id: string; opensWith?: string }): LevelDef | undefined => LEVELS.find((l) => l.lesson === (lesson.opensWith ?? lesson.id));
  return (
    <main class="page">
      <TopBar title="Carnet de l’ingénieur" go={go} />
      <div class="page-scroll">
        <p class="page-intro">Chaque niveau ouvre une page. Reviens les lire quand un pont te résiste : la réponse y est souvent.</p>
        <div class="lesson-grid">
          {LESSONS.map((lesson) => {
            const level = unlockedBy(lesson);
            const available = !level || isUnlocked(level);
            const seen = settings.value.seenLessons.includes(lesson.id);
            return (
              <button
                key={lesson.id}
                class={'lesson-tile' + (available ? '' : ' locked')}
                disabled={!available}
                onClick={() => {
                  sfx.tap();
                  markLessonSeen(lesson.id);
                  setCurrent(lesson.id);
                }}
              >
                <div class="lesson-thumb">{available ? <LessonFigure id={lesson.id} /> : <IconLock size={28} />}</div>
                <b>{lesson.title}</b>
                <span>{available ? lesson.summary : level ? `S’ouvre au niveau ${LEVELS.indexOf(level) + 1}` : ''}</span>
                {available && !seen && <em>Nouveau</em>}
              </button>
            );
          })}
        </div>
      </div>
      {current && (
        <Sheet class="lesson" onClose={() => setCurrent(null)}>
          {(close) => <LessonCard id={current} onClose={close} />}
        </Sheet>
      )}
    </main>
  );
}

function Settings({ go }: { go: Go }) {
  const s = settings.value;
  const [confirming, setConfirming] = useState(false);
  const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
  return (
    <main class="page">
      <TopBar title="Réglages" go={go} />
      <div class="page-scroll narrow">
        <section class="card">
          <label class="switch-row">
            <span>
              <b>
                <IconSound size={18} off={!s.sound} /> Sons
              </b>
              <small>Craquements, moteurs, pluie, tonnerre.</small>
            </span>
            <input type="checkbox" checked={s.sound} onChange={(e) => updateSettings({ sound: (e.target as HTMLInputElement).checked })} />
          </label>
          {hasHaptics && (
            <label class="switch-row">
              <span>
                <b>Vibrations</b>
                <small>Un léger retour dans la main quand une barre se pose ou casse.</small>
              </span>
              <input type="checkbox" checked={s.haptics} onChange={(e) => updateSettings({ haptics: (e.target as HTMLInputElement).checked })} />
            </label>
          )}
          <label class="switch-row">
            <span>
              <b>Ralenti à la rupture</b>
              <small>Le test ralentit un instant quand une pièce casse, pour bien voir d’où part la rupture.</small>
            </span>
            <input type="checkbox" checked={s.slowMotion} onChange={(e) => updateSettings({ slowMotion: (e.target as HTMLInputElement).checked })} />
          </label>
          <label class="switch-row">
            <span>
              <b>Tout débloquer</b>
              <small>Accéder à tous les niveaux sans les faire dans l’ordre.</small>
            </span>
            <input type="checkbox" checked={s.unlockAll} onChange={(e) => updateSettings({ unlockAll: (e.target as HTMLInputElement).checked })} />
          </label>
        </section>

        {!standalone && !isNative && (
          <section class="card">
            <h2>Version de développement</h2>
            <p>Tu regardes le jeu dans un navigateur. La version destinée aux joueurs est l’application pour iPad et iPhone, construite à partir du même code.</p>
          </section>
        )}

        <section class="card">
          <h2>Progression</h2>
          <p>
            {totalStars(LEVEL_KEYS)} étoile{totalStars(LEVEL_KEYS) > 1 ? 's' : ''} sur {LEVELS.length * 3}. Tes ponts et tes étoiles sont enregistrés sur cet appareil.
          </p>
          <Transfer keys={LEVEL_KEYS} />
          {confirming ? (
            <div class="row end">
              <button class="btn ghost" onClick={() => setConfirming(false)}>
                Annuler
              </button>
              <button
                class="btn danger"
                onClick={() => {
                  resetProgress();
                  setConfirming(false);
                }}
              >
                <IconCheck size={18} /> Oui, tout effacer
              </button>
            </div>
          ) : (
            <button class="btn ghost" onClick={() => setConfirming(true)}>
              Recommencer à zéro
            </button>
          )}
        </section>

        <section class="card about">
          <h2>À propos</h2>
          <p>
            Dans L’Atelier des Ponts, chaque barre obéit aux vraies lois de la mécanique : poids, traction, compression, flexion, flambement, poussée d’Archimède, pression du vent, charge de neige. Les efforts affichés sont ceux qu’un
            ingénieur calculerait.
          </p>
        </section>
      </div>
    </main>
  );
}
