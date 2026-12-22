import type { TFunction } from 'i18next';
import { formatBonus } from '@/rules/format';
import { MARTIAL_ARTS_DICE, stateOf, SWAP_CANTRIPS, WEAPON_CLASSES, type ChoiceSpec, type Effect, type Value, type When } from './effects';
import type { EntryType } from './pack';

export interface EffectNames {
  // An entry's name by its slug, of the first of `types` that has one; a slug no entry has gives a readable name.
  entry: (types: EntryType | readonly EntryType[], slug: string) => string;
  // The name of the entry the effect is on, which an action line without a name of its own goes by.
  own: string;
  // A state's name by its reference ("#raging", "rage#raging"), or null when no entry declares it.
  state: (reference: string) => string | null;
  // A companion's, form's or spell's summons' name by its reference, as a creature rule names one, or null when none
  // has it.
  creature: (reference: string) => string | null;
}

// The entries a swap's choice can belong to.
export const CHOICE_OWNERS = ['feature', 'class', 'subclass', 'race', 'subrace', 'background', 'feat'] as const satisfies readonly EntryType[];

function upperFirst(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// "#raging" or "rage#raging" reads "Raging" when no entry declares it.
function referenceName(reference: string): string {
  return upperFirst((reference.split('#').at(-1) ?? reference).replaceAll('-', ' '));
}

function joined(names: readonly string[], t: TFunction): string {
  return names.join(t('automation.namesSeparator'));
}

// "armour class, attacks and damage", or with `or` "celestial, fey or fiend".
function joinedLast(names: readonly string[], or: boolean, t: TFunction): string {
  const last = names.at(-1);
  if (names.length < 2 || last === undefined) {
    return names.join('');
  }
  const separator = or ? t('library.homebrew.effects.summary.lastOrSeparator') : t('automation.states.lastSeparator');
  return `${joined(names.slice(0, -1), t)}${separator}${last}`;
}

function scaledText(text: string, value: { times?: number; divide?: 1 | 2 | 3; round?: 'down' | 'up' }, t: TFunction): string {
  const times = value.times === undefined || value.times === 1 ? text : t('library.homebrew.effects.values.times', { times: value.times, text });
  const divided =
    value.divide === 2
      ? t('library.homebrew.effects.values.half', { text: times })
      : value.divide === 3
        ? t('library.homebrew.effects.values.third', { text: times })
        : times;
  return value.divide !== undefined && value.divide !== 1 && value.round === 'up'
    ? t('library.homebrew.effects.values.roundedUp', { text: divided })
    : divided;
}

function atLeast(text: string, min: number | undefined, t: TFunction): string {
  return min === undefined || min === 0 ? text : t('library.homebrew.effects.values.atLeast', { text, min });
}

// "2", "1 to 3 by level", "Wisdom modifier, at least 1", "half level rounded up".
export function valueText(value: Value, t: TFunction): string {
  switch (value.kind) {
    case 'fixed':
      return String(value.value);
    case 'perLevel': {
      const first = value.values[0] ?? 0;
      const last = value.values.at(-1) ?? first;
      return value.values.every((each) => each === first)
        ? String(first)
        : t('library.homebrew.effects.values.perLevel', { first: value.values.find((each) => each !== 0) ?? first, last });
    }
    case 'abilityModifier': {
      const modifier = t('library.homebrew.effects.values.abilityModifier', { ability: t(`abilities.${value.ability}`) });
      const plus =
        value.plus === undefined || value.plus === 0
          ? modifier
          : value.plus > 0
            ? t('library.homebrew.effects.values.plus', { text: modifier, amount: value.plus })
            : t('library.homebrew.effects.values.minus', { text: modifier, amount: -value.plus });
      return atLeast(plus, value.min, t);
    }
    case 'level':
      return atLeast(scaledText(t('library.homebrew.effects.values.level'), value, t), value.min, t);
    case 'proficiencyBonus':
      return scaledText(t('library.homebrew.effects.values.proficiencyBonus'), value, t);
  }
}

function proficiencySummary(effect: Extract<Effect, { kind: 'proficiency' }>, names: EffectNames, t: TFunction): string {
  switch (effect.type) {
    case 'skill':
      return t(effect.level === 'expertise' ? 'library.homebrew.effects.summary.expertise' : 'library.homebrew.effects.summary.skill', {
        skill: t(`skills.${effect.skill}`),
      });
    case 'save':
      return t('library.homebrew.effects.summary.save', { ability: t(`abilities.${effect.ability}`) });
    case 'armor':
      switch (effect.armor) {
        case 'light':
        case 'medium':
        case 'heavy':
        case 'shield':
          return t(`library.homebrew.effects.summary.armor.${effect.armor}`);
        default:
          return t('library.homebrew.effects.summary.proficientWith', { name: names.entry('item', effect.armor) });
      }
    case 'weapon': {
      const weaponClass = WEAPON_CLASSES.find((candidate) => candidate === effect.weapon);
      return weaponClass === undefined
        ? t('library.homebrew.effects.summary.proficientWith', { name: names.entry('item', effect.weapon) })
        : t(`library.homebrew.effects.summary.weaponClass.${weaponClass}`);
    }
    case 'tool':
      return t('library.homebrew.effects.summary.proficientWith', { name: names.entry('tool', effect.tool) });
    case 'language':
      return t('library.homebrew.effects.summary.language', { name: names.entry('language', effect.language) });
  }
}

function chooseSummary(count: Value, of: ChoiceSpec, t: TFunction): string {
  const thing = of.type === 'spell' && !Array.isArray(of.from) && of.from.maxLevel === 0 ? 'cantrip' : of.type;
  return count.kind === 'fixed'
    ? t(`creationRules.pick.${thing}`, { count: count.value })
    : t('library.homebrew.effects.summary.choose', { things: t(`library.homebrew.effects.summary.things.${thing}`), count: valueText(count, t) });
}

function bonusTarget(effect: Extract<Effect, { kind: 'bonus' }>, names: EffectNames, t: TFunction): string {
  if (effect.spell !== undefined) {
    return t('library.homebrew.effects.summary.spellDamage', { name: names.entry('spell', effect.spell) });
  }
  if (effect.school !== undefined) {
    return t('library.homebrew.effects.summary.schoolDamage', { school: upperFirst(t(`library.schools.${effect.school}`)) });
  }
  const target =
    effect.skill !== undefined
      ? t('library.homebrew.effects.summary.skillChecks', { skill: t(`skills.${effect.skill}`) })
      : effect.ability !== undefined
        ? t(effect.to === 'save' ? 'library.homebrew.effects.summary.abilitySaves' : 'automation.states.abilitySkills', {
            ability: t(`abilities.${effect.ability}`),
          })
        : t(`automation.states.targets.${effect.to}`);
  return effect.weapon === undefined
    ? target
    : t('automation.states.withWeapons', { text: target, weapons: t(`automation.states.weapons.${effect.weapon}`) });
}

function bonusSummary(effect: Extract<Effect, { kind: 'bonus' }>, names: EffectNames, t: TFunction): string {
  const amount = effect.value.kind === 'fixed' ? formatBonus(effect.value.value) : t('library.homebrew.effects.summary.bonusValue', { value: valueText(effect.value, t) });
  const bonus = effect.plusSpellLevel === true ? t('library.homebrew.effects.summary.plusSpellLevel', { value: amount }) : amount;
  return t('library.homebrew.effects.summary.bonus', { target: bonusTarget(effect, names, t), bonus });
}

function advantageRolls(effect: Extract<Effect, { kind: 'advantage' | 'disadvantage' }>, t: TFunction): string {
  switch (effect.on) {
    case 'attack':
      return effect.weapon === undefined ? t('automation.advantages.rolls.attacks') : t(`automation.advantages.rolls.weapons.${effect.weapon}`);
    case 'save':
      return effect.ability === undefined
        ? t('automation.advantages.rolls.anySaves')
        : t('automation.advantages.rolls.saves', { abilities: t(`abilities.${effect.ability}`) });
    case 'check':
      return effect.ability === undefined
        ? t('automation.advantages.rolls.anyChecks')
        : t('automation.advantages.rolls.checks', { abilities: t(`abilities.${effect.ability}`) });
    case 'skill':
      return t('automation.advantages.rolls.skills', { skills: effect.skill === undefined ? '' : t(`skills.${effect.skill}`) });
    case 'initiative':
      return t('automation.advantages.rolls.initiative');
    case 'deathSave':
      return t('automation.advantages.rolls.deathSaves');
  }
}

function speedSummary(effect: Extract<Effect, { kind: 'speed' }>, t: TFunction): string {
  const mode = t(`library.homebrew.effects.summary.speedModes.${effect.mode}`);
  if (effect.set === 'walk') {
    return t('library.homebrew.effects.summary.speedWalk', { mode });
  }
  if (effect.set !== undefined) {
    return t('library.homebrew.effects.summary.speedSet', { mode, feet: effect.set });
  }
  if (effect.bonus?.kind === 'fixed') {
    return t('library.homebrew.effects.summary.speedBonus', { mode, value: effect.bonus.value });
  }
  return t('library.homebrew.effects.summary.speedBonusValue', { mode, value: effect.bonus === undefined ? '0' : valueText(effect.bonus, t) });
}

// A 0 after a number of uses is no limit from that level (EFFECTS.md, Rage at 20th).
function resourceSummary(effect: Extract<Effect, { kind: 'resource' }>, t: TFunction): string {
  const { max } = effect;
  const unlimitedAt = max.kind === 'perLevel' && max.values.at(-1) === 0 ? max.values.findIndex((value, index) => value === 0 && max.values.slice(0, index).some((before) => before > 0)) : -1;
  if (max.kind !== 'perLevel' || unlimitedAt < 0) {
    return t('library.homebrew.effects.summary.resource', { name: effect.name, max: valueText(max, t) });
  }
  const limited: Value = { kind: 'perLevel', values: max.values.slice(0, unlimitedAt) };
  return t('library.homebrew.effects.summary.resourceUnlimited', { name: effect.name, max: valueText(limited, t), level: unlimitedAt + 1 });
}

function noteSummary(effect: Extract<Effect, { kind: 'note' }>, t: TFunction): string {
  const first = effect.perLevel[0] ?? '';
  const last = effect.perLevel.at(-1) ?? first;
  return [
    first === last
      ? t('library.homebrew.effects.summary.note', { label: effect.label, text: first })
      : t('library.homebrew.effects.summary.noteRange', { label: effect.label, first, last }),
    ...(effect.line === undefined ? [] : [t('library.homebrew.effects.summary.noteLine', { line: effect.line })]),
  ].join(t('automation.separator'));
}

function mainSummary(effect: Effect, names: EffectNames, t: TFunction): string {
  switch (effect.kind) {
    case 'proficiency':
      return proficiencySummary(effect, names, t);
    case 'choose':
      return chooseSummary(effect.count, effect.of, t);
    case 'abilityBonus': {
      const parts = { bonus: formatBonus(effect.bonus), ability: t(`abilities.${effect.ability}`) };
      return effect.max === undefined
        ? t('library.homebrew.effects.summary.abilityBonus', parts)
        : t('library.homebrew.effects.summary.abilityBonusMax', { ...parts, max: effect.max });
    }
    case 'abilityMinimum':
      return t('library.homebrew.effects.summary.abilityMinimum', { ability: t(`abilities.${effect.ability}`), value: effect.value });
    case 'speed':
      return speedSummary(effect, t);
    case 'sense': {
      const sense = t('creationRules.sense', { sense: t(`creationRules.senses.${effect.sense}`), range: effect.range });
      return effect.bonus === undefined
        ? sense
        : t('library.homebrew.effects.summary.senseBonus', { sense: t(`creationRules.senses.${effect.sense}`), range: effect.range, bonus: effect.bonus });
    }
    case 'resource':
      return resourceSummary(effect, t);
    case 'state':
      return [t('library.homebrew.effects.summary.state', { name: effect.name }), ...(effect.lasts === undefined ? [] : [effect.lasts])].join(
        t('automation.separator'),
      );
    case 'spells': {
      const always = effect.spells.every((grant) => grant.prepared === 'always');
      const spells = t(always ? 'library.homebrew.effects.summary.alwaysPrepared' : 'library.homebrew.effects.summary.spells', {
        names: joined(effect.spells.map((grant) => names.entry('spell', grant.spell)), t),
      });
      return effect.ability === 'spellcasting'
        ? spells
        : [spells, t('library.homebrew.effects.summary.castWith', { ability: t(`abilities.${effect.ability}`) })].join(t('automation.separator'));
    }
    case 'spellList':
      return t('library.homebrew.effects.summary.spellList', {
        names: joined(
          [
            ...(effect.spells ?? []).map((spell) => names.entry('spell', spell)),
            ...(effect.lists ?? []).map((list) => t('library.homebrew.effects.summary.listSpells', { name: names.entry('class', list) })),
          ],
          t,
        ),
      });
    case 'feature':
      return t('library.homebrew.effects.summary.feature', { name: names.entry('feature', effect.feature) });
    case 'armorClass':
      return t(`library.homebrew.effects.summary.armorClass.${effect.shield ? effect.when : 'noArmorNoShield'}`, {
        formula: [String(effect.base), ...effect.add.map((ability) => t(`abilities.${ability}`))].join(t('library.homebrew.effects.summary.formulaSeparator')),
      });
    case 'bonus':
      return bonusSummary(effect, names, t);
    case 'action':
      return t('library.homebrew.effects.summary.action', {
        type: t(`library.homebrew.effects.summary.actionTypes.${effect.type}`),
        name: effect.name ?? names.own,
      });
    case 'resistance':
      return t('library.homebrew.effects.summary.resistance', { damage: effect.damage });
    case 'ignoresResistance':
      return t('library.homebrew.effects.summary.ignoresResistance', { damage: effect.damage });
    case 'maxHealingDice':
      return t('library.homebrew.effects.summary.maxHealingDice');
    case 'quietArmor':
      return t(`library.homebrew.effects.summary.quietArmor.${effect.category}`);
    case 'criticalRange':
      return t('library.homebrew.effects.summary.criticalRange', { min: effect.min });
    case 'criticalDice':
      return effect.count.kind === 'fixed'
        ? t('library.homebrew.effects.summary.criticalDice', { count: effect.count.value })
        : t('library.homebrew.effects.summary.criticalDiceValue', { value: valueText(effect.count, t) });
    case 'hitDieMinimum':
      return t('library.homebrew.effects.summary.hitDieMinimum');
    case 'immunity':
      return t('library.homebrew.effects.summary.immunity', { to: effect.to });
    case 'advantage':
    case 'disadvantage': {
      const rolls = t(`automation.advantages.${effect.kind}`, { rolls: advantageRolls(effect, t) });
      return effect.against === undefined ? rolls : t('automation.advantages.condition', { text: rolls, against: effect.against });
    }
    case 'note':
      return noteSummary(effect, t);
    case 'naturalWeapon':
      return t('automation.states.naturalWeapon', {
        name: effect.name,
        dice: effect.damage.dice === MARTIAL_ARTS_DICE ? t('library.homebrew.effects.summary.martialArts') : effect.damage.dice,
        type: effect.damage.type,
      });
    case 'swap':
      return effect.of === SWAP_CANTRIPS
        ? t('library.homebrew.effects.summary.swapCantrip')
        : t('library.homebrew.effects.summary.swap', { name: names.entry(CHOICE_OWNERS, effect.of.split('#')[0] ?? effect.of) });
    case 'stateChange':
      return [
        t('library.homebrew.effects.summary.stateChange', { state: stateName(effect.of, names), lasts: effect.lasts }),
        ...(effect.drops === undefined ? [] : [t('library.homebrew.effects.summary.drops', { names: joined(effect.drops, t) })]),
      ].join(t('automation.separator'));
    case 'companion':
      return t('library.homebrew.effects.summary.companion', {
        role: t(`library.homebrew.effects.summary.companionRoles.${effect.role}`),
        name: effect.name,
      });
    case 'creatureRule':
      return creatureRuleSummary(effect, names, t);
  }
}

// A companion, form or summons no entry has goes by its id.
function creatureRuleSummary(effect: Extract<Effect, { kind: 'creatureRule' }>, names: EffectNames, t: TFunction): string {
  const creature = names.creature(effect.on) ?? referenceName(effect.on);
  switch (effect.rule) {
    case 'proficiencyBonus':
      return t('library.homebrew.effects.summary.creatureRules.proficiencyBonus', {
        creature,
        targets: joinedLast(effect.to.map((target) => t(`library.homebrew.effects.summary.creatureTargets.${target}`)), false, t),
      });
    case 'minHitPoints':
      return t('library.homebrew.effects.summary.creatureRules.minHitPoints', { creature, value: valueText(effect.value, t) });
    case 'minScore':
      return t('library.homebrew.effects.summary.creatureRules.minScore', { creature, ability: t(`abilities.${effect.ability}`), value: effect.value });
    case 'attacksPerAction':
      return t('library.homebrew.effects.summary.creatureRules.attacksPerAction', { creature, count: effect.count });
    case 'types':
      return t('library.homebrew.effects.summary.creatureRules.types', {
        creature,
        types: joinedLast(effect.types.map((type) => t(`library.creatureTypes.${type}`)), true, t),
      });
    case 'magicalAttacks':
    case 'noAttacks':
    case 'widen':
    case 'canCast':
    case 'reactionAttack':
      return t(`library.homebrew.effects.summary.creatureRules.${effect.rule}`, { creature });
  }
}

function stateName(reference: string, names: EffectNames): string {
  return names.state(reference) ?? referenceName(reference);
}

function whenOf(effect: Effect): When | undefined {
  return 'when' in effect && effect.kind !== 'armorClass' ? effect.when : undefined;
}

// One plain line for an effect's card: "+2 Dexterity", "Darkvision 60 ft", "Resistant to fire · While Raging".
export function effectSummary(effect: Effect, names: EffectNames, t: TFunction): string {
  const when = whenOf(effect);
  const state = stateOf(effect);
  const unless = effect.kind === 'action' ? effect.unlessState : undefined;
  return [
    mainSummary(effect, names, t),
    ...(when === undefined || when === 'always' ? [] : [t(`library.homebrew.effects.when.${when}`)]),
    ...(state === undefined ? [] : [t('library.homebrew.effects.summary.whileState', { state: stateName(state, names) })]),
    ...(unless === undefined ? [] : [t('library.homebrew.effects.summary.unlessState', { state: stateName(unless, names) })]),
    ...(effect.from === undefined ? [] : [t('library.homebrew.effects.summary.fromLevel', { level: effect.from })]),
  ].join(t('automation.separator'));
}
