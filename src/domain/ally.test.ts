import { describe, expect, it } from 'vitest';
import { newAlly, withAllyFields, type AllyFields } from './ally';
import { parseName } from './name';

const name = parseName('Wolf');
const direName = parseName('Dire wolf');
if (!name.ok || !direName.ok) {
  throw new Error('Invalid test name');
}

const fields: AllyFields = {
  name: name.name,
  maxHitPoints: 11,
  armorClass: 13,
  speed: '40 ft.',
  initiativeBonus: 2,
  attacks: [{ name: 'Bite', toHit: 4, damage: '2d4 + 2 piercing' }],
  about: 'Knocks prone on a hit.',
};

const wolf = newAlly({ id: 'a1', campaignId: 'k1', fields, now: 1 });

describe('newAlly', () => {
  it('starts at full HP, without conditions and not set aside', () => {
    expect(wolf).toEqual({
      id: 'a1',
      campaignId: 'k1',
      name: 'Wolf',
      hitPoints: { current: 11, max: 11, temporary: 0 },
      armorClass: 13,
      speed: '40 ft.',
      initiativeBonus: 2,
      attacks: [{ name: 'Bite', toHit: 4, damage: '2d4 + 2 piercing' }],
      about: 'Knocks prone on a hit.',
      conditions: [],
      setAside: false,
      createdAt: 1,
      updatedAt: 1,
    });
  });

  it('copies the attacks it was given', () => {
    expect(wolf.attacks).not.toBe(fields.attacks);
    expect(wolf.attacks[0]).not.toBe(fields.attacks[0]);
  });
});

describe('withAllyFields', () => {
  const hurt = { ...wolf, hitPoints: { current: 5, max: 11, temporary: 2 }, conditions: ['prone' as const] };

  it('returns null when nothing changed', () => {
    const sameAttacks = [{ name: 'Bite', toHit: 4, damage: '2d4 + 2 piercing' }];

    expect(withAllyFields(hurt, { ...fields, attacks: sameAttacks }, 9)).toBeNull();
  });

  it.each<[string, Partial<AllyFields>]>([
    ['the name', { name: direName.name }],
    ['the armour class', { armorClass: 14 }],
    ['the speed', { speed: '50 ft.' }],
    ['the initiative bonus', { initiativeBonus: 3 }],
    ['an attack', { attacks: [{ name: 'Bite', toHit: 5, damage: '2d4 + 2 piercing' }] }],
    ['the attack list', { attacks: [] }],
    ['about', { about: '' }],
  ])('saves a change to %s and keeps the play values', (_label, change) => {
    const edited = withAllyFields(hurt, { ...fields, ...change }, 9);

    expect(edited).toEqual({ ...hurt, ...change, updatedAt: 9 });
  });

  it('changes the maximum HP and keeps current HP, even above a lowered maximum', () => {
    const raised = withAllyFields(hurt, { ...fields, maxHitPoints: 20 }, 9);
    const lowered = withAllyFields(hurt, { ...fields, maxHitPoints: 4 }, 9);

    expect(raised?.hitPoints).toEqual({ current: 5, max: 20, temporary: 2 });
    expect(lowered?.hitPoints).toEqual({ current: 5, max: 4, temporary: 2 });
  });
});
