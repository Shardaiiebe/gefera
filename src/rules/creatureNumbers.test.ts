import { describe, expect, it } from 'vitest';
import type { Challenge, CreatureNumber } from '@/domain/creature';
import { testCreature } from '@/domain/testPacks';
import { challengeProficiencyBonus, creatureNumbers, followsSpellLevel, needsCasting, plainNumber, resolveCreatureNumber, type CreatureTermContext } from './creatureNumbers';

const ctx: CreatureTermContext = {
  proficiencyBonus: 3,
  abilityModifiers: { str: 1, dex: 2, con: 1, int: 0, wis: 4, cha: -1 },
  level: 7,
  spellcasting: { attack: 7, dc: 15 },
  castLevel: 4,
};

describe('resolveCreatureNumber', () => {
  it('keeps a printed number', () => {
    expect(resolveCreatureNumber(13, ctx)).toBe(13);
    expect(resolveCreatureNumber(-1, ctx)).toBe(-1);
  });

  it.each<[string, CreatureNumber, number]>([
    ['the proficiency bonus', { base: 13, plus: [{ kind: 'proficiencyBonus' }] }, 16],
    ['the class level', { base: 5, plus: [{ kind: 'classLevel' }] }, 12],
    ['the spell attack', { base: 0, plus: [{ kind: 'spellAttack' }] }, 7],
    ['the spell save DC', { base: 0, plus: [{ kind: 'spellDc' }] }, 15],
    ['an ability modifier', { base: 2, plus: [{ kind: 'abilityModifier', ability: 'wis' }] }, 6],
    ['the levels above a spell level', { base: 4, plus: [{ kind: 'spellLevel', above: 2 }] }, 6],
    ['the whole spell level', { base: 0, plus: [{ kind: 'spellLevel', above: 0 }] }, 4],
  ])('adds %s to the base', (_label, number, expected) => {
    expect(resolveCreatureNumber(number, ctx)).toBe(expected);
  });

  it('multiplies a term by its times and adds every term', () => {
    expect(resolveCreatureNumber({ base: 5, plus: [{ kind: 'classLevel', times: 5 }] }, ctx)).toBe(40);
    expect(
      resolveCreatureNumber({ base: 1, plus: [{ kind: 'proficiencyBonus', times: 2 }, { kind: 'spellLevel', above: 3, times: 10 }] }, ctx),
    ).toBe(17);
  });

  it('counts no levels below the spell level and none without a cast level', () => {
    expect(resolveCreatureNumber({ base: 10, plus: [{ kind: 'spellLevel', above: 6 }] }, ctx)).toBe(10);
    expect(resolveCreatureNumber({ base: 10, plus: [{ kind: 'spellLevel', above: 0, times: 2 }] }, { ...ctx, castLevel: null })).toBe(10);
  });

  it('counts a missing casting line as 0', () => {
    const noCasting = { ...ctx, spellcasting: null };
    expect(resolveCreatureNumber({ base: 2, plus: [{ kind: 'spellAttack' }] }, noCasting)).toBe(2);
    expect(resolveCreatureNumber({ base: 0, plus: [{ kind: 'spellDc' }] }, noCasting)).toBe(0);
  });
});

describe('needsCasting', () => {
  it('is true only for a number with a spell attack or save DC term', () => {
    expect(needsCasting(5)).toBe(false);
    expect(needsCasting({ base: 1, plus: [{ kind: 'proficiencyBonus' }] })).toBe(false);
    expect(needsCasting({ base: 0, plus: [{ kind: 'spellAttack' }] })).toBe(true);
    expect(needsCasting({ base: 8, plus: [{ kind: 'proficiencyBonus' }, { kind: 'spellDc' }] })).toBe(true);
  });
});

describe('creatureNumbers', () => {
  it('lists every number of the stat block, hit dice and damage parts included', () => {
    const wolf = testCreature('test-pack', 'wolf', { saves: [{ ability: 'dex', bonus: 4 }], passivePerception: { base: 10, plus: [{ kind: 'proficiencyBonus' }] } });
    expect(creatureNumbers(wolf)).toEqual([13, 11, 2, 4, 3, 4, { base: 10, plus: [{ kind: 'proficiencyBonus' }] }, 2, 4, 2]);
    expect(creatureNumbers({ ...wolf, hitPoints: { average: 11, dice: null }, attacks: [] })).toEqual([13, 11, 4, 3, 4, wolf.passivePerception, 2]);
  });
});

describe('followsSpellLevel', () => {
  it('follows the spell level only for a creature with a spell level term', () => {
    const owl = testCreature('srd-5.1', 'owl', { name: 'Owl' });
    expect(followsSpellLevel(owl)).toBe(false);
    expect(followsSpellLevel({ ...owl, armorClass: { value: { base: 11, plus: [{ kind: 'spellLevel', above: 0 }] }, note: null } })).toBe(true);
  });
});

describe('plainNumber', () => {
  it('reads a number as it is', () => {
    expect(plainNumber(13)).toBe(13);
    expect(plainNumber({ base: 13, plus: [] })).toBe(13);
  });
});

describe('challengeProficiencyBonus', () => {
  it.each<[Challenge, number]>([
    ['0', 2],
    ['1/8', 2],
    ['1/2', 2],
    ['4', 2],
    ['5', 3],
    ['8', 3],
    ['9', 4],
    ['13', 5],
    ['17', 6],
    ['21', 7],
    ['25', 8],
    ['28', 8],
    ['29', 9],
    ['30', 9],
  ])('gives challenge %s a proficiency bonus of %i', (challenge, bonus) => {
    expect(challengeProficiencyBonus(challenge)).toBe(bonus);
  });
});
