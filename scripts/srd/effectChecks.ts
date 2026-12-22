import type { Effect } from '@/domain/effects';
import type { EntryBase, FeatureEntry, ItemEntry, MagicItemEntry } from '@/domain/pack';
import type { MagicItemBase } from './effects/magicItems.ts';

export const slugOf = (id: string): string => id.slice(id.lastIndexOf(':') + 1);

export const withEffects = <E extends EntryBase>(entry: E, effects: readonly Effect[]): E =>
  effects.length === 0 ? entry : { ...entry, effects: [...entry.effects, ...effects] };

// A magic weapon or armour of one kind takes the base item's data with its own +N.
export function magicItemGear(
  slug: string,
  items: readonly ItemEntry[],
  bases: Readonly<Record<string, MagicItemBase>>,
): Pick<MagicItemEntry, 'weapon' | 'armor'> {
  const base = bases[slug];
  if (base === undefined) {
    return { weapon: null, armor: null };
  }
  const item = items.find((candidate) => slugOf(candidate.id) === base.item);
  if (item === undefined || (item.weapon === null && item.armor === null)) {
    throw new Error(`${slug} names ${base.item}, which is no weapon or armour.`);
  }
  const { weapon, armor } = item;
  return {
    weapon:
      weapon === null
        ? null
        : {
            ...weapon,
            damage:
              base.damageType === undefined || weapon.damage === null
                ? weapon.damage
                : { ...weapon.damage, type: base.damageType },
            properties: [...new Set([...weapon.properties, ...(base.properties ?? [])])],
            reach: base.reach ?? weapon.reach,
            bonus: base.bonus,
            base: base.item,
          },
    armor: armor === null ? null : { ...armor, bonus: base.bonus },
  };
}

// Every class and subclass feature has effects or a reason to stay text, so none is forgotten silently.
export function coverageProblems(
  features: readonly FeatureEntry[],
  textOnly: Readonly<Record<string, string>>,
): string[] {
  return features.flatMap((feature) => {
    if (feature.owner.type !== 'class' && feature.owner.type !== 'subclass') {
      return [];
    }
    const slug = slugOf(feature.id);
    const isTextOnly = textOnly[slug] !== undefined;
    if (feature.effects.length === 0 && !isTextOnly) {
      return [`${slug} has no effects and no text-only reason.`];
    }
    return feature.effects.length > 0 && isTextOnly ? [`${slug} has effects and a text-only reason.`] : [];
  });
}

// Override keys that name no entry, so a renamed or removed entry doesn't leave an override behind silently.
export function unknownKeys(keys: readonly string[], known: ReadonlySet<string>): string[] {
  return keys.filter((key) => !known.has(key));
}
