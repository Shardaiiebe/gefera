import type { TFunction } from 'i18next';
import { ADVANTAGE_KINDS, BONUS_WEAPON_SCOPES, type AdvantageKind, type WeaponScope } from '@/domain/effects';
import { ABILITIES, type Ability } from '@/rules/abilities';
import type { AdvantageMarker, DerivedAdvantage } from '@/rules/advantages';
import { matchKey } from '@/rules/deriveSources';
import { listed, sourceName } from './automationText';

// The markers in groups by `keyOf`, each group where its first marker stands.
function groupsOf<T extends AdvantageMarker>(markers: readonly T[], keyOf: (marker: T) => string): T[][] {
  const groups = new Map<string, T[]>();
  for (const marker of markers) {
    const key = keyOf(marker);
    groups.set(key, [...(groups.get(key) ?? []), marker]);
  }
  return [...groups.values()];
}

const conditionKey = (marker: AdvantageMarker) => `${marker.kind}|${matchKey(marker.against ?? '')}`;

function abilityNames(abilities: ReadonlySet<Ability>, t: TFunction): string {
  return listed(
    ABILITIES.filter((ability) => abilities.has(ability)).map((ability) => t(`abilities.${ability}`)),
    t,
  );
}

function sameAbilities(one: ReadonlySet<Ability>, other: ReadonlySet<Ability>): boolean {
  return one.size === other.size && [...one].every((ability) => other.has(ability));
}

function abilityRolls(markers: readonly AdvantageMarker[], t: TFunction): string[] {
  const of = (on: 'check' | 'save') => markers.filter((marker) => marker.on === on);
  const abilitiesOf = (on: 'check' | 'save') => new Set(of(on).flatMap((marker) => (marker.ability === null ? [] : [marker.ability])));
  const anyCheck = of('check').some((marker) => marker.ability === null);
  const anySave = of('save').some((marker) => marker.ability === null);
  const checks = abilitiesOf('check');
  const saves = abilitiesOf('save');
  if (!anyCheck && !anySave && checks.size > 0 && sameAbilities(checks, saves)) {
    return [t('automation.advantages.rolls.checksAndSaves', { abilities: abilityNames(checks, t) })];
  }
  const parts: string[] = [];
  if (anyCheck) {
    parts.push(t('automation.advantages.rolls.anyChecks'));
  } else if (checks.size > 0) {
    parts.push(t('automation.advantages.rolls.checks', { abilities: abilityNames(checks, t) }));
  }
  if (anySave) {
    parts.push(t(!anyCheck && checks.size > 0 ? 'automation.advantages.rolls.allSaves' : 'automation.advantages.rolls.anySaves'));
  } else if (saves.size > 0) {
    parts.push(t('automation.advantages.rolls.saves', { abilities: abilityNames(saves, t) }));
  }
  return parts;
}

// Melee and ranged weapon attacks together are "weapon attacks".
function attackRolls(markers: readonly AdvantageMarker[], t: TFunction, item?: string): string[] {
  const attacks = markers.filter((marker) => marker.on === 'attack');
  if (attacks.length === 0) {
    return [];
  }
  if (attacks.some((marker) => marker.weapon === null)) {
    return [t('automation.advantages.rolls.attacks')];
  }
  const scopes = new Set(attacks.map((marker) => marker.weapon));
  const both = scopes.has('melee') && scopes.has('ranged');
  const rest = BONUS_WEAPON_SCOPES.filter((scope: WeaponScope) => scopes.has(scope) && !(both && (scope === 'melee' || scope === 'ranged')));
  return [
    ...(both ? [t('automation.advantages.rolls.weaponAttacks')] : []),
    ...rest.map((scope) =>
      scope === 'thisItem' && item !== undefined
        ? t('automation.advantages.rolls.itemAttacks', { item })
        : t(`automation.advantages.rolls.weapons.${scope}`),
    ),
  ];
}

// The rolls of markers of one kind and condition: "Strength checks and saves", "Insight and Intimidation checks".
export function rollsText(markers: readonly AdvantageMarker[], t: TFunction, item?: string): string {
  const skills = [...new Set(markers.flatMap((marker) => (marker.on === 'skill' && marker.skill !== null ? [marker.skill] : [])))];
  return listed(
    [
      ...abilityRolls(markers, t),
      ...(skills.length === 0 ? [] : [t('automation.advantages.rolls.skills', { skills: listed(skills.map((skill) => t(`skills.${skill}`)), t) })]),
      ...attackRolls(markers, t, item),
      ...(markers.some((marker) => marker.on === 'initiative') ? [t('automation.advantages.rolls.initiative')] : []),
      ...(markers.some((marker) => marker.on === 'deathSave') ? [t('automation.advantages.rolls.deathSaves')] : []),
    ],
    t,
  );
}

function withCondition(text: string, against: string | null, t: TFunction): string {
  return against === null ? text : t('automation.advantages.condition', { text, against });
}

function groupText(group: readonly AdvantageMarker[], t: TFunction): string {
  const [first] = group;
  if (first === undefined) {
    return '';
  }
  return withCondition(t(`automation.advantages.${first.kind}`, { rolls: rollsText(group, t) }), first.against, t);
}

// "Advantage on Strength checks and saves", "Disadvantage on attacks in sunlight": one text per kind and condition.
export function advantageTexts(markers: readonly AdvantageMarker[], t: TFunction): string[] {
  return groupsOf(markers, conditionKey).map((group) => groupText(group, t));
}

// "Advantage on saves against being charmed · From Fey Ancestry", one line per kind, condition and source.
export function advantageLines(advantages: readonly DerivedAdvantage[], t: TFunction): string[] {
  return groupsOf(advantages, (marker) => `${conditionKey(marker)}|${sourceName(marker.source, t)}`).flatMap((group) => {
    const [first] = group;
    return first === undefined
      ? []
      : [[groupText(group, t), t('automation.from', { source: sourceName(first.source, t) })].join(t('automation.separator'))];
  });
}

const itemOf = (marker: DerivedAdvantage, t: TFunction): string | undefined =>
  marker.on === 'attack' && marker.weapon === 'thisItem' ? sourceName(marker.source, t) : undefined;

// The rolls of one kind with their conditions, as the print lists them without sources: "saves against being charmed",
// "attacks with Oathbow against your sworn enemy".
export function conditionedRolls(advantages: readonly DerivedAdvantage[], kind: AdvantageKind, t: TFunction): string[] {
  return groupsOf(
    advantages.filter((marker) => marker.kind === kind),
    (marker) => `${conditionKey(marker)}|${itemOf(marker, t) ?? ''}`,
  ).flatMap((group) => {
    const [first] = group;
    return first === undefined ? [] : [withCondition(rollsText(group, t, itemOf(first, t)), first.against, t)];
  });
}

// The tags of the markers that always hold on one roll: "Advantage", "Disadvantage".
export function advantageTags(markers: readonly AdvantageMarker[], t: TFunction): string[] {
  return ADVANTAGE_KINDS.filter((kind) => markers.some((marker) => marker.kind === kind)).map((kind) =>
    t(`automation.advantages.tags.${kind}`),
  );
}

// Where those markers come from, as parts of the roll's line: "Advantage from Bladesong".
export function advantageParts(advantages: readonly DerivedAdvantage[], t: TFunction): string[] {
  return groupsOf(advantages, (marker) => `${marker.kind}|${sourceName(marker.source, t)}`).flatMap((group) => {
    const [first] = group;
    return first === undefined
      ? []
      : [t('automation.advantages.from', { kind: t(`automation.advantages.tags.${first.kind}`), source: sourceName(first.source, t) })];
  });
}
