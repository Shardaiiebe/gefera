import type { TFunction } from 'i18next';
import { isEquippable, sameHolder, type Holder, type Item } from '@/domain/inventory';
import type { Library } from '@/domain/library';
import { linkedGear } from '@/domain/libraryCopy';
import type { AcWarning } from '@/rules/armorClass';
import type { DerivedState } from '@/rules/derive';
import { formatHundredths } from '@/rules/format';
import type { ArmorForm } from './gearForm';
import type { GearRules } from './gearLibrary';

// A character's gear comes with attunement; a place shows only what is left there.
export type GearOwner =
  | { kind: 'character'; id: string; name: string; attunementLimit: number }
  | { kind: 'place'; id: string; name: string };

export function ownerHolder(owner: GearOwner): Holder & { kind: GearOwner['kind'] } {
  return { kind: owner.kind, id: owner.id };
}

export interface GearEntry {
  item: Item;
  contents: readonly Item[];
}

export function gearEntries(holder: Holder, items: readonly Item[]): GearEntry[] {
  return items
    .filter((item) => sameHolder(item.holder, holder))
    .map((item) => ({
      item,
      contents: item.isContainer ? items.filter((content) => sameHolder(content.holder, inside(item))) : [],
    }));
}

function inside(container: Item): Holder {
  return { kind: 'container', id: container.id };
}

// Equip sits on the items a character holds outside a container that are equippable, or become so through their
// library entry. Unequip sits on every equipped item.
export function offersEquip(item: Item, owner: GearOwner, library: Library | undefined): boolean {
  if (item.equipped) {
    return true;
  }
  if (owner.kind !== 'character' || item.holder.kind !== 'character') {
    return false;
  }
  return isEquippable(item) || (library !== undefined && isEquippable({ ...item, gear: linkedGear(item, library) }));
}

// On an automated character, Equip and every write to an equipped item re-derive the sheet and keep the uses of the
// item's resources, which needs the rules, so they wait until the rules have loaded.
export function waitsForRules(
  item: Pick<Item, 'equipped'>,
  rules: Pick<GearRules, 'automated' | 'library'>,
  control: 'equip' | 'other',
): boolean {
  return rules.automated && rules.library === undefined && (control === 'equip' || item.equipped);
}

// A state body armour can be made for (Dragon Wings): its key, as an item's `madeFor` holds it, and its name.
export interface MadeForOffer {
  key: string;
  name: string;
}

export function madeForOffers(states: readonly Pick<DerivedState, 'id' | 'name' | 'unlessMadeFor'>[]): MadeForOffer[] {
  return states.filter((state) => state.unlessMadeFor).map((state) => ({ key: state.id, name: state.name }));
}

// The item dialog offers them only on body armour, never on a shield.
export function offersMadeFor(armor: Pick<ArmorForm, 'on' | 'category'>): boolean {
  return armor.on && armor.category !== 'shield';
}

export function toggledMadeFor(held: readonly string[], key: string, on: boolean): string[] {
  const rest = held.filter((kept) => kept !== key);
  return on ? [...rest, key] : rest;
}

export function armorWarningText(warning: AcWarning, t: TFunction): string {
  switch (warning.kind) {
    case 'notProficient':
      return t(`equipment.warnings.notProficient.${warning.category}`);
    case 'strength':
      return t('equipment.warnings.strength', { name: warning.name, strength: warning.strength });
    case 'severalArmors':
    case 'severalShields':
      return t(`equipment.warnings.${warning.kind}`);
  }
}

export function itemWeight(item: Pick<Item, 'quantity' | 'weightHundredths'>): number {
  return item.quantity * item.weightHundredths;
}

export function containerTotal({ item, contents }: GearEntry): number {
  const contentsWeight = item.contentsWeightless
    ? 0
    : contents.reduce((sum, content) => sum + itemWeight(content), 0);
  return itemWeight(item) + contentsWeight;
}

export function weightText(hundredths: number): string | null {
  return hundredths === 0 ? null : formatHundredths(hundredths);
}

export function quantityText(quantity: number): string | null {
  return quantity > 1 ? String(quantity) : null;
}

export type FocusOutcome = 'wait' | 'item' | 'heading';

// Where focus goes once a write shows up: the item when it sits where it was sent, the list heading once it left.
// A null holder means the item was deleted.
export function focusOutcome(itemId: string, expected: Holder | null, items: readonly Item[]): FocusOutcome {
  const item = items.find((candidate) => candidate.id === itemId);
  if (item === undefined) {
    return 'heading';
  }
  return expected !== null && sameHolder(item.holder, expected) ? 'item' : 'wait';
}
