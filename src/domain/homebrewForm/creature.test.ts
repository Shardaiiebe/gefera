import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { hasFixedNumbers } from '@/allies/allyFromCreature';
import { fittingCreatures } from '@/rules/creatureFilter';
import type { CreatureAction, CreatureAttack, CreatureNumber } from '../creature';
import { homebrewEntryId, PACK_LIMITS, type CreatureEntry } from '../pack';
import { CREATURE_LIMITS, isStorableHomebrewEntry, parsePack } from '../packSchema';
import { testCreature } from '../testPacks';
import { blankCreatureForm, creatureFormFrom, followWorkedOut, parseCreatureForm, type CreatureHomebrewForm } from './creature';
import { blankDamageTraits, type TickedDamageType, type WeaponDamageForm } from './creatureChoices';
import {
  numberForm,
  parseBonusNumber,
  parseCreatureNumber,
  plainNumberForm as n,
  type CreatureTermKind,
  type NumberForm,
  type TermForm,
} from './creatureNumberForm';
import {
  actionFormFrom,
  attackFields,
  attackFormFrom,
  blankActionForm,
  blankAttackForm,
  parseActionForm,
  parseAttackForm,
  takenPartNames,
  type ActionForm,
  type AttackForm,
} from './creatureParts';
import {
  firstHomebrewIssue,
  homebrewFormFrom,
  isEditableHomebrew,
  parseHomebrewForm,
  type EditableHomebrewEntry,
  type HomebrewFormResult,
} from '.';

const PACK = 'homebrew-mine';
const SLUG = '0b6c1a3e-2f4d-4c8e-9a1b-7d5e3f2a1c0b';
const ID = homebrewEntryId(PACK, 'creature', SLUG);
const STAMP = { id: ID, packId: PACK, createdAt: 100, updatedAt: 200 };

function packCreatures(path: string): CreatureEntry[] {
  const result = parsePack(readFileSync(path, 'utf8'));
  if (!result.ok) {
    throw new Error(`${path} is ${result.reason}.`);
  }
  return result.pack.entries.creatures;
}

function saved(result: HomebrewFormResult): EditableHomebrewEntry {
  if (!result.ok) {
    throw new Error(`The form did not parse: ${JSON.stringify(result)}`);
  }
  return result.entry;
}

function creatureForm(patch: Partial<CreatureHomebrewForm> = {}): CreatureHomebrewForm {
  return { ...blankCreatureForm(), name: 'Ember Hound', armorClass: n('12'), hitPoints: n('9'), ...patch };
}

function issues(form: CreatureHomebrewForm) {
  const result = parseHomebrewForm(form, STAMP);
  return result.ok ? null : result.issues;
}

function attackForm(patch: Partial<AttackForm> = {}): AttackForm {
  return { ...blankAttackForm(), name: 'Bite', toHit: n('4'), damage: [{ dice: '1d6', bonus: n('2'), type: 'piercing', otherType: '' }], ...patch };
}

function attackIssues(form: AttackForm, taken: readonly string[] = []) {
  const result = parseAttackForm(form, taken);
  return result.ok ? null : result.issues;
}

function actionForm(patch: Partial<ActionForm> = {}): ActionForm {
  return { ...blankActionForm(), name: 'Shriek', text: 'Each creature nearby is frightened.', ...patch };
}

const term = (kind: CreatureTermKind, patch: Partial<TermForm> = {}): TermForm => ({ kind, ability: 'str', above: '0', times: '', ...patch });

const owner = (base: string, ...terms: TermForm[]): NumberForm => ({ base, terms });

