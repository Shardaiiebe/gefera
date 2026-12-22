import { ABILITIES, type Ability } from '@/rules/abilities';
import { CHARACTER_LIMITS } from '../character';
import { parseNumberField, parseOptionalNumberField } from '../characterInput';
import { parseEffectList } from '../effectForm';
import type { Effect, MulticlassRules } from '../effects';
import { textFromBlocks } from '../homebrewText';
import { PACK_LIMITS, type ClassEntry } from '../pack';
import type { HitDie } from '../play';
import {
  equipmentFields,
  equipmentFormFrom,
  goldForm,
  parseEquipmentForm,
  parseGold,
  type EquipmentForm,
} from './equipmentForm';
import { FEATURE_LEVEL } from '../packSchema';
import type { ScoreForm } from './requirementForm';
import {
  blankSpellcastingForm,
  LEVEL_CHOICES,
  parseSpellcastingForm,
  spellcastingFormFrom,
  type SpellcastingForm,
} from './spellcastingForm';
import {
  entryBase,
  issuesOf,
  made,
  parseDescription,
  parseName,
  parseRequiredText,
  refused,
  slugOfStamp,
  type HomebrewField,
  type HomebrewFormIssues,
  type HomebrewRow,
  type HomebrewStamp,
  type Parsed,
  type RowField,
} from './shared';

const DEFAULT_ASI_LEVELS = [4, 8, 12, 16, 19] as const;
// The class's three effect lists share their ids, so a change to one can settle the id messages of the others.
export const CLASS_EFFECT_FIELDS = ['effects', 'proficiencies', 'multiclassProficiencies'] as const satisfies readonly HomebrewField[];
export const PREREQUISITE_GROUPS_MAX = ABILITIES.length;

// `prerequisites`: groups of minimum scores, all of one group or all of another.
export interface ClassHomebrewForm {
  type: 'class';
  name: string;
  hitDie: HitDie;
  subclassTitle: string;
  saves: Ability[];
  proficiencies: Effect[];
  multiclassProficiencies: Effect[];
  prerequisites: ScoreForm[];
  spellcasting: SpellcastingForm;
  subclassLevel: string;
  asiLevels: number[];
  equipment: EquipmentForm;
  goldDice: string;
  goldTimes: string;
  effects: Effect[];
  description: string;
}

export function blankScoreForm(): ScoreForm {
  return { str: '', dex: '', con: '', int: '', wis: '', cha: '' };
}

export function blankClassForm(): ClassHomebrewForm {
  return {
    type: 'class',
    name: '',
    hitDie: 'd8',
    subclassTitle: '',
    saves: [],
    proficiencies: [],
    multiclassProficiencies: [],
    prerequisites: [],
    spellcasting: blankSpellcastingForm(),
    subclassLevel: '3',
    asiLevels: [...DEFAULT_ASI_LEVELS],
    equipment: { fixed: [], choices: [] },
    goldDice: '',
    goldTimes: '',
    effects: [],
    description: '',
  };
}

export function prerequisitesFilled(groups: readonly ScoreForm[]): boolean {
  return groups.some((group) => Object.values(group).some((score) => score.trim() !== ''));
}

export function prerequisiteField(group: number, ability: Ability): RowField {
  return `prereq.${String(group)}.${ability}`;
}

export function prerequisiteFields(groups: readonly ScoreForm[]): RowField[] {
  return groups.flatMap((_, group) => ABILITIES.map((ability) => prerequisiteField(group, ability)));
}

function stepFields(prefix: 'cantrips' | 'known', count: number): RowField[] {
  return Array.from({ length: count }, (_, index) => [`${prefix}.${String(index)}.level` as const, `${prefix}.${String(index)}.value` as const]).flat();
}

export function spellcastingFields(form: SpellcastingForm): HomebrewField[] {
  return [
    'startsAt',
    ...stepFields('cantrips', form.cantrips.length),
    ...stepFields('known', form.known.length),
    'known',
    'castingFocus',
    'bookStart',
    'bookPerLevel',
  ];
}

export function classFields(form: ClassHomebrewForm): HomebrewField[] {
  return [
    'name',
    'subclassLevel',
    'subclassTitle',
    'proficiencies',
    'multiclassProficiencies',
    ...prerequisiteFields(form.prerequisites),
    ...spellcastingFields(form.spellcasting),
    ...equipmentFields(form.equipment),
    'goldDice',
    'goldTimes',
    'effects',
    'description',
  ];
}

