import type { TFunction } from 'i18next';
import type { RadialPart } from '@/components/icons/radial';
import type { DamageType } from '@/domain/creature';
import type { SpellEntry } from '@/domain/pack';
import type { Ability } from '@/rules/abilities';
import type { Condition } from '@/rules/conditions';
import { formatBonus } from '@/rules/format';
import type { SpellDamagePart } from '@/rules/spellDamage';
import {
  isEmptyLine,
  slotGrowth,
  spellLineAt,
  type SlotGrowth,
  type SpellCountNoun,
  type SpellHealKind,
  type SpellLineAt,
  type SpellLineContext,
} from '@/rules/spellLine';
import {
  countWithHit,
  NO_MODIFIER_ADDS,
  rowLineAt,
  saveDcText,
  saveText,
  spellLinePieces,
  type ModifierAdds,
  type SpellLinePiece,
  type SpellLineSource,
} from './spellLineText';
import { badgeParts, castingKind, damageTypesOf, shortRange, unknownDamageText, type CastingKind, type ShortRange } from './spellVisual';

// `toHit` and `dc` are null where the spell is read without a character.
export type SpellCheck = { kind: 'attack'; toHit: number | null } | { kind: 'weaponAttack' } | { kind: 'save'; ability: Ability; dc: number | null };

// `plusModifier` marks an amount read without a character that adds the caster's modifier.
export type SpellDetailItem =
  | { kind: 'check'; check: SpellCheck }
  | { kind: 'count'; noun: SpellCountNoun; amount: number }
  | { kind: 'damage'; dice: string | null; modifier: number; plusModifier: boolean; types: DamageType[]; otherType: string | null }
  | { kind: 'heal'; heal: SpellHealKind; dice: string | null; modifier: number; plusModifier: boolean }
  | { kind: 'condition'; condition: Condition };

// The items are in the order of the spell's line: the attack with its count and damage, then the save with its own.
export interface SpellDetails {
  badge: RadialPart[];
  cast: CastingKind;
  items: SpellDetailItem[];
  range: ShortRange;
}

// What a row's badge and details line show: null for a spell without a library entry, 'waiting' while the rules or the
// library that tell it load.
export type RowDetails = SpellDetails | 'waiting' | null;

// A spell read without a character: no modifier, bonus or DC, a cantrip at 1st level.
const BARE_CONTEXT: SpellLineContext = {
  attack: 0,
  dc: 0,
  modifier: 0,
  characterLevel: 1,
  bonus: { each: 0, once: 0 },
  adeptTypes: [],
  baseLevel: 0,
  higherSlots: true,
  healBonus: { flat: 0, perLevel: 0 },
  maxHealDice: false,
};

const DAMAGE_GROUPS = ['insteadDamage', 'hitDamage', 'anotherDamage', 'saveDamage'] as const;

export function bareLine(entry: SpellEntry): { line: SpellLineAt; growth: SlotGrowth[]; adds: ModifierAdds } {
  const line = spellLineAt(entry, BARE_CONTEXT, entry.level);
  // The modifier enters a line only where the entry adds it, so the line read with a modifier of 1 marks those parts.
  const marked = spellLineAt(entry, { ...BARE_CONTEXT, modifier: 1 }, entry.level);
  const damage = DAMAGE_GROUPS.flatMap((group) => line[group].filter((part, index) => marked[group][index]?.modifier !== part.modifier));
  return {
    line,
    growth: slotGrowth(entry, BARE_CONTEXT),
    adds: { damage: new Set(damage), heal: line.heal !== null && marked.heal?.modifier !== line.heal.modifier },
  };
}

function attackItems(attack: SpellLineAt['attack'], numbered: boolean): SpellDetailItem[] {
  if (attack?.kind === 'spell') {
    return [{ kind: 'check', check: { kind: 'attack', toHit: numbered ? attack.toHit : null } }];
  }
  return attack?.kind === 'weapon' ? [{ kind: 'check', check: { kind: 'weaponAttack' } }] : [];
}

// What a spell row shows: from `line`, the spell at the level the row casts it at, or without one from the entry alone.
export function spellDetails(entry: SpellEntry, line: SpellLineAt | null): SpellDetails {
  const { line: shown, adds } = line === null ? bareLine(entry) : { line, adds: NO_MODIFIER_ADDS };
  const { attack, count, save, heal } = shown;
  const withHit = countWithHit(shown);
  const countItems: SpellDetailItem[] = count === null ? [] : [{ kind: 'count', ...count }];
  const damage = (parts: readonly SpellDamagePart[]): SpellDetailItem[] =>
    parts.map((part) => {
      const types = damageTypesOf(part.type);
      return { kind: 'damage', dice: part.dice, modifier: part.modifier, plusModifier: adds.damage.has(part), types, otherType: unknownDamageText(types, part.type) };
    });
  return {
    badge: badgeParts(entry),
    cast: castingKind(entry.castingTime),
    items: [
      ...attackItems(attack, line !== null),
      ...(withHit ? countItems : []),
      ...damage(shown.insteadDamage),
      ...damage(shown.hitDamage),
      ...damage(shown.anotherDamage),
      ...(save === null ? [] : [{ kind: 'check' as const, check: { kind: 'save' as const, ability: save.ability, dc: line === null ? null : save.dc } }]),
      ...(withHit ? [] : countItems),
      ...damage(shown.saveDamage),
      ...shown.conditions.map((condition) => ({ kind: 'condition' as const, condition })),
      ...(heal === null ? [] : [{ kind: 'heal' as const, heal: heal.kind, dice: heal.dice, modifier: heal.modifier, plusModifier: adds.heal }]),
    ],
    range: shortRange(entry.range),
  };
}

