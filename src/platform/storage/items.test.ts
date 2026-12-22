import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Character } from '@/domain/character';
import type { Holder, Item, ItemFields } from '@/domain/inventory';
import { createCampaign } from './campaigns';
import { archiveCharacter, updateCharacter } from './characters';
import { db } from './db';
import {
  attuneItem,
  createItem,
  deleteItem,
  moveItem,
  updateItemFields,
  watchGear,
  watchMoveTargets,
} from './items';
import { createNote } from './notes';
import { createPlace } from './places';
import { createCharacter, readOnce, validName } from './testHelpers';

afterEach(async () => {
  vi.useRealTimers();
  await db.delete({ disableAutoOpen: false });
});

function fields(name: string, patch: Partial<ItemFields> = {}): ItemFields {
  return {
    name: validName(name),
    quantity: 1,
    weightHundredths: 100,
    value: { amount: 0, coin: 'gp' },
    notes: '',
    needsAttunement: false,
    isContainer: false,
    contentsWeightless: false,
    ...patch,
  };
}

function fieldsOf(item: Item, patch: Partial<ItemFields> = {}): ItemFields {
  return fields(item.name, {
    quantity: item.quantity,
    weightHundredths: item.weightHundredths,
    value: { ...item.value },
    notes: item.notes,
    needsAttunement: item.needsAttunement,
    isContainer: item.isContainer,
    contentsWeightless: item.contentsWeightless,
    ...patch,
  });
}

async function add(holder: Holder, name: string, patch: Partial<ItemFields> = {}): Promise<Item> {
  const result = await createItem(holder, fields(name, patch));
  if (!result.ok) {
    throw new Error(`Could not create ${name}: ${result.reason}`);
  }
  return result.item;
}

const on = (character: Character): Holder => ({ kind: 'character', id: character.id });
const inside = (container: Item): Holder => ({ kind: 'container', id: container.id });

async function setUp() {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(1_000);
  const campaign = await createCampaign(validName('Campaign'));
  const hero = await createCharacter(campaign.id, validName('Veylan'));
  const friend = await createCharacter(campaign.id, validName('Brom'));
  const inn = await createPlace(campaign.id, validName('Inn'));
  return { campaign, hero, friend, inn };
}

describe('createItem', () => {
  it('stores an item with the campaign of its holder', async () => {
    const { campaign, hero } = await setUp();

    const result = await createItem(on(hero), fields('Rope', { weightHundredths: 1_000, notes: '50 feet' }));

    expect(result).toEqual({
      ok: true,
      item: {
        id: expect.any(String) as string,
        campaignId: campaign.id,
        holder: on(hero),
        name: 'Rope',
        quantity: 1,
        weightHundredths: 1_000,
        value: { amount: 0, coin: 'gp' },
        notes: '50 feet',
        needsAttunement: false,
        attuned: false,
        equipped: false,
        gear: null,
        chargesUsed: 0,
        usesKept: {},
        madeFor: [],
        isContainer: false,
        contentsWeightless: false,
        libraryRef: null,
        createdAt: 1_000,
        updatedAt: 1_000,
      },
    });
    expect(await db.items.toArray()).toEqual([result.ok ? result.item : undefined]);
  });

  it('keeps the link to the library entry it was copied from', async () => {
    const { hero } = await setUp();
    const libraryRef = { packId: 'srd-5.1', entryId: 'srd-5.1:item:rope' };

    const result = await createItem(on(hero), fields('Rope'), libraryRef);

    expect(result.ok && result.item.libraryRef).toEqual(libraryRef);
    expect((await db.items.toArray())[0]?.libraryRef).toEqual(libraryRef);
  });

  it('refuses a missing holder, a container in a container and an archived character', async () => {
    const { hero, friend } = await setUp();
    const bag = await add(on(hero), 'Bag', { isContainer: true });
    const sack = await add(on(friend), 'Sack', { isContainer: true });
    await archiveCharacter(friend.id);

    expect(await createItem({ kind: 'place', id: 'nowhere' }, fields('Rope'))).toEqual({ ok: false, reason: 'missing' });
    expect(await createItem(inside(bag), fields('Pouch', { isContainer: true }))).toEqual({
      ok: false,
      reason: 'containerIntoContainer',
    });
    expect(await createItem(on(friend), fields('Rope'))).toEqual({ ok: false, reason: 'archived' });
    expect(await createItem(inside(sack), fields('Rope'))).toEqual({ ok: false, reason: 'archived' });
    expect(await db.items.count()).toBe(2);
  });

  it('throws on an item the backup would not accept', async () => {
    const { hero } = await setUp();

    await expect(createItem(on(hero), fields('Rope', { contentsWeightless: true }))).rejects.toThrow('Invalid item.');
    await expect(createItem(on(hero), fields('Rope', { notes: 'untrimmed ' }))).rejects.toThrow('Invalid item.');
    expect(await db.items.count()).toBe(0);
  });
});

