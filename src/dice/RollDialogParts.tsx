import { useEffect, useId, useRef, type ReactNode, type Ref, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { dismissHandlers } from '@/components/dialogDismiss';
import { ROLL_MODES, type RollMode } from '@/rules/dice';
import { DiceArea } from './DiceArea';
import type { HistoryEntry } from './rollHistory';
import { RollOutcomeView, RollStatus } from './RollOutcomeView';
import type { DiceThrow } from './useDiceThrow';
import styles from './RollDialogParts.module.scss';

// A sheet roll's dialog: shown while mounted and closed by unmounting, like the dice tray.
export function RollDialogFrame({ title, onClose, children }: { title: ReactNode; onClose: () => void; children: ReactNode }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog !== null && !dialog.open) {
      dialog.showModal();
      titleRef.current?.focus();
    }
  }, []);

  return (
    <dialog ref={dialogRef} className={styles.dialog} aria-labelledby={titleId} {...dismissHandlers(onClose)}>
      <h2 ref={titleRef} id={titleId} tabIndex={-1} className={styles.title}>
        {title}
      </h2>
      {children}
    </dialog>
  );
}

export function RollTags({ tags, lines }: { tags: readonly string[]; lines: readonly string[] }) {
  return (
    <>
      {tags.length > 0 && (
        <ul className={styles.tags}>
          {tags.map((tag) => (
            <li key={tag} className={styles.tag}>
              {tag}
            </li>
          ))}
        </ul>
      )}
      {lines.map((text) => (
        <p key={text} className={styles.line}>
          {text}
        </p>
      ))}
    </>
  );
}

// Advantage is never picked for the player.
export function RollModes({ mode, onMode, disabled = false }: { mode: RollMode; onMode: (mode: RollMode) => void; disabled?: boolean }) {
  const { t } = useTranslation();
  const name = useId();
  return (
    <fieldset className={styles.modes} disabled={disabled}>
      <legend className={styles.legend}>{t('dice.modeLegend')}</legend>
      {ROLL_MODES.map((each) => (
        <label key={each} className={styles.check}>
          <input
            type="radio"
            name={name}
            checked={mode === each}
            onChange={() => {
              onMode(each);
            }}
          />
          {t(`dice.modes.${each}`)}
        </label>
      ))}
    </fieldset>
  );
}

interface RollActionsProps {
  onClose: () => void;
  // Without it there is only Close.
  onRoll: (() => void) | null;
  rolled: boolean;
  closeRef?: Ref<HTMLButtonElement>;
}

export function RollActions({ onClose, onRoll, rolled, closeRef }: RollActionsProps) {
  const { t } = useTranslation();
  return (
    <div className={styles.actions}>
      <button ref={closeRef} type="button" className={styles.secondary} onClick={onClose}>
        {t('dice.close')}
      </button>
      {onRoll !== null && (
        <button type="button" className={styles.main} onClick={onRoll}>
          {rolled ? t('rolls.again') : t('dice.roll')}
        </button>
      )}
    </div>
  );
}

interface RollResultProps {
  entry: HistoryEntry;
  ref?: Ref<HTMLDivElement>;
  // As tall as the dice area its drawn dice landed in. Off without dice, and for a result under a dice area shared with
  // others, like a beam's attack.
  inPlaceOfDice: boolean;
  children?: ReactNode;
}

export function RollResult({ entry, ref, inPlaceOfDice, children }: RollResultProps) {
  const { t } = useTranslation();
  return (
    <div ref={ref} className={inPlaceOfDice ? [styles.result, styles.inPlaceOfDice].join(' ') : styles.result} role="group" aria-label={t('dice.result')}>
      <RollOutcomeView label={entry.label} outcome={entry.outcome} />
      {children}
    </div>
  );
}

interface D20SectionProps {
  tags: readonly string[];
  lines: readonly string[];
  mode: RollMode;
  onMode: (mode: RollMode) => void;
  onClose: () => void;
  onRoll: () => void;
  shown: HistoryEntry | null;
  // Rolled only once, as a death save: then the modes lock, Roll goes away and focus moves to Close.
  once?: boolean;
  // Scrolled into view after a roll when set, in place of the result.
  scrollTo?: RefObject<HTMLElement | null>;
  // Inside the result, under the outcome.
  note?: ReactNode;
  status: { roll: HistoryEntry | null; after: readonly string[] };
  // The dialog's dice. `onRoll` throws in D20_SLOT, the area that stands in for the result until the dice land.
  dice: DiceThrow;
  // Between the result and the status line.
  children?: ReactNode;
}

export const D20_SLOT = 'd20';

export function D20Section({ tags, lines, mode, onMode, onClose, onRoll, shown, once = false, scrollTo, note, status, dice, children }: D20SectionProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const done = once && shown !== null;
  const landed = dice.hides(shown) ? null : shown;

  useEffect(() => {
    if (once && shown !== null) {
      closeRef.current?.focus();
    }
  }, [shown, once]);

  useEffect(() => {
    if (landed !== null) {
      (scrollTo?.current ?? resultRef.current)?.scrollIntoView({ block: 'nearest' });
    }
  }, [landed, scrollTo]);

  return (
    <>
      <RollTags tags={tags} lines={lines} />
      <RollModes mode={mode} onMode={onMode} disabled={done} />
      <RollActions onClose={onClose} onRoll={done ? null : onRoll} rolled={shown !== null} closeRef={closeRef} />
      <DiceArea dice={dice} slot={D20_SLOT} />
      {landed !== null && (
        <RollResult ref={resultRef} entry={landed} inPlaceOfDice={dice.drew(landed)}>
          {note}
        </RollResult>
      )}
      {children}
      <RollStatus roll={dice.hides(status.roll) ? null : status.roll} after={status.after} />
    </>
  );
}

export function CriticalCheck({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  const { t } = useTranslation();
  const hintId = useId();
  return (
    <div className={styles.critical}>
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={checked}
          aria-describedby={hintId}
          onChange={(event) => {
            onChange(event.target.checked);
          }}
        />
        {t('dice.critical')}
      </label>
      <p id={hintId} className={styles.line}>
        {t('dice.criticalHint')}
      </p>
    </div>
  );
}