// The stat block the pack schema's round trip covers, every number of it following the owner.
function fullCreature(): CreatureEntry {
  const bite = testCreature().attacks[0];
  if (bite === undefined) {
    throw new Error('The test creature has no attack.');
  }
  return testCreature(PACK, SLUG, {
    swarm: 'tiny',
    armorClass: { value: { base: 13, plus: [{ kind: 'proficiencyBonus' }] }, note: null },
    hitPoints: { average: { base: 5, plus: [{ kind: 'classLevel', times: 5 }] }, dice: { die: 'd8', count: { base: 0, plus: [{ kind: 'classLevel' }] } } },
    speed: { walk: 0, fly: 60, swim: 30, climb: 20, burrow: 10, hover: true },
    saves: [{ ability: 'dex', bonus: { base: 1, plus: [{ kind: 'proficiencyBonus' }] } }],
    skills: [{ skill: 'perception', bonus: { base: 4, plus: [{ kind: 'proficiencyBonus', times: 2 }] } }],
    senses: [
      { sense: 'darkvision', range: 60 },
      { sense: 'blindsight', range: 10 },
    ],
    passivePerception: { base: 10, plus: [{ kind: 'proficiencyBonus', times: 2 }] },
    languages: 'understands the languages you speak',
    challenge: null,
    proficiencyBonus: { base: 0, plus: [{ kind: 'proficiencyBonus' }] },
    vulnerabilities: ['radiant'],
    resistances: ['bludgeoning, piercing, and slashing from nonmagical attacks'],
    immunities: ['poison'],
    conditionImmunities: ['charmed', 'exhaustion'],
    attacks: [
      {
        ...bite,
        name: 'Force-Empowered Rend',
        toHit: { base: 0, plus: [{ kind: 'spellAttack' }] },
        ability: null,
        damage: [{ dice: '1d8', bonus: { base: 0, plus: [{ kind: 'proficiencyBonus' }, { kind: 'abilityModifier', ability: 'int' }] }, type: 'force' }],
        text: null,
      },
      { ...bite, name: 'Flame Seed', type: 'ranged', reach: null, range: { normal: 60, long: null }, damage: [{ dice: null, bonus: 1, type: 'fire' }] },
      { ...bite, name: 'Shortbow', type: 'ranged', reach: null, range: { normal: 80, long: 320 }, damage: [] },
    ],
    actions: [
      { name: 'Scare', text: 'One creature must make a saving throw.', uses: { kind: 'perDay', count: 1 }, timing: 'action' },
      { name: 'Whirlwind', text: 'Each creature in the area.', uses: { kind: 'recharge', min: 4 }, timing: 'action' },
      { name: 'Repair', text: 'It mends.', uses: { kind: 'rest', count: 3, rest: 'long' }, timing: 'action' },
      { name: 'Fey Step', text: 'It teleports.', uses: null, timing: 'bonusAction' },
      { name: 'Deflect Attack', text: 'It imposes disadvantage.', uses: null, timing: 'reaction' },
    ],
  });
}

function attack(form: AttackForm): CreatureAttack {
  const result = parseAttackForm(form, []);
  if (!result.ok) {
    throw new Error(`The attack did not parse: ${JSON.stringify(result.issues)}`);
  }
  return result.value;
}

