import { useTranslation } from 'react-i18next';
import type { ReportedError } from '@/errors/toReportableError';
import styles from './ErrorMessages.module.scss';

interface ErrorMessagesProps {
  errors: readonly ReportedError[];
  onDismiss: (id: number) => void;
}

export function ErrorMessages({ errors, onDismiss }: ErrorMessagesProps) {
  const { t } = useTranslation();

  return (
    <div className={styles.area} aria-live="assertive">
      {errors.map((error) => (
        <div key={error.id} className={styles.message}>
          <div className={styles.text}>
            <p>{t(error.messageKey)}</p>
            {error.detail !== undefined && <p className={styles.detail}>{error.detail}</p>}
          </div>
          <button
            type="button"
            className={styles.dismiss}
            onClick={() => {
              onDismiss(error.id);
            }}
          >
            {t('actions.dismiss')}
          </button>
        </div>
      ))}
    </div>
  );
}
