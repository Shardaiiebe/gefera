'use client';

import { useTranslation } from 'react-i18next';
import { Credits } from '@/components/Credits';
import { PageHeader } from '@/components/PageHeader';
import { DiceSettings } from '@/dice/DiceSettings';
import { LibraryLink } from '@/library/LibraryLink';
import { LooksSettings } from '@/looks/LooksSettings';
import styles from './page.module.scss';

export default function SettingsPage() {
  const { t } = useTranslation();

  return (
    <main className={styles.main}>
      <PageHeader title={t('settings.heading')} />
      <LooksSettings />
      <DiceSettings />
      <LibraryLink />
      <Credits />
    </main>
  );
}
