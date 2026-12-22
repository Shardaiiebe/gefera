'use client';

import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useReportError } from '@/errors/useReportError';
import styles from './error.module.scss';

export default function RouteError({ error, retry }: { error: unknown; retry: () => void }) {
  const { t } = useTranslation();
  const report = useReportError();

  useEffect(() => {
    report(error);
  }, [error, report]);

  return (
    <main className={styles.main}>
      <p className={styles.message}>{t('errors.screen')}</p>
      <button type="button" className={styles.retry} onClick={retry}>
        {t('actions.retry')}
      </button>
    </main>
  );
}
