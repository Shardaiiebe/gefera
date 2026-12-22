import { useTranslation } from 'react-i18next';
import { AddCompanionFlow } from './AddCompanionFlow';
import { addLabel, creatureOffer } from './companionView';
import type { BringUpFlow, BringUpPick } from './useBringUp';

interface BringUpPickerProps {
  campaignId: string;
  pick: BringUpPick;
  bringUp: BringUpFlow;
  onSaved: (status: string | null) => Promise<void>;
  // Also when the sheet refused the change: nothing was saved.
  onCancel: () => void;
}

// The creature pick of a cast or a line's Use that brings a new companion up, in the Cast or slot dialog's place. The
// play change is saved with the companion, so Cancel leaves both unsaved.
export function BringUpPicker({ campaignId, pick, bringUp, onSaved, onCancel }: BringUpPickerProps) {
  const { t } = useTranslation();

  return (
    <AddCompanionFlow
      campaignId={campaignId}
      title={addLabel(pick.grant, t)}
      offer={creatureOffer(pick.grant, pick.castLevel)}
      formTitle={(name) => t('companions.addTitle', { name })}
      submitLabel={t('actions.add')}
      onPick={async (entry, choice) => {
        const saved = await bringUp.pick(pick, entry, choice);
        if (saved.kind === 'refused') {
          return saved.status;
        }
        if (saved.kind === 'saved') {
          await onSaved(saved.status);
        } else {
          onCancel();
        }
        return null;
      }}
      onCancel={onCancel}
    />
  );
}
