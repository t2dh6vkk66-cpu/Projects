// The figures of the pages the river adds to the notebook.
import { GROUND, INK, LOAD, OK, PULL, PUSH, STEEL, STONE, WOOD, Frame, Arrow, Bar, Joint, Label, type Figure } from './figure-kit';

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

/** The figures of the pages the summits add. */
export const PEAKS_FIGURES: Record<string, Figure> = {
  lentille: () => {
    // A lens on two piers: the arch pushes their heads apart, the chain pulls them together, and the piers only carry.
    const [left, right, road] = [78, 242, 84];
    const mid = (left + right) / 2;
    const [crown, belly] = [34, 116];
    const at = (u: number, peak: number) => ({ x: left + (right - left) * u, y: road + (peak - road) * 4 * u * (1 - u) });
    const curve = (peak: number) => `M${left} ${road}Q${mid} ${2 * peak - road} ${right} ${road}`;
    return (
      <Frame>
        {[left, right].map((x) => (
          <g key={x}>
            <path d={`M${x - 12} 150L${x - 4} 138L${x + 4} 138L${x + 12} 150z`} fill={GROUND} />
            <Bar x1={x} y1={road} x2={x} y2={138} color={STEEL} width={5} />
          </g>
        ))}
        {[0.2, 0.35, 0.65, 0.8].map((u) => (
          <g key={u}>
            <line x1={at(u, crown).x} y1={at(u, crown).y} x2={at(u, crown).x} y2={road} stroke={INK} stroke-width="1.5" opacity="0.6" />
            <line x1={at(u, belly).x} y1={road} x2={at(u, belly).x} y2={at(u, belly).y} stroke={STEEL} stroke-width="3" />
          </g>
        ))}
        <path d={curve(crown)} fill="none" stroke={PUSH} stroke-width="5" stroke-linecap="round" />
        <path d={curve(belly)} fill="none" stroke={PULL} stroke-width="4" stroke-linecap="round" />
        <path d={`M28 ${road}H292`} fill="none" stroke="#3b4252" stroke-width="6" stroke-linecap="round" />
        {/* On each head, the push of the arch and the pull of the chain, one above the other. */}
        <Arrow x1={left - 5} y1={road - 13} x2={left - 32} y2={road - 13} color={PUSH} width={3} />
        <Arrow x1={left - 32} y1={road + 13} x2={left - 5} y2={road + 13} color={PULL} width={3} />
        <Arrow x1={right + 5} y1={road - 13} x2={right + 32} y2={road - 13} color={PUSH} width={3} />
        <Arrow x1={right + 32} y1={road + 13} x2={right + 5} y2={road + 13} color={PULL} width={3} />
        {/* The thickness of the lens, at mid-span. */}
        <line x1={mid} y1={crown + 4} x2={mid} y2={belly - 3} stroke={INK} stroke-width="2" stroke-dasharray="3 3" />
        <text x={mid + 12} y={(crown + road) / 2 + 2} fill={INK} font-size="9" font-weight="700" text-anchor="middle" transform={`rotate(-90 ${mid + 12} ${(crown + road) / 2 + 2})`}>
          épaisseur
        </text>
        <Joint x={left} y={road} />
        <Joint x={right} y={road} />
        <Label x={mid} y={crown - 10} size={11} color={PUSH}>
          l’arc pousse
        </Label>
        <Label x={mid} y={belly + 18} size={11} color={PULL}>
          la chaîne tire
        </Label>
        <Label x={left} y={16} size={11} color={OK}>
          pile : elle porte
        </Label>
        <Arrow x1={left} y1={22} x2={left} y2={road - 26} color={OK} width={3} />
        <Arrow x1={right} y1={22} x2={right} y2={road - 26} color={OK} width={3} />
      </Frame>
    );
  },
  portance: () => {
    // Two ramps over a crest, the wind from the left: the one that faces it is pressed, the other one is lifted.
    const crest = { x: 160, y: 66 };
    const left = { x: 34, y: 108 };
    const right = { x: 286, y: 108 };
    const on = (from: { x: number; y: number }, to: { x: number; y: number }, u: number) => ({ x: from.x + (to.x - from.x) * u, y: from.y + (to.y - from.y) * u });
    return (
      <Frame>
        {[24, 40, 56].map((y, i) => (
          <path key={y} d={`M${10 + i * 5} ${y}h${40 - i * 4}`} stroke="#8fb3d9" stroke-width="3" stroke-linecap="round" />
        ))}
        <Arrow x1={64} y1={40} x2={92} y2={40} color={INK} width={2.5} />
        <Label x={30} y={14} size={11}>
          vent
        </Label>
        <path d={`M${crest.x - 14} 150L${crest.x - 5} ${crest.y + 6}L${crest.x + 5} ${crest.y + 6}L${crest.x + 14} 150z`} fill={GROUND} />
        {/* The pylon on the crest: its stay to the pressed ramp pulls, the one to the lifted ramp hangs slack. */}
        <Bar x1={crest.x} y1={crest.y} x2={crest.x} y2={18} color={STEEL} width={5} />
        <line x1={crest.x} y1={18} x2={on(left, crest, 0.45).x} y2={on(left, crest, 0.45).y} stroke={PULL} stroke-width="3" />
        <path d={`M${crest.x} 18Q${crest.x + 24} 62 ${on(crest, right, 0.55).x} ${on(crest, right, 0.55).y - 14}`} fill="none" stroke={INK} stroke-width="2" stroke-dasharray="4 4" opacity="0.55" />
        {/* The lifted ramp, drawn where the wind takes it, and the cable that holds it down. */}
        <path d={`M${crest.x} ${crest.y}Q${on(crest, right, 0.55).x} ${on(crest, right, 0.55).y - 26} ${right.x} ${right.y}`} fill="none" stroke="#3b4252" stroke-width="7" stroke-linecap="round" />
        <Bar x1={left.x} y1={left.y} x2={crest.x} y2={crest.y} color="#3b4252" width={7} />
        {[0.3, 0.55, 0.8].map((u) => {
          const p = on(left, crest, u);
          return <Arrow key={u} x1={p.x - 5} y1={p.y - 30} x2={p.x - 1} y2={p.y - 8} color={PUSH} width={3} />;
        })}
        {[0.48, 0.66, 0.84].map((u) => {
          const p = on(crest, right, u);
          return <Arrow key={u} x1={p.x - 4} y1={p.y + 20} x2={p.x} y2={p.y} color={OK} width={3} />;
        })}
        <line x1={171} y1={124} x2={200} y2={70} stroke={PULL} stroke-width="3" />
        <Joint x={171} y={124} anchor />
        <Joint x={left.x} y={left.y} anchor />
        <Joint x={right.x} y={right.y} anchor />
        <Joint x={crest.x} y={crest.y} anchor />
        <Label x={76} y={136} size={11} color={PUSH}>
          plaquée
        </Label>
        <Label x={262} y={140} size={11} color={OK}>
          soulevée
        </Label>
        <Label x={182} y={140} size={11} color={PULL} anchor="start">
          retenue
        </Label>
        <Label x={118} y={30} size={11} color={PULL} anchor="end">
          tendu
        </Label>
        <Label x={204} y={30} size={11} anchor="start">
          détendu
        </Label>
      </Frame>
    );
  },
};

