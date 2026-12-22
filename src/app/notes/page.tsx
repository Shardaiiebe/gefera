import { Suspense } from 'react';
import { ScreenStatus } from '@/components/ScreenStatus';
import { i18n } from '@/i18n/i18n';
import { NotesScreen } from '@/notes/NotesScreen';

export default function NotesPage() {
  return (
    <Suspense fallback={<ScreenStatus text={i18n.t('notes.loading')} busy />}>
      <NotesScreen />
    </Suspense>
  );
}
