import type { TFunction } from 'i18next';
import type { LiveValue } from '@/hooks/liveValueState';

// The line shown instead of the list, or null when there are places to list.
export function placeListStatus(places: LiveValue<readonly unknown[]>, t: TFunction): string | null {
  switch (places.status) {
    case 'loading':
      return t('places.loading');
    case 'failed':
      return t('places.loadFailed');
    case 'ready':
      return places.value.length === 0 ? t('places.empty') : null;
  }
}

export function placeDeleteMessage(name: string, t: TFunction): string[] {
  return [t('places.deleteContents'), t('places.deleteNotes', { name }), t('gear.deleteForGood')];
}
