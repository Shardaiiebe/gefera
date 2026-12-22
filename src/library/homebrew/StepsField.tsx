import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { FieldMessage } from '@/characters/FieldMessage';
import type { FieldIssue } from '@/domain/characterInput';
import type { EffectField } from '@/domain/effectForm';
import { blankLevelStep, LEVEL_STEPS_MAX, type LevelStepForm } from '@/domain/homebrewForm';
import { DialogField } from '@/gear/DialogField';
import { SelectField, type Choice } from '../SelectField';
import { AddButton, useFocusAfter } from './parts';
import styles from './effects.module.scss';
import homebrew from './homebrew.module.scss';

export type RegisterEffectField = (field: EffectField) => (element: HTMLElement | null) => void;

type RowFields<P extends string> = `${P}.${string}.level` | `${P}.${string}.value`;

interface StepsFieldProps<P extends string, F extends string> {
  legend: string;
  prefix: P;
  // A list that needs a row: the field its refusal goes on, which Add level takes focus for. Its last row has no Remove.
  required?: F;
  hint?: string;
  rows: readonly LevelStepForm[];
  valueLabel: string;
  numeric: boolean;
  // A value picked from these in place of typed, a new row starting on the first.
  choices?: readonly Choice[];
  issues: Partial<Record<NoInfer<F> | RowFields<NoInfer<P>>, FieldIssue>>;
  register: (field: NoInfer<F> | RowFields<NoInfer<P>>) => (element: HTMLElement | null) => void;
  onChange: (rows: LevelStepForm[], cleared: readonly (NoInfer<F> | RowFields<NoInfer<P>>)[]) => void;
}

// "From level N: value" rows, which the form turns into a table of every level.
export function StepsField<P extends string, F extends string = never>({
  legend,
  prefix,
  required,
  hint,
  rows,
  valueLabel,
  numeric,
  choices,
  issues,
  register,
  onChange,
}: StepsFieldProps<P, F>) {
  const { t } = useTranslation();
  const errorId = useId();
  const focus = useFocusAfter();
  const issue = required === undefined ? null : (issues[required] ?? null);
  const group = required === undefined ? [] : [required];
  const levelOf = (index: number): RowFields<P> => `${prefix}.${String(index)}.level`;
  const valueOf = (index: number): RowFields<P> => `${prefix}.${String(index)}.value`;
  const allFields = [...group, ...rows.flatMap((_, index) => [levelOf(index), valueOf(index)])];

  return (
    <fieldset className={homebrew.group} {...(issue === null ? {} : { 'aria-describedby': errorId })}>
      <legend className={homebrew.legend}>{legend}</legend>
      {hint !== undefined && <p className={homebrew.none}>{hint}</p>}
      {rows.length > 0 && (
        <ul className={homebrew.rows}>
          {rows.map((row, index) => {
            const levelField = levelOf(index);
            const valueField = valueOf(index);
            const remove = (required === undefined || rows.length > 1) && (
              <button
                type="button"
                className={homebrew.button}
                aria-label={t('library.homebrew.form.removeLevel', { level: row.level.trim() === '' ? String(index + 1) : row.level.trim() })}
                onClick={() => {
                  focus.focusNext('add');
                  onChange(
                    rows.filter((_, at) => at !== index),
                    allFields,
                  );
                }}
              >
                {t('library.homebrew.remove')}
              </button>
            );
            const changeValue = (value: string) => {
              onChange(
                rows.map((held, at) => (at === index ? { ...held, value } : held)),
                [...group, valueField],
              );
            };
            return (
              <li key={levelField} className={styles.step}>
                <DialogField
                  label={t('library.homebrew.form.stepLevel')}
                  value={row.level}
                  issue={issues[levelField]}
                  inputMode="numeric"
                  inputRef={(element) => {
                    register(levelField)(element);
                    focus.track(levelField)(element);
                  }}
                  onChange={(level) => {
                    onChange(
                      rows.map((held, at) => (at === index ? { ...held, level } : held)),
                      [...group, levelField],
                    );
                  }}
                />
                <div className={styles.stepText}>
                  {choices === undefined ? (
                    <DialogField
                      label={valueLabel}
                      value={row.value}
                      issue={issues[valueField]}
                      {...(numeric ? { inputMode: 'numeric' as const } : {})}
                      inputRef={register(valueField)}
                      action={remove}
                      onChange={changeValue}
                    />
                  ) : (
                    <SelectField
                      label={valueLabel}
                      value={row.value}
                      choices={choices}
                      issue={issues[valueField]}
                      selectRef={register(valueField)}
                      action={remove}
                      onChange={changeValue}
                    />
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <AddButton
        label={t('library.homebrew.form.addStep')}
        count={rows.length}
        max={LEVEL_STEPS_MAX}
        buttonRef={(element) => {
          focus.track('add')(element);
          if (required !== undefined) {
            register(required)(element);
          }
        }}
        onAdd={() => {
          focus.focusNext(levelOf(rows.length));
          onChange([...rows, { ...blankLevelStep(), value: choices?.[0]?.value ?? '' }], group);
        }}
      />
      {required !== undefined && <FieldMessage id={errorId} issue={issue} />}
    </fieldset>
  );
}
