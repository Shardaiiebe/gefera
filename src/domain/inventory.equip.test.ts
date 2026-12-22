import { describe, expect, it } from 'vitest';
import { testItem, testLibrary } from '@/rules/testLibrary';
import {
  applyItemChange,
  canEquip,
  copyGear,
  followsItemRules,
  isBodyArmor,
  isEquippable,
  lacksGearFields,
  lacksMadeFor,
  newItem,
  planMove,
  splitStack,
  upgradeItemV2,
  upgradeItemV3,
  type InventoryWorld,
  type Item,
} from './inventory';
import { gearFromEntry } from './libraryCopy';
import { parseName } from './name';

const library = testLibrary();

function name(input: string) {
  const parsed = parseName(input);
  if (!parsed.ok) {
    throw new Error(input);
  }
  return parsed.name;
}

const plain = (id: string, patch: Partial<Item> = {}): Item => ({
  ...newItem({
    id,
    campaignId: 'k1',
    holder: { kind: 'character', id: 'h1' },
    fields: { name: name(id), quantity: 1, weightHundredths: 0, value: { amount: 0, coin: 'gp' }, notes: '', needsAttunement: false, isContainer: false, contentsWeightless: false },
    libraryRef: null,
    now: 1,
  }),
  ...patch,
});

const world = (items: Item[]): InventoryWorld => ({
  itemsById: new Map(items.map((item) => [item.id, item])),
  characters: new Map([
    ['h1', { id: 'h1', campaignId: 'k1', archived: false }],
    ['h2', { id: 'h2', campaignId: 'k1', archived: false }],
  ]),
  places: new Map([['p1', { id: 'p1', campaignId: 'k1' }]]),
});

describe('gear on items', () => {
  it('copies the weapon or armour numbers from a library entry, none for a tool or plain gear', () => {
    const rapier = testItem(library, 'rapier', 'h1');
    expect(rapier.gear).toEqual({ weapon: { class: 'martial', range: 'melee', damage: { dice: '1d8', type: 'piercing' }, versatile: null, properties: ['finesse'], reach: null, bonus: 0, base: null }, armor: null });
    expect(testItem(library, 'leather-armor', 'h1').gear?.armor).toMatchObject({ category: 'light', base: 11 });
    expect(testItem(library, 'rope', 'h1').gear).toBeNull();
    const tools = library.bySlug('tool', 'thieves-tools');
    expect(tools === undefined ? 'missing' : gearFromEntry(tools)).toBeNull();
    expect(copyGear(null)).toBeNull();
    expect(copyGear(rapier.gear)).toEqual(rapier.gear);
    expect(copyGear(rapier.gear)?.weapon).not.toBe(rapier.gear?.weapon);
  });

  it('can equip weapons, armour and magic items held by a character, nothing else', () => {
    expect(isEquippable(testItem(library, 'rapier', 'h1'))).toBe(true);
    expect(isEquippable(testItem(library, 'ring-of-protection', 'h1'))).toBe(true);
    expect(isEquippable(plain('rope', { needsAttunement: true }))).toBe(true);
    expect(isEquippable(plain('rope'))).toBe(false);
    expect(canEquip(plain('rope'))).toEqual({ ok: false, reason: 'notEquippable' });
    expect(canEquip(testItem(library, 'rapier', 'h1'))).toEqual({ ok: true });
    expect(canEquip({ ...testItem(library, 'rapier', 'h1'), holder: { kind: 'container', id: 'box' } })).toEqual({ ok: false, reason: 'notCarried' });
    expect(followsItemRules(testItem(library, 'rapier', 'h1', true))).toBe(true);
    expect(followsItemRules({ ...testItem(library, 'rapier', 'h1', true), holder: { kind: 'place', id: 'p1' } })).toBe(false);
    expect(followsItemRules(plain('rope', { equipped: true }))).toBe(false);
  });

  it('unequips an item that leaves the character or goes into a container, and never a split part', () => {
    const rapier = testItem(library, 'rapier', 'h1', true);
    const box = plain('box', { isContainer: true });
    const toFriend = planMove(rapier, 1, { kind: 'character', id: 'h2' }, world([rapier, box]), 'n', 2);
    expect(toFriend.ok && toFriend.put[0]?.equipped).toBe(false);
    const intoBox = planMove(rapier, 1, { kind: 'container', id: 'box' }, world([rapier, box]), 'n', 2);
    expect(intoBox.ok && intoBox.put[0]?.equipped).toBe(false);
    const daggers = { ...testItem(library, 'dagger', 'h1', true), quantity: 3 };
    const split = splitStack(daggers, 1, 'n', 2);
    expect(split.ok && [split.kept.equipped, split.part.equipped, split.part.gear]).toEqual([true, false, daggers.gear]);
    expect(split.ok && split.part.gear).not.toBe(daggers.gear);
  });

  it('unequips a plain item when it stops needing attunement', () => {
    const relic = plain('relic', { needsAttunement: true, equipped: true });
    const result = applyItemChange(relic, { field: 'needsAttunement', value: false }, [relic], 2);
    expect(result.ok && result.put[0]?.equipped).toBe(false);
    const sword = testItem(library, 'rapier', 'h1', true, { needsAttunement: true });
    const kept = applyItemChange(sword, { field: 'needsAttunement', value: false }, [sword], 2);
    expect(kept.ok && kept.put[0]?.equipped).toBe(true);
  });

  it('upgrades an item stored before gear and leaves one that has it', () => {
    const { equipped, gear, chargesUsed, ...old } = plain('rope');
    expect([equipped, gear, chargesUsed]).toEqual([false, null, 0]);
    expect(lacksGearFields(old)).toBe(true);
    expect(upgradeItemV2(old)).toEqual(plain('rope'));
    const worn = { ...plain('wand'), equipped: true, chargesUsed: 2 };
    expect(lacksGearFields(worn)).toBe(false);
    expect(upgradeItemV2(worn)).toEqual(worn);
  });
});

