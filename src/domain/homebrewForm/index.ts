import type { FieldIssue } from '../characterInput';
import { slugOf } from '../library';
import { isHomebrewPackId, type EntryType, type HomebrewEntry, type LibraryEntry } from '../pack';
import { isStorableHomebrewEntry } from '../packSchema';
import { blankClassForm, classFields, classFormFrom, parseClassForm, type ClassHomebrewForm } from './class';
import { backgroundFields, backgroundFormFrom, blankBackgroundForm, parseBackgroundForm, type BackgroundHomebrewForm } from './background';
import { blankCreatureForm, creatureFields, creatureFormFrom, parseCreatureForm, type CreatureHomebrewForm } from './creature';
import { blankFeatForm, featFields, featFormFrom, parseFeatForm, type FeatHomebrewForm } from './feat';
import { blankFeatureForm, featureFields, featureFormFrom, parseFeatureForm, type FeatureHomebrewForm } from './feature';
import { blankItemForm, ITEM_FIELDS, itemFormFrom, parseItemForm, type ItemHomebrewForm } from './item';
import { blankLanguageForm, LANGUAGE_FIELDS, languageFormFrom, parseLanguageForm, type LanguageHomebrewForm } from './language';
import { blankMagicItemForm, MAGIC_ITEM_FIELDS, magicItemFormFrom, parseMagicItemForm, type MagicItemHomebrewForm } from './magicItem';
import { blankRaceForm, parseRaceForm, RACE_FIELDS, raceFormFrom, type RaceHomebrewForm } from './race';
import type { HomebrewField, HomebrewFormIssues, HomebrewStamp, Parsed } from './shared';
import { blankSpellForm, parseSpellForm, spellFields, spellFormFrom, type SpellHomebrewForm } from './spell';
import { blankSubclassForm, parseSubclassForm, subclassFields, subclassFormFrom, type SubclassHomebrewForm } from './subclass';
import { blankSubraceForm, parseSubraceForm, SUBRACE_FIELDS, subraceFormFrom, type SubraceHomebrewForm } from './subrace';
import { blankToolForm, parseToolForm, TOOL_FIELDS, toolFormFrom, type ToolHomebrewForm } from './tool';

export { blankEquipmentRow, EQUIPMENT_ROWS_MAX } from './background';
export type { BackgroundHomebrewForm, EquipmentRowForm } from './background';
export {
  blankScoreForm,
  CLASS_EFFECT_FIELDS,
  prerequisiteField,
  prerequisiteFields,
  prerequisitesFilled,
  PREREQUISITE_GROUPS_MAX,
  spellcastingFields,
} from './class';
export type { ClassHomebrewForm } from './class';
export {
  bonusRowsFields,
  creatureMoreFields,
  creatureMoreFilled,
  CREATURE_SPEED_FIELDS,
  followWorkedOut,
  DAMAGE_TRAIT_FIELDS,
  rowsFields,
  saveFields,
  senseFields,
  skillFields,
  traitFields,
} from './creature';
export type { CreatureHomebrewForm } from './creature';
export { creatureTraitOptions, matchingTraits, TICKED_DAMAGE_TYPES, WEAPON_DAMAGE_PICKS } from './creatureChoices';
export { newTerm, numberFields, plainNumberForm, termAbilities, termFields, termKinds, withTermKind } from './creatureNumberForm';
export type { CreatureTermKind, NumberForm, TermField, TermForm } from './creatureNumberForm';
export type { CreatureAlignmentPick, DamageTraitsForm, DamageTypePick, TraitOption } from './creatureChoices';
export {
  ACTION_MORE_FIELDS,
  actionFormFrom,
  ATTACK_MORE_FIELDS,
  attackFields,
  attackFormFrom,
  ACTION_FIELDS,
  blankActionForm,
  blankAttackForm,
  blankDamagePart,
  damagePartFields,
  parseActionForm,
  parseAttackForm,
  takenPartNames,
  usesFilled,
  USES_KINDS,
} from './creatureParts';
export type { ActionForm, AttackForm, CreaturePartField, CreaturePartIssues, DamagePartForm, UsesForm } from './creatureParts';
export {
  blankChoice,
  blankOption,
  blankPiece,
  choiceField,
  EQUIPMENT_ROWS_LIMIT,
  equipmentFields,
  equipmentFilled,
  fixedField,
  PIECE_KINDS,
  WEAPON_RANGES,
} from './equipmentForm';
export type { ChoiceForm, EquipmentForm, OptionForm, PieceForm } from './equipmentForm';
export { blankLevelStep, LEVEL_STEPS_MAX } from './levelSteps';
export type { LevelStepForm } from './levelSteps';
export { LEARNS, LEVEL_CHOICES, spellcastingFilled } from './spellcastingForm';
export type { SpellcastingForm } from './spellcastingForm';
export { alwaysField, ALWAYS_PREPARED_MAX, EXPANDED_MAX, subclassEffectsMax } from './subclass';
export type { SubclassHomebrewForm } from './subclass';
export type { FeatHomebrewForm } from './feat';
export { featureFormAt, isLevelled } from './feature';
export type { FeatureHomebrewForm, FeatureOwnerType } from './feature';
export { showsItemEffects } from './item';
export type { ItemHomebrewForm } from './item';
export type { LanguageHomebrewForm } from './language';
export type { MagicItemHomebrewForm } from './magicItem';
export {
  isOtherBackgroundFeature,
  levelRows,
  optionOfOffer,
  ownerOptions,
  parentOffer,
  replaceableAbove,
  subclassClassOffers,
  type LevelMilestone,
  type LevelRow,
  type OwnerOption,
} from './owners';
export type { RaceHomebrewForm } from './race';
export { REPLACES_MAX } from './replacesForm';
export { blankRequirementForm, REQUIREMENT_FIELDS, requirementFilled } from './requirementForm';
export type { RequirementForm } from './requirementForm';
export { hasIssue, HOMEBREW_BOOK, parseDescription } from './shared';
export type { HomebrewField, HomebrewFormIssues, HomebrewRefusal, HomebrewStamp } from './shared';
export type { SpellHomebrewForm } from './spell';
export {
  blankDamageRoll,
  blankSteps,
  damageTable,
  lineField,
  nextStepRow,
  parseSpellLine,
  shiftedLine,
  spellLineFields,
  spellLineFilled,
  stepsFields,
  stepLevels,
} from './spellLineForm';
export type { DamageRollForm, SaveSuccessForm, SpellLineForm, StepsForm, StepsTable } from './spellLineForm';
export {
  blankSummonsForm,
  SUMMONS_PREFIX,
  summonsFields,
  summonsIssuesUnder,
  summonsMoreFields,
  summonsMoreFilled,
  summonsRuleFields,
  summonsRuleMoreFields,
  summonsRuleMoreFilled,
  summonsRulePrefix,
} from './summonsForm';
export type { SummonsField, SummonsForm } from './summonsForm';
export type { SubraceHomebrewForm } from './subrace';
export type { ToolHomebrewForm } from './tool';

