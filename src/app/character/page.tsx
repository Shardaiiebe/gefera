import { Suspense } from 'react';
import { CharacterScreen } from '@/characters/CharacterScreen';
import { ScreenStatus } from '@/components/ScreenStatus';
import { i18n } from '@/i18n/i18n';

export default function CharacterPage() {
  return (
    <Suspense fallback={<ScreenStatus text={i18n.t('character.loading')} busy />}>
      <CharacterScreen />
    </Suspense>
  );
}
