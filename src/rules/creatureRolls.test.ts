import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CreatureAttack } from '@/domain/creature';
import type { CreatureEntry } from '@/domain/pack';
import { parsePack } from '@/domain/packSchema';
import { testCreature } from '@/domain/testPacks';
import { i18n } from '@/i18n/i18n';
import { attackDamageText } from '@/library/creatureView';
import { abilityModifier } from './abilities';
import { damageParts, type AttackPlan } from './attackRolls';
import { companionSheet } from './companionSheet';
import { SPELL_ATTACK_TARGET } from './advantages';
import { allyAttackPlan, CREATURE_CRITICAL_RANGE, creatureAttackPlan, damageTextParts, formAttackRoll, formAttackTarget } from './creatureRolls';
import { rollOutcome, rollText, type RollPart } from './dice';
import { proficiencyBonus } from './level';

const t = i18n.t;

function srdCreature(slug: string): CreatureEntry {
  const result = parsePack(readFileSync('public/packs/srd-5.1.json', 'utf8'));
  if (!result.ok) {
    throw new Error(`The SRD pack is ${result.reason}.`);
  }
  const creature = result.pack.entries.creatures.find((entry) => entry.id === `srd-5.1:creature:${slug}`);
  if (creature === undefined) {
    throw new Error(`No ${slug} in the SRD pack.`);
  }
  return creature;
}

function attackOf(creature: Pick<CreatureEntry, 'attacks'>, name: string): CreatureAttack {
  const attack = creature.attacks.find((candidate) => candidate.name === name);
  if (attack === undefined) {
    throw new Error(`No attack ${name}.`);
  }
  return attack;
}

const planOf = (attack: CreatureAttack) => creatureAttackPlan(attack, attackDamageText(attack, t));

// Each rolled part's dice and type, critical or not.
function rolled(plan: AttackPlan, critical: boolean): [string, string | null][] {
  const option = plan.damage?.kind === 'rolled' ? plan.damage.options[0] : undefined;
  if (option === undefined) {
    throw new Error('No damage to roll.');
  }
  return rollOutcome(damageParts(option), () => 1, { critical }).parts.map((part) => [rollText(part.result.spec), part.type]);
}

const part = (dice: { sides: number; count: number }[], modifier: number, type: string): RollPart => ({ spec: { dice, modifier, mode: 'none' }, type });

describe('creatureAttackPlan', () => {
  it("rolls a wolf's Bite at +4 for 2d4 + 2, both dice doubled on a critical", () => {
    const plan = planOf(attackOf(testCreature(), 'Bite'));
    expect(plan.toHit).toBe(4);
    expect(plan.damage).toEqual({ kind: 'rolled', options: [{ grip: null, parts: [part([{ sides: 4, count: 2 }], 2, 'piercing')], extras: [] }] });
    expect(rolled(plan, false)).toEqual([['2d4 + 2', 'piercing']]);
    expect(rolled(plan, true)).toEqual([['4d4 + 2', 'piercing']]);
  });

  it("rolls a level 3 Houndwarden's wolf at +6 for 2d4 + 4, and 4d4 + 4 on a critical", () => {
    const ranger = {
      proficiencyBonus: proficiencyBonus(3),
      abilityModifiers: { str: 0, dex: abilityModifier(16), con: 1, int: 0, wis: 2, cha: -1 },
      level: 3,
      spellcasting: null,
      castLevel: null,
    };
    const source = { id: 'test-extras:feature:houndwarden-trail-hound', name: 'Trail Hound', level: 3 };
    const sheet = companionSheet(testCreature(), ranger, [{ rule: { rule: 'proficiencyBonus', to: ['attacks', 'damage'] }, source }], null);
    const plan = planOf(attackOf(sheet.creature, 'Bite'));
    expect(plan.toHit).toBe(6);
    expect(rolled(plan, false)).toEqual([['2d4 + 4', 'piercing']]);
    expect(rolled(plan, true)).toEqual([['4d4 + 4', 'piercing']]);
  });

  it("rolls a Flying Snake's flat part beside its dice, doubling only the dice", () => {
    const plan = planOf(attackOf(srdCreature('flying-snake'), 'Bite'));
    expect(plan.toHit).toBe(6);
    expect(rolled(plan, false)).toEqual([
      ['+1', 'piercing'],
      ['3d4', 'poison'],
    ]);
    expect(rolled(plan, true)).toEqual([
      ['+1', 'piercing'],
      ['6d4', 'poison'],
    ]);
  });

  it("doubles both of a Giant Toad's parts on a critical", () => {
    const plan = planOf(attackOf(srdCreature('giant-toad'), 'Bite'));
    expect(rolled(plan, true)).toEqual([
      ['2d10 + 2', 'piercing'],
      ['2d10', 'poison'],
    ]);
  });

  it("shows a cat's 1 slashing as text, and a Giant Spider's Web without damage", () => {
    expect(planOf(attackOf(srdCreature('cat'), 'Claws'))).toEqual({ toHit: 0, damage: { kind: 'text', text: '1 slashing' } });
    expect(planOf(attackOf(srdCreature('giant-spider'), 'Web'))).toEqual({ toHit: 5, damage: null });
  });

  it('has a critical range of 20', () => {
    expect(CREATURE_CRITICAL_RANGE).toBe(20);
  });
});

