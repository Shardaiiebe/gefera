import { useTranslation } from 'react-i18next';
import type { FeatHomebrewForm } from '@/domain/homebrewForm';
import { DialogField } from '@/gear/DialogField';
import { Check, type FieldsProps } from './parts';
import { ReplacesFields } from './ReplacesFields';
import { RequirementFields } from './RequirementFields';

export function FeatFields({ form, issues, library, packId, nameOf, register, onChange }: FieldsProps<FeatHomebrewForm>) {
  const { t } = useTranslation();

  return (
    <>
      <DialogField
        label={t('library.homebrew.form.prerequisite')}
        value={form.prerequisite}
        issue={issues.prerequisite}
        inputRef={register('prerequisite')}
        onChange={(prerequisite) => {
          onChange({ ...form, prerequisite }, 'prerequisite');
        }}
      />
      <RequirementFields
        form={form.requires}
        issues={issues}
        library={library}
        packId={packId}
        nameOf={nameOf}
        register={register}
        onChange={(requires, cleared) => {
          onChange({ ...form, requires }, cleared);
        }}
      />
      <Check
        label={t('library.homebrew.form.repeatable')}
        checked={form.repeatable}
        onChange={(repeatable) => {
          onChange({ ...form, repeatable });
        }}
      />
      <ReplacesFields
        rows={form.replaces}
        issues={issues}
        register={register}
        onChange={(replaces, cleared) => {
          onChange({ ...form, replaces }, cleared);
        }}
      />
    </>
  );
}
