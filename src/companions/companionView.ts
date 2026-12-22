import type { TFunction } from 'i18next';
import type { SheetRoll } from '@/dice/sheetRolls';
import type { Character, HitPoints } from '@/domain/character';
import { COMPANION_LIMITS, type Companion, type CompanionFields } from '@/domain/companion';
import type { CompanionRole, CreatureData, CreatureFilter, CreatureType } from '@/domain/creature';
import { libraryRefOf, type LibraryEntryOf } from '@/domain/pack';
import type { LiveValue } from '@/hooks/liveValueState';
import type { ActionGroup, CreatureFactKey } from '@/library/creatureView';
import { upperFirst } from '@/library/libraryView';
import type { AddRefusal } from '@/platform/storage/companions';
import { ABILITIES, abilityModifier, type Ability } from '@/rules/abilities';
import { termContext, type CompanionGrant } from '@/rules/companionGrants';
import { companionSheet, type AppliedCreatureRule, type CompanionSheet, type SourcedCreatureRule } from '@/rules/companionSheet';
import { plainNumber } from '@/rules/creatureNumbers';
import type { DerivedState, Sheet } from '@/rules/derive';
import { formatBonus } from '@/rules/format';
import { withMaxHitPoints } from '@/rules/hitPoints';
import type { SkillId } from '@/rules/skills';

// The stat block lines the companion page shows in cards of their own.
export const IN_OWN_CARDS: readonly CreatureFactKey[] = ['armorClass', 'hitPoints', 'speed', 'saves', 'skills'];

export function companionName(companion: Pick<Companion, 'nickname' | 'creature'>): string {
  return companion.nickname ?? companion.creature.name;
}

export function grantOf(companion: Pick<Companion, 'grant'>, grants: readonly CompanionGrant[]): CompanionGrant | null {
  return companion.grant === null ? null : (grants.find((grant) => grant.key === companion.grant) ?? null);
}

export interface CompanionNumbers {
  sheet: CompanionSheet;
  hitPoints: HitPoints;
}

// Without its grant (added by hand, or not granted any more) a companion is read with the owner as a whole and no rules.
export function companionNumbers(
  companion: Companion,
  owner: Character,
  ownerSheet: Sheet | null,
  grant: CompanionGrant | null,
): CompanionNumbers {
  const sheet = companionSheet(companion.creature, termContext(owner, ownerSheet, grant, companion.castLevel), grant?.rules ?? [], companion.creatureType);
  return { sheet, hitPoints: withMaxHitPoints(companion.hitPoints, sheet.maxHitPoints) };
}

// Owner rules that failed to load would read a granted companion as one added by hand, so nothing writes then.
export function companionReadOnly(
  companion: Pick<Companion, 'setAside'>,
  owner: Pick<Character, 'archived'>,
  ended: string | null,
  rulesFailed: boolean,
): boolean {
  return companion.setAside || owner.archived || ended !== null || rulesFailed;
}

// Held: the page drawn from its last values while a delete or a state's end takes the companion away. `ended` names
// the state its 0 hit points ended.
export interface Held<T> {
  shown: T;
  ended: string | null;
}

// A recorded end stays: a write still pending then only finds the companion gone.
export function nextHeld<T>(current: Held<T> | null, shown: T, ended: string | null | undefined): Held<T> | null {
  if (current !== null && current.ended !== null) {
    return current;
  }
  return ended === undefined ? { shown, ended: null } : ended === null ? null : { shown, ended };
}

// The owner's state names the companion's stored state, so it still does once the grant is gone.
export function companionStateName(
  companion: Pick<Companion, 'state'>,
  grant: CompanionGrant | null,
  states: readonly Pick<DerivedState, 'id' | 'name'>[],
): string | null {
  const held = companion.state === null ? undefined : states.find((state) => state.id === companion.state);
  return held?.name ?? grant?.state?.name ?? null;
}

// "Owl · Find Familiar", "Loose Shadow · While Riptide": the creature when nicknamed, then what grants it.
export function companionRowDetail(
  companion: Pick<Companion, 'nickname' | 'creature' | 'state'>,
  grant: CompanionGrant | null,
  states: readonly Pick<DerivedState, 'id' | 'name'>[],
  t: TFunction,
): string | null {
  const state = companionStateName(companion, grant, states);
  const parts = [
    ...(companion.nickname === null ? [] : [companion.creature.name]),
    ...(state !== null ? [t('companions.whileState', { state })] : grant === null ? [] : [grant.source.name]),
  ];
  return parts.length === 0 ? null : parts.join(t('companions.separator'));
}

// "Familiar of Brom", led by the creature when nicknamed.
export function companionSubtitle(companion: Pick<Companion, 'nickname' | 'creature' | 'role'>, owner: string, t: TFunction): string {
  const of = t(`companions.of.${companion.role}`, { owner });
  return companion.nickname === null ? of : [companion.creature.name, of].join(t('companions.separator'));
}

