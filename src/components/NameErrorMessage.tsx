import { useTranslation } from 'react-i18next';
import { NAME_MAX_LENGTH, type NameError } from '@/domain/name';
import styles from './NameErrorMessage.module.scss';

export function NameErrorMessage({ id, reason }: { id: string; reason: NameError | null }) {
  const { t } = useTranslation();

  return (
    <p id={id} role="status" className={styles.error}>
      {reason === 'empty' && t('names.empty')}
      {reason === 'tooLong' && t('names.tooLong', { max: NAME_MAX_LENGTH })}
    </p>
  );
}
