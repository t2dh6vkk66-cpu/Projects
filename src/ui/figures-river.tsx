// The figures of the pages the river adds to the notebook.
import { INK, OK, PULL, PUSH, WOOD, Frame, Arrow, Bar, Joint, Label, type Figure } from './figure-kit';

const WATER = '#7cc4ea';
const FLOAT = '#f5a524';

export const RIVER_FIGURES: Record<string, Figure> = {
  houle: () => {
    // Two waves under a straight beam: the floats over the crests sit deep in the water, those over the troughs hang clear of it.
    const surface = (x: number) => 106 - 11 * Math.sin(((x - 20) / 140) * 2 * Math.PI);
    const wave = Array.from({ length: 33 }, (_, i) => `${i ? 'L' : 'M'}${i * 10} ${surface(i * 10).toFixed(1)}`).join('');
    const joints = [20, 55, 90, 125, 160, 195, 230, 265, 300];
    const floats = [55, 125, 195, 265];
    return (
      <Frame>
        <path d={`${wave}V150H0z`} fill={WATER} opacity="0.6" />
        <path d={wave} fill="none" stroke="#fff" stroke-width="2.5" />
        {floats.map((x) => (
          <g key={x}>
            <line x1={x} y1={76} x2={x} y2={86} stroke={INK} stroke-width="2" />
            <circle cx={x} cy={96} r={11} fill={FLOAT} stroke={INK} stroke-width="2.5" />
          </g>
        ))}
        {/* The part of each float that is under water, drawn again over it. */}
        <path d={`${wave}V150H0z`} fill={WATER} opacity="0.35" />
        {joints.slice(0, -1).map((x, i) => (
          <g key={x}>
            <Bar x1={x} y1={76} x2={x + 17.5} y2={52} color={WOOD} width={4} />
            <Bar x1={x + 17.5} y1={52} x2={joints[i + 1]} y2={76} color={WOOD} width={4} />
          </g>
        ))}
        {/* Over a crest the beam is bent one way, over a trough the other: its chords swap push and pull. */}
        <Bar x1={37.5} y1={52} x2={90} y2={52} color={PULL} width={5} />
        <Bar x1={90} y1={52} x2={160} y2={52} color={PUSH} width={5} />
        <Bar x1={160} y1={52} x2={230} y2={52} color={PULL} width={5} />
        <Bar x1={230} y1={52} x2={282.5} y2={52} color={PUSH} width={5} />
        <Bar x1={20} y1={76} x2={300} y2={76} color="#3b4252" width={7} />
        <Joint x={20} y={76} anchor />
        <Joint x={300} y={76} anchor />
        <Arrow x1={55} y1={140} x2={55} y2={112} color={OK} />
        <Arrow x1={195} y1={140} x2={195} y2={112} color={OK} />
        <Label x={55} y={34} size={11}>
          crête
        </Label>
        <Label x={125} y={34} size={11}>
          creux
        </Label>
        <Label x={236} y={20} size={11} color={INK}>
          la poutre ne suit que la moyenne
        </Label>
        <Label x={66} y={138} color={OK} size={11} anchor="start">
          porte plus
        </Label>
        <Label x={265} y={138} size={11}>
          ne porte plus
        </Label>
      </Frame>
    );
  },
  'charge-roulante': () => {
    // A truss over its deck, the load near the left support: in each of the two middle panels the cable
    // that comes down towards the load pulls, and the other one hangs slack.
    const xs = [30, 95, 160, 225, 290];
    const top = 46;
    const deck = 104;
    const slack = (x1: number, x2: number) => <path d={`M${x1} ${top}Q${(x1 + x2) / 2 + 10} ${(top + deck) / 2 - 4} ${x2} ${deck}`} fill="none" stroke={INK} stroke-width="2" stroke-dasharray="4 4" opacity="0.55" />;
    return (
      <Frame>
        <Bar x1={30} y1={deck} x2={95} y2={top} color={PUSH} width={5} />
        <Bar x1={95} y1={top} x2={225} y2={top} color={PUSH} width={6} />
        <Bar x1={225} y1={top} x2={290} y2={deck} color={PUSH} width={5} />
        {xs.slice(1, -1).map((x) => (
          <Bar key={x} x1={x} y1={top} x2={x} y2={deck} color={PUSH} width={4} />
        ))}
        {slack(95, 160)}
        {slack(160, 225)}
        <line x1={160} y1={top} x2={95} y2={deck} stroke={PULL} stroke-width="3" />
        <line x1={225} y1={top} x2={160} y2={deck} stroke={PULL} stroke-width="3" />
        <Bar x1={30} y1={deck} x2={290} y2={deck} color="#3b4252" width={7} />
        <Joint x={30} y={deck} anchor />
        <Joint x={290} y={deck} anchor />
        <rect x={44} y={78} width={36} height={16} rx={5} fill="#e5484d" />
        <circle cx={53} cy={96} r={5} fill={INK} />
        <circle cx={71} cy={96} r={5} fill={INK} />
        <Arrow x1={62} y1={64} x2={84} y2={64} color={INK} width={2.5} />
        <Label x={160} y={26} size={11}>
          au milieu, deux câbles en croix
        </Label>
        <line x1={70} y1={132} x2={94} y2={132} stroke={PULL} stroke-width="3" />
        <Label x={100} y={136} size={11} color={PULL} anchor="start">
          tendu
        </Label>
        <line x1={170} y1={132} x2={194} y2={132} stroke={INK} stroke-width="2" stroke-dasharray="4 4" opacity="0.55" />
        <Label x={200} y={136} size={11} anchor="start">
          détendu
        </Label>
      </Frame>
    );
  },
};
