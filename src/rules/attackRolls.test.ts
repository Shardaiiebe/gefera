import { describe, expect, it } from 'vitest';
import type { WeaponData } from '@/domain/effects';
import { rollMarkers, type DerivedAdvantage } from './advantages';
import { attackLabel, attackParts, attackPlan, attackTarget, criticalExtras, damageParts, isCriticalHit, type DamageOption } from './attackRolls';
import type { CriticalDice } from './derive';
import { attacks, MARTIAL_ARTS_NOTE, type Attack, type AttackInput, type EquippedWeapon } from './attacks';
import { rollOutcome, rollText, type RandomDie, type RollSpec } from './dice';

const weapon = (name: string, data: Partial<WeaponData>, itemId?: string): EquippedWeapon => ({
  name,
  slug: null,
  ...(itemId === undefined ? {} : { itemId }),
  weapon: {
    class: 'martial',
    range: 'melee',
    damage: { dice: '1d8', type: 'slashing' },
    versatile: null,
    properties: [],
    reach: null,
    bonus: 0,
    base: null,
    ...data,
  },
});

const longsword = weapon('Longsword', { versatile: '1d10', properties: ['versatile'] }, 'sword');
const spear = weapon('Spear', { damage: { dice: '1d6', type: 'piercing' }, versatile: '1d8', properties: ['thrown', 'versatile'], reach: { normal: 20, long: 60 } });
const greatsword = weapon('Greatsword', { damage: { dice: '2d6', type: 'slashing' }, properties: ['heavy', 'two-handed'] });
const longbow = weapon('Longbow', { range: 'ranged', properties: ['ammunition', 'two-handed'], reach: { normal: 150, long: 600 } });
const net = weapon('Net', { range: 'ranged', damage: null, properties: ['thrown'], reach: { normal: 5, long: 15 } });
const natural = (dice: string): EquippedWeapon => ({
  ...weapon('Bite', { class: 'simple', damage: { dice, type: 'piercing' } }),
  natural: { from: 'Lizardfolk', abilities: ['str'], proficient: true, reach: null, magical: false, unarmed: false },
});

const input = (overrides: Partial<AttackInput> = {}): AttackInput => ({
  weapons: [],
  abilityModifiers: { str: 3, dex: 2, con: 1, int: 0, wis: 1, cha: 0 },
  proficiencyBonus: 2,
  weaponProficiencies: ['simple', 'martial'],
  bonuses: [],
  notes: [],
  ...overrides,
});

function line(result: Attack[], name: string, mode: Attack['mode'] = 'melee'): Attack {
  const found = result.find((attack) => (attack.source.kind === 'unarmed' ? name === 'Unarmed' : attack.source.name === name) && attack.mode === mode);
  if (found === undefined) {
    throw new Error(`No ${mode} line for ${name}.`);
  }
  return found;
}

const only = (of: AttackInput, name: string, mode?: Attack['mode']) => line(attacks(of), name, mode);

function options(attack: Attack, criticalDice: readonly CriticalDice[] = []): DamageOption[] {
  const { damage } = attackPlan(attack, criticalDice);
  return damage?.kind === 'rolled' ? damage.options : [];
}

const texts = (attack: Attack) => options(attack).map((option) => [option.grip, ...option.parts.map((part) => [rollText(part.spec), part.type])]);

function sequence(values: readonly number[]): RandomDie {
  let index = 0;
  return () => values[index++] ?? 1;
}

const d20 = (modifier: number, mode: RollSpec['mode'] = 'none'): RollSpec => ({ dice: [{ sides: 20, count: 1 }], modifier, mode });

describe('attackPlan', () => {
  it('rolls a d20 with the to-hit the sheet shows, in the mode picked', () => {
    const attack = only(input({ weapons: [longsword] }), 'Longsword');
    expect(attackPlan(attack, []).toHit).toBe(5);
    expect(attackParts(attackPlan(attack, []), 'advantage')).toEqual([{ spec: d20(5, 'advantage'), type: null }]);
  });

  it('offers one hand and two for a versatile weapon in melee', () => {
    expect(texts(only(input({ weapons: [longsword] }), 'Longsword'))).toEqual([
      ['one', ['1d8 + 3', 'slashing']],
      ['two', ['1d10 + 3', 'slashing']],
    ]);
  });

  it('gives the two-handed die its own modifier when only one hand gets a bonus (Dueling)', () => {
    const bonuses = [{ to: 'damage', value: 2, weapon: 'oneHandedMelee' }] as const;
    expect(texts(only(input({ weapons: [longsword], bonuses }), 'Longsword'))).toEqual([
      ['one', ['1d8 + 5', 'slashing']],
      ['two', ['1d10 + 3', 'slashing']],
    ]);
  });

  it('throws a versatile weapon with no grip to pick', () => {
    expect(texts(only(input({ weapons: [spear] }), 'Spear', 'thrown'))).toEqual([[null, ['1d6 + 3', 'piercing']]]);
  });

  it('deals a plain unarmed strike as a fixed 1 + Strength', () => {
    expect(attackPlan(only(input(), 'Unarmed'), []).damage).toEqual({ kind: 'fixed', amount: 4, type: 'bludgeoning' });
  });

  it('rolls the Martial Arts die for an unarmed strike', () => {
    const notes = [{ label: MARTIAL_ARTS_NOTE, value: '1d6' }];
    expect(texts(only(input({ notes }), 'Unarmed'))).toEqual([[null, ['1d6 + 3', 'bludgeoning']]]);
  });

  it("deals a natural weapon's 1 as a fixed amount, never below 0", () => {
    expect(attackPlan(only(input({ weapons: [natural('1')] }), 'Bite'), []).damage).toEqual({ kind: 'fixed', amount: 4, type: 'piercing' });
    const weak = input({ weapons: [natural('1')], abilityModifiers: { str: -2, dex: -3, con: 0, int: 0, wis: 0, cha: 0 } });
    expect(attackPlan(only(weak, 'Bite'), []).damage).toEqual({ kind: 'fixed', amount: 0, type: 'piercing' });
  });

  it('has no damage for a weapon without any', () => {
    expect(attackPlan(only(input({ weapons: [net] }), 'Net', 'ranged'), []).damage).toBeNull();
  });
});

