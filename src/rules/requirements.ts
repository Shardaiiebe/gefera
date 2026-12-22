import type { Requirement, Size } from '@/domain/effects';
import type { Ability } from './abilities';
import { isProficientWithArmor } from './proficiencyMatch';

// What a requirement is checked against: the level (class level for a class's options, character level otherwise),
// held feature and known spell slugs, scores, armour proficiencies, whether the character can cast a spell, and its
// race and subrace slugs and size.
export interface RequirementContext {
  level: number;
  features: ReadonlySet<string>;
  spells: ReadonlySet<string>;
  scores: Readonly<Record<Ability, number>>;
  // The armour proficiency list as the sheet holds it, keys or typed names ("Medium armour").
  armor: readonly string[];
  caster: boolean;
  races: ReadonlySet<string>;
  size: Size | null;
}

// The parts of a requirement that don't hold, or null when it holds. `text` is never checked.
export function unmetRequirement(requires: Requirement | null, context: RequirementContext): Requirement | null {
  if (requires === null) {
    return null;
  }
  const { level, anyAbility, armor, spellcaster, origin } = requires;
  const features = (requires.features ?? []).filter((slug) => !context.features.has(slug));
  const spells = (requires.spells ?? []).filter((slug) => !context.spells.has(slug));
  const abilities = (requires.abilities ?? []).filter(({ ability, min }) => context.scores[ability] < min);
  const fromOrigin =
    origin === undefined ||
    (origin.races ?? []).some((slug) => context.races.has(slug)) ||
    (context.size !== null && (origin.sizes ?? []).includes(context.size));
  const unmet: Requirement = {
    ...(level !== undefined && level > context.level ? { level } : {}),
    ...(features.length > 0 ? { features } : {}),
    ...(spells.length > 0 ? { spells } : {}),
    ...(abilities.length > 0 ? { abilities } : {}),
    ...(anyAbility !== undefined && !anyAbility.some(({ ability, min }) => context.scores[ability] >= min) ? { anyAbility } : {}),
    ...(armor !== undefined && !isProficientWithArmor(armor, context.armor) ? { armor } : {}),
    ...(spellcaster === true && !context.caster ? { spellcaster } : {}),
    ...(origin !== undefined && !fromOrigin ? { origin } : {}),
  };
  return Object.keys(unmet).length === 0 ? null : unmet;
}

export function requirementMet(requires: Requirement | null, context: RequirementContext): boolean {
  return unmetRequirement(requires, context) === null;
}