// The class's own slug, so a list naming itself shows as "this class".
export function classFormFrom(entry: ClassEntry, slug: string): ClassHomebrewForm {
  const { progression } = entry;
  return {
    type: 'class',
    name: entry.name,
    hitDie: entry.hitDie,
    subclassTitle: entry.subclassTitle,
    saves: ABILITIES.filter((ability) => progression.saves.includes(ability)),
    proficiencies: [...progression.proficiencies],
    multiclassProficiencies: [...progression.multiclass.proficiencies],
    prerequisites: progression.multiclass.prerequisites.map((group) => {
      const scores = blankScoreForm();
      for (const { ability, min } of group) {
        scores[ability] = String(min);
      }
      return scores;
    }),
    spellcasting: spellcastingFormFrom(progression.spellcasting, slug, blankSpellcastingForm()),
    subclassLevel: String(progression.subclassLevel),
    asiLevels: [...progression.asiLevels],
    equipment: equipmentFormFrom(progression.startingEquipment),
    ...goldForm(progression.startingGold),
    effects: [...entry.effects],
    description: textFromBlocks(entry.text),
  };
}

type PrerequisitesResult = { ok: true; prerequisites: MulticlassRules['prerequisites'] } | { ok: false; issues: HomebrewFormIssues };

// A group with no score filled in is left out.
function parsePrerequisites(groups: readonly ScoreForm[]): PrerequisitesResult {
  const issues: HomebrewFormIssues = {};
  const parsed: MulticlassRules['prerequisites'] = [];
  groups.forEach((group, index) => {
    const minimums: { ability: Ability; min: number }[] = [];
    for (const ability of ABILITIES) {
      const result = parseOptionalNumberField(group[ability], CHARACTER_LIMITS.abilityScore);
      if (!result.ok) {
        issues[prerequisiteField(index, ability)] = result.issue;
      } else if (result.value !== null) {
        minimums.push({ ability, min: result.value });
      }
    }
    if (minimums.length > 0) {
      parsed.push(minimums);
    }
  });
  return Object.keys(issues).length > 0 ? { ok: false, issues } : { ok: true, prerequisites: parsed };
}

export function parseClassForm(form: ClassHomebrewForm, stamp: HomebrewStamp, kept: ClassEntry | null): Parsed<HomebrewRow<'class'>> {
  const results = {
    name: parseName(form.name),
    subclassTitle: parseRequiredText(form.subclassTitle, PACK_LIMITS.shortTextMaxLength),
    subclassLevel: parseNumberField(form.subclassLevel, FEATURE_LEVEL),
    description: parseDescription(form.description),
  };
  const { name, subclassTitle, subclassLevel, description } = results;
  const prerequisites = parsePrerequisites(form.prerequisites);
  const spellcasting = parseSpellcastingForm(form.spellcasting, slugOfStamp(stamp, 'class'));
  const equipment = parseEquipmentForm(form.equipment);
  const gold = parseGold(form.goldDice, form.goldTimes);
  // Choice, resource and state ids are unique across the class's three effect lists (the pack schema's rule).
  const effects = parseEffectList(form.effects, 'class', [form.proficiencies, form.multiclassProficiencies]);
  const proficiencies = parseEffectList(form.proficiencies, 'class', [form.effects, form.multiclassProficiencies]);
  const multiclass = parseEffectList(form.multiclassProficiencies, 'class', [form.effects, form.proficiencies]);
  if (
    !name.ok ||
    !effects.ok ||
    !subclassTitle.ok ||
    !subclassLevel.ok ||
    !description.ok ||
    !proficiencies.ok ||
    !multiclass.ok ||
    !prerequisites.ok ||
    !spellcasting.ok ||
    !equipment.ok ||
    !gold.ok
  ) {
    return refused({
      ...issuesOf(results),
      ...(effects.ok ? {} : { effects: effects.issue }),
      ...(proficiencies.ok ? {} : { proficiencies: proficiencies.issue }),
      ...(multiclass.ok ? {} : { multiclassProficiencies: multiclass.issue }),
      ...(prerequisites.ok ? {} : prerequisites.issues),
      ...(spellcasting.ok ? {} : spellcasting.issues),
      ...(equipment.ok ? {} : equipment.issues),
      ...(gold.ok ? {} : gold.issues),
    });
  }
  return made('class', stamp, {
    ...entryBase(stamp, name.value, description.value, kept),
    effects: effects.value,
    hitDie: form.hitDie,
    subclassTitle: subclassTitle.value,
    progression: {
      saves: ABILITIES.filter((ability) => form.saves.includes(ability)),
      proficiencies: proficiencies.value,
      multiclass: { prerequisites: prerequisites.prerequisites, proficiencies: multiclass.value },
      spellcasting: spellcasting.spellcasting,
      subclassLevel: subclassLevel.value,
      asiLevels: LEVEL_CHOICES.filter((level) => form.asiLevels.includes(level)),
      startingEquipment: equipment.equipment,
      startingGold: gold.gold,
    },
  });
}
