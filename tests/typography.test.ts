import { describe, expect, it } from 'vitest';
import { typo } from '../src/ui/typography';

const NBSP = '\u00a0';

describe('French typography', () => {
  it('ties high punctuation to the word before it', () => {
    expect(typo('Tout effacer ?')).toBe(`Tout effacer${NBSP}?`);
    expect(typo('Plouf ! Tu connais ce site : une aiguille ; rien de plus.')).toBe(`Plouf${NBSP}! Tu connais ce site${NBSP}: une aiguille${NBSP}; rien de plus.`);
    expect(typo('pont « économe »')).toBe(`pont «${NBSP}économe${NBSP}»`);
  });

  it('ties a number to its unit and a multiplier to its factor', () => {
    expect(typo('vers 2 m de haut')).toBe(`vers 2${NBSP}m de haut`);
    expect(typo('jusqu’à 75 kN, 300 kg/m, 160 km/h, 10 t, 100 €/m, 60 %')).toBe(`jusqu’à 75${NBSP}kN, 300${NBSP}kg/m, 160${NBSP}km/h, 10${NBSP}t, 100${NBSP}€/m, 60${NBSP}%`);
    expect(typo('portée × 2 → flèche × 8')).toBe(`portée ×${NBSP}2 → flèche ×${NBSP}8`);
  });

  it('leaves ordinary sentences alone', () => {
    const plain = 'Un pont qui tient, tracé sur le chantier. Il a 2 montants et 3 tirants.';
    expect(typo(plain)).toBe(plain);
    expect(typo('à 2, 6, 10 et 14 mètres de la rive')).toBe('à 2, 6, 10 et 14 mètres de la rive');
  });
});