describe('updateItemFields', () => {
  const cases: [string, Partial<ItemFields>, Partial<Item>][] = [
    ['the name', { name: validName('Lantern') }, { name: 'Lantern' }],
    ['the quantity', { quantity: 3 }, { quantity: 3 }],
    ['the weight', { weightHundredths: 5 }, { weightHundredths: 5 }],
    ['the value', { value: { amount: 5, coin: 'sp' } }, { value: { amount: 5, coin: 'sp' } }],
    ['the notes', { notes: 'Hooded' }, { notes: 'Hooded' }],
    ['needs attunement', { needsAttunement: true }, { needsAttunement: true }],
    ['container', { isContainer: true }, { isContainer: true }],
  ];

  it.each(cases)('writes %s and the updated time', async (_label, patch, written) => {
    const { hero } = await setUp();
    const torch = await add(on(hero), 'Torch');
    vi.setSystemTime(5_000);

    expect(await updateItemFields(torch.id, fieldsOf(torch, patch), null, [])).toEqual({ ok: true });
    expect(await db.items.get(torch.id)).toEqual({ ...torch, ...written, updatedAt: 5_000 });
  });

  it('writes nothing when nothing changed', async () => {
    const { hero } = await setUp();
    const torch = await add(on(hero), 'Torch');
    vi.setSystemTime(5_000);

    expect(await updateItemFields(torch.id, fieldsOf(torch), null, [])).toEqual({ ok: true });
    expect(await db.items.get(torch.id)).toEqual(torch);
  });

  it('turns a stack into one weightless container in one save', async () => {
    const { hero } = await setUp();
    const sack = await add(on(hero), 'Sack', { quantity: 3 });
    vi.setSystemTime(5_000);

    const result = await updateItemFields(
      sack.id,
      fieldsOf(sack, { quantity: 1, isContainer: true, contentsWeightless: true }),
      null,
      [],
    );

    expect(result).toEqual({ ok: true });
    expect(await db.items.get(sack.id)).toEqual({
      ...sack,
      quantity: 1,
      isContainer: true,
      contentsWeightless: true,
      updatedAt: 5_000,
    });
  });

  it('lifts the contents when an item stops being a container', async () => {
    const { inn } = await setUp();
    const chest = await add({ kind: 'place', id: inn.id }, 'Chest', { isContainer: true, contentsWeightless: true });
    const gold = await add(inside(chest), 'Gold cup');
    vi.setSystemTime(5_000);

    const result = await updateItemFields(
      chest.id,
      fieldsOf(chest, { quantity: 2, isContainer: false, contentsWeightless: false }),
      null,
      [],
    );

    expect(result).toEqual({ ok: true });
    expect(await db.items.get(chest.id)).toEqual({
      ...chest,
      quantity: 2,
      isContainer: false,
      contentsWeightless: false,
      updatedAt: 5_000,
    });
    expect(await db.items.get(gold.id)).toEqual({ ...gold, holder: { kind: 'place', id: inn.id }, updatedAt: 5_000 });
  });

  it('returns refusals and writes nothing, also when an earlier change was fine', async () => {
    const { hero } = await setUp();
    const bag = await add(on(hero), 'Bag', { isContainer: true });
    const rope = await add(inside(bag), 'Rope');

    expect(await updateItemFields(bag.id, fieldsOf(bag, { notes: 'Leather', quantity: 2 }), null, [])).toEqual({
      ok: false,
      reason: 'containerQuantity',
    });
    expect(await updateItemFields(rope.id, fieldsOf(rope, { name: validName('Net'), isContainer: true }), null, [])).toEqual({
      ok: false,
      reason: 'cannotBeContainer',
    });
    expect(await updateItemFields(rope.id, fieldsOf(rope, { contentsWeightless: true }), null, [])).toEqual({
      ok: false,
      reason: 'notAContainer',
    });
    expect(await db.items.get(bag.id)).toEqual(bag);
    expect(await db.items.get(rope.id)).toEqual(rope);
  });

  it('rejects an unknown id', async () => {
    await expect(updateItemFields('missing', fields('Rope'), null, [])).rejects.toThrow('Item missing does not exist.');
  });
});

