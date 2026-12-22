import Link from 'next/link';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { LIBRARY_HREF } from '@/navigation/hrefs';
import styles from './LibraryLink.module.scss';

export function LibraryLink() {
  const { t } = useTranslation();
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className={styles.section}>
      <h2 id={headingId} className={styles.heading}>
        {t('library.heading')}
      </h2>
      <div className={styles.row}>
        <Link href={LIBRARY_HREF} className={styles.link}>
          {t('library.browse')}
        </Link>
      </div>
    </section>
  );
}
