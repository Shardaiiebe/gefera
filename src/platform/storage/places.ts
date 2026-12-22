import { isStorablePlace } from '@/domain/backup';
import type { Campaign } from '@/domain/campaign';
import type { Character } from '@/domain/character';
import { totalCoins, transferCoins, type Coin, type Coins } from '@/domain/coins';
import { newId } from '@/domain/id';
import type { Item } from '@/domain/inventory';
import type { Name } from '@/domain/name';
import { newPlace, type Place } from '@/domain/place';
import { db } from './db';
import { deleteItemsHeldBy, itemsHeldBy } from './items';
import { live } from './live';
import { deleteNotesAbout } from './notes';
import { ofCampaign } from './queries';
import type { Subscribable } from './subscribable';

async function getPlace(id: string): Promise<Place> {
  const place = await db.places.get(id);
  if (place === undefined) {
    throw new Error(`Place ${id} does not exist.`);
  }
  return place;
}

async function putPlace(place: Place): Promise<void> {
  if (!isStorablePlace(place)) {
    throw new Error('Invalid place.');
  }
  await db.places.put(place);
}

export function createPlace(campaignId: string, name: Name): Promise<Place> {
  return db.transaction('rw', db.campaigns, db.places, async () => {
    if ((await db.campaigns.get(campaignId)) === undefined) {
      throw new Error(`Campaign ${campaignId} does not exist.`);
    }
    const place = newPlace({ id: newId(), campaignId, name, now: Date.now() });
    await putPlace(place);
    return place;
  });
}

export async function renamePlace(id: string, name: Name): Promise<void> {
  await db.transaction('rw', db.places, async () => {
    await putPlace({ ...(await getPlace(id)), name, updatedAt: Date.now() });
  });
}

export async function setPlaceCoins(id: string, coin: Coin, value: number): Promise<void> {
  await db.transaction('rw', db.places, async () => {
    const place = await getPlace(id);
    await putPlace({ ...place, coins: { ...place.coins, [coin]: value }, updatedAt: Date.now() });
  });
}

export async function deletePlace(id: string): Promise<void> {
  await db.transaction('rw', db.places, db.items, db.notes, async () => {
    await deleteItemsHeldBy({ kind: 'place', id });
    await deleteNotesAbout('place', [id]);
    await db.places.delete(id);
  });
}

export function watchPlaces(campaignId: string): Subscribable<readonly Place[]> {
  return live(() => ofCampaign(db.places, campaignId).toArray());
}

export interface CampaignPlaces {
  campaign: Campaign;
  places: readonly Place[];
}

export function watchCampaignPlaces(campaignId: string): Subscribable<CampaignPlaces | undefined> {
  return live(() =>
    db.transaction('r', db.campaigns, db.places, async () => {
      const campaign = await db.campaigns.get(campaignId);
      return campaign === undefined
        ? undefined
        : { campaign, places: await ofCampaign(db.places, campaignId).toArray() };
    }),
  );
}

export interface PlaceWithItems {
  place: Place;
  campaign: Campaign;
  items: readonly Item[];
}

export function watchPlace(id: string): Subscribable<PlaceWithItems | undefined> {
  return live(() =>
    db.transaction('r', db.campaigns, db.places, db.items, async () => {
      const place = await db.places.get(id);
      const campaign = place === undefined ? undefined : await db.campaigns.get(place.campaignId);
      if (place === undefined || campaign === undefined) {
        return undefined;
      }
      return { place, campaign, items: await itemsHeldBy({ kind: 'place', id }) };
    }),
  );
}

export interface CoinHolder {
  kind: 'character' | 'place';
  id: string;
}

async function getCoinHolder(holder: CoinHolder): Promise<Character | Place> {
  const record = await (holder.kind === 'character' ? db.characters.get(holder.id) : db.places.get(holder.id));
  if (record === undefined) {
    throw new Error(`The ${holder.kind} ${holder.id} does not exist.`);
  }
  return record;
}

function isArchived(record: Character | Place): boolean {
  return 'archived' in record && record.archived;
}

async function writeCoins(holder: CoinHolder, coins: Coins, updatedAt: number): Promise<void> {
  if (holder.kind === 'character') {
    await db.characters.update(holder.id, { coins, updatedAt });
  } else {
    await putPlace({ ...(await getPlace(holder.id)), coins, updatedAt });
  }
}

export function moveCoins(
  from: CoinHolder,
  to: CoinHolder,
  amount: Coins,
): Promise<{ ok: true } | { ok: false; reason: 'notEnough' | 'tooMany' | 'archived' }> {
  return db.transaction('rw', db.characters, db.places, async () => {
    if (from.kind === to.kind && from.id === to.id) {
      throw new Error('Coins must move between two different holders.');
    }
    const [source, destination] = [await getCoinHolder(from), await getCoinHolder(to)];
    if (source.campaignId !== destination.campaignId) {
      throw new Error('Coins can only move within one campaign.');
    }
    if (isArchived(source) || isArchived(destination)) {
      return { ok: false, reason: 'archived' };
    }
    const result = transferCoins(source.coins, destination.coins, amount);
    if (!result.ok) {
      return result;
    }
    if (totalCoins(amount) === 0) {
      return { ok: true };
    }
    const now = Date.now();
    await writeCoins(from, result.from, now);
    await writeCoins(to, result.to, now);
    return { ok: true };
  });
}
