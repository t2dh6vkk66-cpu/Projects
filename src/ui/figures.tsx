import { LOAD_STOPS, loadColor } from '../game/themes';
import { INK, PULL, PUSH, BEND, OK, LOAD, WOOD, STEEL, GROUND, STONE, Frame, Arrow, Label, Bar, Joint, Support, type Figure } from './figure-kit';
import { CANYON_FIGURES } from './figures-canyon';
import { CANAL_FIGURES, PEAKS_FIGURES, RIVER_FIGURES } from './figures-river';
import { PORT_FIGURES } from './figures-port';
import { SPEED_FIGURES } from './figures-speed';
import { STONE_FIGURES } from './figures-stone';

/** A figure for each lesson, by lesson id. A world that adds lessons keeps their figures in its own `figures-<world>.tsx`, spread in here. */
const FIGURES: Record<string, Figure> = {
  forces: () => (
    <Frame>
      <Bar x1={50} y1={84} x2={270} y2={84} color="#3b4252" width={9} />
      <Support x={58} y={90} />
      <Support x={262} y={90} />
      <rect x={110} y={52} width={56} height={22} rx={7} fill="#e5484d" />
      <circle cx={122} cy={76} r={7} fill={INK} />
      <circle cx={154} cy={76} r={7} fill={INK} />
      <Arrow x1={138} y1={8} x2={138} y2={44} color={LOAD} />
      <Label x={148} y={22} color={LOAD} anchor="start">
        poids 12 kN
      </Label>
      <Arrow x1={58} y1={146} x2={58} y2={112} color={OK} />
      <Arrow x1={262} y1={146} x2={262} y2={122} color={OK} />
      <Label x={72} y={138} color={OK} anchor="start">
        7,5 kN
      </Label>
      <Label x={248} y={138} color={OK} anchor="end">
        4,5 kN
      </Label>
    </Frame>
  ),
  flexion: () => (
    <Frame>
      <Support x={50} y={74} />
      <Support x={270} y={74} />
      <path d="M50 62Q160 102 270 62" fill="none" stroke={PUSH} stroke-width="7" stroke-linecap="round" />
      <path d="M50 70Q160 112 270 70" fill="none" stroke={PULL} stroke-width="7" stroke-linecap="round" />
      <path d="M50 66H270" stroke={INK} stroke-width="1.5" stroke-dasharray="5 5" opacity="0.4" />
      <Arrow x1={160} y1={18} x2={160} y2={66} color={LOAD} />
      <Label x={96} y={48} color={PUSH}>
        dessus comprimé
      </Label>
      <Label x={160} y={126} color={PULL}>
        dessous tendu
      </Label>
      <Label x={160} y={145} size={11}>
        portée × 2 : flèche × 8
      </Label>
    </Frame>
  ),
  triangle: () => (
    <Frame>
      <path d="M30 120V50H100V120" fill="none" stroke={INK} stroke-width="2" stroke-dasharray="5 5" opacity="0.35" />
      <Bar x1={30} y1={120} x2={62} y2={56} />
      <Bar x1={62} y1={56} x2={132} y2={56} />
      <Bar x1={132} y1={56} x2={100} y2={120} />
      <Joint x={62} y={56} />
      <Joint x={132} y={56} />
      <Joint x={30} y={120} anchor />
      <Joint x={100} y={120} anchor />
      <Arrow x1={8} y1={44} x2={44} y2={44} color={LOAD} />
      <Label x={80} y={142} color={PUSH}>
        le carré se couche
      </Label>
      <Bar x1={200} y1={120} x2={245} y2={48} />
      <Bar x1={245} y1={48} x2={290} y2={120} />
      <Bar x1={200} y1={120} x2={290} y2={120} />
      <Joint x={245} y={48} />
      <Joint x={200} y={120} anchor />
      <Joint x={290} y={120} anchor />
      <Arrow x1={190} y1={38} x2={228} y2={38} color={LOAD} />
      <Label x={245} y={142} color={OK}>
        le triangle tient
      </Label>
    </Frame>
  ),
  'traction-compression': () => (
    <Frame>
      <Bar x1={100} y1={44} x2={220} y2={44} color={PULL} width={9} />
      <Arrow x1={92} y1={44} x2={50} y2={44} color={PULL} />
      <Arrow x1={228} y1={44} x2={270} y2={44} color={PULL} />
      <Label x={160} y={26} color={PULL}>
        traction : la barre s’allonge
      </Label>
      <Bar x1={100} y1={110} x2={220} y2={110} color={PUSH} width={9} />
      <Arrow x1={50} y1={110} x2={90} y2={110} color={PUSH} />
      <Arrow x1={270} y1={110} x2={230} y2={110} color={PUSH} />
      <Label x={160} y={136} color={PUSH}>
        compression : elle se raccourcit
      </Label>
    </Frame>
  ),
  treillis: () => (
    <Frame>
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          <Bar x1={40 + i * 60} y1={104} x2={70 + i * 60} y2={52} color={i < 2 ? PUSH : PULL} width={5} />
          <Bar x1={70 + i * 60} y1={52} x2={100 + i * 60} y2={104} color={i < 2 ? PULL : PUSH} width={5} />
        </g>
      ))}
      <Bar x1={70} y1={52} x2={250} y2={52} color={PUSH} width={7} />
      <Bar x1={40} y1={104} x2={280} y2={104} color={PULL} width={7} />
      {[40, 100, 160, 220, 280].map((x) => (
        <Joint key={x} x={x} y={104} anchor={x === 40 || x === 280} />
      ))}
      {[70, 130, 190, 250].map((x) => (
        <Joint key={x} x={x} y={52} />
      ))}
      <Arrow x1={160} y1={112} x2={160} y2={140} color={LOAD} />
      <Label x={160} y={40} color={PUSH}>
        membrure haute comprimée
      </Label>
      <Label x={230} y={124} color={PULL} size={11}>
        membrure basse tendue
      </Label>
      <path d="M296 54V102" stroke={INK} stroke-width="2" marker-start={`url(#arrow-${INK.slice(1)})`} marker-end={`url(#arrow-${INK.slice(1)})`} />
      <Label x={308} y={82} size={11}>
        h
      </Label>
    </Frame>
  ),
  flambement: () => (
    <Frame>
      <Bar x1={80} y1={110} x2={80} y2={68} color={OK} width={9} />
      <Arrow x1={80} y1={30} x2={80} y2={58} color={LOAD} />
      <Support x={80} y={114} />
      <Label x={80} y={20} color={OK}>
        courte : elle tient
      </Label>
      <path d="M230 110Q260 68 230 26" fill="none" stroke={PUSH} stroke-width="7" stroke-linecap="round" />
      <path d="M230 110V26" stroke={INK} stroke-width="1.5" stroke-dasharray="5 5" opacity="0.4" />
      <Arrow x1={230} y1={4} x2={230} y2={18} color={LOAD} />
      <Support x={230} y={114} />
      <Label x={284} y={72} color={PUSH} size={11}>
        elle flambe
      </Label>
      <Label x={160} y={146} size={11}>
        longueur × 2 : résistance ÷ 4
      </Label>
    </Frame>
  ),
  materiaux: () => (
    <Frame>
      {[
        { name: 'Bois', color: WOOD, strength: 20, weight: 33, price: 31 },
        { name: 'Acier', color: STEEL, strength: 100, weight: 100, price: 94 },
        { name: 'Câble', color: INK, strength: 38, weight: 7, price: 44 },
      ].map((m, i) => (
        <g key={m.name} transform={`translate(${14 + i * 104} 0)`}>
          <Bar x1={8} y1={22} x2={84} y2={22} color={m.color} width={i === 2 ? 3 : 8} />
          <Label x={46} y={46} size={13}>
            {m.name}
          </Label>
          {[
            ['résistance', m.strength, PULL],
            ['poids', m.weight, GROUND],
            ['prix', m.price, BEND],
          ].map(([label, value, color], k) => (
            <g key={label as string}>
              <rect x={4} y={62 + k * 28} width={84} height={9} rx={4.5} fill="#e6ebf2" />
              <rect x={4} y={62 + k * 28} width={Math.max(6, ((value as number) * 84) / 100)} height={9} rx={4.5} fill={color as string} />
              <Label x={4} y={58 + k * 28} size={9.5} anchor="start">
                {label}
              </Label>
            </g>
          ))}
        </g>
      ))}
    </Frame>
  ),
  cables: () => (
    <Frame>
      <Bar x1={160} y1={128} x2={160} y2={16} color={STEEL} width={8} />
      <Bar x1={20} y1={112} x2={300} y2={112} color="#3b4252" width={8} />
      {[40, 80, 120, 200, 240, 280].map((x) => (
        <line key={x} x1={160} y1={20} x2={x} y2={110} stroke={PULL} stroke-width="2.5" />
      ))}
      <Support x={160} y={130} />
      <path d="M68 112A28 28 0 0 1 62 94" fill="none" stroke={INK} stroke-width="1.5" />
      <Label x={86} y={104} size={11}>
        angle
      </Label>
      <Arrow x1={40} y1={116} x2={40} y2={142} color={LOAD} width={3} />
      <Label x={314} y={15} color={PULL} size={12} anchor="end">
        T = P ÷ sin(angle)
      </Label>
      <Label x={314} y={29} size={10} anchor="end">
        câble plat = très tendu
      </Label>
    </Frame>
  ),
  composition: () => (
    <Frame>
      <path d="M40 112L96 40L152 62L96 134Z" fill="rgba(47, 111, 237, 0.07)" stroke={INK} stroke-width="1.5" stroke-dasharray="5 5" opacity="0.5" />
      <Arrow x1={40} y1={112} x2={92} y2={45} color={PULL} />
      <Arrow x1={40} y1={112} x2={91} y2={132} color={PULL} />
      <Arrow x1={40} y1={112} x2={145} y2={64} color={LOAD} width={5} />
      <Joint x={40} y={112} />
      <Label x={100} y={100} color={LOAD} size={11} anchor="start">
        résultante
      </Label>
      <Bar x1={236} y1={126} x2={236} y2={30} color={STEEL} width={8} />
      <Support x={236} y={128} />
      <Arrow x1={236} y1={32} x2={190} y2={78} color={PULL} width={3.5} />
      <Arrow x1={236} y1={32} x2={282} y2={78} color={PULL} width={3.5} />
      <Arrow x1={236} y1={22} x2={198} y2={22} color={OK} width={3} />
      <Arrow x1={236} y1={22} x2={274} y2={22} color={OK} width={3} />
      <Arrow x1={236} y1={40} x2={236} y2={92} color={PUSH} width={5} />
      <Joint x={236} y={32} />
      <Label x={236} y={12} color={OK} size={11}>
        s’annulent
      </Label>
      <Label x={246} y={112} color={PUSH} size={11} anchor="start">
        s’ajoutent
      </Label>
    </Frame>
  ),
  suspendu: () => (
    <Frame>
      <Bar x1={70} y1={126} x2={70} y2={24} color={STEEL} width={7} />
      <Bar x1={250} y1={126} x2={250} y2={24} color={STEEL} width={7} />
      <path d="M8 104L70 26Q160 118 250 26L312 104" fill="none" stroke={PULL} stroke-width="3.5" />
      {[90, 110, 130, 150, 170, 190, 210, 230].map((x) => {
        const t = (x - 70) / 180;
        const y = 26 + 184 * t * (1 - t);
        return <line key={x} x1={x} y1={y} x2={x} y2={104} stroke={PULL} stroke-width="1.6" />;
      })}
      <Bar x1={8} y1={106} x2={312} y2={106} color="#3b4252" width={7} />
      <Joint x={8} y={104} anchor />
      <Joint x={312} y={104} anchor />
      <Label x={160} y={18} color={PULL}>
        câble porteur
      </Label>
      <Label x={160} y={132} size={11}>
        suspentes + tablier raide
      </Label>
    </Frame>
  ),
  arc: () => (
    <Frame>
      {/* The hangers first, so that the arch and the deck pass over their ends: each joint of the arch is tied to the deck on either side. */}
      {[0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8].flatMap((t) => {
        const x = 40 + 240 * t;
        const y = 106 - 320 * t * (1 - t);
        return [-36, 36]
          .filter((lean) => x + lean > 44 && x + lean < 276)
          .map((lean) => <line key={`${t}/${lean}`} x1={x} y1={y} x2={x + lean} y2={106} stroke={PULL} stroke-width="1.6" />);
      })}
      <path d="M40 106Q160 -54 280 106" fill="none" stroke={PUSH} stroke-width="8" stroke-linecap="round" />
      <Bar x1={30} y1={108} x2={290} y2={108} color="#3b4252" width={7} />
      <Arrow x1={40} y1={110} x2={14} y2={134} color={OK} />
      <Arrow x1={280} y1={110} x2={306} y2={134} color={OK} />
      <Arrow x1={112} y1={78} x2={112} y2={100} color={LOAD} width={3.5} />
      <Label x={160} y={14} color={PUSH}>
        compression
      </Label>
      <Label x={160} y={126} color={PULL} size={11}>
        suspentes croisées
      </Label>
      <Label x={160} y={143} color={OK} size={11}>
        l’arc pousse sur ses appuis
      </Label>
    </Frame>
  ),
  ...STONE_FIGURES,
  'porte-a-faux': () => (
    <Frame>
      <rect x={0} y={0} width={46} height={150} fill={GROUND} opacity="0.55" />
      <Bar x1={46} y1={98} x2={250} y2={98} color="#3b4252" width={8} />
      <line x1={46} y1={26} x2={250} y2={96} stroke={PULL} stroke-width="3" />
      <Bar x1={46} y1={132} x2={150} y2={100} color={PUSH} width={5} />
      <Joint x={46} y={26} anchor />
      <Joint x={46} y={98} anchor />
      <Joint x={46} y={132} anchor />
      <Arrow x1={250} y1={104} x2={250} y2={140} color={LOAD} />
      <path d="M52 114H246" stroke={INK} stroke-width="1.5" marker-start={`url(#arrow-${INK.slice(1)})`} marker-end={`url(#arrow-${INK.slice(1)})`} />
      <Label x={196} y={128} size={11}>
        bras de levier
      </Label>
      <Label x={196} y={40} color={INK} size={12}>
        moment = force × distance
      </Label>
    </Frame>
  ),
  archimede: () => (
    <Frame>
      <rect x={0} y={78} width={320} height={72} fill="#7cc4ea" opacity="0.6" />
      <path d="M0 78Q20 72 40 78T80 78T120 78T160 78T200 78T240 78T280 78T320 78" fill="none" stroke="#fff" stroke-width="2.5" />
      {/* Each float is at rest: the water pushes up exactly as hard as the load pulls down. */}
      <circle cx={100} cy={70} r={30} fill="#f5a524" stroke={INK} stroke-width="2.5" />
      <Arrow x1={100} y1={64} x2={100} y2={34} color={OK} />
      <Arrow x1={100} y1={76} x2={100} y2={106} color={LOAD} />
      <Label x={112} y={32} color={OK} anchor="start">
        poussée
      </Label>
      <Label x={112} y={112} color={LOAD} anchor="start">
        poids
      </Label>
      <circle cx={226} cy={88} r={30} fill="#f5a524" stroke={INK} stroke-width="2.5" />
      <Arrow x1={226} y1={82} x2={226} y2={36} color={OK} />
      <Arrow x1={226} y1={94} x2={226} y2={140} color={LOAD} />
      <Label x={100} y={142} size={11}>
        peu chargé
      </Label>
      <Label x={240} y={136} size={11} anchor="start">
        très chargé
      </Label>
    </Frame>
  ),
  ...RIVER_FIGURES,
  vent: () => (
    <Frame>
      {[22, 46, 70, 94].map((y, i) => (
        <path key={y} d={`M${10 + i * 6} ${y}h${44 - i * 4}`} stroke="#8fb3d9" stroke-width="3" stroke-linecap="round" />
      ))}
      <Arrow x1={70} y1={52} x2={120} y2={52} color={LOAD} />
      <Bar x1={160} y1={126} x2={176} y2={18} color={STEEL} width={8} />
      <path d="M160 126V18" stroke={INK} stroke-width="1.5" stroke-dasharray="5 5" opacity="0.35" />
      <line x1={176} y1={20} x2={70} y2={126} stroke={PULL} stroke-width="3" />
      <line x1={176} y1={20} x2={262} y2={126} stroke={INK} stroke-width="2" stroke-dasharray="3 4" opacity="0.5" />
      <Joint x={70} y={126} anchor />
      <Joint x={262} y={126} anchor />
      <Joint x={160} y={126} anchor />
      <Label x={96} y={84} color={PULL} size={11} anchor="end">
        hauban tendu
      </Label>
      <Label x={236} y={70} size={11} anchor="start">
        détendu
      </Label>
      <Label x={236} y={22} color={LOAD} size={12}>
        vitesse × 2
      </Label>
      <Label x={236} y={38} color={LOAD} size={12}>
        = force × 4
      </Label>
    </Frame>
  ),
  'charge-repartie': () => (
    <Frame>
      <Bar x1={20} y1={64} x2={140} y2={64} color="#3b4252" width={8} />
      <Support x={28} y={70} />
      <Support x={132} y={70} />
      <Arrow x1={80} y1={16} x2={80} y2={54} color={LOAD} width={5} />
      <Label x={80} y={12} color={LOAD} size={11}>
        charge ponctuelle
      </Label>
      <path d="M28 98L80 126L132 98" fill="rgba(245, 165, 36, 0.25)" stroke={BEND} stroke-width="3" stroke-linejoin="round" />
      <path d="M28 98H132" stroke={INK} stroke-width="1.5" opacity="0.4" />
      <Bar x1={180} y1={64} x2={300} y2={64} color="#3b4252" width={8} />
      <rect x={184} y={50} width={112} height={9} rx={4} fill="#eef3f8" stroke="#b9c6d6" stroke-width="1.5" />
      <Support x={188} y={70} />
      <Support x={292} y={70} />
      {[196, 214, 232, 250, 268, 286].map((x) => (
        <Arrow key={x} x1={x} y1={24} x2={x} y2={44} color={LOAD} width={2.5} />
      ))}
      <Label x={240} y={12} color={LOAD} size={11}>
        charge répartie
      </Label>
      <path d="M188 98Q240 126 292 98" fill="rgba(245, 165, 36, 0.25)" stroke={BEND} stroke-width="3" />
      <path d="M188 98H292" stroke={INK} stroke-width="1.5" opacity="0.4" />
      <Label x={160} y={146} color="#b87400" size={11}>
        effort de flexion le long de la travée
      </Label>
    </Frame>
  ),
  ...PEAKS_FIGURES,
  vitesse: () => (
    <Frame>
      <path d="M8 86C40 86 52 118 86 118C120 118 132 86 160 86C190 86 200 58 234 58C268 58 280 86 312 86V150H8z" fill={GROUND} opacity="0.45" />
      <path d="M8 86C40 86 52 118 86 118C120 118 132 86 160 86C190 86 200 58 234 58C268 58 280 86 312 86" fill="none" stroke="#3b4252" stroke-width="7" stroke-linecap="round" />
      {[
        [86, 118],
        [234, 58],
      ].map(([x, y]) => (
        <g key={x}>
          <rect x={x - 22} y={y - 30} width={44} height={17} rx={5} fill="#e5484d" />
          <circle cx={x - 12} cy={y - 11} r={6} fill={INK} />
          <circle cx={x + 12} cy={y - 11} r={6} fill={INK} />
        </g>
      ))}
      <Arrow x1={86} y1={20} x2={86} y2={78} color={LOAD} width={7} />
      <Arrow x1={234} y1={6} x2={234} y2={20} color={LOAD} width={3} />
      <Label x={100} y={34} color={LOAD} anchor="start">
        plus lourd
      </Label>
      <Label x={100} y={50} color={LOAD} anchor="start" size={11}>
        g + v²/R
      </Label>
      <Label x={248} y={16} color={LOAD} anchor="start">
        plus léger
      </Label>
      <Label x={86} y={140} size={11}>
        creux
      </Label>
      <Label x={234} y={102} size={11}>
        bosse
      </Label>
    </Frame>
  ),
  diagnostic: () => {
    // A small truss under a load at mid-span, every piece in the colour of what it carries.
    const top = [40, 100, 160, 220, 280];
    const low = [70, 130, 190, 250];
    const pieces: [number, number, number, number, number][] = [];
    [0.22, 0.48, 0.48, 0.22].forEach((u, i) => pieces.push([top[i], 44, top[i + 1], 44, u]));
    [0.3, 0.28, 0.5, 0.46, 0.46, 0.5, 0.28, 0.3].forEach((u, i) => {
      const k = i >> 1;
      pieces.push(i % 2 ? [low[k], 92, top[k + 1], 44, u] : [top[k], 44, low[k], 92, u]);
    });
    [0.62, 0.97, 0.62].forEach((u, i) => pieces.push([low[i], 92, low[i + 1], 92, u]));
    return (
      <Frame>
        <defs>
          <linearGradient id="load-scale">
            {LOAD_STOPS.map(([at, r, g, b]) => (
              <stop key={at} offset={at} stop-color={`rgb(${r}, ${g}, ${b})`} />
            ))}
          </linearGradient>
        </defs>
        <Support x={40} y={50} />
        <Support x={280} y={50} />
        {pieces.map(([x1, y1, x2, y2, u], i) => (
          <g key={i}>
            <Bar x1={x1} y1={y1} x2={x2} y2={y2} color={INK} width={9} />
            <Bar x1={x1} y1={y1} x2={x2} y2={y2} color={loadColor(u)} width={5.5} />
          </g>
        ))}
        {top.map((x) => (
          <Joint key={x} x={x} y={44} anchor={x === 40 || x === 280} />
        ))}
        {low.map((x) => (
          <Joint key={x} x={x} y={92} />
        ))}
        <Arrow x1={160} y1={6} x2={160} y2={32} color={LOAD} width={5} />
        <rect x={70} y={118} width={180} height={9} rx={4.5} fill="url(#load-scale)" stroke={INK} stroke-width="1.5" />
        <Label x={64} y={127} anchor="end" size={11} color="#1f8a4c">
          à l’aise
        </Label>
        <Label x={256} y={127} anchor="start" size={11} color={PUSH}>
          à la limite
        </Label>
        <Label x={160} y={145} size={11}>
          la charge de chaque pièce
        </Label>
      </Frame>
    );
  },
  ...CANYON_FIGURES,
  superposition: () => {
    // Two lorries meeting at mid-span: what each one asks of the beam, and the sum.
    const lorry = (x: number, dir: 1 | -1, color: string) => (
      <g transform={`translate(${x} 0) scale(${dir} 1)`}>
        <rect x={-30} y={18} width={40} height={24} rx={3} fill="#eef1f6" stroke={INK} stroke-width="2" />
        <path d="M12 24h12l8 9v9H12z" fill={color} stroke={INK} stroke-width="2" stroke-linejoin="round" />
        <circle cx={-18} cy={44} r={6} fill={INK} />
        <circle cx={20} cy={44} r={6} fill={INK} />
      </g>
    );
    return (
      <Frame>
        <Bar x1={30} y1={54} x2={290} y2={54} color="#3b4252" width={8} />
        <Support x={36} y={60} />
        <Support x={284} y={60} />
        {lorry(122, 1, PULL)}
        {lorry(198, -1, BEND)}
        <path d="M36 138L160 110L284 138z" fill={PULL} opacity="0.75" />
        <path d="M36 138L160 110L284 138L160 82z" fill={BEND} opacity="0.8" />
        <path d="M36 138L160 82L284 138" fill="none" stroke={PUSH} stroke-width="3" stroke-linejoin="round" />
        <line x1={36} y1={138} x2={284} y2={138} stroke={INK} stroke-width="2" />
        <Label x={292} y={128} anchor="start" size={11} color={PULL}>
          1
        </Label>
        <Label x={292} y={104} anchor="start" size={11} color="#b87400">
          + 1
        </Label>
        <Label x={160} y={76} color={PUSH} size={11}>
          la somme
        </Label>
        <Label x={28} y={112} anchor="start" size={10}>
          effort dans
        </Label>
        <Label x={28} y={124} anchor="start" size={10}>
          la membrure
        </Label>
      </Frame>
    );
  },
  tranchant: () => {
    // A truss on two supports: each piece as thick as it works. Diagonals near the supports, chords in the middle.
    const xs = [40, 80, 120, 160, 200, 240, 280];
    const web = [7, 5, 2.5, 2.5, 5, 7];
    const top = [2.5, 5, 7, 5, 2.5];
    const bottom = [2.5, 4.5, 6.5, 6.5, 4.5, 2.5];
    return (
      <Frame>
        {web.map((w, i) => (
          <Bar key={'w' + i} x1={i < 3 ? xs[i] : xs[i + 1]} y1={100} x2={i < 3 ? xs[i] + 20 : xs[i + 1] - 20} y2={56} color={w > 6 ? PUSH : w > 4 ? '#f08c3a' : OK} width={w} />
        ))}
        {web.map((w, i) => (
          <Bar key={'v' + i} x1={i < 3 ? xs[i] + 20 : xs[i + 1] - 20} y1={56} x2={i < 3 ? xs[i + 1] : xs[i]} y2={100} color={w > 6 ? '#f08c3a' : w > 4 ? OK : OK} width={Math.max(2.5, w - 1.5)} />
        ))}
        {top.map((w, i) => (
          <Bar key={'t' + i} x1={xs[i] + 20} y1={56} x2={xs[i + 1] + 20} y2={56} color={w > 6 ? PUSH : w > 4 ? '#f08c3a' : OK} width={w} />
        ))}
        {bottom.map((w, i) => (
          <Bar key={'b' + i} x1={xs[i]} y1={100} x2={xs[i + 1]} y2={100} color={w > 6 ? PUSH : w > 4 ? '#f08c3a' : OK} width={w} />
        ))}
        <Support x={40} y={106} />
        <Support x={280} y={106} />
        <Arrow x1={160} y1={14} x2={160} y2={44} color={LOAD} />
        <Label x={22} y={26} color={PUSH} size={11} anchor="start">
          diagonales :
        </Label>
        <Label x={22} y={40} color={PUSH} size={11} anchor="start">
          près des appuis
        </Label>
        <Label x={160} y={126} color={PUSH} size={11}>
          membrures : au milieu
        </Label>
        <Label x={160} y={146} size={11}>
          chaque pièce est dessinée aussi épaisse qu’elle travaille
        </Label>
      </Frame>
    );
  },
  profil: () => {
    // A road that goes down, turns level, climbs, and goes over a crest: what a lorry weighs at the dip and at the top.
    const road = 'M10 50L90 96L150 96L230 50L310 74';
    const lorry = (x: number, y: number, angle: number) => (
      <g transform={`translate(${x} ${y}) rotate(${angle})`}>
        <rect x={-17} y={-19} width={34} height={13} rx={3} fill="#3b82f6" stroke="#1e3a8a" stroke-width="1.5" />
        <circle cx={-10} cy={-4} r={4} fill={INK} />
        <circle cx={10} cy={-4} r={4} fill={INK} />
      </g>
    );
    return (
      <Frame>
        <path d={road} fill="none" stroke="#3b4252" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" />
        {lorry(106, 94, 0)}
        {lorry(228, 47, 8)}
        <Arrow x1={106} y1={104} x2={106} y2={146} color={PUSH} width={6} />
        <Arrow x1={228} y1={58} x2={228} y2={78} color={OK} width={3} />
        <Label x={118} y={132} color={PUSH} anchor="start" size={11}>
          au creux : une fois et demie son poids
        </Label>
        <Label x={238} y={30} color="#1f8a4c" size={11}>
          à la bosse : la moitié
        </Label>
      </Frame>
    );
  },
  pente: () => {
    // A bus on a ramp: its weight, and the two parts of it, drawn to scale: across the road, and down the slope.
    const a = Math.atan2(70, 200);
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    // A point `d` along the ramp from its foot and `up` above it, on the screen.
    const at = (d: number, up = 0): [number, number] => [60 + d * cos - up * sin, 122 - d * sin - up * cos];
    const [bx, by] = at(142);
    const [cx, cy] = at(142, 18);
    const w = 54;
    return (
      <Frame>
        <Bar x1={60} y1={122} x2={260} y2={52} color="#3b4252" width={8} />
        <Support x={64} y={127} />
        <Support x={256} y={57} />
        <g transform={`rotate(${(-a * 180) / Math.PI} ${bx} ${by})`}>
          <rect x={bx - 34} y={by - 32} width={68} height={22} rx={6} fill="#f7b733" stroke="#a8740f" stroke-width="2" />
          <circle cx={bx - 22} cy={by - 9} r={6} fill={INK} />
          <circle cx={bx + 22} cy={by - 9} r={6} fill={INK} />
        </g>
        {/* The parallelogram of forces: the weight is the diagonal. */}
        <path d={`M${cx - w * sin * cos} ${cy + w * sin * sin}L${cx} ${cy + w}L${cx + w * cos * sin} ${cy + w * cos * cos}`} fill="none" stroke={INK} stroke-width="1.2" stroke-dasharray="3 3" opacity="0.5" />
        <Arrow x1={cx} y1={cy} x2={cx + w * cos * sin} y2={cy + w * cos * cos} color={OK} width={3} />
        <Arrow x1={cx} y1={cy} x2={cx - w * sin * cos} y2={cy + w * sin * sin} color={PUSH} width={3} />
        <Arrow x1={cx} y1={cy} x2={cx} y2={cy + w} color={LOAD} width={5} />
        <Label x={cx - 9} y={cy + w} color={LOAD} anchor="end">
          poids
        </Label>
        <Label x={cx + w * cos * sin + 8} y={cy + w * cos * cos + 8} color="#1f8a4c" anchor="start" size={11}>
          appuie sur la route
        </Label>
        <Label x={bx - 46} y={by - 36} color={PUSH} anchor="end" size={11}>
          tire vers le bas
        </Label>
        <Label x={160} y={146} size={11}>
          plus la pente est forte, plus la part rouge grandit
        </Label>
      </Frame>
    );
  },
  ...CANAL_FIGURES,
  piles: () => (
    <Frame>
      {[60, 160, 260].map((x) => (
        <g key={x}>
          <Bar x1={x - 34} y1={30} x2={x + 34} y2={30} color="#3b4252" width={8} />
          <Arrow x1={x} y1={4} x2={x} y2={22} color={LOAD} width={4} />
          <line x1={x - 36} y1={128} x2={x + 36} y2={128} stroke={GROUND} stroke-width="5" stroke-linecap="round" />
        </g>
      ))}
      {/* One file of bars: it folds at its joints. */}
      <path d="M60 128L74 97L46 66L60 34" fill="none" stroke={PUSH} stroke-width="6" stroke-linecap="round" stroke-linejoin="round" />
      <Joint x={60} y={128} anchor />
      <Joint x={74} y={97} />
      <Joint x={46} y={66} />
      <Label x={60} y={146} size={11} color={PUSH}>
        une file : plie
      </Label>
      {/* Two legs and their rungs: a ladder, which lies down. */}
      {[0, 1, 2].map((k) => (
        <g key={k}>
          <Bar x1={146 + k * 7} y1={128 - k * 31} x2={153 + k * 7} y2={97 - k * 31} color={PUSH} width={5} />
          <Bar x1={174 + k * 7} y1={128 - k * 31} x2={181 + k * 7} y2={97 - k * 31} color={PUSH} width={5} />
          {k > 0 && <Bar x1={146 + k * 7} y1={128 - k * 31} x2={174 + k * 7} y2={128 - k * 31} color={STEEL} width={4} />}
        </g>
      ))}
      <Joint x={146} y={128} anchor />
      <Joint x={174} y={128} anchor />
      <Label x={160} y={146} size={11} color={PUSH}>
        une échelle : se couche
      </Label>
      {/* Two ties crossed in every panel: a tower. */}
      {[0, 1, 2].map((k) => (
        <g key={k}>
          <Bar x1={246} y1={128 - k * 31} x2={274} y2={97 - k * 31} color={PULL} width={2.5} />
          <Bar x1={274} y1={128 - k * 31} x2={246} y2={97 - k * 31} color={PULL} width={2.5} />
          {k > 0 && <Bar x1={246} y1={128 - k * 31} x2={274} y2={128 - k * 31} color={STEEL} width={4} />}
        </g>
      ))}
      <Bar x1={246} y1={128} x2={246} y2={34} color={STEEL} width={6} />
      <Bar x1={274} y1={128} x2={274} y2={34} color={STEEL} width={6} />
      <Joint x={246} y={128} anchor />
      <Joint x={274} y={128} anchor />
      <Label x={260} y={146} size={11} color="#1f8a4c">
        en croix : tient
      </Label>
    </Frame>
  ),
  train: () => (
    <Frame>
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <rect x={46 + i * 78} y={8} width={72} height={20} rx={5} fill="#e9efe9" stroke="#1f5f49" stroke-width="2" />
          <rect x={48 + i * 78} y={21} width={68} height={6} fill="#2f8f6b" />
          <circle cx={58 + i * 78} cy={31} r={4} fill={INK} />
          <circle cx={106 + i * 78} cy={31} r={4} fill={INK} />
        </g>
      ))}
      {/* The beam as it bends, much exaggerated: hollow in each span, arched over the heads of the two piers. */}
      <path d="M14 52Q42 62 70 50Q95 44 120 50Q160 72 200 50Q225 44 250 50Q278 62 306 52" fill="none" stroke="#3b4252" stroke-width="10" stroke-linecap="round" />
      {/* Where it is pulled between the two heads of a pier. */}
      <path d="M74 49Q95 44 116 49" fill="none" stroke={PULL} stroke-width="4" stroke-linecap="round" />
      <path d="M204 49Q225 44 246 49" fill="none" stroke={PULL} stroke-width="4" stroke-linecap="round" />
      {/* Where it arches its back: over each head. */}
      {[70, 120, 200, 250].map((x) => (
        <circle key={x} cx={x} cy={50} r={7} fill="none" stroke={BEND} stroke-width="3" />
      ))}
      {/* The two piers in V: their arms push. Between them, a street where nothing can be founded. */}
      <rect x={126} y={104} width={68} height={8} fill={GROUND} opacity="0.45" />
      {[95, 225].map((x) => (
        <g key={x}>
          <Bar x1={x} y1={108} x2={x - 25} y2={56} color={PUSH} width={5} />
          <Bar x1={x} y1={108} x2={x + 25} y2={56} color={PUSH} width={5} />
          <line x1={x - 24} y1={112} x2={x + 24} y2={112} stroke={GROUND} stroke-width="5" stroke-linecap="round" />
          <Joint x={x} y={108} anchor />
        </g>
      ))}
      <Label x={160} y={98} size={10}>
        rue : pas de fondation
      </Label>
      <Label x={78} y={130} color={PUSH} size={11}>
        les bras poussent
      </Label>
      <Label x={238} y={130} color={PULL} size={11}>
        entre leurs têtes : tirée
      </Label>
      <Label x={160} y={145} color={BEND} size={11}>
        sous la rame : cambrée sur chaque appui
      </Label>
    </Frame>
  ),
  descente: () => {
    // The joints of the two decks, a quay at each end and a pier under the middle; each joint of the road hangs from the joint of the track next to it on the side of the nearer support.
    const ties: [number, number, number][] = [
      [56, 30, 4],
      [82, 56, 2.5],
      [108, 134, 2.5],
      [134, 160, 4],
      [186, 160, 4],
      [212, 186, 2.5],
      [238, 264, 2.5],
      [264, 290, 4],
    ];
    return (
      <Frame>
        <rect x={14} y={30} width={16} height={108} fill={GROUND} opacity="0.7" />
        <rect x={290} y={30} width={16} height={108} fill={GROUND} opacity="0.7" />
        <rect x={150} y={98} width={20} height={40} fill={GROUND} stroke={INK} stroke-width="2" />
        {ties.map(([foot, top, width]) => (
          <Bar key={foot} x1={foot} y1={94} x2={top} y2={34} color={PULL} width={width} />
        ))}
        {[56, 82, 108, 134, 186, 212, 238, 264].map((x) => (
          <Bar key={x} x1={x} y1={38} x2={x} y2={90} color={PUSH} width={x === 82 || x === 108 || x === 212 || x === 238 ? 2.5 : 3.5} />
        ))}
        {/* The post that stands on the pier receives half a span from either side. */}
        <Bar x1={160} y1={38} x2={160} y2={90} color={PUSH} width={7} />
        <Bar x1={30} y1={34} x2={290} y2={34} color="#3b4252" width={7} />
        <Bar x1={30} y1={94} x2={290} y2={94} color="#3b4252" width={7} />
        <rect x={62} y={14} width={84} height={16} rx={5} fill="#e9efe9" stroke="#1f5f49" stroke-width="2" />
        <rect x={196} y={80} width={26} height={11} rx={4} fill="#e5484d" />
        <Arrow x1={160} y1={104} x2={160} y2={128} color={LOAD} width={5} />
        <Label x={232} y={24} size={10}>
          voie
        </Label>
        <Label x={262} y={84} size={10}>
          route
        </Label>
        <Label x={92} y={118} size={11} color={PULL}>
          les câbles tirent
        </Label>
        <Label x={232} y={118} size={11} color={PUSH}>
          les poteaux poussent
        </Label>
        <Label x={160} y={148} size={11} color={LOAD}>
          de câble en poteau, le poids gagne la pile
        </Label>
      </Frame>
    );
  },
  ...PORT_FIGURES,
  securite: () => (
    <Frame>
      <rect x={20} y={56} width={130} height={26} rx={8} fill={OK} />
      <rect x={150} y={56} width={100} height={26} fill={BEND} />
      <rect x={250} y={56} width={50} height={26} rx={8} fill={PUSH} />
      <Label x={85} y={74} color="#fff">
        réserve
      </Label>
      <Label x={200} y={74} color="#fff">
        limite
      </Label>
      <Label x={275} y={74} color="#fff" size={10}>
        rupture
      </Label>
      <path d="M118 46l8-14h-16z" fill={INK} />
      <Label x={118} y={24}>
        un vrai pont
      </Label>
      <path d="M244 92l8 14h-16z" fill={INK} />
      <Label x={244} y={124}>
        pont « économe »
      </Label>
      <Label x={20} y={102} size={10} anchor="start">
        0 %
      </Label>
      <Label x={250} y={48} size={10}>
        100 %
      </Label>
    </Frame>
  ),
  pesanteur: () => (
    <Frame>
      <circle cx={84} cy={170} r={84} fill="#5fa8e0" />
      <circle cx={240} cy={160} r={56} fill="#c9ccd4" />
      {[84, 240].map((x) => (
        <g key={x}>
          <rect x={x - 22} y={x === 84 ? 62 : 82} width={44} height={18} rx={5} fill="#2f6fed" />
          <circle cx={x - 12} cy={x === 84 ? 82 : 102} r={5} fill={INK} />
          <circle cx={x + 12} cy={x === 84 ? 82 : 102} r={5} fill={INK} />
        </g>
      ))}
      <Arrow x1={84} y1={8} x2={84} y2={54} color={LOAD} width={5} />
      <Arrow x1={240} y1={62} x2={240} y2={76} color={LOAD} width={5} />
      <Label x={96} y={24} color={LOAD} anchor="start">
        98 kN
      </Label>
      <Label x={260} y={60} color={LOAD} anchor="start">
        16 kN
      </Label>
      <Label x={84} y={140} color="#fff">
        Terre
      </Label>
      <Label x={240} y={140}>
        Lune
      </Label>
      <Label x={162} y={40} size={11}>
        même masse : 10 t
      </Label>
    </Frame>
  ),
  // Three spans on the same piers under the same shaking: the one whose own rhythm is the ground's
  // swings further at each push; the quicker one and the slower one hardly move.
  seisme: () => (
    <Frame>
      <rect x={12} y={112} width={296} height={12} rx={4} fill={GROUND} />
      {[20, 113, 230, 300].map((x) => (
        <rect key={x} x={x - 5} y={54} width={10} height={60} rx={2} fill={STONE} stroke={INK} stroke-width="1.5" />
      ))}
      <path d="M112 138H62" stroke={PUSH} stroke-width="3" marker-end={`url(#arrow-${PUSH.slice(1)})`} stroke-linecap="round" />
      <path d="M208 138H258" stroke={PUSH} stroke-width="3" marker-end={`url(#arrow-${PUSH.slice(1)})`} stroke-linecap="round" />
      <Label x={160} y={142} color={PUSH} size={11}>
        le sol tremble
      </Label>
      <path d="M25 54H108" stroke={INK} stroke-width="1.5" stroke-dasharray="4 4" opacity="0.45" />
      <path d="M25 54Q66 96 108 54" fill="none" stroke={PUSH} stroke-width="6" stroke-linecap="round" />
      <path d="M25 54Q66 30 108 54" fill="none" stroke={PUSH} stroke-width="2" stroke-dasharray="1 5" stroke-linecap="round" opacity="0.7" />
      <path d="M66 58V72" stroke={INK} stroke-width="1.5" marker-start={`url(#arrow-${INK.slice(1)})`} marker-end={`url(#arrow-${INK.slice(1)})`} />
      <Label x={66} y={92} color={PUSH} size={11}>
        24 m :
      </Label>
      <Label x={66} y={106} color={PUSH} size={11}>
        à son rythme
      </Label>
      <path d="M118 54Q171 62 225 54" fill="none" stroke={OK} stroke-width="6" stroke-linecap="round" />
      <Label x={171} y={82} color={OK} size={11}>
        30 m : plus lente
      </Label>
      <path d="M235 54H295" fill="none" stroke={OK} stroke-width="6" stroke-linecap="round" />
      <Label x={265} y={82} color={OK} size={11}>
        18 m :
      </Label>
      <Label x={265} y={96} color={OK} size={11}>
        plus vive
      </Label>
      <Label x={160} y={22} size={11}>
        la même secousse, trois rythmes
      </Label>
      <Label x={160} y={38} size={10} color="#5b6478">
        la résonance n’en déchire qu’une
      </Label>
    </Frame>
  ),
  ...SPEED_FIGURES,
  choc: () => (
    <Frame>
      <Bar x1={24} y1={92} x2={136} y2={92} color="#3b4252" width={8} />
      <Support x={30} y={97} />
      <Support x={130} y={97} />
      <circle cx={80} cy={77} r={10} fill={STONE} stroke={INK} stroke-width="2.5" />
      <Arrow x1={80} y1={44} x2={80} y2={58} color={LOAD} width={3} />
      <Label x={80} y={132} size={11}>
        posé : 1,9 kN
      </Label>
      <Label x={80} y={146} size={10} color="#5b6478">
        son poids, rien de plus
      </Label>
      <Bar x1={184} y1={92} x2={296} y2={92} color="#3b4252" width={8} />
      <Support x={190} y={97} />
      <Support x={290} y={97} />
      <path d="M208 20L217 46M196 28L205 54" stroke={GROUND} stroke-width="3" stroke-linecap="round" />
      <circle cx={240} cy={77} r={10} fill={STONE} stroke={INK} stroke-width="2.5" />
      <Arrow x1={240} y1={8} x2={240} y2={50} color={PUSH} width={5} />
      <Label x={246} y={132} size={11} color={PUSH}>
        lancé à 15 m/s : 140 kN
      </Label>
      <Label x={246} y={146} size={10} color="#5b6478">
        pendant 0,02 s
      </Label>
    </Frame>
  ),
  amortir: () => (
    <Frame>
      <path d="M20 40L85 49L150 40" fill="none" stroke="#2b303b" stroke-width="3.5" stroke-linejoin="round" />
      <Joint x={20} y={40} anchor />
      <Joint x={150} y={40} anchor />
      <circle cx={85} cy={39} r={9} fill={STONE} stroke={INK} stroke-width="2.5" />
      <Arrow x1={72} y1={60} x2={26} y2={54} color={PULL} width={5} />
      <Arrow x1={98} y1={60} x2={144} y2={54} color={PULL} width={5} />
      <Arrow x1={85} y1={62} x2={85} y2={76} color={LOAD} width={3} />
      <Label x={85} y={98} size={11} color={PULL}>
        presque droit : il tire 4 fois
      </Label>
      <Label x={85} y={112} size={11} color={PULL}>
        la charge
      </Label>
      <path d="M180 26L240 76L300 26" fill="none" stroke="#2b303b" stroke-width="3.5" stroke-linejoin="round" />
      <Joint x={180} y={26} anchor />
      <Joint x={300} y={26} anchor />
      <circle cx={240} cy={66} r={9} fill={STONE} stroke={INK} stroke-width="2.5" />
      <Arrow x1={226} y1={80} x2={212} y2={68} color={PULL} width={3} />
      <Arrow x1={254} y1={80} x2={268} y2={68} color={PULL} width={3} />
      <Arrow x1={240} y1={88} x2={240} y2={102} color={LOAD} width={3} />
      <Label x={240} y={124} size={11} color="#1f8a4c">
        bien creusé : moins que la charge
      </Label>
    </Frame>
  ),
  redondance: () => (
    <Frame>
      {[0, 160].map((dx) => (
        <g key={dx}>
          <Bar x1={dx + 22} y1={84} x2={dx + 138} y2={84} color="#3b4252" width={7} />
          <Bar x1={dx + 80} y1={84} x2={dx + 48} y2={118} color={dx ? OK : WOOD} width={dx ? 6 : 5} />
          <Bar x1={dx + 80} y1={84} x2={dx + 112} y2={118} color={dx ? OK : WOOD} width={dx ? 6 : 5} />
          <Bar x1={dx + 22} y1={84} x2={dx + 48} y2={118} color={WOOD} width={4} />
          <Bar x1={dx + 138} y1={84} x2={dx + 112} y2={118} color={WOOD} width={4} />
          <Bar x1={dx + 48} y1={118} x2={dx + 112} y2={118} color={WOOD} width={4} />
          <Joint x={dx + 22} y={84} anchor />
          <Joint x={dx + 138} y={84} anchor />
          <Joint x={dx + 48} y={118} />
          <Joint x={dx + 112} y={118} />
          <Joint x={dx + 124} y={18} anchor />
          <Arrow x1={dx + 80} y1={48} x2={dx + 80} y2={72} color={LOAD} width={4} />
        </g>
      ))}
      <line x1={80} y1={84} x2={124} y2={18} stroke="#2b303b" stroke-width="3.5" stroke-linecap="round" />
      <Joint x={80} y={84} />
      <line x1={240} y1={84} x2={258} y2={57} stroke="#2b303b" stroke-width="3.5" stroke-linecap="round" stroke-dasharray="5 6" opacity="0.45" />
      <line x1={270} y1={39} x2={284} y2={18} stroke="#2b303b" stroke-width="3.5" stroke-linecap="round" stroke-dasharray="5 6" opacity="0.45" />
      <path d="M256 40l16 14M272 40l-16 14" stroke={PUSH} stroke-width="3.5" stroke-linecap="round" />
      <Joint x={240} y={84} />
      <Label x={80} y={142} size={11}>
        deux chemins : chacun sa part
      </Label>
      <Label x={240} y={142} size={11} color="#1f8a4c">
        l’un cède : l’autre tient
      </Label>
    </Frame>
  ),
  parabole: () => {
    // A throw of 10 m/s forwards and 10 m/s upwards, drawn every fifth of a second: 13 px to the metre.
    const at = (t: number) => ({ x: 30 + 13 * 10 * t, y: 112 - 13 * (10 * t - 4.9 * t * t) });
    const steps = Array.from({ length: 11 }, (_, i) => at(i * 0.2));
    const path = Array.from({ length: 41 }, (_, i) => at(i * 0.05))
      .map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join('');
    return (
      <Frame>
        <line x1={14} y1={124} x2={306} y2={124} stroke={GROUND} stroke-width="5" stroke-linecap="round" />
        <path d={path} fill="none" stroke={BEND} stroke-width="2.5" stroke-dasharray="2 5" stroke-linecap="round" />
        {steps.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r={i === 0 || i === 10 ? 7 : 3.5} fill={STONE} stroke={INK} stroke-width={i === 0 || i === 10 ? 2.5 : 1.5} />
        ))}
        {[0, 5, 10].map((i) => (
          <Arrow key={i} x1={steps[i].x} y1={steps[i].y} x2={steps[i].x + 30} y2={steps[i].y} color={OK} width={3} />
        ))}
        <Arrow x1={steps[0].x} y1={steps[0].y} x2={steps[0].x} y2={steps[0].y - 30} color={PULL} width={3} />
        <Arrow x1={steps[10].x} y1={steps[10].y - 38} x2={steps[10].x} y2={steps[10].y - 10} color={PULL} width={3} />
        <Label x={160} y={30} size={11} color="#1f8a4c">
          vers l’avant : toujours 10 m/s
        </Label>
        <Label x={160} y={144} size={11} color={PULL}>
          vers le haut : 10 m/s de moins à chaque seconde
        </Label>
      </Frame>
    );
  },
};

export function LessonFigure({ id }: { id: string }) {
  const figure = FIGURES[id];
  return figure ? figure() : null;
}
