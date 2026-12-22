import { useId, type ReactNode, type Ref } from 'react';
import { FieldMessage } from '@/characters/FieldMessage';
import { WithAction } from '@/components/WithAction';
import type { FieldIssue } from '@/domain/characterInput';
import styles from './SelectField.module.scss';

export interface Choice {
  value: string;
  label: string;
}

interface SelectFieldProps {
  label: string;
  value: string;
  choices: readonly Choice[];
  issue?: FieldIssue | undefined;
  describedBy?: string;
  selectRef?: Ref<HTMLSelectElement>;
  inline?: boolean;
  // Beside the select, such as the Remove of its row.
  action?: ReactNode;
  onChange: (value: string) => void;
}

export function SelectField({ label, value, choices, issue, describedBy, selectRef, inline = false, action, onChange }: SelectFieldProps) {
  const selectId = useId();
  const errorId = useId();
  const described = [...(describedBy === undefined ? [] : [describedBy]), ...(issue === undefined ? [] : [errorId])].join(' ');

  return (
    <div className={inline ? [styles.field, styles.inline].join(' ') : styles.field}>
      <label htmlFor={selectId} className={styles.label}>
        {label}
      </label>
      <WithAction action={action}>
        <select
          ref={selectRef}
          id={selectId}
          className={styles.select}
          value={value}
          {...(issue === undefined ? {} : { 'aria-invalid': true })}
          {...(described === '' ? {} : { 'aria-describedby': described })}
          onChange={(event) => {
            onChange(event.target.value);
          }}
        >
          {choices.map((choice) => (
            <option key={choice.value} value={choice.value}>
              {choice.label}
            </option>
          ))}
        </select>
      </WithAction>
      <FieldMessage id={errorId} issue={issue ?? null} />
    </div>
  );
}
