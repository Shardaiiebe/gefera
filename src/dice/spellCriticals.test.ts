import { describe, expect, it } from 'vitest';
import { rollOutcome, type RollOutcome } from '@/rules/dice';
import { d20Parts } from '@/rules/rollPlans';
import type { SpellAttack, SpellPlan, SpellSection, SpellSectionKind } from '@/rules/spellRolls';
import { attackCriticals, copyKey, damageCritical, sectionKey } from './spellCriticals';

const section = (kind: SpellSectionKind, doubles: boolean): SpellSection => ({
  kind,
  roll: { label: { kind: 'damage', name: 'Bolt', copy: null, count: null, part: null }, parts: [] },
  doubles,
  half: false,
});

const attack: SpellAttack = { label: { kind: 'attack', name: 'Bolt', copy: null }, toHit: 7, damage: null };

const planOf = (attacks: number, sections: SpellSection[]): SpellPlan => ({
  main: { kind: 'attack', attacks: Array.from({ length: attacks }, () => attack) },
  rider: false,
  sections,
  bonusToOne: null,
  heals: [],
});

const d20 = (natural: number): RollOutcome => rollOutcome(d20Parts(7, 'none'), () => natural, { critical: false });

const HIT = section('hit', true);
const ANOTHER = section('another', false);

describe('attackCriticals', () => {
  it('ticks the parts that double after one attack', () => {
    expect(attackCriticals(planOf(1, [HIT, ANOTHER]), [d20(20)])).toEqual({ [copyKey(0)]: true, [sectionKey(HIT)]: true });
    expect(attackCriticals(planOf(1, [HIT, ANOTHER]), [d20(19)])).toEqual({ [copyKey(0)]: false, [sectionKey(HIT)]: false });
  });

  it('ticks each beam on its own natural 20 and leaves the parts alone', () => {
    expect(attackCriticals(planOf(2, [HIT]), [d20(5), d20(20)])).toEqual({ [copyKey(0)]: false, [copyKey(1)]: true });
  });
});

describe('damageCritical', () => {
  const landing = { [copyKey(0)]: true, [copyKey(1)]: false };

  it('uses what the attacks tick on landing while they are in the air', () => {
    expect(damageCritical(copyKey(0), { [copyKey(0)]: false }, landing)).toBe(true);
    expect(damageCritical(copyKey(1), { [copyKey(1)]: true }, landing)).toBe(false);
  });

  it("keeps the player's box for a part the attacks leave alone", () => {
    expect(damageCritical(sectionKey(HIT), { [sectionKey(HIT)]: true }, landing)).toBe(true);
    expect(damageCritical(sectionKey(HIT), {}, landing)).toBe(false);
  });

  it("uses the player's box once the attacks have landed", () => {
    expect(damageCritical(copyKey(0), { [copyKey(0)]: false }, null)).toBe(false);
    expect(damageCritical(copyKey(0), { [copyKey(0)]: true }, null)).toBe(true);
  });
});
