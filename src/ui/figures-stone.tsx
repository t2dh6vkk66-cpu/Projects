import type { JSX } from 'preact';
import { GROUND, INK, LOAD, OK, PUSH, Arrow, Frame, Label, type Figure } from './figure-kit';

// The figures of the pages that the builders in stone open.

const BLOCK = '#dccdaa';
const BLOCK_EDGE = '#8c7c5e';
const ROAD = '#3b4252';

/**
 * Half a ring of stones on the page: from a springing up to a crown, along the parabola that
 * is level at the crown, as a stroke of stone draws it. `n` stones, `depth` deep.
 */
function halfRing(sx: number, sy: number, cx: number, cy: number, depth: number, n: number, key: string): JSX.Element[] {
  const at = (t: number): [number, number, number, number] => {
    // From the springing (t = 0) to the crown (t = 1); the normal points to the outside of the arch.
    const x = sx + (cx - sx) * t;
    const u = 1 - t;
    const y = cy + (sy - cy) * u * u;
    const dx = cx - sx;
    const dy = -2 * (sy - cy) * u;
    const l = Math.hypot(dx, dy);
    const side = dx > 0 ? 1 : -1;
    return [x, y, (side * dy) / l, (-side * dx) / l];
  };
  // Stones of equal length along the curve: where it is steep, a step along the span is a longer way.
  const steps = 200;
  const along = [0];
  for (let k = 1; k <= steps; k++) {
    const [ax, ay] = at((k - 1) / steps);
    const [bx, by] = at(k / steps);
    along.push(along[k - 1] + Math.hypot(bx - ax, by - ay));
  }
  const where = (share: number): number => {
    const target = share * along[steps];
    let k = 1;
    while (k < steps && along[k] < target) k++;
    return (k - 1 + (target - along[k - 1]) / (along[k] - along[k - 1])) / steps;
  };
  const stones: JSX.Element[] = [];
  for (let i = 0; i < n; i++) {
    const [x1, y1, n1x, n1y] = at(where(i / n));
    const [x2, y2, n2x, n2y] = at(where((i + 1) / n));
    const h = depth / 2;
    const d = `M${x1 + n1x * h} ${y1 + n1y * h}L${x2 + n2x * h} ${y2 + n2y * h}L${x2 - n2x * h} ${y2 - n2y * h}L${x1 - n1x * h} ${y1 - n1y * h}z`;
    stones.push(<path key={key + i} d={d} fill={BLOCK} stroke={BLOCK_EDGE} stroke-width="1.6" stroke-linejoin="round" />);
  }
  return stones;
}

/** A whole arch between two springings at the same height. */
const arch = (x1: number, x2: number, sy: number, cy: number, depth: number, n: number, key: string): JSX.Element[] => [
  ...halfRing(x1, sy, (x1 + x2) / 2, cy, depth, n, key + 'a'),
  ...halfRing(x2, sy, (x1 + x2) / 2, cy, depth, n, key + 'b'),
];

/** An upright stack of stones. */
function pier(x: number, top: number, bottom: number, width: number, n: number, key: string): JSX.Element[] {
  const stones: JSX.Element[] = [];
  const h = (bottom - top) / n;
  for (let i = 0; i < n; i++) stones.push(<rect key={key + i} x={x - width / 2} y={top + i * h} width={width} height={h} fill={BLOCK} stroke={BLOCK_EDGE} stroke-width="1.6" />);
  return stones;
}

const rock = (d: string) => <path d={d} fill={GROUND} stroke={INK} stroke-width="2" stroke-linejoin="round" />;

export const STONE_FIGURES: Record<string, Figure> = {
  // One arch, a load on its haunch, and the path of the thrust inside the stones: towards the
  // outer edge under the load, towards the inner edge on the other side.
  voute: () => (
    <Frame>
      {rock('M0 150V116h50l10 34z')}
      {rock('M320 150V116h-50l-10 34z')}
      {arch(50, 270, 124, 46, 26, 7, 'v')}
      <path d="M50 124C62 96 78 70 102 52C124 38 160 38 194 56C224 72 250 98 270 124" fill="none" stroke={INK} stroke-width="5.5" stroke-linecap="round" opacity="0.8" />
      <path d="M50 124C62 96 78 70 102 52C124 38 160 38 194 56C224 72 250 98 270 124" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" />
      <Arrow x1={98} y1={2} x2={98} y2={26} color={LOAD} />
      <Label x={110} y={14} color={LOAD} anchor="start">
        charge
      </Label>
      <Label x={160} y={106} color={PUSH}>
        chemin de la poussée
      </Label>
      <Label x={160} y={142} size={11}>
        il doit rester dans la pierre
      </Label>
    </Frame>
  ),
  // A wide, tall arch and a narrow, flat one on the same pier: they push it as hard as each other.
  poussee: () => (
    <Frame>
      {rock('M0 150V98h24l8 52z')}
      {rock('M320 150V98h-20l-8 52z')}
      <line x1={10} y1={14} x2={310} y2={14} stroke={ROAD} stroke-width="6" stroke-linecap="round" />
      {arch(24, 196, 104, 32, 14, 8, 'w')}
      {arch(196, 300, 104, 70, 14, 5, 'n')}
      {pier(196, 104, 150, 18, 4, 'p')}
      <Arrow x1={150} y1={90} x2={184} y2={90} color={OK} />
      <Arrow x1={242} y1={90} x2={208} y2={90} color={OK} />
      <Label x={110} y={78} size={11}>
        large et haute
      </Label>
      <Label x={250} y={56} size={11}>
        étroite et plate
      </Label>
      <Label x={110} y={136} color={OK} size={11}>
        même poussée
      </Label>
      <Label x={246} y={136} color={OK} size={11}>
        des deux côtés
      </Label>
    </Frame>
  ),
  // The last arch of a row, its pier, and half an arch from the rock that takes the thrust down.
  culee: () => (
    <Frame>
      {rock('M0 150V98h22l8 52z')}
      {rock('M320 150V14h-22l-4 104l-36 8l-8 24z')}
      <line x1={10} y1={14} x2={300} y2={14} stroke={ROAD} stroke-width="6" stroke-linecap="round" />
      {arch(22, 170, 104, 32, 14, 8, 'a')}
      {halfRing(256, 130, 170, 104, 14, 5, 'h')}
      {pier(170, 104, 150, 18, 4, 'p')}
      <Arrow x1={126} y1={88} x2={158} y2={88} color={PUSH} />
      <Arrow x1={196} y1={92} x2={236} y2={106} color={PUSH} />
      <Arrow x1={258} y1={132} x2={282} y2={142} color={OK} />
      <Label x={96} y={76} size={11}>
        dernière voûte
      </Label>
      <Label x={222} y={84} size={11}>
        demi-voûte
      </Label>
      <Label x={100} y={140} color={PUSH} size={11}>
        la poussée…
      </Label>
      <Label x={216} y={146} color={OK} size={11}>
        …au rocher
      </Label>
    </Frame>
  ),
};
