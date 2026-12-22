import { abilityModifier, type Ability } from './abilities';
import type { MarkerTarget } from './advantages';
import type { RollLabel, RollMode, RollPart } from './dice';
import { proficiencyMultiplier, type SkillId } from './skills';
import type { ToolProficiencyLevel } from './tools';

// A d20 roll from the sheet. A tool check carries the ability it is made with, or none.
export type D20Roll =
  | { kind: 'check' | 'save'; ability: Ability }
  | { kind: 'skill'; skill: SkillId }
  | { kind: 'initiative' }
  | { kind: 'tool'; name: string; ability: Ability | null };

export interface D20Plan {
  label: RollLabel;
  parts: RollPart[];
}

const D20 = { sides: 20, count: 1 };

export function d20Label(roll: D20Roll): RollLabel {
  return roll.kind === 'tool' ? { kind: 'tool', name: roll.name } : roll;
}

export function markerTarget(roll: D20Roll): MarkerTarget {
  switch (roll.kind) {
    case 'check':
    case 'tool':
      return { on: 'check', ability: roll.ability };
    case 'save':
      return { on: 'save', ability: roll.ability };
    case 'skill':
      return { on: 'skill', skill: roll.skill };
    case 'initiative':
      return { on: 'initiative' };
  }
}

// One d20 with the bonus the sheet shows, in the mode the player picked.
export function d20Parts(bonus: number, mode: RollMode): RollPart[] {
  return [{ spec: { dice: [D20], modifier: bonus, mode }, type: null }];
}

export function d20Plan(roll: D20Roll, bonus: number, mode: RollMode): D20Plan {
  return { label: d20Label(roll), parts: d20Parts(bonus, mode) };
}

// A line that rides on a weapon hit takes the critical of the weapon attack rolled just before it, which its label notes.
// A companion's or an ally's attack is never the character's own.
export function criticalAfter(history: readonly { label: RollLabel | null }[]): boolean {
  const [newest] = history;
  return newest?.label?.kind === 'attack' && newest.label.critical === true && newest.label.by === undefined;
}

export interface ToolRoll {
  name: string;
  proficiency: ToolProficiencyLevel;
}

// A tool check with the ability the player picks: that ability's modifier and the tool's proficiency, as toolBonus.
export function toolCheck(
  tool: ToolRoll,
  ability: Ability | null,
  abilityScores: Readonly<Record<Ability, number>>,
  proficiencyBonus: number,
): { roll: D20Roll; bonus: number } {
  return {
    roll: { kind: 'tool', name: tool.name, ability },
    bonus: (ability === null ? 0 : abilityModifier(abilityScores[ability])) + proficiencyMultiplier(tool.proficiency) * proficiencyBonus,
  };
}
