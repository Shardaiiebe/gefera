import { useTranslation } from 'react-i18next';
import { SPELLCASTING_FACTORS } from '@/domain/effects';
import {
  hasIssue,
  LEARNS,
  LEVEL_CHOICES,
  ownerOptions,
  spellcastingFields,
  spellcastingFilled,
  type SpellcastingForm,
} from '@/domain/homebrewForm';
import { SPELL_SCHOOLS } from '@/domain/pack';
import { DialogField } from '@/gear/DialogField';
import { ABILITIES } from '@/rules/abilities';
import { upperFirst } from '../libraryView';
import { SelectField } from '../SelectField';
import { Check, CheckGroup, EnumSelect, FoldingBox, MoreFields, withKept, type Cleared, type FieldsProps } from './parts';
import { StepsField } from './StepsField';
import styles from './homebrew.module.scss';

const CASTING_ABILITIES = ['', ...ABILITIES] as const;

interface SpellcastingFieldsProps extends Pick<FieldsProps<never>, 'issues' | 'library' | 'packId' | 'nameOf' | 'register'> {
  form: SpellcastingForm;
  // A class picks its caster type and start; a subclass always casts as a third caster from level 3.
  variant: 'class' | 'subclass';
  // The class whose list "own" stands for, left out of the other lists offered.
  ownSlug: string | null;
  onChange: (form: SpellcastingForm, cleared?: Cleared) => void;
}

export function SpellcastingFields({ form, variant, ownSlug, issues, library, packId, nameOf, register, onChange }: SpellcastingFieldsProps) {
  const { t } = useTranslation();
  const lists = withKept(
    ownerOptions(library.entries, 'class')
      .filter((option) => option.slug !== ownSlug)
      .map((option) => ({ value: option.slug, label: option.name })),
    form.list === null ? [] : [form.list],
    (slug) => nameOf(packId, 'class', slug),
  );

  function change(patch: Partial<SpellcastingForm>, cleared?: Cleared) {
    onChange({ ...form, ...patch }, cleared);
  }

  return (
    <FoldingBox
      title={t('library.homebrew.form.spellcasting')}
      refused={hasIssue(issues, spellcastingFields(form))}
      filled={spellcastingFilled(form)}
    >
      <EnumSelect
        label={t('library.homebrew.form.castingAbility')}
        value={form.ability}
        options={CASTING_ABILITIES}
        optionLabel={(ability) => (ability === '' ? t('library.homebrew.form.noCasting') : t(`abilities.${ability}`))}
        onChange={(ability) => {
          change({ ability });
        }}
      />
      {form.ability !== '' && (
        <>
          {variant === 'class' ? (
            <div className={styles.pair}>
              <EnumSelect
                label={t('library.homebrew.form.factor')}
                value={form.factor}
                options={SPELLCASTING_FACTORS}
                optionLabel={(factor) => t(`library.homebrew.factors.${factor}`)}
                onChange={(factor) => {
                  change({ factor });
                }}
              />
              <DialogField
                label={t('library.homebrew.form.startsAt')}
                value={form.startsAt}
                issue={issues.startsAt}
                inputMode="numeric"
                inputRef={register('startsAt')}
                onChange={(startsAt) => {
                  change({ startsAt }, 'startsAt');
                }}
              />
            </div>
          ) : (
            <p className={styles.none}>{t('library.homebrew.form.thirdCaster')}</p>
          )}
          <SelectField
            label={t('library.homebrew.form.spellList')}
            value={form.list ?? ''}
            choices={[{ value: '', label: t(variant === 'class' ? 'library.homebrew.form.ownList' : 'library.homebrew.form.classList') }, ...lists]}
            onChange={(list) => {
              change({ list: list === '' ? null : list });
            }}
          />
          <StepsField
            legend={t('library.homebrew.form.cantrips')}
            prefix="cantrips"
            hint={t('library.homebrew.form.stepsHint')}
            valueLabel={t('library.homebrew.form.stepValue')}
            numeric
            rows={form.cantrips}
            issues={issues}
            register={register}
            onChange={(cantrips, cleared) => {
              change({ cantrips }, cleared);
            }}
          />
          <EnumSelect
            label={t('library.homebrew.form.learns')}
            value={form.learns}
            options={LEARNS}
            optionLabel={(learns) => t(`library.homebrew.learnsKinds.${learns}`)}
            onChange={(learns) => {
              change({ learns }, ['bookStart', 'known']);
            }}
          />
          {form.learns === 'known' && (
            <StepsField
              legend={t('library.homebrew.form.knownSpells')}
              prefix="known"
              required="known"
              hint={t('library.homebrew.form.stepsHint')}
              valueLabel={t('library.homebrew.form.stepValue')}
              numeric
              rows={form.known}
              issues={issues}
              register={register}
              onChange={(known, cleared) => {
                change({ known }, cleared);
              }}
            />
          )}
          <Check
            label={t('library.homebrew.form.ritualCasting')}
            checked={form.ritual}
            onChange={(ritual) => {
              change({ ritual });
            }}
          />
          <DialogField
            label={t('library.homebrew.form.castingFocus')}
            value={form.focus}
            issue={issues.castingFocus}
            inputRef={register('castingFocus')}
            onChange={(focus) => {
              change({ focus }, 'castingFocus');
            }}
          />
          <MoreFields refused={issues.bookStart !== undefined || issues.bookPerLevel !== undefined}>
            <div className={styles.pair}>
              <DialogField
                label={t('library.homebrew.form.bookStart')}
                value={form.bookStart}
                issue={issues.bookStart}
                inputMode="numeric"
                inputRef={register('bookStart')}
                onChange={(bookStart) => {
                  change({ bookStart }, ['bookStart', 'bookPerLevel']);
                }}
              />
              <DialogField
                label={t('library.homebrew.form.bookPerLevel')}
                value={form.bookPerLevel}
                issue={issues.bookPerLevel}
                inputMode="numeric"
                inputRef={register('bookPerLevel')}
                onChange={(bookPerLevel) => {
                  change({ bookPerLevel }, ['bookStart', 'bookPerLevel']);
                }}
              />
            </div>
            <CheckGroup
              legend={t('library.homebrew.form.schools')}
              values={form.schools}
              options={SPELL_SCHOOLS}
              optionLabel={(school) => upperFirst(t(`library.schools.${school}`))}
              onChange={(schools) => {
                change({ schools });
              }}
            />
            {form.schools.length > 0 && (
              <CheckGroup
                legend={t('library.homebrew.form.anySchoolAt')}
                values={form.anySchoolAt}
                options={LEVEL_CHOICES}
                optionLabel={String}
                onChange={(anySchoolAt) => {
                  change({ anySchoolAt });
                }}
              />
            )}
          </MoreFields>
        </>
      )}
    </FoldingBox>
  );
}
