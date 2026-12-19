import { useEffect, useRef } from 'preact/hooks';
import type { LevelDef } from '../data/level-types';
import { BOAT_NAMES, paintBoat } from '../game/draw-boats';
import type { Game, Probe } from '../game/game';
import type { PortPlan } from '../game/port';
import { releaseCanvas } from '../game/release';
import { BOAT_SPECS } from '../sim/boats';
import { PISTON_EXTEND, PISTON_PUSH, PISTON_RETRACT, PISTON_SPEED, WEIGHT_MAX, WEIGHT_MIN, WEIGHT_STEP, weightCost, type Fitting } from '../sim/fittings';
import { MATERIALS } from '../sim/materials';
import type { BoatId } from '../sim/types';
import { euros, kilonewtons, length, metres, percent, tonnes } from './format';
import { IconClose } from './icons';
import { BOAT_THE, FITTING_BLURB, FITTING_NAMES, FITTING_PRICES, VEHICLE_THE, capital, seconds } from './port-text';
import { Sheet } from './Sheet';
import './port.css';

/** What a harbour site adds to the screen: the plan of the manoeuvre, the bridge shown open, what goes on joints, and what the result sheet says of a manoeuvre gone wrong. */


// ───────────────────────────── Small pictures ─────────────────────────────

function FittingIcon({ kind, size = 22 }: { kind: Fitting; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      {kind === 'lock' && (
        <>
          <path d="M12 3a9 9 0 000 18z" fill="#ffd166" stroke="#1f2733" stroke-width="2" stroke-linejoin="round" />
          <path d="M13.5 3.2a9 9 0 010 17.6z" fill="#ffd166" stroke="#1f2733" stroke-width="2" stroke-linejoin="round" />
          <path d="M6.5 12h10" stroke="#1f2733" stroke-width="2.6" stroke-linecap="round" />
        </>
      )}
      {kind === 'hinge' && (
        <>
          <circle cx="12" cy="12" r="8" fill="#8fd3ff" stroke="#1f2733" stroke-width="2" />
          <circle cx="12" cy="12" r="2.6" fill="#1f2733" />
          <path d="M3.5 6.5a10.5 10.5 0 014-3.6M20.5 6.5a10.5 10.5 0 00-4-3.6" fill="none" stroke="#1f2733" stroke-width="1.8" stroke-linecap="round" />
        </>
      )}
      {kind === 'weight' && (
        <>
          <path d="M12 2v5" stroke="#1f2733" stroke-width="2.2" stroke-linecap="round" />
          <rect x="4" y="7" width="16" height="15" rx="2.5" fill="#a6aab1" stroke="#1f2733" stroke-width="2" />
          <path d="M5 17.5h14" stroke="#f2c230" stroke-width="3.2" />
        </>
      )}
    </svg>
  );
}

