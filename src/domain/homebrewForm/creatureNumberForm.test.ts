import { describe, expect, it } from 'vitest';
import { CREATURE_TERM_KINDS } from '../creature';
import { isBlankNumber, newTerm, numberFields, plainNumberForm, termAbilities, termKinds, withTermKind, type TermForm } from './creatureNumberForm';

const term = (kind: TermForm['kind'], patch: Partial<TermForm> = {}): TermForm => ({ kind, ability: 'str', above: '0', times: '', ...patch });

describe('the term rows of a creature number', () => {
  it('offers each row the kinds no other row adds, an ability modifier while an ability is left', () => {
    const terms = [term('proficiencyBonus'), term('abilityModifier', { ability: 'wis' })];
    expect(termKinds(terms, 0)).toEqual([...CREATURE_TERM_KINDS]);
    expect(termKinds(terms, 1)).toEqual(CREATURE_TERM_KINDS.filter((kind) => kind !== 'proficiencyBonus'));
    expect(termKinds(terms, null)).toEqual(CREATURE_TERM_KINDS.filter((kind) => kind !== 'proficiencyBonus'));
    expect(termAbilities(terms, 1)).toEqual(['str', 'dex', 'con', 'int', 'wis', 'cha']);
    expect(termAbilities(terms, null)).toEqual(['str', 'dex', 'con', 'int', 'cha']);
    const allAbilities = (['str', 'dex', 'con', 'int', 'wis', 'cha'] as const).map((ability) => term('abilityModifier', { ability }));
    expect(termKinds(allAbilities, null)).not.toContain('abilityModifier');
  });

  it('adds a row of the first kind left, and turns a row into an ability modifier with an ability left', () => {
    expect(newTerm([])).toEqual(term('proficiencyBonus'));
    expect(newTerm([term('proficiencyBonus'), term('classLevel')])).toEqual(term('spellAttack'));
    const terms = [term('abilityModifier', { ability: 'str' }), term('classLevel', { ability: 'str' })];
    expect(withTermKind(terms, 1, 'abilityModifier')).toEqual([terms[0], term('abilityModifier', { ability: 'dex' })]);
    expect(withTermKind(terms, 0, 'spellLevel')).toEqual([term('spellLevel'), terms[1]]);
  });

  it('lists the number field, then each row field, in order', () => {
    expect(numberFields('toHit', { base: '', terms: [term('spellLevel'), term('classLevel')] })).toEqual([
      'toHit',
      'toHit:termKind.0',
      'toHit:termAbove.0',
      'toHit:termTimes.0',
      'toHit:termKind.1',
      'toHit:termAbove.1',
      'toHit:termTimes.1',
    ]);
  });

  it('counts a number as blank only without a base and without terms', () => {
    expect(isBlankNumber(plainNumberForm(' '))).toBe(true);
    expect(isBlankNumber({ base: '', terms: [term('proficiencyBonus')] })).toBe(false);
  });
});
