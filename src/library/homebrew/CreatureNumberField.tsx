import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { FieldIssue } from '@/domain/characterInput';
import {
  newTerm,
  numberFields,
  termAbilities,
  termFields,
  termKinds,
  withTermKind,
  type NumberForm,
  type TermField,
  type TermForm,
} from '@/domain/homebrewForm';
import { PACK_LIMITS } from '@/domain/pack';
import { DialogField } from '@/gear/DialogField';
import { AddButton, EnumSelect, RemoveButton, useFocusAfter } from './parts';
import styles from './homebrew.module.scss';

interface CreatureNumberFieldProps<F extends string> {
  label: string;
  field: F;
  value: NumberForm;
  issues: Partial<Record<F | TermField<F>, FieldIssue>>;
  // Signed, in an input as wide as a number.
  bonus?: boolean;
  // Shown under the input while the number has no terms.
  hint?: string;
  // A row's first field and its Remove, on one line with the number.
  lead?: ReactNode;
  remove?: ReactNode;
  register: (field: F | TermField<F>) => (element: HTMLElement | null) => void;
  // `cleared`: all the number's fields, as a change to one can settle another.
  onChange: (value: NumberForm, cleared: (F | TermField<F>)[]) => void;
}

// A typed number, then a row per term the owner adds to it.
export function CreatureNumberField<F extends string>({
  label,
  field,
  value,
  issues,
  bonus = false,
  hint,
  lead,
  remove,
  register,
  onChange,
}: CreatureNumberFieldProps<F>) {
  const { t } = useTranslation();
  const focus = useFocusAfter();
  const hintId = useId();
  const hinted = hint !== undefined && value.terms.length === 0;

  function change(next: NumberForm) {
    onChange(next, numberFields(field, next.terms.length > value.terms.length ? next : value));
  }

  function changeTerms(terms: TermForm[]) {
    change({ ...value, terms });
  }

  function changeTerm(index: number, patch: Partial<TermForm>) {
    changeTerms(value.terms.map((term, at) => (at === index ? { ...term, ...patch } : term)));
  }

  const termName = (term: TermForm) =>
    term.kind === 'abilityModifier'
      ? t('library.homebrew.creature.termAbility', { ability: t(`abilities.${term.ability}`) })
      : t(`library.homebrew.creature.termKinds.${term.kind}`);

  const input = (
    <DialogField
      label={label}
      value={value.base}
      issue={issues[field]}
      {...(bonus ? { width: 'number' as const } : { inputMode: 'numeric' as const })}
      {...(hinted ? { hintId } : {})}
      inputRef={register(field)}
      onChange={(base) => {
        change({ ...value, base });
      }}
    />
  );

  return (
    <div className={styles.row}>
      {lead === undefined && remove === undefined ? (
        input
      ) : (
        <div className={styles.line}>
          {lead}
          {input}
          {remove}
        </div>
      )}
      {hinted && (
        <p id={hintId} className={styles.none}>
          {hint}
        </p>
      )}
      {value.terms.length > 0 && (
        <ul className={styles.rows}>
          {value.terms.map((term, index) => {
            const [kindField, aboveField, timesField] = termFields(field, index);
            return (
              <li key={kindField} className={styles.term}>
                <EnumSelect
                  label={t('library.homebrew.creature.termKind')}
                  value={term.kind}
                  options={termKinds(value.terms, index)}
                  optionLabel={(kind) => t(`library.homebrew.creature.termKinds.${kind}`)}
                  issue={issues[kindField]}
                  selectRef={(element) => {
                    register(kindField)(element);
                    focus.track(kindField)(element);
                  }}
                  onChange={(kind) => {
                    changeTerms(withTermKind(value.terms, index, kind));
                  }}
                />
                {term.kind === 'abilityModifier' && (
                  <EnumSelect
                    label={t('library.homebrew.creature.ability')}
                    value={term.ability}
                    options={termAbilities(value.terms, index)}
                    optionLabel={(ability) => t(`abilities.${ability}`)}
                    onChange={(ability) => {
                      changeTerm(index, { ability });
                    }}
                  />
                )}
                {term.kind === 'spellLevel' && (
                  <DialogField
                    label={t('library.homebrew.creature.termAbove')}
                    value={term.above}
                    issue={issues[aboveField]}
                    inputMode="numeric"
                    inputRef={register(aboveField)}
                    onChange={(above) => {
                      changeTerm(index, { above });
                    }}
                  />
                )}
                <DialogField
                  label={t('library.homebrew.creature.termTimes')}
                  value={term.times}
                  issue={issues[timesField]}
                  inputMode="numeric"
                  inputRef={register(timesField)}
                  onChange={(times) => {
                    changeTerm(index, { times });
                  }}
                />
                <RemoveButton
                  label={t('library.homebrew.removeLabel', { name: termName(term) })}
                  onRemove={() => {
                    focus.focusNext('add');
                    changeTerms(value.terms.filter((_, at) => at !== index));
                  }}
                />
              </li>
            );
          })}
        </ul>
      )}
      <AddButton
        label={t('library.homebrew.creature.addTerm')}
        count={value.terms.length}
        max={PACK_LIMITS.creatureTermsMax}
        buttonRef={focus.track('add')}
        onAdd={() => {
          const term = newTerm(value.terms);
          if (term !== undefined) {
            focus.focusNext(termFields(field, value.terms.length)[0]);
            changeTerms([...value.terms, term]);
          }
        }}
      />
    </div>
  );
}
