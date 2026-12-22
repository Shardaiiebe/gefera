import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LEVELLING, type Campaign, type Levelling } from '@/domain/campaign';
import { useReportError } from '@/errors/useReportError';
import { setCampaignLevelling } from '@/platform/storage/campaigns';
import styles from './LevellingSection.module.scss';

// Milestone or XP for the whole campaign. A choice saves at once; a failed save puts the old one back.
export function LevellingSection({ campaign }: { campaign: Campaign }) {
  const { t } = useTranslation();
  const report = useReportError();
  const headingId = useId();
  const name = useId();
  const [wanted, setWanted] = useState<Levelling | null>(null);
  if (wanted !== null && wanted === campaign.levelling) {
    setWanted(null);
  }
  const shown = wanted ?? campaign.levelling;

  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <h2 id={headingId} className={styles.heading}>
        {t('levelUp.campaign.title')}
      </h2>
      <p className={styles.intro}>{t('levelUp.campaign.intro')}</p>
      <fieldset className={styles.card} aria-labelledby={headingId}>
        {LEVELLING.map((levelling) => {
          const hintId = `${name}-${levelling}`;
          return (
            <div key={levelling} className={styles.choice}>
              <label className={styles.radio}>
                <input
                  type="radio"
                  name={name}
                  checked={shown === levelling}
                  aria-describedby={hintId}
                  onChange={() => {
                    setWanted(levelling);
                    setCampaignLevelling(campaign.id, levelling).catch((error: unknown) => {
                      setWanted(null);
                      report(error);
                    });
                  }}
                />
                {t(`levelUp.campaign.${levelling}`)}
              </label>
              <p id={hintId} className={styles.hint}>
                {t(`levelUp.campaign.${levelling}Hint`)}
              </p>
            </div>
          );
        })}
      </fieldset>
    </section>
  );
}
