import type { RadialPart } from '@/components/icons/radial';
import { DAMAGE_TYPES, WEAPON_DAMAGE_TYPES, type DamageType } from '@/domain/creature';
import type { SpellEntry } from '@/domain/pack';
import { castingActionType } from '@/rules/castingTime';
import type { Condition } from '@/rules/conditions';

export type CastingKind = 'action' | 'bonus' | 'reaction' | 'longer';

export type SpellDoes = 'damage' | 'healing' | 'conditions' | 'utility';

export type ShortRange =
  | { kind: 'feet'; feet: number }
  | { kind: 'self'; feet: number | null }
  | { kind: 'touch' }
  | { kind: 'text'; text: string };

type SpellVisualFields = Pick<SpellEntry, 'school' | 'damage' | 'heal' | 'conditions'>;

export function castingKind(castingTime: string): CastingKind {
  const type = castingActionType(castingTime);
  return type === 'free' ? 'longer' : type;
}

const DAMAGE_TYPE_WORDS = DAMAGE_TYPES.map((type) => ({ type, word: new RegExp(`\\b${type}\\b`) }));

export function damageTypesOf(typeText: string): DamageType[] {
  const text = typeText.toLowerCase();
  return DAMAGE_TYPE_WORDS.map(({ type, word }) => ({ type, at: text.search(word) }))
    .filter(({ at }) => at >= 0)
    .sort((a, b) => a.at - b.at)
    .map(({ type }) => type);
}

// The type text of a damage that names no known type, such as a homebrew "sonic"; null when there is none to show.
export function unknownDamageText(types: readonly DamageType[], typeText: string): string | null {
  const text = typeText.trim();
  return types.length > 0 || text === '' || text.toLowerCase() === 'damage' ? null : text;
}

export function spellDamageTypes(entry: Pick<SpellEntry, 'damage'>): DamageType[] {
  return [...new Set((entry.damage?.rolls ?? []).flatMap((roll) => damageTypesOf(roll.type)))];
}

export function spellDoes(entry: SpellVisualFields): SpellDoes[] {
  const does: SpellDoes[] = [];
  if ((entry.damage?.rolls ?? []).length > 0) does.push('damage');
  if (entry.heal !== undefined) does.push('healing');
  if ((entry.conditions ?? []).length > 0) does.push('conditions');
  return does.length > 0 ? does : ['utility'];
}

function damageColour(type: DamageType): string {
  const physical: readonly DamageType[] = WEAPON_DAMAGE_TYPES;
  return `var(--color-damage-${physical.includes(type) ? 'physical' : type})`;
}

// Damage of no known type is the damage glyph in the text colour.
export function damageParts(types: readonly DamageType[]): RadialPart[] {
  return types.length === 0
    ? [{ icon: 'does.damage', colour: 'var(--color-text)' }]
    : types.map((type) => ({ icon: `damage.${type}`, colour: damageColour(type) }));
}

export const HEALING_PART: RadialPart = { icon: 'does.healing', colour: 'var(--color-healing)' };

export const TEMP_HP_PART: RadialPart = { icon: 'does.healing', colour: 'var(--color-temp-hp)' };

export function conditionPart(condition: Condition): RadialPart {
  return { icon: `condition.${condition}`, colour: 'var(--color-accent)' };
}

export function badgeParts(entry: SpellVisualFields): RadialPart[] {
  if ((entry.damage?.rolls ?? []).length > 0) {
    return damageParts(spellDamageTypes(entry));
  }
  if (entry.heal !== undefined) {
    return [entry.heal.kind === 'temporary' ? TEMP_HP_PART : HEALING_PART];
  }
  const [condition] = entry.conditions ?? [];
  if (condition !== undefined) {
    return [conditionPart(condition)];
  }
  return [{ icon: `school.${entry.school}`, colour: 'var(--color-text-muted)' }];
}

export function shortRange(range: string): ShortRange {
  const text = range.trim();
  const feet = /^(\d+) feet$/i.exec(text)?.[1];
  if (feet !== undefined) {
    return { kind: 'feet', feet: Number(feet) };
  }
  if (/^touch$/i.test(text)) {
    return { kind: 'touch' };
  }
  if (/^self$/i.test(text)) {
    return { kind: 'self', feet: null };
  }
  const area = /^self \((\d+)-foot\b[^)]*\)$/i.exec(text)?.[1];
  if (area !== undefined) {
    return { kind: 'self', feet: Number(area) };
  }
  return { kind: 'text', text };
}
