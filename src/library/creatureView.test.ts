import { describe, expect, it } from 'vitest';
import type { CreatureAttack, CreatureNumber } from '@/domain/creature';
import { testCreature } from '@/domain/testPacks';
import { i18n } from '@/i18n/i18n';
import { actionGroups, attackLine, creatureBonusText, creatureFacts, creatureNumberText, hitDiceText, scoreTexts, speedText, usesText } from './creatureView';

const t = i18n.t;
const wolf = testCreature();
const bite = wolf.attacks[0] as CreatureAttack;

describe('creature numbers', () => {
  it.each<[CreatureNumber, string, string]>([
    [13, '13', '+13'],
    [-1, '-1', '-1'],
    [{ base: 13, plus: [{ kind: 'proficiencyBonus' }] }, '13 + proficiency bonus', '+13 + proficiency bonus'],
    [{ base: 0, plus: [{ kind: 'spellAttack' }] }, 'spell attack modifier', 'spell attack modifier'],
    [{ base: 0, plus: [{ kind: 'spellDc' }] }, 'spell save DC', 'spell save DC'],
    [{ base: 5, plus: [{ kind: 'classLevel', times: 5 }] }, '5 + 5 × class level', '+5 + 5 × class level'],
    [
      { base: 2, plus: [{ kind: 'abilityModifier', ability: 'int' }, { kind: 'classLevel', times: 5 }] },
      '2 + Intelligence modifier + 5 × class level',
      '+2 + Intelligence modifier + 5 × class level',
    ],
    [{ base: 30, plus: [{ kind: 'spellLevel', above: 2, times: 5 }] }, '30 + 5 × spell levels above 2', '+30 + 5 × spell levels above 2'],
    [{ base: 11, plus: [{ kind: 'spellLevel', above: 0 }] }, '11 + spell level', '+11 + spell level'],
  ])('reads %j as "%s" and as a bonus "%s"', (number, text, bonus) => {
    expect(creatureNumberText(number, t)).toBe(text);
    expect(creatureBonusText(number, t)).toBe(bonus);
  });
});

