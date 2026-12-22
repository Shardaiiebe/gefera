import { useTranslation } from 'react-i18next';
import { COINS, type Coin } from '@/domain/coins';
import type { HomebrewFormIssues, ItemHomebrewForm, ToolHomebrewForm } from '@/domain/homebrewForm';
import { FOCUS_KINDS, ITEM_CATEGORIES } from '@/domain/pack';
import { DialogField } from '@/gear/DialogField';
import { GearFields } from '@/gear/GearFields';
import { ContainerChecks, EnumSelect, type FieldsProps, type RegisterField } from './parts';
import styles from './homebrew.module.scss';

const FOCUS_CHOICES = ['', ...FOCUS_KINDS] as const;

// Weight, then value and coin side by side, shared with tools.
export function WeightAndValue({
  form,
  issues,
  register,
  onChange,
}: {
  form: Pick<ItemHomebrewForm | ToolHomebrewForm, 'weight' | 'valueAmount' | 'valueCoin'>;
  issues: HomebrewFormIssues;
  register: RegisterField;
  onChange: (patch: { weight?: string; valueAmount?: string; valueCoin?: Coin }, cleared?: 'weight' | 'valueAmount') => void;
}) {
  const { t } = useTranslation();

  return (
    <>
      <DialogField
        label={t('library.homebrew.form.weight')}
        value={form.weight}
        issue={issues.weight}
        inputMode="decimal"
        inputRef={register('weight')}
        onChange={(weight) => {
          onChange({ weight }, 'weight');
        }}
      />
      <div className={styles.pair}>
        <DialogField
          label={t('library.homebrew.form.value')}
          value={form.valueAmount}
          issue={issues.valueAmount}
          inputMode="numeric"
          inputRef={register('valueAmount')}
          onChange={(valueAmount) => {
            onChange({ valueAmount }, 'valueAmount');
          }}
        />
        <EnumSelect
          label={t('library.homebrew.form.coin')}
          value={form.valueCoin}
          options={COINS}
          optionLabel={(coin) => t(`gear.coinNames.${coin}`)}
          onChange={(valueCoin) => {
            onChange({ valueCoin }, 'valueAmount');
          }}
        />
      </div>
    </>
  );
}

export function ItemFields({ form, issues, register, onChange }: FieldsProps<ItemHomebrewForm>) {
  const { t } = useTranslation();

  function change(patch: Partial<ItemHomebrewForm>, cleared?: 'weight' | 'valueAmount' | 'bundle') {
    onChange({ ...form, ...patch }, cleared);
  }

  return (
    <>
      <EnumSelect
        label={t('library.homebrew.form.category')}
        value={form.category}
        options={ITEM_CATEGORIES}
        optionLabel={(category) => t(`library.itemCategories.${category}`)}
        onChange={(category) => {
          change({ category });
        }}
      />
      {form.category === 'focus' && (
        <EnumSelect
          label={t('library.homebrew.form.focus')}
          value={form.focus}
          options={FOCUS_CHOICES}
          optionLabel={(focus) => (focus === '' ? t('library.homebrew.form.noFocus') : t(`library.homebrew.focusKinds.${focus}`))}
          onChange={(focus) => {
            change({ focus });
          }}
        />
      )}
      <WeightAndValue form={form} issues={issues} register={register} onChange={change} />
      <DialogField
        label={t('library.homebrew.form.bundle')}
        value={form.bundle}
        issue={issues.bundle}
        inputMode="numeric"
        inputRef={register('bundle')}
        onChange={(bundle) => {
          change({ bundle }, 'bundle');
        }}
      />
      <ContainerChecks
        isContainer={form.isContainer}
        contentsWeightless={form.contentsWeightless}
        onChange={(patch) => {
          change(patch, 'bundle');
        }}
      />
      <GearFields
        form={form.gear}
        issues={issues}
        register={register}
        onChange={(gear, cleared) => {
          const ticked = gear.weapon.on !== form.gear.weapon.on || gear.armor.on !== form.gear.armor.on;
          onChange({ ...form, gear }, ticked ? (cleared === undefined ? 'effects' : [cleared, 'effects']) : cleared);
        }}
      />
    </>
  );
}
