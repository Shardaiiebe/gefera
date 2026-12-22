import Link from 'next/link';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmButton } from '@/components/ConfirmButton';
import { TrashIcon } from '@/components/icons/icons';
import { PageHeader } from '@/components/PageHeader';
import type { Campaign } from '@/domain/campaign';
import {
  unfinishedParts,
  type Draft,
  type DraftPart,
  type DraftProgress,
  type FinishResult,
  type PartState,
} from '@/domain/draft';
import { useReportError } from '@/errors/useReportError';
import { campaignHref, creationHref } from '@/navigation/hrefs';
import { notInLibraryText, partStatusText, stillToDoText } from './creationText';
import { RulesSwitch } from './RulesSwitch';
import styles from './Creation.module.scss';

interface CreationChecklistProps {
  draft: Draft;
  campaign: Campaign;
  progress: DraftProgress;
  saved: boolean;
  rulesFailed: boolean;
  onAutomate: (on: boolean) => void;
  onFinish: () => Promise<FinishResult>;
  onDelete: () => Promise<void>;
}

interface Refused {
  missing: readonly DraftPart[];
  unavailable: readonly DraftPart[];
}

export function CreationChecklist({ draft, campaign, progress, saved, rulesFailed, onAutomate, onFinish, onDelete }: CreationChecklistProps) {
  const { t } = useTranslation();
  const report = useReportError();
  const [finishing, setFinishing] = useState(false);
  const [refused, setRefused] = useState<Refused | null>(null);
  const blockersId = useId();
  const stillToDo = refused?.missing ?? unfinishedParts(progress);
  const unavailable = refused?.unavailable ?? progress.unavailable;
  const blocked = stillToDo.length > 0 || unavailable.length > 0 || rulesFailed;
  const finishOff = !progress.ready || rulesFailed || finishing;
  const { build } = draft;

  async function finish() {
    setFinishing(true);
    let result: FinishResult;
    try {
      result = await onFinish();
    } catch (error) {
      report(error);
      setFinishing(false);
      return;
    }
    if (!result.ok) {
      setRefused({ missing: result.missing, unavailable: result.unavailable });
      setFinishing(false);
    }
  }

  return (
    <main className={styles.main}>
      <PageHeader
        up={{ href: campaignHref(campaign.id), label: t('character.backTo', { name: campaign.name }) }}
        title={t('creation.title')}
        subtitle={campaign.name}
        actions={
          <ConfirmButton
            className={styles.delete}
            label={t('creation.deleteLabel')}
            title={t('creation.deleteTitle')}
            message={t('creation.deleteMessage')}
            actions={[{ label: t('actions.delete'), kind: 'danger', run: onDelete, staysDisabled: true }]}
          >
            <TrashIcon />
          </ConfirmButton>
        }
      />
      <div className={styles.status}>
        <p>{t('creation.progress', { done: progress.doneCount, total: progress.order.length })}</p>
        {saved && <span className={styles.tag}>{t('creation.saved')}</span>}
      </div>
      <RulesSwitch
        on={build !== null}
        hasPicks={build !== null && (build.race !== null || build.background !== null || build.classes.length > 0)}
        onChange={(on) => {
          setRefused(null);
          onAutomate(on);
        }}
      />
      <ul className={styles.parts}>
        {progress.order.map((part) => (
          <PartCard
            key={part}
            draftId={draft.id}
            part={part}
            state={progress.parts[part] ?? { status: 'notStarted' }}
            optional={!progress.required.includes(part)}
          />
        ))}
      </ul>
      <div className={styles.finish}>
        <button
          type="button"
          className={styles.finishButton}
          aria-disabled={finishOff ? true : undefined}
          aria-describedby={blocked ? blockersId : undefined}
          onClick={() => {
            if (!finishOff) {
              void finish();
            }
          }}
        >
          {t('creation.finish')}
        </button>
        {blocked && (
          <div id={blockersId}>
            {rulesFailed && <p className={styles.stillToDo}>{t('library.loadFailed')}</p>}
            {unavailable.length > 0 && <p className={styles.stillToDo}>{notInLibraryText(unavailable, t)}</p>}
            {stillToDo.length > 0 && <p className={styles.stillToDo}>{stillToDoText(stillToDo, t)}</p>}
          </div>
        )}
      </div>
    </main>
  );
}

function PartCard({ draftId, part, state, optional }: { draftId: string; part: DraftPart; state: PartState; optional: boolean }) {
  const { t } = useTranslation();
  const stateId = useId();
  const optionalId = useId();

  return (
    <li className={styles.card}>
      <span className={styles.cardText}>
        <Link
          href={creationHref(draftId, part)}
          className={styles.link}
          aria-describedby={optional ? `${optionalId} ${stateId}` : stateId}
        >
          {t(`creation.parts.${part}`)}
        </Link>
        <span id={stateId} className={styles.state}>
          {partStatusText(state, t)}
        </span>
      </span>
      {optional && (
        <span id={optionalId} className={styles.tag}>
          {t('creation.optional')}
        </span>
      )}
    </li>
  );
}
