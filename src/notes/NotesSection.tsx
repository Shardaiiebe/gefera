import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NO_SUBJECTS } from '@/domain/noteSubjects';
import { useLiveValue } from '@/hooks/useLiveValue';
import { notesHref } from '@/navigation/hrefs';
import { watchCampaignNotes, watchNoteSubjects } from '@/platform/storage/notes';
import { NoteList } from './NoteList';

const LATEST_COUNT = 3;

export function NotesSection({ campaignId }: { campaignId: string }) {
  const { t } = useTranslation();
  const [source] = useState(() => watchCampaignNotes(campaignId, LATEST_COUNT));
  const [subjectsSource] = useState(() => watchNoteSubjects(campaignId));
  const notes = useLiveValue(source);
  const subjects = useLiveValue(subjectsSource);
  const hasNotes = notes.status === 'ready' && notes.value.length > 0;

  return (
    <NoteList
      heading={t('notes.heading')}
      {...(hasNotes ? { all: { href: notesHref(campaignId), label: t('notes.all') } } : {})}
      campaignId={campaignId}
      notes={notes}
      subject={null}
      records={subjects.status === 'ready' ? subjects.value : NO_SUBJECTS}
      editable
      filter="all"
      emptyText={t('notes.empty')}
    />
  );
}
