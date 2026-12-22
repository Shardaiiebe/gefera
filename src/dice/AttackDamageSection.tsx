import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { damageParts, type AttackDamagePlan } from '@/rules/attackRolls';
import { groupText, rollText, withBy } from '@/rules/dice';
import { DiceArea } from './DiceArea';
import { performRoll } from './roller';
import type { HistoryEntry } from './rollHistory';
import { CriticalCheck, RollResult } from './RollDialogParts';
import type { DiceThrow } from './useDiceThrow';
import parts from './RollDialogParts.module.scss';
import styles from './AttackDamageSection.module.scss';

interface AttackDamageSectionProps {
  name: string;
  by: string | null;
  damage: NonNullable<AttackDamagePlan>;
  critical: boolean;
  // While the attack's dice are in the air, the Critical they set on landing. A damage roll lands them first.
  landingCritical: boolean | null;
  onCritical: (critical: boolean) => void;
  rolled: HistoryEntry | null;
  onRolled: (entry: HistoryEntry) => void;
  dice: DiceThrow;
}

const DICE_SLOT = 'damage';

// An attack's damage: the grip of a versatile weapon, Critical and Roll damage, or a fixed amount or text the app
// doesn't roll.
export function AttackDamageSection({ name, by, damage, critical, landingCritical, onCritical, rolled, onRolled, dice }: AttackDamageSectionProps) {
  const { t } = useTranslation();
  const headingId = useId();
  const gripName = useId();
  const resultRef = useRef<HTMLDivElement>(null);
  const [grip, setGrip] = useState(0);
  const landed = dice.hides(rolled) ? null : rolled;

  useEffect(() => {
    if (landed !== null) {
      resultRef.current?.scrollIntoView({ block: 'nearest' });
    }
  }, [landed]);

  if (damage.kind !== 'rolled') {
    return (
      <section className={styles.section} aria-labelledby={headingId}>
        <h3 id={headingId} className={styles.heading}>
          {t('rolls.attack.damage')}
        </h3>
        <p className={styles.fixed}>
          {damage.kind === 'fixed' ? t('actionsTab.damageFlat', { amount: damage.amount, type: damage.type }) : damage.text}
        </p>
      </section>
    );
  }

  const { options } = damage;
  const option = options[grip] ?? options[0];
  const extras = option?.extras ?? [];

  function roll() {
    if (option !== undefined) {
      const label = withBy({ kind: 'damage', name, copy: null, count: null, part: null }, by);
      const entry = performRoll(damageParts(option), label, { critical: landingCritical ?? critical });
      onRolled(entry);
      dice.throwRoll(DICE_SLOT, [entry]);
    }
  }

  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <h3 id={headingId} className={styles.heading}>
        {t('rolls.attack.damage')}
      </h3>
      {options.length > 1 && (
        <fieldset className={styles.grips}>
          <legend className={styles.gripLegend}>{t('rolls.attack.gripLegend')}</legend>
          {options.map((each, index) => (
            <label key={index} className={parts.check}>
              <input
                type="radio"
                name={gripName}
                checked={grip === index}
                onChange={() => {
                  setGrip(index);
                }}
              />
              {[...(each.grip === null ? [] : [t(`rolls.attack.grips.${each.grip}`)]), each.parts.map((part) => rollText(part.spec)).join(' + ')].join(t('dice.separator'))}
            </label>
          ))}
        </fieldset>
      )}
      <CriticalCheck checked={critical} onChange={onCritical} />
      {critical &&
        extras.map((extra) => (
          <p key={extra.name} className={parts.line}>
            {t('rolls.attack.criticalDice', { name: extra.name, dice: groupText(extra.dice) })}
          </p>
        ))}
      <div className={styles.actions}>
        <button type="button" className={parts.secondary} onClick={roll}>
          {t('rolls.attack.rollDamage')}
        </button>
      </div>
      <DiceArea dice={dice} slot={DICE_SLOT} />
      {landed !== null && <RollResult ref={resultRef} entry={landed} inPlaceOfDice={dice.drew(landed)} />}
    </section>
  );
}
