import { useTranslation } from 'react-i18next';
import type { LanguageHomebrewForm } from '@/domain/homebrewForm';
import { LANGUAGE_KINDS } from '@/domain/pack';
import { DialogField } from '@/gear/DialogField';
import { EnumSelect, type FieldsProps } from './parts';

export function LanguageFields({ form, issues, register, onChange }: FieldsProps<LanguageHomebrewForm>) {
  const { t } = useTranslation();

  return (
    <>
      <EnumSelect
        label={t('library.homebrew.form.kind')}
        value={form.kind}
        options={LANGUAGE_KINDS}
        optionLabel={(kind) => t(`library.summary.languageKinds.${kind}`)}
        onChange={(kind) => {
          onChange({ ...form, kind });
        }}
      />
      <DialogField
        label={t('library.homebrew.form.script')}
        value={form.script}
        issue={issues.script}
        inputRef={register('script')}
        onChange={(script) => {
          onChange({ ...form, script }, 'script');
        }}
      />
      <DialogField
        label={t('library.homebrew.form.speakers')}
        value={form.speakers}
        issue={issues.speakers}
        inputRef={register('speakers')}
        onChange={(speakers) => {
          onChange({ ...form, speakers }, 'speakers');
        }}
      />
    </>
  );
}
