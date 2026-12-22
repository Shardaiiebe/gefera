import { useTranslation } from 'react-i18next';
import { ARMOR_CLASSES, SIZES } from '@/domain/effects';
import {
  hasIssue,
  REQUIREMENT_FIELDS,
  requirementFilled,
  type HomebrewField,
  type HomebrewFormIssues,
  type RequirementForm,
} from '@/domain/homebrewForm';
import { REQUIREMENT_LISTS_MAX } from '@/domain/packSchema';
import { DialogField } from '@/gear/DialogField';
import type { Library } from '@/platform/storage/packs';
import { ABILITIES } from '@/rules/abilities';
import type { NameLookup } from '../libraryView';
import { Check, EnumSelect, FoldingBox, toggled, type Cleared, type RegisterField } from './parts';
import { PickList } from './PickList';
import styles from './homebrew.module.scss';

interface RequirementFieldsProps {
  form: RequirementForm;
  issues: HomebrewFormIssues;
  library: Library;
  packId: string;
  nameOf: NameLookup;
  register: RegisterField;
  onChange: (form: RequirementForm, cleared?: Cleared) => void;
}

const ARMOR_CHOICES = ['', ...ARMOR_CLASSES] as const;

export function RequirementFields({ form, issues, library, packId, nameOf, register, onChange }: RequirementFieldsProps) {
  const { t } = useTranslation();

  function change(patch: Partial<RequirementForm>, cleared?: Cleared) {
    onChange({ ...form, ...patch }, cleared);
  }

  function scores(key: 'abilities' | 'anyAbility', prefix: 'requiresAll' | 'requiresAny', legend: string) {
    return (
      <fieldset className={styles.group}>
        <legend className={styles.legend}>{legend}</legend>
        <div className={styles.pair}>
          {ABILITIES.map((ability) => {
            const field: HomebrewField = `${prefix}.${ability}`;
            return (
              <DialogField
                key={ability}
                label={t(`abilities.${ability}`)}
                value={form[key][ability]}
                issue={issues[field]}
                inputMode="numeric"
                inputRef={register(field)}
                onChange={(value) => {
                  change(
                    { [key]: { ...form[key], [ability]: value } },
                    key === 'anyAbility' ? ABILITIES.map((each) => `requiresAny.${each}` as const) : field,
                  );
                }}
              />
            );
          })}
        </div>
      </fieldset>
    );
  }

  return (
    <FoldingBox title={t('library.homebrew.form.requirements')} refused={hasIssue(issues, REQUIREMENT_FIELDS)} filled={requirementFilled(form)}>
      <p className={styles.none}>{t('library.homebrew.form.requirementsHint')}</p>
      <DialogField
        label={t('library.homebrew.form.requiredLevel')}
        value={form.level}
        issue={issues.requiresLevel}
        inputMode="numeric"
        inputRef={register('requiresLevel')}
        onChange={(level) => {
          change({ level }, 'requiresLevel');
        }}
      />
      {scores('abilities', 'requiresAll', t('library.homebrew.form.allScores'))}
      {scores('anyAbility', 'requiresAny', t('library.homebrew.form.anyScore'))}
      <EnumSelect
        label={t('library.homebrew.form.armor')}
        value={form.armor}
        options={ARMOR_CHOICES}
        optionLabel={(armor) => (armor === '' ? t('library.homebrew.form.noArmor') : t(`equipment.armor.categories.${armor}`))}
        onChange={(armor) => {
          change({ armor });
        }}
      />
      <Check
        label={t('library.homebrew.form.spellcaster')}
        checked={form.spellcaster}
        onChange={(spellcaster) => {
          change({ spellcaster });
        }}
      />
      <fieldset className={styles.group}>
        <legend className={styles.legend}>{t('library.homebrew.form.origin')}</legend>
        <p className={styles.none}>{t('library.homebrew.form.originHint')}</p>
        <PickList
          legend={t('library.homebrew.form.races')}
          addLabel={t('library.homebrew.pickers.race')}
          slugs={form.races}
          max={REQUIREMENT_LISTS_MAX}
          picker={{ library, title: t('library.homebrew.pickers.race'), types: ['race', 'subrace'] }}
          nameOf={(slug) => nameOf.found(packId, 'race', slug) ?? nameOf(packId, 'subrace', slug)}
          onChange={(races) => {
            change({ races });
          }}
        />
        <fieldset className={styles.group}>
          <legend className={styles.legend}>{t('library.homebrew.form.sizes')}</legend>
          {SIZES.map((size) => (
            <Check
              key={size}
              label={t(`sizes.${size}`)}
              checked={form.sizes.includes(size)}
              onChange={(checked) => {
                change({ sizes: toggled(form.sizes, size, checked, SIZES) });
              }}
            />
          ))}
        </fieldset>
      </fieldset>
      <PickList
        legend={t('library.homebrew.form.requiredFeatures')}
        addLabel={t('library.homebrew.pickers.requiredFeature')}
        slugs={form.features}
        max={REQUIREMENT_LISTS_MAX}
        picker={{ library, title: t('library.homebrew.pickers.requiredFeature'), types: ['feature'] }}
        nameOf={(slug) => nameOf(packId, 'feature', slug)}
        onChange={(features) => {
          change({ features });
        }}
      />
      <PickList
        legend={t('library.homebrew.form.requiredSpells')}
        addLabel={t('library.homebrew.pickers.spell')}
        slugs={form.spells}
        max={REQUIREMENT_LISTS_MAX}
        picker={{ library, title: t('library.homebrew.pickers.spell'), types: ['spell'] }}
        nameOf={(slug) => nameOf(packId, 'spell', slug)}
        onChange={(spells) => {
          change({ spells });
        }}
      />
      <DialogField
        label={t('library.homebrew.form.requiredText')}
        value={form.text}
        issue={issues.requiresText}
        inputRef={register('requiresText')}
        onChange={(text) => {
          change({ text }, 'requiresText');
        }}
      />
    </FoldingBox>
  );
}
