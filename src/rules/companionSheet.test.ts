import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CreatureProficiencyTarget } from '@/domain/creature';
import type { CreatureEntry } from '@/domain/pack';
import { parsePack } from '@/domain/packSchema';
import { testCreature } from '@/domain/testPacks';
import { abilityModifier, type Ability } from './abilities';
import { companionSheet, type SourcedCreatureRule } from './companionSheet';
import type { CreatureTermContext } from './creatureNumbers';
import { proficiencyBonus } from './level';

const SCORES = { str: 12, dex: 16, con: 14, int: 10, wis: 14, cha: 8 };
const companionSource = { id: 'test-extras:feature:houndwarden-trail-hound', name: 'Trail Hound', level: 3 };
const bondSource = { id: 'test-extras:feature:houndwarden-pack-bond', name: 'Pack Bond', level: 6 };
const twinBiteSource = { id: 'test-extras:feature:houndwarden-twin-bite', name: 'Twin Bite', level: 10 };
const familiarSource = { id: 'srd-5.1:spell:find-familiar', name: 'Find Familiar', level: null };
const chainSource = { id: 'srd-5.1:feature:pact-of-the-chain', name: 'Pact of the Chain', level: 3 };

function ranger(level: number): CreatureTermContext {
  return {
    proficiencyBonus: proficiencyBonus(level),
    abilityModifiers: { str: abilityModifier(SCORES.str), dex: abilityModifier(SCORES.dex), con: abilityModifier(SCORES.con), int: 0, wis: 2, cha: -1 },
    level,
    spellcasting: null,
    castLevel: null,
  };
}

function trailHound(level: number): SourcedCreatureRule[] {
  return [
    { rule: { rule: 'proficiencyBonus', to: ['attacks', 'damage', 'skills'] }, source: companionSource },
    { rule: { rule: 'minHitPoints', value: level * 5 }, source: companionSource },
  ];
}

const wolf = testCreature('srd-5.1', 'wolf');

