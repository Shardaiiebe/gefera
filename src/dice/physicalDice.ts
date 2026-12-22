import type { DieType, RollEvent, RolledDie as ThrownDie, Skin } from 'pollyroll';
import type { RolledDie, RollOutcome, RollResult } from '@/rules/dice';

// pollyroll 0.6.2 README: "at most 30 dice are animated per tray (a d100 counts as two)", "at most 20 terms".
export const THROW_LIMITS = { bodies: 30, terms: 20 } as const;

export interface ThrowIds {
  id: string;
  seed: string;
  createdAt: number;
}

// `more` counts the dice rolled but not drawn.
export interface DiceThrowEvent {
  event: RollEvent;
  more: number;
}

interface Term {
  die: DieType;
  keep: string;
  values: number[];
}

const DIE_TYPES: Readonly<Record<number, DieType>> = { 4: 'd4', 6: 'd6', 8: 'd8', 10: 'd10', 12: 'd12', 20: 'd20', 100: 'd100' };

function runsBySides(dice: readonly RolledDie[]): RolledDie[][] {
  const runs: RolledDie[][] = [];
  for (const die of dice) {
    const last = runs.at(-1);
    if (last?.[0]?.sides === die.sides) {
      last.push(die);
    } else {
      runs.push([die]);
    }
  }
  return runs;
}

function keepText(result: RollResult, run: readonly RolledDie[]): string | null {
  const kept = run.filter((rolled) => rolled.kept).length;
  if (kept === run.length) {
    return '';
  }
  if (result.spec.mode === 'none') {
    return null;
  }
  return `${result.spec.mode === 'advantage' ? 'kh' : 'kl'}${String(kept)}`;
}

function termsOf(result: RollResult): Term[] | null {
  const terms: Term[] = [];
  for (const run of runsBySides(result.dice)) {
    const die = DIE_TYPES[run[0]?.sides ?? 0];
    const keep = keepText(result, run);
    if (die === undefined || keep === null) {
      return null;
    }
    terms.push({ die, keep, values: run.map((rolled) => rolled.value) });
  }
  return terms;
}

// The first dice that fit pollyroll's limits, in roll order. A term cut short loses its keep, which only fades dice.
function drawnTerms(terms: readonly Term[]): Term[] {
  const drawn: Term[] = [];
  let bodies = 0;
  for (const term of terms) {
    const cost = term.die === 'd100' ? 2 : 1;
    const room = Math.floor((THROW_LIMITS.bodies - bodies) / cost);
    if (drawn.length === THROW_LIMITS.terms || room === 0) {
      break;
    }
    const values = term.values.slice(0, room);
    drawn.push({ die: term.die, keep: values.length === term.values.length ? term.keep : '', values });
    bodies += values.length * cost;
  }
  return drawn;
}

const diceIn = (terms: readonly Term[]) => terms.reduce((sum, term) => sum + term.values.length, 0);

// The roll event that makes pollyroll draw our own values: it never rolls, it only throws dice that land on them.
// Null when there are no dice to throw.
export function throwOf(outcomes: readonly RollOutcome[], ids: ThrowIds): DiceThrowEvent | null {
  const parts = outcomes.flatMap((outcome) => outcome.parts);
  const terms: Term[] = [];
  for (const part of parts) {
    const partTerms = termsOf(part.result);
    if (partTerms === null) {
      return null;
    }
    terms.push(...partTerms);
  }
  const drawn = drawnTerms(terms);
  if (drawn.length === 0) {
    return null;
  }
  const modifier = parts.reduce((sum, part) => sum + part.result.spec.modifier, 0);
  const dice: ThrownDie[] = drawn.flatMap((term, group) => term.values.map((value) => ({ type: term.die, value, group, wave: 0 })));
  const constant = modifier === 0 ? '' : modifier > 0 ? `+${String(modifier)}` : String(modifier);
  return {
    event: {
      v: 1,
      id: ids.id,
      notation: drawn.map((term) => `${String(term.values.length)}${term.die}${term.keep}`).join('+') + constant,
      dice,
      modifier,
      seed: ids.seed,
      createdAt: ids.createdAt,
    },
    more: diceIn(terms) - diceIn(drawn),
  };
}

export function diceSkin(colours: { body: string; label: string }): Skin {
  return { material: 'plastic', color: colours.body, labelColor: colours.label, labelStyle: 'printed' };
}