describe('the creature form', () => {
  it('turns the Loose Shadow, entered as a user would, into the fixture creature', () => {
    const [shadow] = packCreatures('src/domain/fixtures/gloam-cloak.pack.json');
    const strengthDrain = attack({
      ...blankAttackForm(),
      name: 'Strength Drain',
      toHit: n('+4'),
      ability: 'dex',
      reach: '5',
      damage: [{ dice: '2d6', bonus: n('+2'), type: 'necrotic', otherType: '' }],
      text: " The target's Strength score is reduced by 1d4. The target dies if this reduces its Strength to 0. Otherwise, the reduction lasts until the target finishes a short or long rest. If a non-evil humanoid dies from this attack, a new shadow rises from the corpse 1d4 hours later. ",
    });
    const form: CreatureHomebrewForm = {
      ...blankCreatureForm(),
      name: 'Loose Shadow',
      creatureType: 'undead',
      alignment: 'chaoticEvil',
      armorClass: n('12'),
      hitPoints: n('16'),
      speed: { walk: '40', fly: '', swim: '', climb: '', burrow: '' },
      scores: { str: '6', dex: '14', con: '13', int: '6', wis: '10', cha: '8' },
      challenge: '1/2',
      skills: [{ skill: 'stealth', bonus: n('+4') }],
      senses: [{ sense: 'darkvision', range: '60' }],
      vulnerabilities: { ...blankDamageTraits(), types: ['radiant'] },
      resistances: {
        types: ['thunder', 'acid', 'lightning', 'cold', 'fire'],
        weapons: { bludgeoning: 'nonmagical', piercing: 'nonmagical', slashing: 'nonmagical' },
        other: '',
      },
      immunities: { ...blankDamageTraits(), types: ['necrotic', 'poison'] },
      conditionImmunities: ['exhaustion', 'frightened', 'grappled', 'paralyzed', 'petrified', 'poisoned', 'prone', 'restrained'],
      traits: [
        { name: 'Amorphous', text: 'The shadow can move through a space as narrow as 1 inch wide without squeezing.' },
        {
          name: 'Shadow Stealth',
          text: 'While in dim light or darkness, the shadow can take the Hide action as a bonus action. Its stealth bonus is also improved to +6.',
        },
        { name: 'Sunlight Weakness', text: 'While in sunlight, the shadow has disadvantage on attack rolls, ability checks, and saving throws.' },
      ],
      attacks: [strengthDrain],
      hitDie: 'd8',
      hitDiceCount: n('3'),
    };

    const { entry } = saved(parseHomebrewForm(form, STAMP));

    expect(shadow).toBeDefined();
    expect({ ...entry, id: shadow?.id, source: shadow?.source, edition: shadow?.edition }).toStrictEqual(shadow);
  });

  it('saves every SRD creature back unchanged', () => {
    const creatures = packCreatures('public/packs/srd-5.1.json');
    expect(creatures.length).toBeGreaterThan(100);
    for (const creature of creatures) {
      const stamp = { id: creature.id, packId: 'srd-5.1', createdAt: 1, updatedAt: 1 };
      const result = parseCreatureForm(creatureFormFrom(creature), stamp, creature);
      expect(result.ok && result.entry.entry).toStrictEqual(creature);
    }
  });

  it('saves every SRD attack and action back unchanged through its dialog', () => {
    const creatures = packCreatures('public/packs/srd-5.1.json');
    for (const creature of creatures) {
      for (const each of creature.attacks) {
        expect(parseAttackForm(attackFormFrom(each), [])).toStrictEqual({ ok: true, value: each });
      }
      for (const each of creature.actions) {
        expect(parseActionForm(actionFormFrom(each), [])).toStrictEqual({ ok: true, value: each });
      }
    }
  });

  it('saves a creature whose numbers follow the owner back unchanged, and builds the same numbers from typed values', () => {
    const creature = fullCreature();
    const row: EditableHomebrewEntry = { id: ID, packId: PACK, type: 'creature', entry: creature, createdAt: 1, updatedAt: 1 };
    const form = homebrewFormFrom(row);
    if (form.type !== 'creature') {
      throw new Error('The row did not give a creature form.');
    }
    const [, ...plainAttacks] = creature.attacks;
    const rend = attack({
      ...blankAttackForm(),
      name: 'Force-Empowered Rend',
      toHit: owner('', term('spellAttack')),
      ability: null,
      reach: '5',
      damage: [{ dice: '1d8', bonus: owner('', term('proficiencyBonus'), term('abilityModifier', { ability: 'int' })), type: 'force', otherType: '' }],
    });
    const typed: CreatureHomebrewForm = {
      ...form,
      armorClass: owner('13', term('proficiencyBonus')),
      hitPoints: owner('5', term('classLevel', { times: '5' })),
      hitDiceCount: owner('', term('classLevel')),
      saves: [{ ability: 'dex', bonus: owner('+1', term('proficiencyBonus')) }],
      skills: [{ skill: 'perception', bonus: owner('+4', term('proficiencyBonus', { times: '2' })) }],
      passivePerception: owner('10', term('proficiencyBonus', { times: '2' })),
      proficiencyBonus: owner('', term('proficiencyBonus')),
      attacks: [rend, ...plainAttacks],
    };

    expect(form.armorClass).toEqual(owner('13', term('proficiencyBonus')));
    expect(saved(parseHomebrewForm(form, { ...STAMP, createdAt: 1 }, row)).entry).toStrictEqual(creature);
    for (const each of creature.attacks) {
      expect(parseAttackForm(attackFormFrom(each), [])).toStrictEqual({ ok: true, value: each });
    }
    const built = saved(parseHomebrewForm(typed, { ...STAMP, createdAt: 1 }, row));
    expect(built.entry).toStrictEqual(creature);
    expect(isStorableHomebrewEntry(built)).toBe(true);
  });

  it('saves every kind of term, its times and the level a spell level counts from', () => {
    const numbers: CreatureNumber[] = [
      { base: 30, plus: [{ kind: 'spellLevel', above: 2, times: 10 }, { kind: 'abilityModifier', ability: 'wis' }, { kind: 'abilityModifier', ability: 'cha', times: 1 }] },
      { base: -2, plus: [{ kind: 'spellDc' }, { kind: 'spellAttack', times: 2 }, { kind: 'classLevel' }, { kind: 'proficiencyBonus' }] },
      { base: 0, plus: [{ kind: 'spellLevel', above: 0 }] },
    ];
    for (const number of numbers) {
      expect(parseBonusNumber(numberForm(number), CREATURE_LIMITS.bonus, 'toHit')).toStrictEqual({ ok: true, value: number });
    }
    expect(numberForm({ base: 0, plus: [{ kind: 'spellLevel', above: 0 }] })).toEqual(owner('', term('spellLevel')));
    expect(parseCreatureNumber(owner('', term('classLevel')), CREATURE_LIMITS.hitPoints, 'hitPoints')).toEqual({
      ok: true,
      value: { base: 0, plus: [{ kind: 'classLevel' }] },
    });
    expect(parseCreatureNumber(n('12'), CREATURE_LIMITS.armorClass, 'armorClass')).toEqual({ ok: true, value: 12 });
  });

  it('makes a creature a homebrew row that the library edits and the creature pickers offer', () => {
    const row = saved(parseHomebrewForm(creatureForm(), STAMP));

    expect(isEditableHomebrew(row)).toBe(true);
    expect(row.type === 'creature' && fittingCreatures([row], { types: ['beast'] }, 1)).toEqual([row]);
    expect(row.type === 'creature' && hasFixedNumbers(row.entry)).toBe(true);
  });
});

