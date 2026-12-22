import { useCallback, useEffect, useState } from 'react';
import { useReportError } from '@/errors/useReportError';
import { randomSeed } from '@/platform/random/randomSeed';
import type { RollOutcome } from '@/rules/dice';
import { after, clearStage, playOnStage, throwsDice, wakeDice } from './diceStage';
import { throwOf, type DiceThrowEvent } from './physicalDice';
import type { HistoryEntry } from './rollHistory';
import { throwSequence } from './throwSequence';

interface Pending extends DiceThrowEvent {
  // The dice area the dice land in.
  slot: string;
  ids: readonly number[];
}

export interface ThrowOptions {
  // The dice to throw when they differ from the entries' outcomes, such as one dart's roll shared by every dart.
  thrown?: readonly RollOutcome[];
  // What the result changes on screen besides itself, such as Critical ticked after a natural 20.
  onLand?: () => void;
}

export interface DiceThrow {
  pending: Pending | null;
  // Rolls already made and saved; only their results wait for the dice. A new throw cuts the one before short.
  throwRoll: (slot: string, entries: readonly HistoryEntry[], options?: ThrowOptions) => void;
  settle: () => void;
  // True while the entry's dice are in the air: its result, status line and history row wait.
  hides: (entry: HistoryEntry | null | undefined) => boolean;
  // True once the entry's dice were drawn: its result then takes the dice area's place at the same height.
  drew: (entry: HistoryEntry) => boolean;
}

// The dice of one dialog. Closing it cuts the throw short.
export function useDiceThrow(): DiceThrow {
  const report = useReportError();
  const [pending, setPending] = useState<Pending | null>(null);
  const [drawn, setDrawn] = useState<readonly number[]>([]);
  const [sequence] = useState(() => throwSequence<Pending>({ show: setPending, clear: clearStage, after }));

  useEffect(() => {
    if (pending !== null) {
      sequence.play(pending, () =>
        playOnStage(
          pending.event,
          (error) => {
            report(error, 'errors.diceNotShown');
          },
          () => {
            setDrawn((current) => [...current, ...pending.ids]);
          },
        ),
      );
    }
  }, [pending, report, sequence]);

  useEffect(
    () => () => {
      sequence.stop();
    },
    [sequence],
  );

  const throwRoll = useCallback(
    (slot: string, entries: readonly HistoryEntry[], options: ThrowOptions = {}) => {
      const ids = entries.map((entry) => entry.id);
      const dice = throwsDice()
        ? throwOf(options.thrown ?? entries.map((entry) => entry.outcome), { id: `roll-${ids.join('-')}`, seed: randomSeed(), createdAt: Date.now() })
        : null;
      if (dice !== null) {
        wakeDice();
      }
      sequence.start(dice === null ? null : { ...dice, slot, ids }, options.onLand);
    },
    [sequence],
  );

  return {
    pending,
    throwRoll,
    settle: sequence.settle,
    hides: (entry) => entry != null && pending?.ids.includes(entry.id) === true,
    drew: (entry) => drawn.includes(entry.id),
  };
}
