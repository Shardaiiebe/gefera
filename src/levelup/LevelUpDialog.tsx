import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { dismissHandlers } from '@/components/dialogDismiss';
import type { Rules } from '@/creation/draftBuild';
import type { LevelUp } from '@/domain/character';
import type { Item } from '@/domain/inventory';
import type { AutomatedCharacter, Sheet } from '@/rules/derive';
import { firstRefusal, levelUpPlan, newLevelUpDraft, stepRefusal, type LevelUpDraft, type StepRefusal } from './levelUpPlan';
import { levelUpSummary, type LevelUpSummary } from './levelUpSummary';
import { dialogTitle, refusalText, summaryRowText } from './levelUpText';
import { LevelUpStepView } from './LevelUpSteps';
import styles from './LevelUp.module.scss';

interface LevelUpDialogProps {
  character: AutomatedCharacter;
  sheet: Sheet;
  rules: Rules;
  items: readonly Item[];
  campaignId: string;
  featsOn: boolean;
  target: number | null;
  // False when the sheet refused to save it.
  onLevelUp: (levelUp: LevelUp) => boolean;
  onUndo: () => void;
  onCancel: () => void;
  onDone: () => void;
}

// Shown while mounted. The character, sheet and chain target it opened with stay its starting point, so the summary
// keeps showing after the level-up is saved.
export function LevelUpDialog({ character, sheet, rules, items, campaignId, featsOn, target, onLevelUp, onUndo, onCancel, onDone }: LevelUpDialogProps) {
  const { t } = useTranslation();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const [start] = useState(() => ({ character, sheet, target }));
  const [draft, setDraft] = useState<LevelUpDraft>(() => newLevelUpDraft(start.character.build));
  const [stepId, setStepId] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<StepRefusal | null>(null);
  const [summary, setSummary] = useState<LevelUpSummary | null>(null);
  const plan = useMemo(
    () => levelUpPlan({ character: start.character, before: start.sheet, draft, rules, items }),
    [start, draft, rules, items],
  );
  const index = Math.max(0, plan.steps.findIndex((step) => step.id === stepId));
  const step = plan.steps[index];
  const last = index === plan.steps.length - 1 && plan.levelUp !== null;
  const shownStep = summary === null ? (step?.id ?? null) : 'summary';

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog !== null && !dialog.open) {
      dialog.showModal();
    }
  }, []);

  useEffect(() => {
    bodyRef.current?.focus();
  }, [shownStep]);

  function changeDraft(next: LevelUpDraft) {
    setRefusal(null);
    setDraft(next);
  }

  function next() {
    if (step === undefined) {
      return;
    }
    const refused = stepRefusal(step, draft);
    setRefusal(refused);
    if (refused !== null) {
      return;
    }
    const following = plan.steps[index + 1];
    if (following !== undefined) {
      setStepId(following.id);
      return;
    }
    const earlier = firstRefusal(plan, draft);
    if (earlier !== null) {
      setStepId(earlier.step.id);
      setRefusal(earlier.refusal);
    } else if (plan.levelUp !== null) {
      if (onLevelUp(plan.levelUp)) {
        setSummary(levelUpSummary(plan, rules.library, t));
      } else {
        setRefusal({ kind: 'notSaved' });
      }
    }
  }

  function back() {
    const previous = plan.steps[index - 1];
    if (previous !== undefined) {
      setRefusal(null);
      setStepId(previous.id);
    }
  }

  const level = start.sheet.level + 1;

  return (
    <dialog ref={dialogRef} className={styles.dialog} aria-labelledby={titleId} {...dismissHandlers(onCancel)}>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (summary === null) {
            next();
          } else {
            onDone();
          }
        }}
      >
        <h2 id={titleId} className={styles.title}>
          {dialogTitle(level, start.target, t)}
        </h2>
        <div ref={bodyRef} tabIndex={-1} className={styles.body}>
          {summary === null ? (
            step !== undefined && (
              <LevelUpStepView
                step={step}
                plan={plan}
                draft={draft}
                setDraft={changeDraft}
                character={start.character}
                rules={rules}
                campaignId={campaignId}
                featsOn={featsOn}
                refusal={refusal}
              />
            )
          ) : (
            <>
              <span className={styles.tag}>{t('levelUp.title', { level: summary.level })}</span>
              <p className={styles.now}>{t('levelUp.summary.now', { name: start.character.name, classLine: summary.classLine })}</p>
              <ul className={styles.rows}>
                {summary.rows.map((row, position) => (
                  <li key={`${row.kind}:${String(position)}`} className={styles.row}>
                    {summaryRowText(row, rules.library, t)}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
        <p role="status" className={styles.refusal}>
          {refusal !== null && refusal.kind !== 'roll' ? refusalText(refusal, rules.library, t) : ''}
        </p>
        <div className={styles.actions}>
          {summary === null ? (
            <>
              <button type="button" className={styles.secondary} onClick={onCancel}>
                {t('actions.cancel')}
              </button>
              {index > 0 && (
                <button type="button" className={styles.secondary} onClick={back}>
                  {t('levelUp.back')}
                </button>
              )}
              <button type="submit" className={styles.main}>
                {last ? t('levelUp.confirm') : t('levelUp.next')}
              </button>
            </>
          ) : (
            <>
              <button type="button" className={styles.secondary} onClick={onUndo}>
                {t('levelUp.undo.button')}
              </button>
              <button type="submit" className={styles.main}>
                {t('levelUp.done')}
              </button>
            </>
          )}
        </div>
      </form>
    </dialog>
  );
}