describe('the creature form refuses', () => {
  it('a melee attack without a reach and a ranged one without a range', () => {
    expect(attackIssues(attackForm({ reach: '' }))).toEqual({ reach: { kind: 'range', ...CREATURE_LIMITS.reach } });
    expect(attackIssues(attackForm({ type: 'ranged', reach: '5', rangeNormal: '' }))).toEqual({
      rangeNormal: { kind: 'range', ...CREATURE_LIMITS.range },
    });
  });

  it('a long range not above the normal one', () => {
    expect(attackIssues(attackForm({ type: 'ranged', rangeNormal: '80', rangeLong: '80' }))).toEqual({ rangeLong: { kind: 'longRange' } });
    expect(attackIssues(attackForm({ type: 'ranged', rangeNormal: '80', rangeLong: '320' }))).toBeNull();
  });

  it('hovering without a flying speed, on the flying speed', () => {
    expect(issues(creatureForm({ hover: true }))).toEqual({ 'speed.fly': { kind: 'hoverNeedsFly' } });
    expect(issues(creatureForm({ hover: true, speed: { ...blankCreatureForm().speed, fly: '30' } }))).toBeNull();
  });

  it('a saving throw, skill or sense twice, on the later row', () => {
    expect(
      issues(
        creatureForm({
          saves: [
            { ability: 'dex', bonus: n('4') },
            { ability: 'dex', bonus: n('5') },
          ],
          skills: [
            { skill: 'stealth', bonus: n('4') },
            { skill: 'stealth', bonus: n('6') },
          ],
          senses: [
            { sense: 'darkvision', range: '60' },
            { sense: 'darkvision', range: '120' },
          ],
        }),
      ),
    ).toEqual({ 'save.1': { kind: 'duplicate' }, 'skill.1': { kind: 'duplicate' }, 'sense.1': { kind: 'duplicate' } });
  });

  it('a damage vulnerability, resistance or immunity twice, on its Other text', () => {
    expect(
      issues(
        creatureForm({
          vulnerabilities: { ...blankDamageTraits(), types: ['fire'], other: 'fire' },
          resistances: { ...blankDamageTraits(), types: ['cold'], other: 'lightning' },
          immunities: {
            types: [],
            weapons: { bludgeoning: 'silvered', piercing: 'silvered', slashing: 'silvered' },
            other: "poison\n poison \nbludgeoning, piercing, and slashing from nonmagical attacks that aren't silvered",
          },
        }),
      ),
    ).toEqual({
      vulnerabilities: { kind: 'duplicate' },
      immunities: { kind: 'duplicate' },
    });
  });

  it('an attack or action named as another attack or action', () => {
    const bite = attack(attackForm());
    const shriek: CreatureAction = { name: 'Shriek', text: 'It shrieks.', uses: null, timing: 'action' };

    expect(attackIssues(attackForm({ name: 'Shriek' }), takenPartNames([], [shriek], 'attacks', null))).toEqual({ name: { kind: 'partNameTaken' } });
    const action = parseActionForm(actionForm({ name: 'Bite' }), takenPartNames([bite], [], 'actions', null));
    expect(action.ok ? null : action.issues).toEqual({ name: { kind: 'partNameTaken' } });
    expect(attackIssues(attackForm(), takenPartNames([bite], [shriek], 'attacks', 0))).toBeNull();
    expect(parseActionForm(actionForm(), takenPartNames([bite], [shriek], 'actions', 0)).ok).toBe(true);
    expect(attackIssues(attackForm(), takenPartNames([bite, bite], [], 'attacks', 1))).toEqual({ name: { kind: 'partNameTaken' } });
  });

  it('an Other damage type left blank', () => {
    expect(attackIssues(attackForm({ damage: [{ dice: '1d6', bonus: n(''), type: 'other', otherType: ' ' }] }))).toEqual({ 'damageType.0': { kind: 'damageType' } });
  });

  it('damage without dice and without a bonus above 0', () => {
    expect(attackIssues(attackForm({ damage: [{ dice: '', bonus: n(''), type: 'fire', otherType: '' }] }))).toEqual({ 'damageBonus.0': { kind: 'flatDamage' } });
    expect(attackIssues(attackForm({ damage: [{ dice: ' ', bonus: n('-1'), type: 'fire', otherType: '' }] }))).toEqual({ 'damageBonus.0': { kind: 'flatDamage' } });
    expect(attack(attackForm({ damage: [{ dice: '', bonus: n('1'), type: 'fire', otherType: '' }] })).damage).toEqual([{ dice: null, bonus: 1, type: 'fire' }]);
  });

  it('dice that are not a number of one die', () => {
    expect(
      attackIssues(
        attackForm({
          damage: [
            { dice: '2d7', bonus: n(''), type: 'fire', otherType: '' },
            { dice: '1d8+2', bonus: n(''), type: 'cold', otherType: '' },
          ],
        }),
      ),
    ).toEqual({ 'damageDice.0': { kind: 'dice' }, 'damageDice.1': { kind: 'dice' } });
  });

  it('prose that is too long together, on the description', () => {
    const paragraph = 'a'.repeat(PACK_LIMITS.paragraphMaxLength);
    const form = creatureForm({
      description: Array(3).fill(paragraph).join('\n\n'),
      traits: [{ name: 'Long', text: paragraph }],
      attacks: [attack(attackForm({ text: paragraph }))],
    });

    expect(issues(form)).toBeNull();
    expect(issues({ ...form, description: `${form.description}\n\nb` })).toEqual({
      description: { kind: 'creatureText', max: PACK_LIMITS.entryTextMax },
    });
  });

  it('numbers outside the stat block limits', () => {
    const range = (limits: { min: number; max: number }) => ({ kind: 'range', ...limits });
    expect(
      issues(
        creatureForm({
          armorClass: n('31'),
          hitPoints: n('0'),
          speed: { walk: '-5', fly: '1', swim: '', climb: '', burrow: '1001' },
          scores: { str: '0', dex: '10', con: '10', int: '10', wis: '10', cha: '31' },
          skills: [{ skill: 'stealth', bonus: n('31') }],
          senses: [{ sense: 'darkvision', range: '0' }],
          hitDie: 'd8',
          hitDiceCount: n('100'),
          saves: [{ ability: 'dex', bonus: n('-11') }],
          passivePerception: n('41'),
          proficiencyBonus: n('10'),
        }),
      ),
    ).toEqual({
      armorClass: range(CREATURE_LIMITS.armorClass),
      hitPoints: range(CREATURE_LIMITS.hitPoints),
      'speed.walk': range({ min: 0, max: 1_000 }),
      'speed.fly': range(CREATURE_LIMITS.speed),
      'speed.burrow': range(CREATURE_LIMITS.speed),
      'score.str': range({ min: 1, max: 30 }),
      'score.cha': range({ min: 1, max: 30 }),
      'skillBonus.0': range(CREATURE_LIMITS.bonus),
      'senseRange.0': range({ min: 1, max: 1_000 }),
      hitDiceCount: range(CREATURE_LIMITS.hitDice),
      'saveBonus.0': range(CREATURE_LIMITS.bonus),
      passivePerception: range(CREATURE_LIMITS.passivePerception),
      proficiencyBonus: range(CREATURE_LIMITS.proficiencyBonus),
    });
    expect(
      attackIssues(
        attackForm({ toHit: n('31'), reach: '1001', damage: [{ dice: '1d6', bonus: n('100'), type: 'fire', otherType: '' }], uses: { kind: 'recharge', count: '', min: '1' } }),
      ),
    ).toEqual({
      toHit: range(CREATURE_LIMITS.bonus),
      reach: range(CREATURE_LIMITS.reach),
      'damageBonus.0': range(CREATURE_LIMITS.damageBonus),
      usesMin: range(CREATURE_LIMITS.recharge),
    });
    const action = parseActionForm(actionForm({ uses: { kind: 'perDay', count: '21', min: '' } }), []);
    expect(action.ok ? null : action.issues).toEqual({ usesCount: range(CREATURE_LIMITS.uses) });
  });

  it('more damage vulnerabilities, resistances or immunities than a pack holds', () => {
    const lines = (count: number) => Array.from({ length: count }, (_, index) => `type ${String(index)}`).join('\n');
    const weapons: WeaponDamageForm = { bludgeoning: 'adamantine', piercing: 'adamantine', slashing: 'adamantine' };
    const resistances = (types: TickedDamageType[], count: number) => ({ types, weapons, other: lines(count) });
    expect(issues(creatureForm({ resistances: resistances(['fire'], PACK_LIMITS.creatureDamageTraitsMax - 1) }))).toEqual({
      resistances: { kind: 'tooMany', max: PACK_LIMITS.creatureDamageTraitsMax },
    });
    expect(issues(creatureForm({ resistances: resistances([], PACK_LIMITS.creatureDamageTraitsMax - 1) }))).toBeNull();
  });

  it('a term twice in one number, on the later row, but an ability modifier once per ability', () => {
    const twice = owner('13', term('proficiencyBonus'), term('classLevel'), term('proficiencyBonus', { times: '2' }));
    expect(issues(creatureForm({ armorClass: twice }))).toEqual({ 'armorClass:termKind.2': { kind: 'duplicate' } });
    const wisdom = term('abilityModifier', { ability: 'wis' });
    expect(issues(creatureForm({ armorClass: owner('13', wisdom, wisdom) }))).toEqual({ 'armorClass:termKind.1': { kind: 'duplicate' } });
    expect(issues(creatureForm({ armorClass: owner('13', wisdom, term('abilityModifier', { ability: 'cha' })) }))).toBeNull();
    expect(attackIssues(attackForm({ toHit: owner('2', term('classLevel'), term('classLevel')) }))).toEqual({ 'toHit:termKind.1': { kind: 'duplicate' } });
  });

  it('times outside the limits, on the term row', () => {
    const range = { kind: 'range', ...CREATURE_LIMITS.termTimes };
    expect(issues(creatureForm({ hitPoints: owner('5', term('classLevel', { times: '0' })) }))).toEqual({ 'hitPoints:termTimes.0': range });
    expect(issues(creatureForm({ saves: [{ ability: 'dex', bonus: owner('1', term('classLevel'), term('spellDc', { times: '11' })) }] }))).toEqual({
      'saveBonus.0:termTimes.1': range,
    });
    expect(attackIssues(attackForm({ damage: [{ dice: '1d6', bonus: owner('', term('spellLevel', { times: 'x' })), type: 'fire', otherType: '' }] }))).toEqual({
      'damageBonus.0:termTimes.0': range,
    });
  });

  it('a spell level counted from outside 0 to 9 or not filled in, on its Level', () => {
    const range = { kind: 'range', ...CREATURE_LIMITS.spellLevelAbove };
    expect(issues(creatureForm({ skills: [{ skill: 'stealth', bonus: owner('4', term('spellLevel', { above: '10' })) }] }))).toEqual({
      'skillBonus.0:termAbove.0': range,
    });
    expect(issues(creatureForm({ hitPoints: owner('30', term('spellLevel', { above: '' })) }))).toEqual({ 'hitPoints:termAbove.0': range });
  });

  it('a base outside the limits, letting it go down to 0 with terms', () => {
    expect(issues(creatureForm({ armorClass: owner('-1', term('proficiencyBonus')) }))).toEqual({
      armorClass: { kind: 'range', min: 0, max: CREATURE_LIMITS.armorClass.max },
    });
    expect(issues(creatureForm({ hitPoints: owner('1000', term('classLevel')) }))).toEqual({
      hitPoints: { kind: 'range', min: 0, max: CREATURE_LIMITS.hitPoints.max },
    });
    expect(issues(creatureForm({ hitPoints: owner('0', term('classLevel')), proficiencyBonus: owner('0', term('proficiencyBonus')) }))).toBeNull();
    expect(attackIssues(attackForm({ toHit: owner('-11', term('proficiencyBonus')) }))).toEqual({ toHit: { kind: 'range', ...CREATURE_LIMITS.bonus } });
  });

  it('a spell attack ability without the spell attack bonus on To hit, and the bonus with an ability, on Ability', () => {
    expect(attackIssues(attackForm({ ability: null }))).toEqual({ ability: { kind: 'spellAttackWithoutTerm' } });
    expect(attackIssues(attackForm({ ability: null, toHit: owner('', term('proficiencyBonus')) }))).toEqual({ ability: { kind: 'spellAttackWithoutTerm' } });
    expect(attackIssues(attackForm({ ability: 'dex', toHit: owner('', term('spellAttack')) }))).toEqual({ ability: { kind: 'spellAttackTerm' } });
    expect(attack(attackForm({ ability: null, toHit: owner('', term('spellAttack')) }))).toMatchObject({
      toHit: { base: 0, plus: [{ kind: 'spellAttack' }] },
      ability: null,
    });
  });

  it('focuses the first refused field in the order of the form', () => {
    const form = creatureForm({ hitPoints: n(''), proficiencyBonus: n('1'), traits: [{ name: '', text: 'x' }] });
    const found = issues(form);

    expect(found).toEqual({
      hitPoints: { kind: 'range', ...CREATURE_LIMITS.hitPoints },
      proficiencyBonus: { kind: 'range', ...CREATURE_LIMITS.proficiencyBonus },
      'traitName.0': { kind: 'noText' },
    });
    expect(firstHomebrewIssue(form, found ?? {})).toBe('hitPoints');
    expect(firstHomebrewIssue(form, { proficiencyBonus: { kind: 'notZero' }, 'traitName.0': { kind: 'noText' } })).toBe('traitName.0');
    const withTerms = creatureForm({ armorClass: owner('13', term('classLevel', { times: '0' })), hitPoints: n('') });
    expect(firstHomebrewIssue(withTerms, issues(withTerms) ?? {})).toBe('armorClass:termTimes.0');
    const toHit = attackForm({ toHit: owner('2', term('spellDc', { times: '0' })), ability: null, reach: '' });
    expect(attackFields(toHit).filter((field) => attackIssues(toHit)?.[field] !== undefined)).toEqual(['toHit:termTimes.0', 'ability', 'reach']);
  });
});

