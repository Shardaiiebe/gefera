import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { creatureTraitOptions, matchingTraits, type TraitOption } from '@/domain/homebrewForm';
import type { LibraryEntry } from '@/domain/pack';
import { useBackToClose } from '@/hooks/useBackToClose';
import { PickerFrame } from '../LibraryPickerDialog';
import { RESULTS_STEP } from '../libraryView';
import type { AlsoAddProps } from './parts';
import browser from '../LibraryBrowser.module.scss';
import styles from './homebrew.module.scss';

interface TraitPickButtonProps extends AlsoAddProps {
  entries: readonly LibraryEntry[];
  // The names of the traits the creature has already.
  taken: readonly string[];
  onPick: (option: TraitOption) => void;
}

// Opens a picker of the traits the library's creatures have. Cancel or Back returns focus here; a pick leaves focus to
// the caller.
export function TraitPickButton({ entries, taken, disabled, describedBy, onPick }: TraitPickButtonProps) {
  const { t } = useTranslation();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const focusButton = useRef(false);
  const dialog = useBackToClose(() => {
    focusButton.current = true;
  });

  useEffect(() => {
    if (focusButton.current) {
      focusButton.current = false;
      buttonRef.current?.focus();
    }
  });

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={styles.button}
        disabled={disabled}
        aria-describedby={describedBy}
        onClick={() => {
          dialog.open();
        }}
      >
        {t('library.homebrew.creature.addTraitFrom')}
      </button>
      {dialog.isOpen && (
        <TraitPickerDialog
          entries={entries}
          taken={taken}
          onPick={(option) => {
            onPick(option);
            void dialog.close();
          }}
          onCancel={() => {
            focusButton.current = true;
            void dialog.close();
          }}
        />
      )}
    </>
  );
}

function TraitPickerDialog({
  entries,
  taken,
  onPick,
  onCancel,
}: {
  entries: readonly LibraryEntry[];
  taken: readonly string[];
  onPick: (option: TraitOption) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const options = useMemo(() => creatureTraitOptions(entries, taken), [entries, taken]);
  const [query, setQuery] = useState('');
  const [shownCount, setShownCount] = useState(RESULTS_STEP);
  const searchId = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  const rows = useRef(new Map<string, HTMLButtonElement>());
  const focusRow = useRef<string | null>(null);
  const results = useMemo(() => matchingTraits(options, query), [options, query]);
  const shown = results.slice(0, shownCount);

  useEffect(() => {
    searchRef.current?.focus();
  }, []);

  useEffect(() => {
    const name = focusRow.current;
    focusRow.current = null;
    if (name !== null) {
      rows.current.get(name)?.focus();
    }
  });

  const status =
    options.length === 0
      ? t('library.homebrew.creature.noTraitsToPick')
      : results.length === 0
        ? t('library.noMatch')
        : results.length > shown.length
          ? t('library.shown', { shown: shown.length, total: results.length })
          : '';

  return (
    <PickerFrame title={t('library.homebrew.creature.addTraitFrom')} refusal={null} onCancel={onCancel}>
      <div className={browser.browser}>
        <div className={browser.field}>
          <label htmlFor={searchId} className={browser.label}>
            {t('library.search')}
          </label>
          <input
            ref={searchRef}
            id={searchId}
            type="search"
            className={browser.search}
            value={query}
            autoComplete="off"
            onChange={(event) => {
              setQuery(event.target.value);
              setShownCount(RESULTS_STEP);
            }}
          />
        </div>
        <p role="status" className={browser.status}>
          {status}
        </p>
        {shown.length > 0 && (
          <ul className={browser.list}>
            {shown.map((option) => (
              <TraitRow
                key={option.name}
                option={option}
                buttonRef={(element) => {
                  if (element === null) {
                    rows.current.delete(option.name);
                  } else {
                    rows.current.set(option.name, element);
                  }
                }}
                onPick={() => {
                  onPick(option);
                }}
              />
            ))}
          </ul>
        )}
        {results.length > shown.length && (
          <button
            type="button"
            className={browser.more}
            onClick={() => {
              focusRow.current = results[shownCount]?.name ?? null;
              setShownCount(shownCount + RESULTS_STEP);
            }}
          >
            {t('library.showMore')}
          </button>
        )}
      </div>
    </PickerFrame>
  );
}

function TraitRow({
  option,
  buttonRef,
  onPick,
}: {
  option: TraitOption;
  buttonRef: (element: HTMLButtonElement | null) => void;
  onPick: () => void;
}) {
  const { t } = useTranslation();
  const detailId = useId();

  return (
    <li className={browser.row}>
      <span className={browser.text}>
        <span className={browser.name}>
          <button ref={buttonRef} type="button" className={browser.open} aria-describedby={detailId} onClick={onPick}>
            {option.name}
          </button>
        </span>
        <span id={detailId} className={browser.detail}>
          {t('library.homebrew.creature.traitFrom', { name: option.creature })}
        </span>
      </span>
    </li>
  );
}
