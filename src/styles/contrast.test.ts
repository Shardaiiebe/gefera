import { describe, expect, it } from 'vitest';
import { contrastRatio } from './contrast';

describe('contrastRatio', () => {
  it('gives 21 for black on white', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
  });

  it('gives 1 for equal colours', () => {
    expect(contrastRatio('#8b2f1c', '#8b2f1c')).toBe(1);
  });

  it('is symmetric', () => {
    expect(contrastRatio('#faf7f2', '#625a50')).toBe(contrastRatio('#625a50', '#faf7f2'));
  });

  it('matches the known ratio of #777777 on white', () => {
    expect(contrastRatio('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
  });

  it('reads upper-case hex', () => {
    expect(contrastRatio('#FFFFFF', '#000000')).toBeCloseTo(21, 5);
  });

  it('rejects colours that are not #rrggbb', () => {
    expect(() => contrastRatio('#fff', '#000000')).toThrow();
    expect(() => contrastRatio('#00000080', '#ffffff')).toThrow();
  });
});
