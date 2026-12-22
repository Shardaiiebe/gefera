import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ownerOptions, shiftedLine, spellLineFields, type SpellHomebrewForm } from '@/domain/homebrewForm';
import { SPELL_SCHOOLS } from '@/domain/pack';
import { SPELL_LEVEL_CHOICES } from '@/domain/spellInput';
import { DialogField } from '@/gear/DialogField';
import { upperFirst } from '../libraryView';
import { SelectField } from '../SelectField';
import { Check, EnumSelect, toggled, withKept, type Cleared, type FieldsProps } from './parts';
import { SpellLineFields } from './SpellLineFields';
import { SummonsFields } from './SummonsFields';
import styles from './homebrew.module.scss';

type SpellText = 'castingTime' | 'range' | 'duration' | 'material';

export function SpellFields({ form, issues, library, packId, nameOf, register, onChange }: FieldsProps<SpellHomebrewForm>) {
  const { t } = useTranslation();
  const [rowsDropped, setRowsDropped] = useState(false);
  const classes = withKept(
    ownerOptions(library.entries, 'class').map((option) => ({ value: option.slug, label: option.name })),
    form.classes,
    (slug) => nameOf(packId, 'class', slug),
  );

  function change(patch: Partial<SpellHomebrewForm>, cleared?: Cleared) {
    onChange({ ...form, ...patch }, cleared);
  }

  const text = (field: SpellText) => (
    <DialogField
      label={t(`library.homebrew.form.${field}`)}
      value={form[field]}
      issue={issues[field]}
      inputRef={register(field)}
      onChange={(value) => {
        change({ [field]: value }, field);
      }}
    />
  );

  return (
    <>
      <div className={styles.pair}>
        <SelectField
          label={t('library.homebrew.form.level')}
          value={String(form.level)}
          issue={issues.level}
          selectRef={register('level')}
          choices={SPELL_LEVEL_CHOICES.map((level) => ({
            value: String(level),
            label: level === 0 ? t('spells.form.cantrip') : t('spells.level', { level }),
          }))}
          onChange={(value) => {
            const level = Number(value);
            const shifted = shiftedLine(form.line, form.level, level);
            setRowsDropped(shifted.dropped);
            change({ level, line: shifted.line }, ['level', ...spellLineFields(form.line)]);
          }}
        />
        <EnumSelect
          label={t('library.homebrew.form.school')}
          value={form.school}
          options={SPELL_SCHOOLS}
          optionLabel={(school) => upperFirst(t(`library.schools.${school}`))}
          onChange={(school) => {
            change({ school });
          }}
        />
      </div>
      {text('castingTime')}
      {text('range')}
      {text('duration')}
      <Check
        label={t('library.homebrew.form.verbal')}
        checked={form.verbal}
        onChange={(verbal) => {
          change({ verbal });
        }}
      />
      <Check
        label={t('library.homebrew.form.somatic')}
        checked={form.somatic}
        onChange={(somatic) => {
          change({ somatic });
        }}
      />
      {text('material')}
      <Check
        label={t('library.homebrew.form.concentration')}
        checked={form.concentration}
        onChange={(concentration) => {
          change({ concentration });
        }}
      />
      <Check
        label={t('library.homebrew.form.ritual')}
        checked={form.ritual}
        onChange={(ritual) => {
          change({ ritual });
        }}
      />
      <fieldset className={styles.group}>
        <legend className={styles.legend}>{t('library.homebrew.form.classes')}</legend>
        {classes.length === 0 ? (
          <p className={styles.none}>{t('library.homebrew.noOwners.class')}</p>
        ) : (
          classes.map((choice) => (
            <Check
              key={choice.value}
              label={choice.label}
              checked={form.classes.includes(choice.value)}
              onChange={(checked) => {
                change({
                  classes: toggled(
                    form.classes,
                    choice.value,
                    checked,
                    classes.map((option) => option.value),
                  ),
                });
              }}
            />
          ))
        )}
      </fieldset>
      <SpellLineFields
        line={form.line}
        level={form.level}
        issues={issues}
        register={register}
        onChange={(line, cleared) => {
          change({ line }, cleared);
        }}
      />
      <p role="status" className={styles.none}>
        {rowsDropped && t('library.homebrew.spellLine.rowsDropped')}
      </p>
      <SummonsFields
        form={form.summons}
        issues={issues}
        library={library}
        packId={packId}
        nameOf={nameOf}
        register={register}
        onChange={(summons, cleared) => {
          change({ summons }, cleared);
        }}
      />
    </>
  );
}
