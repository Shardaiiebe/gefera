import { describe, expect, it } from 'vitest';
import { ABILITIES } from './abilities';
import { rollMarkers, type AdvantageMarker } from './advantages';
import { attackLabel } from './attackRolls';
import { rollOutcome, type RollLabel } from './dice';
import { criticalAfter, d20Label, d20Parts, d20Plan, markerTarget, toolCheck } from './rollPlans';
import { toolBonus } from './tools';

const SCORES = { str: 8, dex: 16, con: 12, int: 14, wis: 10, cha: 13 };

describe('d20Plan', () => {
  it('rolls one d20 with the bonus as its modifier, in the picked mode, untyped', () => {
    expect(d20Plan({ kind: 'save', ability: 'str' }, 5, 'none')).toEqual({
      label: { kind: 'save', ability: 'str' },
      parts: [{ spec: { dice: [{ sides: 20, count: 1 }], modifier: 5, mode: 'none' }, type: null }],
    });
    expect(d20Plan({ kind: 'initiative' }, -1, 'disadvantage').parts).toEqual([
      { spec: { dice: [{ sides: 20, count: 1 }], modifier: -1, mode: 'disadvantage' }, type: null },
    ]);
  });

  it('keeps the higher d20 with advantage and gives the natural of the kept one', () => {
    const { parts } = d20Plan({ kind: 'skill', skill: 'athletics' }, 5, 'advantage');
    const queue = [20, 4];
    const outcome = rollOutcome(parts, () => queue.shift() ?? 1, { critical: false });
    expect(outcome).toMatchObject({ total: 25, natural: 20, critical: false });
  });

  it('labels each kind, a tool check by its name only', () => {
    expect(d20Label({ kind: 'check', ability: 'dex' })).toEqual({ kind: 'check', ability: 'dex' });
    expect(d20Label({ kind: 'skill', skill: 'stealth' })).toEqual({ kind: 'skill', skill: 'stealth' });
    expect(d20Label({ kind: 'initiative' })).toEqual({ kind: 'initiative' });
    expect(d20Label({ kind: 'tool', name: "Thieves' tools", ability: 'dex' })).toEqual({ kind: 'tool', name: "Thieves' tools" });
  });
});

describe('d20Parts', () => {
  it('is the one part of a d20 plan, also for an attack', () => {
    expect(d20Parts(7, 'advantage')).toEqual(d20Plan({ kind: 'initiative' }, 7, 'advantage').parts);
  });
});

describe('criticalAfter', () => {
  const attack: RollLabel = { kind: 'attack', name: 'Longsword', copy: null };
  const critical: RollLabel = { ...attack, critical: true };

  it('takes a critical after a labelled weapon attack with a critical as the newest roll', () => {
    expect(criticalAfter([{ label: critical }])).toBe(true);
    expect(criticalAfter([{ label: attack }])).toBe(false);
    expect(criticalAfter([{ label: { kind: 'initiative' } }, { label: critical }])).toBe(false);
  });

  it("takes no critical after a companion's or an ally's critical attack", () => {
    expect(criticalAfter([{ label: { ...critical, by: 'Wolf' } }])).toBe(false);
    expect(criticalAfter([{ label: null }])).toBe(false);
    expect(criticalAfter([])).toBe(false);
  });

  it("takes no critical after a spell attack's natural 20, whose label has no flag", () => {
    const queue = [20];
    const twenty = rollOutcome(d20Parts(7, 'none'), () => queue.shift() ?? 1, { critical: false });
    const fireBolt = [{ label: { kind: 'attack', name: 'Fire Bolt', copy: null } as const, outcome: twenty }];
    expect(twenty.natural).toBe(20);
    expect(criticalAfter(fireBolt)).toBe(false);
  });

  it("takes a critical after an attack in the weapon's critical range, which its label notes", () => {
    const queue = [19, 18];
    const nineteen = rollOutcome(d20Parts(5, 'none'), () => queue.shift() ?? 1, { critical: false });
    const eighteen = rollOutcome(d20Parts(5, 'none'), () => queue.shift() ?? 1, { critical: false });
    expect(nineteen.natural).toBeNull();
    expect(attackLabel('Longsword', nineteen, 19, null)).toEqual({ kind: 'attack', name: 'Longsword', copy: null, critical: true });
    expect(attackLabel('Longsword', nineteen, 20, null)).toEqual(attack);
    expect(criticalAfter([{ label: attackLabel('Longsword', nineteen, 19, null) }])).toBe(true);
    expect(criticalAfter([{ label: attackLabel('Longsword', nineteen, 20, null) }])).toBe(false);
    expect(criticalAfter([{ label: attackLabel('Longsword', eighteen, 18, null) }])).toBe(true);
  });
});

describe('markerTarget', () => {
  it('makes a tool check a check with its ability, or with none', () => {
    expect(markerTarget({ kind: 'tool', name: "Smith's tools", ability: 'str' })).toEqual({ on: 'check', ability: 'str' });
    expect(markerTarget({ kind: 'tool', name: 'Lute', ability: null })).toEqual({ on: 'check', ability: null });
    expect(markerTarget({ kind: 'check', ability: 'wis' })).toEqual({ on: 'check', ability: 'wis' });
    expect(markerTarget({ kind: 'save', ability: 'con' })).toEqual({ on: 'save', ability: 'con' });
    expect(markerTarget({ kind: 'skill', skill: 'arcana' })).toEqual({ on: 'skill', skill: 'arcana' });
    expect(markerTarget({ kind: 'initiative' })).toEqual({ on: 'initiative' });
  });

  it("gives a tool check the markers of the ability it is made with after a switch", () => {
    const rage: AdvantageMarker = { kind: 'advantage', on: 'check', ability: 'str', skill: null, weapon: null, against: null };
    const tool = { name: "Smith's tools", proficiency: 'proficient' } as const;
    expect(rollMarkers([rage], markerTarget(toolCheck(tool, 'str', SCORES, 2).roll)).always).toEqual([rage]);
    expect(rollMarkers([rage], markerTarget(toolCheck(tool, 'int', SCORES, 2).roll)).always).toEqual([]);
  });
});

describe('toolCheck', () => {
  it("adds the proficiency bonus, twice with expertise, to the picked ability's modifier", () => {
    const thieves = { name: "Thieves' tools", proficiency: 'proficient' } as const;
    expect(toolCheck(thieves, 'dex', SCORES, 2)).toEqual({ roll: { kind: 'tool', name: "Thieves' tools", ability: 'dex' }, bonus: 5 });
    expect(toolCheck(thieves, 'str', SCORES, 2)).toEqual({ roll: { kind: 'tool', name: "Thieves' tools", ability: 'str' }, bonus: 1 });
    expect(toolCheck({ ...thieves, proficiency: 'expertise' }, 'int', SCORES, 3).bonus).toBe(8);
  });

  it('is the proficiency alone without an ability', () => {
    expect(toolCheck({ name: 'Lute', proficiency: 'proficient' }, null, SCORES, 2)).toEqual({
      roll: { kind: 'tool', name: 'Lute', ability: null },
      bonus: 2,
    });
  });
});

describe('toolCheck against the sheet', () => {
  it("rolls the bonus the tool row shows, with the tool's usual ability or none", () => {
    for (const proficiency of ['proficient', 'expertise'] as const) {
      for (const ability of [...ABILITIES, null]) {
        expect(toolCheck({ name: 'Tool', proficiency }, ability, SCORES, 3).bonus).toBe(toolBonus({ proficiency, ability }, SCORES, 3));
      }
    }
  });
});
