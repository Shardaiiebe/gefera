import { describe, expect, it } from 'vitest';
import { newBuild, newCharacter, type Character } from '@/domain/character';
import { derive } from '@/rules/derive';
import { ref, testLibrary, testName, veylan, veylanBuild, veylanItems } from '@/rules/testLibrary';
import { automatedChange } from './automatedChange';

const manual = newCharacter({ id: 'c', campaignId: 'k', name: testName('Veylan'), now: 1 });
const build = { ...newBuild(manual.abilityScores), race: { race: ref('race', 'elf'), subrace: null, label: null } };
const automated: Character = { ...manual, build };

describe('automatedChange', () => {
  it('leaves every change of a manual character as it is', () => {
    const change = { field: 'abilityScore', ability: 'wis', value: 15 } as const;
    expect(automatedChange(manual, change)).toBe(change);
  });

  it('turns a score into the base score and the calculated values into overrides', () => {
    expect(automatedChange(automated, { field: 'abilityScore', ability: 'wis', value: 15 })).toEqual({
      field: 'build',
      value: { ...build, baseScores: { ...build.baseScores, wis: 15 } },
    });
    expect(automatedChange(automated, { field: 'saveProficiency', ability: 'dex', value: true })).toEqual({
      field: 'override',
      value: { key: 'saveProficiency', ability: 'dex', value: true },
    });
    expect(automatedChange(automated, { field: 'skill', skill: 'insight', value: 'proficient' })).toEqual({
      field: 'override',
      value: { key: 'skill', skill: 'insight', value: 'proficient' },
    });
    expect(automatedChange(automated, { field: 'hitPoints', part: 'max', value: 30 })).toEqual({
      field: 'override',
      value: { key: 'maxHitPoints', value: 30 },
    });
    expect(automatedChange(automated, { field: 'armorClass', value: 15 })).toEqual({ field: 'override', value: { key: 'armorClass', value: 15 } });
    expect(automatedChange(automated, { field: 'speed', value: 25 })).toEqual({ field: 'override', value: { key: 'speed', value: 25 } });
  });

  it('keeps play changes and makes the race field the label, empty meaning none', () => {
    const current = { field: 'hitPoints', part: 'current', value: 3 } as const;
    expect(automatedChange(automated, current)).toBe(current);
    expect(automatedChange(automated, { field: 'race', value: 'Mistvale elf' })).toEqual({
      field: 'build',
      value: { ...build, race: { ...build.race, label: 'Mistvale elf' } },
    });
    expect(automatedChange({ ...automated, build: { ...build, race: { ...build.race, label: 'Mistvale elf' } } }, { field: 'race', value: '' })).toEqual({
      field: 'build',
      value: build,
    });
  });
});

describe('automatedChange with the library', () => {
  const library = testLibrary();
  const context = { library, items: veylanItems(library) };
  const character = veylan();
  const sheet = derive({ ...character, build: veylanBuild() }, library, context.items);
  const edited = { ...character, overrides: { ...character.overrides, armorClass: sheet.armorClass.value + 2, skills: { arcana: 'expertise' as const } } };

  it('clears an override set to the value the rules give without it', () => {
    expect(automatedChange(edited, { field: 'armorClass', value: sheet.armorClass.value }, context)).toEqual({
      field: 'override',
      value: { key: 'armorClass', value: null },
    });
    expect(automatedChange(edited, { field: 'skill', skill: 'arcana', value: sheet.skills.arcana.level }, context)).toEqual({
      field: 'override',
      value: { key: 'skill', skill: 'arcana', value: null },
    });
    expect(automatedChange(character, { field: 'override', value: { key: 'initiative', value: sheet.initiative.value } }, context)).toEqual({
      field: 'override',
      value: { key: 'initiative', value: null },
    });
  });

  it('keeps an override that differs from the calculated value', () => {
    expect(automatedChange(character, { field: 'hitPoints', part: 'max', value: sheet.maxHitPoints.value + 4 }, context)).toEqual({
      field: 'override',
      value: { key: 'maxHitPoints', value: sheet.maxHitPoints.value + 4 },
    });
  });
});
