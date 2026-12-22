import type { Character, Range } from '@/domain/character';

// SRD 5.1, Appendix PH-A: Conditions (pages 358 and 359). Exhaustion is a separate level.
export const CONDITIONS = [
  'blinded',
  'charmed',
  'deafened',
  'frightened',
  'grappled',
  'incapacitated',
  'invisible',
  'paralyzed',
  'petrified',
  'poisoned',
  'prone',
  'restrained',
  'stunned',
  'unconscious',
] as const;

export type Condition = (typeof CONDITIONS)[number];

export const INCAPACITATING: readonly Condition[] = [
  'incapacitated',
  'paralyzed',
  'petrified',
  'stunned',
  'unconscious',
];

// Level 6 is death (SRD 5.1 page 358).
export const EXHAUSTION: Range = { min: 0, max: 6 };

export function withCondition(conditions: readonly Condition[], condition: Condition, on: boolean): Condition[] {
  return CONDITIONS.filter((entry) => (entry === condition ? on : conditions.includes(entry)));
}

// Being incapacitated ends concentration (SRD 5.1 page 102).
export function setCondition(character: Character, condition: Condition, on: boolean): Character {
  const conditions = withCondition(character.conditions, condition, on);
  const endsConcentration = on && INCAPACITATING.includes(condition);
  return { ...character, conditions, concentration: endsConcentration ? null : character.concentration };
}

export function setExhaustion(character: Character, level: number): Character {
  return { ...character, exhaustion: Math.min(EXHAUSTION.max, Math.max(EXHAUSTION.min, level)) };
}

export function inListOrder(conditions: readonly Condition[]): Condition[] {
  return CONDITIONS.filter((entry) => conditions.includes(entry));
}

// The specific condition reads better than Incapacitated, which it includes.
export function incapacitatedBy(conditions: readonly Condition[]): Condition | null {
  const on = INCAPACITATING.filter((condition) => conditions.includes(condition));
  return on.find((condition) => condition !== 'incapacitated') ?? on[0] ?? null;
}

export function sameConditions(a: readonly Condition[], b: readonly Condition[]): boolean {
  return CONDITIONS.every((entry) => a.includes(entry) === b.includes(entry));
}

export function setConditions(character: Character, conditions: readonly Condition[], exhaustion: number): Character {
  const switched = CONDITIONS.reduce((current, condition) => {
    const on = conditions.includes(condition);
    return on === current.conditions.includes(condition) ? current : setCondition(current, condition, on);
  }, character);
  return setExhaustion(switched, exhaustion);
}
