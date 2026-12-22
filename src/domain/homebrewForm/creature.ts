import { ABILITIES, abilityModifier, type Ability } from '@/rules/abilities';
import { challengeProficiencyBonus } from '@/rules/creatureNumbers';
import type { SkillId } from '@/rules/skills';
import { CHARACTER_LIMITS } from '../character';
import { parseBonusField, parseNumberField, parseOptionalNumberField, type FieldResult } from '../characterInput';
import type {
  Challenge,
  CreatureAction,
  CreatureAttack,
  CreatureCondition,
  CreatureData,
  CreatureHitDie,
  CreatureNumber,
  CreatureSize,
  CreatureSpeed,
  CreatureType,
} from '../creature';
import { OTHER_SPEED_MODES, type OtherSpeedMode, type SENSES } from '../effects';
import { plainLines, textFromBlocks } from '../homebrewText';
import { entryTextLength, PACK_LIMITS, type CreatureEntry, type TextBlock } from '../pack';
import { CREATURE_LIMITS, EFFECT_LIMITS, GEAR_LIMITS } from '../packSchema';
import {
  blankDamageTraits,
  creatureAlignmentForm,
  damageTraitsForm,
  parseCreatureAlignment,
  parseDamageTraits,
  type CreatureAlignmentPick,
  type DamageTraitsForm,
} from './creatureChoices';
import {
  isBlankNumber,
  numberFields,
  numberForm,
  parseBonusNumber,
  parseCreatureNumber,
  plainNumberForm,
  type NumberForm,
  type NumberResult,
  type TermField,
} from './creatureNumberForm';
import { parseLines } from './creatureParts';
import {
  entryBase,
  issuesOf,
  made,
  parseDescription,
  parseName,
  parseOptionalText,
  parseRequiredText,
  refused,
  type HomebrewField,
  type HomebrewFormIssues,
  type HomebrewRow,
  type HomebrewStamp,
  type Parsed,
} from './shared';

export type CreatureSpeedField = 'walk' | OtherSpeedMode;

export const CREATURE_SPEED_FIELDS = ['walk', ...OTHER_SPEED_MODES] as const satisfies readonly CreatureSpeedField[];

type CreatureNumberField =
  | 'armorClass'
  | 'hitPoints'
  | `skillBonus.${string}`
  | 'hitDiceCount'
  | `saveBonus.${string}`
  | 'passivePerception'
  | 'proficiencyBonus';

export type CreatureField =
  | CreatureNumberField
  | TermField<CreatureNumberField>
  | 'alignment'
  | `speed.${CreatureSpeedField}`
  | `score.${Ability}`
  | `skill.${string}`
  | `sense.${string}`
  | `senseRange.${string}`
  | 'vulnerabilities'
  | 'resistances'
  | 'immunities'
  | `traitName.${string}`
  | `traitText.${string}`
  | 'armorNote'
  | `save.${string}`
  | 'languages';

type Sense = (typeof SENSES)[number];

export interface SkillRowForm {
  skill: SkillId;
  bonus: NumberForm;
}

export interface SenseRowForm {
  sense: Sense;
  range: string;
}

export interface SaveRowForm {
  ability: Ability;
  bonus: NumberForm;
}

export interface TraitRowForm {
  name: string;
  text: string;
}

export interface CreatureHomebrewForm {
  type: 'creature';
  name: string;
  size: CreatureSize;
  creatureType: CreatureType;
  alignment: CreatureAlignmentPick;
  otherAlignment: string;
  armorClass: NumberForm;
  hitPoints: NumberForm;
  speed: Record<CreatureSpeedField, string>;
  scores: Record<Ability, string>;
  challenge: Challenge | null;
  skills: SkillRowForm[];
  senses: SenseRowForm[];
  vulnerabilities: DamageTraitsForm;
  resistances: DamageTraitsForm;
  immunities: DamageTraitsForm;
  conditionImmunities: CreatureCondition[];
  traits: TraitRowForm[];
  attacks: CreatureAttack[];
  actions: CreatureAction[];
  swarm: CreatureSize | null;
  hover: boolean;
  armorNote: string;
  hitDie: CreatureHitDie | null;
  hitDiceCount: NumberForm;
  saves: SaveRowForm[];
  // Left empty, these follow from the skills, scores and challenge.
  passivePerception: NumberForm;
  proficiencyBonus: NumberForm;
  languages: string;
  description: string;
}

