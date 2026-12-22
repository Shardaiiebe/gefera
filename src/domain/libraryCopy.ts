import type { ToolProficiency } from './character';
import type { Coin } from './coins';
import { copyGear, type Item, type ItemFields, type ItemGear, type ItemValue } from './inventory';
import type { Library } from './library';
import { parseName, type Name } from './name';
import { libraryRefOf, type LibraryEntryOf } from './pack';
import type { Spell } from './play';

export type ItemLikeEntry = LibraryEntryOf<'item' | 'tool' | 'magic-item'>;

// SRD 5.1 (PDF page 62), Equipment, Coins: Standard Exchange Rates.
const COPPER_PER_COIN = { cp: 1, sp: 10, ep: 50, gp: 100, pp: 1_000 } as const satisfies Record<Coin, number>;
// Prices per piece read like the book's prices, which use no electrum or platinum.
const PIECE_COINS = ['gp', 'sp', 'cp'] as const satisfies readonly Coin[];

export function spellFromEntry(entry: LibraryEntryOf<'spell'>, id: string): Spell {
  return {
    id,
    name: entry.entry.name,
    level: entry.entry.level,
    prepared: true,
    alwaysPrepared: false,
    concentration: entry.entry.concentration,
    ritual: entry.entry.ritual,
    notes: '',
    libraryRef: libraryRefOf(entry),
    source: null,
    countsFor: null,
  };
}

// The weapon and armour numbers an item is picked with; a tool has none.
export function gearFromEntry({ type, entry }: ItemLikeEntry): ItemGear | null {
  if (type === 'tool' || (entry.weapon === null && entry.armor === null)) {
    return null;
  }
  return copyGear({ weapon: entry.weapon, armor: entry.armor });
}

// An item picked before items had gear takes it from its library entry.
export function linkedGear(item: Pick<Item, 'gear' | 'libraryRef'>, library: Library): ItemGear | null {
  if (item.gear !== null || item.libraryRef === null) {
    return item.gear;
  }
  const entry = library.get(item.libraryRef);
  return entry?.type === 'item' || entry?.type === 'magic-item' ? gearFromEntry(entry) : null;
}

export function toolProficiencyFromEntry(entry: LibraryEntryOf<'tool'>): ToolProficiency {
  return { name: entry.entry.name, proficiency: 'proficient', ability: entry.entry.ability };
}

export function pieceWeightHundredths(bundleWeight: number, bundle: number): number {
  return Math.round(bundleWeight / bundle);
}

export function pieceValue(bundleValue: ItemValue, bundle: number): ItemValue {
  if (bundle === 1) {
    return { ...bundleValue };
  }
  const copper = Math.floor((bundleValue.amount * COPPER_PER_COIN[bundleValue.coin]) / bundle);
  const coin = PIECE_COINS.find((candidate) => copper % COPPER_PER_COIN[candidate] === 0) ?? 'cp';
  return { amount: copper / COPPER_PER_COIN[coin], coin };
}

function entryName(name: string): Name {
  const parsed = parseName(name);
  if (!parsed.ok) {
    throw new Error(`Library entry name is not a valid name: ${name}`);
  }
  return parsed.name;
}

const NO_VALUE: ItemValue = { amount: 0, coin: 'gp' };

export function itemFieldsFromEntry({ type, entry }: ItemLikeEntry): ItemFields {
  const bundle = type === 'item' ? entry.bundle : 1;
  const value = type === 'magic-item' ? null : entry.value;
  return {
    name: entryName(entry.name),
    quantity: bundle,
    weightHundredths: entry.weightHundredths === null ? 0 : pieceWeightHundredths(entry.weightHundredths, bundle),
    value: value === null ? { ...NO_VALUE } : pieceValue(value, bundle),
    notes: '',
    needsAttunement: type === 'magic-item' && entry.attunement.required,
    isContainer: type !== 'tool' && entry.isContainer,
    contentsWeightless: type !== 'tool' && entry.contentsWeightless,
  };
}
