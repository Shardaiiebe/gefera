import type { PackEntriesV1 } from '@/domain/pack';

function entryIds(entries: PackEntriesV1): string[] {
  return Object.values(entries).flatMap((list: readonly { id: string }[]) => list.map((entry) => entry.id));
}

// Characters link to entries by id, so an id that disappears breaks those links.
export function removedEntryIds(previous: PackEntriesV1, next: PackEntriesV1): string[] {
  const kept = new Set(entryIds(next));
  return entryIds(previous)
    .filter((id) => !kept.has(id))
    .sort();
}
