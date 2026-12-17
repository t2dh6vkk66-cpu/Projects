import { useEffect, useRef, useState } from 'preact/hooks';
import { sfx } from '../audio/sfx';
import { LESSONS } from '../data/lessons';
import type { LevelDef } from '../data/level-types';
import { LEVELS, WORLDS, levelById } from '../data/levels';
import { Attract } from '../game/attract';
import { hasHaptics, isNative } from '../native';
import { levelProgress, markLessonSeen, progressVersion, resetProgress, settings, starCount, totalStars, updateSettings } from '../state/progress';
import { LessonFigure } from './figures';
import { IconBack, IconBook, IconCheck, IconGear, IconGrid, IconLock, IconPlay, IconSound, IconStar } from './icons';
import { LessonCard } from './LessonCard';
import { PlayScreen } from './PlayScreen';

type Route = { name: 'home' } | { name: 'levels' } | { name: 'play'; id: string } | { name: 'notebook'; lesson?: string } | { name: 'settings' };

function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (parts[0] === 'niveaux') return { name: 'levels' };
  if (parts[0] === 'jouer' && parts[1] && levelById(parts[1])) return { name: 'play', id: parts[1] };
  if (parts[0] === 'carnet') return { name: 'notebook', lesson: parts[1] };
  if (parts[0] === 'reglages') return { name: 'settings' };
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
    default:
      return '#/';
  }
}

/** Leaves the current screen (Android's back button). Returns false on the home screen. */
export function goBack(): boolean {
  const route = parseRoute(location.hash);
  if (route.name === 'home') return false;
  location.hash = routeHash(route.name === 'play' ? { name: 'levels' } : { name: 'home' });
  return true;
}

export function isUnlocked(level: LevelDef): boolean {
  if (settings.value.unlockAll) return true;
  const i = LEVELS.indexOf(level);
  return i <= 0 || levelProgress(LEVELS[i - 1].id).stars.crossed;
}

function nextToPlay(): LevelDef {
  return LEVELS.find((l) => !levelProgress(l.id).stars.crossed && isUnlocked(l)) ?? LEVELS[LEVELS.length - 1];
}

