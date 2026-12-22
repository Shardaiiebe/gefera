import { ABILITIES, type Ability } from './abilities';

export const ABILITY_METHODS = ['standardArray', 'pointBuy', 'manual'] as const;

export type AbilityMethod = (typeof ABILITY_METHODS)[number];

export interface AbilityRules {
  abilityMethod: AbilityMethod;
  pointBuyBudget: number;
}

export type AbilityScores = Readonly<Record<Ability, number | null>>;

// SRD 5.2.1, Character Creation, Step 3: Ability Scores, p. 21: the standard array, 27 points and the point costs.
export const STANDARD_ARRAY: readonly number[] = [15, 14, 13, 12, 10, 8];

const POINT_COSTS: ReadonlyMap<number, number> = new Map([
  [8, 0],
  [9, 1],
  [10, 2],
  [11, 3],
  [12, 4],
  [13, 5],
  [14, 7],
  [15, 9],
]);

export const POINT_BUY_SCORE = { min: 8, max: 15 } as const;

export const DEFAULT_POINT_BUY_BUDGET = 27;

export const POINT_BUY_BUDGET = { min: 0, max: 99 } as const;

export type ScoreRefusal =
  | { kind: 'range'; min: number; max: number }
  | { kind: 'pointBudget' }
  | { kind: 'notInArray'; values: readonly number[] }
  | { kind: 'arrayValueUsed'; value: number };

export function pointCost(score: number): number | null {
  return POINT_COSTS.get(score) ?? null;
}

// Every stored point-buy score has a cost, so a score without one never occurs here.
export function pointsSpent(scores: AbilityScores): number {
  return ABILITIES.reduce((sum, ability) => {
    const score = scores[ability];
    return score === null ? sum : sum + (pointCost(score) ?? 0);
  }, 0);
}

export function pointsLeft(scores: AbilityScores, budget: number): number {
  return budget - pointsSpent(scores);
}

export function freeArrayValues(scores: AbilityScores): number[] {
  return STANDARD_ARRAY.filter((value) => !ABILITIES.some((ability) => scores[ability] === value));
}

function withoutScore(scores: AbilityScores, ability: Ability): AbilityScores {
  return { ...scores, [ability]: null };
}

export function scoreRefusal(
  rules: AbilityRules,
  scores: AbilityScores,
  ability: Ability,
  score: number,
): ScoreRefusal | null {
  const others = withoutScore(scores, ability);
  switch (rules.abilityMethod) {
    case 'manual':
      return null;
    case 'standardArray':
      if (!STANDARD_ARRAY.includes(score)) {
        return { kind: 'notInArray', values: STANDARD_ARRAY };
      }
      return freeArrayValues(others).includes(score) ? null : { kind: 'arrayValueUsed', value: score };
    case 'pointBuy': {
      const cost = pointCost(score);
      if (cost === null) {
        return { kind: 'range', ...POINT_BUY_SCORE };
      }
      return cost > pointsLeft(others, rules.pointBuyBudget) ? { kind: 'pointBudget' } : null;
    }
  }
}

// In ability order, each score stays when it would be accepted if entered now.
export function keepFittingScores(rules: AbilityRules, scores: AbilityScores): Record<Ability, number | null> {
  const kept: Record<Ability, number | null> = { str: null, dex: null, con: null, int: null, wis: null, cha: null };
  for (const ability of ABILITIES) {
    const score = scores[ability];
    if (score !== null && scoreRefusal(rules, kept, ability, score) === null) {
      kept[ability] = score;
    }
  }
  return kept;
}

export function scoresFit(rules: AbilityRules, scores: AbilityScores): boolean {
  const kept = keepFittingScores(rules, scores);
  return ABILITIES.every((ability) => kept[ability] === scores[ability]);
}

export function budgetFits(scores: AbilityScores, budget: number): boolean {
  return budget >= pointsSpent(scores);
}