describe('armour made for a state', () => {
  const wings = 'srd-5.1:feature:dragon-wings#wings';
  const plate = () => testItem(library, 'plate', 'h1');
  const shield = () => testItem(library, 'shield', 'h1');

  it('counts only armour that is no shield as body armour', () => {
    expect([plate(), testItem(library, 'leather-armor', 'h1'), shield(), testItem(library, 'rapier', 'h1'), plain('rope')].map((item) => isBodyArmor(item.gear))).toEqual([
      true,
      true,
      false,
      false,
      false,
    ]);
  });

  it('holds the keys only on body armour', () => {
    expect(followsItemRules({ ...plate(), madeFor: [wings] })).toBe(true);
    expect(followsItemRules({ ...shield(), madeFor: [wings] })).toBe(false);
    expect(followsItemRules(plain('rope', { madeFor: [wings] }))).toBe(false);
  });

  it('is made for none when new, unless it is body armour given keys', () => {
    expect(plain('rope').madeFor).toEqual([]);
    const fields = { name: name('Plate'), quantity: 1, weightHundredths: 0, value: { amount: 0, coin: 'gp' as const }, notes: '', needsAttunement: false, isContainer: false, contentsWeightless: false };
    const made = (gear: Item['gear']) =>
      newItem({ id: 'x', campaignId: 'k1', holder: { kind: 'character', id: 'h1' }, fields, libraryRef: null, gear, madeFor: [wings], now: 1 }).madeFor;
    expect([made(plate().gear), made(shield().gear), made(null)]).toEqual([[wings], [], []]);
  });

  it('writes the keys on body armour and drops them when it becomes a shield or no armour', () => {
    const armour = plate();
    const marked = applyItemChange(armour, { field: 'madeFor', value: [wings] }, [armour], 2);
    expect(marked.ok && marked.put[0]?.madeFor).toEqual([wings]);
    const onShield = applyItemChange(shield(), { field: 'madeFor', value: [wings] }, [], 2);
    expect(onShield.ok && onShield.put[0]?.madeFor).toEqual([]);
    const held = { ...armour, madeFor: [wings] };
    const reshaped = (gear: Item['gear']) => {
      const result = applyItemChange(held, { field: 'gear', value: gear }, [held], 2);
      return result.ok ? result.put[0]?.madeFor : null;
    };
    expect([reshaped(armour.gear), reshaped(shield().gear), reshaped(null)]).toEqual([[wings], [], []]);
  });

  it('keeps the keys on both parts of a split stack', () => {
    const stack = { ...plate(), quantity: 2, madeFor: [wings] };
    const split = splitStack(stack, 1, 'n', 2);
    expect(split.ok && [split.kept.madeFor, split.part.madeFor]).toEqual([[wings], [wings]]);
    expect(split.ok && split.part.madeFor).not.toBe(stack.madeFor);
  });

  it('upgrades an item stored before it could be made for a state, and one from before gear', () => {
    const { madeFor, ...old } = plain('rope');
    expect(madeFor).toEqual([]);
    expect(lacksMadeFor(old)).toBe(true);
    expect(upgradeItemV3(old)).toEqual(plain('rope'));
    expect(lacksMadeFor(plain('rope'))).toBe(false);
    const { equipped, gear, chargesUsed, usesKept, madeFor: none, ...beforeGear } = plain('rope');
    expect([equipped, gear, chargesUsed, usesKept, none]).toEqual([false, null, 0, {}, []]);
    expect(upgradeItemV2(beforeGear)).toEqual(plain('rope'));
  });
});
