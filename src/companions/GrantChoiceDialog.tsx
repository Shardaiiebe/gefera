import { useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { dismissHandlers } from '@/components/dialogDismiss';
import type { CompanionGrant } from '@/rules/companionGrants';
import { grantChoiceDetail } from './companionView';
import styles from './GrantChoiceDialog.module.scss';

interface GrantChoiceDialogProps {
  title: string;
  grants: readonly CompanionGrant[];
  onPick: (grant: CompanionGrant) => void;
  onCancel: () => void;
}

// Which grant an Add button shared by a role adds for, shown while mounted like ConfirmDialog.
export function GrantChoiceDialog({ title, grants, onPick, onCancel }: GrantChoiceDialogProps) {
  const { t } = useTranslation();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const detailId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog !== null && !dialog.open) {
      dialog.showModal();
    }
  }, []);

  return (
    <dialog ref={dialogRef} className={styles.dialog} aria-labelledby={titleId} {...dismissHandlers(onCancel)}>
      <h2 id={titleId} className={styles.title}>
        {title}
      </h2>
      <ul className={styles.list}>
        {grants.map((grant, index) => {
          const detail = grantChoiceDetail(grant);
          return (
            <li key={grant.key} className={styles.row}>
              <span className={styles.name}>
                <button
                  type="button"
                  className={styles.open}
                  {...(detail === null ? {} : { 'aria-describedby': `${detailId}-${String(index)}` })}
                  onClick={() => {
                    onPick(grant);
                  }}
                >
                  {grant.name}
                </button>
              </span>
              {detail !== null && (
                <span id={`${detailId}-${String(index)}`} className={styles.detail}>
                  {detail}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <div className={styles.actions}>
        <button type="button" className={styles.cancel} onClick={onCancel}>
          {t('actions.cancel')}
        </button>
      </div>
    </dialog>
  );
}