/** The figure of the page the canal adds. */
export const CANAL_FIGURES: Record<string, Figure> = {
  raideur: () => {
    // One tower, the same load on two joints: the one held by a short steep cable hardly moves, the one held by a long flat cable goes down five times as far.
    const head = { x: 58, y: 22 };
    const deck = 112;
    const near = { x: 104, y: deck + 2 };
    const far = { x: 262, y: deck + 14 };
    return (
      <Frame>
        <path d={`M48 138L52 ${head.y + 6}L46 ${head.y + 4}L46 ${head.y - 6}L70 ${head.y - 6}L70 ${head.y + 4}L64 ${head.y + 6}L68 138z`} fill={STONE} />
        {/* Where the deck would be with no load. */}
        <path d={`M68 ${deck}H306`} stroke={INK} stroke-width="1.5" stroke-dasharray="4 4" opacity="0.45" />
        <path d={`M68 ${deck}L${near.x} ${near.y}L150 ${deck + 3}L206 ${deck + 8}L${far.x} ${far.y}L306 ${deck + 3}`} fill="none" stroke="#3b4252" stroke-width="7" stroke-linejoin="round" stroke-linecap="round" />
        <line x1={head.x} y1={head.y} x2={near.x} y2={near.y} stroke={PULL} stroke-width="3" />
        <line x1={head.x} y1={head.y} x2={far.x} y2={far.y} stroke={PULL} stroke-width="3" />
        <Joint x={head.x} y={head.y} anchor />
        <Joint x={near.x} y={near.y} />
        <Joint x={far.x} y={far.y} />
        <Arrow x1={near.x} y1={deck - 40} x2={near.x} y2={deck - 12} color={LOAD} width={4} />
        <Arrow x1={far.x} y1={deck - 40} x2={far.x} y2={deck - 6} color={LOAD} width={4} />
        <Label x={150} y={deck - 6} size={11} color={LOAD}>
          même poids
        </Label>
        <Label x={near.x} y={140} size={11} color={OK}>
          2 cm
        </Label>
        <Label x={far.x} y={146} size={11} color={PUSH}>
          10 cm
        </Label>
        <Label x={128} y={30} size={11} color={PULL} anchor="start">
          court, debout : raide
        </Label>
        <Label x={304} y={60} size={11} color={PULL} anchor="end">
          long, couché : mou
        </Label>
      </Frame>
    );
  },
};

