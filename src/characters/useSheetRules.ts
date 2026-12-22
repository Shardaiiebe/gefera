import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ChangeContext } from '@/domain/applyChange';
import type { Campaign } from '@/domain/campaign';
import type { Character } from '@/domain/character';
import type { Item } from '@/domain/inventory';
import { libraryOf, type Library } from '@/domain/library';
import type { LibraryEntry } from '@/domain/pack';
import { useLiveValue } from '@/hooks/useLiveValue';
import { useLoaded } from '@/hooks/useLoaded';
import { coreProblem, rulesOnIn, shownInCampaign } from '@/library/libraryView';
import { watchCharacterItems } from '@/platform/storage/items';
import { loadCampaignLibrary, loadLibrary } from '@/platform/storage/packs';
import type { Subscribable } from '@/platform/storage/subscribable';
import { derive, type Sheet } from '@/rules/derive';
import { missingContentNames, NO_STORED_NAMES, storedNamesKey, storedNamesOf, type StoredNames } from './automationText';

export interface SheetRules {
  library: Library;
  // The campaign's entries the pickers offer.
  entries: readonly LibraryEntry[];
  sheet: Sheet;
  context: ChangeContext;
  missing: string[];
  // The names of the entries the warnings name and the campaign's library lacks.
  storedNames: StoredNames;
}

export interface SheetRulesState {
  rules: SheetRules | null;
  failed: boolean;
  adopt: (context: ChangeContext, entries: readonly LibraryEntry[]) => void;
}

const NO_ENTRIES: readonly LibraryEntry[] = [];
const NO_ITEMS: Subscribable<Item[]> = { subscribe: () => ({ unsubscribe: () => undefined }) };

export function useSheetRules(character: Character, campaign: Campaign): SheetRulesState {
  const { t } = useTranslation();
  const automated = character.build !== null;
  const libraryKey = JSON.stringify([campaign.id, campaign.packIds, campaign.optionalRules]);
  const key = automated ? libraryKey : '';
  const [adopted, setAdopted] = useState<{ key: string; context: ChangeContext; entries: readonly LibraryEntry[] } | null>(null);
  const seed = adopted?.key === key ? adopted : null;
  const itemsSource = useMemo(() => (automated ? watchCharacterItems(character.id) : NO_ITEMS), [automated, character.id]);
  const gear = useLiveValue(itemsSource);
  const loaded = useLoaded(
    key,
    async () => {
      if (!automated) {
        return { library: null, entries: [], coreFailure: null };
      }
      if (seed !== null) {
        return { library: seed.context.library, entries: seed.entries, coreFailure: null };
      }
      const loadedLibrary = await loadCampaignLibrary(campaign.id);
      const entries = shownInCampaign(loadedLibrary.entries, campaign);
      return { library: libraryOf(entries, rulesOnIn(campaign)), entries, coreFailure: loadedLibrary.coreFailure };
    },
    coreProblem,
  );
  const library = loaded.status === 'ready' ? loaded.value.library : (seed?.context.library ?? null);
  const entries = loaded.status === 'ready' ? loaded.value.entries : (seed?.entries ?? NO_ENTRIES);
  const items = gear.status === 'ready' ? gear.value : (seed?.context.items ?? null);
  const { build } = character;

  const derived = useMemo(() => {
    if (build === null || library === null || items === null) {
      return null;
    }
    return { library, entries, sheet: derive({ ...character, build }, library, items), context: { library, items } };
  }, [character, build, library, entries, items]);
  const namesKey = derived === null ? '' : storedNamesKey(derived.sheet.warnings, derived.context.items);
  const stored = useLoaded(namesKey, async () => (namesKey === '' ? NO_STORED_NAMES : storedNamesOf((await loadLibrary()).entries)));
  const storedNames = stored.status === 'ready' ? stored.value : NO_STORED_NAMES;
  const rules = useMemo(
    () =>
      derived === null
        ? null
        : { ...derived, missing: missingContentNames(derived.sheet.warnings, derived.context.items, storedNames, t), storedNames },
    [derived, storedNames, t],
  );

  return {
    rules,
    failed: automated && (loaded.status === 'failed' || gear.status === 'failed'),
    adopt: (context, adoptedEntries) => {
      setAdopted({ key: libraryKey, context, entries: adoptedEntries });
    },
  };
}
