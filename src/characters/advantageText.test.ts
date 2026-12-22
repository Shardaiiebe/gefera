import { describe, expect, it } from 'vitest';
import { i18n } from '@/i18n/i18n';
import type { AdvantageMarker, DerivedAdvantage } from '@/rules/advantages';
import { advantageLines, advantageParts, advantageTags, advantageTexts, conditionedRolls, rollsText } from './advantageText';

const t = i18n.t;

const marker = (patch: Partial<AdvantageMarker>): AdvantageMarker => ({
  kind: 'advantage',
  on: 'save',
  ability: null,
  skill: null,
  weapon: null,
  against: null,
  ...patch,
});

const from = (name: string, patch: Partial<AdvantageMarker>): DerivedAdvantage => ({ ...marker(patch), source: { id: name, name, level: null } });

describe('rollsText', () => {
  it('joins checks and saves of the same abilities', () => {
    expect(rollsText([marker({ on: 'check', ability: 'str' }), marker({ on: 'save', ability: 'str' })], t)).toBe('Strength checks and saves');
  });

  it('lists abilities in their order, and checks and saves apart when they differ', () => {
    expect(rollsText(['cha', 'int', 'wis'].map((ability) => marker({ ability: ability as 'int' })), t)).toBe(
      'Intelligence, Wisdom and Charisma saves',
    );
    expect(rollsText([marker({ on: 'check', ability: 'str' }), marker({ on: 'save', ability: 'dex' })], t)).toBe(
      'Strength checks and Dexterity saves',
    );
    expect(rollsText([marker({ on: 'check' }), marker({})], t)).toBe('ability checks and saves');
  });

  it('says all saves after checks of some abilities', () => {
    expect(rollsText([marker({ on: 'check', ability: 'str' }), marker({})], t)).toBe('Strength checks and all saves');
    expect(rollsText([marker({ on: 'check' }), marker({ ability: 'str' })], t)).toBe('ability checks and Strength saves');
  });

  it('names skills, attacks, initiative and death saves', () => {
    expect(rollsText([marker({ on: 'skill', skill: 'insight' }), marker({ on: 'skill', skill: 'intimidation' })], t)).toBe(
      'Insight and Intimidation checks',
    );
    expect(rollsText([marker({ on: 'attack', weapon: 'melee' }), marker({ on: 'attack', weapon: 'ranged' })], t)).toBe('weapon attacks');
    expect(rollsText([marker({ on: 'attack', weapon: 'strengthMelee' })], t)).toBe('melee weapon attacks using Strength');
    expect(rollsText([marker({ on: 'attack' }), marker({ on: 'attack', weapon: 'melee' })], t)).toBe('attacks');
    expect(rollsText([marker({ on: 'skill', skill: 'perception' }), marker({ on: 'initiative' })], t)).toBe('Perception checks and initiative');
    expect(rollsText([marker({ on: 'deathSave' }), marker({ ability: 'con' })], t)).toBe('Constitution saves and death saves');
  });
});

describe('advantageTexts', () => {
  it('gives one text per kind and condition', () => {
    expect(
      advantageTexts(
        [
          marker({ on: 'check', ability: 'str' }),
          marker({ ability: 'str' }),
          marker({ kind: 'disadvantage', on: 'attack', against: 'in sunlight' }),
          marker({ against: 'against being charmed' }),
        ],
        t,
      ),
    ).toEqual(['Advantage on Strength checks and saves', 'Disadvantage on attacks in sunlight', 'Advantage on saves against being charmed']);
  });
});

describe('advantageLines', () => {
  it('gives one line per kind, condition and source', () => {
    expect(
      advantageLines(
        [
          from('Gnome Cunning', { ability: 'int', against: 'against magic' }),
          from('Gnome Cunning', { ability: 'wis', against: 'against magic' }),
          from('Fey Ancestry', { against: 'against being charmed' }),
          from('Lantern Vigil', { on: 'deathSave', against: 'while your lantern is lit' }),
          from('Lantern Vigil', { ability: 'con', against: 'while your lantern is lit' }),
        ],
        t,
      ),
    ).toEqual([
      'Advantage on Intelligence and Wisdom saves against magic · From Gnome Cunning',
      'Advantage on saves against being charmed · From Fey Ancestry',
      'Advantage on Constitution saves and death saves while your lantern is lit · From Lantern Vigil',
    ]);
  });

  it('names a class level source as the sheet does', () => {
    expect(advantageLines([{ ...marker({ on: 'initiative' }), source: { id: 'c', name: 'Barbarian', level: 7 } }], t)).toEqual([
      'Advantage on initiative · From Barbarian 7',
    ]);
  });
});

describe('conditionedRolls', () => {
  it('lists the rolls of one kind with their conditions', () => {
    const markers = [
      from('Rage', { on: 'check', ability: 'str' }),
      from('Rage', { ability: 'str' }),
      from('Fey Ancestry', { against: 'against being charmed' }),
      from('Daylight Glare', { kind: 'disadvantage', on: 'attack', against: 'in sunlight' }),
    ];
    expect(conditionedRolls(markers, 'advantage', t)).toEqual(['Strength checks and saves', 'saves against being charmed']);
    expect(conditionedRolls(markers, 'disadvantage', t)).toEqual(['attacks in sunlight']);
  });

  it('names the weapon of an attack with this weapon, one item at a time', () => {
    const markers = [
      from('Oathbow', { on: 'attack', weapon: 'thisItem', against: 'against the branded creature' }),
      from('Other Bow', { on: 'attack', weapon: 'thisItem', against: 'against the branded creature' }),
      from('Ember Brand', { on: 'attack', against: 'against the branded creature' }),
    ];
    expect(conditionedRolls(markers, 'advantage', t)).toEqual([
      'attacks with Oathbow against the branded creature',
      'attacks with Other Bow against the branded creature',
      'attacks against the branded creature',
    ]);
  });
});

describe('advantageTags and advantageParts', () => {
  it('tag each kind once and name each source once per kind', () => {
    const markers = [
      from('Rage', { on: 'check', ability: 'str' }),
      from('Rage', { on: 'check' }),
      from('Plate', { kind: 'disadvantage', on: 'skill', skill: 'stealth' }),
      from('Cloak of the Bat', { on: 'skill', skill: 'stealth' }),
    ];
    expect(advantageTags(markers, t)).toEqual(['Advantage', 'Disadvantage']);
    expect(advantageParts(markers, t)).toEqual(['Advantage from Rage', 'Disadvantage from Plate', 'Advantage from Cloak of the Bat']);
    expect(advantageTags([], t)).toEqual([]);
  });
});