describe('the stat block', () => {
  it('works out the hit dice with the Constitution bonus, or by the owner', () => {
    expect(hitDiceText(wolf, t)).toBe('2d8 + 2');
    expect(hitDiceText({ ...wolf, scores: { ...wolf.scores, con: 10 } }, t)).toBe('2d8');
    expect(hitDiceText({ ...wolf, scores: { ...wolf.scores, con: 8 } }, t)).toBe('2d8 - 2');
    const defender = { ...wolf, hitPoints: { average: 2, dice: { die: 'd8' as const, count: { base: 0, plus: [{ kind: 'classLevel' as const }] } } } };
    expect(hitDiceText(defender, t)).toBe('d8 × class level');
    expect(hitDiceText({ ...wolf, hitPoints: { average: 30, dice: null } }, t)).toBeNull();
  });

  it('lists the speeds, a hovering flight with it', () => {
    expect(speedText(wolf.speed, t)).toBe('40 ft');
    expect(speedText({ walk: 10, fly: 60, swim: 30, hover: true }, t)).toBe('10 ft, fly 60 ft, hovers, swim 30 ft');
  });

  it('words an attack with its distance and damage parts', () => {
    expect(attackLine(bite, t)).toBe('Melee attack · +4 to hit · reach 5 ft · 2d4 + 2 piercing');
    const bow: CreatureAttack = { ...bite, type: 'ranged', reach: null, range: { normal: 80, long: 320 }, damage: [{ dice: '1d6', bonus: -1, type: 'piercing' }] };
    expect(attackLine(bow, t)).toBe('Ranged attack · +4 to hit · range 80/320 ft · 1d6 - 1 piercing');
    const seed: CreatureAttack = {
      ...bite,
      type: 'ranged',
      toHit: { base: 0, plus: [{ kind: 'spellAttack' }] },
      reach: null,
      range: { normal: 60, long: null },
      damage: [
        { dice: '1d6', bonus: { base: 0, plus: [{ kind: 'proficiencyBonus' }] }, type: 'fire' },
        { dice: null, bonus: 1, type: 'poison' },
        { dice: '1d4', bonus: 0, type: 'cold' },
      ],
    };
    expect(attackLine(seed, t)).toBe('Ranged attack · spell attack modifier to hit · range 60 ft · 1d6 + proficiency bonus fire plus 1 poison plus 1d4 cold');
    expect(attackLine({ ...bite, damage: [] }, t)).toBe('Melee attack · +4 to hit · reach 5 ft');
  });

  it('groups the attacks and actions under Actions, Bonus actions and Reactions, leaving out empty groups', () => {
    const groupsOf = (creature: Parameters<typeof actionGroups>[0]) =>
      actionGroups(creature, t).map(({ heading, attacks, actions }) => [heading, [...attacks, ...actions].map(({ name }) => name)]);
    const step = { name: 'Fey Step', text: 'It teleports.', uses: null, timing: 'bonusAction' as const };
    const deflect = { name: 'Deflect Attack', text: 'It imposes disadvantage.', uses: null, timing: 'reaction' as const };
    expect(groupsOf(wolf)).toEqual([['Actions', ['Bite']]]);
    expect(groupsOf({ attacks: [], actions: [deflect, step] })).toEqual([
      ['Bonus actions', ['Fey Step']],
      ['Reactions', ['Deflect Attack']],
    ]);
    expect(groupsOf({ attacks: [], actions: [] })).toEqual([]);
  });

  it('words a swarm bite with a reach of 0', () => {
    expect(attackLine({ ...bite, reach: 0 }, t)).toBe('Melee attack · +4 to hit · reach 0 ft · 2d4 + 2 piercing');
  });

  it('words the uses of an action', () => {
    expect(usesText({ kind: 'perDay', count: 3 }, t)).toBe('3 per day');
    expect(usesText({ kind: 'recharge', min: 5 }, t)).toBe('Recharge 5-6');
    expect(usesText({ kind: 'recharge', min: 6 }, t)).toBe('Recharge 6');
    expect(usesText({ kind: 'rest', count: 1, rest: 'short' }, t)).toBe('1 per short or long rest');
    expect(usesText({ kind: 'rest', count: 2, rest: 'long' }, t)).toBe('2 per long rest');
  });

  it('gives each score with its modifier', () => {
    expect(scoreTexts(wolf.scores).map(({ score, modifier }) => `${String(score)} ${modifier}`)).toEqual(['12 +1', '15 +2', '12 +1', '3 -4', '12 +1', '6 -2']);
  });

  it('lists only the lines the creature has', () => {
    expect(creatureFacts(wolf, t)).toEqual([
      { label: 'Alignment', value: 'unaligned' },
      { label: 'Armour class', value: '13, natural armor' },
      { label: 'Hit points', value: '11 · 2d8 + 2' },
      { label: 'Speed', value: '40 ft' },
      { label: 'Skills', value: 'Perception +3, Stealth +4' },
      { label: 'Senses', value: 'passive Perception 13' },
      { label: 'Languages', value: 'None' },
      { label: 'Challenge', value: '1/4' },
      { label: 'Proficiency bonus', value: '+2' },
    ]);
    expect(creatureFacts({ ...wolf, alignment: null }, t).map((fact) => fact.label)).not.toContain('Alignment');
  });

  it('leaves out the lines it is told to', () => {
    expect(creatureFacts(wolf, t, ['armorClass', 'hitPoints', 'speed']).map(({ label }) => label)).toEqual([
      'Alignment',
      'Skills',
      'Senses',
      'Languages',
      'Challenge',
      'Proficiency bonus',
    ]);
  });

  it('lists saves, damage traits, condition immunities and senses', () => {
    const shadow = {
      ...wolf,
      armorClass: { value: 12, note: null },
      saves: [{ ability: 'dex' as const, bonus: { base: 1, plus: [{ kind: 'proficiencyBonus' as const }] } }],
      vulnerabilities: ['radiant'],
      resistances: ['acid', 'bludgeoning, piercing, and slashing from nonmagical attacks'],
      immunities: ['necrotic', 'poison'],
      conditionImmunities: ['grappled' as const, 'exhaustion' as const],
      senses: [{ sense: 'darkvision' as const, range: 60 }],
      languages: 'Common',
      challenge: null,
    };
    const lines = Object.fromEntries(creatureFacts(shadow, t).map(({ label, value }) => [label, value]));
    expect(lines).toMatchObject({
      'Armour class': '12',
      'Saving throws': 'Dex +1 + proficiency bonus',
      'Damage vulnerabilities': 'radiant',
      'Damage resistances': 'acid, bludgeoning, piercing, and slashing from nonmagical attacks',
      'Damage immunities': 'necrotic, poison',
      'Condition immunities': 'grappled, exhaustion',
      Senses: 'darkvision 60 ft, passive Perception 13',
      Languages: 'Common',
    });
    expect(lines.Challenge).toBeUndefined();
  });
});
