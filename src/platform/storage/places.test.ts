import { afterEach, describe, expect, it, vi } from 'vitest';
import { noCoins } from '@/domain/coins';
import type { Holder, Item, ItemFields } from '@/domain/inventory';
import { createCampaign } from './campaigns';
import { archiveCharacter, updateCharacter } from './characters';
import { db } from './db';
import { createItem } from './items';
import { createNote } from './notes';
import {
  createPlace,
  deletePlace,
  moveCoins,
  renamePlace,
  setPlaceCoins,
  watchCampaignPlaces,
  watchPlace,
  watchPlaces,
} from './places';
import { createCharacter, readOnce, validName } from './testHelpers';

afterEach(async () => {
  vi.useRealTimers();
  await db.delete({ disableAutoOpen: false });
});

async function add(holder: Holder, name: string, patch: Partial<ItemFields> = {}): Promise<Item> {
  const result = await createItem(holder, {
    name: validName(name),
    quantity: 1,
    weightHundredths: 0,
    value: { amount: 0, coin: 'gp' },
    notes: '',
    needsAttunement: false,
    isContainer: false,
    contentsWeightless: false,
    ...patch,
  });
  if (!result.ok) {
    throw new Error(`Could not create ${name}`);
  }
  return result.item;
}

async function setUp() {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(1_000);
  const campaign = await createCampaign(validName('Campaign'));
  const inn = await createPlace(campaign.id, validName('Inn'));
  return { campaign, inn };
}

describe('createPlace', () => {
  it('stores a place without coins', async () => {
    const { campaign, inn } = await setUp();

    expect(inn).toEqual({
      id: inn.id,
      campaignId: campaign.id,
      name: 'Inn',
      coins: noCoins(),
      createdAt: 1_000,
      updatedAt: 1_000,
    });
    expect(await db.places.get(inn.id)).toEqual(inn);
  });

  it('rejects a campaign that does not exist', async () => {
    await expect(createPlace('missing', validName('Inn'))).rejects.toThrow('Campaign missing does not exist.');
  });
});

describe('renamePlace and setPlaceCoins', () => {
  it('write the change and the updated time', async () => {
    const { inn } = await setUp();
    vi.setSystemTime(5_000);
    await renamePlace(inn.id, validName('The Yawning Portal'));
    vi.setSystemTime(6_000);
    await setPlaceCoins(inn.id, 'gp', 25);

    expect(await db.places.get(inn.id)).toEqual({
      ...inn,
      name: 'The Yawning Portal',
      coins: { ...noCoins(), gp: 25 },
      updatedAt: 6_000,
    });
  });

  it('refuse coins over the limit and an unknown id', async () => {
    const { inn } = await setUp();

    await expect(setPlaceCoins(inn.id, 'cp', 1_000_000)).rejects.toThrow('Invalid place.');
    await expect(renamePlace('missing', validName('Inn'))).rejects.toThrow('Place missing does not exist.');
  });
});

describe('deletePlace', () => {
  it('deletes its items, containers and contents, and notes about the place and those items', async () => {
    const { campaign, inn } = await setUp();
    const hero = await createCharacter(campaign.id, validName('Veylan'));
    const ship = await createPlace(campaign.id, validName('Ship'));
    const chest = await add({ kind: 'place', id: inn.id }, 'Chest', { isContainer: true });
    const cup = await add({ kind: 'container', id: chest.id }, 'Cup');
    await add({ kind: 'place', id: inn.id }, 'Barrel');
    const carried = await add({ kind: 'character', id: hero.id }, 'Rope');
    const anchor = await add({ kind: 'place', id: ship.id }, 'Anchor');
    await createNote(campaign.id, { kind: 'place', id: inn.id }, '', 'Cheap rooms');
    await createNote(campaign.id, { kind: 'item', id: cup.id }, '', 'Silver');
    const kept = [
      await createNote(campaign.id, { kind: 'place', id: ship.id }, '', 'Leaky'),
      await createNote(campaign.id, { kind: 'campaign' }, '', 'Plot'),
    ];

    await deletePlace(inn.id);

    expect(await db.places.toArray()).toEqual([ship]);
    expect((await db.items.toArray()).map((item) => item.id).sort()).toEqual([carried.id, anchor.id].sort());
    expect((await db.notes.toArray()).map((note) => note.id).sort()).toEqual(kept.map((note) => note.id).sort());
  });
});

