import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { CreatureFilter } from '@/domain/creature';
import type { EntryType, LibraryEntry, LibraryEntryOf } from '@/domain/pack';
import { LibraryPickerDialog } from '@/library/LibraryPickerDialog';
import { creatureFits } from '@/rules/creatureFilter';

const CREATURES: readonly EntryType[] = ['creature'];

interface FormPickerFlowProps {
  campaignId: string;
  title: string;
  creatures: CreatureFilter;
  level: number;
  // Creature slugs, most recent first: those that fit come first under their own heading.
  recentForms: readonly string[];
  refusal: string | null;
  // A tap starts the form; the owner then closes the flow.
  onPick: (entry: LibraryEntryOf<'creature'>) => void;
  onCancel: () => void;
}

// The creatures a form can be, from the campaign's library. Shown while mounted.
export function FormPickerFlow({ campaignId, title, creatures, level, recentForms, refusal, onPick, onCancel }: FormPickerFlowProps) {
  const { t } = useTranslation();
  const pinned = useMemo(() => ({ slugs: recentForms, title: t('forms.recent'), restTitle: t('forms.other') }), [recentForms, t]);

  return (
    <LibraryPickerDialog
      campaignId={campaignId}
      title={title}
      types={CREATURES}
      filters={null}
      only={(entry: LibraryEntry) => entry.type === 'creature' && creatureFits(entry, creatures, level)}
      emptyText={t('forms.noneFits')}
      pinned={pinned}
      refusal={refusal}
      onPick={(entry) => {
        if (entry.type === 'creature') {
          onPick(entry);
        }
      }}
      onCancel={onCancel}
    />
  );
}
