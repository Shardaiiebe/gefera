import { useTranslation } from 'react-i18next';
import type { HitPoints } from '@/domain/character';
import { hitPointsLine } from './allyView';

export function useHitPointsLine(hitPoints: HitPoints): string {
  const { t } = useTranslation();
  return hitPointsLine(hitPoints, {
    plain: ({ current, max }) => t('allies.hitPointsLine', { current, max }),
    withTemporary: ({ current, max, temporary }) => t('allies.hitPointsLineTemporary', { current, max, temporary }),
  });
}
