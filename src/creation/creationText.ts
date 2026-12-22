import type { TFunction } from 'i18next';
import { COINS, type Coins } from '@/domain/coins';
import type { Draft, DraftPart, MissingField, PartState } from '@/domain/draft';
import type { ClassProgression, EquipmentOption, EquipmentPiece, SpellSchools } from '@/domain/effects';
import type { Library } from '@/domain/library';
import type { BackgroundEntry } from '@/domain/pack';
import { slugLabel } from '@/characters/automationText';
import { upperFirst } from '@/library/libraryView';
import { ABILITIES, type Ability } from '@/rules/abilities';
import { freeArrayValues, pointsLeft } from '@/rules/abilityMethods';
import type { AcPart } from '@/rules/armorClass';
import type { AbilityPart, OpenChoice } from '@/rules/derive';
import { formatBonus } from '@/rules/format';
import type { HitPointPart } from '@/rules/hitPointsPerLevel';
import type { OptionLabel } from './draftBuild';

function isAbility(field: MissingField): field is Ability {
  return ABILITIES.some((ability) => ability === field);
}

function missingFieldLabel(field: MissingField, t: TFunction): string {
  return isAbility(field) ? t(`abilities.${field}`) : t(`creation.missingFields.${field}`);
}

export function partStatusText(state: PartState, t: TFunction): string {
  switch (state.status) {
    case 'done':
      return t('creation.status.done');
    case 'notStarted':
      return t('creation.status.notStarted');
    case 'unavailable':
      return t('creation.status.unavailable');
    case 'choices':
      return [
        ...(state.open > 0 ? [t('creation.status.choicesOpen', { count: state.open })] : []),
        ...(state.over > 0 ? [t('creation.status.tooMany', { count: state.over })] : []),
      ].join(t('creation.fieldsSeparator'));
    case 'missing':
      return t('creation.status.missing', {
        fields: state.missing.map((field) => missingFieldLabel(field, t)).join(t('creation.fieldsSeparator')),
      });
  }
}

export function methodStatusText(
  { abilityMethod, pointBuyBudget, abilityScores }: Pick<Draft, 'abilityMethod' | 'pointBuyBudget' | 'abilityScores'>,
  t: TFunction,
): string {
  switch (abilityMethod) {
    case 'manual':
      return '';
    case 'pointBuy':
      return t('creation.pointsLeft', { left: pointsLeft(abilityScores, pointBuyBudget), budget: pointBuyBudget });
    case 'standardArray': {
      const free = freeArrayValues(abilityScores);
      return free.length === 0
        ? t('creation.arrayAllUsed')
        : t('creation.arrayFree', { values: free.join(t('creation.valuesSeparator')) });
    }
  }
}

// Part names can hold commas, so the parts are not separated by commas.
function partsText(parts: readonly DraftPart[], t: TFunction): string {
  return parts.map((part) => t(`creation.parts.${part}`)).join(t('creation.partsSeparator'));
}

export function stillToDoText(parts: readonly DraftPart[], t: TFunction): string {
  return t('creation.stillToDo', { parts: partsText(parts, t) });
}

export function notInLibraryText(parts: readonly DraftPart[], t: TFunction): string {
  return t('creation.notInLibrary', { parts: partsText(parts, t) });
}

export function choiceTitle(choice: OpenChoice, t: TFunction): string {
  const { count, spec } = choice;
  switch (spec.type) {
    case 'spell':
      return Array.isArray(spec.from) || spec.from.maxLevel > 0
        ? t('creationRules.pick.spell', { count })
        : t('creationRules.pick.cantrip', { count });
    default:
      return t(`creationRules.pick.${spec.type}`, { count });
  }
}

export function pickCountText({ count, picked }: Pick<OpenChoice, 'count' | 'picked'>, t: TFunction): string {
  return picked.length > count
    ? t('creationRules.tooMany', { over: picked.length - count })
    : t('creationRules.picked', { picked: picked.length, count });
}

export function schoolsText(schools: SpellSchools, left: number, t: TFunction): string {
  const names = upperFirst(schools.only.map((school) => t(`library.schools.${school}`)).join(t('creationRules.schoolsOr')));
  return [
    t('creationRules.schools', { names }),
    ...(left > 0 ? [t('creationRules.anySchool', { count: left })] : []),
    ...(left < 0 ? [t('creationRules.otherSchools', { count: -left })] : []),
  ].join(t('automation.separator'));
}