describe('attuneItem', () => {
  it('attunes up to the limit, refuses one more and allows it once the limit is raised', async () => {
    const { hero } = await setUp();
    const bag = await add(on(hero), 'Bag', { isContainer: true });
    const rings = [
      await add(on(hero), 'Ring one', { needsAttunement: true }),
      await add(on(hero), 'Ring two', { needsAttunement: true }),
      await add(inside(bag), 'Ring three', { needsAttunement: true }),
    ];
    const fourth = await add(on(hero), 'Ring four', { needsAttunement: true });
    for (const ring of rings) {
      expect(await attuneItem(ring.id, true)).toEqual({ ok: true });
    }

    expect(await attuneItem(fourth.id, true)).toEqual({ ok: false, reason: 'limit' });
    expect((await db.items.get(fourth.id))?.attuned).toBe(false);

    await updateCharacter(hero.id, { field: 'attunementLimit', value: 4 });
    expect(await attuneItem(fourth.id, true)).toEqual({ ok: true });
    expect(await db.items.where('campaignId').equals(hero.campaignId).filter((item) => item.attuned).count()).toBe(4);
  });

  it('refuses an item that is not carried or not attunable, and ends attunement', async () => {
    const { hero, inn } = await setUp();
    const atInn = await add({ kind: 'place', id: inn.id }, 'Ring', { needsAttunement: true });
    const plain = await add(on(hero), 'Rope');
    const ring = await add(on(hero), 'Amulet', { needsAttunement: true });

    expect(await attuneItem(atInn.id, true)).toEqual({ ok: false, reason: 'notCarried' });
    expect(await attuneItem(plain.id, true)).toEqual({ ok: false, reason: 'notAttunable' });
    await attuneItem(ring.id, true);
    expect(await attuneItem(ring.id, false)).toEqual({ ok: true });
    expect((await db.items.get(ring.id))?.attuned).toBe(false);
  });

  it('writes nothing when the item is already in that state', async () => {
    const { hero } = await setUp();
    const amulet = await add(on(hero), 'Amulet', { needsAttunement: true });
    vi.setSystemTime(5_000);
    expect(await attuneItem(amulet.id, false)).toEqual({ ok: true });
    expect(await db.items.get(amulet.id)).toEqual(amulet);

    await attuneItem(amulet.id, true);
    const attuned = await db.items.get(amulet.id);
    vi.setSystemTime(9_000);
    expect(await attuneItem(amulet.id, true)).toEqual({ ok: true });
    expect(await db.items.get(amulet.id)).toEqual(attuned);
    expect(attuned).toMatchObject({ attuned: true, updatedAt: 5_000 });
  });
});

