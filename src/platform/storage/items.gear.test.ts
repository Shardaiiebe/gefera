import { afterEach, describe, expect, it, vi } from 'vitest';
import { newCampaign } from '@/domain/campaign';
import { newCharacter, type Character } from '@/domain/character';
import type { Item, ItemFields } from '@/domain/inventory';
import { libraryOf } from '@/domain/library';
import { entryIdPrefix, libraryEntriesOf, type LibraryEntry } from '@/domain/pack';
import { playStateOf } from '@/domain/play';
import { materialize } from '@/rules/materialize';
import { spendResource } from '@/rules/resources';
import { TEST_FEATS_RULE_ID, TEST_PACK_ID, testItem, testLibrary, testName, testRulesPack, veylan } from '@/rules/testLibrary';
import { updateCharacter } from './characters';
import { db } from './db';
import { attuneItem, deleteItem, equipItem, moveItem, undoItemSwitch, updateItemFields } from './items';
import { createPlace } from './places';

const library = testLibrary();

afterEach(async () => {
  vi.useRealTimers();
  await db.delete({ disableAutoOpen: false });
});

async function setUp(...slugs: string[]) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(5_000);
  await db.campaigns.add(newCampaign({ id: 'k1', name: testName('Campaign'), now: 1, installedPackIds: [] }));
  const character = materialize(veylan(), library, []);
  await db.characters.add(character);
  const items = slugs.map((slug) => testItem(library, slug, character.id));
  await db.items.bulkAdd(items);
  return { character, items };
}

async function stored(id: string) {
  const character = await db.characters.get(id);
  if (character === undefined) {
    throw new Error(`No character ${id}.`);
  }
  return character;
}

async function spend(characterId: string, resourceId: string, amount: number) {
  const spent = spendResource(await stored(characterId), resourceId, amount);
  if (!spent.ok) {
    throw new Error(`Cannot spend ${String(amount)} of ${resourceId}.`);
  }
  await updateCharacter(characterId, { field: 'play', value: playStateOf(spent.character) }, library);
}

function fieldsOf(item: Item): ItemFields {
  const { quantity, weightHundredths, value, notes, needsAttunement, isContainer, contentsWeightless } = item;
  return { name: testName(item.name), quantity, weightHundredths, value, notes, needsAttunement, isContainer, contentsWeightless };
}

