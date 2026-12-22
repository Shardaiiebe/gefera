import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormDialog } from '@/components/FormDialog';
import type { Character } from '@/domain/character';
import { slotsFrom, type SlotSpent } from '@/rules/spellcasting';
import { slotChoiceKey } from '@/spells/castForm';
import { SlotChoiceField } from '@/spells/SlotChoiceField';

interface SlotUseDialogProps {
  name: string;
  character: Character;
  level: number;
  // Resolves to a refusal to show, or null once the Use is saved or another step took over.
  onUse: (slot: SlotSpent) => Promise<string | null>;
  onCancel: () => void;
}

// The slot a line's Use spends: one of its level or higher, a pact slot too.
export function SlotUseDialog({ name, character, level, onUse, onCancel }: SlotUseDialogProps) {
  const { t } = useTranslation();
  const choices = slotsFrom(character, level);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const pending = useRef(false);
  const selected = choices.find((choice) => slotChoiceKey(choice) === selectedKey) ?? choices[0];

  async function use() {
    if (pending.current) {
      return;
    }
    if (selected === undefined) {
      setRefusal(t('spells.castDialog.refusals.noSlotLeft'));
      return;
    }
    pending.current = true;
    const reason = await onUse(selected);
    if (reason !== null) {
      pending.current = false;
      setRefusal(reason);
    }
  }

  return (
    <FormDialog
      title={name}
      cancelLabel={t('actions.cancel')}
      submitLabel={t('resources.use')}
      refusal={refusal}
      onSubmit={() => {
        void use();
      }}
      onCancel={onCancel}
    >
      {selected !== undefined && (
        <SlotChoiceField
          character={character}
          choices={choices}
          selected={selected}
          onSelect={(choice) => {
            setSelectedKey(slotChoiceKey(choice));
            setRefusal(null);
          }}
        />
      )}
    </FormDialog>
  );
}
