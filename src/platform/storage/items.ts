import { applyChangeWithSheet } from '@/domain/applyChange';
import { isStorableCharacter, isStorableItem } from '@/domain/backup';
import type { Campaign } from '@/domain/campaign';
import type { Character } from '@/domain/character';
import type { Companion } from '@/domain/companion';
import { newId } from '@/domain/id';
import {
  applyItemChanges,
  canAttune,
  canEquip,
  checkHolder,
  liftContents,
  newItem,
  oldestFirst,
  planMove,
  rootHolder,
  switchedItem,
  type AttuneResult,
  type EquipResult,
  type HolderRefusal,
  type InventoryWorld,
  type Item,
  type ItemChange,
  type ItemChangeRefusal,
  type ItemFields,
  type ItemGear,
  type ItemSwitch,
  type Holder,
  type MovePlan,
} from '@/domain/inventory';
import { gearChanges, itemChanges, madeForChanges } from '@/domain/itemInput';
import { itemResourceOf, releasedUses } from '@/domain/itemUses';
import type { Library } from '@/domain/library';
import { linkedGear } from '@/domain/libraryCopy';
import type { LibraryRef } from '@/domain/pack';
import type { Place } from '@/domain/place';
import type { PlayState } from '@/domain/play';
import { materializeWithSheet } from '@/rules/materialize';
import { putBackStateCompanions, syncStateCompanions, type RederiveRules } from './companionSync';
import { db } from './db';
import { live } from './live';
import { deleteNotesAbout } from './notes';
import { ofCampaign } from './queries';
import { distinctByValue, type Subscribable } from './subscribable';

function directlyHeldBy(holder: Holder) {
  return db.items.where('[holder.kind+holder.id]').equals([holder.kind, holder.id]);
}

export async function itemsHeldBy(holder: Holder): Promise<Item[]> {
  const direct = await directlyHeldBy(holder).toArray();
  const containerIds = direct.filter((item) => item.isContainer).map((item) => item.id);
  const contents =
    containerIds.length === 0
      ? []
      : await db.items
          .where('[holder.kind+holder.id]')
          .anyOf(containerIds.map((id) => ['container', id]))
          .toArray();
  return [...direct, ...contents].sort(oldestFirst);
}

export async function deleteItemsHeldBy(holder: Holder): Promise<void> {
  const ids = (await itemsHeldBy(holder)).map((item) => item.id);
  await deleteNotesAbout('item', ids);
  await db.items.bulkDelete(ids);
}

function byId<T extends { id: string }>(records: readonly T[]): Map<string, T> {
  return new Map(records.map((record) => [record.id, record]));
}

// The campaign's records, plus the target holder when it belongs to another campaign, so that refusal can be named.
async function loadWorld(campaignId: string, target: Holder): Promise<InventoryWorld> {
  const [items, characters, places] = await Promise.all([
    db.items.where('campaignId').equals(campaignId).toArray(),
    ofCampaign(db.characters, campaignId).toArray(),
    ofCampaign(db.places, campaignId).toArray(),
  ]);
  const world = { itemsById: byId(items), characters: byId(characters), places: byId(places) };
  switch (target.kind) {
    case 'character': {
      const character = await db.characters.get(target.id);
      return character === undefined ? world : { ...world, characters: byId([...characters, character]) };
    }
    case 'container': {
      const container = await db.items.get(target.id);
      return container === undefined ? world : { ...world, itemsById: byId([...items, container]) };
    }
    case 'place': {
      const place = await db.places.get(target.id);
      return place === undefined ? world : { ...world, places: byId([...places, place]) };
    }
  }
}

async function holderCampaignId(holder: Holder): Promise<string | undefined> {
  switch (holder.kind) {
    case 'character':
      return (await db.characters.get(holder.id))?.campaignId;
    case 'container':
      return (await db.items.get(holder.id))?.campaignId;
    case 'place':
      return (await db.places.get(holder.id))?.campaignId;
  }
}

async function putItems(items: readonly Item[]): Promise<void> {
  if (!items.every(isStorableItem)) {
    throw new Error('Invalid item.');
  }
  await db.items.bulkPut([...items]);
}

async function getItem(id: string): Promise<Item> {
  const item = await db.items.get(id);
  if (item === undefined) {
    throw new Error(`Item ${id} does not exist.`);
  }
  return item;
}

async function rootCharacter(item: Item): Promise<Character | undefined> {
  const container = item.holder.kind === 'container' ? await db.items.get(item.holder.id) : undefined;
  const root = rootHolder(item, new Map(container === undefined ? [] : [[container.id, container]]));
  return root?.kind === 'character' ? db.characters.get(root.id) : undefined;
}

