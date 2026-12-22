import { useTranslation } from 'react-i18next';
import { SIZES, type Size } from '@/domain/effects';
import type { RaceHomebrewForm } from '@/domain/homebrewForm';
import { EnumSelect, type FieldsProps } from './parts';

const SIZE_CHOICES = [...SIZES, ''] as const;

export function SizeSelect({ value, none, onChange }: { value: Size | ''; none: string; onChange: (size: Size | '') => void }) {
  const { t } = useTranslation();

  return (
    <EnumSelect
      label={t('library.homebrew.form.size')}
      value={value}
      options={SIZE_CHOICES}
      optionLabel={(size) => (size === '' ? none : t(`sizes.${size}`))}
      onChange={onChange}
    />
  );
}

export function RaceFields({ form, onChange }: FieldsProps<RaceHomebrewForm>) {
  const { t } = useTranslation();

  return (
    <SizeSelect
      value={form.size}
      none={t('library.homebrew.form.playerPicks')}
      onChange={(size) => {
        onChange({ ...form, size });
      }}
    />
  );
}
