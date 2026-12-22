import { useEffect, useId, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { FieldMessage } from '@/characters/FieldMessage';
import type { SaveChange } from '@/characters/sheetTypes';
import type { SheetRules } from '@/characters/useSheetRules';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import type { Campaign } from '@/domain/campaign';
import { CHARACTER_LIMITS, type Character } from '@/domain/character';
import { parseNumberField, type FieldIssue } from '@/domain/characterInput';
import { FEATS_RULE_ID } from '@/domain/pack';
import type { SheetMode } from '@/domain/sheetLock';
import { useBackToClose } from '@/hooks/useBackToClose';
import { characterHref } from '@/navigation/hrefs';
import { totalLevel } from '@/rules/level';
import { canLevelUp, chainTarget, changedSinceLevelUp, withAddedXp, xpStatus } from './levelling';
import { LevelUpDialog } from './LevelUpDialog';
import { levelledUpAtText, xpText } from './levelUpText';
import styles from './LevelUp.module.scss';

interface LevelUpCardProps {
  character: Character;
  campaign: Campaign;
  rules: SheetRules | null;
  mode: SheetMode;
  // Edit mode with the build open to changes: the undo of the last level-up shows.
  editing: boolean;
  // The level a new character still levels up to, from creation (D12).
  levelUpTo: number | null;
  // Takes focus when neither Level up nor the undo is left to take it.
  headingRef: RefObject<HTMLHeadingElement | null>;
  save: SaveChange;
}

// The Classes card's levelling: XP with Add XP when the campaign levels by XP, Level up, and the undo of the last one.
export function LevelUpCard({ character, campaign, rules, mode, editing, levelUpTo, headingRef, save }: LevelUpCardProps) {
  const { t } = useTranslation();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const undoRef = useRef<HTMLButtonElement>(null);
  const focusAfter = useRef<'levelUp' | 'undo' | null>(null);
  const chainStarted = useRef(false);
  const [chainFrom] = useState(levelUpTo);
  const [stopped, setStopped] = useState(false);
  const [round, setRound] = useState(0);
  const dialog = useBackToClose(() => {
    setStopped(true);
    focusAfter.current = 'levelUp';
  });
  const undoDialog = useBackToClose(() => {
    focusAfter.current = 'undo';
  });
  const { build, lastLevelUp } = character;
  const level = rules?.sheet.level ?? totalLevel(character.classes);
  const ready = build !== null && rules !== null && rules.missing.length === 0 && mode !== 'archived';
  const target = stopped ? null : chainTarget(chainFrom, level);
  const xp = campaign.levelling === 'xp' ? xpStatus(character.xp, level) : null;

  useEffect(() => {
    const after = focusAfter.current;
    if (after === null) {
      return;
    }
    focusAfter.current = null;
    const [first, second] = after === 'undo' ? [undoRef, buttonRef] : [buttonRef, undoRef];
    (first.current ?? second.current ?? headingRef.current)?.focus();
  });

  useEffect(() => {
    if (chainFrom !== null) {
      window.history.replaceState(null, '', characterHref(character.id));
    }
  }, [chainFrom, character.id]);

  // The chain opens only if the sheet can level up once its rules have loaded, never later on.
  useEffect(() => {
    if (chainStarted.current || chainFrom === null || rules === null) {
      return;
    }
    chainStarted.current = true;
    if (ready && target !== null) {
      dialog.open();
    }
  }, [chainFrom, rules, ready, target, dialog]);

  function close() {
    focusAfter.current = 'levelUp';
    void dialog.close();
  }

  function stop() {
    setStopped(true);
    close();
  }

  function undo() {
    save({ field: 'undoLevelUp' });
    focusAfter.current = 'levelUp';
  }

  return (
    <div className={styles.card}>
      {xp !== null && (
        <>
          <p className={styles.muted}>{xpText(xp, t)}</p>
          {xp.due && <p className={styles.available}>{t('levelUp.available')}</p>}
          {mode !== 'archived' && (
            <AddXp
              onAdd={(amount) => {
                save({ field: 'xp', value: withAddedXp(character.xp, amount) });
              }}
            />
          )}
        </>
      )}
      {ready && canLevelUp(level) && (
        <button
          ref={buttonRef}
          type="button"
          className={xp?.due === true ? styles.due : styles.button}
          onClick={() => {
            dialog.open();
          }}
        >
          {t('levelUp.button')}
        </button>
      )}
      {editing && build !== null && lastLevelUp !== null && (
        <button
          ref={undoRef}
          type="button"
          className={styles.button}
          onClick={() => {
            if (changedSinceLevelUp(character)) {
              undoDialog.open();
            } else {
              undo();
            }
          }}
        >
          {t('levelUp.undo.to', { classLine: rules?.sheet.classLine ?? '' })}
        </button>
      )}
      {undoDialog.isOpen && lastLevelUp !== null && (
        <ConfirmDialog
          title={t('levelUp.undo.title')}
          message={[t('levelUp.undo.changed'), levelledUpAtText(lastLevelUp.at, t)]}
          cancelLabel={t('actions.cancel')}
          actions={[
            {
              label: t('levelUp.undo.button'),
              kind: 'danger',
              onSelect: () => {
                undo();
                void undoDialog.close();
              },
            },
          ]}
          onCancel={() => {
            focusAfter.current = 'undo';
            void undoDialog.close();
          }}
        />
      )}
      {dialog.isOpen && build !== null && rules !== null && (
        <LevelUpDialog
          key={round}
          character={{ ...character, build }}
          sheet={rules.sheet}
          rules={rules}
          items={rules.context.items}
          campaignId={campaign.id}
          featsOn={campaign.optionalRules.includes(FEATS_RULE_ID)}
          target={target}
          onLevelUp={(levelUp) => save({ field: 'levelUp', value: levelUp, at: Date.now() })}
          onUndo={() => {
            undo();
            stop();
          }}
          onCancel={stop}
          onDone={() => {
            if (target !== null && canLevelUp(level)) {
              setRound((current) => current + 1);
            } else {
              close();
            }
          }}
        />
      )}
    </div>
  );
}

function AddXp({ onAdd }: { onAdd: (amount: number) => void }) {
  const { t } = useTranslation();
  const inputId = useId();
  const errorId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [issue, setIssue] = useState<FieldIssue | null>(null);

  function add() {
    const parsed = parseNumberField(text, { min: 1, max: CHARACTER_LIMITS.xp.max });
    if (!parsed.ok) {
      setIssue(parsed.issue);
      inputRef.current?.focus();
      return;
    }
    setText('');
    setIssue(null);
    onAdd(parsed.value);
  }

  return (
    <div className={styles.xp}>
      <div className={styles.field}>
        <label htmlFor={inputId} className={styles.label}>
          {t('levelUp.xp.field')}
        </label>
        <input
          ref={inputRef}
          id={inputId}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          className={styles.numberInput}
          value={text}
          aria-invalid={issue !== null}
          aria-describedby={issue === null ? undefined : errorId}
          onChange={(event) => {
            setText(event.target.value);
            setIssue(null);
          }}
        />
      </div>
      <button type="button" className={styles.secondary} onClick={add}>
        {t('levelUp.xp.add')}
      </button>
      <FieldMessage id={errorId} issue={issue} />
    </div>
  );
}