describe('isCriticalHit', () => {
  const attack = (values: readonly number[], mode: RollSpec['mode'] = 'none') =>
    rollOutcome([{ spec: d20(5, mode), type: null }], sequence(values), { critical: false });

  it('holds for a natural 20 and for the range', () => {
    expect(isCriticalHit(attack([20]), 20)).toBe(true);
    expect(isCriticalHit(attack([19]), 20)).toBe(false);
    expect(isCriticalHit(attack([19]), 19)).toBe(true);
    expect(isCriticalHit(attack([18]), 18)).toBe(true);
    expect(isCriticalHit(attack([17]), 18)).toBe(false);
  });

  it('reads the kept d20 only', () => {
    expect(isCriticalHit(attack([20, 3], 'disadvantage'), 20)).toBe(false);
    expect(isCriticalHit(attack([3, 19], 'advantage'), 19)).toBe(true);
    expect(isCriticalHit(attack([19, 20], 'disadvantage'), 19)).toBe(true);
    expect(isCriticalHit(attack([18, 20], 'disadvantage'), 19)).toBe(false);
  });

  it('never holds for a damage roll', () => {
    const damage = rollOutcome([{ spec: { dice: [{ sides: 20, count: 2 }], modifier: 0, mode: 'none' }, type: 'fire' }], sequence([20, 20]), {
      critical: false,
    });
    expect(isCriticalHit(damage, 20)).toBe(false);
  });
});

describe('attackLabel', () => {
  const attack = (values: readonly number[], mode: RollSpec['mode'] = 'none') =>
    rollOutcome([{ spec: d20(5, mode), type: null }], sequence(values), { critical: false });
  const name = 'Longsword';

  it('notes a critical on a natural 20', () => {
    expect(attackLabel(name, attack([20]), 20, null)).toEqual({ kind: 'attack', name, copy: null, critical: true });
  });

  it('has no critical key outside the range', () => {
    const label = attackLabel(name, attack([19]), 20, null);
    expect(label).toEqual({ kind: 'attack', name, copy: null });
    expect(label).not.toHaveProperty('critical');
  });

  it('notes a critical in the range', () => {
    expect(attackLabel(name, attack([19]), 19, null)).toEqual({ kind: 'attack', name, copy: null, critical: true });
  });

  it('reads the kept die under advantage and disadvantage', () => {
    expect(attackLabel(name, attack([4, 20], 'advantage'), 20, null)).toEqual({ kind: 'attack', name, copy: null, critical: true });
    expect(attackLabel(name, attack([20, 4], 'disadvantage'), 20, null)).toEqual({ kind: 'attack', name, copy: null });
  });

  it("names a companion's or an ally's attack", () => {
    expect(attackLabel('Bite', attack([20]), 20, 'Wolf')).toEqual({ kind: 'attack', name: 'Bite', copy: null, critical: true, by: 'Wolf' });
    expect(attackLabel('Bite', attack([19]), 20, 'Wolf')).toEqual({ kind: 'attack', name: 'Bite', copy: null, by: 'Wolf' });
  });
});

