import { libraryOf } from '@/domain/library';
import type { LiveValue } from '@/hooks/liveValueState';
import { useLoaded } from '@/hooks/useLoaded';
import { coreProblem, rulesOnIn, shownInCampaign } from '@/library/libraryView';
import { loadCampaignLibrary } from '@/platform/storage/packs';
import type { Rules } from './draftBuild';

type LoadedRules = Rules & { coreFailure: { error: unknown } | null };

async function loadRules(campaignId: string): Promise<LoadedRules> {
  const loaded = await loadCampaignLibrary(campaignId);
  const entries = shownInCampaign(loaded.entries, loaded.campaign);
  return { entries, library: libraryOf(entries, rulesOnIn(loaded.campaign)), coreFailure: loaded.coreFailure };
}

// The campaign's library, loaded once when the guide opens.
export function useDraftRules(campaignId: string): LiveValue<LoadedRules> {
  return useLoaded(campaignId, () => loadRules(campaignId), coreProblem);
}
