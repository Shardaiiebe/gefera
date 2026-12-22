import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChoiceField } from '@/characters/ChoiceField';
import { FormDialog } from '@/components/FormDialog';
import type { StateOption } from '@/rules/derive';

interface StatePickDialogProps {
  name: string;
  options: readonly StateOption[];
  picked: string | null;
  submitLabel: string;
  refusal: string | null;
  onPick: (slug: string) => void;
  onCancel: () => void;
}

// The option a state holds, asked when it starts and when it changes.
export function StatePickDialog({ name, options, picked, submitLabel, refusal, onPick, onCancel }: StatePickDialogProps) {
  const { t } = useTranslation();
  const [selected, setSelected] = useState(picked ?? options[0]?.slug ?? '');
  const selectedRef = useRef<HTMLInputElement>(null);

  return (
    <FormDialog
      title={name}
      cancelLabel={t('actions.cancel')}
      submitLabel={submitLabel}
      refusal={refusal}
      initialFocus={selectedRef}
      onSubmit={() => {
        onPick(selected);
      }}
      onCancel={onCancel}
    >
      <ChoiceField
        legend={t('actionsTab.pickLegend')}
        choices={options.map((option) => option.slug)}
        selected={selected}
        label={(slug) => options.find((option) => option.slug === slug)?.name ?? slug}
        onSelect={setSelected}
        selectedRef={selectedRef}
      />
    </FormDialog>
  );
}
