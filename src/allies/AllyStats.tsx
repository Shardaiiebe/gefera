import { useTranslation } from 'react-i18next';
import { ALLY_LIMITS, type Ally } from '@/domain/ally';
import { adjustAllyHitPoints, setAllyHitPoints } from '@/platform/storage/allies';
import { CreatureCombatCard } from './CreatureCombatCard';

export function AllyStats({ ally }: { ally: Ally }) {
  const { t } = useTranslation();
  const playValues = !ally.setAside;

  return (
    <CreatureCombatCard
      hitPoints={ally.hitPoints}
      limits={ALLY_LIMITS.hitPoints}
      playValues={playValues}
      currentTypable
      maxNote={null}
      note={null}
      armorClass={ally.armorClass}
      speed={ally.speed === '' ? t('sheet.notSet') : ally.speed}
      initiative={ally.initiativeBonus}
      onAdjust={(direction, amount) => adjustAllyHitPoints(ally.id, direction, amount)}
      onSetPart={(part, value) => setAllyHitPoints(ally.id, part, value)}
    />
  );
}
