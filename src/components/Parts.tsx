import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import styles from './Parts.module.scss';

// Parts joined by the separator, each kept whole so a long line breaks between parts first.
export function Parts({ className, parts }: { className?: string | undefined; parts: readonly string[] }) {
  const { t } = useTranslation();
  return (
    <span className={className}>
      {parts.map((part, index) => (
        <Fragment key={index}>
          {index > 0 && t('automation.separator')}
          <span className={styles.part}>{part}</span>
        </Fragment>
      ))}
    </span>
  );
}
