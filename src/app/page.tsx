'use client';

import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { BackupSection } from '@/backup/BackupSection';
import { CampaignList } from '@/campaigns/CampaignList';
import { PageHeader } from '@/components/PageHeader';
import styles from './page.module.scss';

export default function HomePage() {
  const { t } = useTranslation();
  const titleRef = useRef<HTMLHeadingElement>(null);

  return (
    <main className={styles.main}>
      <PageHeader title={t('campaigns.heading')} titleRef={titleRef} />
      <CampaignList focusAfterDelete={titleRef} />
      <BackupSection />
    </main>
  );
}
