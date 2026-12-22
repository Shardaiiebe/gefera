import { Trans, useTranslation } from 'react-i18next';
import { HitPointAmount } from '@/characters/HitPointAmount';
import { adjustHitPoints, type PartyMember } from '@/domain/party';
import { useReportError } from '@/errors/useReportError';
import { adjustPartyMemberHitPoints } from '@/platform/storage/party';
import type { HitPointDirection } from '@/rules/hitPoints';
import styles from './PartyStats.module.scss';

export function PartyStats({ member }: { member: PartyMember }) {
  const { t } = useTranslation();
  const report = useReportError();
  const { hitPoints } = member;

  async function adjust(direction: HitPointDirection, amount: number) {
    try {
      await adjustPartyMemberHitPoints(member.id, direction, amount);
    } catch (error) {
      report(error);
    }
  }

  return (
    <div className={styles.block}>
      <dl className={styles.stats}>
        <div>
          <dt>{t('party.hitPoints')}</dt>
          <dd>
            <span className={styles.value} aria-live="polite">
              <Trans
                i18nKey="party.hitPointsValue"
                components={{
                  current: <StatValue value={hitPoints.current} />,
                  max: <StatValue value={hitPoints.max} />,
                }}
              />
            </span>
          </dd>
        </div>
        <div>
          <dt>{t('party.armorClass')}</dt>
          <dd>
            <span className={styles.value}>
              <StatValue value={member.armorClass} />
            </span>
          </dd>
        </div>
      </dl>
      <HitPointAmount
        name={member.name}
        damageOff={adjustHitPoints(hitPoints, 'damage', 1) === null}
        healOff={adjustHitPoints(hitPoints, 'heal', 1) === null}
        onApply={(direction, amount) => {
          void adjust(direction, amount);
        }}
      />
    </div>
  );
}

function StatValue({ value }: { value: number | null }) {
  const { t } = useTranslation();

  if (value !== null) {
    return value;
  }
  return (
    <>
      <span aria-hidden="true">{t('party.unknown')}</span>
      <span className={styles.spoken}>{t('party.unknownSpoken')}</span>
    </>
  );
}
