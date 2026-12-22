import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GameIcon } from '@/components/icons/GameIcon';
import { useBackToClose } from '@/hooks/useBackToClose';
import type { Condition } from '@/rules/conditions';
import { ConditionDialog } from './ConditionDialog';
import { chipIcon, chipName, conditionChips, focusAfterRemoval, type ConditionChip, type Removal } from './conditionsView';
import styles from './ConditionChips.module.scss';

interface ConditionChipsProps {
  conditions: readonly Condition[];
  exhaustion: number;
  tap: { onRemove: ((chip: ConditionChip, removal: Removal) => void) | null } | null;
}

export function ConditionChips({ conditions, exhaustion, tap }: ConditionChipsProps) {
  const { t } = useTranslation();
  const chips = conditionChips(conditions, exhaustion);
  const buttons = useRef(new Map<ConditionChip, HTMLButtonElement>());
  const focusAfter = useRef<ConditionChip | null>(null);
  const [open, setOpen] = useState<ConditionChip | null>(null);
  const dialog = useBackToClose(() => {
    focusAfter.current = open;
  });
  const onRemove = tap?.onRemove ?? null;

  useEffect(() => {
    const target = focusAfter.current;
    focusAfter.current = null;
    if (target !== null) {
      buttons.current.get(target)?.focus();
    }
  });

  async function close(focus: ConditionChip | null) {
    focusAfter.current = focus;
    await dialog.close();
    setOpen(null);
  }

  return (
    <>
      <ul className={styles.chips} aria-label={t('conditions.title')}>
        {chips.map((chip) => (
          <li key={chip}>
            {tap === null ? (
              <span className={styles.chip}>
                <GameIcon icon={chipIcon(chip)} />
                {chipName(chip, exhaustion, t)}
              </span>
            ) : (
              <button
                ref={(element) => {
                  if (element === null) {
                    buttons.current.delete(chip);
                  } else {
                    buttons.current.set(chip, element);
                  }
                }}
                type="button"
                className={styles.button}
                aria-haspopup="dialog"
                onClick={() => {
                  setOpen(chip);
                  dialog.open();
                }}
              >
                <GameIcon icon={chipIcon(chip)} />
                {chipName(chip, exhaustion, t)}
              </button>
            )}
          </li>
        ))}
      </ul>
      {dialog.isOpen && open !== null && chips.includes(open) && (
        <ConditionDialog
          chip={open}
          exhaustion={exhaustion}
          onClose={() => {
            void close(open);
          }}
          onRemove={
            onRemove === null
              ? null
              : (removal) => {
                  void close(focusAfterRemoval(conditions, exhaustion, open, removal));
                  onRemove(open, removal);
                }
          }
        />
      )}
    </>
  );
}
