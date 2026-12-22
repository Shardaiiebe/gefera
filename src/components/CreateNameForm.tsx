import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NAME_MAX_LENGTH, parseName, type Name, type NameError } from '@/domain/name';
import { useReportError } from '@/errors/useReportError';
import { NameErrorMessage } from './NameErrorMessage';
import styles from './CreateNameForm.module.scss';

interface CreateNameFormProps {
  label: string;
  onCreate: (name: Name) => Promise<unknown>;
}

export function CreateNameForm({ label, onCreate }: CreateNameFormProps) {
  const { t } = useTranslation();
  const report = useReportError();
  const [name, setName] = useState('');
  const [error, setError] = useState<NameError | null>(null);
  const [pending, setPending] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const errorId = useId();

  async function create() {
    const parsed = parseName(name);
    if (!parsed.ok) {
      setError(parsed.reason);
      inputRef.current?.focus();
      return;
    }
    setPending(true);
    try {
      await onCreate(parsed.name);
    } catch (storageError) {
      report(storageError);
      return;
    } finally {
      setPending(false);
      inputRef.current?.focus();
    }
    setName('');
  }

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        void create();
      }}
    >
      <label htmlFor={inputId} className={styles.label}>
        {label}
      </label>
      <div className={styles.controls}>
        <input
          ref={inputRef}
          id={inputId}
          type="text"
          className={styles.input}
          value={name}
          maxLength={NAME_MAX_LENGTH}
          autoComplete="off"
          aria-invalid={error !== null}
          aria-describedby={error === null ? undefined : errorId}
          onChange={(event) => {
            setName(event.target.value);
            setError(null);
          }}
        />
        <button type="submit" className={styles.create} disabled={pending}>
          {t('actions.create')}
        </button>
      </div>
      <NameErrorMessage id={errorId} reason={error} />
    </form>
  );
}
