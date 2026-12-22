import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { EntryType, LibraryEntry } from '@/domain/pack';
import type { Library } from '@/platform/storage/packs';
import {
  entrySummary,
  filterTypes,
  matchingName,
  namedPacks,
  nameLookup,
  ofPack,
  packChoices,
  packName,
  pinnedFirst,
  RESULTS_STEP,
  shownPack,
  sortedOfTypes,
  withoutNames,
  type EntrySummary,
  type LibraryFilter,
  type NameLookup,
  type PickerPins,
} from './libraryView';
import { SelectField } from './SelectField';
import styles from './LibraryBrowser.module.scss';

interface LibraryBrowserProps {
  library: Library;
  types: readonly EntryType[];
  filters: readonly LibraryFilter[] | null;
  packFilter?: boolean;
  focusSearch: boolean;
  taken?: readonly string[];
  held?: (entry: LibraryEntry) => boolean;
  summarize?: EntrySummary;
  // In place of "Nothing in the library yet." when none of the types is offered.
  emptyText?: string;
  pinned?: PickerPins;
  register?: (id: string, element: HTMLButtonElement | null) => void;
  onSelect: (entry: LibraryEntry, nameOf: NameLookup) => void;
}

const NO_NAMES: readonly string[] = [];

export function LibraryBrowser({
  library,
  types,
  filters,
  packFilter = false,
  focusSearch,
  taken = NO_NAMES,
  held,
  summarize = entrySummary,
  emptyText,
  pinned,
  register,
  onSelect,
}: LibraryBrowserProps) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<LibraryFilter>('all');
  const [packId, setPackId] = useState<string | null>(null);
  const [shownCount, setShownCount] = useState(RESULTS_STEP);
  const searchId = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  const rows = useRef(new Map<string, HTMLButtonElement>());
  const focusRow = useRef<string | null>(null);
  const nameOf = useMemo(() => nameLookup(library.entries), [library.entries]);
  const packs = useMemo(() => namedPacks(library), [library]);
  const choices = useMemo(() => packChoices(library, t), [library, t]);
  const chosenPack = shownPack(packId, choices);
  // A pack removed while it was chosen falls back to all packs.
  if (packId !== null && chosenPack === null) {
    setPackId(null);
  }
  const offered = useMemo(() => withoutNames(library.entries, taken), [library.entries, taken]);
  const inPack = useMemo(() => ofPack(offered, chosenPack), [offered, chosenPack]);
  const ofTypes = useMemo(() => sortedOfTypes(inPack, filterTypes(filter, types)), [inPack, filter, types]);
  const results = useMemo(() => matchingName(ofTypes, query), [ofTypes, query]);
  const groups = useMemo(() => pinnedFirst(results, pinned?.slugs ?? NO_NAMES), [results, pinned]);
  const ordered = useMemo(() => [...groups.pinned, ...groups.rest], [groups]);
  const shown = ordered.slice(0, shownCount);
  const anyOfType = offered.some((entry) => types.includes(entry.type));

  useEffect(() => {
    if (focusSearch) {
      searchRef.current?.focus();
    }
  }, [focusSearch]);

  useEffect(() => {
    const id = focusRow.current;
    focusRow.current = null;
    if (id !== null) {
      rows.current.get(id)?.focus();
    }
  });

  function registerRow(id: string, element: HTMLButtonElement | null) {
    if (element === null) {
      rows.current.delete(id);
    } else {
      rows.current.set(id, element);
    }
    register?.(id, element);
  }

  function rowsOf(entries: readonly LibraryEntry[]) {
    return entries.map((entry) => {
      const isHeld = held?.(entry) === true;
      return (
        <EntryRow
          key={entry.id}
          entry={entry}
          detail={t(isHeld ? 'library.rowHeld' : 'library.rowDetail', {
            summary: summarize(entry, t, nameOf),
            pack: packName(entry.packId, packs, t),
          })}
          held={isHeld}
          register={registerRow}
          onSelect={() => {
            onSelect(entry, nameOf);
          }}
        />
      );
    });
  }

  const status = !anyOfType
    ? (emptyText ?? t('library.empty'))
    : results.length === 0
      ? t('library.noMatch')
      : results.length > shown.length
        ? t('library.shown', { shown: shown.length, total: results.length })
        : '';

  return (
    <div className={styles.browser}>
      <div className={styles.field}>
        <label htmlFor={searchId} className={styles.label}>
          {t('library.search')}
        </label>
        <input
          ref={searchRef}
          id={searchId}
          type="search"
          className={styles.search}
          value={query}
          autoComplete="off"
          onChange={(event) => {
            setQuery(event.target.value);
            setShownCount(RESULTS_STEP);
          }}
        />
      </div>
      {packFilter && (
        <SelectField
          label={t('library.packFilter')}
          value={chosenPack ?? ''}
          choices={[
            { value: '', label: t('library.allPacks') },
            ...choices.map((choice) => ({ value: choice.id, label: choice.name })),
          ]}
          onChange={(value) => {
            setPackId(value === '' ? null : value);
            setShownCount(RESULTS_STEP);
          }}
        />
      )}
      {filters !== null && (
        <div role="group" aria-label={t('library.filterLabel')} className={styles.chips}>
          {filters.map((choice) => (
            <button
              key={choice}
              type="button"
              className={styles.chip}
              aria-pressed={choice === filter}
              onClick={() => {
                setFilter(choice);
                setShownCount(RESULTS_STEP);
              }}
            >
              {t(`library.filters.${choice}`)}
            </button>
          ))}
        </div>
      )}
      <p role="status" className={styles.status}>
        {status}
      </p>
      {pinned !== undefined && groups.pinned.length > 0 ? (
        <>
          <EntryGroup title={pinned.title}>{rowsOf(shown.slice(0, groups.pinned.length))}</EntryGroup>
          {shown.length > groups.pinned.length && <EntryGroup title={pinned.restTitle}>{rowsOf(shown.slice(groups.pinned.length))}</EntryGroup>}
        </>
      ) : (
        shown.length > 0 && <ul className={styles.list}>{rowsOf(shown)}</ul>
      )}
      {results.length > shown.length && (
        <button
          type="button"
          className={styles.more}
          onClick={() => {
            focusRow.current = ordered.slice(shownCount, shownCount + RESULTS_STEP).find((entry) => held?.(entry) !== true)?.id ?? null;
            setShownCount(shownCount + RESULTS_STEP);
          }}
        >
          {t('library.showMore')}
        </button>
      )}
    </div>
  );
}

function EntryGroup({ title, children }: { title: string; children: ReactNode }) {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className={styles.group}>
      <h3 id={headingId} className={styles.groupTitle}>
        {title}
      </h3>
      <ul className={styles.list}>{children}</ul>
    </section>
  );
}

function EntryRow({
  entry,
  detail,
  held,
  register,
  onSelect,
}: {
  entry: LibraryEntry;
  detail: string;
  held: boolean;
  register: (id: string, element: HTMLButtonElement | null) => void;
  onSelect: () => void;
}) {
  const detailId = useId();

  return (
    <li className={styles.row}>
      <span className={styles.text}>
        <span className={styles.name}>
          <button
            ref={(element) => {
              register(entry.id, element);
            }}
            type="button"
            className={styles.open}
            aria-describedby={detailId}
            disabled={held}
            onClick={onSelect}
          >
            {entry.entry.name}
          </button>
        </span>
        <span id={detailId} className={styles.detail}>
          {detail}
        </span>
      </span>
    </li>
  );
}