export const DAMAGE_TRAIT_FIELDS = ['vulnerabilities', 'resistances', 'immunities'] as const;

export const skillFields = (index: number) => [`skill.${String(index)}`, `skillBonus.${String(index)}`] as const;
export const senseFields = (index: number) => [`sense.${String(index)}`, `senseRange.${String(index)}`] as const;
export const saveFields = (index: number) => [`save.${String(index)}`, `saveBonus.${String(index)}`] as const;
export const traitFields = (index: number) => [`traitName.${String(index)}`, `traitText.${String(index)}`] as const;

export function rowsFields(count: number, fields: (index: number) => readonly HomebrewField[]): HomebrewField[] {
  return Array.from({ length: count }, (_, index) => fields(index)).flat();
}

// Each row's key, then its bonus with the bonus's term rows.
export function bonusRowsFields(
  rows: readonly { bonus: NumberForm }[],
  fields: (index: number) => readonly [HomebrewField, CreatureNumberField],
): HomebrewField[] {
  return rows.flatMap((row, index) => {
    const [keyField, bonusField] = fields(index);
    return [keyField, ...numberFields(bonusField, row.bonus)];
  });
}

export function creatureMoreFields(form: CreatureHomebrewForm): HomebrewField[] {
  return [
    'armorNote',
    ...numberFields('hitDiceCount', form.hitDiceCount),
    ...bonusRowsFields(form.saves, saveFields),
    ...numberFields('passivePerception', form.passivePerception),
    ...numberFields('proficiencyBonus', form.proficiencyBonus),
    'languages',
  ];
}

export function creatureFields(form: CreatureHomebrewForm): HomebrewField[] {
  return [
    'name',
    'alignment',
    ...numberFields('armorClass', form.armorClass),
    ...numberFields('hitPoints', form.hitPoints),
    ...CREATURE_SPEED_FIELDS.map((speed) => `speed.${speed}` as const),
    ...ABILITIES.map((ability) => `score.${ability}` as const),
    ...bonusRowsFields(form.skills, skillFields),
    ...rowsFields(form.senses.length, senseFields),
    ...DAMAGE_TRAIT_FIELDS,
    ...rowsFields(form.traits.length, traitFields),
    ...creatureMoreFields(form),
    'description',
  ];
}

// The passive Perception and proficiency bonus are left out: an edit always shows them.
export function creatureMoreFilled(form: CreatureHomebrewForm): boolean {
  return form.swarm !== null || form.armorNote.trim() !== '' || form.hitDie !== null || form.saves.length > 0 || form.languages.trim() !== '';
}

export function blankCreatureForm(): CreatureHomebrewForm {
  return {
    type: 'creature',
    name: '',
    size: 'medium',
    creatureType: 'beast',
    alignment: 'none',
    otherAlignment: '',
    armorClass: plainNumberForm(''),
    hitPoints: plainNumberForm(''),
    speed: { walk: '30', fly: '', swim: '', climb: '', burrow: '' },
    scores: { str: '10', dex: '10', con: '10', int: '10', wis: '10', cha: '10' },
    challenge: '0',
    skills: [],
    senses: [],
    vulnerabilities: blankDamageTraits(),
    resistances: blankDamageTraits(),
    immunities: blankDamageTraits(),
    conditionImmunities: [],
    traits: [],
    attacks: [],
    actions: [],
    swarm: null,
    hover: false,
    armorNote: '',
    hitDie: null,
    hitDiceCount: plainNumberForm(''),
    saves: [],
    passivePerception: plainNumberForm(''),
    proficiencyBonus: plainNumberForm(''),
    languages: '',
    description: '',
  };
}