describe('moveItem', () => {
  it('moves a whole stack', async () => {
    const { hero, inn } = await setUp();
    const arrows = await add(on(hero), 'Arrows', { quantity: 20 });
    vi.setSystemTime(5_000);

    expect(await moveItem(arrows.id, { kind: 'place', id: inn.id }, 20)).toEqual({ ok: true });
    expect(await db.items.toArray()).toEqual([{ ...arrows, holder: { kind: 'place', id: inn.id }, updatedAt: 5_000 }]);
  });

  it('splits part of a stack off to the new holder', async () => {
    const { hero, inn } = await setUp();
    const arrows = await add(on(hero), 'Arrows', { quantity: 20 });
    vi.setSystemTime(5_000);

    expect(await moveItem(arrows.id, { kind: 'place', id: inn.id }, 5)).toEqual({ ok: true });
    const items = await db.items.toArray();
    expect(items).toHaveLength(2);
    expect(items.find((item) => item.id === arrows.id)).toEqual({ ...arrows, quantity: 15, updatedAt: 5_000 });
    expect(items.find((item) => item.id !== arrows.id)).toEqual({
      ...arrows,
      id: expect.any(String) as string,
      holder: { kind: 'place', id: inn.id },
      quantity: 5,
      createdAt: 5_000,
      updatedAt: 5_000,
    });
  });

  it('moves a container with its contents and clears attunement when it leaves the character', async () => {
    const { hero, friend } = await setUp();
    const bag = await add(on(hero), 'Bag', { isContainer: true });
    const ring = await add(inside(bag), 'Ring', { needsAttunement: true });
    const kept = await add(on(hero), 'Amulet', { needsAttunement: true });
    await attuneItem(ring.id, true);
    await attuneItem(kept.id, true);

    expect(await moveItem(bag.id, on(friend), 1)).toEqual({ ok: true });

    expect((await db.items.get(bag.id))?.holder).toEqual(on(friend));
    expect(await db.items.get(ring.id)).toMatchObject({ holder: inside(bag), attuned: false });
    expect((await db.items.get(kept.id))?.attuned).toBe(true);
  });

  it('keeps attunement when an item moves into the character container', async () => {
    const { hero } = await setUp();
    const bag = await add(on(hero), 'Bag', { isContainer: true });
    const ring = await add(on(hero), 'Ring', { needsAttunement: true });
    await attuneItem(ring.id, true);

    expect(await moveItem(ring.id, inside(bag), 1)).toEqual({ ok: true });
    expect(await db.items.get(ring.id)).toMatchObject({ holder: inside(bag), attuned: true });
  });

  it('clears attunement when an item moves to another character', async () => {
    const { hero, friend } = await setUp();
    const ring = await add(on(hero), 'Ring', { needsAttunement: true });
    await attuneItem(ring.id, true);

    expect(await moveItem(ring.id, on(friend), 1)).toEqual({ ok: true });
    expect(await db.items.get(ring.id)).toMatchObject({ holder: on(friend), attuned: false });
  });

  it('returns a refusal and writes nothing', async () => {
    const { hero, friend } = await setUp();
    const bag = await add(on(hero), 'Bag', { isContainer: true });
    const chest = await add(on(friend), 'Chest', { isContainer: true });
    const arrows = await add(on(hero), 'Arrows', { quantity: 20 });
    await archiveCharacter(friend.id);
    const before = await db.items.toArray();

    expect(await moveItem(bag.id, inside(chest), 1)).toEqual({ ok: false, reason: 'containerIntoContainer' });
    expect(await moveItem(arrows.id, on(friend), 20)).toEqual({ ok: false, reason: 'archived' });
    expect(await moveItem(arrows.id, on(hero), 20)).toEqual({ ok: false, reason: 'sameHolder' });
    expect(await moveItem(arrows.id, inside(bag), 21)).toEqual({ ok: false, reason: 'count' });
    expect(await db.items.toArray()).toEqual(before);
  });

  it('refuses a holder in another campaign', async () => {
    const { hero } = await setUp();
    const other = await createCampaign(validName('Other'));
    const stranger = await createCharacter(other.id, validName('Stranger'));
    const rope = await add(on(hero), 'Rope');

    expect(await moveItem(rope.id, on(stranger), 1)).toEqual({ ok: false, reason: 'otherCampaign' });
  });
});

describe('deleteItem', () => {
  it('drops the contents of a container to its holder and deletes notes about it', async () => {
    const { campaign, hero } = await setUp();
    const bag = await add(on(hero), 'Bag', { isContainer: true });
    const rope = await add(inside(bag), 'Rope');
    await createNote(campaign.id, { kind: 'item', id: bag.id }, '', 'Smells of fish');
    const kept = await createNote(campaign.id, { kind: 'item', id: rope.id }, '', 'Frayed');
    vi.setSystemTime(5_000);

    await deleteItem(bag.id);

    expect(await db.items.toArray()).toEqual([{ ...rope, holder: on(hero), updatedAt: 5_000 }]);
    expect(await db.notes.toArray()).toEqual([kept]);
  });

  it('ignores an unknown id', async () => {
    expect(await deleteItem('missing')).toEqual({ ok: true });
  });
});

