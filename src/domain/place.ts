import { noCoins, type Coins } from './coins';
import type { Name } from './name';

export interface Place {
  id: string;
  campaignId: string;
  name: string;
  coins: Coins;
  createdAt: number;
  updatedAt: number;
}

export function newPlace({
  id,
  campaignId,
  name,
  now,
}: {
  id: string;
  campaignId: string;
  name: Name;
  now: number;
}): Place {
  return { id, campaignId, name, coins: noCoins(), createdAt: now, updatedAt: now };
}