export function creatureFormFrom(creature: CreatureEntry): CreatureHomebrewForm {
  const { speed, hitPoints } = creature;
  return {
    type: 'creature',
    name: creature.name,
    size: creature.size,
    creatureType: creature.creatureType,
    ...creatureAlignmentForm(creature.alignment),
    armorClass: numberForm(creature.armorClass.value),
    hitPoints: numberForm(hitPoints.average),
    speed: {
      walk: String(speed.walk),
      fly: speed.fly === undefined ? '' : String(speed.fly),
      swim: speed.swim === undefined ? '' : String(speed.swim),
      climb: speed.climb === undefined ? '' : String(speed.climb),
      burrow: speed.burrow === undefined ? '' : String(speed.burrow),
    },
    scores: {
      str: String(creature.scores.str),
      dex: String(creature.scores.dex),
      con: String(creature.scores.con),
      int: String(creature.scores.int),
      wis: String(creature.scores.wis),
      cha: String(creature.scores.cha),
    },
    challenge: creature.challenge,
    skills: creature.skills.map(({ skill, bonus }) => ({ skill, bonus: numberForm(bonus) })),
    senses: creature.senses.map(({ sense, range }) => ({ sense, range: String(range) })),
    vulnerabilities: damageTraitsForm(creature.vulnerabilities),
    resistances: damageTraitsForm(creature.resistances),
    immunities: damageTraitsForm(creature.immunities),
    conditionImmunities: [...creature.conditionImmunities],
    traits: creature.traits.map((trait) => ({ ...trait })),
    attacks: [...creature.attacks],
    actions: [...creature.actions],
    swarm: creature.swarm,
    hover: speed.hover === true,
    armorNote: creature.armorClass.note ?? '',
    hitDie: hitPoints.dice?.die ?? null,
    hitDiceCount: hitPoints.dice === null ? plainNumberForm('') : numberForm(hitPoints.dice.count),
    saves: creature.saves.map(({ ability, bonus }) => ({ ability, bonus: numberForm(bonus) })),
    passivePerception: passivePerceptionForm(creature.passivePerception),
    proficiencyBonus: numberForm(creature.proficiencyBonus),
    languages: creature.languages ?? '',
    description: textFromBlocks(creature.text),
  };
}

type Group<T> = { ok: true; value: T } | { ok: false; issues: HomebrewFormIssues };

const grouped = <T>(issues: HomebrewFormIssues, value: T): Group<T> =>
  Object.keys(issues).length > 0 ? { ok: false, issues } : { ok: true, value };

type Values<R> = { [K in keyof R]: R[K] extends FieldResult<infer T> ? T : never };

function valuesOf<R extends Partial<Record<HomebrewField, FieldResult<unknown>>>>(results: R): Values<R> | null {
  const values: Partial<Record<string, unknown>> = {};
  for (const [field, result] of Object.entries(results)) {
    if (result === undefined || !result.ok) {
      return null;
    }
    values[field] = result.value;
  }
  return values as Values<R>;
}

const groupsIssues = (groups: readonly Group<unknown>[]): HomebrewFormIssues =>
  groups.reduce<HomebrewFormIssues>((all, group) => (group.ok ? all : { ...all, ...group.issues }), {});

// A key twice is refused on the later row.
function parseKeyedRows<R, T, F extends HomebrewField>(
  rows: readonly R[],
  keyOf: (row: R) => string,
  parseRow: (row: R, valueField: F) => Group<T>,
  fields: (index: number) => readonly [HomebrewField, F],
): Group<T[]> {
  const issues: HomebrewFormIssues = {};
  const parsed: T[] = [];
  rows.forEach((row, index) => {
    const [keyField, valueField] = fields(index);
    if (rows.slice(0, index).some((earlier) => keyOf(earlier) === keyOf(row))) {
      issues[keyField] = { kind: 'duplicate' };
    }
    const result = parseRow(row, valueField);
    if (result.ok) {
      parsed.push(result.value);
    } else {
      Object.assign(issues, result.issues);
    }
  });
  return grouped(issues, parsed);
}

