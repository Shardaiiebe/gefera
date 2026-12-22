import type { Character } from '@/domain/character';
import type { CreatureData, CreatureFilter, CreatureNumber } from '@/domain/creature';
import { OTHER_SPEED_MODES } from '@/domain/effects';
import type { Library } from '@/domain/library';
import type { CreatureEntry, LibraryEntryOf } from '@/domain/pack';
import { PLAY_LIMITS, type PlayResult } from '@/domain/play';
import { ABILITIES, abilityModifier, type Ability } from './abilities';
import { termContext } from './companionGrants';
import { companionSheet, type CompanionSheet, type SourcedCreatureRule } from './companionSheet';
import { concentrationSaveDc } from './concentration';
import { widenedFilter } from './creatureFilter';
import { plainNumber } from './creatureNumbers';
import type { ActionLine, BonusPart, DerivedCreatureRule, DerivedState, Sheet, SheetSource } from './derive';
import { applyDamage, damage, heal, type DamageResult } from './hitPoints';
import { SKILL_ABILITY, SKILL_IDS, type SkillId } from './skills';
import { endState, startState } from './states';

type FormState = Pick<DerivedState, 'id'> & { form: Pick<NonNullable<DerivedState['form']>, 'creatures'> };

type DeclaredState = Pick<DerivedState, 'id' | 'within' | 'form'>;

// A line's own creatures replace the pick's filter whole and take no widens (Elemental Wild Shape).
export function formFilter(state: FormState, line: Pick<ActionLine, 'creatures'>, creatureRules: readonly DerivedCreatureRule[]): CreatureFilter {
  if (line.creatures !== null) {
    return line.creatures;
  }
  const widens = creatureRules.flatMap(({ on, rule }) => (on === state.id && rule.rule === 'widen' ? [rule.creatures] : []));
  return widenedFilter(state.form.creatures, widens);
}

// The rules that change the creature of the form, widens apart.
export function formRules(stateId: string, creatureRules: readonly DerivedCreatureRule[]): SourcedCreatureRule[] {
  return creatureRules.flatMap(({ on, rule, source }) => (on === stateId && rule.rule !== 'widen' ? [{ rule, source }] : []));
}

export interface ActiveForm {
  state: DerivedState;
  slug: string;
  // Null when the library lacks the creature.
  entry: LibraryEntryOf<'creature'> | null;
}

export function activeForm(sheet: Pick<Sheet, 'states'>, library: Pick<Library, 'bySlug'>): ActiveForm | null {
  for (const state of sheet.states) {
    const slug = state.form?.picked ?? null;
    if (state.active && slug !== null) {
      return { state, slug, entry: library.bySlug('creature', slug) ?? null };
    }
  }
  return null;
}

// The creature's hit points with the form's rules, as a companion of it would have them.
export function formMaxHitPoints(creature: CreatureData, stateId: string, character: Character, sheet: Sheet): number {
  return companionSheet(creature, termContext(character, sheet, null, null), formRules(stateId, sheet.creatureRules), null).maxHitPoints;
}

// SRD 5.1, Wild Shape: the beast's statistics replace the character's, who keeps Intelligence, Wisdom and Charisma.
export const FORM_ABILITIES: readonly Ability[] = ['str', 'dex', 'con'];

export interface FormView {
  // The creature's name.
  name: string;
  // The creature's numbers resolved against the character, with the form's rules.
  numbers: CompanionSheet;
  // The character's sheet as it is in the form.
  sheet: Sheet;
  // The saves and skills whose bonus is the creature's printed one.
  fromCreature: { saves: Ability[]; skills: SkillId[] };
}

interface Rolled {
  bonus: number;
  bonuses: BonusPart[];
  source: SheetSource | null;
  edited: boolean;
}

// The character's own bonus with the form's modifier, or the creature's printed one when that is higher.
function betterOf<T extends Rolled>(own: T, shift: number, printed: { bonus: CreatureNumber } | undefined, source: SheetSource): { rolled: T; printed: boolean } {
  const bonus = own.bonus + shift;
  const listed = printed === undefined ? null : plainNumber(printed.bonus);
  return listed !== null && listed > bonus
    ? { rolled: { ...own, bonus: listed, bonuses: [], source, edited: false }, printed: true }
    : { rolled: { ...own, bonus }, printed: false };
}

