import type { Item } from './inventory';
import type { Resource } from './play';

const ITEM_PREFIX = 'item:';

export interface ItemResource {
  itemId: string;
  // null for the item's charges, else the key after `item:<id>#` (`daily`, `spell:misty-step`).
  key: string | null;
}

export function itemResourceOf(resourceId: string): ItemResource | null {
  if (!resourceId.startsWith(ITEM_PREFIX)) {
    return null;
  }
  const rest = resourceId.slice(ITEM_PREFIX.length);
  const hash = rest.indexOf('#');
  return hash === -1 ? { itemId: rest, key: null } : { itemId: rest.slice(0, hash), key: rest.slice(hash + 1) };
}

export function keptUses(item: Item, key: string | null): number {
  return key === null ? item.chargesUsed : (item.usesKept[key] ?? 0);
}

function withKept(item: Item, key: string | null, used: number, now: number): Item {
  if (key === null) {
    return { ...item, chargesUsed: used, updatedAt: now };
  }
  const usesKept = Object.fromEntries(Object.entries(item.usesKept).filter(([kept]) => kept !== key));
  return { ...item, usesKept: used === 0 ? usesKept : { ...usesKept, [key]: used }, updatedAt: now };
}

// The items whose resources the character had before a write and has no longer, with those uses kept on them.
export function releasedUses(items: readonly Item[], before: readonly Resource[], after: readonly Resource[], now: number): Item[] {
  const remaining = new Set(after.map((resource) => resource.id));
  const changed = new Map<string, Item>();
  for (const resource of before) {
    const owner = resource.source === null || remaining.has(resource.id) ? null : itemResourceOf(resource.source);
    const item = owner === null ? undefined : (changed.get(owner.itemId) ?? items.find((candidate) => candidate.id === owner.itemId));
    if (owner !== null && item !== undefined) {
      changed.set(item.id, withKept(item, owner.key, resource.used, now));
    }
  }
  return [...changed.values()];
}
