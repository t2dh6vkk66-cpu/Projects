import { BEND, GROUND, INK, PULL, Frame, Label, type Figure } from './figure-kit';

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
};
