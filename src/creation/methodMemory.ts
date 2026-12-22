import { ABILITIES } from '@/rules/abilities';
import { keepFittingScores, type AbilityMethod, type AbilityRules, type AbilityScores } from '@/rules/abilityMethods';

export interface MethodMemory {
  method: AbilityMethod;
  scores: AbilityScores;
}

export interface MethodSwitch {
  scores: AbilityScores;
  memory: MethodMemory | null;
}

// Switching back to the method whose scores a switch emptied brings them back, so a mis-tap loses nothing.
export function switchMethod(
  draft: AbilityRules & { abilityScores: AbilityScores },
  method: AbilityMethod,
  memory: MethodMemory | null,
): MethodSwitch {
  const source = memory?.method === method ? memory.scores : draft.abilityScores;
  const scores = keepFittingScores({ abilityMethod: method, pointBuyBudget: draft.pointBuyBudget }, source);
  const changed = ABILITIES.some((ability) => scores[ability] !== draft.abilityScores[ability]);
  return { scores, memory: changed ? { method: draft.abilityMethod, scores: draft.abilityScores } : memory };
}