const RowIcon = ({ kind }: { kind: 'bridge' | 'boat' | 'car' }) => (
  <svg class="plan-icon" viewBox="0 0 16 12" aria-hidden="true">
    {kind === 'bridge' && <path d="M1 9h5.5M9.5 9H15M6.5 9l3.4-6.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />}
    {kind === 'boat' && <path d="M1.5 7.5h13l-2.2 3.5H3.7zM8 6.5V1l4.5 5.5z" fill="currentColor" />}
    {kind === 'car' && (
      <>
        <path d="M1.5 8.5V6.3l2-.5L5 3h5.2l2 2.8 2.3.6v2.1z" fill="currentColor" />
        <circle cx="4.6" cy="9" r="1.7" fill="currentColor" stroke="#fff" stroke-width="0.8" />
        <circle cx="11.4" cy="9" r="1.7" fill="currentColor" stroke="#fff" stroke-width="0.8" />
      </>
    )}
  </svg>
);

/** A boat seen from the bow, for the briefing of a level. */
export function BoatBadge({ type }: { type: BoatId }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const spec = BOAT_SPECS[type];
  useEffect(() => {
    const canvas = ref.current!;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = 96 * dpr;
    canvas.height = 64 * dpr;
    const ctx = canvas.getContext('2d')!;
    const wide = Math.max(...spec.shape.map((piece) => Math.max(...piece.filter((_, i) => i % 2 === 0))));
    const k = Math.min(84 / (2 * wide + 1), 58 / (spec.height + 0.6));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, 96, 64);
    // The water it floats on, then the boat down to its waterline.
    ctx.fillStyle = 'rgba(46, 146, 170, 0.28)';
    ctx.beginPath();
    ctx.ellipse(48, 60, Math.min(46, (wide + 1.6) * k), 3.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, 96, 60);
    ctx.clip();
    ctx.translate(48, 60);
    ctx.scale(k, -k);
    paintBoat(ctx, type, { stern: false, time: 0, night: false, wind: 3, still: true });
    ctx.restore();
    return () => releaseCanvas(canvas);
  }, [type]);
  return (
    <div class="vehicle-badge boat-badge">
      <canvas ref={ref} />
      <b>{BOAT_NAMES[type]}</b>
      <span>haut de {length(spec.height)}</span>
    </div>
  );
}

// ───────────────────────────── The plan of the manoeuvre ─────────────────────────────

/**
 * The timeline of a test, in the bar at the top of the screen: what the bridge does, when each
 * boat is in its way, and when each vehicle is on the stretch that moves. Red where two of them
 * cannot both be right. During a test a line runs along it.
 */
export function PlanStrip({ game, onOpen }: { game: Game; onOpen: () => void }) {
  const port = game.port;
  if (!port) return null;
  const plan = port.plan.value;
  const now = game.mode.value === 'sim' ? game.simClock.value : null;
  const at = (t: number) => (100 * Math.min(plan.end, Math.max(0, t))) / plan.end + '%';
  const span = (t0: number, t1: number) => ({ left: at(t0), width: (100 * Math.max(0, Math.min(plan.end, t1) - Math.max(0, t0))) / plan.end + '%' });
  const marks: number[] = [];
  for (let t = 5; t < plan.end; t += 5) marks.push(t);
  const trouble = plan.boats.some((b) => b.clash) || plan.vehicles.some((v) => v.on.some((w) => w.clash)) || plan.movers.some((m) => m.jam);
  // With several bridges, each line is the whole story of one of them: when it is open, the boats that go through it
  // (under the time it is open) and the vehicles that are on it (where it is shut). On lines of their own, three boats
  // that pass at once would be one bar, and a vehicle on one bridge would seem to be on the other as it opens.
  const several = plan.movers.length > 1;
  const apart = several ? plan.boats.filter((b) => b.mover < 0) : plan.boats;
  const boat = (b: (typeof plan.boats)[number], i: number) => <i key={'b' + i} class={'plan-span' + (b.clash ? ' clash' : '') + (b.mover < 0 ? ' under' : '')} style={span(b.enter, b.leave)} />;
  return (
    <button class={'plan' + (trouble ? ' trouble' : '')} onClick={onOpen} aria-label={'Plan de la manœuvre' + (trouble ? ' : quelque chose ne va pas' : '')}>
      <div class="plan-body">
        {marks.map((t) => (
          <i key={t} class={'plan-mark' + (t % 10 === 0 ? ' ten' : '')} style={{ left: at(t) }} />
        ))}
        {plan.movers.map((mover, k) => (
          <div key={'m' + k} class={'plan-row bridge' + (mover.jam ? ' clash' : '')}>
            <RowIcon kind="bridge" />
            {mover.driven && (
              <svg class="plan-profile" viewBox={`0 0 ${plan.end} 1`} preserveAspectRatio="none" aria-hidden="true">
                <polygon points={profile(mover.spans, plan.end)} />
              </svg>
            )}
            {mover.orders.map((o, i) => (
              <i key={i} class={'plan-order' + (o.open ? ' open' : '')} style={{ left: at(o.t) }} />
            ))}
            {several && plan.boats.map((b, i) => (b.mover === k ? boat(b, i) : null))}
            {several && plan.vehicles.map((v, i) => v.on.map((w, j) => (w.mover === k ? <i key={`v${i}-${j}`} class={'plan-span car' + (w.clash ? ' clash' : '')} style={span(w.t0, w.t1)} /> : null)))}
          </div>
        ))}
        {apart.length > 0 && (
          <div class="plan-row boats">
            <RowIcon kind="boat" />
            {apart.map(boat)}
          </div>
        )}
        <div class="plan-row cars">
          <RowIcon kind="car" />
          {plan.vehicles.map((v, i) => (
            <span key={i}>
              {v.arrive > v.depart && <i class="plan-way" style={span(v.depart, v.arrive)} />}
              <i class="plan-start" style={{ left: at(v.depart) }} />
              {!several && v.on.map((w, j) => <i key={j} class={'plan-span' + (w.clash ? ' clash' : '')} style={span(w.t0, w.t1)} />)}
            </span>
          ))}
        </div>
        {now !== null && <i class="plan-now" style={{ left: at(now) }} />}
      </div>
    </button>
  );
}

