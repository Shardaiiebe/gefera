import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormDialog } from '@/components/FormDialog';
import type { CreatureType } from '@/domain/creature';
import { SelectField } from '@/library/SelectField';
import { upperFirst } from '@/library/libraryView';
import { castLevels } from './companionView';
import styles from './CreatureTypeForm.module.scss';

export interface CreatureChoice {
  creatureType: CreatureType | null;
  castLevel: number | null;
}

interface CreatureTypeFormProps {
  title: string;
  submitLabel: string;
  // Null when the type isn't picked, or the cast level isn't asked.
  types: readonly CreatureType[] | null;
  spellLevel: number | null;
  refusal: string | null;
  onSubmit: (choice: CreatureChoice) => void;
  onCancel: () => void;
}

// What a grant asks before a creature comes: the type in place of its own, and the level its spell is cast at.
export function CreatureTypeForm({ title, submitLabel, types, spellLevel, refusal, onSubmit, onCancel }: CreatureTypeFormProps) {
  const { t } = useTranslation();
  const radioName = useId();
  const errorId = useId();
  const firstRef = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<CreatureType | null>(null);
  const [castLevel, setCastLevel] = useState(spellLevel === null ? null : (castLevels(spellLevel)[0] ?? null));
  const [missing, setMissing] = useState(false);

  function submit() {
    if (types !== null && picked === null) {
      setMissing(true);
      firstRef.current?.focus();
      return;
    }
    onSubmit({ creatureType: picked, castLevel });
  }

  return (
    <FormDialog
      title={title}
      cancelLabel={t('actions.cancel')}
      submitLabel={submitLabel}
      refusal={refusal}
      onSubmit={submit}
      onCancel={onCancel}
    >
      {types !== null && (
        <fieldset className={styles.choices} {...(missing ? { 'aria-describedby': errorId } : {})}>
          <legend className={styles.legend}>{t('companions.typeLegend')}</legend>
          {types.map((type, index) => (
            <label key={type} className={styles.choice}>
              <input
                {...(index === 0 ? { ref: firstRef } : {})}
                type="radio"
                name={radioName}
                value={type}
                checked={type === picked}
                onChange={() => {
                  setPicked(type);
                  setMissing(false);
                }}
              />
              {upperFirst(t(`library.creatureTypes.${type}`))}
            </label>
          ))}
          <p id={errorId} role="status" className={styles.error}>
            {missing ? t('companions.pickType') : ''}
          </p>
        </fieldset>
      )}
      {castLevel !== null && spellLevel !== null && (
        <SelectField
          label={t('companions.castAt')}
          value={String(castLevel)}
          choices={castLevels(spellLevel).map((level) => ({ value: String(level), label: t('companions.castLevel', { level }) }))}
          onChange={(value) => {
            setCastLevel(Number(value));
          }}
        />
      )}
    </FormDialog>
  );
}
