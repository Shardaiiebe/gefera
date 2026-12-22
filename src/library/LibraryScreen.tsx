'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { PageHeader } from '@/components/PageHeader';
import { ScreenStatus } from '@/components/ScreenStatus';
import { featureFormAt, isEditableHomebrew, levelRows } from '@/domain/homebrewForm';
import { slugOf } from '@/domain/library';
import { ENTRY_TYPES, isHomebrewPackId, type LibraryEntry } from '@/domain/pack';
import { useReportError } from '@/errors/useReportError';
import { useBackToClose } from '@/hooks/useBackToClose';
import { useLoaded } from '@/hooks/useLoaded';
import { SETTINGS_HREF } from '@/navigation/hrefs';
import { deleteHomebrewEntry, loadLibrary, type Library } from '@/platform/storage/packs';
import { EntryDialog, type EntryFocus } from './EntryDialog';
import { HomebrewCopyDialog } from './HomebrewCopyDialog';
import { HomebrewEditorDialog } from './HomebrewEditorDialog';
import { HomebrewSection } from './HomebrewSection';
import { LibraryBrowser } from './LibraryBrowser';
import { coreProblem, entryRuleName, entryTitle, LIBRARY_FILTERS, namedPacks, type NameLookup } from './libraryView';
import { PacksSection } from './PacksSection';
import { copyTargets } from './packsView';
import styles from './LibraryScreen.module.scss';

export function LibraryScreen() {
  const { t } = useTranslation();
  const library = useLoaded('all', loadLibrary, coreProblem);

  if (library.status !== 'ready') {
    return (
      <ScreenStatus
        text={t(library.status === 'loading' ? 'library.loading' : 'library.loadFailed')}
        busy={library.status === 'loading'}
      />
    );
  }

  return (
    <main className={styles.main}>
      <PageHeader up={{ href: SETTINGS_HREF, label: t('library.backToSettings') }} title={t('library.heading')} />
      <LibraryContent initial={library.value} />
    </main>
  );
}

type EntrySubView = 'edit' | 'delete' | 'copy';

// Edit, Delete, Copy and a level's Add feature swap into the entry dialog's place on their own history entry, so Back
// returns to the entry.
type EntryView = { kind: 'entry'; focus?: EntryFocus } | { kind: EntrySubView } | { kind: 'addFeature'; level: number };

function focusOf(view: EntryView): EntryFocus {
  switch (view.kind) {
    case 'entry':
      return 'edit';
    case 'addFeature':
      return { level: view.level };
    default:
      return view.kind;
  }
}

