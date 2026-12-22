import { describe, expect, it } from 'vitest';
import type { RawSpell } from '../source';
import { conditionsNotInText, mapSpell, mapSpellDamage, mapSpellHeal, mapSpellHit } from './spell';

const ref = (index: string) => ({ index, name: index });

const raw: RawSpell = {
  index: 'burning-hands',
  name: 'Burning Hands',
  desc: ['Each creature in a 15-foot cone must make a dexterity saving throw.'],
  higher_level: ['When you cast this spell using a spell slot of 2nd level or higher, the damage increases by 1d6.'],
  range: 'Self',
  components: ['V', 'S'],
  material: 'Left over from another version.',
  ritual: false,
  duration: 'Instantaneous',
  concentration: false,
  casting_time: '1 action',
  level: 1,
  school: ref('evocation'),
  classes: [ref('sorcerer'), ref('wizard')],
};

describe('mapSpell', () => {
  it('maps the fields and puts the higher-level text last with its lead', () => {
    expect(mapSpell(raw)).toEqual({
      id: 'srd-5.1:spell:burning-hands',
      name: 'Burning Hands',
      edition: '2014',
      source: { book: 'SRD 5.1', page: null },
      rule: null,
      effects: [],
      facts: [],
      text: [
        { kind: 'paragraph', lead: null, text: 'Each creature in a 15-foot cone must make a Dexterity saving throw.' },
        {
          kind: 'paragraph',
          lead: 'At Higher Levels.',
          text: 'When you cast this spell using a spell slot of 2nd level or higher, the damage increases by 1d6.',
        },
      ],
      level: 1,
      school: 'evocation',
      castingTime: '1 action',
      range: 'Self',
      duration: 'Instantaneous',
      components: { verbal: true, somatic: true, material: null },
      concentration: false,
      ritual: false,
      classes: ['sorcerer', 'wizard'],
    });
  });

  it('keeps the material only with an M component', () => {
    expect(mapSpell({ ...raw, components: ['V', 'S', 'M'] }).components.material).toBe(
      'Left over from another version.',
    );
  });

  it('refuses an unknown school', () => {
    expect(() => mapSpell({ ...raw, school: ref('chronurgy') })).toThrow('chronurgy');
  });
});

describe('mapSpellDamage', () => {
  const damageType = (index: string) => ({ index, name: index });

  it('maps a cantrip by character level (fire bolt)', () => {
    expect(
      mapSpellDamage({
        ...raw,
        level: 0,
        attack_type: 'ranged',
        damage: [{ damage_type: damageType('fire'), damage_at_character_level: { 1: '1d10', 5: '2d10', 11: '3d10', 17: '4d10' } }],
      }),
    ).toEqual({ rolls: [{ type: 'fire', atCharacterLevel: { 1: '1d10', 5: '2d10', 11: '3d10', 17: '4d10' } }] });
  });

  it('maps a spell by slot level, whatever its attack or save (magic missile)', () => {
    expect(mapSpellDamage({ ...raw, damage: [{ damage_type: damageType('force'), damage_at_slot_level: { 1: '3d4 + 3', 2: '4d4 + 4' } }] })).toEqual({
      rolls: [{ type: 'force', atSlotLevel: { 1: '3d4 + 3', 2: '4d4 + 4' } }],
    });
  });

  it('reads "MOD" as the spellcasting modifier (spiritual weapon)', () => {
    expect(
      mapSpellDamage({
        ...raw,
        level: 2,
        attack_type: 'melee',
        damage: [{ damage_type: damageType('force'), damage_at_slot_level: { 2: '1d8 + MOD', 4: '2d8 + MOD' } }],
      }),
    ).toEqual({ rolls: [{ type: 'force', atSlotLevel: { 2: '1d8', 4: '2d8' }, plusModifier: true }] });
    expect(() =>
      mapSpellDamage({ ...raw, damage: [{ damage_type: damageType('force'), damage_at_slot_level: { 1: '1d8 + MOD', 2: '2d8' } }] }),
    ).toThrow('some levels only');
  });

  it('keeps every damage type and leaves out a part without one (sleep)', () => {
    expect(
      mapSpellDamage({
        ...raw,
        damage: [
          { damage_type: damageType('bludgeoning'), damage_at_slot_level: { 4: '2d8' } },
          { damage_type: damageType('cold'), damage_at_slot_level: { 4: '4d6' } },
        ],
      })?.rolls.map((roll) => roll.type),
    ).toEqual(['bludgeoning', 'cold']);
    expect(mapSpellDamage({ ...raw, damage: [{ damage_at_slot_level: { 1: '5d8' } }] })).toBeNull();
    expect(mapSpellDamage(raw)).toBeNull();
  });
});

describe('mapSpellHit', () => {
  it('maps a spell attack and a save with half or nothing on a success, with or without damage', () => {
    expect(mapSpellHit({ ...raw, attack_type: 'ranged' })).toEqual({ attack: 'ranged' });
    expect(mapSpellHit({ ...raw, dc: { dc_type: ref('dex'), dc_success: 'half' } })).toEqual({ save: { ability: 'dex', success: 'half' } });
    expect(mapSpellHit({ ...raw, dc: { dc_type: ref('wis'), dc_success: 'none' } })).toEqual({ save: { ability: 'wis', success: 'none' } });
    expect(mapSpellHit(raw)).toEqual({});
  });

  it('leaves out an outcome of "other" and keeps an attack with a save (contagion)', () => {
    expect(mapSpellHit({ ...raw, attack_type: 'melee', dc: { dc_type: ref('con'), dc_success: 'other' } })).toEqual({
      attack: 'melee',
      save: { ability: 'con' },
    });
  });

  it('refuses a save of no ability', () => {
    expect(() => mapSpellHit({ ...raw, dc: { dc_type: ref('luck'), dc_success: 'none' } })).toThrow('luck');
  });
});

describe('mapSpellHeal', () => {
  it('maps healing by slot level as hit points, the modifier from "MOD"', () => {
    expect(mapSpellHeal({ ...raw, heal_at_slot_level: { 1: '1d8 + MOD', 2: '2d8 + MOD' } })).toEqual({
      kind: 'hitPoints',
      atSlotLevel: { 1: '1d8', 2: '2d8' },
      plusModifier: true,
    });
    expect(mapSpellHeal({ ...raw, level: 6, heal_at_slot_level: { 6: '70', 7: '80' } })).toEqual({ kind: 'hitPoints', atSlotLevel: { 6: '70', 7: '80' } });
    expect(mapSpellHeal(raw)).toBeNull();
  });
});

describe('conditionsNotInText', () => {
  const text = [{ kind: 'paragraph' as const, lead: 'Fear.', text: 'Each target must make a Wisdom saving throw and becomes frightened.' }];

  it('finds the conditions the text does not name as a word', () => {
    expect(conditionsNotInText({ text, conditions: ['frightened'] })).toEqual([]);
    expect(conditionsNotInText({ text, conditions: ['frightened', 'prone', 'charmed'] })).toEqual(['prone', 'charmed']);
    expect(conditionsNotInText({ text: [{ kind: 'paragraph', lead: null, text: 'It is unfrightened.' }], conditions: ['frightened'] })).toEqual([
      'frightened',
    ]);
    expect(conditionsNotInText({ text })).toEqual([]);
  });
});
