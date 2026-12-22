import { useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { dismissHandlers } from '@/components/dialogDismiss';
import { HOMEBREW_TYPE_GROUPS, type HomebrewType } from '@/domain/homebrewForm';
import styles from './HomebrewTypeDialog.module.scss';

interface HomebrewTypeDialogProps {
  onPick: (type: HomebrewType) => void;
  onCancel: () => void;
}

// The New entry choice: the types in groups, shown while mounted like ConfirmDialog.
export function HomebrewTypeDialog({ onPick, onCancel }: HomebrewTypeDialogProps) {
  const { t } = useTranslation();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const messageId = useId();
  const groupId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog !== null && !dialog.open) {
      dialog.showModal();
    }
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby={titleId}
      aria-describedby={messageId}
      {...dismissHandlers(onCancel)}
    >
      <h2 id={titleId} className={styles.title}>
        {t('library.homebrew.chooseTitle')}
      </h2>
      <p id={messageId} className={styles.message}>
        {t('library.homebrew.chooseMessage')}
      </p>
      {HOMEBREW_TYPE_GROUPS.map(({ group, types }) => (
        <section key={group} className={styles.group} aria-labelledby={`${groupId}-${group}`}>
          <h3 id={`${groupId}-${group}`} className={styles.groupTitle}>
            {t(`library.homebrew.typeGroups.${group}`)}
          </h3>
          <div className={styles.types}>
            {types.map((type) => (
              <button
                key={type}
                type="button"
                className={styles.type}
                onClick={() => {
                  onPick(type);
                }}
              >
                {t(`library.homebrew.types.${type}`)}
              </button>
            ))}
          </div>
        </section>
      ))}
      <div className={styles.actions}>
        <button type="button" className={styles.cancel} onClick={onCancel}>
          {t('actions.cancel')}
        </button>
      </div>
    </dialog>
  );
}
