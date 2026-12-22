import { describe, expect, it } from 'vitest';
import type { ArmorData, Spellcasting, Value, WeaponData } from '@/domain/effects';
import { ABILITIES, abilityModifier, type Ability } from './abilities';
import { armorClass } from './armorClass';
import { attacks, spellAttackBonus, spellSaveDc, type Attack, type EquippedWeapon } from './attacks';
import { CLASS_DEFAULTS } from './classDefaults';
import { maxHitPoints } from './hitPointsPerLevel';
import { proficiencyBonus } from './level';
import { preparedCount } from './preparedCount';
import { spellSlots } from './spellSlots';
import { evaluate } from './value';
import { levelForXp, xpToNextLevel } from './xp';

// Veylan, the level 4 Tide cleric used as a worked example. The scores are the calculated ones; the
// weapon and armour numbers are the SRD 5.1 equipment tables.
const SCORES: Record<Ability, number> = { str: 8, dex: 16, con: 13, int: 10, wis: 17, cha: 12 };
const MODIFIERS = Object.fromEntries(ABILITIES.map((ability) => [ability, abilityModifier(SCORES[ability])])) as Record<
  Ability,
  number
>;
const LEVEL = 4;
const PB = proficiencyBonus(LEVEL);

const WEAPON_PROFICIENCIES = ['simple', 'shortsword', 'longbow', 'Rapier'];

const leather: ArmorData = {
  category: 'light',
  base: 11,
  dexBonus: true,
  maxDex: null,
  strength: null,
  stealthDisadvantage: false,
  bonus: 0,
};

const weapon = (name: string, slug: string, data: Partial<WeaponData>): EquippedWeapon => ({
  name,
  slug,
  weapon: {
    class: 'simple',
    range: 'melee',
    damage: null,
    versatile: null,
    properties: [],
    reach: null,
    bonus: 0,
    base: null,
    ...data,
  },
});

const WEAPONS: EquippedWeapon[] = [
  weapon('Rapier', 'rapier', { class: 'martial', damage: { dice: '1d8', type: 'piercing' }, properties: ['finesse'] }),
  weapon('Shortsword', 'shortsword', {
    class: 'martial',
    damage: { dice: '1d6', type: 'piercing' },
    properties: ['finesse', 'light'],
  }),
  weapon('Crossbow, light', 'crossbow-light', {
    range: 'ranged',
    damage: { dice: '1d8', type: 'piercing' },
    properties: ['ammunition', 'loading', 'two-handed'],
    reach: { normal: 80, long: 320 },
  }),
  weapon('Dagger', 'dagger', {
    damage: { dice: '1d4', type: 'piercing' },
    properties: ['finesse', 'light', 'thrown'],
    reach: { normal: 20, long: 60 },
  }),
];

function clericSpellcasting(): Spellcasting {
  const spellcasting = CLASS_DEFAULTS.cleric?.spellcasting ?? null;
  if (spellcasting === null) {
    throw new Error('The cleric has no spellcasting.');
  }
  return spellcasting;
}

function summary({ source, mode, toHit, damage, range }: Attack) {
  return {
    name: source.kind === 'weapon' ? source.name : 'unarmed',
    mode,
    toHit,
    damage: damage === null ? null : `${damage.dice ?? ''}+${String(damage.modifier)}`,
    range,
  };
}

describe('Veylan at level 4', () => {
  it('has proficiency bonus +2', () => {
    expect(PB).toBe(2);
  });

  it('has 27 hit points from a d8 at max and three averages with Con +1', () => {
    const levels = [1, 2, 3, 4].map((characterLevel) => ({
      characterLevel,
      die: 'd8' as const,
      hitPoints: characterLevel === 1 ? ({ kind: 'max' } as const) : ({ kind: 'average' } as const),
    }));
    expect(maxHitPoints(levels, MODIFIERS.con, 0)).toBe(27);
  });

  it('has AC 14 in leather armour', () => {
    const result = armorClass({
      abilityModifiers: MODIFIERS,
      strength: SCORES.str,
      equipped: [{ name: 'Leather armor', armor: leather }],
      formulas: [],
      bonuses: [],
      armorProficiencies: ['light', 'medium', 'shield'],
      weapons: 0,
      override: null,
    });
    expect(result).toMatchObject({ value: 14, warnings: [] });
  });

  it('casts cleric spells at +5 and DC 13 and prepares 7', () => {
    const { ability, prepares } = clericSpellcasting();
    expect(spellAttackBonus(MODIFIERS[ability], PB)).toBe(5);
    expect(spellSaveDc(MODIFIERS[ability], PB)).toBe(13);
    expect(preparedCount(prepares, MODIFIERS[ability], LEVEL)).toBe(7);
  });

  it('casts the high elf cantrip with Intelligence at +2 and DC 10', () => {
    expect(spellAttackBonus(MODIFIERS.int, PB)).toBe(2);
    expect(spellSaveDc(MODIFIERS.int, PB)).toBe(10);
  });

  it('has 4 first-level and 3 second-level slots and knows 4 cantrips', () => {
    const spellcasting = clericSpellcasting();
    expect(spellSlots([{ spellcasting, level: LEVEL }])).toEqual([4, 3, 0, 0, 0, 0, 0, 0, 0]);
    expect(spellcasting.cantripsKnown?.[LEVEL - 1]).toBe(4);
  });

  it('has one Channel Divinity', () => {
    const channelDivinity: Value = { kind: 'perLevel', values: [0, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 3] };
    expect(evaluate(channelDivinity, { level: LEVEL, abilityModifiers: MODIFIERS, proficiencyBonus: PB })).toBe(1);
  });

  it('attacks with the four weapons at +5 and an unarmed strike', () => {
    const result = attacks({
      weapons: WEAPONS,
      abilityModifiers: MODIFIERS,
      proficiencyBonus: PB,
      weaponProficiencies: WEAPON_PROFICIENCIES,
      bonuses: [],
      notes: [],
    });
    expect(result.map(summary)).toEqual([
      { name: 'Rapier', mode: 'melee', toHit: 5, damage: '1d8+3', range: null },
      { name: 'Shortsword', mode: 'melee', toHit: 5, damage: '1d6+3', range: null },
      { name: 'Crossbow, light', mode: 'ranged', toHit: 5, damage: '1d8+3', range: { normal: 80, long: 320 } },
      { name: 'Dagger', mode: 'melee', toHit: 5, damage: '1d4+3', range: null },
      { name: 'Dagger', mode: 'thrown', toHit: 5, damage: '1d4+3', range: { normal: 20, long: 60 } },
      { name: 'unarmed', mode: 'melee', toHit: 1, damage: '+0', range: null },
    ]);
  });

  it('is at the level its 2,700 XP give, with 6,500 needed for level 5', () => {
    expect(levelForXp(2700)).toBe(LEVEL);
    expect(xpToNextLevel(LEVEL)).toBe(6500);
  });
});
