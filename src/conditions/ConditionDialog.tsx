import { useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { dismissHandlers } from '@/components/dialogDismiss';
import { GameIcon } from '@/components/icons/GameIcon';
import { chipExplanation, chipIcon, chipName, offersRemoveAll, type ConditionChip, type Removal } from './conditionsView';
import styles from './ConditionDialog.module.scss';

interface ConditionDialogProps {
  chip: ConditionChip;
  exhaustion: number;
  onClose: () => void;
  onRemove: ((removal: Removal) => void) | null;
}

// Shown while mounted and closed by unmounting, like ConfirmDialog.
export function ConditionDialog({ chip, exhaustion, onClose, onRemove }: ConditionDialogProps) {
  const { t } = useTranslation();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const textId = useId();
  const removeAll = onRemove !== null && offersRemoveAll(chip, exhaustion);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog !== null && !dialog.open) {
      dialog.showModal();
    }
  }, []);

  return (
    <dialog ref={dialogRef} className={styles.dialog} aria-labelledby={titleId} aria-describedby={textId} {...dismissHandlers(onClose)}>
      <h2 id={titleId} className={styles.title}>
        <GameIcon icon={chipIcon(chip)} />
        {chipName(chip, exhaustion, t)}
      </h2>
      <p id={textId} className={styles.text}>
        {chipExplanation(chip, exhaustion, t)}
      </p>
      <div className={removeAll ? styles.stacked : styles.actions}>
        <button type="button" className={onRemove === null ? styles.main : styles.secondary} onClick={onClose}>
          {t('conditions.close')}
        </button>
        {removeAll && (
          <button
            type="button"
            className={styles.secondary}
            onClick={() => {
              onRemove('all');
            }}
          >
            {t('conditions.removeAll')}
          </button>
        )}
        {onRemove !== null && (
          <button
            type="button"
            className={styles.main}
            onClick={() => {
              onRemove('one');
            }}
          >
            {t(chip === 'exhaustion' ? 'conditions.removeLevel' : 'conditions.remove')}
          </button>
        )}
      </div>
    </dialog>
  );
}
