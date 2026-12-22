import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { listed } from '@/characters/automationText';
import { GAME_ICON_ARTISTS } from './icons/gameIcons';
import styles from './Credits.module.scss';

export function Credits() {
  const { t } = useTranslation();
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className={styles.section}>
      <h2 id={headingId} className={styles.heading}>
        {t('settings.credits')}
      </h2>
      <p className={styles.row}>{t('settings.gameIconsCredit', { artists: listed(GAME_ICON_ARTISTS, t) })}</p>
    </section>
  );
}