describe('formAttackRoll', () => {
  const brutal = { criticalRange: 19, criticalDice: [{ count: 2, source: { id: 'brutal', name: 'Brutal Critical', level: 13 } }] };
  const rollOf = (attack: CreatureAttack) => formAttackRoll(attack, attackDamageText(attack, t), brutal);
  const extrasOf = (plan: AttackPlan) => (plan.damage?.kind === 'rolled' ? plan.damage.options.flatMap((option) => option.extras) : null);

  it("rolls a Brown Bear's Claws as a Strength melee weapon attack with the character's range and critical dice", () => {
    const roll = rollOf(attackOf(srdCreature('brown-bear'), 'Claws'));
    expect(roll.criticalRange).toBe(19);
    expect(roll.target).toEqual({ on: 'attack', weapon: { scopes: ['melee', 'strengthMelee'], itemId: null } });
    expect(extrasOf(roll.plan)).toEqual([{ name: 'Brutal Critical', dice: { sides: 6, count: 2 } }]);
    expect(rolled(roll.plan, true)).toEqual([['6d6 + 4', 'slashing']]);
  });

  it("adds no critical dice where the first part is flat, as a Flying Snake's", () => {
    expect(extrasOf(rollOf(attackOf(srdCreature('flying-snake'), 'Bite')).plan)).toEqual([]);
  });

  it('rolls an attack the owner\'s spell attack makes as a spell attack, a critical on a natural 20', () => {
    const roll = rollOf({ ...attackOf(testCreature(), 'Bite'), ability: null });
    expect(roll).toMatchObject({ target: SPELL_ATTACK_TARGET, criticalRange: CREATURE_CRITICAL_RANGE });
    expect(extrasOf(roll.plan)).toEqual([]);
  });
});

describe('formAttackTarget', () => {
  it('makes a ranged attack a ranged weapon attack whatever its ability', () => {
    expect(formAttackTarget({ type: 'ranged', ability: 'str' })).toEqual({ on: 'attack', weapon: { scopes: ['ranged'], itemId: null } });
    expect(formAttackTarget({ type: 'melee', ability: 'dex' })).toEqual({ on: 'attack', weapon: { scopes: ['melee'], itemId: null } });
  });
});

