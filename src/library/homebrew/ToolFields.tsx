import { useTranslation } from 'react-i18next';
import type { ToolHomebrewForm } from '@/domain/homebrewForm';
import { TOOL_CATEGORIES } from '@/domain/pack';
import { ABILITIES } from '@/rules/abilities';
import { WeightAndValue } from './ItemFields';
import { EnumSelect, type FieldsProps } from './parts';

const ABILITY_CHOICES = ['', ...ABILITIES] as const;

export function ToolFields({ form, issues, register, onChange }: FieldsProps<ToolHomebrewForm>) {
  const { t } = useTranslation();

  function change(patch: Partial<ToolHomebrewForm>, cleared?: 'weight' | 'valueAmount') {
    onChange({ ...form, ...patch }, cleared);
  }

  return (
    <>
      <EnumSelect
        label={t('library.homebrew.form.category')}
        value={form.category}
        options={TOOL_CATEGORIES}
        optionLabel={(category) => t(`library.toolCategories.${category}`)}
        onChange={(category) => {
          change({ category });
        }}
      />
      <EnumSelect
        label={t('library.homebrew.form.ability')}
        value={form.ability}
        options={ABILITY_CHOICES}
        optionLabel={(ability) => (ability === '' ? t('library.homebrew.form.noAbility') : t(`abilities.${ability}`))}
        onChange={(ability) => {
          change({ ability });
        }}
      />
      <WeightAndValue form={form} issues={issues} register={register} onChange={change} />
    </>
  );
}
