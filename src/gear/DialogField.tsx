import { useId, type ReactNode, type Ref } from 'react';
import { FieldMessage } from '@/characters/FieldMessage';
import { WithAction } from '@/components/WithAction';
import type { FieldIssue } from '@/domain/characterInput';
import styles from './DialogField.module.scss';

interface DialogFieldProps {
  label: string;
  value: string;
  issue: FieldIssue | null | undefined;
  onChange: (value: string) => void;
  type?: 'text' | 'date';
  inputMode?: 'numeric' | 'decimal';
  width?: 'full' | 'number';
  maxLength?: number;
  hintId?: string;
  inputRef?: Ref<HTMLInputElement>;
  textareaRef?: Ref<HTMLTextAreaElement>;
  rows?: number;
  // A text area for code: monospace, with no spelling or case help.
  code?: boolean;
  // Beside the input, such as a Roll that fills it.
  action?: ReactNode;
}

// With a textareaRef the field is a multi-line text area.
export function DialogField({
  label,
  value,
  issue,
  onChange,
  type = 'text',
  inputMode,
  width = inputMode === undefined ? 'full' : 'number',
  maxLength,
  hintId,
  inputRef,
  textareaRef,
  rows = 3,
  code = false,
  action,
}: DialogFieldProps) {
  const inputId = useId();
  const errorId = useId();
  const shownIssue = issue ?? null;
  const describedBy = [hintId, shownIssue === null ? undefined : errorId].filter((id) => id !== undefined);
  const shared = {
    id: inputId,
    value,
    ...(maxLength === undefined ? {} : { maxLength }),
    autoComplete: 'off',
    'aria-invalid': shownIssue !== null,
    'aria-describedby': describedBy.length === 0 ? undefined : describedBy.join(' '),
    onChange: (event: { target: { value: string } }) => {
      onChange(event.target.value);
    },
  };

  return (
    <div className={styles.field}>
      <label htmlFor={inputId} className={styles.label}>
        {label}
      </label>
      {textareaRef !== undefined ? (
        <textarea
          ref={textareaRef}
          rows={rows}
          className={code ? styles.code : styles.textarea}
          {...(code ? { spellCheck: false, autoCapitalize: 'off', autoCorrect: 'off' } : {})}
          {...shared}
        />
      ) : (
        <WithAction action={action}>
          <input
            ref={inputRef}
            type={type}
            {...(inputMode === undefined ? {} : { inputMode })}
            className={width === 'full' ? styles.input : styles.numberInput}
            {...shared}
          />
        </WithAction>
      )}
      <FieldMessage id={errorId} issue={shownIssue} />
    </div>
  );
}
