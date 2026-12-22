import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { dismissHandlers } from '@/components/dialogDismiss';
import type { EntryType, LibraryEntry } from '@/domain/pack';
import { useLoaded } from '@/hooks/useLoaded';
import { loadCampaignLibrary, type CampaignLibrary, type Library } from '@/platform/storage/packs';
import { LibraryBrowser } from './LibraryBrowser';
import {
  coreProblem,
  narrowedEntries,
  pickerNarrows,
  shownInCampaign,
  type EntrySummary,
  type LibraryFilter,
  type PickerNarrow,
  type PickerPins,
} from './libraryView';
import styles from './LibraryPickerDialog.module.scss';

export type { PickerNarrow } from './libraryView';

function campaignView(library: CampaignLibrary, only: ((entry: LibraryEntry) => boolean) | undefined): Library {
  const shown = shownInCampaign(library.entries, library.campaign);
  return { ...library, entries: only === undefined ? shown : shown.filter(only) };
}

interface LibraryPickerDialogProps {
  campaignId: string;
  title: string;
  types: readonly EntryType[];
  filters: readonly LibraryFilter[] | null;
  taken?: readonly string[];
  only?: (entry: LibraryEntry) => boolean;
  held?: (entry: LibraryEntry) => boolean;
  summarize?: EntrySummary;
  emptyText?: string;
  refusal: string | null;
  narrow?: PickerNarrow | readonly PickerNarrow[] | undefined;
  pinned?: PickerPins;
  onPick: (entry: LibraryEntry) => void;
  onCancel: () => void;
}

// Shown while mounted and closed by unmounting, like FormDialog. It sits on the body, outside any dialog or form it is
// opened from, so Enter in its search can't submit that form.
export function LibraryPickerDialog({
  campaignId,
  title,
  types,
  filters,
  taken,
  only,
  held,
  summarize,
  emptyText,
  refusal,
  narrow,
  pinned,
  onPick,
  onCancel,
}: LibraryPickerDialogProps) {
  const { t } = useTranslation();
  const library = useLoaded(campaignId, () => loadCampaignLibrary(campaignId).then((loaded) => campaignView(loaded, only)), coreProblem);
  const narrows = useMemo(() => pickerNarrows(narrow), [narrow]);
  const [switchedOn, setSwitchedOn] = useState<readonly boolean[]>([]);
  const loaded = library.status === 'ready' ? library.value : null;
  const shown = useMemo(
    () =>
      loaded === null || narrows.length === 0
        ? loaded
        : { ...loaded, entries: narrowedEntries(loaded.entries, narrows, switchedOn) },
    [loaded, narrows, switchedOn],
  );

  return (
    <PickerFrame
      title={title}
      refusal={refusal}
      before={narrows.map(({ label }, index) => (
        <label key={label} className={styles.switch}>
          <input
            type="checkbox"
            role="switch"
            checked={switchedOn[index] === true}
            onChange={(event) => {
              const { checked } = event.target;
              setSwitchedOn((current) => narrows.map((_, at) => (at === index ? checked : current[at] === true)));
            }}
          />
          {label}
        </label>
      ))}
      onCancel={onCancel}
    >
      {shown !== null ? (
        <LibraryBrowser
          library={shown}
          types={types}
          filters={filters}
          {...(taken === undefined ? {} : { taken })}
          {...(held === undefined ? {} : { held })}
          {...(summarize === undefined ? {} : { summarize })}
          {...(emptyText === undefined ? {} : { emptyText })}
          {...(pinned === undefined ? {} : { pinned })}
          focusSearch
          onSelect={onPick}
        />
      ) : (
        <p className={styles.status} aria-busy={library.status === 'loading'}>
          {t(library.status === 'loading' ? 'library.loading' : 'library.loadFailed')}
        </p>
      )}
    </PickerFrame>
  );
}

interface LibraryPagePickerDialogProps {
  library: Library;
  title: string;
  types: readonly EntryType[];
  only?: (entry: LibraryEntry) => boolean;
  onPick: (entry: LibraryEntry) => void;
  onCancel: () => void;
}

// The same picker over the Library page's whole library, which belongs to no campaign.
export function LibraryPagePickerDialog({ library, title, types, only, onPick, onCancel }: LibraryPagePickerDialogProps) {
  const shown = useMemo(() => (only === undefined ? library : { ...library, entries: library.entries.filter(only) }), [library, only]);

  return (
    <PickerFrame title={title} refusal={null} onCancel={onCancel}>
      <LibraryBrowser library={shown} types={types} filters={null} focusSearch onSelect={onPick} />
    </PickerFrame>
  );
}

export function PickerFrame({
  title,
  refusal,
  before,
  onCancel,
  children,
}: {
  title: string;
  refusal: string | null;
  before?: ReactNode;
  onCancel: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog !== null && !dialog.open) {
      dialog.showModal();
    }
  }, []);

  return createPortal(
    <dialog ref={dialogRef} className={styles.dialog} aria-labelledby={titleId} {...dismissHandlers(onCancel)}>
      <h2 id={titleId} className={styles.title}>
        {title}
      </h2>
      {before}
      <div className={styles.body}>{children}</div>
      <p role="status" className={styles.refusal}>
        {refusal}
      </p>
      <div className={styles.actions}>
        <button type="button" className={styles.cancel} onClick={onCancel}>
          {t('actions.cancel')}
        </button>
      </div>
    </dialog>,
    document.body,
  );
}
