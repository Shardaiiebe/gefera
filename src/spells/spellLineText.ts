import type { TFunction } from 'i18next';
import { damageText, withModifier } from '@/actions/damageText';
import { listed } from '@/characters/automationText';
import type { Library } from '@/domain/library';
import type { Spell } from '@/domain/play';
import type { Ability } from '@/rules/abilities';
import type { Condition } from '@/rules/conditions';
import type { Sheet } from '@/rules/derive';
import { formatBonus } from '@/rules/format';
import type { SlotChoice } from '@/rules/spellcasting';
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
  type SpellLineData,
} from '@/rules/spellLine';

export function amountText(dice: string | null, modifier: number, t: TFunction): string {
  return dice === null ? String(modifier) : withModifier(dice, modifier, t);
}

// "1d8 + modifier" for an amount read without a character that adds the caster's modifier.
export function spellAmountText(dice: string | null, modifier: number, plusModifier: boolean, t: TFunction): string {
  const amount = amountText(dice, modifier, t);
  return plusModifier ? t('spells.line.plusModifier', { amount }) : amount;
}

export function countText(noun: SpellCountNoun, count: number, t: TFunction): string {
  return t(`spells.line.count.${noun}`, { count });
}

// "DEX save": a save where no DC is shown.
export function saveText(ability: Ability, t: TFunction): string {
  return t('spells.line.savePlain', { ability: t(`abilityShort.${ability}`).toUpperCase() });
}

// "DC 15 WIS": a save with its DC on a details line.
export function saveDcText(dc: number, ability: Ability, t: TFunction): string {
  return t('spells.line.save', { dc, ability: t(`abilityShort.${ability}`).toUpperCase() });
}

// The parts of a line read without a character whose roll adds the caster's modifier.
export interface ModifierAdds {
  damage: ReadonlySet<SpellDamagePart>;
  heal: boolean;
}

export const NO_MODIFIER_ADDS: ModifierAdds = { damage: new Set(), heal: false };

// The count goes with the hit damage, or with the save damage when only the save deals it.
export function countWithHit({ count, hitDamage, insteadDamage, saveDamage }: SpellLineAt): boolean {
  return count !== null && (hitDamage.length > 0 || insteadDamage.length > 0 || saveDamage.length === 0);
}

// One part of a spell's line, with what the spell dialog draws beside it.
export type SpellLinePiece =
  | { kind: 'attack' | 'count' | 'save' | 'half' | 'bonusToOne' | 'growth' | 'ignores'; text: string }
  | { kind: 'heal'; text: string; heal: SpellHealKind }
  | { kind: 'damage'; text: string; parts: readonly SpellDamagePart[] }
  | { kind: 'conditions'; text: string; conditions: readonly Condition[] };

// "1d10 + 4 force each" with several beams; "+1d6 psychic" on a weapon hit, added to the weapon's damage, its rolls
// after the first joined as any ("+1d6 fire + 1d6 cold"); "4d8 lightning instead of weapon damage"; "1d8 + 4 fire to a
// second creature".
function damageGroup(
  parts: readonly SpellDamagePart[],
  each: boolean,
  wrap: 'extra' | 'instead' | 'another' | null,
  adds: ModifierAdds,
  t: TFunction,
): SpellLinePiece[] {
  if (parts.length === 0) {
    return [];
  }
  const partText = (part: SpellDamagePart) =>
    adds.damage.has(part)
      ? t('actionsTab.damage', { dice: spellAmountText(part.dice, part.modifier, true, t), type: part.type })
      : damageText({ ...part, versatile: null }, t);
  const damage = parts.map(partText).join(t('actionsTab.damageJoin'));
  const text = wrap === null ? damage : t(`spells.line.${wrap}`, { damage });
  return [{ kind: 'damage', text: each ? t('spells.line.each', { damage: text }) : text, parts }];
}

