import { useEffect, useRef, useState } from 'react';
import { withBy, type RollPart } from '@/rules/dice';
import { DiceArea } from './DiceArea';
import { performRoll } from './roller';
import type { HistoryEntry } from './rollHistory';
import { RollActions, RollDialogFrame, RollResult } from './RollDialogParts';
import { RollStatus } from './RollOutcomeView';
import type { SheetRolls } from './sheetRolls';
import { useDiceThrow } from './useDiceThrow';
import parts from './RollDialogParts.module.scss';

const SLOT = 'heal';

interface LineHealDialogProps {
  name: string;
  // The hit points the line gives, as its row says them at the spent slot.
  amount: string;
  // Null when the dice can't be rolled, and then there is only Close.
  rollParts: readonly RollPart[] | null;
  rolls: SheetRolls;
  // Heals by the total as one play change and returns the line saying what it applied, or why nothing was.
  onRolled: (total: number) => string;
  onClose: () => void;
}

// The healing a line's Use gives, rolled once after the Use and applied in the same tap, so it never heals twice.
export function LineHealDialog({ name, amount, rollParts, rolls, onRolled, onClose }: LineHealDialogProps) {
  const [shown, setShown] = useState<{ entry: HistoryEntry; applied: string } | null>(null);
  const dice = useDiceThrow();
  const closeRef = useRef<HTMLButtonElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const landed = shown === null || dice.hides(shown.entry) ? null : shown;
  const applied = landed?.applied ?? null;

  useEffect(() => {
    if (shown !== null) {
      closeRef.current?.focus();
    }
  }, [shown]);

  useEffect(() => {
    if (landed !== null) {
      resultRef.current?.scrollIntoView({ block: 'nearest' });
    }
  }, [landed]);

  function roll(rolled: readonly RollPart[]) {
    const entry = performRoll(rolled, withBy({ kind: 'healing', name }, rolls.by), { critical: false });
    setShown({ entry, applied: onRolled(entry.outcome.total) });
    dice.throwRoll(SLOT, [entry]);
  }

  return (
    <RollDialogFrame title={name} onClose={onClose}>
      <p className={parts.line}>{amount}</p>
      <RollActions
        onClose={onClose}
        onRoll={
          rollParts === null || shown !== null
            ? null
            : () => {
                roll(rollParts);
              }
        }
        rolled={shown !== null}
        closeRef={closeRef}
      />
      <DiceArea dice={dice} slot={SLOT} />
      {landed !== null && (
        <RollResult ref={resultRef} entry={landed.entry} inPlaceOfDice={dice.drew(landed.entry)}>
          <p className={parts.line}>{landed.applied}</p>
        </RollResult>
      )}
      <RollStatus roll={landed?.entry ?? null} after={applied === null ? [] : [applied]} />
    </RollDialogFrame>
  );
}