function parseTraits(rows: readonly TraitRowForm[]): Group<CreatureData['traits']> {
  const issues: HomebrewFormIssues = {};
  const parsed: CreatureData['traits'] = [];
  rows.forEach((row, index) => {
    const [nameField, textField] = traitFields(index);
    const name = parseRequiredText(row.name, PACK_LIMITS.nameMaxLength);
    const text = parseLines(row.text, PACK_LIMITS.paragraphMaxLength);
    if (!name.ok) {
      issues[nameField] = name.issue;
    }
    if (!text.ok) {
      issues[textField] = text.issue;
    }
    if (name.ok && text.ok) {
      parsed.push({ name: name.value, text: text.value });
    }
  });
  return grouped(issues, parsed);
}

function parseFly(form: CreatureHomebrewForm): FieldResult<number | null> {
  const fly = parseOptionalNumberField(form.speed.fly, CREATURE_LIMITS.speed);
  return fly.ok && fly.value === null && form.hover ? { ok: false, issue: { kind: 'hoverNeedsFly' } } : fly;
}

// 10 plus the Perception bonus it lists, else plus its Wisdom modifier. A bonus or score that doesn't parse refuses
// the form on its own field, so the number worked out from 10 then is never stored.
function defaultPassivePerception(form: CreatureHomebrewForm): CreatureNumber {
  const index = form.skills.findIndex((row) => row.skill === 'perception');
  const perception = form.skills[index];
  const bonus = perception === undefined ? null : parseBonusNumber(perception.bonus, CREATURE_LIMITS.bonus, skillFields(index)[1]);
  if (bonus?.ok === true) {
    return typeof bonus.value === 'number' ? 10 + bonus.value : { base: 10 + bonus.value.base, plus: bonus.value.plus };
  }
  const wisdom = parseNumberField(form.scores.wis, CHARACTER_LIMITS.abilityScore);
  return 10 + abilityModifier(wisdom.ok ? wisdom.value : 10);
}

// Left empty it is worked out, so with terms its base is typed, a stored 0 too.
const passivePerceptionForm = (number: CreatureNumber): NumberForm =>
  typeof number === 'number' ? numberForm(number) : { ...numberForm(number), base: String(number.base) };

function parsePassivePerception(form: CreatureHomebrewForm): NumberResult<'passivePerception'> {
  const passive = form.passivePerception;
  if (!isBlankNumber(passive)) {
    const parsed = parseCreatureNumber(passive, CREATURE_LIMITS.passivePerception, 'passivePerception');
    return passive.base.trim() === ''
      ? { ok: false, issues: { ...(parsed.ok ? {} : parsed.issues), passivePerception: { kind: 'noBase' } } }
      : parsed;
  }
  const value = defaultPassivePerception(form);
  const { min, max } = CREATURE_LIMITS.passivePerception;
  return typeof value === 'number' && (value < min || value > max)
    ? { ok: false, issues: { passivePerception: { kind: 'workedOutRange', value, min, max } } }
    : { ok: true, value };
}

const defaultProficiencyBonus = (form: CreatureHomebrewForm) => (form.challenge === null ? null : challengeProficiencyBonus(form.challenge));

function parseProficiencyBonus(form: CreatureHomebrewForm): NumberResult<'proficiencyBonus'> {
  const value = isBlankNumber(form.proficiencyBonus) ? defaultProficiencyBonus(form) : null;
  return value === null
    ? parseBonusNumber(form.proficiencyBonus, CREATURE_LIMITS.proficiencyBonus, 'proficiencyBonus')
    : { ok: true, value };
}

