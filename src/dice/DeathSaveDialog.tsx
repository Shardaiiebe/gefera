import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { DeathSaves } from '@/domain/play';
import type { DerivedAdvantage } from '@/rules/advantages';
import type { DeathSaveRoll } from '@/rules/deathSaves';
import type { RollMode } from '@/rules/dice';
import { formatBonus } from '@/rules/format';
import { deathSavePlan } from '@/rules/otherRolls';
import { deathSaveText } from './otherRollText';
import { performRoll } from './roller';
import type { HistoryEntry } from './rollHistory';
import { D20_SLOT, D20Section, RollDialogFrame } from './RollDialogParts';
import { rollAdvantages } from './sheetRollText';
import { useDiceThrow } from './useDiceThrow';
import parts from './RollDialogParts.module.scss';

export interface MarkedDeathSave {
  roll: DeathSaveRoll;
  saves: DeathSaves;
}

interface DeathSaveDialogProps {
  // The bonuses to every save, and their parts as a line ("Cloak of Protection +1").
  bonus: number;
  line: string | null;
  advantages: readonly DerivedAdvantage[];
  // Marks the rolled save on the sheet as one play change; null when the character no longer rolls one.
  onRolled: (entry: HistoryEntry) => MarkedDeathSave | null;
  onClose: () => void;
}

// The Roll dialog for a death save. It rolls once: each save is its own turn, so a second tap never marks two.
export function DeathSaveDialog({ bonus, line, advantages, onRolled, onClose }: DeathSaveDialogProps) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<RollMode>('none');
  const [shown, setShown] = useState<{ entry: HistoryEntry; marked: string | null } | null>(null);
  const { tags, lines } = rollAdvantages(advantages, { on: 'deathSave' }, t);
  const dice = useDiceThrow();
  const after = shown === null || shown.marked === null ? [] : [shown.marked];

  function rollNow() {
    const { label, parts: rolled } = deathSavePlan(mode, bonus);
    const entry = performRoll(rolled, label, { critical: false });
    const marked = onRolled(entry);
    setShown({ entry, marked: marked === null ? null : deathSaveText(marked.roll, marked.saves, t) });
    dice.throwRoll(D20_SLOT, [entry]);
  }

  return (
    <RollDialogFrame title={bonus === 0 ? t('deathSaves.rollTitle') : t('deathSaves.rollTitleBonus', { bonus: formatBonus(bonus) })} onClose={onClose}>
      {line !== null && <p className={parts.line}>{line}</p>}
      <D20Section
        tags={tags}
        lines={lines}
        mode={mode}
        onMode={setMode}
        onClose={onClose}
        onRoll={rollNow}
        shown={shown?.entry ?? null}
        once
        status={{ roll: shown?.entry ?? null, after }}
        dice={dice}
      >
        {!dice.hides(shown?.entry) &&
          after.map((text) => (
            <p key={text} className={parts.line}>
              {text}
            </p>
          ))}
      </D20Section>
    </RollDialogFrame>
  );
}