describe('criticalExtras', () => {
  const brutal = { count: 2, source: { id: 'brutal', name: 'Brutal Critical', level: 13 } };
  const savage = { count: 1, source: { id: 'savage', name: 'Savage Attacks', level: null } };
  const extras = (attack: Attack, grip = 0) => options(attack, [brutal, savage])[grip]?.extras ?? [];

  it("adds the weapon's own die per source to a melee weapon attack", () => {
    const result = attacks(input({ weapons: [longsword, greatsword] }));
    expect(extras(line(result, 'Greatsword'))).toEqual([
      { name: 'Brutal Critical', dice: { sides: 6, count: 2 } },
      { name: 'Savage Attacks', dice: { sides: 6, count: 1 } },
    ]);
    expect(extras(line(result, 'Longsword'), 1).map((extra) => extra.dice)).toEqual([
      { sides: 10, count: 2 },
      { sides: 10, count: 1 },
    ]);
  });

  it('adds them to a natural weapon with dice', () => {
    expect(extras(only(input({ weapons: [natural('1d6')] }), 'Bite')).map((extra) => extra.dice)).toEqual([
      { sides: 6, count: 2 },
      { sides: 6, count: 1 },
    ]);
  });

  it('adds none to a natural weapon that makes unarmed strikes', () => {
    const arms: EquippedWeapon = {
      ...weapon('Spirit hands', { class: 'simple', damage: { dice: '1d6', type: 'force' } }),
      natural: { from: 'Drifting Hands', abilities: ['dex', 'int', 'wis'], proficient: true, reach: 15, magical: false, unarmed: true },
    };
    expect(extras(only(input({ weapons: [arms] }), 'Spirit hands'))).toEqual([]);
  });

  it('adds none to a ranged or thrown attack or an unarmed strike', () => {
    const notes = [{ label: MARTIAL_ARTS_NOTE, value: '1d6' }];
    const result = attacks(input({ weapons: [longbow, spear], notes }));
    expect(extras(line(result, 'Longbow', 'ranged'))).toEqual([]);
    expect(extras(line(result, 'Spear', 'thrown'))).toEqual([]);
    expect(extras(line(result, 'Unarmed'))).toEqual([]);
  });

  it('rolls them on a critical only, after the doubled dice', () => {
    const greataxe = only(input({ weapons: [weapon('Greataxe', { damage: { dice: '1d12', type: 'slashing' } })] }), 'Greataxe');
    const [option] = options(greataxe, [brutal]);
    if (option === undefined) {
      throw new Error('No damage.');
    }
    const parts = damageParts(option);
    const rolled = (critical: boolean) => rollOutcome(parts, sequence([]), { critical }).parts.map((part) => rollText(part.result.spec));
    expect(rolled(true)).toEqual(['4d12 + 3']);
    expect(rolled(false)).toEqual(['1d12 + 3']);
    expect(damageParts({ ...option, extras: [] })).toEqual(option.parts);
    expect(criticalExtras(greataxe, option.parts, [])).toEqual([]);
  });
});

describe('damageParts', () => {
  it('attaches the critical dice to the first part only', () => {
    const part = (dice: number, type: string) => ({ spec: { dice: [{ sides: 6, count: dice }], modifier: 0, mode: 'none' as const }, type });
    const first = part(1, 'slashing');
    const second = part(2, 'fire');
    const extra = { name: 'Brutal Critical', dice: { sides: 6, count: 2 } };
    expect(damageParts({ grip: null, parts: [first, second], extras: [extra] })).toEqual([{ ...first, criticalDice: [extra.dice] }, second]);
  });
});

describe('attackTarget', () => {
  const from = (id: string, patch: Partial<DerivedAdvantage>): DerivedAdvantage => ({
    kind: 'advantage',
    on: 'attack',
    ability: null,
    skill: null,
    weapon: null,
    against: null,
    source: { id, name: id, level: null },
    ...patch,
  });

  it("takes the markers of the attack's scopes and of its own item", () => {
    const result = attacks(input({ weapons: [longsword, { ...longsword, name: 'Other sword', itemId: 'other' }] }));
    const reckless = from('reckless', { weapon: 'strengthMelee' });
    const own = from('sword', { weapon: 'thisItem' });
    const archery = from('archery', { weapon: 'ranged' });
    expect(rollMarkers([reckless, own, archery], attackTarget(line(result, 'Longsword'))).always).toEqual([reckless, own]);
    expect(rollMarkers([reckless, own, archery], attackTarget(line(result, 'Other sword'))).always).toEqual([reckless]);
    expect(rollMarkers([reckless, own, archery], attackTarget(line(result, 'Unarmed'))).always).toEqual([reckless]);
  });

  it('takes the ranged markers on a thrown attack, never the melee or one-handed ones, and keeps its bonus scopes', () => {
    const dagger = weapon('Dagger', { class: 'simple', damage: { dice: '1d4', type: 'piercing' }, properties: ['finesse', 'light', 'thrown'], reach: { normal: 20, long: 60 } }, 'dagger');
    const thrown = only(input({ weapons: [dagger, spear] }), 'Dagger', 'thrown');
    const melee = from('melee', { weapon: 'melee' });
    const ranged = from('ranged', { weapon: 'ranged' });
    const oneHanded = from('dueling', { weapon: 'oneHandedMelee' });
    const own = from('dagger', { weapon: 'thisItem' });
    expect(thrown.scopes).toEqual(['oneHandedMelee']);
    expect(rollMarkers([melee, ranged, oneHanded, own], attackTarget(thrown)).always).toEqual([ranged, own]);
    expect(rollMarkers([melee, ranged, oneHanded], attackTarget(only(input({ weapons: [spear] }), 'Spear', 'thrown'))).always).toEqual([ranged]);
    expect(rollMarkers([melee, ranged, oneHanded], attackTarget(only(input({ weapons: [dagger] }), 'Dagger'))).always).toEqual([melee, oneHanded]);
  });
});
