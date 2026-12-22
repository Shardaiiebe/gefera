import { describe, expect, it } from 'vitest';
import { classLabel, classLine } from './classLabel';

describe('classLabel', () => {
  it('puts the subclass in brackets and leaves a class without one alone', () => {
    expect(classLabel('Cleric', 'Tide')).toBe('Cleric (Tide)');
    expect(classLabel('Wizard', null)).toBe('Wizard');
  });
});

describe('classLine', () => {
  it('joins the classes with their levels in build order', () => {
    expect(classLine([{ name: 'Cleric', subclass: 'Tide', level: 4 }])).toBe('Cleric (Tide) 4');
    expect(
      classLine([
        { name: 'Fighter', subclass: 'Champion', level: 3 },
        { name: 'Wizard', subclass: null, level: 2 },
      ]),
    ).toBe('Fighter (Champion) 3 / Wizard 2');
    expect(classLine([])).toBe('');
  });
});
