import { useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { slugOf } from '@/domain/library';
import { PickButton, type PickerSpec } from './PickField';
import styles from './homebrew.module.scss';

interface PickListProps {
  legend: string;
  addLabel: string;
  slugs: readonly string[];
  max: number;
  picker: PickerSpec;
  nameOf: (slug: string) => string;
  onChange: (slugs: string[]) => void;
}

// Picked entries by slug, each with Remove, and Add opening the picker without the ones already picked.
export function PickList({ legend, addLabel, slugs, max, picker, nameOf, onChange }: PickListProps) {
  const { t } = useTranslation();
  const limitId = useId();
  const addRef = useRef<HTMLButtonElement>(null);
  const lastRemoveRef = useRef<HTMLButtonElement>(null);
  const focusAfter = useRef<'add' | 'lastRemove' | null>(null);
  const full = slugs.length >= max;
  const { only } = picker;

  // Runs after PickButton's own focus on Add, which a full list has turned off.
  useEffect(() => {
    const target = focusAfter.current;
    focusAfter.current = null;
    if (target === 'add') {
      addRef.current?.focus();
    } else if (target === 'lastRemove') {
      lastRemoveRef.current?.focus();
    }
  });

  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>{legend}</legend>
      {slugs.length > 0 && (
        <ul className={styles.rows}>
          {slugs.map((slug, index) => (
            <li key={slug} className={styles.picked}>
              <span>{nameOf(slug)}</span>
              <button
                ref={index === slugs.length - 1 ? lastRemoveRef : undefined}
                type="button"
                className={styles.button}
                aria-label={t('library.homebrew.removeLabel', { name: nameOf(slug) })}
                onClick={() => {
                  focusAfter.current = 'add';
                  onChange(slugs.filter((held) => held !== slug));
                }}
              >
                {t('library.homebrew.remove')}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className={styles.picked}>
        <PickButton
          label={addLabel}
          disabled={full}
          {...(full ? { describedBy: limitId } : {})}
          picker={{
            ...picker,
            only: (entry) => !slugs.includes(slugOf(entry)) && (only?.(entry) ?? true),
          }}
          buttonRef={addRef}
          onPick={(entry) => {
            if (slugs.length + 1 >= max) {
              focusAfter.current = 'lastRemove';
            }
            onChange([...slugs, slugOf(entry)]);
          }}
        />
        {full && (
          <p id={limitId} className={styles.none}>
            {t('library.homebrew.atMost', { max })}
          </p>
        )}
      </div>
    </fieldset>
  );
}