function LibraryContent({ initial }: { initial: Library }) {
  const { t } = useTranslation();
  const report = useReportError();
  const browseId = useId();
  const [library, setLibrary] = useState(initial);
  const [open, setOpen] = useState<{ entry: LibraryEntry; nameOf: NameLookup } | null>(null);
  const [view, setView] = useState<EntryView>({ kind: 'entry' });
  const [homebrewStatus, setHomebrewStatus] = useState('');
  const rows = useRef(new Map<string, HTMLButtonElement>());
  const homebrewHeading = useRef<HTMLHeadingElement>(null);
  const focusRow = useRef<string | null>(null);
  const latestLoad = useRef(0);
  const dialog = useBackToClose(() => {
    focusRow.current = open?.entry.id ?? null;
  });
  const subView = useBackToClose(() => {
    setView({ kind: 'entry', focus: focusOf(view) });
  });

  useEffect(() => {
    const id = focusRow.current;
    focusRow.current = null;
    if (id !== null) {
      rows.current.get(id)?.focus();
    }
  });

  async function reload() {
    try {
      setLibrary(await loadLibrary());
    } catch (error) {
      report(error);
    }
  }

  function backToEntry(focus: EntryFocus) {
    setView({ kind: 'entry', focus });
    void subView.close();
  }

  async function closeAll() {
    await subView.close();
    await dialog.close();
    setView({ kind: 'entry' });
  }

  async function remove(entry: LibraryEntry) {
    try {
      await deleteHomebrewEntry(entry.id);
    } catch (error) {
      report(error);
      backToEntry('delete');
      return;
    }
    await closeAll();
    setHomebrewStatus(t('library.homebrew.deleted', { name: entryTitle(entry) }));
    await reload();
    homebrewHeading.current?.focus();
  }

  const shown = dialog.isOpen ? open : null;
  const shownEntry = shown === null ? null : (library.entries.find((entry) => entry.id === shown.entry.id) ?? shown.entry);
  const levelled =
    shownEntry !== null && isEditableHomebrew(shownEntry) && (shownEntry.type === 'class' || shownEntry.type === 'subclass') ? shownEntry : null;
  const shownPackId = shown?.entry.packId ?? null;
  const targets =
    shownPackId !== null && isHomebrewPackId(shownPackId) ? copyTargets(library.homebrewPacks, shownPackId) : [];

  return (
    <>
      <PacksSection
        library={library}
        onChange={async () => {
          latestLoad.current += 1;
          const load = latestLoad.current;
          const next = await loadLibrary();
          if (load === latestLoad.current) {
            setLibrary(next);
          }
        }}
      />
      <HomebrewSection
        library={library}
        status={homebrewStatus}
        headingRef={homebrewHeading}
        onStatus={setHomebrewStatus}
        onChange={reload}
      />
      <section className={styles.browse} aria-labelledby={browseId}>
        <h2 id={browseId} className={styles.heading}>
          {t('library.browseHeading')}
        </h2>
        <LibraryBrowser
          library={library}
          types={ENTRY_TYPES}
          filters={LIBRARY_FILTERS}
          packFilter
          focusSearch={false}
          register={(id, element) => {
            if (element === null) {
              rows.current.delete(id);
            } else {
              rows.current.set(id, element);
            }
          }}
          onSelect={(entry, nameOf) => {
            setOpen({ entry, nameOf });
            setView({ kind: 'entry' });
            dialog.open();
          }}
        />
      </section>
      {shown !== null && view.kind === 'edit' && isEditableHomebrew(shown.entry) && (
        <HomebrewEditorDialog
          editing={{ kind: 'edit', entry: shown.entry }}
          library={library}
          onCancel={() => {
            backToEntry('edit');
          }}
          onSaved={async (saved) => {
            await closeAll();
            setHomebrewStatus(t('library.homebrew.saved', { name: saved.entry.name }));
            focusRow.current = saved.id;
            await reload();
          }}
        />
      )}
      {levelled !== null && view.kind === 'addFeature' && (
        <HomebrewEditorDialog
          editing={{
            kind: 'new',
            start: featureFormAt({ type: levelled.type, slug: slugOf(levelled) }, view.level),
            packId: levelled.packId,
          }}
          library={library}
          onCancel={() => {
            backToEntry({ level: view.level });
          }}
          onSaved={async (saved) => {
            setHomebrewStatus(t('library.homebrew.saved', { name: saved.entry.name }));
            await reload();
            backToEntry({ level: view.level });
          }}
        />
      )}
      {shown !== null && view.kind === 'delete' && (
        <ConfirmDialog
          title={t('library.homebrew.deleteTitle', { name: entryTitle(shown.entry) })}
          message={t('library.homebrew.keepsCopies')}
          cancelLabel={t('actions.cancel')}
          actions={[
            {
              label: t('actions.delete'),
              kind: 'danger',
              onSelect: () => {
                void remove(shown.entry);
              },
            },
          ]}
          onCancel={() => {
            backToEntry('delete');
          }}
        />
      )}
      {shown !== null && view.kind === 'copy' && (
        <HomebrewCopyDialog
          entry={shown.entry}
          targets={targets}
          onCancel={() => {
            backToEntry('copy');
          }}
          onCopied={async (target) => {
            await closeAll();
            setHomebrewStatus(t('library.homebrew.copied', { name: entryTitle(shown.entry), pack: target.name }));
            focusRow.current = shown.entry.id;
            await reload();
          }}
        />
      )}
      {shown !== null && view.kind === 'entry' && (
        <EntryDialog
          entry={shown.entry}
          packs={namedPacks(library)}
          ruleName={entryRuleName(shown.entry, library.packs)}
          nameOf={shown.nameOf}
          {...(view.focus === undefined ? {} : { focus: view.focus })}
          {...(levelled === null
            ? {}
            : {
                levels: {
                  rows: levelRows(levelled, library.entries),
                  onAddFeature: (level: number) => {
                    setView({ kind: 'addFeature', level });
                    subView.open();
                  },
                },
              })}
          {...(isEditableHomebrew(shown.entry)
            ? {
                onEdit: () => {
                  setView({ kind: 'edit' });
                  subView.open();
                },
              }
            : {})}
          {...(isHomebrewPackId(shown.entry.packId)
            ? {
                onDelete: () => {
                  setView({ kind: 'delete' });
                  subView.open();
                },
              }
            : {})}
          {...(targets.length > 0
            ? {
                onCopy: () => {
                  setView({ kind: 'copy' });
                  subView.open();
                },
              }
            : {})}
          onClose={() => {
            focusRow.current = shown.entry.id;
            void dialog.close();
          }}
        />
      )}
    </>
  );
}
