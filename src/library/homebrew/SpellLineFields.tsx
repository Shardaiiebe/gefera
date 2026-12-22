import { useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { FieldMessage } from '@/characters/FieldMessage';
import { Parts } from '@/components/Parts';
import type { FieldIssue } from '@/domain/characterInput';
import {
  blankDamageRoll,
  blankSteps,
  damageTable,
  hasIssue,
  lineField,
  nextStepRow,
  parseSpellLine,
  spellLineFields,
  spellLineFilled,
  stepLevels,
  stepsFields,
  type DamageRollForm,
  type HomebrewField,
  type HomebrewFormIssues,
  type SaveSuccessForm,
  type SpellLineForm,
  type StepsForm,
  type StepsTable,
} from '@/domain/homebrewForm';
import { SPELL_ATTACKS, SPELL_COUNT_NOUNS, SPELL_HEAL_KINDS } from '@/domain/pack';
import { SPELL_DAMAGE_ROLLS_MAX } from '@/domain/packSchema';
import { DialogField } from '@/gear/DialogField';
import { ABILITIES } from '@/rules/abilities';
import { CONDITIONS } from '@/rules/conditions';
import { formatBonus } from '@/rules/format';
import { PREVIEW_MODIFIER, spellLinePreview } from '@/spells/spellLinePreview';
import { SelectField } from '../SelectField';
import { Check, FoldingBox, withKept, type Cleared, type RegisterField } from './parts';
import styles from './homebrew.module.scss';

const SUCCESSES = ['full', 'half', 'none'] as const satisfies readonly SaveSuccessForm[];

interface SpellLineFieldsProps {
  line: SpellLineForm;
  level: number;
  issues: HomebrewFormIssues;
  register: RegisterField;
  onChange: (line: SpellLineForm, cleared?: Cleared) => void;
}

type Bind = (key: string, field?: HomebrewField) => (element: HTMLElement | null) => void;

function pick<T extends string>(options: readonly T[], value: string): T | null {
  return options.find((option) => option === value) ?? null;
}

export function SpellLineFields({ line, level, issues, register, onChange }: SpellLineFieldsProps) {
  const { t } = useTranslation();
  const limitId = useId();
  const elements = useRef(new Map<string, HTMLElement>());
  // The first of these still on the page takes focus after the change.
  const focusAfter = useRef<string[]>([]);
  const full = line.damage.length >= SPELL_DAMAGE_ROLLS_MAX;
  const parsed = parseSpellLine(line, level);

  useEffect(() => {
    const targets = focusAfter.current;
    focusAfter.current = [];
    targets
      .map((target) => elements.current.get(target))
      .find((element) => element !== undefined)
      ?.focus();
  });

  const bind: Bind = (key, field) => (element) => {
    if (field !== undefined) {
      register(field)(element);
    }
    if (element === null) {
      elements.current.delete(key);
    } else {
      elements.current.set(key, element);
    }
  };

  function change(patch: Partial<SpellLineForm>, cleared?: Cleared) {
    onChange({ ...line, ...patch }, cleared);
  }

  // Rows and rolls come and go, so the messages of every row go with them.
  function reshape(patch: Partial<SpellLineForm>, focus: string[]) {
    focusAfter.current = focus;
    change(patch, ['level', ...spellLineFields(line)]);
  }

  // What the attack and the save allow, refused under the save success and the roll checkboxes.
  const ruleFields = [
    lineField.success,
    ...line.damage.flatMap((_, index) => [lineField.damageCheck(index, 'save'), lineField.damageCheck(index, 'instead'), lineField.damageCheck(index, 'another')]),
  ];

  function changeRoll(index: number, patch: Partial<DamageRollForm>, cleared?: Cleared) {
    change({ damage: line.damage.map((roll, at) => (at === index ? { ...roll, ...patch } : roll)) }, cleared);
  }

  const lineChecks = (index: number, roll: DamageRollForm) => {
    const both = line.attack !== null && line.save !== null;
    return (
      <>
        <Check
          label={t('library.homebrew.spellLine.plusModifier')}
          checked={roll.plusModifier}
          onChange={(plusModifier) => {
            changeRoll(index, { plusModifier }, roll.steps.rows.map((_, row) => lineField.stepValue(damageTable(index), row)));
          }}
        />
        {(both || roll.save) && (
          <IssueCheck
            label={t('library.homebrew.spellLine.rollSave')}
            checked={roll.save}
            issue={issues[lineField.damageCheck(index, 'save')]}
            inputRef={register(lineField.damageCheck(index, 'save'))}
            onChange={(save) => {
              changeRoll(index, { save }, [lineField.damageCheck(index, 'save'), lineField.damageCheck(index, 'instead'), lineField.damageCheck(index, 'another')]);
            }}
          />
        )}
        {(line.attack === 'weapon' || roll.instead) && (
          <IssueCheck
            label={t('library.homebrew.spellLine.instead')}
            checked={roll.instead}
            issue={issues[lineField.damageCheck(index, 'instead')]}
            inputRef={register(lineField.damageCheck(index, 'instead'))}
            onChange={(instead) => {
              changeRoll(index, { instead }, [lineField.damageCheck(index, 'instead'), lineField.damageCheck(index, 'another')]);
            }}
          />
        )}
        <IssueCheck
          label={t('library.homebrew.spellLine.another')}
          checked={roll.another}
          issue={issues[lineField.damageCheck(index, 'another')]}
          inputRef={register(lineField.damageCheck(index, 'another'))}
          onChange={(another) => {
            changeRoll(index, { another }, lineField.damageCheck(index, 'another'));
          }}
        />
      </>
    );
  };

  return (
    <FoldingBox title={t('library.homebrew.spellLine.heading')} refused={issues.level?.kind === 'lineLevel' || hasIssue(issues, spellLineFields(line))} filled={spellLineFilled(line)}>
      <p className={styles.none}>{t('library.homebrew.spellLine.hint')}</p>
      <SelectField
        label={t('library.homebrew.spellLine.attack')}
        value={line.attack ?? ''}
        choices={[
          { value: '', label: t('library.homebrew.spellLine.attacks.none') },
          ...SPELL_ATTACKS.map((attack) => ({ value: attack, label: t(`library.homebrew.spellLine.attacks.${attack}`) })),
        ]}
        onChange={(value) => {
          change({ attack: pick(SPELL_ATTACKS, value) }, ruleFields);
        }}
      />
      <div className={styles.pair}>
        <SelectField
          label={t('library.homebrew.spellLine.save')}
          value={line.save ?? ''}
          choices={[
            { value: '', label: t('library.homebrew.spellLine.noSave') },
            ...ABILITIES.map((ability) => ({ value: ability, label: t(`abilities.${ability}`) })),
          ]}
          onChange={(value) => {
            change({ save: pick(ABILITIES, value) }, ruleFields);
          }}
        />
        {line.save !== null && (
          <SelectField
            label={t('library.homebrew.spellLine.success')}
            value={line.success}
            issue={issues[lineField.success]}
            selectRef={register(lineField.success)}
            choices={SUCCESSES.map((success) => ({ value: success, label: t(`library.homebrew.spellLine.successes.${success}`) }))}
            onChange={(value) => {
              change({ success: pick(SUCCESSES, value) ?? 'full' }, lineField.success);
            }}
          />
        )}
      </div>
      <fieldset className={styles.group}>
        <legend className={styles.legend}>{t('library.homebrew.spellLine.damage')}</legend>
        {line.damage.length > 0 && (
          <ul className={styles.rows}>
            {line.damage.map((roll, index) => {
              const number = index + 1;
              const typeField = lineField.damageType(index);
              return (
                <li key={typeField}>
                  <fieldset className={styles.box}>
                    <legend className={styles.boxLegend}>{t('library.homebrew.spellLine.roll', { number })}</legend>
                    <TypeField
                      value={roll.type}
                      issue={issues[typeField]}
                      inputRef={bind(typeField, typeField)}
                      onChange={(type) => {
                        changeRoll(index, { type }, typeField);
                      }}
                    />
                    <StepsFields
                      steps={roll.steps}
                      table={damageTable(index)}
                      level={level}
                      valueLabel={t('library.homebrew.spellLine.dice')}
                      issues={issues}
                      bind={bind}
                      onChange={(steps, cleared) => {
                        changeRoll(index, { steps }, cleared);
                      }}
                      onReshape={(steps, focus) => {
                        reshape({ damage: line.damage.map((each, at) => (at === index ? { ...each, steps } : each)) }, focus);
                      }}
                    />
                    {lineChecks(index, roll)}
                    <div className={styles.picked}>
                      <button
                        type="button"
                        className={styles.button}
                        onClick={() => {
                          reshape({ damage: line.damage.filter((_, at) => at !== index) }, ['addDamage']);
                        }}
                      >
                        {t('library.homebrew.spellLine.removeRoll', { number })}
                      </button>
                    </div>
                  </fieldset>
                </li>
              );
            })}
          </ul>
        )}
        <div className={styles.picked}>
          <button
            ref={bind('addDamage')}
            type="button"
            className={styles.button}
            disabled={full}
            {...(full ? { 'aria-describedby': limitId } : {})}
            onClick={() => {
              reshape({ damage: [...line.damage, blankDamageRoll(level)] }, [lineField.damageType(line.damage.length)]);
            }}
          >
            {t('library.homebrew.spellLine.addDamage')}
          </button>
          {full && (
            <p id={limitId} className={styles.none}>
              {t('library.homebrew.atMost', { max: SPELL_DAMAGE_ROLLS_MAX })}
            </p>
          )}
        </div>
      </fieldset>
      <SelectField
        label={t('library.homebrew.spellLine.count')}
        value={line.count?.noun ?? ''}
        choices={[
          { value: '', label: t('library.homebrew.spellLine.counts.none') },
          ...SPELL_COUNT_NOUNS.map((noun) => ({ value: noun, label: t(`library.homebrew.spellLine.counts.${noun}`) })),
        ]}
        onChange={(value) => {
          const noun = pick(SPELL_COUNT_NOUNS, value);
          change({ count: noun === null ? null : { noun, steps: line.count?.steps ?? blankSteps(level) } }, line.count === null ? [] : stepsFields(line.count.steps, 'count'));
        }}
      />
      {line.count !== null && (
        <StepsFields
          steps={line.count.steps}
          table="count"
          level={level}
          valueLabel={t('library.homebrew.spellLine.number')}
          numeric
          issues={issues}
          bind={bind}
          onChange={(steps, cleared) => {
            if (line.count !== null) {
              change({ count: { ...line.count, steps } }, cleared);
            }
          }}
          onReshape={(steps, focus) => {
            if (line.count !== null) {
              reshape({ count: { ...line.count, steps } }, focus);
            }
          }}
        />
      )}
      <fieldset className={styles.group}>
        <legend className={styles.legend}>{t('library.homebrew.spellLine.conditions')}</legend>
        {CONDITIONS.map((condition) => (
          <Check
            key={condition}
            label={t(`conditions.names.${condition}`)}
            checked={line.conditions.includes(condition)}
            onChange={(on) => {
              change({ conditions: on ? [...line.conditions, condition] : line.conditions.filter((each) => each !== condition) });
            }}
          />
        ))}
      </fieldset>
      {(level > 0 || line.heal !== null) && (
        <SelectField
          label={t('library.homebrew.spellLine.heal')}
          value={line.heal?.kind ?? ''}
          choices={[
            { value: '', label: t('library.homebrew.spellLine.heals.none') },
            ...SPELL_HEAL_KINDS.map((kind) => ({ value: kind, label: t(`library.homebrew.spellLine.heals.${kind}`) })),
          ]}
          onChange={(value) => {
            const kind = pick(SPELL_HEAL_KINDS, value);
            change(
              { heal: kind === null ? null : { kind, steps: line.heal?.steps ?? blankSteps(level), plusModifier: line.heal?.plusModifier ?? false } },
              line.heal === null ? [] : stepsFields(line.heal.steps, 'heal'),
            );
          }}
        />
      )}
      {line.heal !== null && (
        <>
          <StepsFields
            steps={line.heal.steps}
            table="heal"
            level={level}
            valueLabel={t('library.homebrew.spellLine.dice')}
            issues={issues}
            bind={bind}
            onChange={(steps, cleared) => {
              if (line.heal !== null) {
                change({ heal: { ...line.heal, steps } }, cleared);
              }
            }}
            onReshape={(steps, focus) => {
              if (line.heal !== null) {
                reshape({ heal: { ...line.heal, steps } }, focus);
              }
            }}
          />
          <Check
            label={t('library.homebrew.spellLine.plusModifier')}
            checked={line.heal.plusModifier}
            onChange={(plusModifier) => {
              if (line.heal !== null) {
                change({ heal: { ...line.heal, plusModifier } }, line.heal.steps.rows.map((_, row) => lineField.stepValue('heal', row)));
              }
            }}
          />
        </>
      )}
      <div className={styles.group}>
        <p className={styles.legend}>{t('library.homebrew.spellLine.preview')}</p>
        <p className={styles.none}>{t('library.homebrew.spellLine.previewHint', { bonus: formatBonus(PREVIEW_MODIFIER) })}</p>
        <Preview parsed={parsed} level={level} />
      </div>
    </FoldingBox>
  );
}

function Preview({ parsed, level }: { parsed: ReturnType<typeof parseSpellLine>; level: number }) {
  const { t } = useTranslation();
  if (!parsed.ok) {
    return <p className={styles.none}>{t('library.homebrew.spellLine.previewRefused')}</p>;
  }
  const lines = spellLinePreview({ level, ...parsed.line }, t);
  if (lines.length === 0) {
    return <p className={styles.none}>{t('library.homebrew.spellLine.previewEmpty')}</p>;
  }
  return lines.map((parts) => (
    <p key={parts[0]} className={styles.none}>
      <Parts parts={parts} />
    </p>
  ));
}

function TypeField({
  value,
  issue,
  inputRef,
  onChange,
}: {
  value: string;
  issue: FieldIssue | undefined;
  inputRef: (element: HTMLElement | null) => void;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation();
  const hintId = useId();
  return (
    <>
      <DialogField label={t('library.homebrew.spellLine.damageType')} value={value} issue={issue} hintId={hintId} inputRef={inputRef} onChange={onChange} />
      <p id={hintId} className={styles.none}>
        {t('library.homebrew.spellLine.damageTypeHint')}
      </p>
    </>
  );
}

function IssueCheck({
  label,
  checked,
  issue,
  inputRef,
  onChange,
}: {
  label: string;
  checked: boolean;
  issue: FieldIssue | undefined;
  inputRef: (element: HTMLElement | null) => void;
  onChange: (checked: boolean) => void;
}) {
  const errorId = useId();
  return (
    <div className={styles.row}>
      <Check label={label} checked={checked} {...(issue === undefined ? {} : { describedBy: errorId })} inputRef={inputRef} onChange={onChange} />
      <FieldMessage id={errorId} issue={issue ?? null} />
    </div>
  );
}

interface StepsFieldsProps {
  steps: StepsForm;
  table: StepsTable;
  level: number;
  valueLabel: string;
  numeric?: boolean;
  issues: HomebrewFormIssues;
  bind: Bind;
  onChange: (steps: StepsForm, cleared: Cleared) => void;
  onReshape: (steps: StepsForm, focus: string[]) => void;
}

// A table by level: a row per level it changes at, Add for the next level up.
function StepsFields({ steps, table, level, valueLabel, numeric = false, issues, bind, onChange, onReshape }: StepsFieldsProps) {
  const { t } = useTranslation();
  const next = nextStepRow(steps, level);
  const addKey = `add.${table}`;
  const levelLabel = t(steps.byCharacterLevel ? 'library.homebrew.spellLine.characterLevel' : 'library.homebrew.spellLine.level');

  function changeRow(index: number, patch: Partial<StepsForm['rows'][number]>, cleared: Cleared) {
    onChange({ ...steps, rows: steps.rows.map((row, at) => (at === index ? { ...row, ...patch } : row)) }, cleared);
  }

  return (
    <>
      <ul className={styles.rows}>
        {steps.rows.map((row, index) => {
          const levelField = lineField.stepLevel(table, index);
          const valueField = lineField.stepValue(table, index);
          return (
            <li key={levelField} className={styles.pair}>
              <SelectField
                label={levelLabel}
                value={String(row.level)}
                issue={issues[levelField]}
                selectRef={bind(levelField, levelField)}
                choices={withKept(
                  stepLevels(steps, level).map((offered) => ({ value: String(offered), label: String(offered) })),
                  [String(row.level)],
                  (kept) => kept,
                )}
                onChange={(value) => {
                  changeRow(index, { level: Number(value) }, steps.rows.map((_, row) => lineField.stepLevel(table, row)));
                }}
              />
              <DialogField
                label={valueLabel}
                value={row.value}
                issue={issues[valueField]}
                {...(numeric ? { inputMode: 'numeric' as const } : {})}
                inputRef={bind(valueField, valueField)}
                action={
                  steps.rows.length > 1 ? (
                    <button
                      type="button"
                      className={styles.button}
                      aria-label={t(steps.byCharacterLevel ? 'library.homebrew.spellLine.removeCharacterLevel' : 'library.homebrew.spellLine.removeLevel', {
                        level: row.level,
                      })}
                      onClick={() => {
                        onReshape({ ...steps, rows: steps.rows.filter((_, at) => at !== index) }, [addKey, lineField.stepValue(table, 0)]);
                      }}
                    >
                      {t('library.homebrew.remove')}
                    </button>
                  ) : undefined
                }
                onChange={(value) => {
                  changeRow(index, { value }, valueField);
                }}
              />
            </li>
          );
        })}
      </ul>
      {next !== null && (
        <div className={styles.picked}>
          <button
            ref={bind(addKey)}
            type="button"
            className={styles.button}
            onClick={() => {
              onReshape({ ...steps, rows: [...steps.rows, next] }, [lineField.stepValue(table, steps.rows.length)]);
            }}
          >
            {t('library.homebrew.spellLine.addLevel')}
          </button>
        </div>
      )}
    </>
  );
}
