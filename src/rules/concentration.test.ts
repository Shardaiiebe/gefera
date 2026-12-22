import { describe, expect, it } from 'vitest';
import { concentrationSaveDc, endedConcentration } from './concentration';

describe('concentrationSaveDc', () => {
  it.each([
    [1, 10],
    [21, 10],
    [22, 11],
    [23, 11],
    [100, 50],
  ])('%i damage asks for DC %i', (damage, dc) => {
    expect(concentrationSaveDc(damage)).toBe(dc);
  });
});

describe('endedConcentration', () => {
  it('names the spell whose concentration ended', () => {
    expect(endedConcentration({ concentration: 'Bless' }, { concentration: null })).toBe('Bless');
  });

  it('is null when concentration goes on or was never there', () => {
    expect(endedConcentration({ concentration: 'Bless' }, { concentration: 'Bless' })).toBeNull();
    expect(endedConcentration({ concentration: null }, { concentration: null })).toBeNull();
    expect(endedConcentration({ concentration: 'Bless' }, { concentration: 'Bane' })).toBeNull();
  });
});