// Every entry type but references.
export const HOMEBREW_TYPES = [
  'class',
  'subclass',
  'race',
  'subrace',
  'background',
  'feat',
  'feature',
  'spell',
  'item',
  'magic-item',
  'tool',
  'language',
  'creature',
] as const satisfies readonly EntryType[];

export type HomebrewType = (typeof HOMEBREW_TYPES)[number];

export const HOMEBREW_TYPE_GROUPS = [
  { group: 'character', types: ['class', 'subclass', 'race', 'subrace', 'background', 'feat', 'feature'] },
  { group: 'gear', types: ['spell', 'item', 'magic-item'] },
  { group: 'lists', types: ['tool', 'language'] },
  { group: 'creatures', types: ['creature'] },
] as const satisfies readonly { group: string; types: readonly HomebrewType[] }[];

export type EditableHomebrewEntry = Extract<HomebrewEntry, { type: HomebrewType }>;

export type HomebrewForm =
  | ClassHomebrewForm
  | SubclassHomebrewForm
  | RaceHomebrewForm
  | SubraceHomebrewForm
  | BackgroundHomebrewForm
  | FeatHomebrewForm
  | FeatureHomebrewForm
  | SpellHomebrewForm
  | ItemHomebrewForm
  | MagicItemHomebrewForm
  | ToolHomebrewForm
  | LanguageHomebrewForm
  | CreatureHomebrewForm;

export type HomebrewFormResult = Parsed<EditableHomebrewEntry>;

export function isHomebrewType(type: EntryType): type is HomebrewType {
  return HOMEBREW_TYPES.some((editable) => editable === type);
}

// The library hands out homebrew rows as stored, timestamps included.
export function isEditableHomebrew(entry: LibraryEntry): entry is EditableHomebrewEntry {
  return isHomebrewPackId(entry.packId) && isHomebrewType(entry.type) && 'createdAt' in entry && 'updatedAt' in entry;
}

export function blankHomebrewForm(type: HomebrewType, entries: readonly LibraryEntry[]): HomebrewForm {
  switch (type) {
    case 'class':
      return blankClassForm();
    case 'subclass':
      return blankSubclassForm();
    case 'race':
      return blankRaceForm();
    case 'subrace':
      return blankSubraceForm();
    case 'background':
      return blankBackgroundForm();
    case 'feat':
      return blankFeatForm();
    case 'feature':
      return blankFeatureForm(entries);
    case 'spell':
      return blankSpellForm();
    case 'item':
      return blankItemForm();
    case 'magic-item':
      return blankMagicItemForm();
    case 'tool':
      return blankToolForm();
    case 'language':
      return blankLanguageForm();
    case 'creature':
      return blankCreatureForm();
  }
}