function followed(
  field: NumberForm,
  before: CreatureNumber | null,
  after: CreatureNumber | null,
  parse: (text: string) => FieldResult<number>,
): NumberForm {
  if (field.terms.length > 0 || typeof before !== 'number' || after === null || after === before) {
    return field;
  }
  const held = parse(field.base);
  return held.ok && held.value === before ? plainNumberForm('') : field;
}

// A passive Perception or proficiency bonus that holds what the form worked out before a change is blanked, so it
// follows the change. A number that differs from what the form worked out stays.
export function followWorkedOut(before: CreatureHomebrewForm, after: CreatureHomebrewForm): CreatureHomebrewForm {
  return {
    ...after,
    passivePerception: followed(after.passivePerception, defaultPassivePerception(before), defaultPassivePerception(after), (text) =>
      parseNumberField(text, CREATURE_LIMITS.passivePerception),
    ),
    proficiencyBonus: followed(after.proficiencyBonus, defaultProficiencyBonus(before), defaultProficiencyBonus(after), (text) =>
      parseBonusField(text, CREATURE_LIMITS.proficiencyBonus),
    ),
  };
}

// A description left as it was keeps its blocks, as the text area can't show a paragraph's lead or a table. The traits,
// attacks and actions count toward the entry's text limit.
function parseCreatureDescription(form: CreatureHomebrewForm, kept: CreatureEntry | null): FieldResult<TextBlock[]> {
  const description: FieldResult<TextBlock[]> =
    kept !== null && form.description === textFromBlocks(kept.text) ? { ok: true, value: kept.text } : parseDescription(form.description);
  if (!description.ok) {
    return description;
  }
  const total =
    entryTextLength(description.value) +
    form.traits.reduce((sum, trait) => sum + plainLines(trait.text).join('\n').length, 0) +
    form.attacks.reduce((sum, attack) => sum + (attack.text?.length ?? 0), 0) +
    form.actions.reduce((sum, action) => sum + action.text.length, 0);
  return total > PACK_LIMITS.entryTextMax ? { ok: false, issue: { kind: 'creatureText', max: PACK_LIMITS.entryTextMax } } : description;
}

function speedOf(walk: number, others: Record<OtherSpeedMode, number | null>, hover: boolean): CreatureSpeed {
  const speed: CreatureSpeed = { walk };
  for (const mode of OTHER_SPEED_MODES) {
    const feet = others[mode];
    if (feet !== null) {
      speed[mode] = feet;
    }
  }
  return hover ? { ...speed, hover: true } : speed;
}

