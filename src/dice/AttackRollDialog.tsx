import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { DerivedAdvantage } from '@/rules/advantages';
import { attackLabel, attackParts, isCriticalHit, type AttackRollRequest } from '@/rules/attackRolls';
import type { RollMode } from '@/rules/dice';
import { AttackDamageSection } from './AttackDamageSection';
import { performLabelledRoll } from './roller';
import type { HistoryEntry } from './rollHistory';
import { D20_SLOT, D20Section, RollDialogFrame } from './RollDialogParts';
import { rollAdvantages } from './sheetRollText';
import { useDiceThrow } from './useDiceThrow';
import styles from './AttackRollDialog.module.scss';

interface AttackRollDialogProps {
  request: AttackRollRequest;
  advantages: readonly DerivedAdvantage[];
  by: string | null;
  onClose: () => void;
}

const NO_MARKERS = { tags: [], lines: [] };

const newest = (one: HistoryEntry | null, other: HistoryEntry | null) => ((one?.id ?? 0) > (other?.id ?? 0) ? one : other);

// The attack as a d20 roll, then its damage.
export function AttackRollDialog({ request, advantages, by, onClose }: AttackRollDialogProps) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<RollMode>('none');
  const [shown, setShown] = useState<HistoryEntry | null>(null);
  const [damage, setDamage] = useState<HistoryEntry | null>(null);
  const [critical, setCritical] = useState(false);
  const dice = useDiceThrow();
  const { name, plan, target, criticalRange } = request;
  const { tags, lines } = target === null ? NO_MARKERS : rollAdvantages(advantages, target, t);
  const criticalHit = shown !== null && isCriticalHit(shown.outcome, criticalRange);
  const status = newest(shown, damage);

  function rollAttack() {
    const entry = performLabelledRoll(attackParts(plan, mode), (outcome) => attackLabel(name, outcome, criticalRange, by));
    setShown(entry);
    setDamage(null);
    dice.throwRoll(D20_SLOT, [entry], {
      onLand: () => {
        setCritical(isCriticalHit(entry.outcome, criticalRange));
      },
    });
  }

  return (
    <RollDialogFrame title={request.title} onClose={onClose}>
      <D20Section
        tags={tags}
        lines={lines}
        mode={mode}
        onMode={setMode}
        onClose={onClose}
        onRoll={rollAttack}
        shown={shown}
        note={criticalHit && <p className={styles.criticalHit}>{t('rolls.attack.criticalHit')}</p>}
        status={{ roll: status, after: criticalHit && status === shown ? [t('rolls.attack.criticalHitAnnounce')] : [] }}
        dice={dice}
      >
        {plan.damage !== null && (
          <AttackDamageSection
            name={name}
            by={by}
            damage={plan.damage}
            critical={critical}
            landingCritical={dice.hides(shown) ? criticalHit : null}
            onCritical={setCritical}
            rolled={damage}
            onRolled={setDamage}
            dice={dice}
          />
        )}
      </D20Section>
    </RollDialogFrame>
  );
}
