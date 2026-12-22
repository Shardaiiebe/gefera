import { useEffect, useId, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { FormDialog } from '@/components/FormDialog';
import { useBackToClose } from '@/hooks/useBackToClose';
import { CONDITIONS, withCondition, type Condition } from '@/rules/conditions';
import { conditionName, EXHAUSTION_LEVELS, exhaustionOptionText, parseExhaustion } from './conditionsView';
import styles from './ConditionsButton.module.scss';

export interface ConditionsForm {
  conditions: Condition[];
  // Null for party members and allies, who have no exhaustion.
  exhaustion: number | null;
}

interface ConditionsButtonProps {
  className: string | undefined;
  name: string;
  value: ConditionsForm;
  buttonRef: RefObject<HTMLButtonElement | null>;
  onSave: (form: ConditionsForm) => void;
}

export function ConditionsButton({ className, name, value, buttonRef, onSave }: ConditionsButtonProps) {
  const { t } = useTranslation();
  const returnFocus = useRef(false);
  const dialog = useBackToClose(() => {
    returnFocus.current = true;
  });

  useEffect(() => {
    if (!returnFocus.current) {
      return;
    }
    returnFocus.current = false;
    buttonRef.current?.focus();
  });

  async function close() {
    returnFocus.current = true;
    await dialog.close();
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={className}
        onClick={() => {
          dialog.open();
        }}
      >
        {t('conditions.edit')}
      </button>
      {dialog.isOpen && (
        <ConditionsDialog
          name={name}
          initial={value}
          onCancel={() => {
            void close();
          }}
          onSave={(form) => {
            void close();
            onSave(form);
          }}
        />
      )}
    </>
  );
}

interface ConditionsDialogProps {
  name: string;
  initial: ConditionsForm;
  onCancel: () => void;
  onSave: (form: ConditionsForm) => void;
}

function ConditionsDialog({ name, initial, onCancel, onSave }: ConditionsDialogProps) {
  const { t } = useTranslation();
  const [form, setForm] = useState<ConditionsForm>(initial);
  const exhaustionId = useId();
  const { exhaustion } = form;

  return (
    <FormDialog
      title={t('conditions.dialogTitle', { name })}
      cancelLabel={t('actions.cancel')}
      submitLabel={t('actions.save')}
      onSubmit={() => {
        onSave(form);
      }}
      onCancel={onCancel}
    >
      <fieldset className={styles.choices}>
        <legend className={styles.legend}>{t('conditions.title')}</legend>
        <div className={styles.grid}>
          {CONDITIONS.map((condition) => (
            <label key={condition} className={styles.check}>
              <input
                type="checkbox"
                checked={form.conditions.includes(condition)}
                onChange={(event) => {
                  const on = event.target.checked;
                  setForm((current) => ({ ...current, conditions: withCondition(current.conditions, condition, on) }));
                }}
              />
              {conditionName(condition, t)}
            </label>
          ))}
        </div>
      </fieldset>
      {exhaustion !== null && (
        <div className={styles.field}>
          <label htmlFor={exhaustionId} className={styles.label}>
            {t('conditions.exhaustion')}
          </label>
          <select
            id={exhaustionId}
            className={styles.select}
            value={String(exhaustion)}
            onChange={(event) => {
              const level = parseExhaustion(event.target.value);
              if (level !== null) {
                setForm((current) => ({ ...current, exhaustion: level }));
              }
            }}
          >
            {EXHAUSTION_LEVELS.map((level) => (
              <option key={level} value={String(level)}>
                {exhaustionOptionText(level, t)}
              </option>
            ))}
          </select>
        </div>
      )}
    </FormDialog>
  );
}