function growthText(growth: SlotGrowth, t: TFunction): string {
  let step: string;
  if (growth.kind === 'count') {
    step = countText(growth.noun, growth.amount, t);
  } else {
    const amount = amountText(growth.dice, growth.flat, t);
    step = growth.kind === 'damage' && growth.type !== null ? t('actionsTab.damage', { dice: amount, type: growth.type }) : amount;
  }
  return t(growth.every === 1 ? 'spells.line.growth' : 'spells.line.growthEveryTwo', { step });
}

function attackPiece(attack: SpellLineAt['attack'], numbers: boolean, t: TFunction): SpellLinePiece[] {
  if (attack?.kind === 'spell') {
    return [{ kind: 'attack', text: numbers ? t('spells.line.toHit', { bonus: formatBonus(attack.toHit) }) : t('spells.line.attackPlain') }];
  }
  return attack?.kind === 'weapon' ? [{ kind: 'attack', text: t('spells.line.onWeaponHit') }] : [];
}

function saveNumbersText(dc: number, ability: Ability, upperAbility: boolean, t: TFunction): string {
  return upperAbility ? saveDcText(dc, ability, t) : t('spells.line.save', { dc, ability: t(`abilityShort.${ability}`) });
}

function savePiece(save: SpellLineAt['save'], numbers: boolean, upperAbility: boolean, t: TFunction): SpellLinePiece[] {
  if (save === null) {
    return [];
  }
  return [{ kind: 'save', text: numbers ? saveNumbersText(save.dc, save.ability, upperAbility, t) : saveText(save.ability, t) }];
}

function ignoresPiece(ignores: SpellLineAt['ignoresResistance'], t: TFunction): SpellLinePiece[] {
  if (ignores?.kind === 'all') {
    return [{ kind: 'ignores', text: t('spells.line.ignoresResistance') }];
  }
  return ignores?.kind === 'some' ? [{ kind: 'ignores', text: t('spells.line.ignoresResistanceTo', { types: listed(ignores.types, t) }) }] : [];
}

// The parts of a spell's line, each with its kind. Without `numbers` there is no to-hit or DC to show: the spell's own
// data read without a character, where `adds` marks the amounts that add the caster's modifier. `upperAbility` gives
// "DC 15 WIS" as on the sheet's rows, the print keeps "DC 15 Wis".
export function spellLinePieces(
  line: SpellLineAt,
  t: TFunction,
  {
    growth,
    numbers = true,
    adds = NO_MODIFIER_ADDS,
    upperAbility = false,
  }: { growth: readonly SlotGrowth[]; numbers?: boolean; adds?: ModifierAdds; upperAbility?: boolean },
): SpellLinePiece[] {
  const { attack, count, hitDamage, insteadDamage, anotherDamage, save, saveDamage, conditions, heal } = line;
  const withHit = countWithHit(line);
  const countPiece: SpellLinePiece[] = count === null ? [] : [{ kind: 'count', text: countText(count.noun, count.amount, t) }];
  const piece = (kind: 'half' | 'bonusToOne' | 'growth', text: string): SpellLinePiece => ({ kind, text });
  return [
    ...attackPiece(attack, numbers, t),
    ...(withHit ? countPiece : []),
    ...damageGroup(insteadDamage, withHit, 'instead', adds, t),
    ...damageGroup(hitDamage, withHit, attack?.kind === 'weapon' ? 'extra' : null, adds, t),
    ...damageGroup(anotherDamage, false, 'another', adds, t),
    ...savePiece(save, numbers, upperAbility, t),
    ...(count !== null && !withHit ? countPiece : []),
    ...damageGroup(saveDamage, count !== null && !withHit, null, adds, t),
    ...(save?.half === true ? [piece('half', t('spells.line.half'))] : []),
    ...(count !== null && line.bonusToOne !== 0
      ? [piece('bonusToOne', t('spells.line.bonusToOne', { bonus: formatBonus(line.bonusToOne), noun: t(`spells.line.noun.${count.noun}`) }))]
      : []),
    ...(conditions.length === 0
      ? []
      : [{ kind: 'conditions' as const, text: conditions.map((condition) => t(`spells.line.conditions.${condition}`)).join(t('automation.namesSeparator')), conditions }]),
    ...(heal === null ? [] : [{ kind: 'heal' as const, heal: heal.kind, text: t(`spells.line.heal.${heal.kind}`, { amount: spellAmountText(heal.dice, heal.modifier, adds.heal, t) }) }]),
    ...growth.map((each) => piece('growth', growthText(each, t))),
    ...ignoresPiece(line.ignoresResistance, t),
  ];
}

