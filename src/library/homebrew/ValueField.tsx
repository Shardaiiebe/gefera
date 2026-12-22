import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { DownArrowIcon } from '@/components/icons/icons';
import {
  DIVIDES,
  fieldsUnder,
  VALUE_KINDS,
  VALUE_PREFIX,
  type EffectField,
  type EffectFormIssues,
  type ValueForm,
  type ValuePrefix,
  type WhenForm,
} from '@/domain/effectForm';
import { WHEN } from '@/domain/effects';
import { DialogField } from '@/gear/DialogField';
import { ABILITIES } from '@/rules/abilities';
import { SelectField } from '../SelectField';
import { Check, EnumSelect } from './parts';
import { StepsField, type RegisterEffectField } from './StepsField';
import styles from './effects.module.scss';
import homebrew from './homebrew.module.scss';

const DIVIDE_NAMES = { 1: 'none', 2: 'half', 3: 'third' } as const;

interface ValueFieldProps {
  legend: string;
  // A hint about the whole value.
  describedBy?: string;
  // The fields' prefix, for a second How much in one form.
  prefix?: ValuePrefix;
  form: ValueForm;
  issues: EffectFormIssues;
  register: RegisterEffectField;
  onChange: (form: ValueForm, cleared: readonly EffectField[]) => void;
}

// "How much": a fixed number, a number by level, an ability modifier, the proficiency bonus or the level.
export function ValueField({ legend, describedBy, prefix = VALUE_PREFIX, form, issues, register, onChange }: ValueFieldProps) {
  const { t } = useTranslation();
  const scaled = form.kind === 'level' || form.kind === 'proficiencyBonus';
  const divides = form.kind === 'proficiencyBonus' ? DIVIDES.filter((divide) => divide !== 3) : DIVIDES;

  function change(patch: Partial<ValueForm>, cleared: readonly EffectField[]) {
    onChange({ ...form, ...patch }, cleared);
  }

  return (
    <fieldset className={homebrew.box} aria-describedby={describedBy}>
      <legend className={homebrew.boxLegend}>{legend}</legend>
      <EnumSelect
        label={t('library.homebrew.effects.form.valueKind')}
        value={form.kind}
        options={VALUE_KINDS}
        optionLabel={(kind) => t(`library.homebrew.effects.form.valueKinds.${kind}`)}
        onChange={(kind) => {
          change({ kind, ...(kind === 'proficiencyBonus' && form.divide === 3 ? { divide: 1 } : {}) }, fieldsUnder(issues, prefix));
        }}
      />
      {form.kind === 'fixed' && (
        <DialogField
          label={t('library.homebrew.effects.form.number')}
          value={form.fixed}
          issue={issues[`${prefix}.fixed`]}
          inputMode="numeric"
          inputRef={register(`${prefix}.fixed`)}
          onChange={(fixed) => {
            change({ fixed }, [`${prefix}.fixed`]);
          }}
        />
      )}
      {form.kind === 'perLevel' && (
        <StepsField
          legend={t('library.homebrew.effects.form.byLevel')}
          prefix={`${prefix}.steps`}
          required={`${prefix}.steps`}
          rows={form.steps}
          valueLabel={t('library.homebrew.effects.form.number')}
          numeric
          issues={issues}
          register={register}
          onChange={(steps, cleared) => {
            change({ steps }, cleared);
          }}
        />
      )}
      {form.kind === 'abilityModifier' && (
        <>
          <EnumSelect
            label={t('library.homebrew.form.ability')}
            value={form.ability}
            options={ABILITIES}
            optionLabel={(ability) => t(`abilities.${ability}`)}
            onChange={(ability) => {
              change({ ability }, []);
            }}
          />
          <DialogField
            label={t('library.homebrew.effects.form.plus')}
            value={form.plus}
            issue={issues[`${prefix}.plus`]}
            width="number"
            inputRef={register(`${prefix}.plus`)}
            onChange={(plus) => {
              change({ plus }, [`${prefix}.plus`]);
            }}
          />
        </>
      )}
      {scaled && (
        <>
          <DialogField
            label={t('library.homebrew.effects.form.times')}
            value={form.times}
            issue={issues[`${prefix}.times`]}
            inputMode="numeric"
            inputRef={register(`${prefix}.times`)}
            onChange={(times) => {
              change({ times }, [`${prefix}.times`]);
            }}
          />
          <SelectField
            label={t('library.homebrew.effects.form.divide')}
            value={String(form.divide)}
            choices={divides.map((divide) => ({ value: String(divide), label: t(`library.homebrew.effects.form.divides.${DIVIDE_NAMES[divide]}`) }))}
            issue={issues[`${prefix}.divide`]}
            selectRef={register(`${prefix}.divide`)}
            onChange={(text) => {
              const divide = DIVIDES.find((candidate) => String(candidate) === text);
              if (divide !== undefined) {
                change({ divide }, [`${prefix}.divide`]);
              }
            }}
          />
          {form.divide !== 1 && (
            <Check
              label={t('library.homebrew.effects.form.roundUp')}
              checked={form.roundUp}
              onChange={(roundUp) => {
                change({ roundUp }, []);
              }}
            />
          )}
        </>
      )}
      {(form.kind === 'abilityModifier' || form.kind === 'level') && (
        <DialogField
          label={t('library.homebrew.effects.form.atLeast')}
          value={form.min}
          issue={issues[`${prefix}.min`]}
          inputMode="numeric"
          inputRef={register(`${prefix}.min`)}
          onChange={(min) => {
            change({ min }, [`${prefix}.min`]);
          }}
        />
      )}
    </fieldset>
  );
}

const ROLL_WHEN_CHOICES = ['', ...WHEN.filter((when) => when !== 'always')] as const;

// A roll's bonus may need the holder not to be proficient; an effect that is no roll never is, and a line or a state
// can't check consciousness either.
const WHEN_CHOICES = {
  roll: ROLL_WHEN_CHOICES,
  holder: ROLL_WHEN_CHOICES.filter((when) => when !== 'notProficient'),
  line: ROLL_WHEN_CHOICES.filter((when) => when !== 'notProficient' && when !== 'conscious'),
} as const;

// "Only while": the gear or state of the holder an effect needs. A value no longer offered stays, so an edit keeps it.
export function WhenField({
  value,
  variant,
  onChange,
}: {
  value: WhenForm;
  variant: keyof typeof WHEN_CHOICES;
  onChange: (when: WhenForm) => void;
}) {
  const { t } = useTranslation();
  const offered: readonly WhenForm[] = WHEN_CHOICES[variant];

  return (
    <EnumSelect
      label={t('library.homebrew.effects.form.when')}
      value={value}
      options={offered.includes(value) ? offered : [...offered, value]}
      optionLabel={(when) => t(`library.homebrew.effects.when.${when === '' ? 'always' : when}`)}
      onChange={onChange}
    />
  );
}

// The rare fields of an effect behind a collapsed "More" row.
export function MoreFields({ open, onToggle, children }: { open: boolean; onToggle: () => void; children: ReactNode }) {
  const { t } = useTranslation();
  const moreId = useId();

  return (
    <div className={styles.more}>
      <button type="button" className={styles.toggle} aria-expanded={open} aria-controls={moreId} onClick={onToggle}>
        {t('library.homebrew.form.more')}
        <span className={styles.arrow}>
          <DownArrowIcon />
        </span>
      </button>
      <div id={moreId} className={styles.more} hidden={!open}>
        {children}
      </div>
    </div>
  );
}