describe('the creature form defaults', () => {
  const entryOf = (form: CreatureHomebrewForm) => {
    const row = saved(parseHomebrewForm(form, STAMP));
    return row.type === 'creature' ? row.entry : null;
  };

  it('works out a blank passive Perception from a Perception skill, else from Wisdom', () => {
    const scores = { ...blankCreatureForm().scores, wis: '14' };
    expect(entryOf(creatureForm({ scores, skills: [{ skill: 'perception', bonus: n('+5') }] }))?.passivePerception).toBe(15);
    expect(entryOf(creatureForm({ scores, skills: [{ skill: 'stealth', bonus: n('+5') }] }))?.passivePerception).toBe(12);
    expect(entryOf(creatureForm({ scores, passivePerception: n('9') }))?.passivePerception).toBe(9);
  });

  it('works out a blank proficiency bonus from the challenge', () => {
    expect(entryOf(creatureForm({ challenge: '1/2' }))?.proficiencyBonus).toBe(2);
    expect(entryOf(creatureForm({ challenge: '5' }))?.proficiencyBonus).toBe(3);
    expect(entryOf(creatureForm({ challenge: '17' }))?.proficiencyBonus).toBe(6);
    expect(entryOf(creatureForm({ challenge: '30' }))?.proficiencyBonus).toBe(9);
    expect(entryOf(creatureForm({ challenge: '5', proficiencyBonus: n('+4') }))?.proficiencyBonus).toBe(4);
  });

  it('needs a proficiency bonus without a challenge', () => {
    expect(issues(creatureForm({ challenge: null }))).toEqual({ proficiencyBonus: { kind: 'range', ...CREATURE_LIMITS.proficiencyBonus } });
    expect(entryOf(creatureForm({ challenge: null, proficiencyBonus: n('3') }))).toMatchObject({ challenge: null, proficiencyBonus: 3 });
  });

  it('shows the stored passive Perception and proficiency bonus on an edit', () => {
    const wolf = testCreature();
    expect(creatureFormFrom(wolf)).toMatchObject({ passivePerception: n('13'), proficiencyBonus: n('2') });
  });

  it('works out a blank passive Perception from a Perception bonus that follows the owner', () => {
    const skills = [{ skill: 'perception' as const, bonus: owner('+3', term('proficiencyBonus', { times: '2' })) }];
    expect(entryOf(creatureForm({ skills }))?.passivePerception).toEqual({ base: 13, plus: [{ kind: 'proficiencyBonus', times: 2 }] });
    expect(entryOf(creatureForm({ challenge: '5', skills }))?.proficiencyBonus).toBe(3);
  });

  it('refuses a blank passive Perception that works out outside the limits, saying what it works out to', () => {
    expect(issues(creatureForm({ skills: [{ skill: 'perception', bonus: n('-10') }] }))).toEqual({
      passivePerception: { kind: 'workedOutRange', value: 0, ...CREATURE_LIMITS.passivePerception },
    });
  });

  it('refuses a passive Perception with terms and no typed base, on its own field', () => {
    const scores = { ...blankCreatureForm().scores, wis: '14' };
    expect(issues(creatureForm({ scores, passivePerception: owner('', term('proficiencyBonus')) }))).toEqual({
      passivePerception: { kind: 'noBase' },
    });
    expect(issues(creatureForm({ passivePerception: owner(' ', term('proficiencyBonus', { times: '0' })) }))).toEqual({
      passivePerception: { kind: 'noBase' },
      'passivePerception:termTimes.0': { kind: 'range', ...CREATURE_LIMITS.termTimes },
    });
  });

  it('saves a passive Perception with a typed base and terms, a typed 0 too', () => {
    expect(entryOf(creatureForm({ passivePerception: owner('12', term('proficiencyBonus')) }))?.passivePerception).toEqual({
      base: 12,
      plus: [{ kind: 'proficiencyBonus' }],
    });
    expect(entryOf(creatureForm({ passivePerception: owner('0', term('proficiencyBonus')) }))?.passivePerception).toEqual({
      base: 0,
      plus: [{ kind: 'proficiencyBonus' }],
    });
  });

  it('keeps a stored passive Perception base of 0 with terms on an edit, so it saves back', () => {
    const creature = testCreature(PACK, SLUG, { passivePerception: { base: 0, plus: [{ kind: 'proficiencyBonus' }] } });
    const form = creatureFormFrom(creature);
    expect(form.passivePerception).toEqual(owner('0', term('proficiencyBonus')));
    expect(entryOf(form)?.passivePerception).toEqual(creature.passivePerception);
  });

  it('still saves an empty base with terms as 0 on the other numbers', () => {
    expect(entryOf(creatureForm({ proficiencyBonus: owner('', term('proficiencyBonus')) }))?.proficiencyBonus).toEqual({
      base: 0,
      plus: [{ kind: 'proficiencyBonus' }],
    });
  });

  describe('on an edit', () => {
    const wolf = creatureFormFrom(testCreature());

    it('leaves an unchanged form as it was, so it saves back unchanged', () => {
      expect(followWorkedOut(wolf, wolf)).toStrictEqual(wolf);
      expect(followWorkedOut(wolf, { ...wolf, name: 'Dire Wolf' })).toStrictEqual({ ...wolf, name: 'Dire Wolf' });
    });

    it('lets a proficiency bonus the old challenge worked out to follow the new challenge', () => {
      const changed = followWorkedOut(wolf, { ...wolf, challenge: '5' });
      expect(changed.proficiencyBonus).toEqual(n(''));
      expect(entryOf(changed)?.proficiencyBonus).toBe(3);
      expect(followWorkedOut({ ...wolf, proficiencyBonus: n('+2') }, { ...wolf, proficiencyBonus: n('+2'), challenge: '5' }).proficiencyBonus).toEqual(n(''));
    });

    it('lets a passive Perception the old Perception bonus or Wisdom worked out to follow the change', () => {
      const skills = (bonus: string) => [{ skill: 'perception' as const, bonus: n(bonus) }, ...wolf.skills.slice(1)];
      expect(followWorkedOut(wolf, { ...wolf, skills: skills('5') }).passivePerception).toEqual(n(''));
      const withoutSkill = { ...wolf, skills: [], passivePerception: n('11') };
      const wiser = followWorkedOut(withoutSkill, { ...withoutSkill, scores: { ...wolf.scores, wis: '16' } });
      expect(wiser.passivePerception).toEqual(n(''));
      expect(entryOf(wiser)?.passivePerception).toBe(13);
    });

    it('keeps a number typed in by hand, and one the new values still work out to', () => {
      expect(followWorkedOut({ ...wolf, proficiencyBonus: n('4') }, { ...wolf, proficiencyBonus: n('4'), challenge: '5' }).proficiencyBonus).toEqual(n('4'));
      expect(followWorkedOut({ ...wolf, passivePerception: n('18') }, { ...wolf, passivePerception: n('18'), skills: [] }).passivePerception).toEqual(n('18'));
      expect(followWorkedOut(wolf, { ...wolf, challenge: '1' }).proficiencyBonus).toEqual(n('2'));
      expect(followWorkedOut(wolf, { ...wolf, challenge: null }).proficiencyBonus).toEqual(n('2'));
    });

    it('keeps a number that follows the owner', () => {
      const proficiencyBonus = owner('2', term('classLevel'));
      expect(followWorkedOut({ ...wolf, proficiencyBonus }, { ...wolf, proficiencyBonus, challenge: '5' }).proficiencyBonus).toBe(proficiencyBonus);
      const passivePerception = owner('13', term('proficiencyBonus'));
      const skills = [{ skill: 'perception' as const, bonus: n('5') }];
      expect(followWorkedOut({ ...wolf, passivePerception }, { ...wolf, passivePerception, skills }).passivePerception).toBe(passivePerception);
    });
  });
});
