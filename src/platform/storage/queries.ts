import { Dexie, type Table } from 'dexie';

export function ofCampaign<T extends { campaignId: string; createdAt: number }>(
  table: Table<T, string>,
  campaignId: string,
) {
  return table
    .where('[campaignId+createdAt]')
    .between([campaignId, Dexie.minKey], [campaignId, Dexie.maxKey], true, true);
}

export function ofCharacter<T extends { characterId: string; createdAt: number }>(
  table: Table<T, string>,
  characterId: string,
) {
  return table
    .where('[characterId+createdAt]')
    .between([characterId, Dexie.minKey], [characterId, Dexie.maxKey], true, true);
}
