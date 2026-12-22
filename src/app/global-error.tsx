'use client';

import { useEffect } from 'react';
import { ErrorProvider } from '@/errors/ErrorProvider';
import { TitleBar } from '@/frame/TitleBar';
import { I18nProvider } from '@/i18n/I18nProvider';
import { i18n } from '@/i18n/i18n';
import { LooksSync } from '@/looks/LooksSync';
import styles from './error.module.scss';
import { fontVariables } from '@/styles/fonts';
import '@/styles/globals.scss';

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en-GB" className={fontVariables} suppressHydrationWarning>
      <body className={styles.root}>
        <I18nProvider>
          <ErrorProvider>
            <LooksSync />
            <TitleBar />
            <main className={styles.main}>
              <p className={styles.message}>{i18n.t('errors.screen')}</p>
              <button type="button" className={styles.retry} onClick={retry}>
                {i18n.t('actions.retry')}
              </button>
            </main>
          </ErrorProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