// Saves a character after a write that may have re-derived it: the uses of item resources it had and has no longer stay
// on their items (design 4.1), whichever write took them away, and its state companions follow its states. Runs in a
// transaction over characters, items and companions.
export async function putRederived(before: Character, after: Character, now = Date.now(), rules?: RederiveRules): Promise<void> {
  const ownerIds = before.resources.flatMap((resource) => {
    const owner = resource.source === null ? null : itemResourceOf(resource.source);
    return owner === null ? [] : [owner.itemId];
  });
  const owners = (await db.items.bulkGet([...new Set(ownerIds)])).filter((item) => item !== undefined);
  await putItems(releasedUses(owners, before.resources, after.resources, now));
  const stored = { ...after, updatedAt: now };
  if (!isStorableCharacter(stored)) {
    throw new Error('Invalid character change.');
  }
  await db.characters.put(stored);
  await syncStateCompanions(stored, rules, now);
}

// After a write that touches an equipped item, an automated character's numbers follow the gear it holds. Without the
// library the stored values stay.
async function followGear(character: Character | undefined, library: Library | undefined): Promise<void> {
  if (character === undefined || character.build === null || library === undefined) {
    return;
  }
  const items = await itemsHeldBy({ kind: 'character', id: character.id });
  const { character: updated, sheet } = materializeWithSheet(character, library, items);
  if (JSON.stringify(updated) !== JSON.stringify(character)) {
    await putRederived(character, updated, Date.now(), { library, items, sheet });
  }
}

const ARCHIVED = { ok: false, reason: 'archived' } as const;

export type CreateItemResult = { ok: true; item: Item } | { ok: false; reason: HolderRefusal };

export function createItem(
  holder: Holder,
  fields: ItemFields,
  libraryRef: LibraryRef | null = null,
  gear: ItemGear | null = null,
  madeFor: readonly string[] = [],
): Promise<CreateItemResult> {
  return db.transaction('rw', db.items, db.characters, db.places, async () => {
    const campaignId = await holderCampaignId(holder);
    if (campaignId === undefined) {
      return { ok: false, reason: 'missing' };
    }
    const item = newItem({ id: newId(), campaignId, holder, fields, libraryRef, gear, madeFor, now: Date.now() });
    const check = checkHolder(item, holder, await loadWorld(campaignId, holder));
    if (!check.ok) {
      return check;
    }
    await putItems([item]);
    return { ok: true, item };
  });
}

export function updateItemFields(
  id: string,
  fields: ItemFields,
  gear: ItemGear | null,
  madeFor: readonly string[],
  library?: Library,
): Promise<{ ok: true } | { ok: false; reason: ItemChangeRefusal | 'archived' }> {
  return db.transaction('rw', db.items, db.characters, db.companions, async () => {
    const item = await getItem(id);
    const character = await rootCharacter(item);
    if (character?.archived === true) {
      return ARCHIVED;
    }
    const contents = await directlyHeldBy({ kind: 'container', id }).toArray();
    const changes: ItemChange[] = [...itemChanges(item, fields), ...gearChanges(item, gear), ...madeForChanges(item, madeFor)];
    const result = applyItemChanges(item, changes, contents, Date.now());
    if (!result.ok) {
      return result;
    }
    await putItems(result.put);
    if (item.equipped) {
      await followGear(character, library);
    }
    return { ok: true };
  });
}

export function attuneItem(id: string, attuned: boolean, library?: Library): Promise<AttuneResult | typeof ARCHIVED> {
  return db.transaction('rw', db.items, db.characters, db.companions, async () => {
    const item = await getItem(id);
    const character = await rootCharacter(item);
    if (character?.archived === true) {
      return ARCHIVED;
    }
    if (item.attuned === attuned) {
      return { ok: true };
    }
    const carried = character === undefined || !attuned ? [] : await itemsHeldBy({ kind: 'character', id: character.id });
    const result = attuned ? canAttune(item, character?.id ?? '', carried, character?.attunementLimit ?? 0) : { ok: true as const };
    if (!result.ok) {
      return result;
    }
    await putItems([{ ...item, attuned, updatedAt: Date.now() }]);
    if (item.equipped) {
      await followGear(character, library);
    }
    return result;
  });
}

