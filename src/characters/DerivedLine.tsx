import { useTranslation } from 'react-i18next';
import styles from './DerivedLine.module.scss';

interface DerivedLineProps {
  text: string | null;
  edited: boolean;
  name: string;
  onReset?: (() => void) | undefined;
}

export function DerivedLine({ text, edited, name, onReset }: DerivedLineProps) {
  const { t } = useTranslation();

  if (text === null && !edited) {
    return null;
  }
  return (
    <div className={styles.line}>
      {text !== null && <span className={styles.text}>{text}</span>}
      {edited && <span className={styles.tag}>{t('automation.edited')}</span>}
      {edited && onReset !== undefined && (
        <button type="button" className={styles.reset} aria-label={t('automation.resetLabel', { name })} onClick={onReset}>
          {t('automation.reset')}
        </button>
      )}
    </div>
  );
}
