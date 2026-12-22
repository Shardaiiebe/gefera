import type { Effect } from '@/domain/effects';
import type { SpellSchool } from '@/domain/pack';

type BonusEffect = Extract<Effect, { kind: 'bonus' }>;

export interface SpellDamagePart {
  // null for a flat number (guardian of faith's 20).
  dice: string | null;
  modifier: number;
  type: string;
}

export interface SpellTarget {
  slug: string;
  level: number;
  school: SpellSchool;
  // The class whose spellcasting casts it, null outside a class.
  classId: string | null;
}

// "3d4 + 3" is 3d4 and 3, "20" no dice and 20.
export function parseSpellDice(text: string): { dice: string | null; flat: number } {
  const [rolled = '', added] = text.split(' + ');
  const flat = added === undefined ? 0 : Number(added);
  return rolled.includes('d') ? { dice: rolled, flat } : { dice: null, flat: flat + Number(rolled) };
}

// `cantripDamage` reaches the cantrips of the class holding it ("any cleric cantrip"). `spellDamage` reaches its spell
// however it is cast (Agonizing Blast), or its school's spells of the class holding it ("any wizard evocation
// spell"). Held outside a class, either reaches every spell it names.
export function spellDamageBonusApplies(
  effect: Pick<BonusEffect, 'to' | 'spell' | 'school'>,
  holder: string | null,
  spell: SpellTarget,
): boolean {
  const ownClass = holder === null || holder === spell.classId;
  if (effect.to === 'cantripDamage') {
    return spell.level === 0 && ownClass;
  }
  if (effect.to !== 'spellDamage') {
    return false;
  }
  if (effect.spell !== undefined) {
    return effect.spell === spell.slug;
  }
  return effect.school === spell.school && ownClass;
}