// Equipping an item picked before items had gear fills its gear from its library entry first.
export function equipItem(id: string, equipped: boolean, library?: Library): Promise<EquipResult | typeof ARCHIVED> {
  return db.transaction('rw', db.items, db.characters, db.companions, async () => {
    const stored = await getItem(id);
    const character = await rootCharacter(stored);
    if (character?.archived === true) {
      return ARCHIVED;
    }
    if (stored.equipped === equipped) {
      return { ok: true };
    }
    const item = equipped && library !== undefined ? { ...stored, gear: linkedGear(stored, library) } : stored;
    const result = equipped ? canEquip(item) : { ok: true as const };
    if (result.ok) {
      await putItems([{ ...item, equipped, updatedAt: Date.now() }]);
      await followGear(character, library);
    }
    return result;
  });
}

// Undo of an Equip or Attune switch: the item goes back before the play state does, so a state the switch ended holds
// again, with the state companions in `kept` its save deleted.
export function undoItemSwitch(characterId: string, change: ItemSwitch, play: PlayState, kept: readonly Companion[], library?: Library): Promise<void> {
  return db.transaction('rw', db.items, db.characters, db.companions, async () => {
    await putBackStateCompanions(kept);
    const item = await getItem(change.itemId);
    await putItems([{ ...switchedItem(item, change), updatedAt: Date.now() }]);
    const character = await db.characters.get(characterId);
    if (character === undefined) {
      throw new Error(`Character ${characterId} does not exist.`);
    }
    const context = library === undefined ? undefined : { library, items: await itemsHeldBy({ kind: 'character', id: characterId }) };
    const applied = applyChangeWithSheet(character, { field: 'play', value: play }, context);
    await putRederived(character, applied.character, Date.now(), context === undefined ? undefined : { ...context, sheet: applied.sheet });
  });
}

export function moveItem(
  id: string,
  to: Holder,
  count: number,
  library?: Library,
): Promise<{ ok: true } | Extract<MovePlan, { ok: false }>> {
  return db.transaction('rw', db.items, db.characters, db.places, db.companions, async () => {
    const item = await getItem(id);
    const character = await rootCharacter(item);
    if (character?.archived === true) {
      return ARCHIVED;
    }
    const plan = planMove(item, count, to, await loadWorld(item.campaignId, to), newId(), Date.now());
    if (!plan.ok) {
      return plan;
    }
    await putItems(plan.put);
    if (item.equipped) {
      await followGear(character, library);
    }
    return { ok: true };
  });
}

export function deleteItem(id: string, library?: Library): Promise<{ ok: true } | typeof ARCHIVED> {
  return db.transaction('rw', db.items, db.characters, db.notes, db.companions, async () => {
    const item = await db.items.get(id);
    if (item === undefined) {
      return { ok: true };
    }
    const character = await rootCharacter(item);
    if (character?.archived === true) {
      return ARCHIVED;
    }
    if (item.isContainer) {
      await putItems(liftContents(item, await directlyHeldBy({ kind: 'container', id }).toArray(), Date.now()));
    }
    await deleteNotesAbout('item', [id]);
    await db.items.delete(id);
    if (item.equipped) {
      await followGear(character, library);
    }
    return { ok: true };
  });
}

export function loadCharacterItems(characterId: string): Promise<Item[]> {
  return db.transaction('r', db.items, () => itemsHeldBy({ kind: 'character', id: characterId }));
}

export function watchCharacterItems(characterId: string): Subscribable<Item[]> {
  return distinctByValue(live(() => loadCharacterItems(characterId)));
}

export interface Gear {
  character: Character;
  campaign: Campaign;
  items: readonly Item[];
}

export function watchGear(characterId: string): Subscribable<Gear | undefined> {
  return live(() =>
    db.transaction('r', db.campaigns, db.characters, db.items, async () => {
      const character = await db.characters.get(characterId);
      const campaign = character === undefined ? undefined : await db.campaigns.get(character.campaignId);
      if (character === undefined || campaign === undefined) {
        return undefined;
      }
      return { character, campaign, items: await itemsHeldBy({ kind: 'character', id: characterId }) };
    }),
  );
}

export interface MoveTargets {
  characters: readonly Character[];
  places: readonly Place[];
  containers: readonly Item[];
}

export function watchMoveTargets(campaignId: string): Subscribable<MoveTargets> {
  return live(() =>
    db.transaction('r', db.characters, db.places, db.items, async () => {
      const characters = await ofCampaign(db.characters, campaignId).toArray();
      const archived = new Set(characters.filter((character) => character.archived).map((character) => character.id));
      const containers = await db.items.where('campaignId').equals(campaignId).toArray();
      return {
        characters: characters.filter((character) => !character.archived),
        places: await ofCampaign(db.places, campaignId).toArray(),
        containers: containers
          .filter((item) => item.isContainer && !(item.holder.kind === 'character' && archived.has(item.holder.id)))
          .sort(oldestFirst),
      };
    }),
  );
}
