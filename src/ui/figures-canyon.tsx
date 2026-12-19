import type { ComponentChildren } from 'preact';
import { BEND, GROUND, INK, LOAD, PULL, PUSH, STEEL, Arrow, Bar, Frame, Joint, Label, Support, type Figure } from './figure-kit';

const GIRDER = '#2f7a86';

/** A small bridge: a girder on its two banks, and what holds it up along the way. */
function Relief({ x, children, caption }: { x: number; children: ComponentChildren; caption: string }) {
  return (
    <g transform={`translate(${x} 0)`}>
      <Bar x1={6} y1={110} x2={90} y2={110} color={GIRDER} width={5} />
      {children}
      <path d="M0 110h8v26h-8zM88 110h8v26h-8z" fill={GROUND} opacity="0.7" />
      <Label x={48} y={147} size={9.5}>
        {caption}
      </Label>
    </g>
  );
}

/** The figures of the pages the canyon adds to the notebook, by lesson id. */
export const CANYON_FIGURES: Record<string, Figure> = {
  poutre: () => (
    <Frame>
      {/* A girder on two supports, as it bends under a load spread along it. */}
      <path d="M40 30Q160 52 280 30" fill="none" stroke={GIRDER} stroke-width="7" stroke-linecap="round" />
      <path d="M40 30H280" fill="none" stroke={INK} stroke-width="1.5" stroke-dasharray="5 5" opacity="0.45" />
      <Support x={40} y={34} />
      <Support x={280} y={34} />
      {[70, 100, 130, 160, 190, 220, 250].map((x) => (
        <Arrow key={x} x1={x} y1={6} x2={x} y2={22} color={LOAD} width={2.5} />
      ))}
      {/* Its bending moment: nothing at the supports, the most in the middle. */}
      <path d="M40 62Q160 104 280 62Z" fill={BEND} opacity="0.32" />
      <path d="M40 62Q160 104 280 62" fill="none" stroke={BEND} stroke-width="2.5" />
      <Label x={160} y={76} color="#b26a00" size={11}>
        moment : w × L² ÷ 8
      </Label>
      <line x1={8} y1={96} x2={312} y2={96} stroke={INK} stroke-width="1" opacity="0.18" />
      <Relief x={8} caption="un câble dessous">
        <path d="M8 110Q48 134 88 110" fill="none" stroke={PULL} stroke-width="2.5" />
        {[28, 48, 68].map((px, i) => (
          <Bar key={px} x1={px} y1={110} x2={px} y2={i === 1 ? 121 : 118.5} color={PUSH} width={3} />
        ))}
      </Relief>
      <Relief x={112} caption="des haubans dessus">
        <Bar x1={4} y1={110} x2={4} y2={100} color={STEEL} width={3} />
        <Bar x1={92} y1={110} x2={92} y2={100} color={STEEL} width={3} />
        {[30, 48].map((px) => (
          <line key={px} x1={4} y1={99} x2={px} y2={109} stroke={PULL} stroke-width="2" />
        ))}
        {[66, 48].map((px) => (
          <line key={px} x1={92} y1={99} x2={px} y2={109} stroke={PULL} stroke-width="2" />
        ))}
        <Joint x={4} y={99} anchor />
        <Joint x={92} y={99} anchor />
      </Relief>
      <Relief x={216} caption="des jambes de force">
        <path d="M44 136l4 -10l4 10z" fill={GROUND} opacity="0.9" />
        <Bar x1={48} y1={126} x2={30} y2={111} color={PUSH} width={3.5} />
        <Bar x1={48} y1={126} x2={66} y2={111} color={PUSH} width={3.5} />
      </Relief>
    </Frame>
  ),
};
