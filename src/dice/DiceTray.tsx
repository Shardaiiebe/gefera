import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { dismissHandlers } from '@/components/dialogDismiss';
import { CloseGlyph, MinusIcon, PlusIcon } from '@/components/icons/icons';
import {
  addDie,
  advantageApplies,
  canAddDie,
  canChangeModifier,
  changeModifier,
  DICE,
  EMPTY_ROLL,
  groupText,
  hasDice,
  modifierText,
  removeDie,
  ROLL_LIMITS,
  ROLL_MODES,
  setMode,
  type RollSpec,
} from '@/rules/dice';
import { chipAfterRemoval, criticalApplies, dieText } from './diceView';
import { performRoll } from './roller';
import { readHistory, serverHistory, subscribeHistory, type HistoryEntry } from './rollHistory';
import { DiceArea } from './DiceArea';
import { RollOutcomeView, RollStatus } from './RollOutcomeView';
import { historyText } from './rollText';
import { useDiceThrow } from './useDiceThrow';
import styles from './DiceTray.module.scss';

type FocusTarget = { kind: 'chip' | 'add'; sides: number };

const DICE_SLOT = 'tray';

// Shown while mounted and closed by unmounting, like ConfirmDialog.
export function DiceTray({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  const modifierId = useId();
  const limitId = useId();
  const modeName = useId();
  const historyId = useId();
  const criticalHintId = useId();
  const [spec, setSpec] = useState<RollSpec>(EMPTY_ROLL);
  const [critical, setCritical] = useState(false);
  const [shown, setShown] = useState<HistoryEntry | null>(null);
  const history = useSyncExternalStore(subscribeHistory, readHistory, serverHistory);
  const chips = useRef(new Map<number, HTMLButtonElement>());
  const adds = useRef(new Map<number, HTMLButtonElement>());
  const focusAfter = useRef<FocusTarget | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const dice = useDiceThrow();
  const waiting = dice.hides(shown);
  const landed = waiting ? null : shown;
  const rows = history.filter((entry) => !dice.hides(entry));

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog !== null && !dialog.open) {
      dialog.showModal();
      titleRef.current?.focus();
    }
  }, []);

  useEffect(() => {
    const target = focusAfter.current;
    focusAfter.current = null;
    if (target !== null) {
      (target.kind === 'chip' ? chips : adds).current.get(target.sides)?.focus();
    }
  });

  useEffect(() => {
    if (landed !== null) {
      resultRef.current?.scrollIntoView({ block: 'nearest' });
    }
  }, [landed]);

  const atLimit = DICE.some((sides) => !canAddDie(spec, sides));
  const canRoll = hasDice(spec);
  const canClear = hasDice(spec) || spec.modifier !== 0;

  function changeSpec(next: RollSpec) {
    setSpec(next);
    if (!criticalApplies(next)) {
      setCritical(false);
    }
  }

  function removeOne(sides: number) {
    const next = chipAfterRemoval(spec, sides);
    focusAfter.current = next === null ? { kind: 'add', sides } : { kind: 'chip', sides: next };
    changeSpec(removeDie(spec, sides));
  }

  function roll() {
    if (canRoll) {
      const entry = performRoll([{ spec, type: null }], null, { critical });
      setShown(entry);
      dice.throwRoll(DICE_SLOT, [entry]);
    }
  }

  return (
    <dialog ref={dialogRef} className={styles.dialog} aria-labelledby={titleId} {...dismissHandlers(onClose)}>
      <h2 ref={titleRef} id={titleId} tabIndex={-1} className={styles.title}>
        {t('dice.title')}
      </h2>
      <div className={styles.built}>
        {canClear ? (
          <ul className={styles.chips} aria-label={t('dice.yourRoll')}>
            {spec.dice.map((group, index) => (
              <li key={group.sides} className={styles.chipItem}>
                {index > 0 && <span aria-hidden="true">+</span>}
                <button
                  ref={(element) => {
                    if (element === null) {
                      chips.current.delete(group.sides);
                    } else {
                      chips.current.set(group.sides, element);
                    }
                  }}
                  type="button"
                  className={styles.chip}
                  aria-label={t('dice.remove', { sides: group.sides, group: groupText(group) })}
                  onClick={() => {
                    removeOne(group.sides);
                  }}
                >
                  {groupText(group)}
                  <CloseGlyph />
                </button>
              </li>
            ))}
            {spec.modifier !== 0 && (
              <li className={styles.chipItem}>
                {hasDice(spec) ? `${spec.modifier > 0 ? '+' : '-'} ${String(Math.abs(spec.modifier))}` : modifierText(spec.modifier)}
              </li>
            )}
          </ul>
        ) : (
          <p className={styles.none}>{t('dice.pickDice')}</p>
        )}
        <button
          type="button"
          className={styles.secondary}
          aria-disabled={!canClear}
          onClick={() => {
            if (canClear) {
              changeSpec(EMPTY_ROLL);
            }
          }}
        >
          {t('dice.clear')}
        </button>
      </div>
      <div>
        <ul className={styles.dice} aria-label={t('dice.dice')}>
          {DICE.map((sides) => {
            const off = !canAddDie(spec, sides);
            return (
              <li key={sides}>
                <button
                  ref={(element) => {
                    if (element === null) {
                      adds.current.delete(sides);
                    } else {
                      adds.current.set(sides, element);
                    }
                  }}
                  type="button"
                  className={styles.die}
                  aria-label={t('dice.add', { sides })}
                  aria-disabled={off}
                  aria-describedby={off ? limitId : undefined}
                  onClick={() => {
                    if (!off) {
                      changeSpec(addDie(spec, sides));
                    }
                  }}
                >
                  {dieText(sides, t)}
                </button>
              </li>
            );
          })}
        </ul>
        {atLimit && (
          <p id={limitId} className={styles.limit}>
            {t('dice.atMost', { max: ROLL_LIMITS.maxDicePerKind })}
          </p>
        )}
      </div>
      <div className={styles.modifier} role="group" aria-labelledby={modifierId}>
        <span id={modifierId}>{t('dice.modifier')}</span>
        <button
          type="button"
          className={styles.step}
          aria-label={t('dice.lower')}
          aria-disabled={!canChangeModifier(spec, -1)}
          onClick={() => {
            changeSpec(changeModifier(spec, -1));
          }}
        >
          <MinusIcon />
        </button>
        <output className={styles.modifierValue}>{modifierText(spec.modifier)}</output>
        <button
          type="button"
          className={styles.step}
          aria-label={t('dice.raise')}
          aria-disabled={!canChangeModifier(spec, 1)}
          onClick={() => {
            changeSpec(changeModifier(spec, 1));
          }}
        >
          <PlusIcon />
        </button>
      </div>
      {advantageApplies(spec) && (
        <fieldset className={styles.modes}>
          <legend className={styles.legend}>{t('dice.modeLegend')}</legend>
          {ROLL_MODES.map((mode) => (
            <label key={mode} className={styles.check}>
              <input
                type="radio"
                name={modeName}
                checked={spec.mode === mode}
                onChange={() => {
                  changeSpec(setMode(spec, mode));
                }}
              />
              {t(`dice.modes.${mode}`)}
            </label>
          ))}
        </fieldset>
      )}
      {criticalApplies(spec) && (
        <div>
          <label className={styles.check}>
            <input
              type="checkbox"
              checked={critical}
              aria-describedby={criticalHintId}
              onChange={(event) => {
                setCritical(event.target.checked);
              }}
            />
            {t('dice.critical')}
          </label>
          <p id={criticalHintId} className={styles.hint}>
            {t('dice.criticalHint')}
          </p>
        </div>
      )}
      <div className={styles.actions}>
        <button type="button" className={styles.secondary} onClick={onClose}>
          {t('dice.close')}
        </button>
        <button type="button" className={styles.main} aria-disabled={!canRoll} onClick={roll}>
          {t('dice.roll')}
        </button>
      </div>
      <DiceArea dice={dice} slot={DICE_SLOT} />
      {!waiting && (
        <div ref={resultRef} className={styles.result} role="group" aria-label={t('dice.result')}>
          {landed === null ? (
            <p className={styles.none}>{t('dice.noResult')}</p>
          ) : (
            <RollOutcomeView label={landed.label} outcome={landed.outcome} />
          )}
        </div>
      )}
      <RollStatus roll={landed} />
      <section className={styles.history} aria-labelledby={historyId}>
        <h3 id={historyId} className={styles.historyTitle}>
          {t('dice.history')}
        </h3>
        {rows.length === 0 ? (
          <p className={styles.none}>{t('dice.noHistory')}</p>
        ) : (
          <ol className={styles.historyList}>
            {rows.map((entry) => (
              <li key={entry.id} className={styles.historyRow}>
                <span className={styles.historyRoll}>{historyText(entry.label, entry.outcome, t)}</span>
                <span className={styles.historyTotal}>{entry.outcome.total}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </dialog>
  );
}
