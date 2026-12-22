import { describe, expect, it } from 'vitest';
import type { HitPointDirection } from '@/rules/hitPoints';
import { parseName } from './name';
import {
  adjustHitPoints,
  applyPartyMemberChange,
  newPartyMember,
  upgradePartyMemberV1,
  withPartyMemberFields,
  type PartyMember,
  type PartyMemberChange,
  type PartyMemberFields,
  type PartyMemberV1,
} from './party';

const name = parseName('Brom');
if (!name.ok) {
  throw new Error('Invalid test name');
}
const base = newPartyMember({ id: 'm1', campaignId: 'k1', name: name.name, now: 1 });

describe('newPartyMember', () => {
  it('starts with empty text and unknown stats', () => {
    expect(base).toEqual({
      id: 'm1',
      campaignId: 'k1',
      name: 'Brom',
      className: '',
      player: '',
      hitPoints: { current: null, max: null },
      armorClass: null,
      conditions: [],
      createdAt: 1,
      updatedAt: 1,
    });
  });
});

describe('applyPartyMemberChange', () => {
  it.each<[string, PartyMemberChange, Partial<PartyMember>]>([
    ['name', { field: 'name', value: name.name }, { name: 'Brom' }],
    ['class', { field: 'className', value: 'Fighter' }, { className: 'Fighter' }],
    ['player', { field: 'player', value: 'Sam' }, { player: 'Sam' }],
    ['current hit points', { field: 'hitPoints', part: 'current', value: 12 }, { hitPoints: { current: 12, max: null } }],
    ['max hit points', { field: 'hitPoints', part: 'max', value: 30 }, { hitPoints: { current: null, max: 30 } }],
    ['armor class', { field: 'armorClass', value: 17 }, { armorClass: 17 }],
  ])('changes %s and the updated time', (_label, change, patch) => {
    expect(applyPartyMemberChange(base, change, 9)).toEqual({ ...base, ...patch, updatedAt: 9 });
  });

  it('sets a known stat back to unknown', () => {
    const known = applyPartyMemberChange(base, { field: 'armorClass', value: 17 }, 2);
    expect(applyPartyMemberChange(known, { field: 'armorClass', value: null }, 3).armorClass).toBeNull();
  });
});

describe('withPartyMemberFields', () => {
  const fields: PartyMemberFields = {
    name: name.name,
    className: 'Fighter',
    player: 'Sam',
    hitPoints: { current: 20, max: 30 },
    armorClass: 17,
  };

  it('sets every field and the updated time', () => {
    expect(withPartyMemberFields(base, fields, 9)).toEqual({ ...base, ...fields, updatedAt: 9 });
  });

  it('gives null when nothing changes', () => {
    const filled = { ...base, ...fields };
    expect(withPartyMemberFields(filled, { ...fields, hitPoints: { current: 20, max: 30 } }, 9)).toBeNull();
  });

  it('notices a stat going back to unknown', () => {
    const filled = { ...base, ...fields };
    expect(withPartyMemberFields(filled, { ...fields, armorClass: null }, 9)?.armorClass).toBeNull();
  });
});

describe('adjustHitPoints', () => {
  it.each<[string, PartyMember['hitPoints'], HitPointDirection, number, number | null]>([
    ['heals by the amount', { current: 10, max: 30 }, 'heal', 7, 17],
    ['damages by the amount', { current: 10, max: 30 }, 'damage', 7, 3],
    ['heals up to max', { current: 25, max: 30 }, 'heal', 10, 30],
    ['damages down to 0', { current: 5, max: 30 }, 'damage', 10, 0],
    ['does not heal at max', { current: 30, max: 30 }, 'heal', 1, null],
    ['does not damage at 0', { current: 0, max: 30 }, 'damage', 1, null],
    ['does not heal above a lowered max', { current: 35, max: 30 }, 'heal', 5, null],
    ['damages from above a lowered max', { current: 35, max: 30 }, 'damage', 2, 33],
    ['heals with max unknown', { current: 10, max: null }, 'heal', 20, 30],
    ['heals up to the limit with max unknown', { current: 990, max: null }, 'heal', 20, 999],
    ['does not heal at the limit with max unknown', { current: 999, max: null }, 'heal', 1, null],
    ['does not heal while current is unknown', { current: null, max: 30 }, 'heal', 5, null],
    ['does not damage while current is unknown', { current: null, max: 30 }, 'damage', 5, null],
  ])('%s', (_label, hitPoints, direction, amount, expected) => {
    expect(adjustHitPoints(hitPoints, direction, amount)).toBe(expected);
  });
});

describe('upgradePartyMemberV1', () => {
  it('gives a member from before conditions none and keeps the conditions a member has', () => {
    const v1: PartyMemberV1 = {
      id: 'm1',
      campaignId: 'k1',
      name: 'Brom',
      className: 'Fighter',
      player: '',
      hitPoints: { current: 3, max: 20 },
      armorClass: 15,
      createdAt: 1,
      updatedAt: 2,
    };

    expect(upgradePartyMemberV1(v1)).toEqual({ ...v1, conditions: [] });
    expect(upgradePartyMemberV1({ ...v1, conditions: ['prone'] })).toEqual({ ...v1, conditions: ['prone'] });
  });
});