describe('item writes on an automated character', () => {
  // 10 + Dexterity without armour or a shield; leather 11 + Dexterity; a shield adds 2 (SRD 5.1 Armor table).
  it('re-derives the armour class as armour and a shield go on and come off', async () => {
    const { character, items } = await setUp('leather-armor', 'shield');
    const [leather, shield] = items;
    if (leather === undefined || shield === undefined) {
      throw new Error('Two items.');
    }
    expect(character.armorClass).toBe(13);

    expect(await equipItem(leather.id, true, library)).toEqual({ ok: true });
    expect((await stored(character.id)).armorClass).toBe(14);
    await equipItem(shield.id, true, library);
    expect(await stored(character.id)).toMatchObject({ armorClass: 16, updatedAt: 5_000 });
    await equipItem(shield.id, false, library);
    await equipItem(leather.id, false, library);
    expect((await stored(character.id)).armorClass).toBe(13);
  });

  it('keeps spent charges on the item while it is not equipped and brings them back on equip', async () => {
    const { character, items } = await setUp('wand-of-sparks');
    const [wand] = items;
    if (wand === undefined) {
      throw new Error('One item.');
    }
    await equipItem(wand.id, true, library);
    const equipped = await stored(character.id);
    const spent = spendResource(equipped, `item:${wand.id}`, 3);
    if (!spent.ok) {
      throw new Error('The wand has charges.');
    }
    await updateCharacter(character.id, { field: 'play', value: playStateOf(spent.character) }, library);

    await equipItem(wand.id, false, library);
    expect(await db.items.get(wand.id)).toMatchObject({ equipped: false, chargesUsed: 3 });
    expect((await stored(character.id)).resources.some((resource) => resource.id === `item:${wand.id}`)).toBe(false);

    await equipItem(wand.id, true, library);
    expect((await stored(character.id)).resources.find((resource) => resource.id === `item:${wand.id}`)).toMatchObject({ max: 7, used: 3 });
  });

  it('keeps spent charges on an item unequipped without the library when a later character write drops them', async () => {
    const { character, items } = await setUp('wand-of-sparks');
    const [wand] = items;
    if (wand === undefined) {
      throw new Error('One item.');
    }
    await equipItem(wand.id, true, library);
    await spend(character.id, `item:${wand.id}`, 3);

    await equipItem(wand.id, false);
    expect(await db.items.get(wand.id)).toMatchObject({ equipped: false, chargesUsed: 0 });
    await updateCharacter(character.id, { field: 'play', value: playStateOf(await stored(character.id)) }, library);
    expect(await db.items.get(wand.id)).toMatchObject({ chargesUsed: 3 });
    expect((await stored(character.id)).resources.some((resource) => resource.id === `item:${wand.id}`)).toBe(false);

    await equipItem(wand.id, true, library);
    expect((await stored(character.id)).resources.find((resource) => resource.id === `item:${wand.id}`)).toMatchObject({ used: 3 });
  });

  it('keeps the uses of an item resource that is not charges and seeds them again on equip', async () => {
    const { character, items } = await setUp('blinking-cloak');
    const [cloak] = items;
    if (cloak === undefined) {
      throw new Error('One item.');
    }
    const blink = `item:${cloak.id}#daily`;
    await equipItem(cloak.id, true, library);
    await spend(character.id, blink, 1);

    await equipItem(cloak.id, false, library);
    expect(await db.items.get(cloak.id)).toMatchObject({ chargesUsed: 0, usesKept: { daily: 1 } });
    expect((await stored(character.id)).resources.some((resource) => resource.id === blink)).toBe(false);

    await equipItem(cloak.id, true, library);
    expect((await stored(character.id)).resources.find((resource) => resource.id === blink)).toMatchObject({ name: 'Blink', max: 2, used: 1 });
  });

  it('splits an equipped stack: the part that stays keeps its resource, the part that leaves starts fresh', async () => {
    const { character, items } = await setUp('wand-of-sparks');
    const [wand] = items;
    if (wand === undefined) {
      throw new Error('One item.');
    }
    await db.items.put({ ...wand, quantity: 2 });
    await equipItem(wand.id, true, library);
    await spend(character.id, `item:${wand.id}`, 3);
    const inn = await createPlace('k1', testName('The Inn'));

    await moveItem(wand.id, { kind: 'place', id: inn.id }, 1, library);

    expect(await db.items.get(wand.id)).toMatchObject({ quantity: 1, equipped: true, chargesUsed: 0 });
    expect((await stored(character.id)).resources.find((resource) => resource.id === `item:${wand.id}`)).toMatchObject({ used: 3 });
    const [part] = await db.items.where('[holder.kind+holder.id]').equals(['place', inn.id]).toArray();
    expect(part).toMatchObject({ quantity: 1, equipped: false, chargesUsed: 0, usesKept: {} });
  });

  it('splits an unequipped stack: its kept uses stay with the part that stays, the part that leaves starts fresh', async () => {
    const { items } = await setUp('blinking-cloak');
    const [cloak] = items;
    if (cloak === undefined) {
      throw new Error('One item.');
    }
    await db.items.put({ ...cloak, quantity: 2, chargesUsed: 2, usesKept: { daily: 1 } });
    const inn = await createPlace('k1', testName('The Inn'));

    await moveItem(cloak.id, { kind: 'place', id: inn.id }, 1, library);

    expect(await db.items.get(cloak.id)).toMatchObject({ quantity: 1, chargesUsed: 2, usesKept: { daily: 1 } });
    const [part] = await db.items.where('[holder.kind+holder.id]').equals(['place', inn.id]).toArray();
    expect(part).toMatchObject({ quantity: 1, chargesUsed: 0, usesKept: {} });
  });

  it('re-derives after moving, deleting or unattuning an equipped item, and after changing its gear', async () => {
    const { character, items } = await setUp('leather-armor', 'shield', 'ring-of-protection', 'rapier');
    const [leather, shield, ring, rapier] = items;
    if (leather === undefined || shield === undefined || ring === undefined || rapier === undefined) {
      throw new Error('Four items.');
    }
    for (const item of items) {
      await equipItem(item.id, true, library);
    }
    await attuneItem(ring.id, true, library);
    expect((await stored(character.id)).armorClass).toBe(17);

    await attuneItem(ring.id, false, library);
    expect((await stored(character.id)).armorClass).toBe(16);
    await deleteItem(shield.id, library);
    expect((await stored(character.id)).armorClass).toBe(14);
    const inn = await createPlace('k1', testName('The Inn'));
    await moveItem(leather.id, { kind: 'place', id: inn.id }, 1, library);
    expect(await db.items.get(leather.id)).toMatchObject({ equipped: false });
    expect((await stored(character.id)).armorClass).toBe(13);

    const plate = { weapon: null, armor: { category: 'heavy' as const, base: 18, dexBonus: false, maxDex: null, strength: null, stealthDisadvantage: true, bonus: 0 } };
    await updateItemFields(rapier.id, fieldsOf(rapier), plate, [], library);
    expect((await stored(character.id)).armorClass).toBe(18);
    await updateItemFields(rapier.id, fieldsOf(rapier), null, [], library);
    expect(await db.items.get(rapier.id)).toMatchObject({ gear: null, equipped: false });
    expect((await stored(character.id)).armorClass).toBe(13);
  });

  it('fills the gear of an item picked before items had gear when it is equipped', async () => {
    const { items } = await setUp('rapier');
    const [rapier] = items;
    if (rapier === undefined) {
      throw new Error('One item.');
    }
    await db.items.put({ ...rapier, gear: null });

    expect(await equipItem(rapier.id, true)).toEqual({ ok: false, reason: 'notEquippable' });
    expect(await equipItem(rapier.id, true, library)).toEqual({ ok: true });
    expect(await db.items.get(rapier.id)).toMatchObject({ equipped: true, gear: rapier.gear });
  });

  it('stores only the flag on a manual character', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(5_000);
    await db.campaigns.add(newCampaign({ id: 'k1', name: testName('Campaign'), now: 1, installedPackIds: [] }));
    const manual = newCharacter({ id: 'manual', campaignId: 'k1', name: testName('Hesk'), now: 1 });
    await db.characters.add(manual);
    const leather = testItem(library, 'leather-armor', manual.id);
    await db.items.add(leather);

    await equipItem(leather.id, true, library);

    expect(await db.items.get(leather.id)).toMatchObject({ equipped: true });
    expect(await stored(manual.id)).toEqual(manual);
  });
});

