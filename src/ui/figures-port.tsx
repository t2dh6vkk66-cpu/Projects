import { Arrow, Bar, Frame, INK, Joint, LOAD, Label, OK, PULL, PUSH, type Figure } from './figure-kit';

/** The figures of the harbour's lessons, by lesson id. */
export const PORT_FIGURES: Record<string, Figure> = {
  levier: () => {
    // A leaf on its axis, its weight at mid-length, and the same leaf held by a piston near the axis, then far from it.
    const leaf = (x: number, at: number, push: number, label: string) => (
      <g>
        <Bar x1={x} y1={64} x2={x + 120} y2={64} color="#3b4252" width={8} />
        <Joint x={x} y={64} anchor />
        <Arrow x1={x + 60} y1={70} x2={x + 60} y2={104} color={LOAD} width={4} />
        <Arrow x1={x + at} y1={64 + 14 + push} x2={x + at} y2={76} color={PUSH} width={5} />
        <path d={`M${x} 124H${x + at}`} stroke={INK} stroke-width="1.5" marker-start={`url(#arrow-${INK.slice(1)})`} marker-end={`url(#arrow-${INK.slice(1)})`} />
        <Label x={x + at / 2} y={138} size={10}>
          bras
        </Label>
        <Label x={x + at + 8} y={64 + 20 + push * 0.6} color={PUSH} anchor="start" size={11}>
          {label}
        </Label>
      </g>
    );
    return (
      <Frame>
        {leaf(20, 30, 44, 'force × 2')}
        {leaf(180, 60, 22, 'force × 1')}
        <Label x={80} y={26} color={LOAD} size={11}>
          poids
        </Label>
        <Label x={240} y={26} color={LOAD} size={11}>
          même poids
        </Label>
        <Label x={160} y={148} size={11} color={OK}>
          bras deux fois plus long : force deux fois plus petite
        </Label>
        <path d="M20 56a16 16 0 0 1 10-12" fill="none" stroke={PULL} stroke-width="2" />
      </Frame>
    );
  },
};
