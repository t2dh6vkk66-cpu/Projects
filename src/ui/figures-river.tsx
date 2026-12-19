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
};