export interface AddOption {
  key: string;
  label: string;
  // One opens the picker for it, more ask which first. None leaves the button off.
  grants: CompanionGrant[];
  noneFits: CompanionGrant[];
}

export function addLabel(grant: Pick<CompanionGrant, 'role' | 'name'>, t: TFunction): string {
  return grant.role === 'summon' ? t('companions.addNamed', { name: grant.name }) : t(`companions.add.${grant.role}`);
}

// One Add button per role, "Add familiar" for every familiar grant, and one per summons: "Add Shadow".
export function addOptions(offers: readonly { grant: CompanionGrant; offer: AddOffer }[], t: TFunction): AddOption[] {
  const buttons = new Map<string, AddOption>();
  for (const { grant, offer } of offers) {
    if (offer === 'hidden') {
      continue;
    }
    const key = grant.role === 'summon' ? grant.key : `role:${grant.role}`;
    const button = buttons.get(key) ?? { key, label: addLabel(grant, t), grants: [], noneFits: [] };
    (offer === 'button' ? button.grants : button.noneFits).push(grant);
    buttons.set(key, button);
  }
  return [...buttons.values()];
}

// The line under a grant in the Add choice: what grants it, unless that has the grant's own name (Steel Defender).
export function grantChoiceDetail(grant: Pick<CompanionGrant, 'name' | 'source'>): string | null {
  return grant.source.name === grant.name ? null : grant.source.name;
}

// A summons goes by its grant's name, and by "companion" once that grant is gone.
export function oneAtATimeText(role: CompanionRole, grant: CompanionGrant | null, t: TFunction): string {
  if (role === 'summon' && grant !== null) {
    return t('companions.oneAtATime', { what: grant.name });
  }
  return t('companions.oneAtATime', { what: t(`companions.roleNouns.${role === 'summon' ? 'companion' : role}`) });
}

export function addRefusalText(reason: AddRefusal, grant: CompanionGrant | null, t: TFunction): string {
  switch (reason) {
    case 'stateEnded':
      return t('companions.stateEnded', { state: grant?.state?.name ?? '' });
    case 'oneAtATime':
      return oneAtATimeText(grant?.role ?? 'companion', grant, t);
    case 'tooMany':
      return t('sheet.entryLimit', { max: COMPANION_LIMITS.perCharacter });
  }
}

// Why a Use or a Cast that brings a companion up is off: the companions are still loading or failed to load.
export function companionsNotReadyText(companions: LiveValue<unknown>['status'], t: TFunction): string | null {
  if (companions === 'ready') {
    return null;
  }
  return companions === 'loading' ? t('companions.wait.loading') : t('companions.wait.failed');
}

// What a grant offers: the creatures its filter allows at its level (every creature without one), the rules that
// make the owner pick a type, the spell level a summons is cast at, and the level it was just cast at, which isn't
// asked then.
export interface CreatureOffer {
  filter: { creatures: CreatureFilter; level: number } | null;
  rules: readonly SourcedCreatureRule[];
  spellLevel: number | null;
  castLevel: number | null;
}

export function creatureOffer(grant: CompanionGrant | null, castLevel: number | null): CreatureOffer {
  return grant === null
    ? { filter: null, rules: [], spellLevel: null, castLevel: null }
    : { filter: { creatures: grant.filter, level: grant.level }, rules: grant.rules, spellLevel: grant.spellLevel, castLevel };
}

// The fields of a companion of the grant, its hit points worked out by the rules. A companion added by hand has none.
export function grantedFields(
  owner: Character,
  ownerSheet: Sheet | null,
  grant: CompanionGrant | null,
  entry: LibraryEntryOf<'creature'>,
  choice: Pick<CompanionFields, 'creatureType' | 'castLevel'>,
): CompanionFields {
  const numbers = companionSheet(entry.entry, termContext(owner, ownerSheet, grant, choice.castLevel), grant?.rules ?? [], choice.creatureType);
  return {
    grant: grant?.key ?? null,
    role: grant?.role ?? 'companion',
    state: grant?.state?.key ?? null,
    nickname: null,
    creature: entry.entry,
    libraryRef: libraryRefOf(entry),
    castLevel: choice.castLevel,
    creatureType: choice.creatureType,
    maxHitPoints: numbers.maxHitPoints,
  };
}

export type AddOffer = 'button' | 'noneFits' | 'hidden';

// A grant held in a state brings its one fitting creature up by itself, so it offers a button only when more fit.
export function addOffer(grant: CompanionGrant, fitting: number): AddOffer {
  if (fitting === 0) {
    return 'noneFits';
  }
  return grant.state !== null && fitting === 1 ? 'hidden' : 'button';
}

export function atCompanionLimit(companions: readonly Companion[]): boolean {
  return companions.length >= COMPANION_LIMITS.perCharacter;
}

