import { BEND, GROUND, INK, LOAD, OK, PULL, PUSH, Arrow, Bar, Frame, Label, Support, type Figure } from './figure-kit';

const PLATE = '#a3553a';

/** A tub seen from the side, its wheels on (x, y), tilted by `angle` degrees. */
function Tub({ x, y, angle = 0, loaded = true }: { x: number; y: number; angle?: number; loaded?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle})`}>
      {loaded && <path d="M-9 -15Q-4 -22 0 -19Q5 -23 9 -15z" fill="#5c5f6b" />}
      <path d="M-11 -15H11L8 -5H-8z" fill={PLATE} stroke="#6f3524" stroke-width="1.5" stroke-linejoin="round" />
      <circle cx={-6} cy={-3} r={3} fill={INK} />
      <circle cx={6} cy={-3} r={3} fill={INK} />
    </g>
  );
}

/** Two bars side by side: how much of a tub's energy is height, how much is speed. */
function Gauge({ x, y, height, speed }: { x: number; y: number; height: number; speed: number }) {
  return (
    <g>
      <rect x={x - 9} y={y - height} width={8} height={Math.max(0.5, height)} rx={2} fill={BEND} />
      <rect x={x + 1} y={y - speed} width={8} height={Math.max(0.5, speed)} rx={2} fill={PULL} />
    </g>
  );
}

/** A figure for each lesson of the mine, by lesson id. */
export const SPEED_FIGURES: Record<string, Figure> = {
  energie: () => {
    // A valley: the tub at the top, at the bottom, and as high as it gets on the other side.
    const road = 'M14 56C60 56 76 126 160 126C236 126 250 72 306 72';
    return (
      <Frame>
        <path d={road + 'V150H14z'} fill={GROUND} opacity="0.45" />
        <path d={road} fill="none" stroke="#3b4252" stroke-width="5" stroke-linecap="round" />
        <line x1={14} y1={56} x2={306} y2={56} stroke={INK} stroke-width="1.5" stroke-dasharray="5 5" opacity="0.35" />
        <Tub x={30} y={54} />
        <Tub x={160} y={124} />
        <Tub x={288} y={70} />
        <Gauge x={30} y={30} height={22} speed={0} />
        <Gauge x={160} y={98} height={0} speed={20} />
        <Gauge x={288} y={46} height={17} speed={0} />
        <Label x={52} y={18} color="#b87400" anchor="start" size={11}>
          hauteur
        </Label>
        <Label x={176} y={92} color={PULL} anchor="start" size={11}>
          vitesse
        </Label>
        <path d="M262 58V70" stroke={INK} stroke-width="1.5" marker-start={`url(#arrow-${INK.slice(1)})`} marker-end={`url(#arrow-${INK.slice(1)})`} />
        <Label x={256} y={68} anchor="end" size={10}>
          perdu en route
        </Label>
        <Label x={160} y={146} size={12}>
          v = √(2 × g × h)
        </Label>
      </Frame>
    );
  },
  saut: () => {
    // A flight: x = 78 + 158 t, y = 78 - 30 t + 62 t², from the lip of the ramp to the slope of the hill.
    const at = (t: number): [number, number] => [78 + 158 * t, 78 - 30 * t + 62 * t * t];
    const speed = (t: number): [number, number] => [158 * 0.21, (-30 + 124 * t) * 0.3];
    return (
      <Frame>
        <path d="M0 98H38L80 85V150H0z" fill={GROUND} opacity="0.45" />
        <path d="M0 98H38L80 85" fill="none" stroke="#3b4252" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" />
        <path d="M206 100L320 146V150H206z" fill={GROUND} opacity="0.45" />
        <path d="M206 100L320 146" fill="none" stroke="#3b4252" stroke-width="5" stroke-linecap="round" />
        <path d="M78 78Q157 63 236 110" fill="none" stroke={INK} stroke-width="1.8" stroke-dasharray="5 5" opacity="0.45" />
        <Tub x={58} y={90} angle={-17} />
        {[0.34, 0.8].map((t) => {
          const [x, y] = at(t);
          const [vx, vy] = speed(t);
          return (
            <g key={t}>
              <Tub x={x} y={y + 4} angle={(Math.atan2(vy, vx) * 180) / Math.PI} />
              <Arrow x1={x + 14} y1={y - 7} x2={x + 14 + vx} y2={y - 7} color={PULL} width={3} />
              <Arrow x1={x} y1={y + 8} x2={x} y2={y + 8 + Math.max(11, vy)} color={PUSH} width={2.5} />
            </g>
          );
        })}
        <Label x={176} y={36} color={PULL} size={11}>
          vers l’avant : toujours la même
        </Label>
        <Label x={143} y={128} color={PUSH} size={11}>
          vers le bas :
        </Label>
        <Label x={143} y={142} color={PUSH} size={11}>
          + 10 m/s par seconde
        </Label>
      </Frame>
    );
  },
  reception: () => {
    // The same arrival, 44 across and 35 down, on a level deck and on one that goes down at 1 in 2.
    const vx = 44;
    const vy = 35;
    const along = (vx * 2 + vy) / Math.sqrt(5);
    const across = (vy * 2 - vx) / Math.sqrt(5);
    return (
      <Frame>
        <Bar x1={16} y1={92} x2={142} y2={92} color="#3b4252" width={7} />
        <Support x={24} y={97} />
        <Support x={134} y={97} />
        <Arrow x1={28} y1={34} x2={28 + vx} y2={34 + vy} color={INK} width={3} />
        <Tub x={80} y={88} angle={24} />
        <Arrow x1={92} y1={82} x2={92 + vx} y2={82} color={PULL} width={3} />
        <Arrow x1={80} y1={96} x2={80} y2={94 + vy} color={PUSH} width={4.5} />
        <Label x={80} y={16} size={11}>
          sur un tablier à plat
        </Label>
        <Label x={82} y={146} color={PUSH} size={11}>
          12 m/s : 17 fois son poids
        </Label>
        <Bar x1={184} y1={58} x2={304} y2={118} color="#3b4252" width={7} />
        <Support x={192} y={67} />
        <Support x={296} y={119} />
        <Arrow x1={178} y1={16} x2={178 + vx} y2={16 + vy} color={INK} width={3} />
        <Tub x={236} y={80} angle={30} />
        <Arrow x1={250} y1={84} x2={250 + (along * 2) / Math.sqrt(5)} y2={84 + along / Math.sqrt(5)} color={PULL} width={3} />
        <Arrow x1={230} y1={86} x2={230 - (across + 4) / Math.sqrt(5)} y2={86 + ((across + 4) * 2) / Math.sqrt(5)} color={PUSH} width={2.5} />
        <Label x={250} y={16} size={11}>
          le long de sa chute
        </Label>
        <Label x={240} y={146} color={PUSH} size={11}>
          3 m/s : 4 fois son poids
        </Label>
      </Frame>
    );
  },
  chute: () => (
    <Frame>
      <Label x={160} y={14} size={11}>
        même pente, presque la même vitesse
      </Label>
      <Bar x1={22} y1={96} x2={138} y2={96} color="#3b4252" width={6} />
      <Support x={30} y={101} />
      <Support x={130} y={101} />
      <Tub x={74} y={92} loaded={false} />
      <Arrow x1={74} y1={48} x2={74} y2={66} color={LOAD} width={2.5} />
      <Arrow x1={92} y1={80} x2={122} y2={80} color={PULL} width={3} />
      <Label x={108} y={70} color={PULL} size={11}>
        43 km/h
      </Label>
      <Label x={80} y={132} color={OK} size={11}>
        330 kg : le tablier tient
      </Label>
      <Bar x1={182} y1={96} x2={232} y2={110} color="#3b4252" width={6} />
      <Bar x1={246} y1={112} x2={298} y2={96} color="#3b4252" width={6} />
      <Support x={190} y={101} />
      <Support x={290} y={101} />
      <Tub x={236} y={104} angle={7} />
      <Arrow x1={236} y1={24} x2={236} y2={74} color={LOAD} width={6} />
      <Arrow x1={254} y1={90} x2={287} y2={90} color={PULL} width={3} />
      <Label x={272} y={80} color={PULL} size={11}>
        47 km/h
      </Label>
      <Label x={240} y={140} color={PUSH} size={11}>
        1,4 t : il casse
      </Label>
    </Frame>
  ),
};
