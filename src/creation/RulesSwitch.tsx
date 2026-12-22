import { useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useBackToClose } from '@/hooks/useBackToClose';
import styles from './DraftBuild.module.scss';

interface RulesSwitchProps {
  on: boolean;
  // Turning off clears the race, class and background picks, so it asks first when there are any.
  hasPicks: boolean;
  onChange: (on: boolean) => void;
}

export function RulesSwitch({ on, hasPicks, onChange }: RulesSwitchProps) {
  const { t } = useTranslation();
  const hintId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const focusInput = useRef(false);
  const focusAfterOff = useRef(false);
  const dialog = useBackToClose(() => {
    focusInput.current = true;
  });

  useEffect(() => {
    if (!focusInput.current) {
      return;
    }
    focusInput.current = false;
    inputRef.current?.focus();
  });

  useEffect(() => {
    if (!focusAfterOff.current || on) {
      return;
    }
    focusAfterOff.current = false;
    inputRef.current?.focus();
  }, [on]);

  function close() {
    focusInput.current = true;
    void dialog.close();
  }

  return (
    <div className={styles.group}>
      <label className={styles.switch}>
        <input
          ref={inputRef}
          type="checkbox"
          role="switch"
          checked={on}
          aria-describedby={hintId}
          onChange={(event) => {
            if (!event.target.checked && hasPicks) {
              dialog.open();
              return;
            }
            onChange(event.target.checked);
          }}
        />
        {t('creationRules.switch')}
      </label>
      <p id={hintId} className={styles.muted}>
        {on ? t('creationRules.switchOn') : t('creationRules.switchOff')}
      </p>
      {dialog.isOpen && (
        <ConfirmDialog
          title={t('creationRules.stopTitle')}
          message={t('creationRules.stopMessage')}
          cancelLabel={t('actions.cancel')}
          actions={[
            {
              label: t('creationRules.stop'),
              kind: 'danger',
              onSelect: () => {
                focusAfterOff.current = true;
                close();
                onChange(false);
              },
            },
          ]}
          onCancel={close}
        />
      )}
    </div>
  );
}
