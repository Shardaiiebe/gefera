import Link from 'next/link';
import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useHitPointsLine } from '@/allies/useHitPointsLine';
import { PlayButton } from '@/characters/PlayButton';
import { ConfirmButton } from '@/components/ConfirmButton';
import { ConditionChips } from '@/conditions/ConditionChips';
import type { HitPoints } from '@/domain/character';
import type { Companion } from '@/domain/companion';
import { initialOf } from '@/domain/initial';
import { useReportError } from '@/errors/useReportError';
import { companionHref } from '@/navigation/hrefs';
import { bringBackCompanion, deleteCompanion } from '@/platform/storage/companions';
import { companionName } from './companionView';
import styles from './CompanionRow.module.scss';

interface CompanionRowProps {
  companion: Companion;
  detail: string | null;
  hitPoints: HitPoints;
  register: (id: string, element: HTMLAnchorElement | null) => void;
  actions: ReactNode;
}

export function CompanionRow({ companion, detail, hitPoints, register, actions }: CompanionRowProps) {
  const detailId = useId();
  const hitPointsId = useId();
  const conditionsId = useId();
  const hitPointsLine = useHitPointsLine(hitPoints);
  const name = companionName(companion);
  const hasConditions = companion.conditions.length > 0 || companion.exhaustion > 0;
  const describedBy = [detail === null ? null : detailId, hitPointsId, hasConditions ? conditionsId : null].filter((id) => id !== null).join(' ');

  return (
    <li className={companion.setAside ? [styles.row, styles.dismissed].join(' ') : styles.row}>
      <span className={styles.initial} aria-hidden="true">
        {initialOf(name)}
      </span>
      <span className={styles.name}>
        <Link
          ref={(element) => {
            register(companion.id, element);
          }}
          href={companionHref(companion.id)}
          className={styles.link}
          aria-describedby={describedBy}
        >
          {name}
        </Link>
      </span>
      {actions}
      {hasConditions && (
        <div id={conditionsId} className={styles.conditions}>
          <ConditionChips conditions={companion.conditions} exhaustion={companion.exhaustion} tap={null} />
        </div>
      )}
      {detail !== null && (
        <p id={detailId} className={styles.line}>
          {detail}
        </p>
      )}
      <p id={hitPointsId} className={styles.line}>
        {hitPointsLine}
      </p>
    </li>
  );
}

interface DismissedActionsProps {
  companion: Companion;
  // Why Bring back is off, while another companion of its grant is out.
  refusal: string | null;
  onRefused: (reason: 'oneAtATime') => void;
  onDone: () => void;
}

export function DismissedActions({ companion, refusal, onRefused, onDone }: DismissedActionsProps) {
  const { t } = useTranslation();
  const report = useReportError();
  const reasonId = useId();
  const [pending, setPending] = useState(false);
  const name = companionName(companion);

  async function bringBack() {
    setPending(true);
    let result;
    try {
      result = await bringBackCompanion(companion.id);
    } catch (error) {
      report(error);
      setPending(false);
      return;
    }
    if (!result.ok) {
      setPending(false);
      onRefused(result.reason);
      return;
    }
    onDone();
  }

  async function remove() {
    await deleteCompanion(companion.id);
    onDone();
  }

  return (
    <>
      <div className={styles.actions}>
        <PlayButton
          className={styles.action}
          label={t('companions.bringBackLabel', { name })}
          off={pending || refusal !== null}
          {...(refusal === null ? {} : { describedBy: reasonId })}
          onPress={() => {
            void bringBack();
          }}
        >
          {t('companions.bringBack')}
        </PlayButton>
        <ConfirmButton
          className={styles.action}
          label={t('companions.deleteLabel', { name })}
          title={t('companions.deleteTitle', { name })}
          message={[t('companions.deleteMessage', { name }), t('gear.deleteForGood')]}
          actions={[{ label: t('actions.delete'), kind: 'danger', run: remove, staysDisabled: true }]}
        >
          {t('actions.delete')}
        </ConfirmButton>
      </div>
      {refusal !== null && (
        <p id={reasonId} className={styles.line}>
          {refusal}
        </p>
      )}
    </>
  );
}
