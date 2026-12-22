import { useTranslation } from 'react-i18next';
import { RecoveryFields } from '@/characters/RecoveryFields';
import {
  castsOf,
  recoveryIssuesUnder,
  recoveryField,
  type EffectField,
  type EffectFormIssues,
  type FreeCastsForm,
  type FreeCastsPrefix,
} from '@/domain/effectForm';
import type { RegisterEffectField } from './StepsField';
import { ValueField } from './ValueField';

interface FreeCastsFieldsProps {
  prefix: FreeCastsPrefix;
  form: FreeCastsForm;
  issues: EffectFormIssues;
  register: RegisterEffectField;
  onChange: (patch: Partial<FreeCastsForm>, cleared: readonly EffectField[]) => void;
}

// How many free casts, and when they come back: a spells effect's row and a spell choice share it.
export function FreeCastsFields({ prefix, form, issues, register, onChange }: FreeCastsFieldsProps) {
  const { t } = useTranslation();
  const amountField = recoveryField(prefix, 'amount');
  const shortRestField = recoveryField(prefix, 'shortRestAmount');

  return (
    <>
      <ValueField
        legend={t('library.homebrew.effects.form.castsCount')}
        prefix={castsOf(prefix)}
        form={form.casts}
        issues={issues}
        register={register}
        onChange={(casts, cleared) => {
          onChange({ casts }, cleared);
        }}
      />
      <RecoveryFields
        legend={t('library.homebrew.effects.form.freeCastsBack')}
        form={form.recovery}
        issues={recoveryIssuesUnder(issues, prefix)}
        amountRef={register(amountField)}
        shortRestRef={register(shortRestField)}
        onChange={(patch) => {
          onChange({ recovery: { ...form.recovery, ...patch } }, [amountField, shortRestField]);
        }}
        onChangeText={(field, value) => {
          onChange({ recovery: { ...form.recovery, [field]: value } }, [recoveryField(prefix, field)]);
        }}
      />
    </>
  );
}
