import { applyChange, type ChangeContext } from '@/domain/applyChange';
import type { Build, Character, CharacterChange, OverrideChange } from '@/domain/character';
import { derive, type Sheet } from '@/rules/derive';

// On a character filled in from the rules the sheet's fields edit the inputs: a score field the base score, the
// calculated values their override, the race field the label shown instead of the race's name.
export function automatedChange(character: Character, change: CharacterChange, context?: ChangeContext): CharacterChange {
  const { build } = character;
  if (build === null) {
    return change;
  }
  const mapped = mappedChange(build, change);
  return mapped.field === 'override' && context !== undefined
    ? { field: 'override', value: withoutNeedlessOverride({ ...character, build }, mapped.value, context) }
    : mapped;
}

function mappedChange(build: Build, change: CharacterChange): CharacterChange {
  switch (change.field) {
    case 'abilityScore':
      return { field: 'build', value: { ...build, baseScores: { ...build.baseScores, [change.ability]: change.value } } };
    case 'saveProficiency':
      return { field: 'override', value: { key: 'saveProficiency', ability: change.ability, value: change.value } };
    case 'skill':
      return { field: 'override', value: { key: 'skill', skill: change.skill, value: change.value } };
    case 'armorClass':
    case 'speed':
      return { field: 'override', value: { key: change.field, value: change.value } };
    case 'hitPoints':
      return change.part === 'max' ? { field: 'override', value: { key: 'maxHitPoints', value: change.value } } : change;
    case 'race':
      return build.race === null
        ? change
        : { field: 'build', value: { ...build, race: { ...build.race, label: change.value === '' ? null : change.value } } };
    default:
      return change;
  }
}

function withoutNeedlessOverride(character: Character & { build: Build }, override: OverrideChange, context: ChangeContext): OverrideChange {
  if (override.value === null) {
    return override;
  }
  const cleared = applyChange(character, { field: 'override', value: { ...override, value: null } });
  const sheet = derive({ ...cleared, build: character.build }, context.library, context.items);
  return calculatedValue(sheet, override) === override.value ? { ...override, value: null } : override;
}

function calculatedValue(sheet: Sheet, override: OverrideChange): number | boolean | string | undefined {
  switch (override.key) {
    case 'maxHitPoints':
    case 'armorClass':
    case 'speed':
    case 'initiative':
      return sheet[override.key].value;
    case 'abilityScore':
      return sheet.abilityScores[override.ability];
    case 'saveProficiency':
      return sheet.saves[override.ability].proficient;
    case 'skill':
      return sheet.skills[override.skill].level;
    case 'spellSlot':
      return sheet.spellSlots[override.level - 1];
    case 'resource':
      return sheet.resources.find((resource) => resource.id === override.source)?.max;
    case 'spellAttack':
      return sheet.spellcasting.find((line) => line.key === override.source)?.attack;
    case 'spellDc':
      return sheet.spellcasting.find((line) => line.key === override.source)?.dc;
  }
}