// A row gets the same details while its sheet stays; a new sheet builds them again, so then they are compared by value.
export function sameRowDetails(a: RowDetails, b: RowDetails): boolean {
  return a === b || (typeof a === 'object' && typeof b === 'object' && a !== null && b !== null && JSON.stringify(a) === JSON.stringify(b));
}

export function checkText(check: SpellCheck, t: TFunction): string {
  switch (check.kind) {
    case 'attack':
      return check.toHit === null ? t('spells.line.attackPlain') : t('spells.details.attack', { bonus: formatBonus(check.toHit) });
    case 'weaponAttack':
      return t('spells.line.onWeaponHit');
    case 'save':
      return check.dc === null ? saveText(check.ability, t) : saveDcText(check.dc, check.ability, t);
  }
}

export function shortRangeText(range: ShortRange, t: TFunction): string {
  switch (range.kind) {
    case 'feet':
      return t('spells.details.range.feet', { feet: range.feet });
    case 'self':
      return range.feet === null ? t('spells.details.range.self') : t('spells.details.range.selfArea', { feet: range.feet });
    case 'touch':
      return t('spells.details.range.touch');
    case 'text':
      return range.text;
  }
}

// What a damage icon stands for: "Fire", "Radiant or Necrotic", or "damage" without a known type.
export function damageTypeNames(types: readonly DamageType[], t: TFunction): string {
  return types.length === 0
    ? t('spells.details.damage')
    : types.map((type) => t(`library.homebrew.creature.damageTypes.${type}`)).join(t('spells.details.typesOr'));
}

// "action", "1 minute", "reaction": the casting time without a reaction's trigger, and without the "1" of an action,
// bonus action or reaction.
export function castingTimeText(castingTime: string): string {
  return castingTime.split(',')[0]?.trim().replace(/^1 (?=(?:action|bonus action|reaction)\b)/, '') ?? '';
}

export function durationText(duration: string): string {
  return duration.trim().replace(/^up to /i, '');
}

export type SpellComponent = 'verbal' | 'somatic' | 'material';

export function componentsOf({ components }: Pick<SpellEntry, 'components'>): SpellComponent[] {
  return [...(components.verbal ? ['verbal' as const] : []), ...(components.somatic ? ['somatic' as const] : []), ...(components.material === null ? [] : ['material' as const])];
}

export type EffectIcon = { kind: 'damage'; types: DamageType[] } | { kind: 'heal'; temporary: boolean } | { kind: 'condition'; condition: Condition };

export interface EffectLine {
  icon: EffectIcon | null;
  texts: string[];
}

// A spell line's pieces as the dialog's lines: the count opens the line after it, half on save and a one-roll bonus
// close the line before them, and each condition gets its own line.
export function effectLines(pieces: readonly SpellLinePiece[], t: TFunction): EffectLine[] {
  const lines: EffectLine[] = [];
  let opening: string[] = [];
  for (const piece of pieces) {
    const last = lines.at(-1);
    if (piece.kind === 'count') {
      opening = [...opening, piece.text];
    } else if ((piece.kind === 'half' || piece.kind === 'bonusToOne') && last !== undefined) {
      last.texts.push(piece.text);
    } else if (piece.kind === 'conditions') {
      lines.push(...piece.conditions.map((condition, index) => ({
        icon: { kind: 'condition' as const, condition },
        texts: [...(index === 0 ? opening : []), t(`conditions.names.${condition}`)],
      })));
      opening = [];
    } else {
      let icon: EffectIcon | null = null;
      if (piece.kind === 'damage') {
        icon = { kind: 'damage', types: [...new Set(piece.parts.flatMap((part) => damageTypesOf(part.type)))] };
      } else if (piece.kind === 'heal') {
        icon = { kind: 'heal', temporary: piece.heal === 'temporary' };
      }
      lines.push({ icon, texts: [...opening, piece.text] });
      opening = [];
    }
  }
  return opening.length === 0 ? lines : [...lines, { icon: null, texts: opening }];
}

// The spell dialog's effect lines: the row's line with its numbers, or the entry's own values without a to-hit or DC.
export function spellEffectLines(entry: SpellEntry, source: SpellLineSource | null, t: TFunction): EffectLine[] {
  const { line, growth, adds } = source === null ? bareLine(entry) : { ...rowLineAt(source), adds: NO_MODIFIER_ADDS };
  return isEmptyLine(line) ? [] : effectLines(spellLinePieces(line, t, { growth, numbers: source !== null, adds, upperAbility: true }), t);
}
