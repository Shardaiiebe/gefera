import { coinWeightHundredths } from '@/rules/carrying';
import type { Character, Range } from './character';
import { totalCoins, type Coin, type Coins } from './coins';
import type { ArmorData, WeaponData } from './effects';
import type { Name } from './name';
import { isEntryIdOf, type LibraryRef } from './pack';
import type { Place } from './place';

export const HOLDER_KINDS = ['character', 'container', 'place'] as const;

export type HolderKind = (typeof HOLDER_KINDS)[number];

// A 'container' holder's id is an item id.
export interface Holder {
  kind: HolderKind;
  id: string;
}

export interface ItemValue {
  amount: number;
  coin: Coin;
}

export interface ItemGear {
  weapon: WeaponData | null;
  armor: ArmorData | null;
}

// `chargesUsed` keeps a magic item's spent charges, and `usesKept` the uses of its other resources by their key after
// `item:<id>#`, while the item gives the character nothing, so equipping again doesn't refill them. `madeFor` holds the
// keys of the states body armour is made for (Dragon Wings): it doesn't count against their armour need.
export interface Item {
  id: string;
  campaignId: string;
  holder: Holder;
  name: string;
  quantity: number;
  weightHundredths: number;
  value: ItemValue;
  notes: string;
  needsAttunement: boolean;
  attuned: boolean;
  equipped: boolean;
  gear: ItemGear | null;
  chargesUsed: number;
  usesKept: Record<string, number>;
  madeFor: string[];
  isContainer: boolean;
  contentsWeightless: boolean;
  libraryRef: LibraryRef | null;
  createdAt: number;
  updatedAt: number;
}

export type ItemV2 = Omit<Item, 'equipped' | 'gear' | 'chargesUsed' | 'usesKept' | 'madeFor'>;

export type ItemV1 = Omit<ItemV2, 'libraryRef'>;

export function upgradeItemV1(item: ItemV1 & Partial<Pick<ItemV2, 'libraryRef'>>): ItemV2 {
  return { ...item, libraryRef: item.libraryRef ?? null };
}

export function lacksGearFields(item: object): boolean {
  return !('equipped' in item) || !('gear' in item) || !('chargesUsed' in item);
}

export function upgradeItemV2(
  item: ItemV2 & Partial<Pick<Item, 'equipped' | 'gear' | 'chargesUsed' | 'usesKept' | 'madeFor'>>,
): Item {
  return {
    ...item,
    equipped: item.equipped ?? false,
    gear: item.gear ?? null,
    chargesUsed: item.chargesUsed ?? 0,
    usesKept: item.usesKept ?? {},
    madeFor: item.madeFor ?? [],
  };
}

export function lacksUsesKept(item: object): boolean {
  return !('usesKept' in item);
}

export type ItemV3 = Omit<Item, 'madeFor'>;

export function lacksMadeFor(item: object): boolean {
  return !('madeFor' in item);
}

export function upgradeItemV3(item: ItemV3): Item {
  return { ...item, madeFor: [] };
}

export const ITEM_LIMITS = {
  quantity: { min: 1, max: 9_999 },
  weightHundredths: { min: 0, max: 999_999 },
  valueAmount: { min: 0, max: 999_999 },
  notesMaxLength: 2_000,
  chargesUsed: { min: 0, max: 999 },
  usesKeptMax: 50,
  usesKeptKeyMaxLength: 200,
  madeForMax: 20,
} as const satisfies {
  quantity: Range;
  weightHundredths: Range;
  valueAmount: Range;
  notesMaxLength: number;
  chargesUsed: Range;
  usesKeptMax: number;
  usesKeptKeyMaxLength: number;
  madeForMax: number;
};

export interface ItemFields {
  name: Name;
  quantity: number;
  weightHundredths: number;
  value: ItemValue;
  notes: string;
  needsAttunement: boolean;
  isContainer: boolean;
  contentsWeightless: boolean;
}

export type ItemChange =
  | { field: 'name'; value: Name }
  | { field: 'quantity' | 'weightHundredths'; value: number }
  | { field: 'value'; value: ItemValue }
  | { field: 'notes'; value: string }
  | { field: 'needsAttunement' | 'isContainer' | 'contentsWeightless'; value: boolean }
  | { field: 'gear'; value: ItemGear | null }
  | { field: 'madeFor'; value: readonly string[] };

export function copyGear(gear: ItemGear | null): ItemGear | null {
  if (gear === null) {
    return null;
  }
  return {
    weapon: gear.weapon === null ? null : structuredClone(gear.weapon),
    armor: gear.armor === null ? null : structuredClone(gear.armor),
  };
}