// The types the owner picks from: those of the `types` rules, unless the creature already is one of them.
export function typeChoices(rules: readonly SourcedCreatureRule[], creature: Pick<CreatureData, 'creatureType'>): CreatureType[] | null {
  const types = [...new Set(rules.flatMap(({ rule }) => (rule.rule === 'types' ? rule.types : [])))];
  return types.length === 0 || types.includes(creature.creatureType) ? null : types;
}

// The slot levels a summons can be cast at, its own level first.
export function castLevels(spellLevel: number): number[] {
  const { min, max } = COMPANION_LIMITS.castLevel;
  const from = Math.min(max, Math.max(min, spellLevel));
  return Array.from({ length: max - from + 1 }, (_, index) => from + index);
}

function joinedAnd(names: readonly string[], t: TFunction): string {
  const last = names.at(-1);
  if (names.length < 2 || last === undefined) {
    return names.join('');
  }
  return `${names.slice(0, -1).join(t('automation.namesSeparator'))}${t('automation.states.lastSeparator')}${last}`;
}

function ruleText(rule: AppliedCreatureRule, sheet: CompanionSheet, ownType: CreatureType, t: TFunction): string | null {
  switch (rule.rule) {
    case 'proficiencyBonus':
      return t('companions.rules.proficiencyBonus', { targets: joinedAnd(rule.to.map((target) => t(`companions.ruleTargets.${target}`)), t) });
    case 'minHitPoints':
      return t('companions.rules.minHitPoints', { value: rule.value });
    case 'minScore':
      return t('companions.rules.minScore', { ability: t(`abilities.${rule.ability}`), value: rule.value });
    case 'attacksPerAction':
      return t('companions.rules.attacksPerAction', { count: rule.count });
    case 'types':
      return sheet.creatureType === ownType
        ? null
        : upperFirst(t('companions.rules.types', { type: t(`library.creatureTypes.${sheet.creatureType}`), own: t(`library.creatureTypes.${ownType}`) }));
    case 'widen':
      return null;
    case 'magicalAttacks':
    case 'noAttacks':
    case 'canCast':
    case 'reactionAttack':
      return t(`companions.rules.${rule.rule}`);
  }
}

// One line per rule the companion follows, what then where: "Magical attacks · Exceptional Training".
export function ruleLines(sheet: CompanionSheet, ownType: CreatureType, t: TFunction): string[] {
  return sheet.rules.flatMap(({ rule, source }) => {
    const text = ruleText(rule, sheet, ownType, t);
    return text === null ? [] : [[text, source.name].join(t('companions.separator'))];
  });
}

// Stands above the attacks, or in their place when `attacks` is false.
export function attacksNote(
  group: Pick<ActionGroup, 'attacks'>,
  sheet: Pick<CompanionSheet, 'attacksHidden' | 'reactionAttackOnly'>,
  t: TFunction,
): { text: string; attacks: boolean } | null {
  if (group.attacks.length === 0) {
    return null;
  }
  if (sheet.attacksHidden) {
    return { text: t('companions.cantAttack'), attacks: false };
  }
  return sheet.reactionAttackOnly ? { text: t('companions.reactionAttack'), attacks: true } : null;
}

type D20SheetRoll = Extract<SheetRoll, { kind: 'd20' }>;

// An ability check, with a line naming its parts when a rule adds to it: "Dexterity +2 · Primal Bond +2".
export function checkRoll(sheet: Pick<CompanionSheet, 'checks' | 'creature'>, ability: Ability, t: TFunction): D20SheetRoll {
  const { bonus, bonuses } = sheet.checks[ability];
  const part = (name: string, value: number) => t('automation.parts.bonus', { name, bonus: formatBonus(value) });
  const line =
    bonuses.length === 0
      ? null
      : [part(t(`abilities.${ability}`), abilityModifier(sheet.creature.scores[ability])), ...bonuses.map((each) => part(each.source.name, each.value))].join(
          t('automation.separator'),
        );
  return { kind: 'd20', roll: { kind: 'check', ability }, bonus, line };
}

export function checkRolls(sheet: Pick<CompanionSheet, 'checks' | 'creature'>, t: TFunction): Record<Ability, SheetRoll> {
  return Object.fromEntries(ABILITIES.map((ability) => [ability, checkRoll(sheet, ability, t)])) as Record<Ability, SheetRoll>;
}

export function saveRolls(sheet: Pick<CompanionSheet, 'saveBonuses'>): { ability: Ability; roll: D20SheetRoll }[] {
  return ABILITIES.map((ability) => ({ ability, roll: { kind: 'd20', roll: { kind: 'save', ability }, bonus: sheet.saveBonuses[ability], line: null } }));
}

// Only the skills the stat block lists; any other is an ability check.
export function skillRolls(sheet: Pick<CompanionSheet, 'creature'>): { skill: SkillId; roll: D20SheetRoll }[] {
  return sheet.creature.skills.map(({ skill, bonus }) => ({ skill, roll: { kind: 'd20', roll: { kind: 'skill', skill }, bonus: plainNumber(bonus), line: null } }));
}