describe('the gear of an archived character', () => {
  it('refuses every change to items on the character or in its containers and writes nothing', async () => {
    const { campaign, friend, inn } = await setUp();
    const sack = await add(on(friend), 'Sack', { isContainer: true });
    const ring = await add(inside(sack), 'Ring', { needsAttunement: true });
    const amulet = await add(on(friend), 'Amulet', { needsAttunement: true });
    await attuneItem(amulet.id, true);
    await createNote(campaign.id, { kind: 'item', id: sack.id }, '', 'Patched');
    await archiveCharacter(friend.id);
    const items = await db.items.toArray();
    const notes = await db.notes.toArray();
    const refused = { ok: false, reason: 'archived' };

    for (const item of [sack, ring, amulet]) {
      expect(await updateItemFields(item.id, fieldsOf(item, { notes: 'Lost' }), null, [])).toEqual(refused);
      expect(await moveItem(item.id, { kind: 'place', id: inn.id }, 1)).toEqual(refused);
      expect(await deleteItem(item.id)).toEqual(refused);
    }
    expect(await attuneItem(ring.id, true)).toEqual(refused);
    expect(await attuneItem(amulet.id, false)).toEqual(refused);

    expect(await db.items.toArray()).toEqual(items);
    expect(await db.notes.toArray()).toEqual(notes);
  });
});

describe('watchGear', () => {
  it('gives the items on the character and in its containers, oldest first', async () => {
    const { campaign, hero, friend, inn } = await setUp();
    vi.setSystemTime(3_000);
    const bag = await add(on(hero), 'Bag', { isContainer: true });
    vi.setSystemTime(2_000);
    const rope = await add(inside(bag), 'Rope');
    vi.setSystemTime(4_000);
    const torch = await add(on(hero), 'Torch');
    await add(on(friend), 'Shield');
    await add({ kind: 'place', id: inn.id }, 'Barrel');
    const storedHero = await db.characters.get(hero.id);

    expect(await readOnce(watchGear(hero.id))).toEqual({ character: storedHero, campaign, items: [rope, bag, torch] });
  });

  it('gives undefined for an unknown character', async () => {
    expect(await readOnce(watchGear('missing'))).toBeUndefined();
  });

  it('emits again after a move', async () => {
    const { hero, inn } = await setUp();
    const torch = await add(on(hero), 'Torch');
    const values: unknown[] = [];
    const subscription = watchGear(hero.id).subscribe({
      next: (value) => {
        values.push(value);
      },
      error: vi.fn(),
    });

    await vi.waitFor(() => {
      expect(values.at(-1)).toMatchObject({ items: [{ id: torch.id }] });
    });
    await moveItem(torch.id, { kind: 'place', id: inn.id }, 1);
    await vi.waitFor(() => {
      expect(values.at(-1)).toMatchObject({ items: [] });
    });
    subscription.unsubscribe();
  });
});

describe('watchMoveTargets', () => {
  it('gives the characters that are not archived, the places and the containers of the campaign', async () => {
    const { campaign, hero, friend, inn } = await setUp();
    const bag = await add(on(hero), 'Bag', { isContainer: true });
    const chest = await add({ kind: 'place', id: inn.id }, 'Chest', { isContainer: true });
    await add(on(friend), 'Sack', { isContainer: true });
    await add(on(hero), 'Rope');
    await archiveCharacter(friend.id);
    const other = await createCampaign(validName('Other'));
    await createPlace(other.id, validName('Elsewhere'));

    const targets = await readOnce(watchMoveTargets(campaign.id));

    expect(targets.characters.map((character) => character.id)).toEqual([hero.id]);
    expect(targets.places).toEqual([inn]);
    expect(targets.containers.map((item) => item.id).sort()).toEqual([bag.id, chest.id].sort());
  });
});
