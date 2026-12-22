import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { choiceKind } from '@/characters/automationText';
import { FormDialog } from '@/components/FormDialog';
import { choicePickCount, grantsOf, type Rules } from '@/creation/draftBuild';
import type { Build } from '@/domain/character';
import { useBackToClose } from '@/hooks/useBackToClose';
import type { OpenChoice, Sheet } from '@/rules/derive';
import { alsoFrom } from '@/rules/deriveProficiencies';
import { ChoiceStep } from './ChoiceStep';
import styles from './LevelUp.module.scss';

export interface OpenChoicePicking {
  sheet: Sheet;
  build: Build;
  rules: Rules;
  campaignId: string;
  onPicks: (choice: OpenChoice, picks: readonly string[]) => void;
}

interface OpenChoiceButtonProps {
  choice: OpenChoice;
  picking: OpenChoicePicking;
  // Change instead of Pick: the choice is complete and can be changed any time.
  changing: boolean;
}

// Pick for a choice the sheet shows open, with the same picker as the level-up; Save makes it one build change.
export function OpenChoiceButton({ choice, picking, changing }: OpenChoiceButtonProps) {
  const { t } = useTranslation();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const focusButton = useRef(false);
  const [picks, setPicks] = useState<readonly string[]>(choice.picked);
  const [tooMany, setTooMany] = useState(false);
  const names = { kind: choiceKind(choice, t), name: choice.source.name };
  const dialog = useBackToClose(() => {
    focusButton.current = true;
  });

  useEffect(() => {
    if (!focusButton.current) {
      return;
    }
    focusButton.current = false;
    buttonRef.current?.focus();
  });

  function close() {
    focusButton.current = true;
    void dialog.close();
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={styles.button}
        aria-label={changing ? t('levelUp.pick.changeLabel', names) : t('levelUp.pick.label', names)}
        onClick={() => {
          setPicks(choice.picked);
          setTooMany(false);
          dialog.open();
        }}
      >
        {changing ? t('levelUp.pick.change') : t('levelUp.pick.button')}
      </button>
      {dialog.isOpen && (
        <FormDialog
          title={t('levelUp.pick.title', names)}
          cancelLabel={t('actions.cancel')}
          submitLabel={t('actions.save')}
          refusal={tooMany ? t('levelUp.pick.tooMany', { max: choice.count }) : null}
          onSubmit={() => {
            if (choicePickCount({ ...choice, picked: [...picks] }, alsoFrom(choice, grantsOf(picking.build, picking.rules.library))).over > 0) {
              setTooMany(true);
              return;
            }
            picking.onPicks(choice, picks);
            close();
          }}
          onCancel={close}
        >
          <ChoiceStep
            choice={{ ...choice, picked: [...picks] }}
            sheet={picking.sheet}
            build={picking.build}
            rules={picking.rules}
            campaignId={picking.campaignId}
            replacing={changing}
            onChange={(next) => {
              setPicks(next);
              setTooMany(false);
            }}
          />
        </FormDialog>
      )}
    </>
  );
}