export function optionLabelText(label: OptionLabel, t: TFunction): string {
  switch (label.kind) {
    case 'skill':
      return t(`skills.${label.skill}`);
    case 'ability':
      return t(`abilities.${label.ability}`);
    case 'size':
      return t(`sizes.${label.size}`);
    case 'name':
      return label.name;
    case 'slug':
      return slugLabel(label.slug, t);
  }
}

function withQuantity(name: string, quantity: number, t: TFunction): string {
  return quantity > 1 ? t('creationRules.quantity', { name, amount: quantity }) : name;
}

export function equipmentPieceText(piece: EquipmentPiece, library: Library, t: TFunction): string {
  switch (piece.kind) {
    case 'item': {
      const entry = library.bySlug('item', piece.item) ?? library.bySlug('tool', piece.item);
      return withQuantity(entry?.entry.name ?? slugLabel(piece.item, t), piece.quantity, t);
    }
    case 'text':
      return piece.name;
    case 'category':
      if ('weapon' in piece) {
        const name =
          piece.range === undefined
            ? t(`creationRules.anyWeapon.${piece.weapon}`)
            : t(`creationRules.anyRangedWeapon.${piece.weapon}.${piece.range}`);
        return withQuantity(name, piece.quantity, t);
      }
      return t(`creationRules.equipmentCategories.${piece.category}`);
  }
}

export function equipmentOptionText(option: EquipmentOption, library: Library, t: TFunction): string {
  const pieces = option.kind === 'bundle' ? option.items : [option];
  return pieces.map((piece) => equipmentPieceText(piece, library, t)).join(t('creationRules.listSeparator'));
}

export function startingGoldText(gold: NonNullable<ClassProgression['startingGold']>, t: TFunction): string {
  return gold.times === 1
    ? t('creationRules.goldRoll', { dice: gold.dice })
    : t('creationRules.goldRollTimes', { dice: gold.dice, times: gold.times });
}

export function coinsText(coins: Readonly<Coins>, t: TFunction): string[] {
  return COINS.filter((coin) => coins[coin] > 0).map((coin) => t(`creationRules.coins.${coin}`, { amount: coins[coin] }));
}

export function backgroundGearText(background: Pick<BackgroundEntry, 'startingEquipment' | 'startingCoins'>, t: TFunction): string {
  const pieces = background.startingEquipment.map(({ name, quantity }) => withQuantity(name, quantity, t));
  return [...pieces, ...coinsText(background.startingCoins, t)].join(t('creationRules.listSeparator'));
}

export function bonusPartText(part: AbilityPart): string {
  return `${formatBonus(part.bonus)} ${part.source.name}`;
}

// Bonuses from effects (Dwarven Toughness) are the difference between the total and the levels.
export function hitPointsFormula(total: number, parts: readonly HitPointPart[], constitution: number, t: TFunction): string {
  const levels = parts.map((part) => t('creationRules.hitPointsPart', { die: part.gained - constitution, constitution: formatBonus(constitution) }));
  const other = total - parts.reduce((sum, part) => sum + part.gained, 0);
  return [...levels, ...(other === 0 ? [] : [t('creationRules.hitPointsOther', { value: formatBonus(other) })])].join(
    t('creationRules.listSeparator'),
  );
}

export function armorClassFormula(parts: readonly AcPart[], t: TFunction): string {
  return parts
    .map((part) => {
      switch (part.kind) {
        case 'unarmored':
          return t('creationRules.acParts.unarmored', { value: part.value });
        case 'ability':
          return t('creationRules.acParts.ability', { ability: t(`abilities.${part.ability}`), value: formatBonus(part.value) });
        case 'formula':
          return t('creationRules.acParts.base', { name: part.source, value: part.value });
        case 'bonus':
          return t('creationRules.acParts.named', { name: part.source, value: formatBonus(part.value) });
        case 'armor':
          return t('creationRules.acParts.base', { name: part.name, value: part.value });
        case 'magic':
        case 'shield':
          return t('creationRules.acParts.named', { name: part.name, value: formatBonus(part.value) });
      }
    })
    .join(t('creationRules.listSeparator'));
}
