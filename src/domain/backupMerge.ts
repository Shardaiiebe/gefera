import type { Draft } from './draft';
import { rootHolder, sameHolder, type Holder, type Item } from './inventory';
import type { PackFile, PackHeader } from './pack';

export interface MergeCounts {
  added: number;
  updated: number;
}

export interface MergeResult<T> {
  toWrite: T[];
  counts: MergeCounts;
}

function mergeWhenNewer<T extends { id: string }, D extends { id: string }>(
  device: readonly D[],
  incoming: readonly T[],
  isNewer: (record: T, existing: D) => boolean,
): MergeResult<T> {
  const deviceById = new Map(device.map((record) => [record.id, record]));
  const toWrite: T[] = [];
  const counts: MergeCounts = { added: 0, updated: 0 };
  for (const record of incoming) {
    const existing = deviceById.get(record.id);
    if (existing === undefined) {
      toWrite.push(record);
      counts.added += 1;
    } else if (isNewer(record, existing)) {
      toWrite.push(record);
      counts.updated += 1;
    }
  }
  return { toWrite, counts };
}

export function mergeRecords<T extends { id: string; updatedAt: number }>(
  device: readonly T[],
  incoming: readonly T[],
): MergeResult<T> {
  return mergeWhenNewer(device, incoming, (record, existing) => record.updatedAt > existing.updatedAt);
}

export function mergePacks(
  device: readonly Pick<PackHeader, 'id' | 'version'>[],
  incoming: readonly PackFile[],
): MergeResult<PackFile> {
  return mergeWhenNewer(device, incoming, (pack, existing) => pack.version > existing.version);
}

export function mergeDrafts(
  device: readonly Draft[],
  incoming: readonly Draft[],
  characterIds: ReadonlySet<string>,
): MergeResult<Draft> & { toDelete: string[] } {
  return {
    ...mergeRecords(
      device,
      incoming.filter((draft) => !characterIds.has(draft.id)),
    ),
    toDelete: device.filter((draft) => characterIds.has(draft.id)).map((draft) => draft.id),
  };
}

function liftTarget(item: Item, items: ReadonlyMap<string, Item>): Holder | null {
  const seen = new Set([item.id]);
  let holder = item.holder;
  while (holder.kind === 'container') {
    const container = items.get(holder.id);
    if (container === undefined || seen.has(container.id)) {
      return null;
    }
    if (!item.isContainer && container.isContainer && container.holder.kind !== 'container') {
      return holder;
    }
    seen.add(container.id);
    holder = container.holder;
  }
  return holder;
}

// Merging two valid sets can still put an item in a non-container, a container in a container, or make a cycle.
export function repairHolders(
  merged: ReadonlyMap<string, Item>,
  device: ReadonlyMap<string, Item>,
  now: number,
): Item[] {
  const items = new Map(merged);
  const restored = new Set<string>();
  for (;;) {
    const broken = [...items.values()].flatMap((item) => {
      if (item.holder.kind !== 'container') {
        return [];
      }
      const target = liftTarget(item, items);
      return target !== null && sameHolder(target, item.holder) ? [] : [{ item, target }];
    });
    if (broken.length === 0) {
      break;
    }
    const cycle = broken.filter(({ target }) => target === null);
    if (cycle.length > 0) {
      const fixable = cycle.flatMap(({ item }) => {
        const own = device.get(item.id);
        return own !== undefined && own !== merged.get(item.id) && !restored.has(item.id) ? [{ item, own }] : [];
      });
      if (fixable.length === 0) {
        throw new Error('Cannot repair the item holders in this backup.');
      }
      for (const { item, own } of fixable) {
        restored.add(item.id);
        items.set(item.id, { ...item, holder: { ...own.holder } });
      }
      continue;
    }
    const containers = broken.filter(({ item }) => item.isContainer);
    for (const { item, target } of containers.length > 0 ? containers : broken) {
      if (target !== null) {
        items.set(item.id, { ...item, holder: { ...target } });
      }
    }
  }
  return [...items.values()].flatMap((item) => {
    const before = merged.get(item.id);
    return before === undefined || sameHolder(before.holder, item.holder) ? [] : [{ ...item, updatedAt: now }];
  });
}

export function clearStrayAttunement(items: ReadonlyMap<string, Item>, now: number): Item[] {
  return [...items.values()].flatMap((item) =>
    item.attuned && rootHolder(item, items)?.kind !== 'character' ? [{ ...item, attuned: false, updatedAt: now }] : [],
  );
}
