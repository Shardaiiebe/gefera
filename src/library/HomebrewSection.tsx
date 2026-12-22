import { useEffect, useId, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import type { HomebrewType } from '@/domain/homebrewForm';
import { HOMEBREW_PACKS_MAX, type HomebrewPack } from '@/domain/pack';
import { useReportError } from '@/errors/useReportError';
import { useBackToClose } from '@/hooks/useBackToClose';
import {
  createHomebrewPack,
  deleteHomebrewPack,
  renameHomebrewPack,
  type Library,
} from '@/platform/storage/packs';
import { HomebrewTypeDialog } from './homebrew/HomebrewTypeDialog';
import { HomebrewEditorDialog } from './HomebrewEditorDialog';
import { HomebrewExportDialog } from './HomebrewExportDialog';
import { HomebrewPackDialog } from './HomebrewPackDialog';
import { entryCount, sortPacks } from './packsView';
import styles from './HomebrewSection.module.scss';

interface HomebrewSectionProps {
  library: Library;
  status: string;
  headingRef: RefObject<HTMLHeadingElement | null>;
  onStatus: (status: string) => void;
  onChange: () => Promise<void>;
}

// Choosing a type swaps the editor in on the same history entry, so Back closes the whole flow.
type SectionView =
  | { kind: 'newPack' }
  | { kind: 'newEntry'; making: HomebrewType | null }
  | { kind: 'rename' | 'export' | 'delete'; pack: HomebrewPack };

const HEADING_KEY = 'heading';

function returnKey(view: SectionView): string {
  return 'pack' in view ? `${view.kind}:${view.pack.id}` : view.kind;
}

export function HomebrewSection({ library, status, headingRef, onStatus, onChange }: HomebrewSectionProps) {
  const { t } = useTranslation();
  const report = useReportError();
  const headingId = useId();
  const firstPackId = useId();
  const limitId = useId();
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const focusAfter = useRef<string | null>(null);
  const [view, setView] = useState<SectionView | null>(null);
  const [lastPackId, setLastPackId] = useState<string | null>(null);
  const dialog = useBackToClose(() => {
    focusAfter.current = view === null ? null : returnKey(view);
    setView(null);
  });
  const packs = sortPacks(library.homebrewPacks);
  const atLimit = packs.length >= HOMEBREW_PACKS_MAX;
  const defaultPackId = packs.find((pack) => pack.id === lastPackId)?.id ?? packs[0]?.id;

  useEffect(() => {
    const key = focusAfter.current;
    focusAfter.current = null;
    if (key === HEADING_KEY) {
      headingRef.current?.focus();
    } else if (key !== null) {
      buttons.current.get(key)?.focus();
    }
  });

  function register(key: string, element: HTMLButtonElement | null) {
    if (element === null) {
      buttons.current.delete(key);
    } else {
      buttons.current.set(key, element);
    }
  }

  function open(next: SectionView) {
    onStatus('');
    setView(next);
    dialog.open();
  }

  async function close(shown: SectionView, focusKey = returnKey(shown)) {
    focusAfter.current = focusKey;
    await dialog.close();
    setView(null);
  }

  async function remove(pack: HomebrewPack) {
    await dialog.close();
    setView(null);
    try {
      await deleteHomebrewPack(pack.id);
    } catch (error) {
      report(error);
      buttons.current.get(`delete:${pack.id}`)?.focus();
      return;
    }
    onStatus(t('library.homebrew.deleted', { name: pack.name }));
    await onChange();
    headingRef.current?.focus();
  }

  const shown = dialog.isOpen ? view : null;
  const shownCount = shown !== null && 'pack' in shown ? entryCount(library.entries, shown.pack.id) : 0;

  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <h2 ref={headingRef} id={headingId} tabIndex={-1} className={styles.heading}>
        {t('library.homebrew.heading')}
      </h2>
      <p className={styles.intro}>{t('library.homebrew.intro')}</p>
      <div className={styles.buttons}>
        <button
          ref={(element) => {
            register('newPack', element);
          }}
          type="button"
          className={styles.button}
          disabled={atLimit}
          {...(atLimit ? { 'aria-describedby': limitId } : {})}
          onClick={() => {
            open({ kind: 'newPack' });
          }}
        >
          {t('library.homebrew.newPack')}
        </button>
        <button
          ref={(element) => {
            register('newEntry', element);
          }}
          type="button"
          className={styles.button}
          disabled={defaultPackId === undefined}
          {...(defaultPackId === undefined ? { 'aria-describedby': firstPackId } : {})}
          onClick={() => {
            open({ kind: 'newEntry', making: null });
          }}
        >
          {t('library.homebrew.new')}
        </button>
        {atLimit && (
          <p id={limitId} className={styles.empty}>
            {t('library.homebrew.packLimit', { max: HOMEBREW_PACKS_MAX })}
          </p>
        )}
        {defaultPackId === undefined && (
          <p id={firstPackId} className={styles.empty}>
            {t('library.homebrew.makePackFirst')}
          </p>
        )}
      </div>
      <p role="status" className={styles.status}>
        {status}
      </p>
      {packs.length === 0 ? (
        <p className={styles.intro}>{t('library.homebrew.noPacks')}</p>
      ) : (
        <ul className={styles.list}>
          {packs.map((pack) => (
            <PackCard
              key={pack.id}
              pack={pack}
              count={entryCount(library.entries, pack.id)}
              register={register}
              onOpen={(kind) => {
                open({ kind, pack });
              }}
            />
          ))}
        </ul>
      )}
      {shown?.kind === 'newPack' && (
        <HomebrewPackDialog
          title={t('library.homebrew.packDialog.newTitle')}
          submitLabel={t('actions.create')}
          name=""
          otherNames={packs.map((pack) => pack.name)}
          save={createHomebrewPack}
          onSaved={async (name) => {
            await close(shown, packs.length + 1 >= HOMEBREW_PACKS_MAX ? HEADING_KEY : returnKey(shown));
            onStatus(t('library.homebrew.created', { name }));
            await onChange();
          }}
          onCancel={() => {
            void close(shown);
          }}
        />
      )}
      {shown?.kind === 'rename' && (
        <HomebrewPackDialog
          title={t('library.homebrew.packDialog.renameTitle', { name: shown.pack.name })}
          submitLabel={t('actions.save')}
          name={shown.pack.name}
          otherNames={packs.filter((pack) => pack.id !== shown.pack.id).map((pack) => pack.name)}
          save={(name) => renameHomebrewPack(shown.pack.id, name)}
          onSaved={async (name) => {
            await close(shown);
            onStatus(t('library.homebrew.renamed', { name }));
            await onChange();
          }}
          onCancel={() => {
            void close(shown);
          }}
        />
      )}
      {shown?.kind === 'export' && (
        <HomebrewExportDialog
          pack={shown.pack}
          entries={library.entries.filter((entry) => entry.packId === shown.pack.id)}
          onCancel={() => {
            void close(shown);
          }}
          onDone={async () => {
            await close(shown);
            onStatus(t('library.homebrew.exported', { count: shownCount }));
          }}
        />
      )}
      {shown?.kind === 'delete' && (
        <ConfirmDialog
          title={t('library.homebrew.deleteTitle', { name: shown.pack.name })}
          {...(shownCount > 0
            ? { message: [t('library.homebrew.entriesGo', { count: shownCount }), t('library.homebrew.keepsCopies')] }
            : {})}
          cancelLabel={t('actions.cancel')}
          actions={[
            {
              label: t('actions.delete'),
              kind: 'danger',
              onSelect: () => {
                void remove(shown.pack);
              },
            },
          ]}
          onCancel={() => {
            void close(shown);
          }}
        />
      )}
      {shown?.kind === 'newEntry' && shown.making === null && (
        <HomebrewTypeDialog
          onPick={(type) => {
            setView({ kind: 'newEntry', making: type });
          }}
          onCancel={() => {
            void close(shown);
          }}
        />
      )}
      {shown?.kind === 'newEntry' && shown.making !== null && defaultPackId !== undefined && (
        <HomebrewEditorDialog
          editing={{ kind: 'new', start: shown.making, packId: defaultPackId }}
          library={library}
          onCancel={() => {
            void close(shown);
          }}
          onSaved={async (entry) => {
            setLastPackId(entry.packId);
            await close(shown);
            onStatus(t('library.homebrew.saved', { name: entry.entry.name }));
            await onChange();
          }}
        />
      )}
    </section>
  );
}