export function newItem({
  id,
  campaignId,
  holder,
  fields,
  libraryRef,
  gear = null,
  madeFor = [],
  now,
}: {
  id: string;
  campaignId: string;
  holder: Holder;
  fields: ItemFields;
  libraryRef: LibraryRef | null;
  gear?: ItemGear | null;
  madeFor?: readonly string[];
  now: number;
}): Item {
  return {
    id,
    campaignId,
    holder: { ...holder },
    name: fields.name,
    quantity: fields.quantity,
    weightHundredths: fields.weightHundredths,
    value: { amount: fields.value.amount, coin: fields.value.coin },
    notes: fields.notes,
    needsAttunement: fields.needsAttunement,
    attuned: false,
    equipped: false,
    gear: copyGear(gear),
    chargesUsed: 0,
    usesKept: {},
    madeFor: isBodyArmor(gear) ? [...madeFor] : [],
    isContainer: fields.isContainer,
    contentsWeightless: fields.contentsWeightless,
    libraryRef: libraryRef === null ? null : { ...libraryRef },
    createdAt: now,
    updatedAt: now,
  };
}

export function isMagicItem(item: Pick<Item, 'needsAttunement' | 'libraryRef'>): boolean {
  const { libraryRef } = item;
  return item.needsAttunement || (libraryRef !== null && isEntryIdOf(libraryRef.entryId, libraryRef.packId, 'magic-item'));
}

// Weapons, armour and magic items can be equipped; only while held directly by a character.
export function isEquippable(item: Pick<Item, 'needsAttunement' | 'libraryRef' | 'gear'>): boolean {
  const { gear } = item;
  return (gear !== null && (gear.weapon !== null || gear.armor !== null)) || isMagicItem(item);
}

// Armour that is no shield: only it can be made for a state.
export function isBodyArmor(gear: ItemGear | null): boolean {
  const armor = gear?.armor ?? null;
  return armor !== null && armor.category !== 'shield';
}

export function followsItemRules(
  item: Pick<
    Item,
    | 'id'
    | 'holder'
    | 'quantity'
    | 'needsAttunement'
    | 'attuned'
    | 'equipped'
    | 'gear'
    | 'madeFor'
    | 'libraryRef'
    | 'isContainer'
    | 'contentsWeightless'
  >,
): boolean {
  return (
    (item.madeFor.length === 0 || isBodyArmor(item.gear)) &&
    (!item.contentsWeightless || item.isContainer) &&
    (!item.isContainer || item.quantity === 1) &&
    (!item.attuned || (item.needsAttunement && item.quantity === 1)) &&
    (!item.equipped || (item.holder.kind === 'character' && isEquippable(item))) &&
    (item.holder.kind !== 'container' || (!item.isContainer && item.holder.id !== item.id))
  );
}

export type EquipResult = { ok: true } | { ok: false; reason: 'notEquippable' | 'notCarried' };

export function canEquip(item: Item): EquipResult {
  if (!isEquippable(item)) {
    return { ok: false, reason: 'notEquippable' };
  }
  return item.holder.kind === 'character' ? { ok: true } : { ok: false, reason: 'notCarried' };
}

// The Equip or Attune switch on one item, with the value it sets.
export interface ItemSwitch {
  itemId: string;
  flag: 'equipped' | 'attuned';
  value: boolean;
}

export function switchedItem(item: Item, change: ItemSwitch): Item {
  return change.flag === 'equipped' ? { ...item, equipped: change.value } : { ...item, attuned: change.value };
}

export function sameHolder(a: Holder, b: Holder): boolean {
  return a.kind === b.kind && a.id === b.id;
}

export function rootHolder(item: Item, itemsById: ReadonlyMap<string, Item>): Holder | undefined {
  if (item.holder.kind !== 'container') {
    return item.holder;
  }
  const container = itemsById.get(item.holder.id);
  return container === undefined || container.holder.kind === 'container' ? undefined : container.holder;
}

function byId(items: readonly Item[]): Map<string, Item> {
  return new Map(items.map((item) => [item.id, item]));
}

function isOnCharacter(item: Item, characterId: string, itemsById: ReadonlyMap<string, Item>): boolean {
  const root = rootHolder(item, itemsById);
  return root?.kind === 'character' && root.id === characterId;
}

export function carriedWeight(characterId: string, items: readonly Item[], coins: Readonly<Coins>): number {
  const itemsById = byId(items);
  let total = coinWeightHundredths(totalCoins(coins));
  for (const item of items) {
    const container = item.holder.kind === 'container' ? itemsById.get(item.holder.id) : undefined;
    if (isOnCharacter(item, characterId, itemsById) && container?.contentsWeightless !== true) {
      total += item.quantity * item.weightHundredths;
    }
  }
  return total;
}

export function attunedCount(characterId: string, items: readonly Item[]): number {
  const itemsById = byId(items);
  return items.filter((item) => item.attuned && isOnCharacter(item, characterId, itemsById)).length;
}