export function parseCreatureForm(
  form: CreatureHomebrewForm,
  stamp: HomebrewStamp,
  kept: CreatureEntry | null,
): Parsed<HomebrewRow<'creature'>> {
  const score = (ability: Ability) => parseNumberField(form.scores[ability], CHARACTER_LIMITS.abilityScore);
  const otherSpeed = (mode: OtherSpeedMode) => parseOptionalNumberField(form.speed[mode], CREATURE_LIMITS.speed);
  const results = {
    name: parseName(form.name),
    alignment: parseCreatureAlignment(form),
    'speed.walk': parseNumberField(form.speed.walk, GEAR_LIMITS.feet),
    'speed.fly': parseFly(form),
    'speed.swim': otherSpeed('swim'),
    'speed.climb': otherSpeed('climb'),
    'speed.burrow': otherSpeed('burrow'),
    'score.str': score('str'),
    'score.dex': score('dex'),
    'score.con': score('con'),
    'score.int': score('int'),
    'score.wis': score('wis'),
    'score.cha': score('cha'),
    vulnerabilities: parseDamageTraits(form.vulnerabilities, kept?.vulnerabilities ?? null),
    resistances: parseDamageTraits(form.resistances, kept?.resistances ?? null),
    immunities: parseDamageTraits(form.immunities, kept?.immunities ?? null),
    armorNote: parseOptionalText(form.armorNote, PACK_LIMITS.shortTextMaxLength),
    languages: parseOptionalText(form.languages, PACK_LIMITS.textMaxLength),
    description: parseCreatureDescription(form, kept),
  };
  const armorClass = parseCreatureNumber(form.armorClass, CREATURE_LIMITS.armorClass, 'armorClass');
  const hitPoints = parseCreatureNumber(form.hitPoints, CREATURE_LIMITS.hitPoints, 'hitPoints');
  const hitDiceCount: Group<CreatureNumber | null> =
    form.hitDie === null ? { ok: true, value: null } : parseCreatureNumber(form.hitDiceCount, CREATURE_LIMITS.hitDice, 'hitDiceCount');
  const passivePerception = parsePassivePerception(form);
  const proficiencyBonus = parseProficiencyBonus(form);
  const skills = parseKeyedRows(
    form.skills,
    (row) => row.skill,
    (row, field) => {
      const bonus = parseBonusNumber(row.bonus, CREATURE_LIMITS.bonus, field);
      return bonus.ok ? { ok: true, value: { skill: row.skill, bonus: bonus.value } } : bonus;
    },
    skillFields,
  );
  const senses = parseKeyedRows(
    form.senses,
    (row) => row.sense,
    (row, field) => {
      const range = parseNumberField(row.range, EFFECT_LIMITS.senseRange);
      return range.ok ? { ok: true, value: { sense: row.sense, range: range.value } } : { ok: false, issues: { [field]: range.issue } };
    },
    senseFields,
  );
  const saves = parseKeyedRows(
    form.saves,
    (row) => row.ability,
    (row, field) => {
      const bonus = parseBonusNumber(row.bonus, CREATURE_LIMITS.bonus, field);
      return bonus.ok ? { ok: true, value: { ability: row.ability, bonus: bonus.value } } : bonus;
    },
    saveFields,
  );
  const traits = parseTraits(form.traits);
  const values = valuesOf(results);
  if (
    values === null ||
    !armorClass.ok ||
    !hitPoints.ok ||
    !hitDiceCount.ok ||
    !passivePerception.ok ||
    !proficiencyBonus.ok ||
    !skills.ok ||
    !senses.ok ||
    !saves.ok ||
    !traits.ok
  ) {
    return refused({
      ...issuesOf(results),
      ...groupsIssues([armorClass, hitPoints, hitDiceCount, passivePerception, proficiencyBonus, skills, senses, saves, traits]),
    });
  }
  return made('creature', stamp, {
    ...entryBase(stamp, values.name, values.description, kept),
    size: form.size,
    creatureType: form.creatureType,
    swarm: form.swarm,
    alignment: values.alignment,
    armorClass: { value: armorClass.value, note: values.armorNote },
    hitPoints: {
      average: hitPoints.value,
      dice: form.hitDie === null || hitDiceCount.value === null ? null : { die: form.hitDie, count: hitDiceCount.value },
    },
    speed: speedOf(
      values['speed.walk'],
      { fly: values['speed.fly'], swim: values['speed.swim'], climb: values['speed.climb'], burrow: values['speed.burrow'] },
      form.hover,
    ),
    scores: {
      str: values['score.str'],
      dex: values['score.dex'],
      con: values['score.con'],
      int: values['score.int'],
      wis: values['score.wis'],
      cha: values['score.cha'],
    },
    saves: saves.value,
    skills: skills.value,
    senses: senses.value,
    passivePerception: passivePerception.value,
    languages: values.languages,
    challenge: form.challenge,
    proficiencyBonus: proficiencyBonus.value,
    vulnerabilities: values.vulnerabilities,
    resistances: values.resistances,
    immunities: values.immunities,
    conditionImmunities: [...form.conditionImmunities],
    traits: traits.value,
    attacks: [...form.attacks],
    actions: [...form.actions],
  });
}
