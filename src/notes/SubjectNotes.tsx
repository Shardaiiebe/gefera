import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { NoteAbout } from '@/domain/note';
import { NO_SUBJECTS } from '@/domain/noteSubjects';
import { useLiveValue } from '@/hooks/useLiveValue';
import { watchNotesAbout } from '@/platform/storage/notes';
import { NoteList } from './NoteList';

interface SubjectNotesProps {
  campaignId: string;
  about: NoteAbout;
  name: string;
  editable: boolean;
}

export function SubjectNotes({ campaignId, about, name, editable }: SubjectNotesProps) {
  const { t } = useTranslation();
  const [source] = useState(() => watchNotesAbout(campaignId, about));
  const notes = useLiveValue(source);

  return (
    <NoteList
      heading={t('notes.heading')}
      campaignId={campaignId}
      notes={notes}
      subject={{ about, name }}
      records={NO_SUBJECTS}
      editable={editable}
      filter="all"
      emptyText={t('notes.empty')}
    />
  );
}