function PackCard({
  pack,
  count,
  register,
  onOpen,
}: {
  pack: HomebrewPack;
  count: number;
  register: (key: string, element: HTMLButtonElement | null) => void;
  onOpen: (kind: 'rename' | 'export' | 'delete') => void;
}) {
  const { t } = useTranslation();
  const emptyId = useId();

  return (
    <li className={styles.card}>
      <div className={styles.top}>
        <h3 className={styles.name}>{pack.name}</h3>
        <div className={styles.actions}>
          <button
            ref={(element) => {
              register(`rename:${pack.id}`, element);
            }}
            type="button"
            className={styles.button}
            aria-label={t('library.homebrew.renameLabel', { name: pack.name })}
            onClick={() => {
              onOpen('rename');
            }}
          >
            {t('actions.rename')}
          </button>
          <button
            ref={(element) => {
              register(`export:${pack.id}`, element);
            }}
            type="button"
            className={styles.button}
            aria-label={t('library.homebrew.exportLabel', { name: pack.name })}
            disabled={count === 0}
            {...(count === 0 ? { 'aria-describedby': emptyId } : {})}
            onClick={() => {
              onOpen('export');
            }}
          >
            {t('library.homebrew.export')}
          </button>
          <button
            ref={(element) => {
              register(`delete:${pack.id}`, element);
            }}
            type="button"
            className={styles.button}
            aria-label={t('library.homebrew.deleteLabel', { name: pack.name })}
            onClick={() => {
              onOpen('delete');
            }}
          >
            {t('actions.delete')}
          </button>
        </div>
      </div>
      <p className={styles.meta}>
        {count === 0 ? t('library.homebrew.noEntries') : t('library.homebrew.packEntries', { count })}
      </p>
      {count === 0 && (
        <p id={emptyId} className={styles.meta}>
          {t('library.homebrew.nothingToExport')}
        </p>
      )}
    </li>
  );
}