export type AttuneResult = { ok: true } | { ok: false; reason: 'limit' | 'notAttunable' | 'notCarried' };

export function canAttune(item: Item, characterId: string, items: readonly Item[], limit: number): AttuneResult {
  if (!item.needsAttunement || item.quantity !== 1) {
    return { ok: false, reason: 'notAttunable' };
  }
  if (!isOnCharacter(item, characterId, byId(items))) {
    return { ok: false, reason: 'notCarried' };
  }
  const others = attunedCount(
    characterId,
    items.filter((other) => other.id !== item.id),
  );
  return others < limit ? { ok: true } : { ok: false, reason: 'limit' };
}

export interface InventoryWorld {
  itemsById: ReadonlyMap<string, Item>;
  characters: ReadonlyMap<string, Pick<Character, 'id' | 'campaignId' | 'archived'>>;
  places: ReadonlyMap<string, Pick<Place, 'id' | 'campaignId'>>;
}

export type HolderRefusal =
  | 'missing'
  | 'otherCampaign'
  | 'archived'
  | 'self'
  | 'notAContainer'
  | 'containerIntoContainer';

export type MoveRefusal = HolderRefusal | 'sameHolder';

export function checkHolder(
  item: Pick<Item, 'id' | 'campaignId' | 'isContainer'>,
  to: Holder,
  world: InventoryWorld,
): { ok: true } | { ok: false; reason: HolderRefusal } {
  if (to.kind === 'container' && to.id === item.id) {
    return { ok: false, reason: 'self' };
  }
  const target = holderRecord(to, world);
  if (target === undefined) {
    return { ok: false, reason: 'missing' };
  }
  if (target.campaignId !== item.campaignId) {
    return { ok: false, reason: 'otherCampaign' };
  }
  if (to.kind === 'container') {
    const container = world.itemsById.get(to.id);
    if (container?.isContainer !== true || container.holder.kind === 'container') {
      return { ok: false, reason: 'notAContainer' };
    }
    if (item.isContainer) {
      return { ok: false, reason: 'containerIntoContainer' };
    }
    if (container.holder.kind === 'character' && world.characters.get(container.holder.id)?.archived === true) {
      return { ok: false, reason: 'archived' };
    }
  }
  if (to.kind === 'character' && world.characters.get(to.id)?.archived === true) {
    return { ok: false, reason: 'archived' };
  }
  return { ok: true };
}

function holderRecord(holder: Holder, world: InventoryWorld): { campaignId: string } | undefined {
  switch (holder.kind) {
    case 'character':
      return world.characters.get(holder.id);
    case 'container':
      return world.itemsById.get(holder.id);
    case 'place':
      return world.places.get(holder.id);
  }
}

export function checkMove(
  item: Item,
  to: Holder,
  world: InventoryWorld,
): { ok: true } | { ok: false; reason: MoveRefusal } {
  return sameHolder(item.holder, to) ? { ok: false, reason: 'sameHolder' } : checkHolder(item, to, world);
}

export type SplitResult = { ok: true; kept: Item; part: Item } | { ok: false; reason: 'count' | 'container' };

// The part that leaves starts fresh: spent uses stay with the part that stays, on the item or on its character.
export function splitStack(item: Item, count: number, newId: string, now: number): SplitResult {
  if (item.isContainer) {
    return { ok: false, reason: 'container' };
  }
  if (!Number.isInteger(count) || count < 1 || count >= item.quantity) {
    return { ok: false, reason: 'count' };
  }
  return {
    ok: true,
    kept: { ...item, quantity: item.quantity - count, updatedAt: now },
    part: {
      ...item,
      id: newId,
      holder: { ...item.holder },
      value: { ...item.value },
      libraryRef: item.libraryRef === null ? null : { ...item.libraryRef },
      gear: copyGear(item.gear),
      madeFor: [...item.madeFor],
      chargesUsed: 0,
      usesKept: {},
      equipped: false,
      quantity: count,
      createdAt: now,
      updatedAt: now,
    },
  };
}

export type MovePlan = { ok: true; put: Item[] } | { ok: false; reason: MoveRefusal | 'count' | 'container' };

export function planMove(
  item: Item,
  count: number,
  to: Holder,
  world: InventoryWorld,
  newId: string,
  now: number,
): MovePlan {
  const check = checkMove(item, to, world);
  if (!check.ok) {
    return check;
  }
  if (count === item.quantity) {
    const leaves = leavesCharacter(item, to, world.itemsById);
    const moved: Item = {
      ...item,
      holder: { ...to },
      attuned: item.attuned && !leaves,
      equipped: item.equipped && !leaves && to.kind === 'character',
      updatedAt: now,
    };
    const contents = leaves && item.isContainer ? contentsOf(item.id, [...world.itemsById.values()]) : [];
    const unattuned = contents
      .filter((content) => content.attuned)
      .map((content) => ({ ...content, attuned: false, updatedAt: now }));
    return { ok: true, put: [moved, ...unattuned] };
  }
  const split = splitStack(item, count, newId, now);
  return split.ok ? { ok: true, put: [split.kept, { ...split.part, holder: { ...to } }] } : split;
}

