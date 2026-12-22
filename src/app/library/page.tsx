import { Suspense } from 'react';
import { ScreenStatus } from '@/components/ScreenStatus';
import { i18n } from '@/i18n/i18n';
import { LibraryScreen } from '@/library/LibraryScreen';

export default function LibraryPage() {
  return (
    <Suspense fallback={<ScreenStatus text={i18n.t('library.loading')} busy />}>
      <LibraryScreen />
    </Suspense>
  );
}
