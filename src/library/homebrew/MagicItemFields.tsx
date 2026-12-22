import { useTranslation } from 'react-i18next';
import { RecoveryFields } from '@/characters/RecoveryFields';
import type { MagicItemHomebrewForm } from '@/domain/homebrewForm';
import { MAGIC_ITEM_KINDS, RARITIES } from '@/domain/pack';
import { DialogField } from '@/gear/DialogField';
import { GearFields } from '@/gear/GearFields';
import { upperFirst } from '../libraryView';
import { Check, ContainerChecks, EnumSelect, type FieldsProps } from './parts';
import styles from './homebrew.module.scss';

type MagicItemText = 'by' | 'charges' | 'amount' | 'shortRestAmount' | 'weight';

export function MagicItemFields({ form, issues, register, onChange }: FieldsProps<MagicItemHomebrewForm>) {
  const { t } = useTranslation();

  function change(patch: Partial<MagicItemHomebrewForm>, cleared?: MagicItemText) {
    onChange({ ...form, ...patch }, cleared);
  }

  function text(field: MagicItemText, value: string) {
    change({ [field]: value }, field);
  }

  return (
    <>
      <div className={styles.pair}>
        <EnumSelect
          label={t('library.homebrew.form.kind')}
          value={form.kind}
          options={MAGIC_ITEM_KINDS}
          optionLabel={(kind) => upperFirst(t(`library.magicItemKinds.${kind}`))}
          onChange={(kind) => {
            change({ kind });
          }}
        />
        <EnumSelect
          label={t('library.homebrew.form.rarity')}
          value={form.rarity}
          options={RARITIES}
          optionLabel={(rarity) =>
            rarity === 'varies' ? t('library.homebrew.rarityVaries') : upperFirst(t(`library.rarities.${rarity}`))
          }
          onChange={(rarity) => {
            change({ rarity });
          }}
        />
      </div>
      <Check
        label={t('library.homebrew.form.attunement')}
        checked={form.attunement}
        onChange={(attunement) => {
          change({ attunement }, 'by');
        }}
      />
      {form.attunement && (
        <DialogField
          label={t('library.homebrew.form.by')}
          value={form.by}
          issue={issues.by}
          inputRef={register('by')}
          onChange={(value) => {
            text('by', value);
          }}
        />
      )}
      <DialogField
        label={t('library.homebrew.form.charges')}
        value={form.charges}
        issue={issues.charges}
        inputMode="numeric"
        inputRef={register('charges')}
        onChange={(value) => {
          text('charges', value);
        }}
      />
      {form.charges.trim() !== '' && (
        <RecoveryFields
          legend={t('library.homebrew.form.recovery')}
          form={form}
          issues={issues}
          amountRef={register('amount')}
          shortRestRef={register('shortRestAmount')}
          onChange={change}
          onChangeText={text}
        />
      )}
      <DialogField
        label={t('library.homebrew.form.weight')}
        value={form.weight}
        issue={issues.weight}
        inputMode="decimal"
        inputRef={register('weight')}
        onChange={(value) => {
          text('weight', value);
        }}
      />
      <ContainerChecks isContainer={form.isContainer} contentsWeightless={form.contentsWeightless} onChange={change} />
      <GearFields
        form={form.gear}
        issues={issues}
        register={register}
        onChange={(gear, cleared) => {
          onChange({ ...form, gear }, cleared);
        }}
      />
    </>
  );
}
