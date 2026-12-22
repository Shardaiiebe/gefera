import { useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { REPLACES_MAX, type HomebrewFormIssues } from '@/domain/homebrewForm';
import { DialogField } from '@/gear/DialogField';
import type { Cleared, RegisterField } from './parts';
import styles from './homebrew.module.scss';

interface ReplacesFieldsProps {
  rows: readonly string[];
  issues: HomebrewFormIssues;
  register: RegisterField;
  onChange: (rows: string[], cleared?: Cleared) => void;
}

const fieldsOf = (count: number) => Array.from({ length: count }, (_, index) => `replaces.${String(index)}` as const);

export function ReplacesFields({ rows, issues, register, onChange }: ReplacesFieldsProps) {
  const { t } = useTranslation();
  const limitId = useId();
  const addRef = useRef<HTMLButtonElement>(null);
  const inputs = useRef(new Map<number, HTMLInputElement>());
  const focusAfter = useRef<number | 'add' | null>(null);
  const full = rows.length >= REPLACES_MAX;

  useEffect(() => {
    const target = focusAfter.current;
    focusAfter.current = null;
    if (target === 'add') {
      addRef.current?.focus();
    } else if (target !== null) {
      inputs.current.get(target)?.focus();
    }
  });

  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>{t('library.homebrew.form.replaces')}</legend>
      <p className={styles.none}>{t('library.homebrew.form.replacesHint')}</p>
      {rows.length > 0 && (
        <ul className={styles.rows}>
          {rows.map((row, index) => {
            const field = `replaces.${String(index)}` as const;
            const name = row.trim() === '' ? t('library.homebrew.form.replacedFeature') : row.trim();
            return (
              <li key={field}>
                <DialogField
                  label={t('library.homebrew.form.replacedFeature')}
                  value={row}
                  issue={issues[field]}
                  inputRef={(element) => {
                    register(field)(element);
                    if (element === null) {
                      inputs.current.delete(index);
                    } else {
                      inputs.current.set(index, element);
                    }
                  }}
                  action={
                    <button
                      type="button"
                      className={styles.button}
                      aria-label={t('library.homebrew.removeLabel', { name })}
                      onClick={() => {
                        focusAfter.current = 'add';
                        onChange(
                          rows.filter((_, at) => at !== index),
                          fieldsOf(rows.length),
                        );
                      }}
                    >
                      {t('library.homebrew.remove')}
                    </button>
                  }
                  onChange={(value) => {
                    onChange(
                      rows.map((held, at) => (at === index ? value : held)),
                      field,
                    );
                  }}
                />
              </li>
            );
          })}
        </ul>
      )}
      <div className={styles.picked}>
        <button
          ref={addRef}
          type="button"
          className={styles.button}
          disabled={full}
          {...(full ? { 'aria-describedby': limitId } : {})}
          onClick={() => {
            focusAfter.current = rows.length;
            onChange([...rows, '']);
          }}
        >
          {t('library.homebrew.form.addReplaced')}
        </button>
        {full && (
          <p id={limitId} className={styles.none}>
            {t('library.homebrew.atMost', { max: REPLACES_MAX })}
          </p>
        )}
      </div>
    </fieldset>
  );
}
