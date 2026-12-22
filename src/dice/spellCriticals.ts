import type { RollOutcome } from '@/rules/dice';
import { attackCritical, type SpellPlan, type SpellSection } from '@/rules/spellRolls';

export type Criticals = Readonly<Record<string, boolean>>;

export const copyKey = (index: number) => `copy:${String(index)}`;
export const sectionKey = (section: Pick<SpellSection, 'kind'>) => `section:${section.kind}`;

export function doublingSections(plan: SpellPlan): SpellSection[] {
  const main = plan.main?.kind === 'section' ? [plan.main.section] : [];
  return [...main, ...plan.sections].filter((section) => section.doubles);
}

// What the spell's attacks tick on landing: each beam's own Critical, and with one attack the parts that double.
export function attackCriticals(plan: SpellPlan, outcomes: readonly RollOutcome[]): Criticals {
  const beams = outcomes.map((outcome, index) => [copyKey(index), attackCritical(outcome)] as const);
  const [only] = outcomes;
  const sections = only !== undefined && outcomes.length === 1 ? doublingSections(plan).map((section) => [sectionKey(section), attackCritical(only)] as const) : [];
  return Object.fromEntries([...beams, ...sections]);
}

// While the attacks' dice are in the air, damage uses what they tick on landing. After that the player's box wins.
export function damageCritical(key: string, ticked: Criticals, landing: Criticals | null): boolean {
  return landing?.[key] ?? ticked[key] === true;
}
