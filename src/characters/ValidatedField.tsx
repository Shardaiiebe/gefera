import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { WithAction } from '@/components/WithAction';
import type { FieldResult } from '@/domain/characterInput';
import { FieldMessage } from './FieldMessage';
import { IDLE, left, typed, type FieldRules, type FieldState, type FieldStep } from './fieldCommit';
import styles from './ValidatedField.module.scss';

interface ValidatedFieldProps<T> {
  label: string;
  savedText: string;
  parse: (text: string) => FieldResult<T>;
  onValid: (value: T) => void;
  numeric?: boolean;
  signed?: boolean;
  multiline?: boolean;
  commitOnBlur?: boolean;
  // Beside the input, such as a Roll that fills it.
  action?: ReactNode;
}

export function ValidatedField<T>({
  label,
  savedText,
  parse,
  onValid,
  numeric = false,
  signed = false,
  multiline = false,
  commitOnBlur = false,
  action,
}: ValidatedFieldProps<T>) {
  const inputId = useId();
  const errorId = useId();
  const [{ draft, issue }, setState] = useState<FieldState>(IDLE);
  const focusText = useRef(savedText);
  const rules: FieldRules<T> = { commitOn: commitOnBlur ? 'blur' : 'typing', keepInvalid: multiline, parse };

  function apply(step: FieldStep<T>) {
    setState(step.state);
    if (step.commit !== null) {
      onValid(step.commit.value);
    }
  }

  return (
    <div className={styles.field}>
      <label htmlFor={inputId} className={styles.label}>
        {label}
      </label>
      <WithAction action={action}>
        <Control
          multiline={multiline}
          id={inputId}
          {...(numeric ? { inputMode: 'numeric' as const } : {})}
          className={numeric || signed ? styles.numberInput : multiline ? styles.textarea : styles.input}
          value={draft ?? savedText}
          aria-invalid={issue !== null}
          aria-describedby={issue === null ? undefined : errorId}
          onFocus={() => {
            focusText.current = savedText;
          }}
          onChange={(next) => {
            apply(typed(next, { focusText: focusText.current, savedText }, rules));
          }}
          onBlur={() => {
            apply(left({ draft, issue }, savedText, rules));
          }}
          onKeyDown={(event) => {
            if (commitOnBlur && event.key === 'Enter') {
              apply(left({ draft, issue }, savedText, rules));
            }
          }}
        />
      </WithAction>
      <FieldMessage id={errorId} issue={issue} />
    </div>
  );
}

interface ControlProps {
  multiline: boolean;
  id: string;
  inputMode?: 'numeric';
  className: string | undefined;
  value: string;
  'aria-invalid': boolean;
  'aria-describedby': string | undefined;
  onFocus: () => void;
  onChange: (value: string) => void;
  onBlur: () => void;
  onKeyDown: (event: KeyboardEvent) => void;
}

function Control({ multiline, onChange, onKeyDown, ...shared }: ControlProps) {
  return multiline ? (
    <textarea
      {...shared}
      rows={3}
      onChange={(event) => {
        onChange(event.target.value);
      }}
    />
  ) : (
    <input
      {...shared}
      type="text"
      autoComplete="off"
      onChange={(event) => {
        onChange(event.target.value);
      }}
      onKeyDown={onKeyDown}
    />
  );
}
