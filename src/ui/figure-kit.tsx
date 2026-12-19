// What every lesson figure is drawn with: the colours of the efforts, and a few shapes.
import type { ComponentChildren, JSX } from 'preact';

/** What a figure is: a function that draws it. */
export type Figure = () => JSX.Element;

export const INK = '#14213d';
export const PULL = '#2f6fed';
export const PUSH = '#e5484d';
export const BEND = '#f5a524';
export const OK = '#16a34a';
export const LOAD = '#c026d3';
export const WOOD = '#c58a52';
export const STEEL = '#8a9bb0';
export const GROUND = '#9aa7b8';
export const STONE = '#a49d92';

export function Frame({ children }: { children: ComponentChildren }) {
  return (
    <svg class="figure" viewBox="0 0 320 150" role="img" aria-hidden="true">
      <defs>
        {[PULL, PUSH, OK, LOAD, INK, BEND].map((c) => (
          <marker key={c} id={'arrow-' + c.slice(1)} viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M0 0L10 5L0 10z" fill={c} />
          </marker>
        ))}
      </defs>
      {children}
    </svg>
  );
}

export function Arrow({ x1, y1, x2, y2, color, width = 4 }: { x1: number; y1: number; x2: number; y2: number; color: string; width?: number }) {
  return <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} stroke-width={width} stroke-linecap="round" marker-end={`url(#arrow-${color.slice(1)})`} />;
}

export function Label({ x, y, children, color = INK, anchor = 'middle', size = 12 }: { x: number; y: number; children: ComponentChildren; color?: string; anchor?: 'start' | 'middle' | 'end'; size?: number }) {
  return (
    <text x={x} y={y} fill={color} font-size={size} font-weight="700" text-anchor={anchor}>
      {children}
    </text>
  );
}

export function Bar({ x1, y1, x2, y2, color = INK, width = 6 }: { x1: number; y1: number; x2: number; y2: number; color?: string; width?: number }) {
  return <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} stroke-width={width} stroke-linecap="round" />;
}

export function Joint({ x, y, anchor = false }: { x: number; y: number; anchor?: boolean }) {
  return <circle cx={x} cy={y} r={anchor ? 6 : 4.5} fill={anchor ? '#ff6b4a' : '#fff'} stroke={INK} stroke-width="2.5" />;
}

export function Support({ x, y }: { x: number; y: number }) {
  return <path d={`M${x} ${y}l-11 16h22z`} fill={GROUND} stroke={INK} stroke-width="2" stroke-linejoin="round" />;
}