export function homebrewFormFrom(row: EditableHomebrewEntry): HomebrewForm {
  switch (row.type) {
    case 'class':
      return classFormFrom(row.entry, slugOf(row));
    case 'subclass':
      return subclassFormFrom(row.entry);
    case 'race':
      return raceFormFrom(row.entry);
    case 'subrace':
      return subraceFormFrom(row.entry);
    case 'background':
      return backgroundFormFrom(row.entry);
    case 'feat':
      return featFormFrom(row.entry);
    case 'feature':
      return featureFormFrom(row.entry);
    case 'spell':
      return spellFormFrom(row.entry);
    case 'item':
      return itemFormFrom(row.entry);
    case 'magic-item':
      return magicItemFormFrom(row.entry);
    case 'tool':
      return toolFormFrom(row.entry);
    case 'language':
      return languageFormFrom(row.entry);
    case 'creature':
      return creatureFormFrom(row.entry);
  }
}

function parseOfType(form: HomebrewForm, stamp: HomebrewStamp, kept: EditableHomebrewEntry | null): HomebrewFormResult {
  switch (form.type) {
    case 'class':
      return parseClassForm(form, stamp, kept?.type === 'class' ? kept.entry : null);
    case 'subclass':
      return parseSubclassForm(form, stamp, kept?.type === 'subclass' ? kept.entry : null);
    case 'race':
      return parseRaceForm(form, stamp, kept?.type === 'race' ? kept.entry : null);
    case 'subrace':
      return parseSubraceForm(form, stamp, kept?.type === 'subrace' ? kept.entry : null);
    case 'background':
      return parseBackgroundForm(form, stamp, kept?.type === 'background' ? kept.entry : null);
    case 'feat':
      return parseFeatForm(form, stamp, kept?.type === 'feat' ? kept.entry : null);
    case 'feature':
      return parseFeatureForm(form, stamp, kept?.type === 'feature' ? kept.entry : null);
    case 'spell':
      return parseSpellForm(form, stamp, kept?.type === 'spell' ? kept.entry : null);
    case 'item':
      return parseItemForm(form, stamp, kept?.type === 'item' ? kept.entry : null);
    case 'magic-item':
      return parseMagicItemForm(form, stamp, kept?.type === 'magic-item' ? kept.entry : null);
    case 'tool':
      return parseToolForm(form, stamp, kept?.type === 'tool' ? kept.entry : null);
    case 'language':
      return parseLanguageForm(form, stamp, kept?.type === 'language' ? kept.entry : null);
    case 'creature':
      return parseCreatureForm(form, stamp, kept?.type === 'creature' ? kept.entry : null);
  }
}

// `kept`: the entry being edited, whose fields the form doesn't show stay as they were. The pack schema has the last
// word, so a parsed entry can always be stored.
export function parseHomebrewForm(form: HomebrewForm, stamp: HomebrewStamp, kept: EditableHomebrewEntry | null = null): HomebrewFormResult {
  const parsed = parseOfType(form, stamp, kept);
  if (!parsed.ok) {
    return parsed;
  }
  return isStorableHomebrewEntry(parsed.entry) ? parsed : { ok: false, issues: {}, refusal: 'invalid' };
}

function homebrewFields(form: HomebrewForm): readonly HomebrewField[] {
  switch (form.type) {
    case 'class':
      return classFields(form);
    case 'subclass':
      return subclassFields(form);
    case 'race':
      return RACE_FIELDS;
    case 'subrace':
      return SUBRACE_FIELDS;
    case 'background':
      return backgroundFields(form);
    case 'feat':
      return featFields(form);
    case 'feature':
      return featureFields(form);
    case 'spell':
      return spellFields(form);
    case 'item':
      return ITEM_FIELDS;
    case 'magic-item':
      return MAGIC_ITEM_FIELDS;
    case 'tool':
      return TOOL_FIELDS;
    case 'language':
      return LANGUAGE_FIELDS;
    case 'creature':
      return creatureFields(form);
  }
}

export function firstHomebrewIssue(form: HomebrewForm, issues: HomebrewFormIssues): HomebrewField | undefined {
  return homebrewFields(form).find((field) => issues[field] !== undefined);
}

export function withoutHomebrewIssues(issues: HomebrewFormIssues, fields: readonly HomebrewField[]): HomebrewFormIssues {
  const rest: HomebrewFormIssues = {};
  for (const [field, issue] of Object.entries(issues) as [HomebrewField, FieldIssue | undefined][]) {
    if (issue !== undefined && !fields.includes(field)) {
      rest[field] = issue;
    }
  }
  return rest;
}