/** The outline of how far open a bridge is over the test, as the points of a polygon: time along, closed at the bottom. */
function profile(spans: PortPlan['movers'][number]['spans'], end: number): string {
  const pts: string[] = ['0,1'];
  let last = 0;
  for (const s of spans) {
    pts.push(`${s.t0},${1 - s.from * 0.92}`, `${s.t1},${1 - s.to * 0.92}`);
    last = s.to;
  }
  pts.push(`${end},${1 - last * 0.92}`, `${end},1`);
  return pts.join(' ');
}

/** The plan in words: every order, every boat and every vehicle at its time, and what does not fit. */
export function PlanSheet({ game, level, onClose }: { game: Game; level: LevelDef; onClose: () => void }) {
  const port = game.port;
  if (!port) return null;
  const plan = port.plan.value;
  const several = plan.movers.length > 1;
  const rows: { t: number; title: string; text: string; bad?: boolean; kind: 'bridge' | 'boat' | 'car' }[] = [];
  plan.movers.forEach((mover, k) => {
    const name = several ? `Le pont ${k + 1}` : 'Le pont';
    mover.orders.forEach((o) => {
      if (!mover.driven) {
        rows.push({ t: o.t, kind: 'bridge', title: `${name} doit ${o.open ? 's’ouvrir' : 'se refermer'}`, text: 'Rien ne le fait encore bouger : il lui faut un vérin.', bad: true });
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
                    ? `À ${percent(mover.jam.u)} de sa course, le vérin arrive à son point mort : il ne fait plus tourner le pont. Touche « Ouvert » pour voir où.`
                    : `À ${percent(mover.jam.u)} de sa course, le pont bute contre quelque chose. Touche « Ouvert » pour voir où.`,
          bad: true,
        });
      } else {
        rows.push({
          t: o.t,
          kind: 'bridge',
          title: `${name} ${o.open ? 's’ouvre' : 'se referme'}`,
          text: o.open ? `Tes vérins mettent ${seconds(mover.opens)} : ouvert en grand à ${seconds(o.t + mover.opens)}.` : `Il lui faut ${seconds(mover.closes)} : fermé et verrouillé à ${seconds(o.t + mover.closes)}.`,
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
          ? `Il passe là où le pont ne bouge pas, de ${seconds(b.enter)} à ${seconds(b.leave)} : rien ne doit couper sa silhouette.`
          : `Il franchit la ligne du pont de ${seconds(b.enter)} à ${seconds(b.leave)}.` + (b.clash ? ' À ce moment-là, le pont ne sera ni ouvert en grand, ni fermé.' : ''),
      bad: b.clash,
    });
  });
  plan.vehicles.forEach((v) => {
    const on = v.on[0];
    const clash = v.on.some((w) => w.clash);
    rows.push({
      t: v.depart,
      kind: 'car',
      title: `${capital(VEHICLE_THE[v.type])} démarre${v.dir === -1 ? ', depuis la droite' : ''}`,
      text: (on ? `Sur le pont mobile de ${seconds(on.t0)} à ${seconds(on.t1)}.` : 'Sans passer sur un pont mobile.') + (clash ? ' Le pont ne sera pas fermé.' : ''),
      bad: clash,
    });
  });
  rows.sort((a, b) => a.t - b.t);
  return (
    <Sheet class="small plan-sheet" onClose={onClose}>
      {(close) => (
        <>
          <button class="sheet-close" onClick={close} aria-label="Fermer">
            <IconClose />
          </button>
          <div class="eyebrow">{level.name}</div>
          <h2>Le plan de la manœuvre</h2>
          <p class="muted">Tout se passe à heure fixe, et personne n’attend : ni le pont, ni les bateaux, ni les véhicules. Les secondes se comptent depuis le début du test.</p>
          <ul class="effects compact plan-list">
            {rows.map((r, i) => (
              <li key={i} class={r.bad ? 'bad' : ''}>
                <span class="plan-when">
                  <RowIcon kind={r.kind} />
                  {seconds(r.t)}
                </span>
                <b>{r.title}</b>
                <span>{r.text}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Sheet>
  );
}

/** Which way the plan shows the bridge: as it is drawn, or as it stands once every piston has made its stroke. */
export function LookToggle({ game }: { game: Game }) {
  const port = game.port;
  if (!port || !port.plan.value.movers.some((m) => m.orders.length)) return null;
  const look = port.look.value;
  const driven = port.plan.value.movers.some((m) => m.driven);
  return (
    <div class="segmented look" role="group" aria-label="Montrer le pont">
      <button class={look === 'closed' ? 'on' : ''} aria-pressed={look === 'closed'} onClick={() => port.setLook('closed')}>
        Fermé
      </button>
      <button
        class={look === 'open' ? 'on' : ''}
        aria-pressed={look === 'open'}
        onClick={() => {
          if (!driven) game.say('Trace d’abord un vérin : c’est lui qui ouvre le pont.');
          else port.setLook('open');
        }}
      >
        Ouvert
      </button>
    </div>
  );
}

// ───────────────────────────── On the joints, on the pistons ─────────────────────────────

/** What the player can put on the joint just touched: the fittings the level offers, and the mass of a counterweight. */
export function JointChip({ game }: { game: Game }) {
  const port = game.port;
  const at = port?.joint.value;
  // Read so that the chip is drawn again after every change to the bridge.
  void game.cost.value;
  if (!port || !at || game.mode.value !== 'build') return null;
  const fittings = game.editor.fittings;
  const offered = game.level.fittings ?? [];
  const weight = fittings.weightAt(at.x, at.y);
  return (
    <div class="probe joint">
      <div class="probe-head">
        <b>{game.editor.isAnchor(at.x, at.y) ? 'Joint sur un ancrage' : 'Joint'}</b>
        <span>que veux-tu y poser ?</span>
      </div>
      <div class="chips joint-fittings">
        {offered.map((kind) => {
          const on = fittings.has(kind, at.x, at.y);
          return (
            <button key={kind} class={'chip-toggle fit' + (on ? ' on' : '')} aria-pressed={on} onClick={() => game.toggleFitting(kind)}>
              <FittingIcon kind={kind} />
              <span>
                <b>{FITTING_NAMES[kind]}</b>
                <small>{FITTING_PRICES[kind]}</small>
              </span>
            </button>
          );
        })}
      </div>
      {weight && (
        <div class="stepper-row">
          <span>
            <b>Masse du contrepoids</b>
            <small>{euros(weightCost(weight))}</small>
          </span>
          <div class="stepper">
            <button disabled={weight.mass <= WEIGHT_MIN} onClick={() => game.setWeight(weight.mass - WEIGHT_STEP)} aria-label="Alléger le contrepoids">
              −
            </button>
            <output>{tonnes(weight.mass)}</output>
            <button disabled={weight.mass >= WEIGHT_MAX} onClick={() => game.setWeight(weight.mass + WEIGHT_STEP)} aria-label="Alourdir le contrepoids">
              +
            </button>
          </div>
        </div>
      )}
      {offered.length === 1 && <p class="joint-blurb">{FITTING_BLURB[offered[0]]}</p>}
    </div>
  );
}

/** Under the probe of a piston on the drawing board: what it does when the bridge opens. */
export function StrokeRow({ game, probe }: { game: Game; probe: Probe }) {
  const stroke = probe.stroke;
  if (!stroke) return null;
  const { value, min, max } = stroke;
  return (
    <div class="stroke">
      <div class="stroke-text">
        <span>Quand le pont s’ouvre, il</span>
        <b>{value === 0 ? 'ne bouge pas' : `${value > 0 ? 's’allonge' : 'se raccourcit'} de ${metres(Math.abs(value))}`}</b>
      </div>
      <div class="stroke-slider">
        <button class="btn-mini" disabled={value <= min} onClick={() => game.setStroke(value - 0.1)} aria-label="Dix centimètres de moins">
          −
        </button>
        <input
          type="range"
          min={min}
          max={max}
          step={0.1}
          value={value}
          aria-label="Course du vérin"
          onInput={(e) => game.setStroke(Number((e.target as HTMLInputElement).value))}
        />
        <button class="btn-mini" disabled={value >= max} onClick={() => game.setStroke(value + 0.1)} aria-label="Dix centimètres de plus">
          +
        </button>
      </div>
    </div>
  );
}

/** Under the probe of a piston during a test: how far it has got, and how hard it strains. */
export function PistonLive({ probe }: { probe: Probe }) {
  const piston = probe.piston;
  if (!piston) return null;
  return (
    <div class="probe-caps">
      <span>Course : {percent(Math.max(0, Math.min(1, piston.u)))}</span>
      <span class={piston.stalled ? 'hot' : ''}>{piston.stalled ? `Calé : il lui faudrait plus de ${kilonewtons(PISTON_PUSH)}` : piston.moving ? `Sa pompe donne ${percent(piston.effort)} de ses ${kilonewtons(PISTON_PUSH)}` : 'À l’arrêt : une barre'}</span>
    </div>
  );
}

/** The sheet of the piston, in place of the one every material has. */
export function PistonSheet({ onClose }: { onClose: () => void }) {
  const mat = MATERIALS.piston;
  return (
    <Sheet class="small" onClose={onClose}>
      {(close) => (
        <>
          <h2>
            <span class="swatch swatch-piston" /> Vérin
          </h2>
          <p>
            Une barre qui change de longueur quand le pont s’ouvre, et reprend la sienne quand il se referme. Trace-le comme une barre, d’un joint à un autre, puis touche-le pour régler sa course. Tant qu’il bouge, sa pompe lui donne jusqu’à {kilonewtons(PISTON_PUSH)} : si le pont lui en demande plus, il cale.
          </p>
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
              <dd>{length(mat.maxLength)}</dd>
            </div>
            <div>
              <dt>Force en mouvement</dt>
              <dd>{kilonewtons(PISTON_PUSH)}</dd>
            </div>
            <div>
              <dt>Vitesse de la tige</dt>
              <dd>{String(PISTON_SPEED).replace('.', ',')} m par seconde</dd>
            </div>
            <div>
              <dt>Course</dt>
              <dd>
                de −{percent(PISTON_RETRACT)} à +{percent(PISTON_EXTEND)} de sa longueur
              </dd>
            </div>
            <div>
              <dt>À l’arrêt, en traction ou en compression</dt>
              <dd>{kilonewtons(mat.tensionMax)}</dd>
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
