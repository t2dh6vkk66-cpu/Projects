import { Arrow, Bar, BEND, Frame, INK, Joint, LOAD, Label, OK, PULL, PUSH, STEEL, STONE, type Figure } from './figure-kit';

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
  contrepoids: () => {
    // A bascule as a pair of scales: the leaf on one side of the axis, the counterweight on the other, each with its arm.
    const axis = 120;
    const y = 54;
    const span = (x1: number, x2: number, text: string) => (
      <g>
        <path d={`M${x1} 112H${x2}`} stroke={INK} stroke-width="1.5" marker-start={`url(#arrow-${INK.slice(1)})`} marker-end={`url(#arrow-${INK.slice(1)})`} />
        <Label x={(x1 + x2) / 2} y={125} size={10}>
          {text}
        </Label>
      </g>
    );
    return (
      <Frame>
        {/* The pier under the axis, and the piston that stands on it. */}
        <path d={`M${axis - 9} ${y + 6}h18v44h-18z`} fill={STONE} />
        <path d={`M${axis + 9} ${y + 40}L${axis + 30} ${y + 4}`} stroke={PUSH} stroke-width="4" stroke-linecap="round" />
        <Bar x1={60} y1={y} x2={292} y2={y} color="#3b4252" width={7} />
        <path d={`M60 ${y}L${axis} ${y - 22}L292 ${y - 4}`} fill="none" stroke={STEEL} stroke-width="3" stroke-linejoin="round" />
        <Joint x={axis} y={y} anchor />
        {/* The counterweight, and the weight of the leaf. */}
        <rect x={61} y={y + 6} width={22} height={20} rx={3} fill="#6b7280" stroke={INK} stroke-width="1.5" />
        <Arrow x1={72} y1={y + 30} x2={72} y2={y + 48} color={LOAD} width={4} />
        <Arrow x1={206} y1={y + 8} x2={206} y2={y + 36} color={LOAD} width={2.5} />
        <Label x={72} y={22} color={LOAD} size={11}>
          contrepoids
        </Label>
        <Label x={206} y={22} color={LOAD} size={11}>
          poids de la volée
        </Label>
        {span(72, axis, 'bras court')}
        {span(axis, 206, 'bras long')}
        <Label x={160} y={144} size={11} color={OK}>
          grand poids × bras court = petit poids × bras long
        </Label>
        <path d={`M${axis + 34} ${y - 5}a32 32 0 0 0 -7 -15`} fill="none" stroke={PULL} stroke-width="2" />
      </Frame>
    );
  },
  'demi-portee': () => {
    // One leaf across the whole gap, and two that meet in the middle: the weights, and where they act.
    const pier = (x: number, y: number) => <path d={`M${x - 9} ${y + 5}h18v22h-18z`} fill={STONE} />;
    const leaf = (x1: number, x2: number, y: number, axis: number, load: number) => (
      <g>
        <Bar x1={x1} y1={y} x2={x2} y2={y} color="#3b4252" width={7} />
        <Joint x={axis} y={y} anchor />
        <Arrow x1={(x1 + x2) / 2} y1={y + 6} x2={(x1 + x2) / 2} y2={y + 6 + load} color={LOAD} width={load > 18 ? 5 : 3} />
      </g>
    );
    return (
      <Frame>
        {pier(40, 30)}
        {pier(280, 30)}
        {leaf(40, 280, 30, 40, 30)}
        <Label x={196} y={22} color={PUSH} size={11} anchor="start">
          un vérin : effort × 4
        </Label>
        <path d="M40 66H160" stroke={INK} stroke-width="1.5" marker-start={`url(#arrow-${INK.slice(1)})`} marker-end={`url(#arrow-${INK.slice(1)})`} />
        {pier(40, 98)}
        {pier(280, 98)}
        {leaf(40, 158, 98, 40, 15)}
        {leaf(162, 280, 98, 280, 15)}
        <circle cx={160} cy={98} r={5} fill="#fff" stroke={INK} stroke-width="2" />
        <Label x={160} y={88} size={10}>
          verrou
        </Label>
        <path d="M40 126H99" stroke={INK} stroke-width="1.5" marker-start={`url(#arrow-${INK.slice(1)})`} marker-end={`url(#arrow-${INK.slice(1)})`} />
        <Label x={160} y={144} size={11} color={OK}>
          moitié du poids × moitié du bras : effort × 1 pour chaque vérin
        </Label>
      </Frame>
    );
  },
  balancier: () => {
    // A balance beam on its pylon: a short arm pulled down a little, a long arm that lifts a lot.
    const ax = 120;
    const ay = 52;
    return (
      <Frame>
        <path d={`M${ax - 16} 132L${ax - 5} ${ay}h10L${ax + 16} 132`} fill="none" stroke={STEEL} stroke-width="5" stroke-linejoin="round" />
        <path d={`M${ax - 12} 104h24M${ax - 9} 82h18`} stroke={STEEL} stroke-width="3" />
        {/* The beam, its two arms, the counterweight and the span. */}
        <Bar x1={ax - 44} y1={ay - 14} x2={ax + 150} y2={ay + 48} color="#3b4252" width={7} />
        <Joint x={ax} y={ay} anchor />
        <rect x={ax - 64} y={ay - 16} width={20} height={20} rx={3} fill="#6b7280" stroke={INK} stroke-width="1.5" />
        <path d={`M${ax + 150} ${ay + 48}V118`} stroke={INK} stroke-width="2" />
        <Bar x1={ax + 96} y1={120} x2={ax + 196} y2={120} color="#3b4252" width={7} />
        {/* The piston pulls the short arm down; the long arm goes up four times as far. */}
        <path d={`M${ax - 36} ${ay - 6}V${ay + 46}`} stroke={PUSH} stroke-width="5" stroke-linecap="round" />
        <Arrow x1={ax - 50} y1={ay + 8} x2={ax - 50} y2={ay + 30} color={PUSH} width={4} />
        <Label x={ax - 58} y={ay + 50} color={PUSH} size={11} anchor="end">
          2 m
        </Label>
        <Arrow x1={ax + 170} y1={ay + 40} x2={ax + 170} y2={ay - 34} color={OK} width={3} />
        <Label x={ax + 164} y={ay - 30} color={OK} size={11} anchor="end">
          8 m
        </Label>
        <Label x={ax - 36} y={16} size={10}>
          petit bras
        </Label>
        <Label x={ax + 84} y={ay + 6} size={10}>
          grand bras
        </Label>
        <Label x={160} y={146} size={11} color={OK}>
          course × 4, effort × 4 : le contrepoids paie la différence
        </Label>
      </Frame>
    );
  },
  treuil: () => {
    // The same load on two winches: one straight above its hook, one that stands back and pulls on a slant.
    const tower = (x: number) => (
      <g>
        <path d={`M${x} 124V26M${x + 14} 124V26`} stroke={STEEL} stroke-width="4" stroke-linecap="round" />
        <path d={`M${x} 124L${x + 14} 100L${x} 76L${x + 14} 52L${x} 26M${x} 100h14M${x} 76h14M${x} 52h14M${x} 26h14`} fill="none" stroke={STEEL} stroke-width="2.5" stroke-linejoin="round" />
      </g>
    );
    const drum = (x: number, y: number) => (
      <g>
        <circle cx={x} cy={y} r={7} fill="#e2a21b" stroke="#5b3d0a" stroke-width="2" />
        <circle cx={x} cy={y} r={2} fill="#5b3d0a" />
      </g>
    );
    const load = (x: number, y: number) => (
      <g>
        <Bar x1={x - 22} y1={y} x2={x + 22} y2={y} color="#3b4252" width={8} />
        <Arrow x1={x} y1={y + 8} x2={x} y2={y + 34} color={LOAD} width={4} />
      </g>
    );
    return (
      <Frame>
        {/* Straight: the jib carries the drum over the hook, and all of the pull lifts. */}
        {tower(22)}
        <path d="M36 26H86M36 52L86 26" fill="none" stroke={STEEL} stroke-width="3" stroke-linecap="round" />
        <path d="M86 26V86" stroke={INK} stroke-width="2" />
        {drum(86, 26)}
        {load(86, 90)}
        <Arrow x1={100} y1={84} x2={100} y2={52} color={PULL} width={4} />
        <Label x={108} y={72} color={PULL} size={11} anchor="start">
          tire 1
        </Label>
        {/* Leaning: the drum stays on the tower, and the cable pulls more to lift as much. */}
        {tower(178)}
        <path d="M192 26L262 82" stroke={INK} stroke-width="2" />
        {drum(192, 26)}
        {load(262, 90)}
        <Arrow x1={262} y1={82} x2={222} y2={50} color={PULL} width={4} />
        <path d="M262 82V50" stroke={OK} stroke-width="2.5" stroke-dasharray="4 3" />
        <path d="M262 50H224" stroke={BEND} stroke-width="2.5" stroke-dasharray="4 3" />
        <Label x={228} y={80} color={PULL} size={11} anchor="end">
          tire 1,6
        </Label>
        <Label x={268} y={68} color={OK} size={10} anchor="start">
          lève 1
        </Label>
        <Label x={256} y={42} color={BEND} size={10}>
          tire de côté
        </Label>
        <Label x={86} y={14} size={10}>
          au-dessus du crochet
        </Label>
        <Label x={250} y={14} size={10}>
          en retrait
        </Label>
        <Label x={160} y={146} size={11} color={OK}>
          même poids : le câble qui penche force davantage
        </Label>
      </Frame>
    );
  },
  manoeuvre: () => {
    // The timetable of one bridge: the road before, the bridge opening, the boat while it is wide open, the road again once it is shut.
    const row = (y: number, text: string) => (
      <g>
        <rect x={64} y={y} width={240} height={18} rx={4} fill="#e8edf3" />
        <Label x={58} y={y + 13} size={10} anchor="end">
          {text}
        </Label>
      </g>
    );
    return (
      <Frame>
        {row(22, 'pont')}
        {row(52, 'bateau')}
        {row(82, 'route')}
        <path d="M112 40L150 24H214L246 40z" fill="#14213d" />
        <rect x={158} y={54} width={48} height={14} rx={3} fill="#17839c" />
        <rect x={70} y={84} width={36} height={14} rx={3} fill="#f0682a" />
        <rect x={254} y={84} width={40} height={14} rx={3} fill="#f0682a" />
        <path d="M112 18V104M150 18V74M214 18V74M246 18V104" stroke={INK} stroke-width="1" stroke-dasharray="3 3" opacity="0.5" />
        <Label x={131} y={116} size={9}>
          s’ouvre
        </Label>
        <Label x={182} y={116} size={9} color={OK}>
          ouvert
        </Label>
        <Label x={230} y={116} size={9}>
          se ferme
        </Label>
        <Label x={184} y={142} size={11} color={OK}>
          le bateau quand c’est ouvert, la route quand c’est fermé
        </Label>
      </Frame>
    );
  },
};
