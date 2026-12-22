import Link from 'next/link';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmButton } from '@/components/ConfirmButton';
import { ConditionChips } from '@/conditions/ConditionChips';
import type { Ally } from '@/domain/ally';
import { initialOf } from '@/domain/initial';
import { useReportError } from '@/errors/useReportError';
import { allyHref } from '@/navigation/hrefs';
import { deleteAlly, setAllyAside } from '@/platform/storage/allies';
import { useHitPointsLine } from './useHitPointsLine';
import styles from './AllyRow.module.scss';

export function AllyRow({ ally, onRemoved }: { ally: Ally; onRemoved: () => void }) {
  const hitPointsId = useId();
  const conditionsId = useId();
  const hitPoints = useHitPointsLine(ally.hitPoints);
  const hasConditions = ally.conditions.length > 0;
  const describedBy = hasConditions ? `${hitPointsId} ${conditionsId}` : hitPointsId;

  return (
    <li className={ally.setAside ? [styles.row, styles.setAside].join(' ') : styles.row}>
      <span className={styles.initial} aria-hidden="true">
        {initialOf(ally.name)}
      </span>
      <span className={styles.name}>
        <Link href={allyHref(ally.id)} className={styles.link} aria-describedby={describedBy}>
          {ally.name}
        </Link>
      </span>
      {ally.setAside && <SetAsideActions ally={ally} onRemoved={onRemoved} />}
      {hasConditions && (
        <div id={conditionsId} className={styles.conditions}>
          <ConditionChips conditions={ally.conditions} exhaustion={0} tap={null} />
        </div>
      )}
      <p id={hitPointsId} className={styles.hitPoints}>
        {hitPoints}
      </p>
    </li>
  );
}

function SetAsideActions({ ally, onRemoved }: { ally: Ally; onRemoved: () => void }) {
  const { t } = useTranslation();
  const report = useReportError();
  const [pending, setPending] = useState(false);

  async function bringBack() {
    setPending(true);
    try {
      await setAllyAside(ally.id, false);
    } catch (error) {
      report(error);
      setPending(false);
      return;
    }
    onRemoved();
  }

  async function remove() {
    await deleteAlly(ally.id);
    onRemoved();
  }

  return (
    <div className={styles.actions}>
      <button
        type="button"
        className={styles.action}
        aria-label={t('allies.bringBackLabel', { name: ally.name })}
        disabled={pending}
        onClick={() => {
          void bringBack();
        }}
      >
        {t('allies.bringBack')}
      </button>
      <ConfirmButton
        className={styles.action}
        label={t('allies.deleteLabel', { name: ally.name })}
        title={t('allies.deleteTitle', { name: ally.name })}
        message={[t('allies.deleteMessage', { name: ally.name }), t('gear.deleteForGood')]}
        actions={[{ label: t('actions.delete'), kind: 'danger', run: remove, staysDisabled: true }]}
      >
        {t('actions.delete')}
      </ConfirmButton>
    </div>
  );
}