describe('undoItemSwitch', () => {
  // A cleric state that holds only in light or no armour and without a shield.
  const songId = `${entryIdPrefix(TEST_PACK_ID, 'feature')}song`;
  const songEntry: LibraryEntry = {
    id: songId,
    packId: TEST_PACK_ID,
    type: 'feature',
    entry: {
      id: songId,
      name: 'Song',
      edition: '2014',
      source: { book: 'Test Book', page: null },
      facts: [],
      text: [],
      rule: null,
      effects: [{ kind: 'state', id: 'song', name: 'Song', when: 'lightOrNoArmorNoShield' }],
      owner: { type: 'class', slug: 'cleric' },
      level: 1,
      parent: null,
      requires: null,
    },
  };
  const songLibrary = libraryOf([...libraryEntriesOf(testRulesPack()), songEntry], [TEST_FEATS_RULE_ID]);
  const song = `${songId}#song`;

  async function setUpWith(items: Item[], play: Partial<Character>) {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(5_000);
    await db.campaigns.add(newCampaign({ id: 'k1', name: testName('Campaign'), now: 1, installedPackIds: [] }));
    const character = materialize({ ...veylan(), ...play }, songLibrary, items);
    await db.characters.add(character);
    await db.items.bulkAdd(items);
    return character;
  }

  it('takes the shield back off and brings back the state it ended, in one save', async () => {
    const shield = testItem(songLibrary, 'shield', 'veylan');
    const character = await setUpWith([testItem(songLibrary, 'leather-armor', 'veylan', true), shield], { states: [song] });
    expect(character.states).toEqual([song]);

    await equipItem(shield.id, true, songLibrary);
    expect(await stored(character.id)).toMatchObject({ states: [], armorClass: character.armorClass + 2 });

    await undoItemSwitch(character.id, { itemId: shield.id, flag: 'equipped', value: false }, playStateOf(character), [], songLibrary);
    expect(await db.items.get(shield.id)).toMatchObject({ equipped: false });
    expect(await stored(character.id)).toEqual({ ...character, updatedAt: 5_000 });
  });

  it('equips an item again after Unequip, and attunes it again after Unattune', async () => {
    const ring = testItem(songLibrary, 'ring-of-protection', 'veylan', true, { attuned: true });
    const character = await setUpWith([ring], {});

    await attuneItem(ring.id, false, songLibrary);
    expect((await stored(character.id)).armorClass).toBe(character.armorClass - 1);
    await undoItemSwitch(character.id, { itemId: ring.id, flag: 'attuned', value: true }, playStateOf(character), [], songLibrary);
    expect(await db.items.get(ring.id)).toMatchObject({ attuned: true, equipped: true });
    expect((await stored(character.id)).armorClass).toBe(character.armorClass);

    await equipItem(ring.id, false, songLibrary);
    await undoItemSwitch(character.id, { itemId: ring.id, flag: 'equipped', value: true }, playStateOf(character), [], songLibrary);
    expect(await db.items.get(ring.id)).toMatchObject({ attuned: true, equipped: true });
    expect((await stored(character.id)).armorClass).toBe(character.armorClass);
  });
});

describe('armour made for a state', () => {
  it('writes the states body armour is made for, and drops them when it becomes a shield', async () => {
    const { items } = await setUp('plate');
    const [plate] = items;
    if (plate === undefined) {
      throw new Error('One item.');
    }
    const wings = 'srd-5.1:feature:dragon-wings#wings';

    expect(await updateItemFields(plate.id, fieldsOf(plate), plate.gear, [wings], library)).toEqual({ ok: true });
    expect(await db.items.get(plate.id)).toMatchObject({ madeFor: [wings], updatedAt: 5_000 });
    const shield = { weapon: null, armor: { category: 'shield' as const, base: 2, dexBonus: false, maxDex: 0, strength: null, stealthDisadvantage: false, bonus: 0 } };
    await updateItemFields(plate.id, fieldsOf(plate), shield, [wings], library);
    expect(await db.items.get(plate.id)).toMatchObject({ gear: shield, madeFor: [] });
  });
});
