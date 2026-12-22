import { describe, expect, it } from 'vitest';
import { parseSpellDice, spellDamageBonusApplies, type SpellTarget } from './spellDamage';

describe('parseSpellDice', () => {
  it('reads dice, a flat number and an added number', () => {
    expect(parseSpellDice('8d6')).toEqual({ dice: '8d6', flat: 0 });
    expect(parseSpellDice('3d4 + 3')).toEqual({ dice: '3d4', flat: 3 });
    expect(parseSpellDice('20')).toEqual({ dice: null, flat: 20 });
  });
});

describe('spellDamageBonusApplies', () => {
  const cleric = 'srd-5.1:class:cleric';
  const cantrip: SpellTarget = { slug: 'sacred-flame', level: 0, school: 'evocation', classId: cleric };
  const spell: SpellTarget = { slug: 'guiding-bolt', level: 1, school: 'evocation', classId: cleric };

  it('reaches the cantrips of the class holding a cantrip bonus, or every cantrip outside a class', () => {
    const potent = { to: 'cantripDamage' } as const;
    expect(spellDamageBonusApplies(potent, cleric, cantrip)).toBe(true);
    expect(spellDamageBonusApplies(potent, cleric, spell)).toBe(false);
    expect(spellDamageBonusApplies(potent, cleric, { ...cantrip, classId: null })).toBe(false);
    expect(spellDamageBonusApplies(potent, 'srd-5.1:class:wizard', cantrip)).toBe(false);
    expect(spellDamageBonusApplies(potent, null, { ...cantrip, classId: null })).toBe(true);
  });

  it('reaches a named spell however it is cast, and a school only through the class holding it', () => {
    const agonizing = { to: 'spellDamage', spell: 'eldritch-blast' } as const;
    expect(spellDamageBonusApplies(agonizing, 'srd-5.1:class:warlock', { ...cantrip, slug: 'eldritch-blast', classId: null })).toBe(true);
    expect(spellDamageBonusApplies(agonizing, 'srd-5.1:class:warlock', cantrip)).toBe(false);
    const evocation = { to: 'spellDamage', school: 'evocation' } as const;
    expect(spellDamageBonusApplies(evocation, cleric, spell)).toBe(true);
    expect(spellDamageBonusApplies(evocation, 'srd-5.1:class:wizard', spell)).toBe(false);
    expect(spellDamageBonusApplies(evocation, cleric, { ...spell, school: 'necromancy' })).toBe(false);
  });

  it('ignores every other bonus', () => {
    expect(spellDamageBonusApplies({ to: 'damage' }, null, cantrip)).toBe(false);
    expect(spellDamageBonusApplies({ to: 'spellAttack' }, null, cantrip)).toBe(false);
  });
});
