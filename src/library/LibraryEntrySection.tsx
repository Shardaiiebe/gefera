import { useId, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { isCorePackId, packIdOf, type LibraryRef } from '@/domain/pack';
import { useLoaded } from '@/hooks/useLoaded';
import { loadLibrary, type Library } from '@/platform/storage/packs';
import { EntryText } from './EntryText';
import { coreProblem, nameLookup } from './libraryView';
import styles from './LibraryEntrySection.module.scss';

export function LibraryEntrySection({ libraryRef }: { libraryRef: LibraryRef }) {
  const { t } = useTranslation();
  const headingId = useId();
  const library = useLoaded('all', loadLibrary, coreProblem);

  return (
    <section aria-labelledby={headingId} className={styles.section}>
      <h3 id={headingId} className={styles.heading}>
        {t('library.fromLibrary')}
      </h3>
      {library.status === 'ready' ? (
        <LoadedEntry library={library.value} entryId={libraryRef.entryId} />
      ) : (
        <p className={styles.status} aria-busy={library.status === 'loading'}>
          {t(library.status === 'loading' ? 'library.entryLoading' : 'library.loadFailed')}
        </p>
      )}
    </section>
  );
}

function LoadedEntry({ library, entryId }: { library: Library; entryId: string }) {
  const { t } = useTranslation();
  const nameOf = useMemo(() => nameLookup(library.entries), [library.entries]);
  const entry = library.entries.find((candidate) => candidate.id === entryId);

  if (entry !== undefined) {
    return <EntryText entry={entry} nameOf={nameOf} />;
  }
  const packId = packIdOf(entryId);
  const coreMissing =
    library.coreFailure !== null && isCorePackId(packId) && !library.packs.some((pack) => pack.id === packId);
  return <p className={styles.status}>{t(coreMissing ? 'library.loadFailed' : 'library.notInLibrary')}</p>;
}
