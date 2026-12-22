import type { Character } from '@/domain/character';
import { listCompanions } from '@/platform/storage/companions';
import { loadCharacterItems } from '@/platform/storage/items';
import { loadNotesAbout } from '@/platform/storage/notes';
import { loadCampaignLibrary, type CampaignLibrary } from '@/platform/storage/packs';
import type { LoadedSheet } from './sheetExport';

export interface LoadedSheetWithLibrary extends LoadedSheet {
  library: CampaignLibrary;
}

export async function loadSheet(character: Pick<Character, 'id' | 'campaignId'>): Promise<LoadedSheetWithLibrary> {
  const [library, items, notes, companions] = await Promise.all([
    loadCampaignLibrary(character.campaignId),
    loadCharacterItems(character.id),
    loadNotesAbout(character.campaignId, { kind: 'character', id: character.id }),
    listCompanions(character.id),
  ]);
  return { library, items, notes, companions };
}
