'use client';

import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NotFoundView } from '@/components/NotFoundView';
import { PageHeader } from '@/components/PageHeader';
import { ScreenStatus } from '@/components/ScreenStatus';
import { NO_SUBJECTS } from '@/domain/noteSubjects';
import { useLiveValue } from '@/hooks/useLiveValue';
import { campaignHref } from '@/navigation/hrefs';
import { watchNoteSubjects, watchNotesPage } from '@/platform/storage/notes';
import { NoteList } from './NoteList';
import { NOTE_FILTERS, type NoteFilter } from './noteView';
import styles from './NotesScreen.module.scss';

export function NotesScreen() {
  const campaignId = useSearchParams().get('campaign') ?? '';
  return <NotesContent key={campaignId} campaignId={campaignId} />;
}

function NotesContent({ campaignId }: { campaignId: string }) {
  const { t } = useTranslation();
  const [source] = useState(() => watchNotesPage(campaignId));
  const [subjectsSource] = useState(() => watchNoteSubjects(campaignId));
  const live = useLiveValue(source);
  const subjects = useLiveValue(subjectsSource);
  const [filter, setFilter] = useState<NoteFilter>('all');

  if (live.status !== 'ready' || live.value === undefined) {
    return live.status === 'loading' ? (
      <ScreenStatus text={t('notes.loading')} busy />
    ) : live.status === 'failed' ? (
      <ScreenStatus text={t('notes.loadFailed')} busy={false} />
    ) : (
      <NotFoundView message={t('campaign.missing')} homeLabel={t('actions.home')} />
    );
  }
  const { campaign, notes } = live.value;

  return (
    <main className={styles.main}>
      <PageHeader
        up={{ href: campaignHref(campaign.id), label: t('notes.backTo', { name: campaign.name }) }}
        title={t('notes.heading')}
        subtitle={campaign.name}
      />
      <NoteList
        campaignId={campaign.id}
        notes={{ status: 'ready', value: notes }}
        subject={null}
        records={subjects.status === 'ready' ? subjects.value : NO_SUBJECTS}
        editable
        filter={filter}
        emptyText={t(filter === 'all' ? 'notes.empty' : 'notes.emptyFilter')}
        filters={<FilterChips value={filter} onChange={setFilter} />}
      />
    </main>
  );
}

function FilterChips({ value, onChange }: { value: NoteFilter; onChange: (filter: NoteFilter) => void }) {
  const { t } = useTranslation();

  return (
    <div role="group" aria-label={t('notes.filterLabel')} className={styles.chips}>
      {NOTE_FILTERS.map((filter) => (
        <button
          key={filter}
          type="button"
          className={styles.chip}
          aria-pressed={filter === value}
          onClick={() => {
            onChange(filter);
          }}
        >
          {t(`notes.filters.${filter}`)}
        </button>
      ))}
    </div>
  );
}