export function App() {
  const [route, setRoute] = useState<Route>(() => parseRoute(location.hash));
  useEffect(() => {
    const onHash = () => setRoute(parseRoute(location.hash));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  useEffect(() => {
    sfx.setEnabled(settings.value.sound);
  }, [settings.value.sound]);
  const go = (next: Route) => {
    sfx.unlock();
    sfx.tap();
    location.hash = routeHash(next);
  };
  // Re-render menus when progress changes.
  void progressVersion.value;

  if (route.name === 'play') {
    const level = levelById(route.id)!;
    if (!isUnlocked(level)) return <Menu route={{ name: 'levels' }} go={go} />;
    const index = LEVELS.indexOf(level);
    const next = LEVELS[index + 1];
    return <PlayScreen key={level.id} level={level} onExit={() => go({ name: 'levels' })} onNext={next ? () => go({ name: 'play', id: next.id }) : null} />;
  }
  return <Menu route={route} go={go} />;
}

function Menu({ route, go }: { route: Route; go: (r: Route) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const attract = new Attract(canvasRef.current!);
    return () => attract.destroy();
  }, []);
  return (
    <div class={'menu menu-' + route.name}>
      <canvas ref={canvasRef} class="menu-canvas" />
      {route.name === 'home' && <Home go={go} />}
      {route.name === 'levels' && <Levels go={go} />}
      {route.name === 'notebook' && <Notebook go={go} open={route.lesson} />}
      {route.name === 'settings' && <Settings go={go} />}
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

function Home({ go }: { go: (r: Route) => void }) {
  const next = nextToPlay();
  const started = LEVELS.some((l) => levelProgress(l.id).attempts > 0);
  const number = LEVELS.indexOf(next) + 1;
  return (
    <main class="home">
      <div class="home-card">
        <Logo />
        <h1>
          L’Atelier <span>des Ponts</span>
        </h1>
        <p class="tagline">Construis. Teste. Comprends.</p>
        <button class="btn primary big" onClick={() => go({ name: 'play', id: next.id })}>
          <IconPlay size={24} />
          <span>{started ? `Continuer · niveau ${number}` : 'Jouer'}</span>
        </button>
        <div class="home-links">
          <button class="btn glass" onClick={() => go({ name: 'levels' })}>
            <IconGrid size={20} /> Niveaux
          </button>
          <button class="btn glass" onClick={() => go({ name: 'notebook' })}>
            <IconBook size={20} /> Carnet
          </button>
          <button class="btn glass" onClick={() => go({ name: 'settings' })}>
            <IconGear size={20} /> Réglages
          </button>
        </div>
        <div class="home-stars">
          <IconStar size={18} filled /> {totalStars()} / {LEVELS.length * 3}
        </div>
      </div>
    </main>
  );
}

function TopBar({ title, go, right }: { title: string; go: (r: Route) => void; right?: preact.ComponentChildren }) {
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

function Levels({ go }: { go: (r: Route) => void }) {
  return (
    <main class="page">
      <TopBar
        title="Niveaux"
        go={go}
        right={
          <span class="star-total">
            <IconStar size={18} filled /> {totalStars()} / {LEVELS.length * 3}
          </span>
        }
      />
      <div class="page-scroll">
        {WORLDS.map((world) => {
          const levels = LEVELS.filter((l) => l.world === world.id);
          if (levels.length === 0) return null;
          return (
            <section key={world.id} class={'world theme-' + world.theme}>
              <div class="world-head">
                <span class="world-number">{world.id}</span>
                <div>
                  <h2>{world.name}</h2>
                  <p>{world.subtitle}</p>
                </div>
              </div>
              <div class="level-grid">
                {levels.map((level) => {
                  const unlocked = isUnlocked(level);
                  const stars = levelProgress(level.id).stars;
                  const number = LEVELS.indexOf(level) + 1;
                  return (
                    <button key={level.id} class={'level-card' + (unlocked ? '' : ' locked') + (starCount(level.id) === 3 ? ' perfect' : '')} disabled={!unlocked} onClick={() => go({ name: 'play', id: level.id })}>
                      <span class="level-number">{unlocked ? number : <IconLock size={18} />}</span>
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

function Notebook({ go, open }: { go: (r: Route) => void; open?: string }) {
  const [current, setCurrent] = useState<string | null>(open ?? null);
  const unlockedBy = (lessonId: string): LevelDef | undefined => LEVELS.find((l) => l.lesson === lessonId);
  return (
    <main class="page">
      <TopBar title="Carnet de l’ingénieur" go={go} />
      <div class="page-scroll">
        <p class="page-intro">Chaque niveau ouvre une page. Reviens les lire quand un pont te résiste : la réponse y est souvent.</p>
        <div class="lesson-grid">
          {LESSONS.map((lesson) => {
            const level = unlockedBy(lesson.id);
            const available = !level || isUnlocked(level);
            const seen = settings.value.seenLessons.includes(lesson.id);
            return (
              <button
                key={lesson.id}
                class={'lesson-tile' + (available ? '' : ' locked')}
                disabled={!available}
                onClick={() => {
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
        <div class="scrim" onClick={() => setCurrent(null)}>
          <LessonCard id={current} onClose={() => setCurrent(null)} />
        </div>
      )}
    </main>
  );
}

function Settings({ go }: { go: (r: Route) => void }) {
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
              <small>Craquements, moteurs, éclaboussures.</small>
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
            <h2>Jouer en plein écran</h2>
            <p>
              Sur iPhone et iPad : dans Safari, touche le bouton Partager, puis « Sur l’écran d’accueil ». Le jeu s’ouvre alors comme une application, en plein écran, et fonctionne aussi sans connexion.
            </p>
          </section>
        )}

        <section class="card">
          <h2>Progression</h2>
          <p>
            {totalStars()} étoile{totalStars() > 1 ? 's' : ''} sur {LEVELS.length * 3}. Tes ponts et tes étoiles sont enregistrés sur cet appareil.
          </p>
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
            Dans L’Atelier des Ponts, chaque barre obéit aux vraies lois de la mécanique : poids, traction, compression, flexion, flambement, poussée d’Archimède, pression du vent. Les efforts affichés sont ceux qu’un ingénieur calculerait.
          </p>
        </section>
      </div>
    </main>
  );
}
