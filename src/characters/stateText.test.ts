import { describe, expect, it } from 'vitest';
import { i18n } from '@/i18n/i18n';
import type { StateBenefit, StateOption } from '@/rules/derive';
import { defenceTexts, stateBenefitsText, stateOptionTexts } from './stateText';

const t = i18n.t;

const text = (gives: StateBenefit[]) => stateBenefitsText({ gives }, t);

describe('stateBenefitsText', () => {
  it('groups the resistances and immunities and names the rest', () => {
    expect(
      text([
        { kind: 'bonus', to: 'damage', value: 2, weapon: 'strengthMelee', skill: null, ability: null },
        { kind: 'resistance', damage: 'bludgeoning' },
        { kind: 'resistance', damage: 'piercing' },
        { kind: 'resistance', damage: 'slashing' },
        { kind: 'immunity', to: 'charmed' },
        { kind: 'immunity', to: 'frightened' },
        { kind: 'speed', mode: 'fly', set: 30, bonus: 0 },
        { kind: 'sense', sense: 'darkvision', range: 60 },
        { kind: 'action', type: 'bonus', name: 'Frenzy' },
        { kind: 'action', type: 'free', name: 'Roar' },
      ]),
    ).toBe(
      'Resistance to bludgeoning, piercing and slashing · Immune to charmed and frightened · Damage +2 with Strength melee weapons · Flying speed 30 ft · Darkvision 60 ft · Bonus action: Frenzy · Other: Roar',
    );
  });

  it('writes a bonus by its target, skill or ability, and a speed bonus with its sign', () => {
    expect(
      text([
        { kind: 'bonus', to: 'ac', value: 3, weapon: null, skill: null, ability: null },
        { kind: 'bonus', to: 'skill', value: 1, weapon: null, skill: 'athletics', ability: null },
        { kind: 'bonus', to: 'save', value: 2, weapon: null, skill: null, ability: 'str' },
        { kind: 'bonus', to: 'skill', value: -1, weapon: null, skill: null, ability: 'dex' },
        { kind: 'speed', mode: 'walk', set: null, bonus: 10 },
        { kind: 'speed', mode: 'swim', set: 20, bonus: 10 },
      ]),
    ).toBe('Armour class +3 · Athletics +1 · Strength save +2 · Dexterity checks -1 · Speed +10 ft · Swimming speed 30 ft');
  });

  it('is nothing for a state that gives nothing the sheet can say', () => {
    expect(text([])).toBeNull();
    expect(text([{ kind: 'speed', mode: 'walk', set: null, bonus: 0 }])).toBeNull();
    expect(text([{ kind: 'resistance', damage: 'fire' }])).toBe('Resistance to fire');
  });

  it('names a natural weapon by its dice and a note by its label', () => {
    expect(
      text([
        { kind: 'naturalWeapon', name: 'Astral arms', dice: '1d6', type: 'force' },
        { kind: 'note', label: 'Bite healing', value: 'proficiency bonus, once per turn' },
      ]),
    ).toBe('Astral arms 1d6 force · Bite healing: proficiency bonus, once per turn');
  });
});

describe('stateOptionTexts', () => {
  it('names each option with what it gives, its text empty when it gives nothing', () => {
    const options: StateOption[] = [
      { slug: 'bite', name: 'Bite', gives: [{ kind: 'naturalWeapon', name: 'Bite', dice: '1d8', type: 'piercing' }, { kind: 'resistance', damage: 'fire' }] },
      { slug: 'claws', name: 'Claws', gives: [] },
    ];
    expect(stateOptionTexts({ pick: { options, picked: null, change: false } }, t)).toEqual([
      { name: 'Bite', text: 'Resistance to fire · Bite 1d8 piercing' },
      { name: 'Claws', text: '' },
    ]);
    expect(stateOptionTexts({ pick: null }, t)).toEqual([]);
  });
});

describe('defenceTexts', () => {
  const barbarian = (level: number) => ({ id: 'x:class:barbarian', name: 'Barbarian', level });
  const dwarf = { id: 'x:race:dwarf', name: 'Dwarf', level: null };

  it('groups the resistances, then the immunities, by source', () => {
    expect(
      defenceTexts(
        {
          resistances: [
            { damage: 'poison', source: dwarf },
            { damage: 'bludgeoning', source: barbarian(1) },
            { damage: 'piercing', source: barbarian(1) },
            { damage: 'acid', source: barbarian(3) },
            { damage: 'slashing', source: barbarian(1) },
          ],
          immunities: [
            { to: 'charmed', source: barbarian(6) },
            { to: 'frightened', source: barbarian(6) },
          ],
        },
        t,
      ),
    ).toEqual([
      'Resistance to poison · From Dwarf',
      'Resistance to bludgeoning, piercing and slashing · From Barbarian 1',
      'Resistance to acid · From Barbarian 3',
      'Immune to charmed and frightened · From Barbarian 6',
    ]);
  });

  it('is no line without resistances or immunities', () => {
    expect(defenceTexts({ resistances: [], immunities: [] }, t)).toEqual([]);
  });
});
