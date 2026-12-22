import type { TFunction } from 'i18next';
import { ALLY_LIMITS } from '@/domain/ally';
import type { AllyFormText, AttackFormRow } from '@/domain/allyInput';
import type { CreatureAttack, CreatureData, CreatureNumber, CreatureUses } from '@/domain/creature';
import { NAME_MAX_LENGTH } from '@/domain/name';
import type { CreatureEntry } from '@/domain/pack';
import { actionGroups, attackDamageText, attackLine, creatureFacts, speedText, usesText, type CreatureFactKey } from '@/library/creatureView';
import { creatureSummary } from '@/library/libraryView';
import { abilityModifier } from '@/rules/abilities';
import { creatureNumbers } from '@/rules/creatureNumbers';

const FACTS_LEFT_OUT: readonly CreatureFactKey[] = ['armorClass', 'hitPoints', 'speed', 'challenge', 'proficiencyBonus'];

function fixedValue(number: CreatureNumber): number | null {
  if (typeof number === 'number') {
    return number;
  }
  return number.plus.length === 0 ? number.base : null;
}

// An ally has no owner, so a creature whose numbers follow one can't be an ally.
export function hasFixedNumbers(creature: CreatureData): boolean {
  return creatureNumbers(creature).every((number) => fixedValue(number) !== null);
}

function numberText(number: CreatureNumber): string {
  const value = fixedValue(number);
  return value === null ? '' : String(value);
}

function withUses(name: string, uses: CreatureUses | null, t: TFunction): string {
  return uses === null ? name : t('library.creature.withUses', { name, uses: usesText(uses, t) });
}

function entryLine(name: string, text: string, t: TFunction): string {
  return t('allies.fromLibrary.entry', { name, text });
}

function attackDamage(attack: CreatureAttack, t: TFunction): { damage: string; prose: string | null } {
  const damage = attackDamageText(attack, t);
  if (attack.text === null) {
    return { damage, prose: null };
  }
  const joined = damage === '' ? attack.text : t('allies.fromLibrary.damageWithText', { damage, text: attack.text });
  return joined.length <= ALLY_LIMITS.damageMaxLength ? { damage: joined, prose: null } : { damage, prose: attack.text };
}

function fullAttackText(attack: CreatureAttack, t: TFunction): string {
  const line = attackLine(attack, t);
  return attack.text === null ? line : t('allies.fromLibrary.attackWithText', { line, text: attack.text });
}

function aboutText(creature: CreatureData, rows: ReadonlySet<CreatureAttack>, t: TFunction): string {
  const facts = [
    creatureSummary(creature, t),
    ...creatureFacts(creature, t, FACTS_LEFT_OUT).map(({ label, value }) => t('allies.fromLibrary.fact', { label, value })),
  ];
  const traits = creature.traits.map((trait) => entryLine(trait.name, trait.text, t));
  const groups = actionGroups(creature, t).flatMap((group) => {
    const lines = [
      ...group.attacks.flatMap((attack) => {
        const name = withUses(attack.name, attack.uses, t);
        if (!rows.has(attack)) {
          return [entryLine(name, fullAttackText(attack, t), t)];
        }
        const { prose } = attackDamage(attack, t);
        return prose === null ? [] : [entryLine(name, prose, t)];
      }),
      ...group.actions.map((action) => entryLine(withUses(action.name, action.uses, t), action.text, t)),
    ];
    return lines.length === 0 ? [] : [[group.heading, ...lines].join('\n')];
  });
  return [facts.join('\n'), ...(traits.length === 0 ? [] : [traits.join('\n')]), ...groups].join('\n\n');
}

export function allyFormFromCreature(creature: CreatureEntry, t: TFunction): AllyFormText {
  const rows = creature.attacks.slice(0, ALLY_LIMITS.attacksMax);
  const attacks = rows.map(
    (attack, key): AttackFormRow => ({
      key,
      name: withUses(attack.name, attack.uses, t),
      toHit: numberText(attack.toHit),
      damage: attackDamage(attack, t).damage,
    }),
  );
  return {
    name: creature.name.slice(0, NAME_MAX_LENGTH),
    maxHitPoints: numberText(creature.hitPoints.average),
    armorClass: numberText(creature.armorClass.value),
    initiativeBonus: String(abilityModifier(creature.scores.dex)),
    speed: speedText(creature.speed, t),
    attacks,
    about: aboutText(creature, new Set(rows), t),
    nextAttackKey: attacks.length,
  };
}