describe('allyAttackPlan', () => {
  it('has no Roll without a to hit', () => {
    expect(allyAttackPlan({ name: 'Slam', toHit: null, damage: '1d6 + 3 bludgeoning' })).toBeNull();
  });

  it('rolls damage that reads as dice, shows other damage as text, and has none when it is empty', () => {
    expect(allyAttackPlan({ name: 'Bite', toHit: 4, damage: '2d4 + 2 piercing. If the target is a creature, it falls prone.' })).toEqual({
      toHit: 4,
      damage: { kind: 'rolled', options: [{ grip: null, parts: [part([{ sides: 4, count: 2 }], 2, 'piercing')], extras: [] }] },
    });
    expect(allyAttackPlan({ name: 'Bite', toHit: 4, damage: 'See About' })).toEqual({ toHit: 4, damage: { kind: 'text', text: 'See About' } });
    expect(allyAttackPlan({ name: 'Bite', toHit: -1, damage: '' })).toEqual({ toHit: -1, damage: null });
  });
});

describe('damageTextParts', () => {
  it('reads one part, typed or not, never below 0 untyped', () => {
    expect(damageTextParts('1d6 + 3 piercing')).toEqual([part([{ sides: 6, count: 1 }], 3, 'piercing')]);
    expect(damageTextParts('1d6+3')).toEqual([part([{ sides: 6, count: 1 }], 3, '')]);
    expect(damageTextParts('2d4 - 1 slashing')).toEqual([part([{ sides: 4, count: 2 }], -1, 'slashing')]);
    expect(damageTextParts('  1D6  +  3   Piercing ')).toEqual([part([{ sides: 6, count: 1 }], 3, 'Piercing')]);
  });

  it('reads several parts joined by plus, a flat one among them', () => {
    expect(damageTextParts('1d8 + 2 piercing plus 2d6 poison')).toEqual([part([{ sides: 8, count: 1 }], 2, 'piercing'), part([{ sides: 6, count: 2 }], 0, 'poison')]);
    expect(damageTextParts('1 piercing plus 3d4 poison')).toEqual([part([], 1, 'piercing'), part([{ sides: 4, count: 3 }], 0, 'poison')]);
  });

  it("rolls the bracket of a stat block's average and leaves out the prose after the first full stop", () => {
    expect(damageTextParts('7 (2d4 + 2) piercing')).toEqual([part([{ sides: 4, count: 2 }], 2, 'piercing')]);
    expect(damageTextParts('7 (2d4 + 2) piercing damage')).toEqual([part([{ sides: 4, count: 2 }], 2, 'piercing')]);
    expect(damageTextParts('7 (2d4 + 2) Piercing Damage.')).toEqual([part([{ sides: 4, count: 2 }], 2, 'Piercing')]);
    expect(damageTextParts('5 (1d6 + 2) piercing damage plus 7 (2d6) poison damage')).toEqual([
      part([{ sides: 6, count: 1 }], 2, 'piercing'),
      part([{ sides: 6, count: 2 }], 0, 'poison'),
    ]);
    expect(damageTextParts('2d4 + 2 piercing. If the target is a creature, it must succeed on a DC 11 save.')).toEqual([
      part([{ sides: 4, count: 2 }], 2, 'piercing'),
    ]);
  });

  it('adds dice of one kind together', () => {
    expect(damageTextParts('d6 + 1d6 + 1d8 fire')).toEqual([
      part(
        [
          { sides: 6, count: 2 },
          { sides: 8, count: 1 },
        ],
        0,
        'fire',
      ),
    ]);
  });

  it.each([
    '5 piercing',
    '1d3 + 1 piercing',
    '2d6 fire, half on a save',
    '1d8 magical slashing',
    '1d8 + 3 or 1d10 + 3',
    '-1 + 1d4',
    '',
    'See About',
    '1d6 piercing plus 1d6',
    '0d6 fire',
    '100d6 fire',
    '1000 + 1d6 fire',
    '2d6 - 1d4 fire',
    '7 (2d4 + 2 piercing',
    '1d6 piercing damage damage',
  ])('refuses %j', (text) => {
    expect(damageTextParts(text)).toBeNull();
  });
});
