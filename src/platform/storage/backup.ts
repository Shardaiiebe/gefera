import type { Backup, BackupData } from '@/domain/backup';
import {
  clearStrayAttunement,
  mergeDrafts,
  mergePacks,
  mergeRecords,
  repairHolders,
  type MergeCounts,
  type MergeResult,
} from '@/domain/backupMerge';
import type { Item } from '@/domain/inventory';
import { db } from './db';
import { putPack, readPackFiles } from './packs';

const tables = () => [
  db.campaigns,
  db.characters,
  db.drafts,
  db.items,
  db.places,
  db.partyMembers,
  db.notes,
  db.allies,
  db.companions,
  db.packs,
  db.packEntries,
  db.homebrewPacks,
  db.homebrewEntries,
];

export function readAllForBackup(): Promise<BackupData> {
  return db.transaction('r', tables(), async () => ({
    campaigns: await db.campaigns.toArray(),
    characters: await db.characters.toArray(),
    drafts: await db.drafts.toArray(),
    items: await db.items.toArray(),
    places: await db.places.toArray(),
    partyMembers: await db.partyMembers.toArray(),
    notes: await db.notes.toArray(),
    allies: await db.allies.toArray(),
    companions: await db.companions.toArray(),
    packs: await readPackFiles(),
    homebrewPacks: await db.homebrewPacks.toArray(),
    homebrew: await db.homebrewEntries.toArray(),
  }));
}

async function mergeItems(incoming: readonly Item[], now: number): Promise<MergeResult<Item>> {
  const device = new Map((await db.items.toArray()).map((item) => [item.id, item]));
  const merged = mergeRecords([...device.values()], incoming);
  const byId = new Map(device);
  const toWrite = new Map<string, Item>();
  for (const item of merged.toWrite) {
    byId.set(item.id, item);
    toWrite.set(item.id, item);
  }
  for (const repaired of repairHolders(byId, device, now)) {
    byId.set(repaired.id, repaired);
    toWrite.set(repaired.id, repaired);
  }
  for (const cleared of clearStrayAttunement(byId, now)) {
    toWrite.set(cleared.id, cleared);
  }
  return { toWrite: [...toWrite.values()], counts: merged.counts };
}

export function importBackup(backup: Backup): Promise<MergeCounts> {
  return db.transaction('rw', tables(), async () => {
    const deviceCharacters = await db.characters.toArray();
    const campaigns = mergeRecords(await db.campaigns.toArray(), backup.campaigns);
    const characters = mergeRecords(deviceCharacters, backup.characters);
    const characterIds = new Set([...deviceCharacters, ...backup.characters].map((character) => character.id));
    const drafts = mergeDrafts(await db.drafts.toArray(), backup.drafts, characterIds);
    const now = Date.now();
    const items = await mergeItems(backup.items, now);
    const places = mergeRecords(await db.places.toArray(), backup.places);
    const partyMembers = mergeRecords(await db.partyMembers.toArray(), backup.partyMembers);
    const notes = mergeRecords(await db.notes.toArray(), backup.notes);
    const allies = mergeRecords(await db.allies.toArray(), backup.allies);
    const companions = mergeRecords(await db.companions.toArray(), backup.companions);
    const packs = mergePacks(await db.packs.toArray(), backup.packs);
    const homebrewPacks = mergeRecords(await db.homebrewPacks.toArray(), backup.homebrewPacks);
    const homebrew = mergeRecords(await db.homebrewEntries.toArray(), backup.homebrew);
    await db.campaigns.bulkPut(campaigns.toWrite);
    await db.characters.bulkPut(characters.toWrite);
    await db.drafts.bulkDelete(drafts.toDelete);
    await db.drafts.bulkPut(drafts.toWrite);
    await db.items.bulkPut(items.toWrite);
    await db.places.bulkPut(places.toWrite);
    await db.partyMembers.bulkPut(partyMembers.toWrite);
    await db.notes.bulkPut(notes.toWrite);
    await db.allies.bulkPut(allies.toWrite);
    await db.companions.bulkPut(companions.toWrite);
    for (const pack of packs.toWrite) {
      await putPack(pack, now);
    }
    await db.homebrewPacks.bulkPut(homebrewPacks.toWrite);
    await db.homebrewEntries.bulkPut(homebrew.toWrite);
    const merges = [
      campaigns,
      characters,
      drafts,
      items,
      places,
      partyMembers,
      notes,
      allies,
      companions,
      packs,
      homebrewPacks,
      homebrew,
    ];
    const counts = merges.map((merge) => merge.counts);
    return {
      added: counts.reduce((sum, count) => sum + count.added, 0),
      updated: counts.reduce((sum, count) => sum + count.updated, 0),
    };
  });
}