// "+7 to hit · 2 beams · 1d10 + 4 force each", "DC 15 Dex · 8d6 fire · half on save · +1d6 per slot level · ignores
// resistance", "On a weapon hit · +1d6 psychic · DC 13 Wis · frightened". `growth` is left out where a slot is picked.
export function spellLineParts(line: SpellLineAt, t: TFunction, { growth }: { growth: readonly SlotGrowth[] }): string[] {
  return spellLinePieces(line, t, { growth }).map((piece) => piece.text);
}

// What a spell row's line is read from on a sheet filled in from the rules: the spell's data, its numbers, the level
// each of its free casts casts it at, by resource, the level its grant casts it at without a slot, and its range.
export interface SpellLineSource {
  data: SpellLineData;
  context: SpellLineContext;
  freeCastLevels: ReadonlyMap<string, number>;
  fixedLevel: number | null;
  range: string;
}

export function spellLineSource(
  spell: Pick<Spell, 'id' | 'libraryRef'>,
  sheet: Pick<Sheet, 'spellLineContexts' | 'spells'>,
  library: Library,
): SpellLineSource | null {
  const entry = spell.libraryRef === null ? undefined : library.get(spell.libraryRef);
  const context = sheet.spellLineContexts.get(spell.id);
  if (entry?.type !== 'spell' || context === undefined) {
    return null;
  }
  const derived = sheet.spells.find((each) => each.id === spell.id);
  return {
    data: entry.entry,
    context,
    freeCastLevels: new Map((derived?.freeCasts ?? []).flatMap((cast) => (cast.castLevel === null ? [] : [[cast.resource, cast.castLevel] as const]))),
    fixedLevel: derived?.castLevel ?? null,
    range: entry.entry.range,
  };
}

// A spell row's line at the level it is cast at without a choice, with the growth when a higher slot can cast it.
export function rowLineAt(source: SpellLineSource): { line: SpellLineAt; growth: SlotGrowth[] } {
  return {
    line: spellLineAt(source.data, source.context, source.context.baseLevel),
    growth: source.context.higherSlots ? slotGrowth(source.data, source.context) : [],
  };
}

// The print's line for a spell row. Empty for a spell without a line.
export function rowLineParts(source: SpellLineSource | null, t: TFunction): string[] {
  if (source === null) {
    return [];
  }
  const { line, growth } = rowLineAt(source);
  return isEmptyLine(line) ? [] : spellLineParts(line, t, { growth });
}

// Without a slot a spell is cast at its own level, or at the level of the free cast whose resource it spends.
export function castLevelOf(spellLevel: number, slot: SlotChoice, pactLevel: number, freeCastLevel: number | null): number {
  switch (slot.kind) {
    case 'slot':
      return slot.level;
    case 'pact':
      return pactLevel;
    case 'none':
      return freeCastLevel ?? spellLevel;
  }
}

export interface CastChoice {
  slot: SlotChoice;
  resourceId: string | null;
}

// The spell's line at the level the Cast dialog's slot and resource cast it at.
export function castLineAt(source: SpellLineSource, { slot, resourceId }: CastChoice, pactLevel: number): SpellLineAt {
  const freeCastLevel = resourceId === null ? null : (source.freeCastLevels.get(resourceId) ?? null);
  return spellLineAt(source.data, source.context, castLevelOf(source.data.level, slot, pactLevel, freeCastLevel ?? source.fixedLevel));
}

// The Cast dialog's line for the slot and resource chosen, without growth as the level is picked.
export function castLineParts(source: SpellLineSource, choice: CastChoice, pactLevel: number, t: TFunction): string[] {
  const line = castLineAt(source, choice, pactLevel);
  return isEmptyLine(line) ? [] : spellLinePieces(line, t, { growth: [], upperAbility: true }).map((piece) => piece.text);
}