function leavesCharacter(item: Item, to: Holder, itemsById: ReadonlyMap<string, Item>): boolean {
  const from = rootHolder(item, itemsById);
  if (from?.kind !== 'character') {
    return false;
  }
  const destination = to.kind === 'container' ? itemsById.get(to.id)?.holder : to;
  return destination === undefined || !sameHolder(from, destination);
}

function contentsOf(containerId: string, items: readonly Item[]): Item[] {
  return items.filter((item) => item.holder.kind === 'container' && item.holder.id === containerId);
}

export function liftContents(container: Item, items: readonly Item[], now: number): Item[] {
  return contentsOf(container.id, items).map((item) => ({ ...item, holder: { ...container.holder }, updatedAt: now }));
}

export function canBecomeContainer(item: Item): boolean {
  return item.holder.kind !== 'container' && item.quantity === 1;
}

export function heldBy(holder: Holder, items: readonly Item[]): Item[] {
  const direct = items.filter((item) => sameHolder(item.holder, holder));
  const containerIds = new Set(direct.filter((item) => item.isContainer).map((item) => item.id));
  return [
    ...direct,
    ...items.filter((item) => item.holder.kind === 'container' && containerIds.has(item.holder.id)),
  ];
}

export type ItemChangeRefusal = 'containerQuantity' | 'cannotBeContainer' | 'notAContainer';

export type ItemChangeResult = { ok: true; put: Item[] } | { ok: false; reason: ItemChangeRefusal };

export function applyItemChange(item: Item, change: ItemChange, items: readonly Item[], now: number): ItemChangeResult {
  const updated = { ...item, updatedAt: now };
  switch (change.field) {
    case 'name':
    case 'weightHundredths':
    case 'notes':
      return { ok: true, put: [{ ...updated, [change.field]: change.value }] };
    case 'value':
      return { ok: true, put: [{ ...updated, value: { ...change.value } }] };
    case 'quantity':
      if (item.isContainer && change.value !== 1) {
        return { ok: false, reason: 'containerQuantity' };
      }
      return {
        ok: true,
        put: [{ ...updated, quantity: change.value, attuned: item.attuned && change.value === 1 }],
      };
    case 'needsAttunement':
      return {
        ok: true,
        put: [
          {
            ...updated,
            needsAttunement: change.value,
            attuned: item.attuned && change.value,
            equipped: item.equipped && isEquippable({ ...item, needsAttunement: change.value }),
          },
        ],
      };
    case 'isContainer':
      if (change.value === item.isContainer) {
        return { ok: true, put: [updated] };
      }
      if (change.value) {
        return canBecomeContainer(item)
          ? { ok: true, put: [{ ...updated, isContainer: true }] }
          : { ok: false, reason: 'cannotBeContainer' };
      }
      return {
        ok: true,
        put: [{ ...updated, isContainer: false, contentsWeightless: false }, ...liftContents(item, items, now)],
      };
    case 'contentsWeightless':
      return change.value && !item.isContainer
        ? { ok: false, reason: 'notAContainer' }
        : { ok: true, put: [{ ...updated, contentsWeightless: change.value }] };
    case 'gear': {
      const gear = copyGear(change.value);
      return {
        ok: true,
        put: [
          {
            ...updated,
            gear,
            equipped: item.equipped && isEquippable({ ...item, gear }),
            madeFor: isBodyArmor(gear) ? item.madeFor : [],
          },
        ],
      };
    }
    case 'madeFor':
      return { ok: true, put: [{ ...updated, madeFor: isBodyArmor(item.gear) ? [...change.value] : [] }] };
    default:
      throw new Error(`Unhandled item change: ${JSON.stringify(change satisfies never)}`);
  }
}

export function applyItemChanges(
  item: Item,
  changes: readonly ItemChange[],
  items: readonly Item[],
  now: number,
): ItemChangeResult {
  const put = new Map<string, Item>();
  for (const change of changes) {
    const result = applyItemChange(
      put.get(item.id) ?? item,
      change,
      items.map((other) => put.get(other.id) ?? other),
      now,
    );
    if (!result.ok) {
      return result;
    }
    for (const updated of result.put) {
      put.set(updated.id, updated);
    }
  }
  return { ok: true, put: [...put.values()] };
}

export function oldestFirst(a: Item, b: Item): number {
  if (a.createdAt !== b.createdAt) {
    return a.createdAt - b.createdAt;
  }
  if (a.id === b.id) {
    return 0;
  }
  return a.id < b.id ? -1 : 1;
}
