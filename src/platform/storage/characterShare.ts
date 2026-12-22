import { isStorableCharacter, isStorableItem, isStorableNote } from '@/domain/backup';
import type { Campaign } from '@/domain/campaign';
import type { Character } from '@/domain/character';
import type { CharacterFile } from '@/domain/characterFile';
import { planImport, type ImportDevice, type ImportPlan, type ImportRecords, type ImportRefusal } from '@/domain/characterImport';
import { packsUsedBy, type ShareSource } from '@/domain/characterShare';
import { isStorableCompanion } from '@/domain/companion';
import { newId } from '@/domain/id';
import { newestFirst } from '@/domain/note';
import { isHomebrewPackId, isReservedPackId, libraryEntriesOf, packHeaderOf } from '@/domain/pack';
import { isStorableHomebrewEntry, isStorableHomebrewPack } from '@/domain/packSchema';
import { db } from './db';
import { itemsHeldBy } from './items';
import { loadCorePacks } from './packs';
import { ofCampaign, ofCharacter } from './queries';

export interface CharacterForShare extends ShareSource {
  campaign: Campaign;
  coreFailure: { error: unknown } | null;
}

// Items left at a place stay behind; notes come along when they are about the character or an item it holds, and every
// companion comes along, dismissed ones included. Homebrew comes from the campaign's packs and from the off packs the
// character's references point into.
export async function readCharacterForShare(id: string): Promise<CharacterForShare> {
  const core = await loadCorePacks();
  const tables = [db.characters, db.campaigns, db.items, db.notes, db.companions, db.packs, db.packEntries, db.homebrewPacks, db.homebrewEntries];
  const stored = await db.transaction('r', tables, async () => {
    const character = await db.characters.get(id);
    const campaign = character === undefined ? undefined : await db.campaigns.get(character.campaignId);
    if (character === undefined || campaign === undefined) {
      throw new Error(`Character ${id} or its campaign does not exist.`);
    }
    const items = await itemsHeldBy({ kind: 'character', id });
    const subjects = [['character', id], ...items.map((item) => ['item', item.id])];
    const notes = await db.notes.where('[about.kind+about.id]').anyOf(subjects).toArray();
    const companions = await ofCharacter(db.companions, id).toArray();
    const packIds = campaign.packIds;
    const homebrewPackIds = [...new Set([...packIds, ...packsUsedBy({ character, items, companions, sheet: null, library: null })])].filter(isHomebrewPackId);
    return {
      character,
      campaign,
      items,
      notes: notes.filter((note) => note.campaignId === campaign.id).sort(newestFirst),
      companions,
      installed: await db.packs.toArray(),
      packEntries: await db.packEntries.where('packId').anyOf(packIds.filter((packId) => !isReservedPackId(packId))).toArray(),
      homebrewPacks: await db.homebrewPacks.toArray(),
      homebrew: await db.homebrewEntries.where('packId').anyOf(homebrewPackIds).toArray(),
    };
  });
  const { installed, packEntries, ...rest } = stored;
  return {
    ...rest,
    entries: [...core.packs.flatMap(libraryEntriesOf), ...packEntries],
    packs: [...core.packs.map(packHeaderOf), ...installed],
    coreFailure: core.coreFailure,
  };
}

async function readImportDevice(campaignId: string): Promise<ImportDevice> {
  const campaign = await db.campaigns.get(campaignId);
  if (campaign === undefined) {
    throw new Error(`Campaign ${campaignId} does not exist.`);
  }
  return {
    campaign,
    characterNames: (await ofCampaign(db.characters, campaignId).toArray()).map((character) => character.name),
    installedPacks: await db.packs.toArray(),
    homebrewPacks: await db.homebrewPacks.toArray(),
    homebrewEntryIds: new Set(await db.homebrewEntries.toCollection().primaryKeys()),
  };
}

const deviceTables = () => [db.campaigns, db.characters, db.packs, db.homebrewPacks, db.homebrewEntries];

export function planCharacterImport(file: CharacterFile, campaignId: string): Promise<ImportPlan> {
  return db.transaction('r', deviceTables(), async () => planImport(file, await readImportDevice(campaignId), newId, Date.now()));
}

export type CharacterImportResult = { ok: true; character: Character } | { ok: false; reason: ImportRefusal };

function isStorable({ character, items, notes, companions, homebrewPacks, homebrew }: ImportRecords): boolean {
  return (
    isStorableCharacter(character) &&
    items.every(isStorableItem) &&
    notes.every(isStorableNote) &&
    companions.every(isStorableCompanion) &&
    homebrewPacks.every(isStorableHomebrewPack) &&
    homebrew.every(isStorableHomebrewEntry)
  );
}

// Only adds: a record that is already here makes the whole import fail rather than change it.
export function importCharacter(file: CharacterFile, campaignId: string): Promise<CharacterImportResult> {
  const tables = [...deviceTables(), db.items, db.notes, db.companions];
  return db.transaction('rw', tables, async (): Promise<CharacterImportResult> => {
    const plan = planImport(file, await readImportDevice(campaignId), newId, Date.now());
    if (!plan.ok) {
      return { ok: false, reason: plan.reason };
    }
    const { records } = plan;
    if (!isStorable(records)) {
      throw new Error('The character file holds a record that cannot be stored.');
    }
    await db.characters.add(records.character);
    await db.items.bulkAdd(records.items);
    await db.notes.bulkAdd(records.notes);
    await db.companions.bulkAdd(records.companions);
    await db.homebrewPacks.bulkAdd(records.homebrewPacks);
    await db.homebrewEntries.bulkAdd(records.homebrew);
    return { ok: true, character: records.character };
  });
}
