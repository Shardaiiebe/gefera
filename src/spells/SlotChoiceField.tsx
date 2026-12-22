import { Fragment, useId } from 'react';
import { useTranslation } from 'react-i18next';
import type { Character } from '@/domain/character';
import type { SlotChoice } from '@/rules/spellcasting';
import { slotChoiceKey } from './castForm';
import { slotChoiceText } from './spellView';
import styles from './SlotChoiceField.module.scss';

interface SlotChoiceFieldProps<C extends SlotChoice> {
  character: Character;
  choices: readonly C[];
  selected: C;
  onSelect: (choice: C) => void;
}

// The slot a cast or a line's Use spends: "Level 3 slot, 2 left", "Pact slot, level 2", or no slot when offered.
export function SlotChoiceField<C extends SlotChoice>({ character, choices, selected, onSelect }: SlotChoiceFieldProps<C>) {
  const { t } = useTranslation();
  const radioName = useId();
  const hintId = useId();
  const selectedKey = slotChoiceKey(selected);

  return (
    <fieldset className={styles.choices}>
      <legend className={styles.legend}>{t('spells.castDialog.slotLegend')}</legend>
      {choices.map((choice) => {
        const key = slotChoiceKey(choice);
        return (
          <Fragment key={key}>
            <label className={styles.choice}>
              <input
                type="radio"
                name={radioName}
                value={key}
                checked={key === selectedKey}
                {...(choice.kind === 'none' ? { 'aria-describedby': hintId } : {})}
                onChange={() => {
                  onSelect(choice);
                }}
              />
              <span className={styles.choiceText}>{slotChoiceText(choice, character, t)}</span>
            </label>
            {choice.kind === 'none' && (
              <p id={hintId} className={styles.hint}>
                {t('spells.castDialog.noneHint')}
              </p>
            )}
          </Fragment>
        );
      })}
    </fieldset>
  );
}
