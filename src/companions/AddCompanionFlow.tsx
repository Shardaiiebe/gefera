import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { EntryType, LibraryEntry, LibraryEntryOf } from '@/domain/pack';
import { useReportError } from '@/errors/useReportError';
import { LibraryPickerDialog } from '@/library/LibraryPickerDialog';
import { creatureFits } from '@/rules/creatureFilter';
import { asksCastLevel, followedCastLevel } from '@/rules/bringUp';
import { typeChoices, type CreatureOffer } from './companionView';
import { CreatureTypeForm, type CreatureChoice } from './CreatureTypeForm';

const CREATURES: readonly EntryType[] = ['creature'];

interface AddCompanionFlowProps {
  campaignId: string;
  title: string;
  offer: CreatureOffer;
  formTitle: (name: string) => string;
  submitLabel: string;
  // Resolves to why it was refused, or null once done; the owner then closes the flow.
  onPick: (entry: LibraryEntryOf<'creature'>, choice: CreatureChoice) => Promise<string | null>;
  onCancel: () => void;
}

// The library picker, and the Type and Cast at form when the picked creature needs it. Shown while mounted.
export function AddCompanionFlow({ campaignId, title, offer, formTitle, submitLabel, onPick, onCancel }: AddCompanionFlowProps) {
  const { t } = useTranslation();
  const report = useReportError();
  const [picked, setPicked] = useState<LibraryEntryOf<'creature'> | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const pending = useRef(false);
  const { filter } = offer;

  async function take(entry: LibraryEntryOf<'creature'>, choice: CreatureChoice) {
    if (pending.current) {
      return;
    }
    pending.current = true;
    const { castLevel } = offer;
    let refused: string | null;
    try {
      refused = await onPick(entry, castLevel === null ? choice : { ...choice, castLevel: followedCastLevel(entry.entry, castLevel) });
    } catch (error) {
      report(error);
      pending.current = false;
      return;
    }
    if (refused !== null) {
      setRefusal(refused);
      pending.current = false;
    }
  }

  function choose(entry: LibraryEntry) {
    if (entry.type !== 'creature') {
      return;
    }
    if (typeChoices(offer.rules, entry.entry) === null && !asksCastLevel(offer, offer.castLevel, entry.entry)) {
      void take(entry, { creatureType: null, castLevel: null });
      return;
    }
    setRefusal(null);
    setPicked(entry);
  }

  if (picked !== null) {
    return (
      <CreatureTypeForm
        title={formTitle(picked.entry.name)}
        submitLabel={submitLabel}
        types={typeChoices(offer.rules, picked.entry)}
        spellLevel={asksCastLevel(offer, offer.castLevel, picked.entry) ? offer.spellLevel : null}
        refusal={refusal}
        onSubmit={(choice) => {
          void take(picked, choice);
        }}
        onCancel={onCancel}
      />
    );
  }
  return (
    <LibraryPickerDialog
      campaignId={campaignId}
      title={title}
      types={CREATURES}
      filters={null}
      {...(filter === null
        ? {}
        : {
            only: (entry: LibraryEntry) => entry.type === 'creature' && creatureFits(entry, filter.creatures, filter.level),
            emptyText: t('companions.noneFitsPicker'),
          })}
      refusal={refusal}
      onPick={choose}
      onCancel={onCancel}
    />
  );
}