// The sheet in the form, for display only: STR, DEX and CON, AC, speeds, senses and size are the creature's; checks and
// initiative take its modifiers; a save or skill is the better of the character's own with those modifiers and the
// creature's printed bonus; the character's own attacks are gone. Everything else stays the character's.
export function applyForm(sheet: Sheet, creature: CreatureEntry, character: Character, rules: readonly SourcedCreatureRule[]): FormView {
  const numbers = companionSheet(creature, termContext(character, sheet, null, null), rules, null);
  const resolved = numbers.creature;
  const source: SheetSource = { id: creature.id, name: creature.name, level: null };
  const abilityScores = { ...sheet.abilityScores };
  const abilityBreakdown = { ...sheet.abilityBreakdown };
  for (const ability of FORM_ABILITIES) {
    abilityScores[ability] = resolved.scores[ability];
    abilityBreakdown[ability] = { base: resolved.scores[ability], parts: [], cap: null, minimum: null, edited: false };
  }
  const shift = (ability: Ability) => abilityModifier(abilityScores[ability]) - abilityModifier(sheet.abilityScores[ability]);
  const fromCreature: FormView['fromCreature'] = { saves: [], skills: [] };
  const saves = { ...sheet.saves };
  for (const ability of ABILITIES) {
    const { rolled, printed } = betterOf(sheet.saves[ability], shift(ability), resolved.saves.find((save) => save.ability === ability), source);
    saves[ability] = rolled;
    if (printed) {
      fromCreature.saves.push(ability);
    }
  }
  const skills = { ...sheet.skills };
  for (const skill of SKILL_IDS) {
    const { rolled, printed } = betterOf(sheet.skills[skill], shift(SKILL_ABILITY[skill]), resolved.skills.find((listed) => listed.skill === skill), source);
    skills[skill] = rolled;
    if (printed) {
      fromCreature.skills.push(skill);
    }
  }
  const checks = { ...sheet.checks };
  for (const ability of FORM_ABILITIES) {
    checks[ability] = { ...sheet.checks[ability], bonus: sheet.checks[ability].bonus + shift(ability) };
  }
  const { passivePerception, initiative } = sheet;
  const perception = skills.perception.bonus;
  const armorClass = plainNumber(resolved.armorClass.value);
  const { walk } = resolved.speed;
  return {
    name: creature.name,
    numbers,
    fromCreature,
    sheet: {
      ...sheet,
      abilityScores,
      abilityBreakdown,
      saves,
      checks,
      skills,
      initiative: { ...initiative, value: initiative.value + shift('dex'), dexterity: abilityModifier(abilityScores.dex) },
      passivePerception: { ...passivePerception, value: passivePerception.value - passivePerception.perception + perception, perception },
      armorClass: { value: armorClass, edited: false, parts: [{ kind: 'formula', source: creature.name, value: armorClass }], warnings: [] },
      speed: { value: walk, edited: false, base: { source, value: walk }, bonuses: [] },
      speeds: OTHER_SPEED_MODES.flatMap((mode) => {
        const value = resolved.speed[mode];
        return value === undefined ? [] : [{ mode, value, source }];
      }),
      senses: resolved.senses.map(({ sense, range }) => ({ sense, range, source })),
      size: { value: resolved.size, source },
      attacks: [],
    },
  };
}

// The creature first in the recent forms, once, the oldest dropped past the limit.
export function withRecentForm(recentForms: readonly string[], slug: string): string[] {
  return [slug, ...recentForms.filter((each) => each !== slug)].slice(0, PLAY_LIMITS.recentFormsMax);
}

// One use of a line that starts a form: a form already held ends, the costs are spent and the form begins at the
// creature's maximum, first in the recent forms, or nothing changes.
export function startForm(
  character: Character,
  state: string,
  costs: readonly { id: string; amount: number }[],
  slug: string,
  max: number,
  declared: readonly DeclaredState[],
): PlayResult<'notEnough' | 'invalidAmount' | 'tooMany'> {
  const held = declared.filter((each) => each.form !== null && character.states.includes(each.id));
  const reverted = held.reduce((current, each) => endState(current, each.id, declared), character);
  const started = startState(reverted, state, costs, slug);
  return started.ok
    ? { ok: true, character: { ...started.character, formHitPoints: { current: max }, recentForms: withRecentForm(started.character.recentForms, slug) } }
    : started;
}

// Ends a state with the states within it, and the form's hit points when no form holds after.
export function endForm(character: Character, state: string, declared: readonly DeclaredState[]): Character {
  const ended = endState(character, state, declared);
  const holds = declared.some((each) => each.form !== null && ended.states.includes(each.id));
  return holds ? ended : { ...ended, formHitPoints: null };
}

export interface FormDamageResult extends DamageResult {
  // The form dropped to 0 and ended.
  ended: boolean;
  // What the form's hit points didn't take, dealt to the character's own.
  carried: number;
}

// SRD 5.1, Wild Shape: "if you revert as a result of dropping to 0 hit points, any excess damage carries over to your
// normal form". Temporary hit points are the character's and go first; the concentration DC counts the whole hit.
export function damageInForm(
  character: Character,
  amount: number,
  state: string,
  declared: readonly Pick<DerivedState, 'id' | 'within'>[],
): FormDamageResult {
  const form = character.formHitPoints;
  if (form === null) {
    return { ...damage(character, amount), ended: false, carried: 0 };
  }
  const temporary = Math.max(0, character.hitPoints.temporary - amount);
  const toForm = amount - (character.hitPoints.temporary - temporary);
  const concentrating = character.concentration !== null;
  if (toForm < form.current) {
    return {
      character: { ...character, hitPoints: { ...character.hitPoints, temporary }, formHitPoints: { current: form.current - toForm } },
      concentrationDc: concentrating ? concentrationSaveDc(amount) : null,
      ended: false,
      carried: 0,
    };
  }
  const carried = toForm - form.current;
  const hitPoints = applyDamage({ ...character.hitPoints, temporary }, carried);
  const ends = concentrating && hitPoints.current === 0;
  return {
    character: { ...endState(character, state, declared), hitPoints, formHitPoints: null, concentration: ends ? null : character.concentration },
    concentrationDc: concentrating && !ends ? concentrationSaveDc(amount) : null,
    ended: true,
    carried,
  };
}

// Healing in a form heals the form, up to its maximum.
export function healInForm(character: Character, amount: number, max: number): Character {
  const form = character.formHitPoints;
  return form === null ? character : { ...character, formHitPoints: { current: Math.max(form.current, Math.min(max, form.current + amount)) } };
}

// Healing goes to whoever holds the hit points: the form's pool while in a form, else the character. `formMax` is null
// when the form's creature isn't in the library, and then nothing heals.
export function healHolder(character: Character, amount: number, formMax: number | null): Character {
  if (character.formHitPoints === null) {
    return heal(character, amount);
  }
  return formMax === null ? character : healInForm(character, amount, formMax);
}
