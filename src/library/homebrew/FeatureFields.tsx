import { useTranslation } from 'react-i18next';
import { isLevelled, optionOfOffer, ownerOptions, type FeatureHomebrewForm } from '@/domain/homebrewForm';
import { slugOf } from '@/domain/library';
import { FEATURE_OWNER_TYPES } from '@/domain/pack';
import { DialogField } from '@/gear/DialogField';
import { namedPacks, packName } from '../libraryView';
import { SelectField } from '../SelectField';
import { EnumSelect, withKept, type FieldsProps } from './parts';
import { PickField } from './PickField';
import { ReplacesFields } from './ReplacesFields';
import { RequirementFields } from './RequirementFields';
import styles from './homebrew.module.scss';

export function FeatureFields({ form, issues, library, packId, slug, nameOf, register, onChange }: FieldsProps<FeatureHomebrewForm>) {
  const { t } = useTranslation();
  const packs = namedPacks(library);
  const owners = withKept(
    ownerOptions(library.entries, form.ownerType).map((option) => ({
      value: option.slug,
      label: t('library.homebrew.ownerChoice', { name: option.name, pack: packName(option.packId, packs, t) }),
    })),
    form.owner === '' ? [] : [form.owner],
    (owner) => nameOf(packId, form.ownerType, owner),
  );

  function change(patch: Partial<FeatureHomebrewForm>, cleared?: 'level') {
    onChange({ ...form, ...patch }, cleared);
  }

  return (
    <>
      <EnumSelect
        label={t('library.homebrew.form.ownerType')}
        value={form.ownerType}
        options={FEATURE_OWNER_TYPES}
        optionLabel={(ownerType) => t(`library.homebrew.ownerTypes.${ownerType}`)}
        onChange={(ownerType) => {
          change({ ownerType, owner: ownerOptions(library.entries, ownerType)[0]?.slug ?? '', parent: null }, 'level');
        }}
      />
      {owners.length === 0 ? (
        <p className={styles.none}>{t(`library.homebrew.noOwners.${form.ownerType}`)}</p>
      ) : (
        <SelectField
          label={t('library.homebrew.form.owner')}
          value={form.owner}
          choices={owners}
          onChange={(value) => {
            change({ owner: value, parent: null });
          }}
        />
      )}
      {isLevelled(form.ownerType) && (
        <DialogField
          label={t('library.homebrew.form.level')}
          value={form.level}
          issue={issues.level}
          inputMode="numeric"
          inputRef={register('level')}
          onChange={(level) => {
            change({ level }, 'level');
          }}
        />
      )}
      {form.owner !== '' && (
        <PickField
          label={t('library.homebrew.form.optionOf')}
          name={form.parent === null ? null : nameOf(packId, 'feature', form.parent)}
          picker={{
            library,
            title: t('library.homebrew.pickers.optionOf'),
            types: ['feature'],
            only: optionOfOffer(library.entries, { type: form.ownerType, slug: form.owner }, slug),
          }}
          empty={t('library.homebrew.form.noOtherFeatures')}
          onPick={(entry) => {
            change({ parent: slugOf(entry) });
          }}
          onClear={() => {
            change({ parent: null });
          }}
        />
      )}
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