describe('companionSheet', () => {
  it("gives a level 3 Houndwarden's wolf AC 13, Bite +6 for 2d4 + 4, Perception +5, Stealth +6, passive 15 and 15 hit points", () => {
    const sheet = companionSheet(wolf, ranger(3), trailHound(3), null);
    expect(sheet.creature.armorClass).toEqual({ value: 13, note: 'natural armor' });
    expect(sheet.creature.attacks[0]).toMatchObject({ toHit: 6, damage: [{ dice: '2d4', bonus: 4, type: 'piercing' }] });
    expect(sheet.creature.skills).toEqual([
      { skill: 'perception', bonus: 5 },
      { skill: 'stealth', bonus: 6 },
    ]);
    expect(sheet.creature.passivePerception).toBe(15);
    expect(sheet.creature.hitPoints).toEqual({ average: 11, dice: { die: 'd8', count: 2 } });
    expect(sheet.maxHitPoints).toBe(15);
    expect(sheet.hitPointFloor).toEqual({ value: 15, source: companionSource });
    expect(sheet).toMatchObject({ creatureType: 'beast', attacksHidden: false, reactionAttackOnly: false, magicalAttacks: false, attacksPerAction: 1, canCast: false, noCasting: false });
    expect(sheet.rules).toEqual(trailHound(3));
  });

  it("adds a level 6 Houndwarden's proficiency bonus to AC and every save through Pack Bond: AC 16, saves +4 +5 +4 -1 +4 +1", () => {
    const packBond: SourcedCreatureRule = { rule: { rule: 'proficiencyBonus', to: ['armorClass', 'allSaves'] }, source: bondSource };
    const sheet = companionSheet(wolf, ranger(6), [...trailHound(6), packBond], null);
    expect(sheet.creature.armorClass.value).toBe(16);
    expect(sheet.creature.saves.map((save) => save.bonus)).toEqual([4, 5, 4, -1, 4, 1]);
    expect(sheet.creature.attacks[0]).toMatchObject({ toHit: 7, damage: [{ dice: '2d4', bonus: 5, type: 'piercing' }] });
    expect(sheet.maxHitPoints).toBe(30);
  });

  it('follows the ranger to level 5: AC 13, +7 to hit, 2d4 + 5 and 25 hit points', () => {
    const sheet = companionSheet(wolf, ranger(5), trailHound(5), null);
    expect(sheet.creature.armorClass.value).toBe(13);
    expect(sheet.creature.attacks[0]).toMatchObject({ toHit: 7, damage: [{ dice: '2d4', bonus: 5, type: 'piercing' }] });
    expect(sheet.maxHitPoints).toBe(25);
    expect(sheet.hitPointFloor).toEqual({ value: 25, source: companionSource });
  });

  it('adds the proficiency bonus only to the named targets, to passive Perception only with Perception listed', () => {
    const saves: CreatureEntry = { ...wolf, saves: [{ ability: 'dex', bonus: 4 }], skills: [{ skill: 'stealth', bonus: 4 }] };
    const to = (targets: CreatureProficiencyTarget[]) =>
      companionSheet(saves, ranger(3), [{ rule: { rule: 'proficiencyBonus', to: targets }, source: companionSource }], null).creature;
    expect(to(['armorClass'])).toMatchObject({ armorClass: { value: 15 }, saves: [{ bonus: 4 }], skills: [{ bonus: 4 }], passivePerception: 13 });
    expect(to(['saves'])).toMatchObject({ armorClass: { value: 13 }, saves: [{ bonus: 6 }] });
    expect(to(['skills'])).toMatchObject({ skills: [{ bonus: 6 }], passivePerception: 13 });
    expect(to(['attacks'])).toMatchObject({ attacks: [{ toHit: 6, damage: [{ bonus: 2 }] }] });
    expect(to(['damage'])).toMatchObject({ attacks: [{ toHit: 4, damage: [{ bonus: 4 }] }] });
  });

  it('gives a save for every ability under allSaves, in ability order, adding the proficiency bonus once to a listed one', () => {
    const listed: CreatureEntry = { ...wolf, saves: [{ ability: 'wis', bonus: 3 }, { ability: 'dex', bonus: 4 }] };
    const saves = (targets: CreatureProficiencyTarget[], creature: CreatureEntry = listed) =>
      companionSheet(creature, ranger(3), [{ rule: { rule: 'proficiencyBonus', to: targets }, source: companionSource }], null).creature.saves;
    const all = [
      { ability: 'str', bonus: 3 },
      { ability: 'dex', bonus: 6 },
      { ability: 'con', bonus: 3 },
      { ability: 'int', bonus: -2 },
      { ability: 'wis', bonus: 5 },
      { ability: 'cha', bonus: 0 },
    ];
    expect(saves(['allSaves'])).toEqual(all);
    expect(saves(['saves', 'allSaves'])).toEqual(all);
    expect(saves(['allSaves'], wolf).map((save) => save.bonus)).toEqual([3, 4, 3, -2, 3, 0]);
    expect(saves(['saves'])).toEqual([
      { ability: 'wis', bonus: 5 },
      { ability: 'dex', bonus: 6 },
    ]);
  });

  it('adds the proficiency bonus once to listed skills, passive Perception and initiative under abilityChecks', () => {
    const sheetFor = (targets: CreatureProficiencyTarget[], creature: CreatureEntry = wolf) =>
      companionSheet(creature, ranger(3), [{ rule: { rule: 'proficiencyBonus', to: targets }, source: companionSource }], null);
    const checks = sheetFor(['abilityChecks']);
    expect(checks.creature.skills).toEqual([
      { skill: 'perception', bonus: 5 },
      { skill: 'stealth', bonus: 6 },
    ]);
    expect(checks.creature.passivePerception).toBe(15);
    expect(checks.initiative).toBe(4);
    expect(sheetFor(['skills', 'abilityChecks'])).toMatchObject({ creature: { skills: [{ bonus: 5 }, { bonus: 6 }], passivePerception: 15 }, initiative: 4 });
    expect(sheetFor(['skills']).initiative).toBe(2);

    const unlisted: CreatureEntry = { ...wolf, skills: [{ skill: 'stealth', bonus: 4 }] };
    expect(sheetFor(['abilityChecks'], unlisted).creature).toMatchObject({ skills: [{ skill: 'stealth', bonus: 6 }], passivePerception: 15 });
    expect(sheetFor(['skills'], unlisted).creature.passivePerception).toBe(13);
  });

  it('rolls ability checks from the modifier, with the proficiency bonus and its source under abilityChecks', () => {
    const kindredBond = { id: 'test-options:feature:kindred-bond', name: 'Kindred Bond', level: 3 };
    const plain = companionSheet(wolf, ranger(3), trailHound(3), null);
    expect(plain.checks.str).toEqual({ bonus: 1, bonuses: [] });
    expect(plain.checks.dex).toEqual({ bonus: 2, bonuses: [] });
    const bonded = companionSheet(wolf, ranger(3), [{ rule: { rule: 'proficiencyBonus', to: ['abilityChecks'] }, source: kindredBond }], null);
    expect(bonded.checks.dex).toEqual({ bonus: 4, bonuses: [{ source: kindredBond, value: 2 }] });
    expect(bonded.checks.int).toEqual({ bonus: -2, bonuses: [{ source: kindredBond, value: 2 }] });
    expect(bonded.initiative).toBe(bonded.checks.dex.bonus);
  });

  it('rolls every save: a listed one with its bonus, the others from the modifier', () => {
    const listed: CreatureEntry = { ...wolf, saves: [{ ability: 'dex', bonus: 4 }] };
    const saveBonuses = (targets: CreatureProficiencyTarget[]) =>
      companionSheet(listed, ranger(3), [{ rule: { rule: 'proficiencyBonus', to: targets }, source: companionSource }], null).saveBonuses;
    expect(saveBonuses([])).toEqual({ str: 1, dex: 4, con: 1, int: -4, wis: 1, cha: -2 });
    expect(saveBonuses(['saves'])).toEqual({ str: 1, dex: 6, con: 1, int: -4, wis: 1, cha: -2 });
    expect(saveBonuses(['allSaves'])).toEqual({ str: 3, dex: 6, con: 3, int: -2, wis: 3, cha: 0 });
  });

  it('adds the proficiency bonus to the first damage part only', () => {
    const twoParts: CreatureEntry = {
      ...wolf,
      attacks: [{ ...(wolf.attacks[0] as CreatureEntry['attacks'][number]), damage: [{ dice: '2d4', bonus: 2, type: 'piercing' }, { dice: '1d6', bonus: 0, type: 'cold' }] }],
    };
    const sheet = companionSheet(twoParts, ranger(3), [{ rule: { rule: 'proficiencyBonus', to: ['damage'] }, source: companionSource }], null);
    expect(sheet.creature.attacks[0]?.damage).toEqual([
      { dice: '2d4', bonus: 4, type: 'piercing' },
      { dice: '1d6', bonus: 0, type: 'cold' },
    ]);
  });

  it('keeps the printed average when no minimum raises it, and takes the largest minimum with its source', () => {
    const low = companionSheet(wolf, ranger(3), [{ rule: { rule: 'minHitPoints', value: 11 }, source: companionSource }], null);
    expect(low.maxHitPoints).toBe(11);
    expect(low.hitPointFloor).toBeNull();
    const two = companionSheet(
      wolf,
      ranger(3),
      [
        { rule: { rule: 'minHitPoints', value: 12 }, source: companionSource },
        { rule: { rule: 'minHitPoints', value: 15 }, source: bondSource },
      ],
      null,
    );
    expect(two.maxHitPoints).toBe(15);
    expect(two.hitPointFloor).toEqual({ value: 15, source: bondSource });
  });

  it('keeps the worked-out maximum between 1 and 999 when the owner terms leave the range', () => {
    const low: CreatureEntry = { ...wolf, hitPoints: { average: { base: 0, plus: [{ kind: 'abilityModifier', ability: 'cha' }] }, dice: null } };
    const lowSheet = companionSheet(low, ranger(3), [], null);
    expect(lowSheet.creature.hitPoints.average).toBe(-1);
    expect(lowSheet.maxHitPoints).toBe(1);
    const high: CreatureEntry = { ...wolf, hitPoints: { average: { base: 990, plus: [{ kind: 'classLevel', times: 10 }] }, dice: null } };
    expect(companionSheet(high, ranger(2), [], null).maxHitPoints).toBe(999);
    expect(companionSheet(high, ranger(1), [], null).maxHitPoints).toBe(999);
    expect(companionSheet(wolf, ranger(20), [{ rule: { rule: 'minHitPoints', value: 1_200 }, source: companionSource }], null).maxHitPoints).toBe(999);
  });

  it('hides the attacks under noAttacks unless a reaction attack lifts it, and reads the other flags', () => {
    const noAttacks: SourcedCreatureRule = { rule: { rule: 'noAttacks' }, source: familiarSource };
    const hidden = companionSheet(wolf, ranger(3), [noAttacks], null);
    expect(hidden).toMatchObject({ attacksHidden: true, reactionAttackOnly: false });
    const lifted = companionSheet(wolf, ranger(3), [noAttacks, { rule: { rule: 'reactionAttack' }, source: chainSource }], null);
    expect(lifted).toMatchObject({ attacksHidden: false, reactionAttackOnly: true });
    const alone = companionSheet(wolf, ranger(3), [{ rule: { rule: 'reactionAttack' }, source: chainSource }], null);
    expect(alone).toMatchObject({ attacksHidden: false, reactionAttackOnly: false });
    const trained = companionSheet(
      wolf,
      ranger(10),
      [
        { rule: { rule: 'magicalAttacks' }, source: bondSource },
        { rule: { rule: 'attacksPerAction', count: 2 }, source: twinBiteSource },
        { rule: { rule: 'canCast' }, source: twinBiteSource },
      ],
      null,
    );
    expect(trained).toMatchObject({ magicalAttacks: true, attacksPerAction: 2, canCast: true });
  });

  it("raises a Find Steed warhorse's Intelligence of 2 to 6, its check and save from -4 to -2 (SRD 5.1, Find Steed)", () => {
    const parsed = parsePack(readFileSync('public/packs/srd-5.1.json', 'utf8'));
    if (!parsed.ok) {
      throw new Error(`The SRD pack is ${parsed.reason}.`);
    }
    const { creatures, spells } = parsed.pack.entries;
    const warhorse = creatures.find((creature) => creature.id === 'srd-5.1:creature:warhorse');
    const findSteed = spells.find((spell) => spell.id === 'srd-5.1:spell:find-steed');
    if (warhorse === undefined || findSteed === undefined) {
      throw new Error('The SRD pack lacks the warhorse or Find Steed.');
    }
    const steedSource = { id: findSteed.id, name: findSteed.name, level: null };
    const rules = (findSteed.summons?.rules ?? []).flatMap((rule) => (rule.rule === 'minHitPoints' ? [] : [{ rule, source: steedSource }]));
    const sheet = companionSheet(warhorse, ranger(5), rules, 'fey');
    expect(warhorse.scores.int).toBe(2);
    expect(sheet.creature.scores).toEqual({ ...warhorse.scores, int: 6 });
    expect(sheet.checks.int.bonus).toBe(-2);
    expect(sheet.saveBonuses.int).toBe(-2);
    expect(sheet.checks.str.bonus).toBe(4);
  });

  it('keeps a score at or above the minimum, and takes the highest of two minimums', () => {
    const rule = (ability: Ability, value: number): SourcedCreatureRule => ({ rule: { rule: 'minScore', ability, value }, source: familiarSource });
    const clever: CreatureEntry = { ...wolf, scores: { ...wolf.scores, int: 8 } };
    expect(companionSheet(clever, ranger(1), [rule('int', 6)], null).creature.scores.int).toBe(8);
    expect(companionSheet(clever, ranger(1), [rule('int', 6)], null).checks.int.bonus).toBe(-1);
    expect(companionSheet(wolf, ranger(1), [rule('int', 6)], null).creature.scores.int).toBe(6);
    expect(companionSheet(wolf, ranger(1), [rule('int', 6), rule('int', 10), rule('int', 8)], null).creature.scores.int).toBe(10);
    expect(companionSheet(wolf, ranger(1), [rule('wis', 6)], null).creature.scores).toEqual(wolf.scores);
  });

  it("moves the printed saves, skills, passive Perception and attacks that add a raised score's modifier", () => {
    const rule = (ability: Ability, value: number): SourcedCreatureRule => ({ rule: { rule: 'minScore', ability, value }, source: familiarSource });
    const bite = wolf.attacks[0] as CreatureEntry['attacks'][number];
    const listed: CreatureEntry = {
      ...wolf,
      saves: [{ ability: 'wis', bonus: 3 }],
      attacks: [bite, { ...bite, name: 'Nip', damage: [{ dice: null, bonus: 1, type: 'piercing' }] }, { ...bite, name: 'Shove', ability: 'str' }],
    };
    const sheet = companionSheet(listed, ranger(3), [rule('wis', 16), rule('dex', 18)], null);
    expect(sheet.creature.saves).toEqual([{ ability: 'wis', bonus: 5 }]);
    expect(sheet.saveBonuses).toMatchObject({ dex: 4, wis: 5 });
    expect(sheet.creature.skills).toEqual([
      { skill: 'perception', bonus: 5 },
      { skill: 'stealth', bonus: 6 },
    ]);
    expect(sheet.creature.passivePerception).toBe(15);
    expect(sheet.initiative).toBe(4);
    expect(sheet.creature.attacks.map(({ toHit, damage }) => ({ toHit, bonus: damage[0]?.bonus }))).toEqual([
      { toHit: 6, bonus: 4 },
      { toHit: 6, bonus: 1 },
      { toHit: 4, bonus: 2 },
    ]);
    const allSaves = companionSheet(listed, ranger(3), [rule('wis', 16), { rule: { rule: 'proficiencyBonus', to: ['allSaves'] }, source: companionSource }], null);
    expect(allSaves.saveBonuses).toMatchObject({ wis: 7, int: -2 });
    expect(companionSheet(wolf, ranger(3), [rule('wis', 16)], null).creature.passivePerception).toBe(15);
  });

  it("takes the picked type in place of the creature's own", () => {
    expect(companionSheet(wolf, ranger(1), [{ rule: { rule: 'types', types: ['celestial', 'fey', 'fiend'] }, source: familiarSource }], 'fey').creatureType).toBe('fey');
    expect(companionSheet(wolf, ranger(1), [], null).creatureType).toBe('beast');
    expect(companionSheet(wolf, ranger(1), [], null).creature.creatureType).toBe('beast');
  });

  it("resolves a number from the owner's spell attack, and says so when the owner has no casting line", () => {
    const summoned: CreatureEntry = {
      ...wolf,
      armorClass: { value: { base: 11, plus: [{ kind: 'spellLevel', above: 0 }] }, note: null },
      hitPoints: { average: { base: 30, plus: [{ kind: 'spellLevel', above: 2, times: 10 }] }, dice: null },
      attacks: [{ ...(wolf.attacks[0] as CreatureEntry['attacks'][number]), toHit: { base: 0, plus: [{ kind: 'spellAttack' }] }, ability: null }],
    };
    const caster = { ...ranger(5), spellcasting: { attack: 7, dc: 15 }, castLevel: 4 };
    const sheet = companionSheet(summoned, caster, [], null);
    expect(sheet.creature.armorClass.value).toBe(15);
    expect(sheet.maxHitPoints).toBe(50);
    expect(sheet.creature.attacks[0]?.toHit).toBe(7);
    expect(sheet.noCasting).toBe(false);
    const noLine = companionSheet(summoned, { ...caster, spellcasting: null }, [], null);
    expect(noLine.creature.attacks[0]?.toHit).toBe(0);
    expect(noLine.noCasting).toBe(true);
    expect(companionSheet(wolf, { ...caster, spellcasting: null }, [], null).noCasting).toBe(false);
  });
});
