import { describe, expect, it } from 'vitest';
import { i18n } from '@/i18n/i18n';
import type { DerivedAdvantage } from '@/rules/advantages';
import { markerTarget } from '@/rules/rollPlans';
import { creatureAttackRequest, rollAdvantages, rollButtonName, rollTitle } from './sheetRollText';
import { shownRoll, type SheetRoll } from './sheetRolls';

const t = i18n.t;
const SCORES = { str: 8, dex: 16, con: 12, int: 14, wis: 10, cha: 13 };

const thieves: SheetRoll = {
  kind: 'tool',
  tool: { name: "Thieves' tools", proficiency: 'proficient' },
  ability: 'dex',
  abilityScores: SCORES,
  proficiencyBonus: 2,
};

function marker(patch: Partial<DerivedAdvantage>): DerivedAdvantage {
  return { kind: 'advantage', on: 'check', ability: null, skill: null, weapon: null, against: null, source: { id: 'x', name: 'Rage', level: null }, ...patch };
}

describe('rollButtonName', () => {
  it('holds the visible number', () => {
    const d20 = (roll: Extract<SheetRoll, { kind: 'd20' }>['roll']): SheetRoll => ({ kind: 'd20', roll, bonus: 5, line: null });
    expect(rollButtonName(d20({ kind: 'save', ability: 'str' }), '+5', t)).toBe('Roll Strength save +5');
    expect(rollButtonName(d20({ kind: 'skill', skill: 'athletics' }), '+5', t)).toBe('Roll Athletics check +5');
    expect(rollButtonName(d20({ kind: 'initiative' }), '+2', t)).toBe('Roll initiative +2');
    expect(rollButtonName(thieves, '+5', t)).toBe("Roll Thieves' tools check +5");
  });

  it("names an ability check's number as the modifier, which Jack of All Trades can add to", () => {
    expect(rollButtonName({ kind: 'd20', roll: { kind: 'check', ability: 'cha' }, bonus: 2, line: null }, '+1', t)).toBe(
      'Roll Charisma check, modifier +1',
    );
  });
});

describe('rollTitle and shownRoll', () => {
  it('titles the roll with the bonus it rolls', () => {
    expect(rollTitle({ kind: 'check', ability: 'str' }, 3, t)).toBe('Strength check +3');
    expect(rollTitle({ kind: 'save', ability: 'wis' }, -1, t)).toBe('Wisdom save -1');
    expect(rollTitle({ kind: 'skill', skill: 'sleight-of-hand' }, 0, t)).toBe('Sleight of Hand check +0');
    expect(rollTitle({ kind: 'initiative' }, 2, t)).toBe('Initiative +2');
  });

  it("follows a tool check's ability as the player switches it", () => {
    const usual = shownRoll(thieves, 'dex');
    expect(rollTitle(usual.roll, usual.bonus, t)).toBe("Thieves' tools check +5");
    const switched = shownRoll(thieves, 'int');
    expect(switched).toEqual({ roll: { kind: 'tool', name: "Thieves' tools", ability: 'int' }, bonus: 4, line: null });
    expect(rollTitle(switched.roll, switched.bonus, t)).toBe("Thieves' tools check +4");
  });

  it('keeps every other roll as the sheet gave it', () => {
    const request: SheetRoll = { kind: 'd20', roll: { kind: 'check', ability: 'str' }, bonus: 3, line: 'Strength +2 · Jack of All Trades +1' };
    expect(shownRoll(request, null)).toBe(request);
  });
});

describe('rollAdvantages', () => {
  it('shows the markers that always hold as tags and the conditional ones as lines', () => {
    const rage = marker({ ability: 'str' });
    const plate = marker({ kind: 'disadvantage', on: 'skill', skill: 'stealth', source: { id: 'p', name: 'Plate', level: null } });
    const elvenkind = marker({ on: 'skill', skill: 'stealth', against: 'that rely on moving silently', source: { id: 'b', name: 'Boots of Elvenkind', level: null } });
    const advantages = [rage, plate, elvenkind];
    expect(rollAdvantages(advantages, markerTarget({ kind: 'check', ability: 'str' }), t)).toEqual({ tags: ['Advantage from Rage'], lines: [] });
    expect(rollAdvantages(advantages, markerTarget({ kind: 'skill', skill: 'stealth' }), t)).toEqual({
      tags: ['Disadvantage from Plate'],
      lines: ['Advantage on Stealth checks that rely on moving silently · From Boots of Elvenkind'],
    });
    expect(rollAdvantages(advantages, markerTarget({ kind: 'tool', name: "Smith's tools", ability: 'str' }), t).tags).toEqual(['Advantage from Rage']);
    expect(rollAdvantages(advantages, markerTarget({ kind: 'save', ability: 'str' }), t)).toEqual({ tags: [], lines: [] });
  });
});

describe('creatureAttackRequest', () => {
  it('titles the attack with its to hit, takes no markers and a critical on a natural 20', () => {
    const plan = { toHit: 6, damage: null };
    expect(creatureAttackRequest('Bite', plan, t)).toEqual({ name: 'Bite', title: 'Bite attack +6', plan, target: null, criticalRange: 20 });
  });
});