describe('watchPlaces, watchCampaignPlaces and watchPlace', () => {
  it('list the places of a campaign, oldest first', async () => {
    const { campaign, inn } = await setUp();
    vi.setSystemTime(500);
    const older = await createPlace(campaign.id, validName('Older'));
    const other = await createCampaign(validName('Other'));
    await createPlace(other.id, validName('Elsewhere'));

    expect(await readOnce(watchPlaces(campaign.id))).toEqual([older, inn]);
    expect(await readOnce(watchCampaignPlaces(campaign.id))).toEqual({ campaign, places: [older, inn] });
    expect(await readOnce(watchCampaignPlaces('missing'))).toBeUndefined();
  });

  it('give a place with its campaign and what is left there', async () => {
    const { campaign, inn } = await setUp();
    const chest = await add({ kind: 'place', id: inn.id }, 'Chest', { isContainer: true });
    vi.setSystemTime(2_000);
    const cup = await add({ kind: 'container', id: chest.id }, 'Cup');
    const hero = await createCharacter(campaign.id, validName('Veylan'));
    await add({ kind: 'character', id: hero.id }, 'Rope');

    expect(await readOnce(watchPlace(inn.id))).toEqual({ place: inn, campaign, items: [chest, cup] });
    expect(await readOnce(watchPlace('missing'))).toBeUndefined();
  });
});

describe('moveCoins', () => {
  async function withHero() {
    const { campaign, inn } = await setUp();
    const hero = await createCharacter(campaign.id, validName('Veylan'));
    await updateCharacter(hero.id, { field: 'coins', coin: 'gp', value: 50 });
    await setPlaceCoins(inn.id, 'sp', 10);
    vi.setSystemTime(5_000);
    return { campaign, inn, hero };
  }

  it('moves coins from a character to a place and back', async () => {
    const { inn, hero } = await withHero();
    const character = { kind: 'character', id: hero.id } as const;
    const place = { kind: 'place', id: inn.id } as const;

    expect(await moveCoins(character, place, { ...noCoins(), gp: 20 })).toEqual({ ok: true });
    expect((await db.characters.get(hero.id))?.coins).toEqual({ ...noCoins(), gp: 30 });
    expect(await db.places.get(inn.id)).toMatchObject({ coins: { ...noCoins(), gp: 20, sp: 10 }, updatedAt: 5_000 });

    expect(await moveCoins(place, character, { ...noCoins(), sp: 10, gp: 5 })).toEqual({ ok: true });
    expect(await db.characters.get(hero.id)).toMatchObject({ coins: { ...noCoins(), gp: 35, sp: 10 }, updatedAt: 5_000 });
    expect((await db.places.get(inn.id))?.coins).toEqual({ ...noCoins(), gp: 15 });
  });

  it('refuses more than there is or more than fits and writes nothing', async () => {
    const { inn, hero } = await withHero();
    const character = { kind: 'character', id: hero.id } as const;
    const place = { kind: 'place', id: inn.id } as const;
    await setPlaceCoins(inn.id, 'gp', 999_999);

    expect(await moveCoins(character, place, { ...noCoins(), gp: 51 })).toEqual({ ok: false, reason: 'notEnough' });
    expect(await moveCoins(character, place, { ...noCoins(), gp: 1 })).toEqual({ ok: false, reason: 'tooMany' });
    expect((await db.characters.get(hero.id))?.coins.gp).toBe(50);
    expect((await db.places.get(inn.id))?.coins.gp).toBe(999_999);
  });

  it('refuses an archived character on either side and writes nothing', async () => {
    const { inn, hero } = await withHero();
    const character = { kind: 'character', id: hero.id } as const;
    const place = { kind: 'place', id: inn.id } as const;
    await archiveCharacter(hero.id);
    const [heroBefore, innBefore] = [await db.characters.get(hero.id), await db.places.get(inn.id)];

    expect(await moveCoins(character, place, { ...noCoins(), gp: 20 })).toEqual({ ok: false, reason: 'archived' });
    expect(await moveCoins(place, character, { ...noCoins(), sp: 5 })).toEqual({ ok: false, reason: 'archived' });
    expect(await db.characters.get(hero.id)).toEqual(heroBefore);
    expect(await db.places.get(inn.id)).toEqual(innBefore);
  });

  it('writes nothing for an amount of no coins', async () => {
    const { inn, hero } = await withHero();
    const [heroBefore, innBefore] = [await db.characters.get(hero.id), await db.places.get(inn.id)];
    vi.setSystemTime(9_000);

    expect(await moveCoins({ kind: 'character', id: hero.id }, { kind: 'place', id: inn.id }, noCoins())).toEqual({
      ok: true,
    });
    expect(await db.characters.get(hero.id)).toEqual(heroBefore);
    expect(await db.places.get(inn.id)).toEqual(innBefore);
  });

  it('throws for the same holder or another campaign', async () => {
    const { inn, hero } = await withHero();
    const other = await createCampaign(validName('Other'));
    const far = await createPlace(other.id, validName('Far'));
    const place = { kind: 'place', id: inn.id } as const;

    await expect(moveCoins(place, place, noCoins())).rejects.toThrow('two different holders');
    await expect(moveCoins({ kind: 'character', id: hero.id }, { kind: 'place', id: far.id }, noCoins())).rejects.toThrow(
      'within one campaign',
    );
  });
});
