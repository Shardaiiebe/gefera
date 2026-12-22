import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ABILITIES } from '@/rules/abilities';
import type { DerivedAdvantage } from '@/rules/advantages';
import { withBy, type RollMode } from '@/rules/dice';
import type { AppliedMoment } from '@/rules/rollMoments';
import { d20Plan, markerTarget } from '@/rules/rollPlans';
import { momentLines } from './initiativeRoll';
import { performRoll } from './roller';
import type { HistoryEntry } from './rollHistory';
import { D20_SLOT, D20Section, RollDialogFrame } from './RollDialogParts';
import { rollAdvantages, rollTitle } from './sheetRollText';
import { shownRoll, type SheetRoll } from './sheetRolls';
import { useDiceThrow } from './useDiceThrow';
import parts from './RollDialogParts.module.scss';
import styles from './RollDialog.module.scss';

const NO_ABILITY = '';

interface RollDialogProps {
  request: SheetRoll;
  advantages: readonly DerivedAdvantage[];
  onInitiative: () => readonly AppliedMoment[];
  by: string | null;
  onClose: () => void;
}

export function RollDialog({ request, advantages, onInitiative, by, onClose }: RollDialogProps) {
  const { t } = useTranslation();
  const lastMomentRef = useRef<HTMLParagraphElement>(null);
  const abilityId = useId();
  const [ability, setAbility] = useState(request.kind === 'tool' ? request.ability : null);
  const [mode, setMode] = useState<RollMode>('none');
  const [shown, setShown] = useState<HistoryEntry | null>(null);
  const [moments, setMoments] = useState<readonly AppliedMoment[]>([]);
  const { roll, bonus, line } = shownRoll(request, ability);
  const { tags, lines } = rollAdvantages(advantages, markerTarget(roll), t);
  const dice = useDiceThrow();
  const momentTexts = momentLines(moments, t);

  function rollNow() {
    const { label, parts: rolled } = d20Plan(roll, bonus, mode);
    const entry = performRoll(rolled, withBy(label, by), { critical: false });
    setShown(entry);
    setMoments(roll.kind === 'initiative' ? onInitiative() : []);
    dice.throwRoll(D20_SLOT, [entry]);
  }

  return (
    <RollDialogFrame title={rollTitle(roll, bonus, t)} onClose={onClose}>
      {line !== null && <p className={parts.line}>{line}</p>}
      {request.kind === 'tool' && (
        <div className={styles.field}>
          <label htmlFor={abilityId}>{t('sheet.toolAbility')}</label>
          <select
            id={abilityId}
            className={styles.select}
            value={ability ?? NO_ABILITY}
            onChange={(event) => {
              setAbility(ABILITIES.find((candidate) => candidate === event.target.value) ?? null);
            }}
          >
            {request.ability === null && <option value={NO_ABILITY}>{t('sheet.noAbility')}</option>}
            {ABILITIES.map((candidate) => (
              <option key={candidate} value={candidate}>
                {t(`abilities.${candidate}`)}
              </option>
            ))}
          </select>
        </div>
      )}
      <D20Section
        tags={tags}
        lines={lines}
        mode={mode}
        onMode={setMode}
        onClose={onClose}
        onRoll={rollNow}
        shown={shown}
        scrollTo={lastMomentRef}
        status={{ roll: shown, after: momentTexts }}
        dice={dice}
      >
        {!dice.hides(shown) &&
          momentTexts.map((text, index) => (
            <p key={text} ref={index === momentTexts.length - 1 ? lastMomentRef : null} className={parts.line}>
              {text}
            </p>
          ))}
      </D20Section>
    </RollDialogFrame>
  );
}
