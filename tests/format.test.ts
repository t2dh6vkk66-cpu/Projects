import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/data/levels';
import { SITES, sandboxLevel } from '../src/data/sandbox';
import type { BreakMode } from '../src/sim/types';
import { MATERIAL_LIST } from '../src/sim/materials';
import { breakSentence, breakTip, euros, kilonewtons, length, metres, tonnes } from '../src/ui/format';

const MODES: BreakMode[] = ['tension', 'compression', 'buckling', 'bending'];

describe('advice after a break', () => {
  const sites = [...LEVELS, ...SITES.map((s) => sandboxLevel({ site: s.id, span: 12, weather: 'clear', vehicles: ['car'] }))];

  it('never names a material the level does not offer', () => {
    for (const level of sites) {
      for (const mode of MODES) {
        for (const broken of level.materials) {
          if (mode === 'bending' && broken !== 'road') continue;
          if (mode !== 'tension' && broken === 'cable') continue;
          const tip = breakTip(mode, broken, level);
          const where = `${level.id}, ${broken} in ${mode}`;
          if (!level.materials.includes('steel')) expect(tip, where).not.toMatch(/acier/);
          if (!level.materials.includes('cable')) expect(tip, where).not.toMatch(/câble/);
          if (!level.floats) expect(tip, where).not.toMatch(/flotteur/);
          if (!level.materials.includes('wood') && !level.materials.includes('steel')) expect(tip, where).not.toMatch(/barre|treillis/);
        }
      }
    }
  });

  it('never suggests the material that has just failed as the stronger one', () => {
    const everything = { materials: ['road', 'wood', 'steel', 'cable'] as const, floats: true };
    const level = { materials: [...everything.materials], floats: true };
    expect(breakTip('tension', 'steel', level)).not.toMatch(/acier/);
    expect(breakTip('compression', 'steel', level)).not.toMatch(/acier/);
    expect(breakTip('tension', 'wood', level)).toMatch(/acier/);
    expect(breakTip('compression', 'wood', level)).toMatch(/acier/);
  });

  it('never tells the player to change a piece that is not theirs', () => {
    const level = { materials: ['wood', 'steel'] as ('wood' | 'steel')[] };
    for (const mode of ['tension', 'compression', 'buckling'] as BreakMode[]) {
      const tip = breakTip(mode, 'wood', level, true);
      expect(tip, mode).toMatch(/d’origine/);
      expect(tip, mode).not.toMatch(/passe à l’acier|Raccourcis|coupe-la/);
    }
    // The same piece, had the player built it: there the usual advice applies.
    expect(breakTip('tension', 'wood', level)).toMatch(/passe à l’acier/);
    expect(breakTip('buckling', 'wood', level)).toMatch(/Raccourcis/);
  });

  it('lists every support a sagging deck can be given', () => {
    expect(breakTip('bending', 'road', { materials: ['road', 'wood'] })).toContain('une barre de plus');
    expect(breakTip('bending', 'road', { materials: ['road', 'wood', 'cable'] })).toContain('une barre ou un câble de plus');
    expect(breakTip('bending', 'road', { materials: ['road', 'wood', 'steel', 'cable'], floats: true })).toContain('une barre, un câble ou un flotteur de plus');
    expect(breakTip('bending', 'road', { materials: ['road'], floats: true })).toContain('un flotteur de plus');
    expect(breakTip('bending', 'road', { materials: ['road'] })).toContain('au plus court');
  });
});

describe('the sentence that tells how a piece gave way', () => {
  const count = (text: string, part: string) => text.split(part).length - 1;

  it('does not give the same figure twice: a piece breaks the instant it reaches its strength', () => {
    // What the game reports for the low chord of the old bridge: 80.02 kN against 80.00 kN.
    const pulled = breakSentence('tension', 'wood', 2, 80020, 80000);
    expect(count(pulled, 'kN')).toBe(1);
    expect(pulled).toMatch(/à 80\u00a0kN, sa limite\.$/);
    const crushed = breakSentence('compression', 'steel', 2, -400300, 400000);
    expect(count(crushed, 'kN')).toBe(1);
    expect(crushed).toMatch(/sa limite\.$/);
    const buckled = breakSentence('buckling', 'wood', 3.2, -31300, 31250);
    expect(count(buckled, 'kN')).toBe(1);
    expect(buckled).toMatch(/sa limite à cette longueur\.$/);
  });

  it('gives both figures when a shock took the effort well beyond', () => {
    const snapped = breakSentence('tension', 'cable', 6, 190000, 150000);
    expect(snapped).toContain(kilonewtons(190000));
    expect(snapped).toContain(kilonewtons(150000));
    expect(count(snapped, 'kN')).toBe(2);
  });

  it('says of a deck that it bent, without a figure', () => {
    expect(breakSentence('bending', 'road', 2, 10100, 10000)).not.toMatch(/kN/);
  });
});

describe('figures shown to the player', () => {
  const NBSP = '\u00a0';

  it('use the French decimal comma, never a point', () => {
    expect(length(2.3)).toBe(`2,3${NBSP}m`);
    expect(length(4.01)).toBe(`4${NBSP}m`);
    expect(length(14.01)).toBe(`14${NBSP}m`);
    expect(metres(2)).toBe(`2,0${NBSP}m`);
    expect(kilonewtons(5300)).toBe(`5,3${NBSP}kN`);
    expect(tonnes(1200)).toBe(`1,2${NBSP}t`);
    expect(euros(24818)).toBe(`24${NBSP}818${NBSP}€`);
    expect([0, 800, 999.6, 1900, 100000, 1234567].map(euros)).toEqual([`0${NBSP}€`, `800${NBSP}€`, `1${NBSP}000${NBSP}€`, `1${NBSP}900${NBSP}€`, `100${NBSP}000${NBSP}€`, `1${NBSP}234${NBSP}567${NBSP}€`]);
    for (const mat of MATERIAL_LIST) expect(length(mat.maxLength)).not.toMatch(/\./);
  });
});
