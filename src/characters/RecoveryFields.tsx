import type { Ref } from 'react';
import { useTranslation } from 'react-i18next';
import {
  RECOVER_AMOUNT_KINDS,
  RECOVERY_EVENTS,
  type RecoveryForm,
  type RecoveryFormIssues,
  type RecoveryFormTextField,
} from '@/domain/resourceInput';
import { DialogField } from '@/gear/DialogField';
import { ChoiceField } from './ChoiceField';
import styles from './RecoveryFields.module.scss';

interface RecoveryFieldsProps {
  legend: string;
  form: RecoveryForm;
  issues: RecoveryFormIssues;
  amountRef: Ref<HTMLInputElement>;
  shortRestRef: Ref<HTMLInputElement>;
  onChange: (patch: Partial<RecoveryForm>) => void;
  onChangeText: (field: RecoveryFormTextField, value: string) => void;
}

export function RecoveryFields({
  legend,
  form,
  issues,
  amountRef,
  shortRestRef,
  onChange,
  onChangeText,
}: RecoveryFieldsProps) {
  const { t } = useTranslation();

  return (
    <>
      <ChoiceField
        legend={legend}
        choices={RECOVERY_EVENTS}
        selected={form.on}
        label={(on) => t(`resources.on.${on}`)}
        onSelect={(on) => {
          onChange({ on });
        }}
      />
      {form.on !== 'manual' && (
        <ChoiceField
          legend={t('resources.howMuch')}
          choices={RECOVER_AMOUNT_KINDS}
          selected={form.amountKind}
          label={(kind) => t(`resources.amounts.${kind}`)}
          onSelect={(amountKind) => {
            onChange({ amountKind });
          }}
        />
      )}
      {form.on !== 'manual' && form.amountKind === 'fixed' && (
        <DialogField
          label={t('resources.form.fixedAmount')}
          value={form.amount}
          issue={issues.amount}
          inputMode="numeric"
          inputRef={amountRef}
          onChange={(value) => {
            onChangeText('amount', value);
          }}
        />
      )}
      {form.on === 'longRest' && (
        <label className={styles.check}>
          <input
            type="checkbox"
            checked={form.alsoShortRest}
            onChange={(event) => {
              onChange({ alsoShortRest: event.target.checked });
            }}
          />
          {t('resources.form.alsoShortRest')}
        </label>
      )}
      {form.on === 'longRest' && form.alsoShortRest && (
        <DialogField
          label={t('resources.form.shortRestAmount')}
          value={form.shortRestAmount}
          issue={issues.shortRestAmount}
          inputMode="numeric"
          inputRef={shortRestRef}
          onChange={(value) => {
            onChangeText('shortRestAmount', value);
          }}
        />
      )}
    </>
  );
}
